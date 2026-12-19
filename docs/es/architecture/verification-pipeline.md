---
sidebar_position: 8
title: Pipeline de verificación
description: El subsistema de verificación SMT — VCGen, enrutamiento, portafolio, extracción de pruebas y almacenamiento en caché.
locale: "es"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "8382ac41064143a8"
slug: "/es/docs/architecture/verification-pipeline"
---

# Pipeline de verificación {#verification-pipeline}

Esta página documenta la arquitectura interna del **subsistema de verificación SMT**
de Verum para desarrolladores del compilador. El subsistema tiene dos puntos de
invocación en el pipeline de compilación:

:::note{title="La elección del solucionador es un detalle de implementación"}
La capa del lenguaje se comunica con un backend SMT abstracto. La versión actual
despacha a uno o más adaptadores de solucionadores mediante el enrutador de
capacidades; un solucionador nativo de Verum forma parte de la hoja de ruta. Los
nombres específicos de solucionadores que aparecen a continuación son notas sobre
la implementación actual, no parte del contrato del lenguaje Verum.
:::

- **Fase 3a — verificación de contratos** — descarga literales
  `contract#"..."` antes de que el comprobador de tipos inspeccione la función
  anotada.
- **Fase 4 — verificación de tipos de refinamiento / dependiente** — se ejecuta como
  un subpaso del análisis semántico (`DependentVerifier`), recolectando obligaciones
  de tipos de refinamiento, cláusulas `ensures` / `requires` e invariantes de bucle.

Los resultados de ambas fluyen hacia la Fase 5 de generación de código VBC (Verum
Bytecode) como pistas de promoción de nivel y de eliminación de comprobaciones de
límites. Para el modelo orientado al usuario, véase
**[Verificación gradual](/es/docs/verification/gradual-verification)**; para la
política de selección de solucionadores, véase
**[Enrutamiento SMT](/es/docs/verification/smt-routing)**.

## Resumen de subfases {#sub-phase-overview}

La numeración interna (5.1–5.7) siguiente corresponde a las etapas internas propias
del subsistema —el trabajo del solucionador—, no a las fases públicas del pipeline.

| Subfase | Etapa                                   | Resumen                                                                         |
|---------|-----------------------------------------|---------------------------------------------------------------------------------|
| **5.1** | Recolección de obligaciones             | tipos de refinamiento, `requires` / `ensures`, invariantes de bucle, pistas de CBGR |
| **5.2** | Codificación SMT                        | `verum_smt::expr_to_smtlib` + inyección de definiciones reflejadas              |
| **5.3** | Enrutador de capacidades                | clasificación por teorías → adaptador / portafolio                               |
| **5.4** | Ejecutor                                | síncrono / portafolio / validación cruzada, tiempo límite por obligación        |
| **5.5** | Extracción y certificación de pruebas   | registro del solucionador → término de prueba Verum (comprobado por máquina si `@verify(certified)`) |
| **5.6** | Almacenamiento en caché                 | huella SMT-LIB → resultado, `target/smt-cache/`                                 |
| **5.7** | Eliminación de límites y pistas de CBGR | informar a la Fase 6 sobre accesos a arreglos y niveles de referencia probadamente seguros |

```mermaid
flowchart TD
    IN[["HIR verificado<br/>(desde la Fase 4)"]]
    S1["5.1 · Recolección de obligaciones<br/><i>refinamientos, ensures/requires,<br/>invariantes de bucle, pistas de CBGR</i>"]
    S2["5.2 · Codificación SMT<br/><i>expr_to_smtlib + definiciones reflejadas</i>"]
    S3["5.3 · Enrutador de capacidades<br/><i>clasificación por teorías →<br/>adaptador / portafolio</i>"]
    S4["5.4 · Ejecutor<br/><i>síncrono · portafolio ·<br/>validación cruzada · tiempo límite</i>"]
    S5["5.5 · Extracción y certificación de pruebas<br/><i>registro del solucionador → término de prueba Verum</i>"]
    S6["5.6 · Almacenamiento en caché<br/><i>huella SMT-LIB → resultado</i>"]
    S7["5.7 · Eliminación de límites y pistas de CBGR<br/><i>accesos seguros a arreglos · niveles</i>"]
    OUT[["HIR anotado + certificados de prueba"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Recolección de obligaciones {#5-1-obligation-collection}

Recorre el HIR tipado y emite una `VerificationObligation` por cada afirmación
lógica que debe cumplirse:

Cada `VerificationObligation` contiene un identificador, una clase (`kind`), los
enlaces en el ámbito que forman su contexto, un predicado objetivo, la extensión en
el código fuente desde la que se emitió y un modo de verificación (`runtime` /
`static` / `smt` / `portfolio` / `certified`).

La enumeración `ObligationKind` cubre todos los motivos por los que puede generarse
una obligación:

| Clase                      | Origen |
|----------------------------|--------|
| `RefinementWellFormed`     | Un tipo de refinamiento como `Int { self > 0 }`. |
| `RefinementSubsumption`    | Una frontera de estrechamiento / subtipado. |
| `Precondition`             | Una cláusula `where requires`. |
| `Postcondition`            | Una cláusula `where ensures`. |
| `LoopInvariant`            | Una cláusula `invariant`. |
| `LoopTermination`          | Una cláusula `decreases`. |
| `ArrayBounds`              | Un acceso `xs[i]` con un índice no trivial. |
| `ContextCapability`        | Una comprobación de subsunción de capacidades. |
| `ReferencePromotion`       | Consulta de promoción de nivel (`&T → &checked T`). |
| `PatternExhaustiveness`    | Una comprobación de exhaustividad de `match`. |

Fuentes: `verum_compiler::phases::verification_phase::collect_obligations` más
ganchos en `verum_types::infer` que emiten obligaciones durante el análisis de flujo.

## 5.2 — Codificación SMT {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` traduce las expresiones de Verum a SMT-LIB 2.6. El
traductor maneja:

- Tipos primitivos → clases (`sorts`) SMT (`Int`, `Real`, `Bool`, `Bitvector N`).
- Tipos de datos algebraicos → `declare-datatypes` de SMT.
- Predicados reflejados → `declare-fun` más un axioma definitorio cuantificado
  universalmente (sin codificación recursiva).
- Instanciaciones genéricas → clases (`sorts`) SMT monomorfizadas.
- Tipos cúbicos / de caminos → proyectados a su contenido computacional.

Inyección de definiciones reflejadas: se recolecta el subconjunto de funciones
reflejadas alcanzables desde la obligación actual (mediante clausura transitiva) y
sus cuerpos se emiten como `(define-fun-rec …)` antes del `(assert (not goal))` de
la obligación.

## 5.3 — Enrutador de capacidades {#5-3-capability-router}

`verum_smt::capability_router` clasifica cada obligación según el uso de teorías. El
clasificador recorre el AST del objetivo y lo etiqueta con las teorías que toca; a
continuación, el enrutador asigna el conjunto de teorías a una elección de
adaptador.

| Forma de AST encontrada            | Etiqueta de teoría añadida |
|------------------------------------|----------------------------|
| Suma / Resta / Multiplicación      | LIA                        |
| Multiplicación de dos no constantes | NIA (no lineal)           |
| Bit-and / Bit-or / Desplazamiento  | BV                         |
| Índice / Longitud                  | Array                      |
| Concat / Matches                   | String                     |
| Forall / Exists                    | Quantifier                 |

La correspondencia entre el conjunto de etiquetas resultante y la elección del
adaptador sigue las reglas siguientes. El enrutador no nombra ningún solucionador
específico: elige el adaptador mejor clasificado cuyas capacidades declaradas
cubran el conjunto de etiquetas. Cuando el modo portafolio está activo, varios
adaptadores compiten entre sí.

| Conjunto de etiquetas                              | Elección de adaptador |
|----------------------------------------------------|-----------------------|
| Subconjunto de `LIA ∪ BV ∪ Array ∪ Quantifier`     | Adaptador más sólido en aritmética lineal. |
| Contiene `String` o `NIA`                          | Adaptador más sólido en esas teorías. |
| Contiene `FiniteModelFinding`                      | Adaptador que anuncia búsqueda de modelos finitos. |
| En otro caso (y modo portafolio activado)          | Ejecutar en paralelo los adaptadores disponibles en competencia. |
| En otro caso                                       | Adaptador clasificado por defecto. |

## 5.4 — Ejecutor {#5-4-executor}

Tres estrategias de ejecución:

| Modo | Comportamiento | Activador |
|---|---|---|
| **Único** | Despachar al solucionador elegido por el enrutador; esperar el resultado | `@verify(formal)` |
| **Portafolio** | Ambos solucionadores más búsqueda de pruebas en paralelo; gana la primera respuesta | `@verify(thorough)` / `@verify(reliable)` |
| **Validación cruzada** | Portafolio más una técnica ortogonal; exigir acuerdo; error en caso de desacuerdo | `@verify(certified)` |

Tiempo límite: 5 s por obligación de forma predeterminada, configurable mediante
`verum.toml [verify] solver_timeout_ms`. Al agotarse el tiempo límite, la estrategia
de respaldo (`other-solver` por defecto) reintenta con el solucionador no preferido.

## 5.5 — Extracción y certificación de pruebas {#5-5-proof-extraction-certification}

Para obligaciones `@verify(certified)`:

1. Se solicita al solucionador que emita un registro de prueba (`(set-option :produce-proofs true)`).
2. El registro se analiza sintácticamente en un AST de pasos de inferencia.
3. Los pasos se normalizan en la enumeración `ProofTerm` de Verum:

```verum
type ProofTerm is
    | ByAssumption(obligation_id: UInt64)
    | ByReflexivity
    | BySymmetry(Heap<ProofTerm>)
    | ByTransitivity { left: Heap<ProofTerm>, right: Heap<ProofTerm> }
    | ByInduction    { base: Heap<ProofTerm>, step: Heap<ProofTerm> }
    | ByTactic       { name: Text, args: List<ProofTerm> }
    | ByAxiom        { axiom: Text }
    | BySubst        { lhs: Expr, rhs: Expr, proof: Heap<ProofTerm> }
    | ByCase         { scrutinee: Expr, arms: List<ProofTerm> };
```

4. Un verificador comprueba cada paso frente a los axiomas y el contexto —esta es
   la comprobación por máquina.
5. Si tiene éxito, el término de prueba se serializa en la sección
   `proof_certificates` del archivo VBC.

**Borrado de pruebas** (predeterminado, controlado por `[codegen] proof_erasure`):
los términos de prueba se marcan y se eliminan antes de la Fase 5 de generación de
código VBC. El binario final **no conlleva ningún costo de verificación de pruebas en
tiempo de ejecución**, sino únicamente los metadatos necesarios para reconstruir las
pruebas fuera de línea.

## 5.6 — Almacenamiento en caché {#5-6-caching}

**Clave**: SHA-256 del texto de la consulta SMT-LIB más la tupla de versión del
solucionador.

**Almacenamiento**: `target/smt-cache/`, un archivo por obligación; el valor es
`Result` (sat / unsat / unknown / timeout) más un blob de prueba opcional.

**Invalidación**:
- Cambio en el texto de la obligación → nuevo hash, sin acierto en caché.
- Actualización del solucionador → discordancia en la tupla de versión, se invalida.
- Manual: eliminar `target/.verum-cache/smt/` o ejecutar `verum clean --all`.

Tasa de aciertos observada: 60–70% en compilaciones incrementales típicas.

## 5.7 — Eliminación de comprobaciones de límites y pistas de CBGR {#5-7-bounds-elimination-cbgr-hints}

Los resultados del verificador se propagan hacia la Fase 5 de generación de código
VBC y la Fase 6 de monomorfización:

- **Eliminación de comprobaciones de límites de arreglos**: si el solucionador
  demuestra `i < xs.len()` para cada punto de llamada, la comprobación de límites se
  elimina antes de la generación de código.
- **Promoción de nivel de referencia**: si el análisis de escape más los resultados
  de refinamiento demuestran que una referencia `&T` nunca se almacena más allá de
  su ámbito, se promueve a `&checked T` —la generación de código emite `RefChecked`
  en lugar de `Ref`, con costo cero.
- **Elisión de capacidades**: un `Database with [Read]` que nunca alcanza un método
  que requiera `Write` omite la comprobación de capacidad.

La salida del subsistema incluye una `HintTable` consumida por la generación de
código VBC y por pases posteriores conscientes del refinamiento
(`passes/cbgr_integration.rs`).

## Rendimiento {#performance}

Medición empírica en un proyecto mixto de 50 K-LOC, Apple M3 Max:

| Mezcla de teorías | Cantidad | Mediana (ms) |  p95 | Despacho de adaptador |
|-------------------|---------:|-------------:|-----:|-----------------------|
| Solo LIA          |    2 100 |            8 |   35 | adaptador de aritmética lineal |
| LIA + bitvector   |      940 |           14 |   60 | adaptador de aritmética lineal |
| LIA + cadena      |      110 |           45 |  180 | adaptador con soporte de cadenas |
| No lineal (NIA)   |       42 |          320 | 1800 | adaptador con soporte no lineal |
| Cúbico / caminos  |       18 |          120 |  400 | táctica cúbica → capa SMT |
| **total**         |    3 210 |           12 |   85 | — |

## Telemetría {#telemetry}

`VERUM_SMT_TELEMETRY=1` emite un flujo JSONL en `.verum/telemetry/routing.jsonl`:

```json
{"obligation": "search/postcond#3", "theories": ["lia","array"], "routed": "primary", "ms": 8, "result": "unsat"}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "string-capable", "ms": 72, "result": "unsat"}
{"obligation": "crypto/invariant#7", "theories": ["lia","bv"], "routed": "portfolio", "primary_ms": 20, "complementary_ms": 35, "agreed": true}
```

Se utiliza para ajustar el enrutador de capacidades y detectar regresiones entre
actualizaciones de solucionadores.

## Núcleo confiable {#trusted-kernel}

La verificación cuenta con rutas de comprobación distintas. El cálculo con nombres
`CoreTerm` es comprobado por `verum_kernel`; los certificados portables usan el
cálculo más pequeño `verum_proof` con comprobadores directos y por normalización
mediante evaluación. La reproducción independiente en Lean cubre formas seleccionadas
de certificados portables. Una comprobación exitosa en una representación no
establece cobertura en la otra.

### API de comprobación {#checking-apis}

| Punto de entrada | Rol |
|------------------|-----|
| `infer` | Inferir el tipo de un término con nombre a partir de su contexto y registro de axiomas. |
| `verify_full` | Comprobar la formación del objetivo y comparar el tipo de la prueba con el objetivo en el fragmento libre de inductivos. |
| `infer_with_inductives` | Inferir con un registro explícito de declaraciones inductivas. |
| `verify_with_inductives` | Comprobar la formación del objetivo y una prueba frente a ese registro. |
| `replay_smt_cert` | Reconstruir el testigo de un certificado soportado; el veredicto de un solucionador por sí solo es insuficiente. |

La eliminación inductiva ordinaria comprueba la familia completa de ramas, la
propiedad del constructor, la instanciación de parámetros y las hipótesis recursivas.
Los constructores portan su declaración propietaria; una variable local con la misma
grafía no es un constructor. Los campos recursivos provienen de la declaración antes
de la sustitución de parámetros. La recursión anidada exige positividad estricta
comprobada desde la definición del contenedor, en lugar de asumirse a partir de su
nombre.

La conversión de tipos preserva el enlace léxico y distingue las variables libres de
las ligadas. Los parámetros de tipo y los campos de constructor deben respetar el
universo de la declaración. El esquema de declaraciones aún no proporciona un
telescopio de parámetros de universo separado para cada parámetro de tipo de dato.

Las declaraciones se comprueban antes de su admisión. Las definiciones transparentes
deben tener cuerpos cerrados y bien tipados en sus tipos declarados. Los inductivos
mutuamente dependientes se admiten de manera atómica tras comprobar los tipos de los
campos, los límites de universo, el ámbito de los parámetros y la positividad estricta
frente a cada miembro del grupo. Los nombres de tipo desconocidos constituyen
errores. Los registros conservan las identidades de dependencia y rechazan un entorno
posterior que reemplace una dependencia por otra declaración con el mismo nombre.

La eliminación de cocientes admite aplicaciones que respetan la relación hacia un
tipo resultado constante. `QuotElim` porta una prueba explícita `respect`: las
entradas relacionadas deben producir salidas iguales. La formación, la introducción,
la función de casos y esa prueba se comprueban en el núcleo. Un motivo de cociente
genuinamente dependiente se rechaza hasta que se admita la coherencia del transporte
dependiente. El transporte ordinario comprueba que el camino relaciona tipos y que el
valor habita su tipo origen.

### Base de cómputo confiable {#trusted-computing-base}

Una afirmación de prueba depende del comprobador efectivamente invocado, de su
implementación y entorno de ejecución, y de cualquier supuesto suministrado mediante
su contexto o registro de axiomas. La reproducción independiente añade una
comprobación separada únicamente para el enunciado exacto y la representación de
certificado que acepta. El compilador de Rust, las dependencias enlazadas y el
entorno de ejecución siguen formando parte de la frontera nativa de comprobación.

Las tácticas, la elaboración y la búsqueda mediante solucionadores están destinadas a
producir evidencia para su comprobación. Su salida, una entrada de auditoría o un
árbol de prueba diagnóstico reconstruido no constituyen por sí mismos aceptación de la
prueba. Véase [honestidad de pruebas](/es/docs/verification/proof-honesty) para la
distinción entre evidencia y metadatos de auditoría.

### Limitaciones actuales {#current-limitations}

La eliminación inductiva superior se rechaza porque la API de términos con nombre
aún no comprueba la evidencia de coherencia de caminos requerida. Sus datos de
declaración y firma no deben interpretarse como una prueba inductiva superior
aceptada.

El cálculo de certificados portables admite declaraciones inductivas de primer orden,
constructores con propietario, inducción dependiente y definiciones locales
transparentes. Sus comprobadores por sustitución y por normalización mediante
evaluación y el comprobador de referencia independiente en Lean reproducen este
fragmento. Los campos recursivos directos reciben hipótesis de inducción explícitas.
Los tipos de campos de constructor pueden depender de campos precedentes; la
construcción sustituye sus valores reales y la inducción preserva esas dependencias
al insertar hipótesis recursivas. Las autorreferencias y referencias hacia adelante en
los tipos de campos se rechazan. Las familias indexadas portan un telescopio de
índices comprobado, índices de resultado de constructor y campos recursivos directos
en índices explícitos. Sus motivos de inducción cuantifican tanto sobre índices como
sobre valores. Los grupos mutuamente recursivos y la recursión anidada o con valores
de función permanecen fuera de este fragmento portable. Las declaraciones con nombre
deben traducirse y comprobarse; no se convierten automáticamente en certificados
portables. La eliminación general de registros dependientes y los controles con
evidencia alterada se reproducen mediante
`verification/certificates/check_dependent_constructors.py`. La preservación general
de longitud de vectores indexados y los controles de índices malformados se
reproducen mediante `verification/certificates/check_indexed_induction.py`.

La introducción de pares dependientes utiliza la familia esperada: para un objetivo
`Σ(y : A). B(y)`, el comprobador verifica el primer valor en `A` y el segundo en
`B(first)`. Este tipo esperado se propaga a través de funciones, argumentos, campos de
constructor, ramas de inducción y eliminación de identidad. Un testigo emparejado con
evidencia sobre un valor distinto se rechaza. Los algoritmos portables de sustitución y
normalización mediante evaluación y la reproducción independiente en Lean comprueban
estas reglas. Esto no establece la solidez completa del comprobador ni amplía la
gramática de declaraciones inductivas admitida.

Las familias esperadas también alcanzan a las introducciones mediante definiciones
locales transparentes, incluidas cadenas de alias y usos bajo ligadores posteriores.
Cada definición se comprueba antes de su uso, incluso cuando no se utiliza. Esto no
refina el tipo declarado de un resultado de función arbitrario ni de un supuesto de
contexto: estos conservan sus tipos declarados. Normalizar una expresión sin
comprobar borraría obligaciones relevantes.

El comprobador de referencia en Lean usa operaciones totales para el recorrido de
ligadores, la sustitución y la reducción débil de cabeza acotada por combustible.
Pruebas generales establecen la composición de recorridos, la cancelación de
elevación/descenso y la sustitución tras insertar un ligador fresco, incluidos campos
de tipos de datos anidados. Estas pruebas conciernen a las operaciones ejecutables
sobre términos; la preservación de tipos, el algoritmo completo de comprobación y la
correspondencia con la implementación en Rust siguen siendo obligaciones separadas.
El módulo de prueba es `VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` demuestra la preservación de ámbito bajo extensión de
contexto, elevación y sustitución, y que todo certificado aceptado por el verificador
de referencia tiene una prueba y un objetivo cerrados. La admisión nativa y la
reproducción independiente comprueban el ámbito antes de la normalización. El ámbito
establece que las variables están ligadas; no establece tipado ni solidez lógica.

`VerumExternalReplay.ReductionScope` demuestra que toda reducción débil de cabeza
acotada por combustible preserva el ámbito, incluidas la inducción sobre
constructores y las ejecuciones truncadas. `VerumExternalReplay.ReductionSemantics`
conecta todo resultado del evaluador con una secuencia finita de pasos explícitos
beta, let, proyección, transporte de identidad e inducción. Las reglas no asumen la
corrección del evaluador. El agotamiento de combustible puede dejar un término
reducible, por lo que la alcanzabilidad no implica normalidad. Estos resultados aún no
establecen la preservación de tipos ni la correspondencia con el comprobador en Rust.

Los certificados de política de ejecución también comprueban la identidad condicional
de acción y continuación, la preservación de colas externas, el rechazo de crédito tras
error o desenrollado (`unwind`), y la preservación de recibos a través de la
interpretación. Una interpretación fallida sigue siendo inadmisible tras
transformaciones posteriores. La confirmación de transporte y la elegibilidad para el
crédito de resultado son hechos distintos. Estas son leyes generales del modelo
explícito de políticas, comprobadas junto con controles de rechazo de políticas
alteradas; la correspondencia con el código de aplicación, el consumo afín, la
fidelidad de adaptadores y la entrega duradera siguen siendo obligaciones separadas.
El punto de entrada reproducible es
`verification/certificates/check_dispatch_contract.py`.

La localidad del soporte de candidatos se comprueba como un contrato condicional
separado. En un candidato válido fijo, preservar la pertenencia y los testigos de
soporte sobre un dominio admitido no vacío preserva la admisión de ese mismo dominio.
El soporte temporal y de eventos puede tener testigos distintos. La selección a partir
del conjunto elegible conserva la pertenencia al universo completo de situaciones; la
comparación de identidad exige el mismo dominio y contexto de puntuación. Estas leyes
a nivel de predicado no demuestran umbrales aritméticos, confianza estadística,
completitud del optimizador ni correspondencia con la aplicación. Ampliar el universo
completo puede cambiar el costo de selección. El punto de entrada reproducible del
comprobador es `verification/certificates/check_candidate_locality.py`.

La ejecución finita general y la preservación de observaciones se comprueban mediante
este fragmento. El enunciado exige conmutación de pasos en cada acción admisible
ejecutada y preserva los estados visitados, la terminación y las cargas útiles de
rechazo. No establece selección de programas, aprendizaje, efectos externos reales ni
la correspondencia de una implementación arbitraria con esas premisas. Véase
[certificados generales de traza](/es/docs/architecture/differential-lean-checker#general-trace-certificates).

La inicialización retrospectiva posee un criterio constructivo: en cada fibra de
historia alcanzable ocupada, el estado consultado tiene un valor compatible único si
y solo si la consulta es constante en esa fibra. No se requiere ningún valor para un
diagnóstico inalcanzable. El refinamiento transporta toda la familia de estados
compatibles conservando cada testigo de historia; no selecciona un representante
arbitrario ni restablece el estado a un valor predeterminado. Estos enunciados se
demuestran en `VerumExternalReplay.DiagnosticFactorization` y se reproducen de forma
nativa mediante `verification/certificates/check_diagnostic_fibres.py`. El criterio
de unicidad no proporciona por sí mismo un algoritmo ejecutable de reconstrucción.

Los transportes exactos de un paso también se componen: si cada inmersión conmuta con
su ejecución parcial mediante `Option.map`, su composición también lo hace. La
definición (`definedness`) se preserva y se refleja; la inyectividad de la composición
exige adicionalmente la inyectividad de ambas inmersiones. Estas leyes condicionales
tienen pruebas directas en Lean en `VerumExternalReplay.ExactTransports` y
reproducción portable mediante `verification/certificates/check_exact_transports.py`.
No verifican una gramática de adquisición, un aprendiz, una implementación ni la
generalización empírica.

Los programas finitos tipados con registros tienen un teorema de preservación
estructural separado en `VerumExternalReplay.TypedPrograms`. Las referencias indexadas
por contexto permiten entradas y registros anteriores, incluidos resultados intermedios
compartidos; las listas heterogéneas de argumentos hacen cumplir la firma de cada
primitiva. La traducción expande cada primitiva origen en un programa destino finito,
con sustitución que evita capturas y empalme de continuaciones. Dada una
correspondencia exacta de primitivas y literales, el teorema preserva todo el
resultado de ejecución `Option` sobre cada entrada traducida, incluido el fallo en
una instrucción cuyo resultado no se utiliza.

Las clases (`sorts`) origen y destino pueden diferir, y múltiples clases origen pueden
asignarse a la misma clase destino. El reetiquetado de registros preserva las
posiciones, y los programas expandidos pueden usar clases intermedias fuera de la
imagen de esa aplicación. La definición se preserva y se refleja; el reflejo de un
resultado particular exige adicionalmente una traducción inyectiva de valores para esa
clase resultado. Estos enunciados cubren operaciones parciales deterministas puras y
programas ansiosos (`eager`) finitos. No establecen efectos, ejecución recursiva,
costos de recursos ni correspondencia con el compilador/entorno de ejecución. La
reproducción y los controles con pruebas alteradas están disponibles mediante
`verification/external/lean/check_typed_programs.py`.

`ProgramTotality` deriva condiciones exactas de éxito a partir de este IR tipado. Un
certificado proporciona una precondición de entrada y una relación de salida; su
precondición más débil se cumple exactamente cuando el evaluador existente devuelve un
valor que satisface esa relación. Las pruebas de dominio de primitivas se componen con
contratos de continuación y empalmes de programas demostrados. La misma condición se
aplica a través de la reducción (`lowering`) de código finito, por lo que las llamadas
fallidas no usadas, los operandos sin resolver y los destinatarios ausentes no pueden
desaparecer de un argumento de totalidad. Las condiciones cerradas son decidibles
cuando el predicado de salida es decidible. Estas leyes cubren código ansioso finito;
la finalización nativa de recursos, la ejecución recursiva y la correspondencia de
`Branch`/`Fold` necesitan pruebas separadas.

El cálculo portable nativo comprueba la misma ley general de preservación de macros,
incluidos sus corolarios de definición y reflejo inyectivo de resultados. Las
referencias indexadas por contexto, los entornos heterogéneos, la sustitución y el
empalme de continuaciones son definiciones comprobadas ordinarias. Los entornos son
productos dependientes derivados; las pruebas usan inducción estructural y transporte
de identidad sin asumir extensionalidad funcional. Tanto los algoritmos nativos como
el comprobador independiente de reproducción en Lean validan los certificados generados
mediante `verification/certificates/check_typed_programs.py`. Los controles de
evidencia modificada rechazan premisas de correspondencia e inyectividad omitidas. Los
controles de ejecución cubren clases origen fusionadas, clases intermedias exclusivas
del destino, instrucciones fallidas sin usar y captura de registros.

El certificado nativo cuantifica sobre portadores de clases y valores del universo
base; el teorema directo en Lean permite niveles de universo independientes. Estos son
resultados de preservación de modelos. La correspondencia con la elaboración del
lenguaje fuente y el compilador/entorno de ejecución reales sigue siendo una obligación
separada. Un productor de certificados con nombre no es el elaborador del lenguaje
fuente de Verum.

Los observadores parciales puros usan un estado inicial, una operación de actualización
y una operación de lectura separada. La reproducción coincide con el plegado en línea
sobre cada historia finita ordenada de eventos. La conmutación del estado inicial, la
actualización y la lectura implican la preservación exacta de la observación y el
reflejo de la definición; estos transportes se componen. Los productos exigen ambos
componentes: sus dominios de actualización y lectura son las intersecciones de los
respectivos dominios de los componentes. Una lectura indefinida no bloquea en silencio
las actualizaciones de estado, y un producto pendiente no puede devolver únicamente la
salida de un componente.

Los observadores pueden compartir la ejecución de actualizaciones cuando tienen
estados iniciales iguales y actualizaciones parciales deterministas puras
extensionalmente iguales sobre la misma historia ordenada.
`VerumExternalReplay/SharedUpdates.lean` demuestra que cada lectura separada recibe
el mismo estado resultante. Una actualización fallida conserva su posición de primer
fallo, el estado precedente, el evento de entrada y el error; anexar eventos no puede
borrar ni reemplazar ese rechazo. Nombres iguales, hashes o salidas muestreadas no
establecen la premisa, y el estado mutable oculto del host la invalida. Estas leyes
justifican factorizar el cómputo del modelo; la propiedad nativa, la planificación y
los costos de recursos siguen necesitando evidencia independiente de correspondencia.

`VerumExternalReplay/SealedAppend.lean` vincula la evidencia de anexado comprobada al
origen, a las identidades exactas de historia predecesora y sucesora, y a la longitud
completa del prefijo. Contenidos iguales bajo identidades distintas no permiten la
reutilización. La evidencia faltante selecciona el recorrido existente; la evidencia
discordante rechaza la frontera. La inducción sobre fronteras aceptadas contiguas
preserva el origen y los eventos originales. Continuar el evaluador de actualización
existente sobre el sufijo exacto preserva su resultado, incluido el primer rechazo.
Estas leyes requieren historias inmutables e igualdad de eventos lícita y estable; un
`Arc` no demuestra por sí solo ninguna de las dos premisas. La contabilidad nativa de
trabajo y la propiedad retenida siguen siendo comprobaciones separadas.

`VerumExternalReplay/PersistentEvents.lean` conecta bosques inmutables de fragmentos
(`chunk forests`) con listas ordenadas de eventos. Cada rama debe almacenar en caché
su conteo exacto de eventos, y la longitud externa de una instantánea debe ser igual a
la suma sobre sus raíces. Bajo estos invariantes, la búsqueda en árbol e instantánea
coincide con la indexación de listas, incluida la frontera final. Las fusiones
ordenadas de acarreo preservan el predecesor seguido del nuevo sufijo; los anexados
completados preservan los índices antiguos y exponen los índices del sufijo con el
desplazamiento correcto. Continuar el evaluador de actualización compartido preserva
por tanto su resultado y su primer rechazo. Distintos tamaños de fragmento y
bifurcaciones retenidas no cambian la secuencia de eventos. Vincular identidades de
eventos con propietarios reales en tiempo de ejecución, comprobar transiciones
nativas y justificar cotas de equilibrio o recursos son obligaciones separadas. Estas
leyes de representación no reemplazan la comprobación pagada de igualdad de prefijos.

`check_persistent_history_export.py` comprueba operaciones de anexado nativas
congeladas frente a esta representación, conservando identidades exactas de
instantánea, nodo y propietario de entrada. Comprueba los rechazos de trabajo, el
orden de publicación, la indexación y los conteos de propietarios retenidos; las
capacidades de almacenamiento reportadas se comprueban solo como cotas inferiores.
Campos de ciclo de vida faltantes o esquemas desconocidos rechazan la reproducción.
El esquema de borde más rico también comprueba los propietarios de anexado devueltos,
el envenenamiento tras un desenrollado del medidor de trabajo, el comportamiento de
reintento y los límites de iteradores mixtos hacia adelante y hacia atrás. Las
etiquetas no sustituyen la identidad del propietario; el tiempo de vida del cursor
sigue las operaciones registradas. Estas exportaciones finitas usan orígenes
abstractos y no establecen propiedad física en tiempo de ejecución, comportamiento
arbitrario de pánico ni corrección de todo el motor.

`check_periodic_routing_export.py` comprueba una proyección separada de enrutamiento
automático nativo: cada acción física recibe como máximo su único arrendamiento de
adquisición, las fronteras periódicas preservan al propietario pendiente y un primer
rechazo de retención permanece adherente. Los recibos liquidados deben conservar sus
concesiones reales y coincidir con los totales del libro mayor. Las ejecuciones
nativas independientes cubren derecho cero, un materializador pausado y rechazo de
capacidad a través de múltiples ventanas de retención. Estas ejecuciones no tienen
titulares instalados; no establecen decisiones de retención de titulares ni de daño,
propiedad oculta de la VM ni un teorema universal de refinamiento.

`VerumExternalReplay/ObservableLasso.lean` cubre una trayectoria autónoma de estados
finitos que se cierra al regresar a un estado anterior. Para estados `0..n-1` que se
cierran en `r`, la proyección cronológica `i mod p` preserva cada transición
exactamente cuando el período positivo `p` divide a `n-r`. Hacer coincidir la
etiqueta exacta de cada estado con la etiqueta en `i mod p` preserva entonces todas
las observaciones finitas mediante el modelo de ejecución compartido. Se permite un
transitorio interno invisible: los estados `0,1,2,1,2,…` con etiquetas `0,1,0` producen
el ciclo observable puro `0,1,0,1,…`.

El menor candidato válido es el menor período positivo de toda la palabra observable
infinita. Recíprocamente, cualquier período observable puro positivo implica que la
longitud del ciclo bruto es un candidato válido, por lo que el rechazo exhaustivo de
la familia acotada de candidatos demuestra la ausencia de periodicidad pura. La prueba
usa periodicidad bajo restos y máximos comunes divisores; no infiere un período a
partir únicamente de una muestra finita. Un período observable arbitrario no mínimo
no tiene por qué dividir la longitud del ciclo concreto. El uso nativo requiere un
portador cerrado completo, etiquetas inmutables exactas y correspondencia con la
ejecución real de actualización y lectura. La vinculación de revisiones y la propiedad
de publicación actual son obligaciones adicionales; estos resultados no establecen el
período de un entorno físico ni la eficiencia de adquisición.

La construcción de observadores especializa el teorema de programas tipados a filas
heterogéneas arbitrarias de entrada de eventos y consultas de lectura. La sustitución
de registros representa la vinculación explícita de entradas, incluidas referencias
repetidas o reordenadas. Tanto los comprobadores nativos como la reproducción
independiente en Lean validan los certificados completos de preservación de
observadores y de definición de programas tipados mediante
`verification/certificates/check_partial_observers.py`. Los teoremas directos en Lean
y los controles de prueba causal se comprueban mediante
`verification/external/lean/check_partial_observers.py`. La preservación de estados
visitados también reutiliza el modelo de ejecución de refinamiento conservativo.

Cada teorema concierne a una historia ordenada desde su origen declarado. Las
historias independientes no pueden combinarse sumando sus estados finales, y un
estado suficiente para un observador no tiene por qué sustentar a otro observador.
Estos resultados asumen la correspondencia declarada de primitivas puras y entradas.
No establecen un aprendiz, un adaptador concreto en tiempo de ejecución, la
procedencia física de los eventos ni los costos de recursos. La indefinición semántica
y los presupuestos agotados de comprobación o ejecución son conceptos distintos.

El formato de exportación de observadores soportado puede comprobarse frente a este
modelo con `verification/external/lean/check_observer_export.py`. La extracción
preserva árboles finitos de código con propietario, llamadas léxicas, aridad
declarada de operandos, cada instrucción ansiosa, salida explícita o del último
registro, y vinculaciones ordenadas de entradas. La reducción (`lowering`) usa
sustitución de registros y empalme comprobados. El modelo semántico concreto
representa aritmética comprobada de 64 bits, empaquetado de bytes truncado y rechazos
exactos de primitivas. Las clasificaciones suministradas de rechazo de primitivas se
comprueban explícitamente; un rechazo por recursos no puede sustituirse por
indefinición semántica.

El modelo operacional conserva posiciones de parada, registros prefijo, conteos de
despacho y contabilidad estructural de trabajo. La admisión de observadores comprueba
el ancho de interfaz y de entrada, comparte la asignación de despachos entre lecturas
y actualizaciones, y cobra la selección de raíz por separado de la ejecución del
cuerpo. El teorema `execute_projection` en
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
demuestra que toda ejecución finita que completa o es rechazada semánticamente tiene
el mismo resultado parcial que la reducción tipada. Una detención por presupuesto no
ofrece conclusión alguna sobre la definición del cómputo puro.

Cada igualdad exportada es comprobada por el núcleo de Lean frente a una instantánea
privada del modelo. Los informes conservan las fuentes de prueba, identifican los
bytes del modelo, de la exportación y del comprobador, y auditan los axiomas de los
teoremas. Una reejecución fallida reemplaza un veredicto anterior; solo un informe
completo con `status: verified` establece aceptación. Por tanto, las observaciones
reales pueden comprobarse en busca de rechazos exactos y trabajo acumulado, incluidos
fallos después de completarse un cuerpo. Esta contabilidad modela el medidor acotado
exportado y contadores de 64 bits, con vinculaciones válidas y estados de presupuesto
alcanzables. No establece comportamiento arbitrario de medidores, cotas físicas de
tiempo o memoria, propiedad externa, comportamiento de pánico ni procedencia de
eventos. La conformidad finita es distinta de una prueba universal del entorno de
ejecución externo y de la reproducción nativa de certificados Verum.

El modelo de ciclo de vida en `VerumExternalReplay/ObserverOwnership.lean` comprueba
la identidad de instancia antes que la identidad de estado. Una confirmación (`commit`)
rechazada conserva su preparación original y deja el destino sin cambios. Una nueva
asignación de estado invalida preparaciones anteriores incluso cuando su valor no
cambia. Las lecturas conservan su corte inmutable; una bifurcación tiene un
propietario de instancia independiente. Relacionar estas identidades con asignaciones
vivas y constructores privados es una obligación explícita de implementación externa;
el modelo no establece seguridad de memoria afín ni comportamiento de pánico.

`VerumExternalReplay/ObserverInstallation.lean` comprueba la ruta de instalación
semántica: un prefijo receptor compatible no contiene huecos y se reproduce desde el
estado inicial de la definición. La historia retenida conflictiva bajo el mismo origen
se rechaza. Las comprobaciones de rechazo estructural preservan el orden nativo: un
corte inválido precede a las comparaciones de historia, las comparaciones de
entrenamiento preceden a las comparaciones frescas y el primer conflicto precede al
primer hueco. Los cortes son relativos al nacimiento del lenguaje de entrada en el
diario; una posición global de evento no puede sustituir a esa longitud relativa. La
admisión, la fidelidad de origen y los rechazos de recursos en tiempo de ejecución
siguen siendo obligaciones separadas.

`VerumExternalReplay/ExactNames.lean` demuestra que una tabla de solo anexado de
claves exactas asigna nombres estables e inyectivos dentro de un único espacio de
nombres compartido. Una clave puede contener tanto la entrada completa como una salida
estructurada arbitraria. Los nombres existentes permanecen disponibles al alcanzar la
capacidad; rechazar una clave nueva preserva la tabla. Las bifurcaciones deben
compartir el espacio de nombres para que estas garantías se apliquen entre ramas.
Tablas independientes pueden asignar el mismo número a claves diferentes, por lo que
etiquetas numéricas de época iguales por sí solas no establecen propiedad común. Estas
son leyes generales del modelo; las observaciones de implementación congeladas se
comprueban por separado.

`verification/external/lean/check_lifecycle_export.py` comprueba la exportación de
ciclo de vida separada. Preserva valores estructurados completos, identidades de
origen tipadas, historias ordenadas y clases de identidad de asignación retenidas. Los
propietarios repetidos deben conservar sus definiciones y cargas útiles inmutables;
las bifurcaciones y preparaciones nuevas deben tener identidades frescas. La
instalación se reproduce independientemente a partir del prefijo receptor. Las
comprobaciones de nombrado conservan la tabla compartida entre observaciones y
comprueban los cargos por comparación y el comportamiento de rechazo.

Una invocación reanudable puede reportar `Suspended` con su fase de observador, motivo
de rechazo de trabajo o despacho, conteo acumulado de despachos y presencia explícita
de error de medidor. El comprobador de ciclo de vida preserva esto como un rechazo de
recursos sin construir un informe de ejecución. Comprueba la monotonía observable del
presupuesto y acota el delta de despacho de la concesión actual mediante el conteo
acumulado de invocaciones. Estos metadatos no portan los marcos retenidos, operandos
ni propiedad necesarios para reanudar. La corrección de la continuación exige evidencia
separada de transición de estado; la reproducción heredada de ejecuciones completadas
no la establece.

`verification/external/lean/check_transfer_export.py` comprueba código transferido
frente a la tarjeta portable original y su terna correlacionada declarada de
inicializador/actualización/lectura. El puntuador exacto preserva el alfabeto
congelado completo para cada contexto, incluidos resultados no observados, y agrupa
los hijos por valores completos de lectura dentro de cada contexto. Comprueba el KT
hijo frente tanto al KT padre como a la máxima verosimilitud empírica del padre,
usando aritmética exacta y umbrales estrictos de selección y riesgo. La confirmación
compara la puntuación conjunta con el entrenamiento y aplica los umbrales de la familia
original; no exige que la puntuación únicamente fresca apruebe de forma independiente.
Un receptor instalado debe haber adquirido el entrenamiento y confirmado la validación
conjunta; recalcular correctamente una decisión negativa no establece admisión.

La instalación y el estado actual son fronteras de reproducción separadas. El
comprobador pliega el prefijo de instalación original y la historia actual completa
frente a sus respectivos cortes retenidos, comprueba prefijos inmutables y evidencia
posterior, y rechaza una instantánea emparejada con la historia equivocada. La
publicación bifurca al observador instalado, por lo que el propietario publicado
difiere del propietario de instalación retenido. Sin observaciones de transición,
estas comprobaciones establecen únicamente valores en los extremos y separación de
identidades. Cuando se suministra la traza nativa original, el comprobador sigue las
confirmaciones de puesta al día, la bifurcación de publicación y las lecturas en su
orden real. Toda confirmación exitosa debe consumir el siguiente evento de historia
retenida. Sus cortes anterior/posterior, valores completos y el informe de ejecución
del cuerpo expuesto deben coincidir con el modelo independiente; las transiciones
faltantes, las identidades reutilizadas y los informes modificados se rechazan.

Los informes del cuerpo se reproducen con suficiente trabajo del modelo. No
reconstruyen el presupuesto nativo de trabajo ni certifican costos de asignación. El
adaptador tampoco establece procedencia física de eventos, transiciones rechazadas u
observadas, validez arbitraria de tiempos de detención ni límites de ingreso de
letras completas.

`VerumExternalReplay/RetainedExecution.lean` dota a la VM retenida de marcos
explícitos, ámbitos léxicos, registros, prefijos de argumentos resueltos y fases de
instrucción. Una vista de origen inmutable suministra el despacho, los operandos y la
salida seleccionada de cada ámbito. El adaptador de código finito con propietario
preserva estas observaciones; resolver una instrucción no copia su lista de
instrucciones circundante. La ejecución atómica, por fases y sin medidor comparte las
mismas transiciones y la misma interfaz de origen. `RetainedExecutionTrace.lean`
demuestra que los servicios completados desde el mismo estado y con semántica fija
tienen estados finales idénticos y resultados ordenados de retrollamada (`callback`),
sin importar el particionado. También demuestra asignaciones originales inmutables,
uso monótono y contabilidad exacta a través de concesiones. Los intentos rechazados
permanecen en la historia del servicio; las concesiones atómicas descartadas de
tamaño insuficiente no se suman para formar una instrucción admitida. Estas son leyes
del modelo; su aplicación a una implementación exige observaciones originales de
transición y un adaptador semántico explícito.

`VerumExternalReplay/WorkDrain.lean` proporciona un contrato de terminación y
composición para un servicio que drena una concesión de trabajo existente. Toda
retrollamada que continúa debe reducir el trabajo restante o disminuir un rango de fase
retenido con trabajo sin cambios. Los pasos pagados pueden restablecer el rango; los
traspasos no pagados no pueden formar un ciclo. Una retrollamada puede en su lugar
ceder el control explícitamente (`yield`), preservando su estado y devolviendo el
control sin afirmar finalización. Las concesiones cero nunca invocan la retrollamada,
y las cesiones, los resultados completados y los rechazos conservan su estado exacto,
el trabajo restante y los efectos ordenados.

`GuardedDrain.lean` construye este contrato de progreso a partir de una guarda en
tiempo de ejecución. Una retrollamada pendiente que incrementa el trabajo se rechaza;
una que no gasta trabajo y no disminuye su rango cede el control. La guarda conserva
todo el estado, trabajo y efectos de la retrollamada, y preserva los resultados
listos/rechazados ya devueltos. No oculta un medidor inválido recortando su valor. Por
tanto, la contabilidad acotada de trabajo sigue exigiendo un medidor monótono. Una
codificación finita demostrada de rangos preserva la comparación lexicográfica de un
ordinal acotado invertido, nivel de ciclo de vida y fase local, sin añadir aritmética
a la implementación nativa. Invertir un ordinal no acotado no proporcionaría el mismo
argumento de terminación.

El controlador usa directamente la retrollamada suministrada, sin un límite arbitrario
de iteraciones ni un cargo adicional para el bucle externo. Las pruebas componen
invariantes de retrollamada, contabilidad y correspondencia de transiciones, y rechazan
una ejecución truncada que aún tiene trabajo y progreso pendiente. Aplicar este
contrato a un servicio nativo requiere evidencia de su rango de progreso y de cada
retrollamada real, incluidos los rechazos de recursos. Contadores finales iguales o
una reproducción de un bucle interno de puntuación por sí solos no establecen esa
correspondencia. El contrato tampoco demuestra una cota de tiempo de reloj de pared ni
la terminación dentro de retrollamadas externas.

`check_guarded_driver_export.py` comprueba observaciones congeladas del controlador
nativo frente a `GuardedDrainTrace.lean`: cada concesión de trabajo, par trabajo/rango
de retrollamada y cesión explícita o agotamiento debe seguir la guarda y preservar la
continuidad dentro de su concesión. Una concesión cero no puede contener una
retrollamada. Estas comprobaciones usan los rangos finitos de ordinal, nivel y fase
de la representación nativa exportada. La procedencia del código fuente y del binario
debe establecerse por separado. Los retornos externos listos y rechazados siguen la
rama fuente inspeccionada; el paquete no observa esos valores de retorno externos por
separado. Las proyecciones de rango también omiten las cargas útiles retenidas de
transacción, por lo que esta reproducción no establece la propiedad completa del
receptor ni de la VM.

`check_service_export.py` comprueba operaciones reales dentro de un servicio retenido:
finalización de validación, la compuerta de publicación pagada, la preparación del
receptor y la instalación. Toda operación exportada debe unirse con la proyección
completa de instantánea de su predecesora. El comprobador de controlador existente
verifica el consumo de trabajo, el progreso de fase y la detención; los resultados
externos observados por separado deben coincidir con la operación final. Las
concesiones cero no contienen operaciones, y tanto los errores de publicación como los
receptores bloqueados conservan sus hechos reales de trabajo y propiedad.

El adaptador comprueba identidades de intento, definición, publicación, admisión de
firma y piso instalado dentro de cada traza. El linaje físico y el ordinal permanecen
fijos durante el servicio; la instalación avanza la época de salida conservando la
vinculación de origen original. Las identidades `Arc` son etiquetas opacas locales al
proceso, por lo que ejecuciones independientes se comparan mediante un renombramiento
biyectivo dentro de cada traza. El resultado de publicación soportado conserva una
firma en espera de su origen. Las instantáneas omiten cargas útiles de VM, estado de
asignación y otras entradas de cola; estas comprobaciones establecen la correspondencia
exportada de control y propiedad, no el refinamiento completo de la VM, la corrección
FIFO ni la terminación dentro de una retrollamada.

`check_preaction_export.py` comprueba la frontera de registro expuesta. Un predictor
retenido debe coincidir con sus asignaciones de consulta/evento, y la guarda nativa de
instantánea actual debe coincidir con la revisión del predictor y las identidades de
puntuación aprendida. Los propietarios bifurcados permanecen distintos incluso cuando
sus valores coinciden. `RetainedOwnership.lean` comprueba cada registro frente a su
vinculación anterior: las asignaciones retenidas de muestra, consulta, evento y
predictor no pueden cambiar bajo la misma clave de propietario/invocación. Una
eliminación o reemplazo observado retira esa vinculación, que no puede reaparecer más
adelante. Estas propiedades se componen a lo largo de toda la secuencia de puntos de
control aceptada, incluidas observaciones de propietarios no relacionados. Las
evaluaciones registradas y tardías se comparan con registros observados anteriormente
e identidades de invocación completadas. Los puntos de control de invocación
suministrados deben seguir el modelo de fases: la cancelación y la entrega desconocida
no pueden convertirse en finalización. El modelo proporciona una ruta de transición
posible entre puntos de control; las fases intermedias omitidas no se tratan como
observaciones.

El adaptador también comprueba que los rechazos expuestos de invocación y objetivo
preservan la frontera del entorno de ejecución, del registro y del receptor. El
predicado nativo de coincidencia de captura sigue siendo una observación: este paquete
no expone por separado sus entradas de igualdad de ranura y presencia. El constructor
privado del registro vincula el predictor con su instantánea; comprobar los campos
expuestos no demuestra ese constructor ni el asignador. Las cargas útiles pendientes de
transacción, la planificación de listas, la ejecución de VM y la aritmética de
puntuaciones requieren su propia evidencia. Una etiqueta de fase por sí sola no puede
establecer propiedad a través de predicción, observación y aprendizaje.

`verification/external/lean/check_retained_execution_export.py` reproduce
observaciones congeladas de máquina nativa frente a `RetainedNative.lean`. Comprueba
marcos vinculados al origen, operandos resueltos, orden de retrollamadas, guardas
activas, orden de admisión, cargos parciales de trabajo e informes de consumo. Las
llamadas a primitivas interrumpidas conservan su envenenamiento y el trabajo cobrado;
no se inventa ningún valor de retorno para un desenrollado. Las ejecuciones completas
y particionadas deben compartir su origen real, semántica y autoridad de entrada antes
de comparar sus estados finales y flujos de retrollamadas.

`verification/external/lean/check_retained_invocation_export.py` extiende esta frontera
a la llamada envolvente. Comprueba la propiedad retenida del corte y de la entrada,
los prefijos de vinculación pagados, la asignación original inmutable, los cargos de
despacho por servicio, la preservación de un cuerpo completado frente a trabajo de
salida denegado, y la lectura seleccionada o actualización preparada. Los valores de
vinculación y salida se reproducen independientemente en Lean; las clases de identidad
de asignación y las instantáneas intermedias de envoltura se comprueban mediante el
protocolo de extracción. Ninguno de los dos comprobadores autentica al exportador ni
demuestra pureza arbitraria de retrollamadas, éxito de asignación, comportamiento de
instalación y confirmación no observado, ni corrección nativa universal.

`VerumExternalReplay/AffineService.lean` separa la propiedad retenida, un resultado
consumido y el envenenamiento. Sus leyes genéricas demuestran que los reintentos
consumidos preservan el resultado previo y no pueden cambiar la carga útil ni emitir
efectos; el envenenamiento tiene precedencia sobre el consumo. La clasificación de
errores es independiente de la propiedad: un fallo terminal de recursos consume la
llamada, mientras que la suspensión en un límite original inmutable retiene el estado
sin prometer progreso adicional.

El adaptador de invocación preserva el defecto de estado terminal del esquema original
y admite explícitamente el esquema corregido. Los reintentos terminales corregidos
conservan `AlreadyReturned`, `Undefined` o `Resource` según corresponda, sin trabajo,
retrollamadas ni publicación repetidos. La reproducción vincula retornos normales y
guardas de entrada al modelo de ciclo de vida afín. Las observaciones preservadas
ejercitan reintentos a través de la llamada envolvente; no ejercitan la guarda
consumida de la invocación directa ni toda clasificación y proyección de reanudabilidad.
Esas ramas necesitan sus propias observaciones nativas. Superar estas reproducciones
finitas tampoco anula fallos en la ejecución de integración más amplia del productor.

`VerumExternalReplay/RetainedNames.lean` modela una comparación o inserción admitida
en un recorrido reanudable de nombres exactos. Su invariante de prefijo comprobado
sobrevive a anexados en la tabla compartida. El trabajo denegado preserva el cursor; el
nombrado exitoso se proyecta al internador exacto y preserva la inyectividad entre
ramas. Esto requiere la misma clave completa y propietario de espacio de nombres,
actualizaciones serializadas de solo anexado, comparación exacta y asignación exitosa.
No establece correspondencia con continuaciones nativas sin sus observaciones de
estado.

`verification/external/lean/check_retained_names_export.py` comprueba una exportación
separada de cursores nativos de nombrado tras la evaluación del cuerpo. Las
concesiones de cero y una unidad se comprueban frente a la transición de recorrido
retenido. La exportación porta las identidades reales del cursor y del propietario de
entrada, la consulta completa y el valor seleccionado, el corte nativo y el espacio de
nombres propiedad del cursor. Los anexados cronológicos de hermanos y las concesiones
de capacidad se comprueban frente a la misma tabla. Las instantáneas faltantes, las
claves sustituidas y el progreso no observado se rechazan. Esta frontera cubre el
nombrado; no verifica la evaluación precedente de la VM ni autentica las identidades
de puntero exportadas. CI reproduce las observaciones originales congeladas de cursor
nativo y rechaza propiedad de entrada, posiciones de recorrido, resultados hermanos,
tablas compartidas y fronteras de capacidad alterados. La consulta retenida también
debe compartir su propietario nativo real de entrada y contenido completo con la
llamada que produjo el valor seleccionado.

El adaptador semántico del observador adquirido modela operaciones comprobadas de 64
bits, trazas de eventos del más antiguo al más reciente, consultas y resultados
estructurados. La capacidad de traza de primitivas es un rechazo por recursos; la
ausencia de datos es indefinición semántica. Controles sintéticos positivos y de
exportación corrupta validan el comprobador en sí. La aceptación de una
implementación requiere que su exportación congelada real y sus identidades de
productor registradas superen la reproducción; esos controles por sí solos no son
evidencia en tiempo de ejecución. La frontera excluye fallos del asignador, medidores
arbitrarios, destinos de 32 bits, corrección del aprendizaje e inscripción por defecto.

Las versiones del adaptador son explícitas. `AcquiredV1` conserva el formato heredado
de eventos; `AcquiredV2` exige un campo opcional `pose` en cada evento y admite `Unit`,
`Zero`, `EmptyTrace`, `Identity`, `EventPose` y `QueryPose`. Una pose histórica
ausente produce un rechazo por datos faltantes, mientras que un cero presente es un
valor. Versiones, primitivas, campos desconocidos y combinaciones de versiones no
admitidas se rechazan; los campos nuevos nunca se infieren del estado vivo actual.

`VerumExternalReplay/SensoryPort.lean` especifica instantáneas sensoriales inmutables
como bytes exactos de esquema y cuerpo capturados con la observación. La presencia del
puerto forma parte de la identidad de la interfaz; el contenido de la carga útil sigue
siendo dato ordinario. Una carga útil vacía presente difiere de un puerto ausente. Las
lecturas de eventos y consultas exponen los mismos bytes capturados, y una bandera de
interfaz falsificada no puede fabricar datos faltantes. El modelo admite longitud en
bytes y acceso indexado sin interpretar el esquema ni recuperar contenido a partir de
una clave compacta.

Las pruebas preservan los valores capturados bajo futuros anexados de historia y
establecen concordancia entre actualizaciones en línea y reproducción sobre eventos
completos. La instalación rechaza una carga útil o presencia modificada incluso cuando
los campos escalares antiguos coinciden.
`verification/external/lean/check_sensory_export.py` reproduce exportaciones congeladas
de ciclo de vida sensorial nativo con una definición explícita `AcquiredV3`. El
formato usa `sensory: true` para un puerto fuente presente y un objeto esquema/cuerpo
para una carga útil capturada; los puertos y cargas útiles ausentes omiten el campo.
Un false explícito, null, valores que no sean bytes y campos desconocidos se rechazan.
El adaptador preserva los metadatos de interfaz falsificados de modo que el modelo
deba reproducir el rechazo por datos faltantes reportado. Los adaptadores heredados
conservan su vocabulario cerrado.

Las exportaciones conjuntas seleccionan el mismo adaptador explícito para
inicialización, gramáticas estructurales, programas materializados, estados retenidos y
reproducción de historia. `AcquiredV3` también admite puertos ordinarios sin datos
sensoriales y la primitiva comprobada `Succ`; declarar `AcquiredV2` no autoriza esa
primitiva. El nombrado estructural e indexado puede portar `declared_triples: null`,
pero una declaración de familia correlacionada no nula requiere su propio adaptador.
Los campos desconocidos siguen siendo errores.

La sección de reproducción física porta una definición y se vincula a la primera
instalación exitosa. La verificación comprueba el prefijo completo de historia
instalado, el plegado del sufijo desde el estado instalado, el plegado completo desde
el inicializador y la igualdad de los estados semánticos vivo y reproducido
reportados. Los rechazos por historia modificada conservan la solicitud de instalación
completa. Donde la exportación omite los cortes de instancia antes/después, no
suministra evidencia de preservación de marco vivo. Los valores de reproducción física
no tienen identificadores de propietario separados; cargas útiles iguales no
establecen identidad nominal. La propiedad se comprueba mediante las operaciones de
ciclo de vida que efectivamente suministran esos identificadores. Estas
comprobaciones finitas y leyes universales del modelo no establecen el tiempo de
captura nativa de dispositivos, la propiedad del asignador ni la correspondencia para
ejecuciones nativas arbitrarias.


`VerumExternalReplay/SignatureCatalogues.lean` separa la publicación inmutable de
firmas de la selección específica del consumidor de llamadas iniciales, de
actualización y de lectura. La identidad de origen y la semántica de ejecución deben
coincidir antes de incluir cualquier fase. Una discordancia de puertos puede excluir
la actualización o la lectura conservando el inicializador. Las leyes universales de
proyección preservan el orden y las identidades exactas de firma y cuerpo; números de
versión iguales o programas impresos iguales no pueden sustituir a los propietarios
nominales.

`verification/external/lean/check_signature_catalogue_export.py` reproduce de forma
independiente las transiciones de catálogo exportadas. Comprueba el recorrido de
padres, índices de fase, identidad de cuerpo, aridad, trabajo pagado, rechazo de
capacidad y traspaso de constructor. Una continuación debe comenzar en un estado
retenido observado bajo el mismo origen, semántica y puertos; la capacidad puede
aumentar al reintentar. El traspaso exitoso exige un catálogo completo y no tomado, y
cambia únicamente su estado de tomado. Los fallos de asignación no se modelan como
rechazos de capacidad.

El informe de reproducción separa eventos de catálogo comprobados de eventos no
comprobados de publicación, enlazado, puesta en cola, congelación y ejecución. Su
evidencia finita no establece ejecución arbitraria de la VM ni admisión empírica. La
exportación conserva propietarios de firma y cuerpo, pero no identifica cada instancia
mutable de biblioteca tras completarse el recorrido. En consecuencia, valores de
estado retenido coincidentes no pueden autenticar la propiedad entre instancias
distintas con contenidos idénticos.


`VerumExternalReplay/SourceCalibration.lean` modela la calibración propiedad del
origen, comprobaciones acotadas previas al vuelo y propiedad de tokens preparados. Su
relación de representación compara pertenencia al soporte preservando metadatos
exactos de origen, revisión y propietario; los mapas nativos ordenados no tienen por
qué igualar listas en orden de inserción.

`verification/external/lean/check_source_calibration_export.py` comprueba transiciones
de perfil congeladas, rechazos tipados previos al vuelo, instantáneas inmutables de
declaración y tartamudeo de servicio (`service stuttering`). Su exportación de
calibración versionada añade ordinales de reserva prospectivos e identidades de fila
de apertura. El modelo de reserva existente comprueba que la declaración gasta el
siguiente ordinal antes de la admisión, que los intentos retenidos lo preservan y que
las observaciones físicas no asignan ni reembolsan una observación (`look`). Las filas
de apertura deben seguir la frontera de calibración congelada en orden de origen. El
esquema heredado sigue siendo estricto y no suministra tal evidencia. Estas son
proyecciones de los propietarios visibles del descubrimiento; no establecen un
inventario global de riesgo, identidad real de asignación ni fidelidad de carga útil
de fila. Los estados iniciales son fronteras suministradas. El informe identifica por
separado proyecciones de capa de corte faltantes, tokens preparados y espinas de
materializador: la concordancia de perfil por sí sola no puede establecer la propiedad
ni la causalidad de esas operaciones. La contabilidad lógica de trabajo no demuestra
el recorrido exacto de instantáneas. Estas comprobaciones establecen correspondencia
finita para la proyección indicada, sin demostrar la agenda completa del observador ni
la validez estadística.

`VerumExternalReplay/ActionCapture.lean` separa la observación del resultado de una
acción de una observación posterior de nacimiento reanudado. Cada una tiene presencia
opcional independiente; los datos terminales faltantes no pueden reconstruirse a partir
del estado actual o reanudado. Una acción fallida puede suministrar un resultado solo
cuando su terminal pertenece a la misma operación de acción y tiene ámbito de acción.
El fallo original, incluido su detalle de diagnóstico, sigue siendo un fallo. Los
datos reanudados exigen un resultado terminal exitoso con reanudación; no convierten
un reinicio fallido en éxito.

El objetivo semántico completo conserva la clase de resultado observada y los bytes
exactos de esquema/cuerpo. El estado de reanudación es separado. El sucesor que
continúa es el resultado para un paso o rechazo ordinario, el nacimiento distinto para
un reinicio exitoso, y está ausente tras un fallo o un terminal detenido. Una guarda de
sucesor compara exactamente dos observaciones presentes. Superarla con datos faltantes
no establece ninguna igualdad ni suministra bytes faltantes.

El modelo conserva el corte de despacho y la observación previa a la acción por
separado de la finalización. Rechaza la vinculación para una acción distinta y deriva
la consulta únicamente de la solicitud retenida. Iniciar una invocación limpia su
ranura de captura previa, incluso cuando el valor de acción se repite. La solicitud
conserva el valor completo de acción; una consulta sensorial usa un codificador de
bytes suministrado explícitamente. Esto no establece serialización inyectiva de tipos
de acción arbitrarios.

`VerumExternalReplay/ActionTargetWire.lean` codifica la clase de resultado y ambos
campos sensoriales delimitados por longitud. Su decodificador es una inversa por la
izquierda para campos cuyas longitudes caben en enteros sin signo de 64 bits, lo que
demuestra que codificaciones iguales implican objetivos semánticos iguales. Toda
materialización exitosa se decodifica al objetivo original y cabe en la capacidad
explícita total de bytes. Se admite todo el alfabeto de bytes; los campos vacíos
permanecen distintos de las observaciones ausentes. El éxito de la asignación nativa
es una obligación separada.

`verification/external/lean/check_action_capture_export.py` reproduce observaciones
congeladas y estructuradas de constructor y ejecución. Comprueba la aceptación del
constructor o el rechazo exacto, cada campo de captura devuelto, los bytes objetivo o
el rechazo por datos faltantes, la acción con valor de bytes despachada, la consulta
sensorial previa a la acción retenida y los bytes reales de admisión. La etapa de
fallo, el contexto y la causa se conservan como datos. El cargador JSON compartido
rechaza claves duplicadas y constantes numéricas no JSON como `NaN` e `Infinity`,
incluso en metadatos fuera de una proyección del modelo. El decodificador rechaza
campos desconocidos, resultados ambiguos y observaciones de capacidad del asignador
para las cuales esta exportación no suministra evidencia.

Estas observaciones finitas no establecen el momento nativo de captura, la igualdad
lícita para tipos de acción arbitrarios, la limpieza real de ranuras, las llamadas a
guardas de sucesor ni la fidelidad de adaptadores físicos. Las leyes generales
correspondientes del modelo siguen condicionadas a esas obligaciones de
implementación. Ni el formato de transmisión ni la reproducción establecen una regla de
decisión sobre pronósticos ni una normalización sobre un subconjunto recordado de
resultados posibles.

`verification/external/lean/check_joint_export.py` acepta una exportación conjunta
separada del productor. Recalcula el inicializador original y el informe de ejecución,
el estado del prefijo receptor, la transición de bifurcación y la reproducción completa.
Comprueba el recibo de definición nominal retenido, la coherencia original de
familia/índice/observación (`look`) y la aritmética exacta de cargo Uniforme o de
Kraft, preservando la autoridad declarada del candidato. Los enteros nativos grandes
conservan su representación decimal canónica; nunca se redondean a un rango de punto
flotante o de tamaño de máquina. Las palabras de código estructurales y los metadatos
del perfil de admisión se conservan explícitamente. El esquema conjunto original
preserva estas palabras sin afirmar una correspondencia de programas. El esquema de
testigo estructural incluye los catálogos inmutables reales, las direcciones con
propietario, las direcciones decodificadas nativas y ambos programas materializados.
`VerumExternalReplay/StructuralNames.lean` recalcula independientemente la
decodificación, codificación y materialización de longitud gamma y ancho fijo. La
reproducción comprueba catálogos completos, ámbitos de operandos, raíces seleccionadas
y bibliotecas capturadas, y luego vincula los resultados a los programas adquiridos
de inicializador, actualización y lectura. Los nombres que superan la decodificación
en el mismo catálogo inmutable tienen direcciones estructurales únicas. Estas
comprobaciones no demuestran correspondencia de índices de enumeración, cardinalidad
gramatical, sumabilidad de Kraft, costos exactos de medidor de auditoría, admisión
estadística ni evaluación de tarifas en punto flotante. Una declaración confiable fresca
es una nueva premisa del productor, no una prueba de independencia respecto a
evidencia anterior. CI también reproduce una exportación nativa congelada de
adquisición automática ordinaria, comprobando su inicializador original, el recibo de
autoridad retenido, la historia receptora y la concordancia entre bifurcación,
ejecución en vivo y reproducción completa. Las historias largas componen igualdades de
transición comprobadas por el núcleo sin ampliar los límites de prueba. Esta evidencia
cubre al productor identificado y las observaciones exportadas; los controles
sintéticos por sí solos no establecen correspondencia nativa, y el comportamiento
conjunto de lectura no se exporta aquí.

`CompositionalFamily` demuestra un conteo exacto para un espacio finito libre de
duplicados de alternativas de instrucción, elecciones de operandos, nombres de
programas hijos y registros de salida. Una rama incluye ambas familias hijas; un
plegado incluye su familia de cuerpo completa. Los conteos usan productos y sumas sin
enumerar cada nombre. Las dependencias deben preceder a su declaración padre, y los
propietarios repetidos, hijos faltantes y anchos de cuerpo incompatibles se rechazan.
La condición de rama añadida debe caber en el ancho de índice de entrada nativo,
incluso cuando una familia hija está vacía. Antes de proyectar aridades, un
constructor comprobado genérico verifica identidades únicas de primitivas, valores
literales únicos y un conjunto no vacío de alternativas de instrucción. Su
especificación demuestra tanto las condiciones de aceptación como las de rechazo.
Primitivas distintas pueden compartir aridad; las llamadas capturadas siguen siendo
alternativas distintas incluso cuando sus cuerpos son iguales, coincidiendo con el
contrato nativo de declaraciones. `check_compositional_census.py` comprueba este censo
de declaraciones y el denominador uniforme de observaciones pagadas frente a una
exportación nativa congelada de adquisición. Su códec de origen preserva las
identidades de primitivas del productor y valores completos de `Bit`/`Sequence`, y
valida la estructura de programas capturados. Otros vocabularios de primitivas y
valores requieren su propio códec vinculado al origen. Estas comprobaciones no
establecen que los programas capturados se ejecuten con éxito, ni la correspondencia de
índices de enumeración nativos a palabras de código, la corrección de códec de
palabras, la ejecución de `Branch`/`Fold` en la VM, las cotas de recursos ni la
calidad de adquisición. Esos aspectos requieren evidencia de correspondencia separada.

`DeclarationCoverage` demuestra la cobertura de árboles léxicos finitos de programa
sobre un alfabeto fijo y validado de primitivas y literales. Calcula cotas separadas
para instrucciones por cuerpo, profundidad de anidamiento y ancho de entrada de
hijos. Todo árbol bien formado pertenece a la familia de declaraciones por capas bajo
cualesquiera cotas que cumplan esos requisitos. Ambos cuerpos de rama se seleccionan
independientemente de su catálogo compartido de hijos; los plegados requieren puertos
de acumulador y elemento. La comprobación de pertenencia preserva ámbitos de
operandos, cuerpos no vacíos, salidas seleccionadas y anchos exactos de hijos, y su
teorema de solidez descarta árboles malformados. Este teorema concierne al esquema
matemático de declaraciones. Las comprobaciones nativas de desbordamiento en
constructores, los límites de retención y asignación, el renombramiento y
materialización de índices de biblioteca, las transiciones de cursor y el progreso
del planificador requieren pruebas de correspondencia separadas. Aumentar las cotas
matemáticas no demuestra que una máquina finita pueda construir o buscar la
declaración resultante.

Los fixtures nativos de ciclo de vida retenidos ejercitan rechazos de confirmaciones
externas y obsoletas, confirmación exitosa, lecturas retenidas y actuales,
instalación y reproducción del receptor, fallos estructurales de instalación y nombrado
exacto entre bifurcaciones. También comprueban el agotamiento canónico de presupuesto
y la capacidad de traza adquirida a través de la frontera real de rechazo en tiempo de
ejecución. CI reproduce estas observaciones frente al modelo y rechaza mutaciones que
restauren las clasificaciones incorrectas de rechazo. Esta aceptación pertenece al
productor congelado identificado; cambios posteriores en el código fuente exigen
nueva evidencia, y fallos nativos de regresión no relacionados siguen siendo
independientes.

`verification/external/lean/check_physical_read_export.py` reproduce lecturas y
confirmaciones nativas retenidas en fronteras físicas medidas. Comprueba el
propietario y el corte cronológicos, resultados completos de consulta/actualización e
informes de ejecución, puertos de eventos previos, transiciones de espacio de nombres y
comportamiento de tabla terminal. Las consultas hipotéticas se comprueban como
consultas; la correspondencia física exige adicionalmente una lectura cuyos puertos
completos y nombre coincidan con el estado previo o sucesor medido. La clave cruda
`Next` del corpus y el nombre adquirido de tabla de transición se comprueban por
separado. Un resultado `End` no debe tener sucesor de tabla, incluso si el entorno de
ejecución ya ha reanudado otro episodio.

CI conserva las observaciones completas congeladas de sucesor y terminal en fixtures
comprimidos sin pérdidas. Su procedencia registra la exportación original, el JSON
compacto y los hashes del binario productor y del código fuente. Los hechos de trazas
largas se demuestran a partir de listas completas de eventos, compiladas una vez en
una instantánea privada del modelo e importadas por lotes acotados de afirmaciones;
cada teorema generado recibe la misma auditoría de axiomas.

El esquema `synarc-physical-observer-read-v2` exige metadatos explícitos de prefijo
inferior. El comprobador actual acepta un primer piso observado sin pisos inferiores
ni diccionario de niveles, comprueba que el piso existe y usa la época de entrada
base, y demuestra que cada entrada de consulta y actualización es igual a su
observación cruda. Los prefijos no vacíos requieren evidencia de proyección adicional
y se rechazan. El esquema heredado no acepta estos campos nuevos ni infiere sus
valores. Cualquier corrección de esquema aplicada a una exportación congelada registra
tanto los hashes originales como los derivados y preserva cada observación.

La búsqueda de resultados del productor congelado identificado coincide con la
identidad completa de muestra, época, tiempo y evento, y rechaza múltiples registros
coincidentes. Esta es una auditoría del código fuente fijado del productor, separada
de la reproducción en el núcleo de sus observaciones exportadas. La reproducción finita
no establece admisión del presupuesto original de trabajo, fidelidad general de
proyección de prefijo inferior, fidelidad arbitraria del mundo ni retiro. Cambios
posteriores del productor requieren una nueva reproducción congelada; superar estas
observaciones no implica que pasen regresiones nativas no relacionadas.

`VerumExternalReplay/ObserverRetirement.lean` especifica el retiro condicional de un
observador parcial adquirido. Solo un recibo de indefinición semántica propiedad de
la instancia y el corte actuales puede eliminar al observador fallido y su sufijo
dependiente. El vocabulario y la época anteriores se restauran mientras el prefijo
superviviente conserva sus estados actuales de observador. El almacenamiento de
recibos es acotado, y los reintentos consumen una asignación de trabajo compartida y
estrictamente decreciente.

El retiro preserva el registro físico completo que se le suministra. Antes de una
acción, esto respalda reintentar la selección y preparación cuando el lenguaje previo
aún las admite dentro del presupuesto restante. Después de una acción, el registro
suministrado ya debe contener la acción confirmada y su resultado. La continuación
crea una arista solo cuando el corte original se proyecta exactamente en la época
restaurada y el siguiente valor está definido por los observadores confirmados
supervivientes. El agotamiento de recursos y el rechazo por origen externo no
constituyen contraejemplos semánticos. Estas son leyes condicionales del modelo:
recibos fieles, transiciones nativas atómicas, registros físicos y contabilidad real de
trabajo requieren evidencia de implementación congelada. Los controles del modelo por
sí solos no establecen esa correspondencia.

`check_retirement_export.py` comprueba el contrato de frontera
`synarc-observer-retirement-v1`. Su productor debe tomar instantáneas independientes de
la entrada del intento vivo, del punto inmediatamente anterior a la primera mutación de
representación y de la salida. La instantánea previa a la confirmación incluye por
tanto cualesquiera actualizaciones precedentes a observadores inferiores
supervivientes. Tanto los recibos exitosos como los rechazos de recursos se comparan
con estas observaciones; un recibo no puede suministrar su propia evidencia de
antes/después. El comprobador reproduce el resultado tipado `Undefined`, compara
identidades reales de instancia/estado y puertos físicos, preserva el prefijo actual y
el resultado confirmado, y comprueba el diario completo de solo anexado con cargos
ponderados de ranura. El trabajo consumido antes de un rechazo posterior sigue
consumido. El modelo usa la longitud del diario como su revisión lógica;
comparaciones separadas comprueban la identidad de corte nativo. La cobertura nativa
se reporta por separado para `BeforeAct`, `AfterAct` y prefijos supervivientes no
vacíos. CI conserva una exportación nativa congelada que cubre ambas fronteras de
acción, rechazos de recursos y un observador inferior superviviente avanzado. Sus
bytes originales se reproducen frente al modelo, incluidos cortes previos a la
confirmación independientes. Las mutaciones sintéticas comprueban el comportamiento de
rechazo. Esta evidencia finita no establece corrección para ejecuciones arbitrarias ni
reemplaza la revisión de los ganchos de instantánea del productor.

`VerumExternalReplay/CommonDescriptionCost.lean` demuestra la ley exacta de
clasificación para un corpus fijo e interpretación de codificación: minimizar el costo
completo de descripción equivale a maximizar la ganancia común de codificación menos
la tarifa propia del nombre del candidato. Los costos de contexto no seleccionados se
cancelan solo cuando no cambian; las tarifas de dominio y de nombre siguen siendo
pagaderas. La prueba usa un grupo aditivo ordenado exacto, no reasociación en punto
flotante. La evaluación correcta de logaritmos, las identidades compartidas de corpus
y alfabeto, la evidencia de admisión y la correspondencia nativa de puntuación siguen
siendo obligaciones separadas.

`VerumExternalReplay/EnumerableMass.lean` especifica la asignación exacta para una
familia enumerable sin exigir su cardinalidad total. Un libro mayor de masa restante
acota cada suma parcial finita; los pesos de observación pagados independientemente
son `1 / ((j + 1) * (j + 2))`. Combinar la masa del programa y de la observación
preserva esa cota. Para un nombre de prefijo de longitud `L`, la masa asignada es
exactamente `1 / (2^L * (j + 1) * (j + 2))`. Las palabras inválidas o no usadas no
redistribuyen su masa, y las mediciones repetidas exigen nombres distintos de
observación pagada.

El modelo aritmético en `VerumExternalReplay/ExactMass.lean` usa denominadores enteros
positivos y multiplicación cruzada exacta. La composición de códecs preserva tanto los
valores decodificados como los sufijos sin leer. Un testigo de enumeración separado
suministra un índice estable para cada código, decodificación exacta y trabajo
acumulado finito para alcanzarlo a medida que crece el presupuesto. La masa positiva
por sí sola no demuestra planificación justa. La ley de decodificador a nivel de
interfaz es una premisa. Certificados nativos concretos de prueba en
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
derivan decodificación que preserva sufijos y ausencia de prefijos para árboles
binarios de análisis sintáctico con rechazo explícito, incluidos campos de ancho fijo,
huecos ordinales rechazados, cortes gamma y árboles de continuación dependientes de
valores. Derivan subprobabilidad de Kraft, masa gamma exacta sin gastar, precios de
palabras concatenadas y la suma finita y cola de observaciones pagadas. Los mismos
términos de prueba se comprueban independientemente en Lean, con listas vacías de
axiomas. Estos son certificados portables, no tácticas adicionales de prueba en
código fuente Verum ni una traducción general de Rust.

Para un encabezado gamma/opcode emitido y un resto arbitrario, los certificados
demuestran la longitud exacta `1 + opcodeWidth + 2*high + restLength`. Su mínimo
obligatorio produce una cota optimista de precio diádico. La palabra emitida completa
sigue determinando el cargo del candidato; la cota del encabezado no puede reemplazar
ese cargo.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
reproduce catálogos nativos congelados completos, palabras de código y cuerpos
materializados frente a un analizador estructural independiente. Comprueba el orden
léxico de hijos `Branch`/`Fold`, campos recursivos de ancestro/miembro/aridad,
sufijos arbitrarios sin leer y precios exactos. Los informes distinguen los controles
reales seleccionados de las entradas de catálogo no usadas, y los recibos conjuntos de
candidatos de los componentes enumerados de forma aislada. Cambiar un propietario,
orden de hijos, cuerpo, palabra, arista recursiva o precio se rechaza. Las
observaciones nativas de trabajo se comprueban en busca de consistencia aritmética y
de asignación; esto no es un teorema general de costos ni prueba de propiedad física
de punteros.

Las leyes universales de códigos y las observaciones nativas finitas tienen alcances
distintos. La correspondencia general entre el códec en Rust y su modelo, el recorrido
exhaustivo, la ejecución recursiva en VM, la integración nativa de cotas de apertura y
la calibración estadística siguen siendo obligaciones separadas. El protocolo de
prefijos no reinterpreta los nombres finitos uniformes retenidos.

[Masa de eventos clasificados](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
acota una probabilidad objetivo a partir de conjuntos disjuntos de resultados
completados clasificados correctamente: el extremo inferior es la masa que se sabe
cumple el objetivo; el extremo superior es uno menos la masa que se sabe no lo cumple.
El trabajo desconocido, malformado, no visitado o no terminante no justifica
renormalizar estas masas. El modelo racional exacto admite cualquier finalización de
objetivo fuera del portador que quepa en el presupuesto de masa restante. Añadir
evidencia de clasificación o nombres únicos frescos con pesos antiguos sin cambios
estrecha el intervalo. Un extremo inferior estrictamente por encima del extremo
superior de otra acción establece una clasificación estricta en un paso.

[Procesos parciales STOP/BIT](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
suministran pesos de eventos completados para núcleos binarios causales cuya masa
saliente es como máximo uno. Un banco KT congelado con un selector parcial es uno de
esos núcleos: las selecciones indefinidas contribuyen cero sin condicionar los caminos
restantes. Cada corte finito enumera bloques completos seguidos de un `STOP` final,
tiene nombres únicos y masa total como máximo uno, y gana masa monótonamente al
crecer el corte. Un ancho fijo positivo de bloque hace que los nombres de transmisión
aplanados sean inyectivos. Estos pesos pueden alimentar directamente las leyes de
eventos clasificados. Asignar el rechazo nativo o la no terminación a una selección
indefinida, el análisis fiel y la pureza del selector siguen exigiendo correspondencia
de implementación; el teorema no establece terminación casi segura ni un
procedimiento ejecutable de decisión para la divergencia.

Estas son leyes reutilizables del modelo en Lean. Los pesos de eventos completados,
las retrollamadas de clasificación fieles y puras, y la correspondencia entre un
pronóstico aprendido y la dinámica física siguen siendo premisas. Las cotas de
búsqueda por prefijo no pueden suministrar masa de eventos completados. La semántica de
medida infinita y la correspondencia de implementación nativa requieren pruebas
separadas.

`VerumExternalReplay/CanonicalProduct.lean` demuestra cuándo un producto racional
exacto puede omitir un segundo pase de normalización tras una cancelación cruzada.
Ambas entradas deben tener ya numerador y denominador coprimos; el par resultante
entonces equivale exactamente al producto ordinario completamente normalizado. Se
admiten numeradores cero, mientras que la división exige un divisor positivo. Un
testigo canónico portado por un acumulador preserva este invariante a través de los
productos. Las fracciones crudas no pueden adquirir ese testigo sin normalización o
una prueba. Las comparaciones estrictas conservan su resultado exacto. El modelo
también demuestra terminación y corrección de la reducción exacta de resto euclidiano,
incluidos el ordenamiento inicial de operandos y la ruta rápida unitaria. Aplicar estas
leyes a un auxiliar aritmético nativo sigue exigiendo comprobar sus constructores,
fronteras de mutación y comportamiento de fallo; el teorema aritmético por sí solo no
suministra ninguna cota de tiempo de ejecución.

`VerumExternalReplay/AdditiveTraversal.lean` demuestra la búsqueda exhaustiva de
productos por la suma de costos de componentes. Cada capa de costo debe ser finita, no
contener duplicados y describir exactamente su pertenencia. Toda tupla admitida
pertenece entonces a un cubo (`bucket`) y se alcanza en un prefijo finito, incluso para
soportes infinitos. Los soportes finitos pueden tener tamaños distintos o estar
vacíos. Una instancia diádica mantiene el ordinal cero solo y agrupa los ordinales
positivos en `[2^(e-1), 2^e)`; el recorte preserva los valores originales de
componentes. La posición de recorrido no reemplaza un nombre existente ni una
asignación de probabilidad. Estas son garantías de enumeración, no cotas sobre el
tiempo de ejecución o trabajo nativos; una implementación reanudable debe preservar por
separado su cursor y procedencia.

`VerumExternalReplay/RectangularNames.lean` preserva nombres originales cuando un
producto rectangular finito cambia su orden de servicio. La coordenada máxima de
componente selecciona una capa; los tamaños de caja recortados y un orden explícito de
desempate definen el rango original. La decodificación por búsqueda binaria y la
clasificación son inversas en sus dominios válidos, y tuplas válidas distintas tienen
nombres distintos. Los nombres fuera de rango y los productos vacíos se rechazan. Las
pruebas usan números naturales no acotados; las implementaciones en palabras de máquina
exigen adicionalmente aritmética intermedia representable. Un contador de servicio no
puede reemplazar un nombre original, y el siguiente nombre de un cursor no identifica
un materializador ya retenido. La propiedad en tiempo de ejecución y la correspondencia
de pausas requieren evidencia separada.

`VerumExternalReplay/ExactCardinality.lean` demuestra la preservación de conteos
estructurales finitos cuando los resultados completados se memorizan por identidad de
propietario inmutable. Un rango de dependencia decreciente construye el conteo único
para un grafo acíclico de declaraciones. Las referencias repetidas siguen aportando
factores de elección independientes: una rama que usa el mismo hijo dos veces aporta
el cuadrado de su conteo. Conteos iguales no hacen intercambiables a propietarios
distintos.

Los conjuntos de operandos incluyen entradas, literales y registros anteriores. Podar
una alternativa de aridad positiva exige un conjunto vacío de operandos en cada
posición representada; las alternativas nularias conservan su única tupla vacía de
operandos. Los lenguajes hijos vacíos devuelven cero sin una entrada de memoria
(`memo entry`). La publicación expone únicamente un conteo completado, y la inducción
sobre publicaciones preserva la exactitud. La recurrencia incluye la elección del
registro de salida para cada cuerpo no vacío. Estas son leyes del modelo aritméticas y
a nivel de finalización. Pruebas nativas congeladas comprueban censo concreto,
reutilización y comportamiento de rechazo; no establecen una biyección universal de
enumeración nativa, latencia acotada de `bigint` ni progreso de asignación.

`check_dyadic_ownership_export.py` comprueba la proyección finita exportada de
propiedad diádica frente a los modelos de nombre original y recorrido aditivo. Cada
selección emitida tiene un propietario retenido; un nombre de enumeración pendiente está
separado del trabajo emitido. Las comprobaciones preservan la identidad del
inicializador mientras la materialización está pausada, exigen trabajo evaluado antes
de la promoción y conservan el rechazo reportado al transferir trabajo al conjunto
desconocido. Los pasos de trabajo cero y la extensión de capacidad preservan el estado
exportado. El formato está explícitamente versionado y no recurre a la interpretación
de familia correlacionada.

El formato de propiedad más rico comprueba adicionalmente la identidad del
inicializador a través de la promoción, las identidades exactas de búsqueda y origen
mientras se materializa, y la autoridad, índice y denominador de observación pagada en
conjunto. Los motivos tipados de parada distinguen la escasez de trabajo de un límite
inmutable de despacho; la reanudabilidad también depende del estado de ejecución
retenido. Las operaciones explícitas de reintento denegado preservan el estado
retenido. Las extensiones de capacidad toman el máximo entre el límite existente y la
concesión solicitada, por lo que una concesión menor no tiene efecto. Un propietario
estacionado y el rechazo deben permanecer intactos o transferirse juntos al conjunto
desconocido; un candidato completado no puede retroceder a un materializador anterior.
Los campos obligatorios faltantes rechazan la comprobación en lugar de seleccionar una
interpretación anterior. El texto de diagnóstico opaco no se usa como semántica de VM.

El formato con autoridad de procedencia también preserva el propietario exacto de
gramática y su autoridad de origen a través de materialización, promoción de
candidatos e inscripción de miembros. Una gramática retenida se asigna a una autoridad
inmutable; distintas gramáticas pueden compartir una autoridad. Las autoridades de
origen y procedencia usan un mismo espacio de nombres de identidad, mientras que las
identidades de gramática, búsqueda, inicializador y observación pagada permanecen
separadas. La procedencia debe existir antes de la inicialización y no puede
desaparecer una vez retenida. Los campos faltantes no seleccionan un formato anterior.

Estas vinculaciones conciernen a identidades de autoridad. La identidad exacta del
objeto de procedencia y su enlace con la definición ejecutable, los eventos de
asignación/pago de observación y los recibos privados de invocación siguen siendo
obligaciones separadas. Ejecutar una prueba nativa congelada y comprobar su
proyección exportada no establece corrección para toda ejecución en tiempo de
ejecución.

`VerumExternalReplay/AcquisitionScheduling.lean` separa direcciones de declaración,
aperturas pagadas y turnos de servicio. Su enumeración diagonal alcanza cada
profundidad positiva finita y ronda de evidencia. En la proyección de la cola a
identidades estables de intentos con propietario, una entrada con `k` predecesores se
selecciona dentro de `k + 1` turnos de servicio cuando las nuevas llegadas y los
intentos sin terminar entran al final. Solo la apertura consume una observación
pagada; un origen sin abrir diferido por recursos recibe la observación actual cuando
finalmente se abre. El rechazo por recursos no suministra ninguna evaluación semántica
negativa.

Una ronda de origen fija conserva identidades nominales de propietario incluso cuando
cambian sus posiciones de almacenamiento. Con todo propietario programado aún
disponible, la selección devuelve exactamente el prefijo de lista congelada; los
recién llegados esperan a la siguiente ronda. Perder un propietario rechaza la
selección en lugar de sustituirlo u omitirlo.

La búsqueda persistente alterna una frontera ininterrumpida con un cursor de revisita.
Las revisiones de perfil reemplazan el cursor de revisita sin restablecer ese turno ni
la frontera. Para un cursor cuyo sucesor exitoso incrementa su rango en uno, `n`
declaraciones completadas avanzan el rango de la frontera en al menos `floor(n / 2)`,
incluso con revisiones y suspensiones intercaladas. Una declaración cuenta cuando se
retienen su dirección y su sucesor: la apertura puede posteriormente quedarse sin
trabajo. Reintentar una dirección existente, un sucesor rechazado y un sondeo
ordinario de servicio no cuentan como nuevas declaraciones.

Cuando hay un cursor de revisita disponible, el conteo es exacto: empezar con un turno
de frontera da `ceil(n / 2)` avances de frontera, mientras que empezar con un turno de
revisita da `floor(n / 2)`. Las revisiones conservan la fase; las suspensiones
preservan todo el estado. La premisa de disponibilidad importa: sin un cursor de
revisita, el respaldo puede avanzar la frontera en ambos turnos. Estos son conteos de
declaraciones completadas, no cotas sobre llamadas o tiempo de ejecución.

Aplicar estas cotas exige propiedad retenida, perfiles de admisión compatibles,
retrollamadas que retornen, trabajo utilizable tras captura y enrutamiento, y trabajo
atómico suficiente o continuaciones reales de VM. La proyección de planificación no
demuestra que esos recursos vayan a estar disponibles ni que las cargas útiles de
continuación archivadas permanezcan intactas. Completar la admisión de una
declaración también exige observaciones entrantes reales; la equidad de CPU por sí sola
no puede completar la recolección. La cota no establece velocidad de adquisición,
retención infinita en memoria fija ni conformidad del planificador nativo.
`check_acquisition_scheduling.py` comprueba las pruebas y rechaza afirmaciones
alteradas sobre sustitución de propietarios, restablecimientos de frontera, rechazos de
recursos, precios y almacenamiento.

`VerumExternalReplay/FiniteDecoder.lean` demuestra un límite empírico para una
representación fija sobre una cohorte finita etiquetada. Si `n[z,y]` cuenta las
observaciones con valor de representación `z` y etiqueta `y`, ningún decodificador
determinista de esa representación puede etiquetar correctamente más de
`sum_z max_y n[z,y]` observaciones. Una etiqueta mayoritaria seleccionada de forma
constructiva en cada fibra alcanza la cota. Cualquier estado o historia del
decodificador usado para distinguir observaciones debe incluirse en la
representación. Las observaciones repetidas conservan su multiplicidad; etiquetas en
conflicto en una fibra impiden una decodificación perfecta incluso cuando la entrada
cruda misma ha sido retenida.

Si la representación gruesa se factoriza a través de una más fina, todo decodificador
grueso puede elevarse a la representación más fina, por lo que su mejor conteo
alcanzable no puede disminuir. Esto describe distinciones disponibles, no si un
aprendiz las adquirirá o explotará. La prueba exige una codificación fiel de las clases
de igualdad reales de la cohorte y un dominio finito de etiquetas. No certifica un
extractor nativo ni extrapola la precisión de entrenamiento a nuevas observaciones.
`test_finite_decoder.py` comprueba el grafo constructivo de prueba y rechaza cotas que
descarten repeticiones, inviertan el refinamiento o transfieran un resultado específico
de una cohorte a datos no vistos.

`VerumExternalReplay/CategoricalPrediction.lean` demuestra predicción exacta de
medio conteo de Dirichlet en alfabeto finito: una etiqueta con conteo `c` tiene
probabilidad `(2*c + 1) / (2*total + K)`, donde `K` es el tamaño fijo del alfabeto.
Cada observación se puntúa antes de incrementar su conteo. Las etiquetas desconocidas se
rechazan. Las pruebas establecen probabilidades positivas de camino, normalización
sobre todo árbol futuro finito, conteos independientes para cada contexto y
normalización cuando el siguiente contexto se elige a partir de observaciones previas.
Un sufijo reservado para evaluación (`held-out suffix`) comienza desde los conteos de
entrenamiento suministrados; componer muestras preserva cada factor y conteo sin
restablecer el predictor.

`VerumExternalReplay/CommonWindow.lean` separa la reevaluación descriptiva de la
admisión. Dentro de cada contexto común, ambas particiones usan el mismo alfabeto
declarado, incluidos resultados ausentes de la ventana observada. Sus conjuntos de
celdas, conteos retenidos y selectores pueden diferir. La selección de contexto usa el
prefijo anterior al siguiente resultado. El modelo demuestra que ambas particiones
aceptan exactamente las mismas palabras finitas y que cada distribución suma uno sobre
ese espacio completo de palabras. Las etiquetas desconocidas se rechazan; el soporte
no se amplía a partir de los resultados que se están puntuando. Fijar la declaración
antes de la admisión sigue siendo una obligación de origen.

Para probabilidades hijas `q_old`, `q_new` y una referencia positiva compartida `p`,
la razón `(q_new / p) / (q_old / p)` es igual a `q_new / q_old`. El hijo antiguo
también debe tener probabilidad positiva. La comparación conserva el nombre original y
las masas de observación pagadas: su razón ponderada es
`(q_new * mass_new) / (q_old * mass_old)`. Se aceptan fracciones equivalentes sin
reducir. El comprobador de obligaciones del modelo exige la misma identidad de ventana
retenida, soporte ordenado y valor de referencia; filas iguales en ventanas con
propietarios separados no satisfacen ese requisito de identidad. La igualdad nativa de
punteros depende de la construcción inmutable para establecer las demás propiedades.
Estas leyes no reproducen una implementación externa ni establecen una garantía
estadística de admisión. Una puntuación descriptiva de reemplazo no puede crear
evidencia fresca ni autoridad de instalación.

`check_common_window_export.py` reproduce las probabilidades KT del padre y de ambos
hijos a partir de lecturas nativas exportadas y el soporte común declarado. Comprueba
las razones de compresión exportadas y la cancelación de la referencia compartida. Cada
contexto conserva su propio alfabeto, incluidas etiquetas no observadas. Los campos de
precio original deben coincidir con sus factores declarados de nombre y observación;
una asignación de un solo uso no inventa una observación pagada.

Esta reproducción toma las lecturas y la observación de propietario compartido como
entradas. Las descripciones de depuración del programa y los metadatos de consulta no
demuestran ejecución de VM ni acceso causal. La exportación no expone la etapa nativa
de comparación ponderada por precio, por lo que su correspondencia sigue siendo una
obligación separada. Puntuaciones coincidentes ni establecen que el soporte se
declaró antes de los resultados ni autorizan la admisión estadística.

`VerumExternalReplay/CausalCoding.lean` proporciona un núcleo de predicción binaria
cuyas probabilidades dependen del estado retenido antes de observar cada bit. El
espacio completo de palabras finitas está normalizado desde todo estado inicial. La
puntuación de continuación preserva el estado entrenado y cada factor de probabilidad.
Una máscara XOR residual fijada antes del cuerpo preserva su longitud y permuta este
espacio, incluso cuando la máscara es más corta o más larga que el cuerpo. Elegir la
máscara o el estado inicial a partir del cuerpo que se está puntuando no satisface
este contrato.

`VerumExternalReplay/BinaryPrediction.lean` instancia ese núcleo usando el predictor
categórico de medio conteo existente. Su teorema de correspondencia identifica tanto
la verosimilitud exacta del camino como los conteos retenidos finales con la
puntuación categórica. Todo cuerpo finito de bits tiene masa positiva. La biblioteca
de fracciones exactas también demuestra la cancelación de un factor positivo común en
una razón de verosimilitud, por lo que factores idénticos de longitud pueden cancelarse
de ambas puntuaciones sin cambiar la razón.

`VerumExternalReplay/KTMerge.lean` compara dos palabras binarias inicializadas por
separado con su concatenación bajo el mismo predictor KT exacto. Para dos palabras de
dieciséis ceros, la razón de fusión es `315208830571481 / 62142696120150 > 3`; para
dieciséis ceros seguidos de dieciséis unos, es `1 / 601080390 < 1`. Un peso fijo de
nombrado de `1/3` permite por tanto la primera compra y rechaza la segunda. La igualdad
en el precio no da ganancia. Ambos pares de palabras tienen probabilidad positiva bajo
la misma fuente IID justa, por lo que una ley de fuente compartida no fuerza conteos
de muestra coincidentes ni una fusión rentable.

Estas son probabilidades de palabras ordenadas, no probabilidades de eventos de conteo
con factores multinomiales. Las pruebas identifican las fracciones con la puntuación
secuencial; no infieren un tiempo universal de compra, imposibilidad de aprendizaje
binario, garantía de selección adaptativa ni arrepentimiento finito independiente de la
fuente a partir de una aproximación asintótica. La auditoría de axiomas de Lean
permite únicamente las dependencias heredadas de extensionalidad proposicional y
solidez de cocientes. Comprobar las desigualdades enteras correspondientes con las
tácticas de teoremas de Verum es una comprobación separada: los metadatos de descarga
de tácticas no son un certificado nativo reproducible por el núcleo.

`VerumExternalReplay/PositionPrediction.lean` modela celdas de contador
independientes seleccionadas por claves exactas. Demuestra que puntuar un cuerpo
frente a contadores congelados coincide con la puntuación incremental cuando la
planificación de posiciones es inyectiva. Esta condición importa: reutilizar una celda
dentro del cuerpo cambia las probabilidades posteriores. El predictor residual usa los
bytes completos de contexto y la posición de bit como clave; la referencia cruda usa
únicamente la posición de bit.

`VerumExternalReplay/ResidualPrediction.lean` reproduce filas de bytes completadas en
orden del bit menos significativo, preservando ambos bancos de contadores y la razón
exacta a través de entrenamiento, evaluación fresca y continuación en vivo. Su
adaptador estricto de exportación nativa comprueba cada frontera suministrada, incluidas
todas las claves y conteos asignados, y consume todo el flujo. Los testigos de
transición intermedios son pistas de cómputo no confiables: Lean demuestra cada
transición antes de reutilizarla en el teorema de flujo completo. El comprobador
audita los axiomas de los teoremas y vincula las identidades de la exportación, del
modelo y del productor a una instantánea inmutable de reproducción.

Esto establece correspondencia para la evidencia de filas completadas suministrada.
No demuestra ejecución nativa de VM, causalidad física previa a la observación,
comportamiento de transacciones parciales, rechazos por desbordamiento ni garantías
estadísticas de detención. Esos aspectos exigen su propia evidencia de implementación
y supuestos explícitos.

`VerumExternalReplay/FiniteWire.lean` combina ese núcleo con una ley propia de
longitud. La ley conserva la masa en cada corte finito y demuestra que la masa
restante se vuelve menor que toda tolerancia racional positiva. La conservación por sí
sola es insuficiente: una distribución puede dejar masa positiva en cuerpos infinitos.
La ley geométrica concreta asigna a la longitud `n` la masa `2^-(n+1)` y demuestra
que su cola se desvanece. Un ancho unitario fijo admite longitudes en bits o en bytes;
la puntuación deriva la longitud a partir del cuerpo completo y rechaza unidades
incompletas.

`VerumExternalReplay/AdaptiveLength.lean` extiende esta ley propia con un histograma
compartido de longitudes de bytes completadas. Con conteo `C(n)` y total
`N = sum C(n)`, la siguiente longitud tiene probabilidad
`(C(n) + 2^-(n+1)) / (N+1)`. Un prefijo de `m` bytes usa la cola inclusiva
`(sum(n >= m) C(n) + 2^-m) / (N+1)`. Las pruebas establecen conservación exacta, una
cola que se desvanece, soporte positivo para longitudes no vistas y un incremento de
conteo por cada fila completada, incluidas filas vacías. Compartir este factor
positivo entre candidato y referencia preserva exactamente su razón de verosimilitud;
aun así cambia sus probabilidades absolutas.

`VerumExternalReplay/AdaptiveResidual.lean` compone el banco de longitudes aprendido
con los predictores posicionales retenidos. Su partición de prefijos incluye detenerse
en la longitud actual de bytes y todos los 256 posibles bytes siguientes. Esto exige
un núcleo causal común, estado retenido y máscara fija entre longitudes finales; la
normalización por separado en cada longitud no implica esa consistencia.

El adaptador de filas completadas comprueba el histograma aprendido frente a cada
frontera suministrada. Adaptadores nativos separados de consulta y frontera
comprueban probabilidades exactas de candidato y referencia, pronósticos retenidos,
bancos privados de filas parciales y resultados observados de rechazo y publicación
frente a registros congelados. Las historias repetidas reutilizan pruebas de
transición comprobadas por el núcleo; cada pronóstico y consulta suministrados siguen
teniendo su propia afirmación comprobada. Estas reproducciones finitas no demuestran
toda ejecución nativa, fallo del asignador, ruta de desbordamiento ni evento físico de
muestreo.

`VerumExternalReplay/AtomicPublication.lean` modela una publicación que posee tanto
una revisión de observador como un banco aprendido inmutable. La admisión exige las
identidades exactas del corte de lectura y del banco anterior. Una actualización
comprobada también demuestra que su transición preparada pertenece a esa lectura; este
invariante de constructor privado justifica la confirmación subyacente del observador.
Los rechazos externos y obsoletos conservan ambos componentes publicados y devuelven
la misma actualización. Por tanto, una transferencia rechazada hacia un hermano
preserva la autoridad de la actualización en su propietario original.

`VerumExternalReplay/PredictiveReplay.lean` compone lecturas previas a eventos,
actualizaciones de VM y aprendizaje de objetivos completos. Reproducir una cola retenida
en partes da el mismo resultado que reproducirla junta. Cada fila completada añade una
muestra y una observación de longitud, incluido un objetivo vacío. Por tanto, avanzar
únicamente la VM no puede producir la frontera aprendida coherente para una cola no
vacía. `VerumExternalReplay/ResidualContinuation.lean` conecta la puntuación
incremental de bits con esta operación de fila completa. Un paso separado de fin de
fila publica la muestra, el total de bits y la observación de longitud; procesar el
último bit es insuficiente. Los pasos de puntuación atómicos denegados conservan todo el
cursor privado, y pausas arbitrarias preservan el resultado completado sin contar la
fila dos veces.

`verification/external/lean/check_predictive_transactions.py` conecta estas leyes con
un flujo nativo completo congelado de eventos. Comprueba las identidades retenidas de
corte, entrada, puntuación y modelo; evalúa los programas de lectura y actualización
exportados; y compara cada estado parcial observado del puntuador con un prefijo
comprobado del modelo incremental. La admisión de confirmación se deriva de las
identidades reales de corte y puntuación. Los rechazos deben conservar ambos
componentes publicados y devolver la misma actualización. Las identidades frescas de
revisión, puntuación y modelo no pueden reutilizar asignaciones retenidas anteriores,
incluso cuando sus cargas útiles coinciden. Los pronósticos congelados conservan sus
conteos originales del modelo a través de confirmaciones posteriores. Las pruebas de
prefijo compartido se comprueban antes de reutilizarse, y cada observación suministrada
conserva su propia obligación.

Las fronteras iniciales de puntuación y las codificaciones de retrollamadas declaradas
explícitamente son premisas de entrada para esta reproducción de transacciones. Una
llamada de preparación de VM puede ganar progreso antes de un rechazo posterior de
recursos; la ley de cursor sin cambios se aplica a un paso de puntuación atómico
denegado. Los marcos internos de VM y las clasificaciones nativas de error necesitan
evidencia de continuación separada. Estas observaciones finitas no establecen
comportamiento universal nativo de desbordamiento, asignador, envenenamiento ni
causalidad física.

La expresividad es una obligación separada de la propiedad, la normalización y la
reproducción exitosa. `AcquiredBytes` modela un lenguaje de primitivas de observador
adquirido cuyas operaciones preservan hojas existentes de cadenas de bytes. Una salida
exitosa solo puede contener cadenas de bytes procedentes de sus entradas, historia
retenida o literales finitos del programa. Indexar bytes produce un número; emparejar,
seleccionar y extraer sensorialmente no construyen una nueva cadena de bytes. La prueba
eleva este invariante mediante la semántica existente de programas tipados y código
finito con llamadas anidadas. Un decodificador exacto `(Bytes context, Bytes mask)`
preserva la misma restricción.

El modelo demuestra una transformación separadora dependiente de entrada: anexar un
byte a una entrada no puede implementarse para toda entrada finita mediante ningún
programa antiguo fijo. El argumento general tiene en cuenta sus literales finitos; el
caso libre de literales ya tiene un contraejemplo de un byte. El resultado sobre
entradas no acotadas no asume que una máquina nativa tenga recursos ilimitados. El
código fuente fijado de Rust tiene una correspondencia revisada con el modelo de
primitivas; esta revisión no es una traducción comprobada por máquina de la semántica
de Rust.

`ProgramProperties` proporciona un contrato general de extensión: los programas
antiguos embebidos deben preservar su semántica parcial exacta, mientras que una
expresividad adicional estricta exige un comportamiento que ningún programa antiguo
pueda realizar. Constructores generales de secuencias instancian este contrato como
ejemplo del modelo. Esto no es una afirmación de que esos constructores por sí solos
proporcionen universalidad. La iteración estructural, las continuaciones retenidas, la
simulación semántica de otras arquitecturas, la adquisición y el costo computacional
exigen pruebas adicionales. Las retrollamadas externas arbitrarias de decodificador y
la VM completa están fuera del modelo de primitivas que preservan bytes.

`ConditionalExpressiveness` separa un modelo probabilístico normalizado de la clase
de dependencias que puede expresar. Con el modelo, el contexto, la máscara y la
longitud fijados, los factores posicionales independientes obedecen
`P(00) × P(11) = P(01) × P(10)`. Los factores comunes de longitud y de bits restantes
preservan esta identidad. La ley estrictamente positiva con probabilidades diagonales
`3/8` y probabilidades fuera de la diagonal `1/8` la viola, a pesar de estar
normalizada. Esto aísla un límite de independencia en lugar de un problema de
suavizado de masa cero.

El modelo existente de núcleo causal puede retener el prefijo objetivo y realiza esa
ley correlacionada. Los modelos posicionales se embeben exactamente, y un teorema
general de transporte exige tanto concordancia de probabilidad como preservación de
futuras transiciones de estado. Estos son resultados de expresividad semántica. No
demuestran adquisición, eficiencia computacional ni correspondencia de implementación
nativa, y no imponen tal limitación a mezclas ni a otras familias de modelos. Las
pruebas de normalización y propiedad del modelo posicional nativo siguen siendo válidas.

`check_expressiveness_export.py` comprueba testigos separadores nativos congelados.
Reproduce filas completas de entrenamiento, pronósticos, masas puntuales exactas y el
evento condicionante declarado. También evalúa un programa heredado de actualización
previa a eventos sobre órdenes opuestos de resultados, comparando los valores de VM
resultantes, los bancos aprendidos completos, los bytes objetivo devueltos y las
identidades nominales observadas. La reproducción usa la inmersión exacta en el
contrato dependiente del resultado. Las identidades registradas de código fuente,
binario y registro vinculan los datos suministrados; controles estrictos rechazan
programas, propiedad y probabilidades alterados. Estas son observaciones finitas con
una premisa explícita de banco semilla y retrollamada, no una reproducción del ciclo de
vida causal más reciente ni una prueba de ejecución nativa arbitraria.

`FrozenTraining` separa los parámetros retenidos por un pronóstico de su camino
causal en evolución y de su delta de entrenamiento pendiente. El camino puede depender
de bits objetivo anteriores; la puntuación siempre lee el banco de parámetros
original. Las visitas repetidas a la misma celda estadística acumulan su multiplicidad
completa. La fila completa publica ese delta una vez. El particionado y los pasos de
puntuación denegados preservan el resultado final, y una fila parcial no puede devolver
un banco completado.

Esta distinción importa cuando las claves tienen alias. Comenzando con una celda KT
binaria vacía, dos bits cero tienen verosimilitud congelada `1/4`. Actualizar esa
celda entre bits produce en cambio `3/8`: un contrato de pronóstico diferente. El
modelo genérico demuestra la igualdad con el pronóstico congelado declarado sin
exigir claves distintas, y conserva el teorema de normalización de cuerpos finitos.

`StoppedProcess` extiende la predicción causal a bloques completos con una elección
`STOP` en cada frontera. Una probabilidad puntual incluye su `STOP` final; un cilindro
de prefijo lo omite. Todo corte finito de continuaciones posibles, junto con su cola
restante, es igual a ese mismo cilindro. La interfaz de puntuación rechaza bloques
parciales o sobredimensionados. Una cota uniforme de continuación proporciona una cola
geométrica y un corte finito explícito para toda tolerancia de error positiva,
demostrando que no queda masa en salidas infinitas. Probabilidades positivas de parada
en prefijos individuales por sí solas no proporcionan esta garantía.

`ContextualStop` instancia este modelo con celdas KT `STOP` y `BIT` separadas. Un
selector total recibe la clase de decisión y los bits crudos ya revelados en orden
del más reciente al más antiguo. Elige un contexto y una inversión de resultado
opcional; la puntuación lee un banco congelado a lo largo de toda la fila. Los
resultados canónicos de entrenamiento preservan la inversión y cada visita repetida a
la celda, incluido el `STOP` final. Si cada conteo `STOP` congelado es como máximo `C`,
cualquiera de los dos resultados tiene probabilidad al menos `1 / (4*C + 2)`,
uniformemente sobre prefijos. Esto establece una terminación propia sin exigir claves
de contexto distintas. Los conteos nativos de ancho fijo exigen aritmética más ancha
antes de duplicar su suma.

Estas son leyes exactas del modelo. La correspondencia sigue exigiendo que el selector
real, el orden de bits en transmisión, la aritmética de contadores, las pausas
retenidas y la publicación de fila completa coincidan con ellas. Un selector indefinido
es un rechazo, y el agotamiento de recursos retiene el trabajo pendiente; ninguno de los
dos puede reinterpretarse como un resultado de probabilidad cero. El modelo posicional
nativo sigue siendo un contrato soportado separado.

El adaptador de exportación contextual congelada comprueba cada intento nativo
suministrado para su fixture de selector declarado: orden crudo de prefijo, contexto e
inversión seleccionados, rechazos de trabajo, bancos congelados y en espera,
probabilidades puntuales y de referencia exactas, y el paso separado de publicación de
fila completada. La comparación dispersa de bancos cubre tanto las claves
suministradas como las esperadas; una comparación comprobada de soporte demuestra
concordancia de conteos en cada clave. Las visitas repetidas conservan su
multiplicidad completa. `verification/external/lean/check_contextual_rows_export.py`
vincula la reproducción con las identidades congeladas de código fuente y artefacto.
Esta comprobación finita de proyección no establece totalidad arbitraria de selector
adquirido, refinamiento nativo de `Branch`/`Fold`, comportamiento del asignador ni
propiedad de punteros.

`PartialPrediction` proporciona un contrato separado para selectores parciales. Cada
decisión resuelta tiene un par normalizado de pesos; las selecciones rechazadas y
pendientes conservan resultados explícitos y su masa entrante. Una traza completa
exitosa tiene exactamente el producto de sus factores resueltos. Todo corte finito
conserva la masa total entre hojas completas, rechazadas y pendientes, mientras que la
porción completada es como máximo uno. Toda traza finita exitosa aparece en todos los
cortes suficientemente profundos, por lo que la cota no omite éxitos difíciles.

Por tanto, un producto de prefijo definido acota la masa de continuaciones finitas
exitosas. La igualdad exige pruebas adicionales de totalidad y de cola que se
desvanece. La selección indefinida sigue siendo un rechazo tipado, las pausas por
recursos permanecen pendientes y agotar el horizonte de prueba preserva masa sin
resolver. La interfaz parcial `STOP`/`BIT` usa el mismo protocolo de bloques y admite
el modelo detenido total como caso especial. La correspondencia nativa y la totalidad
del selector siguen exigiendo su propia evidencia.

`OutcomeTransitions` otorga a la ejecución en vivo y a la reproducción de historia un
mismo contrato de fila completada. La predicción precede al resultado; el mismo
resultado capturado impulsa tanto la transición de estado como el aprendizaje. Una
captura procedente de un despacho retenido distinto se rechaza. Las actualizaciones
antiguas se embeben ignorando el resultado, lo que demuestra su limitación: historias
iguales previas a eventos dan resultados iguales de VM independientemente del orden de
resultados. El modelo se compone con el entrenamiento de filas congeladas y la guarda
nominal de publicación existente. La decodificación de estado y de banco siguen siendo
premisas explícitas.

Una implementación debe conservar resultados completados reales con independencia de la
selección de muestras de entrenamiento, preservar su orden y propiedad de despacho, y
usar la misma semántica de actualización durante adquisición, instalación y ejecución
en vivo. La comparación de anclas por sí sola no establece de dónde procedió una
captura física. Estos modelos especifican las obligaciones de correspondencia; no
certifican toda ruta nativa ni reemplazan la reproducción vinculada al origen.

`CausalJournal` separa un evento físico completado de la disponibilidad de sus bytes
objetivo. La vinculación comprueba un diario completo y el ancla exacta de revisión
retenida. El despacho cierra ese diario hasta la finalización; una acción externa o
entrega no observada devuelve la invocación retenida. La publicación exitosa preserva
la historia previa, rellena la ranura reservada y conserva el resultado real. Una
acción conocida sin bytes de sensor puede registrarse, mientras su objetivo permanece
no disponible. La confirmación heredada no porta ningún resultado y no puede tratarse
como reproducción causal completa. La proyección de captura coincide con la semántica de
objetivo existente e ignora bytes de reinicio. La identidad nativa de ancla y ranura,
la fidelidad de retrollamadas y el comportamiento interno de cursor exigen evidencia de
correspondencia separada.

`check_physical_causal_export.py` comprueba reservas físicas congeladas, fallos
estructurados de acción, bytes objetivo exactos y observaciones completas de
publicación en diario. La reproducción comprueba cada conyunto exportado de guarda de
propiedad, frescura de ranura reservada, rechazos retenidos, orden independiente de
finalización y preservación heredada de entradas. Los informes distinguen
`captured_publications`, que conservan resultados completados, de `legacy_publications`,
que registran eventos sin resultados. La preparación se comprueba en cuanto a
continuidad de etapa externa, propiedad publicada sin cambios y cotas de presupuesto de
trabajo. Las comparaciones de punteros y raíces nativas siguen siendo observaciones de
ejecución suministradas; los cursores internos de árbol, el comportamiento del
asignador y la verdad de adaptadores físicos están fuera de esta prueba.

`CausalObservation` conecta el contrato de fila completada con una retrollamada escalar
nativa declarada: decodificar el resultado exacto de ocho bytes en orden little-endian,
anexarlo a las entradas previas a eventos retenidas y preservar su identificador de
interfaz. Anchos incorrectos y bytes fuera de rango se rechazan. La lectura sigue
usando la consulta previa al resultado; la actualización ejecuta el programa adquirido
exportado sobre las entradas completadas.

`AcquiredCausalObservation` extiende ese contrato a eventos estructurados, consultas,
trazas y bytes exactos de resultado. Ambos adaptadores usan la misma ley de
completitud de entrada: anexar un valor decodificado preservando la interfaz y todo el
prefijo de entrada. El decodificador de bytes tiene un ida y vuelta demostrado y no
puede producir alias entre transmisiones aceptadas distintas. La admisión de filas de
receptor compara el origen previo a eventos completo, la consulta y el contexto,
incluidos datos sensoriales, pose y acción. Una comprobación separada de diario exige
la misma entrada previa a eventos y la transmisión completa de resultado. Estas son
leyes del modelo; el adaptador nativo aún debe suministrar las filas comparadas y las
observaciones de publicación para establecer correspondencia de implementación.

`check_causal_snapshot.py` reproduce historias completas exportadas, incluidas
observaciones antes de cada lectura evaluada, y comprueba la instalación frente a la
historia retenida. Los bancos de entrenamiento y de evaluación fresca, las ramas de
orden de resultados, las entradas completadas de actualización, las lecturas finales,
los pronósticos y la publicación nominal se comprueban conjuntamente. Controles
estrictos rechazan historia, estado, entrada de resultado, valores de banco falsificados
y revisiones reutilizadas. Las identidades de origen y de recibo nativo se conservan
con la exportación congelada. Esto establece correspondencia para las instantáneas
exportadas. La fidelidad nativa de captura, la autoridad física del diario, la
identidad de puntero de interfaz, la aceptación de adquisición y las continuaciones
internas de VM permanecen fuera de esa evidencia; la semántica de retrollamada escalar
y la asociación de exportación a programa son premisas explícitas.

La serialización tipada sin pérdidas es una obligación separada. El ida y vuelta de su
decodificador demuestra inyectividad, y la recodificación identifica la imagen
canónica, excluyendo alias aceptados. Restringir las probabilidades de transmisión a
esa imagen da masa total como máximo uno. Está normalizada en una longitud elegida
exactamente cuando la masa omitida es cero; XOR no elimina esta condición. Estos
modelos ejecutables establecen contabilidad de masa, sin establecer una
representación aprendida, correspondencia nativa de puntuador, dominancia de modelo
nulo ni una cota estadística de horizonte infinito.

### Máximo de KT con conteos fijos {#fixed-count-kt-maximum}

Los certificados nativos de prueba establecen el máximo exacto de KT cuando el
histograma completo por resultado está fijado. Para un tamaño declarado de alfabeto
`K > 0`, defínase `R(a,n) = product(i < n, a + 2*i)`. Una celda con conteos `n_y`
tiene verosimilitud `product_y R(1,n_y) / R(K,sum_y n_y)`. Entre todas las particiones
finitas que preservan cada conteo de resultados, el máximo es
`product_y (R(1,n_y) / R(K,n_y))`.

La prueba construye una partición que alcanza este valor: una celda pura por
resultado, incluidas coordenadas con conteo cero. Deriva positividad, división, fusión,
preservación del histograma completo, eliminación de celdas cero y división por la
verosimilitud empírica fija del padre. Una ley separada de rango de factores relaciona
el recorrido agrupado de contadores comenzando en cero con el mismo producto ascendente.
Conteos totales iguales o el número de resultados observados no pueden reemplazar al
histograma completo ni al alfabeto declarado.

Los [certificados aritméticos constructivos](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
usan inducción y eliminación de identidad. Ambos algoritmos nativos de comprobación
verifican sus términos de prueba; la reproducción independiente en Lean comprueba los
términos exactos con listas vacías de axiomas. El productor comparte lemas comprobados
mediante aplicaciones ordinarias y productos equilibrados, evitando la expansión
repetida sin ampliar el núcleo confiable. Estos son certificados portables, no tácticas
adicionales del lenguaje fuente.

La [reproducción del puntuador congelado](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
reconstruye los conteos a partir de coordenadas ordenadas de contexto, celda y
resultado, y luego comprueba las fracciones exactas de KT y verosimilitud del padre y
la envolvente en Lean. Las comparaciones de fracciones exigen numeradores y
denominadores positivos. La reproducción vincula las identidades de exportación, modelo
capturado, productor y comprobador, y exige una lista de candidatos fijada de manera
independiente. Esta es correspondencia finita de exportación; la traducción de Rust,
las leyes genéricas de `Clone`/`Ord`, la corrección de implementación de `BigUint` y la
propiedad física siguen siendo obligaciones separadas. La cota es diagnóstica: no
autoriza un predictor, admisión, poda ni revalorización.

### Capacidad independiente de resultados {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` demuestra una cota superior finita
ajustada sobre la verosimilitud KT hija dividida entre la máxima verosimilitud empírica
del padre. Para un tamaño fijo positivo de alfabeto `K` y `n` observaciones, sean
`q = n / K` y `r = n % K`, usando división entera. Con el factorial ascendente `(a)_m`
y `w(K,m) = (1/2)_m / ((K/2)_m * m^m)`, la cota es
`G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, con `0^0 = 1`. La prueba cubre toda
partición finita de refinamiento de ancho `K` y construye una partición que alcanza la
igualdad: totales de etiquetas equilibrados divididos en hijos de etiqueta pura. Los
contextos vacíos contribuyen uno; las cotas se multiplican entre contextos.

`VerumExternalReplay/CapacityRecurrence.lean` demuestra la actualización exacta de una
observación, incluido el desbordamiento del cociente. La cota no es monótona en el
conteo de muestras: por ejemplo, `G(8,1) = 1/8` pero `G(8,2) = 1/16`. Puede descartar un
umbral en un prefijo particular; no puede justificar descartar permanentemente un
candidato ni aceptar uno sin su puntuación exacta. Un contexto unitario (`singleton`)
tiene capacidad `1/K`, por lo que refinar contextos únicos de estado exacto no puede
por sí mismo proporcionar generalización predictiva compartida entre estados no vistos.

Estas pruebas de aritmética racional usan los axiomas estándar de Lean `propext`,
`Classical.choice` y `Quot.sound`. Establecen un máximo algebraico finito, no una cota
de error estadístico, ejecución nativa ni corrección de contabilidad de recursos. El
comprobador nativo finito de reproducción conserva su política de axiomas separada y
más estricta.

Para una verosimilitud positiva del padre y `alpha*q` positivo, la comparación exacta
`Q / Pmax > 1 / (alpha*q)` equivale a `alpha*q*Q > Pmax`. Aquí `q` es la masa
asignada de programa y observación. La comparación separada de preferencia de código
`q*Qchild > QparentPredictive` no establece una cota de falsos positivos bajo todas las
nulas.

`VerumExternalReplay/FiniteAdmission.lean` demuestra una cota condicional de error
finito sobre un espacio común de resultados cuyos átomos son caminos completos de
experimento. Si la masa predictiva suma como máximo uno y la máxima verosimilitud del
padre domina punto a punto la probabilidad nula verdadera, la probabilidad de rechazo
de una prueba es como máximo `alpha*q`. La unión sobre una familia finita pagada es
como máximo `alpha*sum(q)`, por ende como máximo `alpha` cuando las asignaciones suman
como máximo uno. Los eventos de rechazo solapados no necesitan ningún supuesto de
independencia. Una selección dependiente de los datos queda cubierta únicamente cuando
su rechazo implica que una de esas mismas pruebas pagadas rechaza. Cada entrada repetida
se cobra; un nombre o una observación nuevos no son gratuitos. Úsese `0 < alpha < 1`
para un nivel de error no trivial.

`VerumExternalReplay/FiniteRisk.lean` extiende este fundamento a primeros cruces en
horizontes finitos arbitrarios. Una masa predictiva no negativa fluye desde cada
historia hacia su conjunto completo de posibles resultados siguientes sin aumentar. Las
historias de primer cruce forman un corte: los descendientes de un cruce anterior no
se cuentan de nuevo. El modelo demuestra que su masa es igual al evento de camino
completo bajo un flujo nulo conservativo. Si la masa nula está acotada por una
envolvente `D`, entonces cruzar `D <= alpha*q*Q` tiene masa de evento como máximo
`alpha*q`. Esta comparación no usa división y permanece definida en historias de masa
cero; la razón misma no necesita ser una supermartingala. Una familia finita
predeclarada con asignación total como máximo uno tiene riesgo de unión como máximo
`alpha`, incluidos eventos solapados.

La publicación retrasada queda cubierta cuando cada camino publicado conserva un cruce de
umbral previo genuino de ese mismo experimento. El evento de camino seleccionado es
entonces un subconjunto del evento de cruce, por lo que su probabilidad obedece la
misma cota. La selección puede depender de la historia finita completa; no necesita
publicar el cruce más temprano. Esto no autoriza un nuevo predictor, una frontera de
experimento retrospectiva, una asignación modificada ni un recibo de cruce inventado.
Una implementación debe preservar la propiedad y el prefijo causal que conectan la
publicación con su cruce original.

El teorema exige ramas completas de resultados, masa predictiva causal y dominancia
nula punto a punto. No infiere estas propiedades a partir de una traza nativa exitosa.
La semántica probabilística de horizonte infinito, las declaraciones adaptativas, la
propiedad retenida de filas y el cálculo exacto de verosimilitud de la implementación
exigen sus propias pruebas de correspondencia.

Estas son garantías condicionales explícitas. La prueba no deriva dominancia de
verosimilitud nula, selección causal de contexto ni un protocolo válido congelado de
entrenamiento y evaluación a partir de conteos. El predictor de cada prueba debe tener
masa total como máximo uno sobre el mismo espacio muestral completo; una puntuación
marginal o de prefijo por sí sola no suministra esa premisa. La detención en horizonte
infinito, las actualizaciones nativas de conteos, las identidades de alfabeto, el
cálculo de verosimilitud y las decisiones reales de admisión siguen exigiendo evidencia
separada.

La formación de caminos dependientes con nombre comprueba la evidencia del camino base,
el portador de la familia y ambas fibras en los extremos. La reducción homogénea exige
evidencia real de reflexividad; extremos de bucle iguales por sí solos son
insuficientes. Véanse las
[reducciones cúbicas](/es/docs/verification/cubical-hott#computational-univalence)
para las fronteras circundantes del comprobador y de los demostradores externos.

El transporte ordinario de caminos comprueba el valor origen frente al tipo izquierdo
del camino y devuelve su tipo derecho. Solo la evidencia reflexiva se evalúa al valor
origen. El transporte cúbico generalizado con una cara de regularidad no está
soportado por este término con nombre.

`HComp` y `Glue` con nombre se rechazan porque su vinculación de dimensiones, elementos
parciales y obligaciones de coherencia aún no se comprueban. Su sintaxis cruda no
puede autorizar reducciones de caras. El álgebra canónica compartida de caras y su
reducción (`lowering`) en el analizador con ámbito, y el álgebra separada de
intervalos de De Morgan con ámbito explícito de dimensión, no reemplazan esos juicios.
La eliminación inductiva superior también se rechaza a la espera de coherencia de
caminos.

No se ha establecido la solidez completa del cálculo con nombre ni la cobertura integral
de extremo a extremo de las pruebas de superficie. La exportación externa de pruebas
sigue sujeta a las restricciones descritas en
[exportación de pruebas](/es/docs/verification/proof-export).

## Véase también {#see-also}

- **[Integración SMT](/es/docs/architecture/smt-integration)** — el subsistema SMT
  circundante (adaptadores de solucionadores, tácticas de búsqueda de pruebas).
- **[Verificación → verificación gradual](/es/docs/verification/gradual-verification)** —
  modelo orientado al usuario, atributo `@framework(...)`, auditoría de frontera
  confiable.
- **[Verificación → enrutamiento SMT](/es/docs/verification/smt-routing)** — política
  de selección de solucionadores.
- **[Biblioteca estándar de pruebas → PCC](/es/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  formato de certificado.
