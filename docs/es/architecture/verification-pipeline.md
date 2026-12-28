---
sidebar_position: 14
title: Pipeline de verificación
description: "El subsistema de verificación SMT: VCGen, enrutamiento, portafolio, extracción y límite de reproducción de pruebas, almacenamiento en caché y APIs de comprobación del núcleo confiable."
locale: "es"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "0f0cdf1f6012a593"
slug: "/es/docs/architecture/verification-pipeline"
---

# Pipeline de verificación {#verification-pipeline}

Esta página documenta la arquitectura interna del **subsistema de verificación SMT**
de Verum para desarrolladores del compilador. El subsistema tiene dos puntos
de invocación en el pipeline de compilación:

:::note{title="La elección del solucionador es un detalle de implementación"}
La capa del lenguaje se comunica con un backend SMT abstracto mediante el rasgo
adaptador `SmtBackend`. El compilador despacha las obligaciones a uno o más
adaptadores de solucionadores a través del enrutador de capacidades; las
selecciones específicas de adaptadores son un detalle interno de implementación
y no forman parte del contrato del lenguaje Verum.
:::

- **Fase 3a — verificación de contratos** — descarga los literales
  `contract#"..."` antes de que el comprobador de tipos vea la función
  anotada.
- **Fase 4 — verificación de refinamientos / dependiente** — se ejecuta como
  un subpaso del análisis semántico (el `DependentVerifier`), recopilando
  obligaciones de tipos de refinamiento, cláusulas `ensures` / `requires` e
  invariantes de bucle.

Los resultados de ambas fluyen hacia la generación de código VBC (Verum
Bytecode) de la Fase 5 como pistas de promoción de nivel y de eliminación de
comprobaciones de límites. Para el modelo orientado al usuario, consulta
**[Verificación gradual](/es/docs/verification/gradual-verification)**; para
la política de selección de solucionadores, consulta **[Enrutamiento SMT](/es/docs/verification/smt-routing)**.

## Inicio rápido {#quick-start}

Ejecuta un único módulo que ejercita de extremo a extremo la recolección de obligaciones, la codificación SMT y la descarga de teoremas:

```verum
/// Single-file target exercising obligation collection, SMT encoding, and proof checking.
fn safe_sub_clamped(a: Int, b: Int) -> Int
    requires a >= 0 && b >= 0 && a <= 1_000_000 && b <= 1_000_000
    ensures result >= 0 && result <= a
{
    if a >= b { a - b } else { 0 }
}

theorem sub_clamped_zero_right(a: Int)
    requires a >= 0 && a <= 1_000_000
    ensures a - 0 == a
{
    proof by auto
}

fn main() {
    assert_eq(safe_sub_clamped(10, 3), 7);
    assert_eq(safe_sub_clamped(3, 10), 0);
    print(f"verification-pipeline safe_sub_clamped(10, 3) = {safe_sub_clamped(10, 3)}");
}
```

## Resumen de subfases {#sub-phase-overview}

La numeración interna (5.1–5.7) siguiente corresponde a las propias etapas
internas del subsistema: el trabajo del solucionador, no las fases públicas del
pipeline.

| Subfase | Etapa | Resumen |
|---|---|---|
| **5.1** | Recolección de obligaciones | tipos de refinamiento, `requires` / `ensures`, invariantes de bucle, pistas de CBGR |
| **5.2** | Codificación SMT | `verum_smt::expr_to_smtlib` + inyección de definiciones reflejadas |
| **5.3** | Enrutador de capacidades | clasificación de teorías → adaptador / portafolio |
| **5.4** | Ejecutor | síncrono / portafolio / validación cruzada, tiempo límite por obligación |
| **5.5** | Límite de extracción y reproducción de pruebas | extracción diagnóstica de registros del solucionador; el núcleo rechaza trazas SMT opacas (`UnsupportedSmtCertificate`) |
| **5.6** | Almacenamiento en caché | huella SMT-LIB → resultado, `target/smt-cache/` |
| **5.7** | Eliminación de límites y pistas de CBGR | informar a la generación de código VBC de la Fase 5 y a la monomorfización de la Fase 6 sobre accesos a arreglos demostrablemente seguros y niveles de referencia |

```mermaid
flowchart TD
    IN[["TypedAST<br/>(desde la Fase 4)"]]
    S1["5.1 · Recolección de obligaciones<br/><i>refinamientos, ensures/requires,<br/>invariantes de bucle, pistas de CBGR</i>"]
    S2["5.2 · Codificación SMT<br/><i>expr_to_smtlib + definiciones reflejadas</i>"]
    S3["5.3 · Enrutador de capacidades<br/><i>clasificación de teorías →<br/>adaptador / portafolio</i>"]
    S4["5.4 · Ejecutor<br/><i>síncrono · portafolio ·<br/>validación cruzada · tiempo límite</i>"]
    S5["5.5 · Límite de extracción y reproducción de pruebas<br/><i>extracción de registros · límite explícito del núcleo</i>"]
    S6["5.6 · Almacenamiento en caché<br/><i>huella SMT-LIB → resultado</i>"]
    S7["5.7 · Eliminación de límites y pistas de CBGR<br/><i>accesos seguros a arreglos · niveles</i>"]
    OUT[["TypedAST anotado + evidencia de verificación"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Recolección de obligaciones {#5-1-obligation-collection}

Recorre el `TypedAST` (y el MIR de la vía de verificación cuando se reduce) y emite un `VerificationObligation` por cada afirmación
lógica que debe cumplirse:

Cada `VerificationObligation` lleva un identificador, un tipo (`kind`), los
enlaces en el ámbito que forman su contexto, un predicado objetivo, el tramo
fuente desde el que se emitió y un modo de verificación (`runtime` / `static` /
`smt` / `portfolio` / `certified`).

Dos enumeraciones `ObligationKind` modelan las obligaciones transportadas a través
de `verum_verification`:

- **`verum_verification::context::ObligationKind`**: `RefinementConstraint`,
  `MemorySafety`, `DataRaceFreedom`, `Precondition`, `Postcondition`,
  `LoopInvariant`, `Termination` y `Custom`.
- **`verum_verification::proof_validator::ObligationKind`** (formas canónicas
  de transmisión para telemetría/diagnósticos): `Precondition`, `Postcondition`,
  `InvariantEstablishment`, `InvariantPreservation`, `Termination`,
  `Assertion`, `Refinement`, `MemorySafety` y `UserGoal`.

| Tipo | Fuente |
|---|---|
| `RefinementConstraint` / `Refinement` | Un tipo de refinamiento como `Int { self > 0 }` o un límite de estrechamiento. |
| `Precondition` | Una cláusula `where requires`. |
| `Postcondition` | Una cláusula `where ensures`. |
| `LoopInvariant` / `InvariantEstablishment` / `InvariantPreservation` | Una cláusula `invariant` en un bucle. |
| `Termination` | Una medida de terminación `decreases`. |
| `MemorySafety` | Una comprobación de seguridad de CBGR / referencias. |
| `DataRaceFreedom` | Una comprobación de seguridad de concurrencia. |
| `Assertion` / `UserGoal` / `Custom` | Aserciones explícitas y objetivos de prueba proporcionados por el usuario. |

Fuentes: `verum_verification::context`, `verum_verification::proof_validator`,
y ganchos en `verum_compiler::phases::verification_phase` y
`verum_types::infer` que emiten obligaciones durante el análisis de flujo.

## 5.2 — Codificación SMT {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` traduce expresiones de Verum a SMT-LIB 2.6. El
traductor maneja:

- Tipos primitivos → clases (`sorts`) SMT (`Int`, `Real`, `Bool`, `Bitvector N`).
- Tipos de datos algebraicos → `declare-datatypes` de SMT.
- Predicados reflejados → `declare-fun` más un axioma definitorio cuantificado
  universalmente (sin codificación recursiva).
- Instanciaciones genéricas → clases SMT monomorfizadas.
- Tipos cúbicos / de caminos → proyectados a su contenido computacional.

Inyección de definiciones reflejadas: se recopila el subconjunto de funciones
reflejadas alcanzables desde la obligación actual (mediante clausura
transitiva), y sus cuerpos se emiten como `(define-fun-rec …)` antes de
`(assert (not goal))` de la obligación.

## 5.3 — Enrutador de capacidades {#5-3-capability-router}

`verum_smt::capability_router` clasifica cada obligación según el uso de
teorías. El clasificador recorre el AST objetivo y lo etiqueta con las teorías
que toca; luego el enrutador asigna el conjunto de teorías a una elección de
adaptador.

| Forma del AST encontrada | Etiqueta de teoría añadida |
|---|---|
| Add / Sub / Mul | LIA |
| Mul de dos no constantes | NIA (no lineal) |
| Bit-and / Bit-or / Shift | BV |
| Index / Length | Array |
| Concat / Matches | String |
| Forall / Exists | Quantifier |

La correspondencia desde el conjunto de etiquetas resultante hacia una elección
de adaptador sigue las reglas siguientes. El enrutador no nombra ningún
solucionador específico: elige el adaptador mejor clasificado cuyas capacidades
declaradas cubran el conjunto de etiquetas. Cuando el modo portafolio está
activo, varios adaptadores compiten entre sí.

| Conjunto de etiquetas | Elección de adaptador |
|---|---|
| Subconjunto de `LIA ∪ BV ∪ Array ∪ Quantifier` | Adaptador más sólido en aritmética lineal. |
| Contiene `String` o `NIA` | Adaptador más sólido en esas teorías. |
| Contiene `FiniteModelFinding` | Adaptador que anuncia búsqueda de modelos finitos. |
| En otro caso (y modo portafolio activado) | Ejecutar en paralelo los adaptadores disponibles en carrera. |
| En otro caso | Adaptador clasificado por defecto. |

## 5.4 — Ejecutor {#5-4-executor}

Tres estrategias de ejecución:

| Modo | Comportamiento | Disparador |
|---|---|---|
| **Single** | Despacha al solucionador elegido por el enrutador; espera el resultado | `@verify(formal)` |
| **Portfolio** | Ambos solucionadores más búsqueda de pruebas en paralelo; la primera respuesta gana | `@verify(thorough)` / `@verify(reliable)` |
| **Cross-validate** | Portafolio más una técnica ortogonal; exige concordancia; error si hay desacuerdo | `@verify(certified)` |

Tiempo límite: por defecto 10 s (`10_000` ms) por obligación, configurable mediante
`verum.toml [verify] solver_timeout_ms`. Al agotarse el tiempo límite, la
estrategia de respaldo (`other-solver` por defecto) reintenta con el
solucionador no preferido.

## 5.5 — Extracción y certificación de pruebas {#5-5-proof-extraction-certification}

Cuando la extracción de pruebas está habilitada, `verum_smt::proof_extraction`
puede solicitar objetos de prueba y núcleos insatisfacibles mínimos a partir de
una respuesta `unsat` del solucionador y normalizarlos en árboles diagnósticos
estructurados de prueba para inspección, almacenamiento en caché y exportación.

:::caution{title="Límite de reproducción de certificados SMT"}
Los registros de prueba de los solucionadores son **evidencia diagnóstica**,
no certificados de prueba reproducidos por el núcleo. En `verum_kernel`,
`replay_smt_cert` y `replay_smt_cert_with_obligation` validan el envoltorio
`SmtCertificate` (versión de esquema, etiqueta de backend reconocida, traza no
vacía, etiqueta de regla y hash de obligación proporcionado por el llamador) y
luego **rechazan explícitamente las trazas opacas de solucionadores con
`KernelError::UnsupportedSmtCertificate`**.

La inspección estructural de metadatos del solucionador o citas de auditoría
sin una prueba reproducida de forma independiente de la proposición enunciada
produce `VerificationVerdict::StructuralOnly`, no la descarga de un teorema. La
aceptación verificada por máquina fuera del límite de confianza del
solucionador utiliza términos de prueba nativos cerrados comprobados por
`verum_proof` (comprobadores duales `verum-native/1` de sustitución y
normalización por evaluación); consulta
**[Límites de confianza del núcleo](/es/docs/architecture/trusted-kernel)**.
:::

**Borrado de pruebas** (por defecto, controlado mediante `[codegen] proof_erasure = true`):
las declaraciones de prueba y el contenido de pruebas fantasma se borran antes de
la generación de código VBC de la Fase 5 para que el ejecutable compilado no
tenga costo de comprobación de pruebas en tiempo de ejecución.

## 5.6 — Almacenamiento en caché {#5-6-caching}

**Clave**: SHA-256 del texto de consulta SMT-LIB canonicalizado más la tupla de
versión del solucionador y el hash de configuración.

**Almacenamiento**: `.verum/verify-cache`, indexado por huella de obligación, que
almacena el resultado de verificación (`sat` / `unsat` / `unknown` / `timeout`) y
los metadatos asociados.

**Invalidación**:
- Cambio en el texto de la obligación → nuevo hash, fallo de caché.
- Actualización del solucionador o cambio de configuración → discrepancia en la
  tupla de versión / hash de configuración, invalidación.
- Manual: eliminar `.verum/verify-cache` o ejecutar `verum clean --all`.

La aceptación desde caché reutiliza veredictos de verificación almacenados para
obligaciones sin cambios; no eleva el veredicto de un solucionador SMT a una
prueba nativa comprobada por el núcleo.

## 5.7 — Eliminación de comprobaciones de límites y pistas de CBGR {#5-7-bounds-elimination-cbgr-hints}

Los resultados del verificador se propagan hacia adelante a la generación de
código VBC de la Fase 5 y a la monomorfización de la Fase 6:

- **Eliminación de límites de arreglos**: si el solucionador demuestra
  `i < xs.len()` para cada sitio de llamada, la comprobación de límites se
  elimina antes de la generación de código.
- **Promoción de nivel de referencia**: si el análisis de escape + los
  resultados de refinamiento demuestran que una referencia `&T` nunca se
  almacena más allá de su ámbito, se promueve a `&checked T` — la generación de
  código emite `RefChecked` en lugar de `Ref`, con costo cero.
- **Elisión de capacidades**: un `Database with [Read]` que nunca alcanza un
  método que requiera `Write` omite la comprobación de capacidad.

La salida del subsistema porta `VerificationPhaseResults`
(`BoundsEliminationResults`, `CBGROptimizationResults` y
`SmtVerificationResults`) consumidos por la generación de código VBC y por
pasadas posteriores conscientes de refinamientos
(`passes/cbgr_integration.rs`).

## Rendimiento {#performance}

La latencia de verificación varía marcadamente según el fragmento de teoría y el
tamaño de la obligación:

| Fragmento de teoría | Enrutamiento y perfil de costo |
|---|---|
| Solo `LIA` / `LIA + BV` | Fragmentos lineales y de vectores de bits decidibles despachados al adaptador principal de aritmética lineal; normalmente rápidos bajo los tiempos límite por defecto por consulta. |
| `LIA + String` | Enrutado a adaptadores con soporte de cadenas; el costo de búsqueda crece con las restricciones de cadenas e interacciones de longitud. |
| No lineal (`NIA`) | Enrutado a adaptadores con soporte no lineal o carreras de portafolio; sustancialmente más costoso y sensible a los presupuestos de tiempo límite. |
| Cúbico / de caminos | Descompuesto por la táctica cúbica antes de entregar las subobligaciones decidibles a la capa SMT. |

Mide la distribución y los tiempos reales para una base de código específica
con `verum build --smt-stats`, `verum smt-stats`, o `[verify].enable_telemetry` /
`[verify].persist_stats`.

## Telemetría {#telemetry}

Ejecutar `verum build --smt-stats` (o habilitar `[verify].persist_stats = true`
en `verum.toml`) persiste las estadísticas agregadas de enrutamiento y los tiempos
del solucionador en `.verum/state/smt-stats.json`, que pueden inspeccionarse o
restablecerse con `verum smt-stats [--json] [--reset]`.

Se utiliza para ajustar el enrutador de capacidades y detectar regresiones entre
actualizaciones de solucionadores.

## Núcleo confiable {#trusted-kernel}

La verificación tiene rutas de comprobación diferenciadas. El cálculo nombrado
`CoreTerm` es comprobado por `verum_kernel`; los certificados cerrados portátiles
utilizan el crate más pequeño `verum_proof` (comprobadores duales
`verum-native/1` de sustitución y normalización por evaluación, con un límite de
trabajador fuera de proceso), y la elaboración opcional de fuente exacta utiliza
`verum_source_proof`. La reproducción independiente en Lean cubre formas
seleccionadas de certificados portátiles. Una comprobación exitosa en una
representación no establece cobertura de las demás.

### APIs de comprobación {#checking-apis}

| Punto de entrada | Rol |
|---|---|
| `verum_proof::admission::replay` | Decodificar estrictamente un `Judgment` de `verum-native/1`, imponer límites estructurales y exigir que acepten tanto el comprobador de sustitución como el de NbE. |
| `verum_source_proof::replay` | Elaborar una declaración fuente seleccionada (`verum-source-pi-id/1` o `verum-source-finite/1`), delegar en `verum_proof` y vincular hashes fuente SHA-256 y tramos. |
| `infer` | Inferir el tipo de un `CoreTerm` nombrado a partir de su contexto y registro de axiomas en `verum_kernel`. |
| `verify_full` | Comprobar la formación del objetivo y comparar el tipo de la prueba con el objetivo en el fragmento `CoreTerm` libre de inductivos. |
| `infer_with_inductives` | Inferir con un registro explícito de declaraciones inductivas. |
| `verify_with_inductives` | Comprobar la formación del objetivo y una prueba frente a ese registro. |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | Validar un envoltorio `SmtCertificate` y el hash de obligación proporcionado por el llamador, y luego rechazar trazas opacas del solucionador con `KernelError::UnsupportedSmtCertificate`. |

La eliminación inductiva ordinaria comprueba la familia completa de ramas, la
propiedad del constructor, la instanciación de parámetros y las hipótesis
recursivas. Los constructores portan su declaración propietaria; una variable
local con la misma grafía no es un constructor. Los campos recursivos provienen
de la declaración antes de la sustitución de parámetros. La recursión anidada
requiere positividad estricta comprobada a partir de la definición del
contenedor, en lugar de asumirse a partir de su nombre.

La conversión de tipos preserva el enlace léxico y distingue entre variables
libres y ligadas. Los parámetros de tipo y los campos de constructor deben
respetar el universo de la declaración. El esquema de declaración no
proporciona un telescopio separado de parámetros de universo para cada
parámetro de tipo de dato.

Las declaraciones se comprueban antes de su admisión. Las definiciones
transparentes deben tener cuerpos cerrados y bien tipados en sus tipos
declarados. Los inductivos mutuamente dependientes se admiten de forma atómica
tras comprobar los tipos de campo, las cotas de universo, el ámbito de
parámetros y la positividad estricta frente a cada miembro del grupo. Los
nombres de tipo desconocidos son errores. Los registros conservan identidades de
dependencia y rechazan un entorno posterior que reemplace una dependencia por
otra declaración con el mismo nombre.

La eliminación de cocientes admite mapas que respetan la relación hacia un tipo
de resultado constante. `QuotElim` porta una prueba explícita `respect`:
entradas relacionadas deben producir salidas iguales. La formación, la
introducción, la función de casos y esa prueba se comprueban en el núcleo. Un
motivo de cociente genuinamente dependiente se rechaza porque la coherencia de
transporte dependiente queda fuera de las reglas admitidas por el núcleo. El
transporte ordinario comprueba que el camino relaciona tipos y que el valor
habita su tipo fuente.

### Base de cómputo confiable {#trusted-computing-base}

Una afirmación de prueba depende del comprobador realmente invocado, su
implementación y entorno de ejecución, y de cualesquiera suposiciones
suministradas mediante su contexto o registro de axiomas. La reproducción
independiente añade una comprobación separada únicamente para el enunciado
exacto y la representación de certificado que acepta. El compilador de Rust,
las dependencias enlazadas y el entorno de ejecución siguen formando parte del
límite de comprobación nativo.

Las tácticas, la elaboración y la búsqueda del solucionador están destinadas a
producir evidencia para su comprobación. Su salida, una entrada de auditoría, un
diagnóstico `VerificationVerdict::StructuralOnly` o un árbol diagnóstico de
prueba reconstruido no constituyen por sí mismos aceptación de la prueba.
Consulta [honestidad de pruebas](/es/docs/verification/proof-honesty) para la
distinción entre evidencia y metadatos de auditoría.

### Limitaciones actuales {#current-limitations}

La eliminación inductiva superior se rechaza porque la API de términos nombrados
no comprueba la evidencia de coherencia de caminos requerida. Sus datos de
declaración y firma no deben interpretarse como una prueba inductiva superior
aceptada.

El cálculo de certificados portátiles admite declaraciones inductivas de primer
orden, constructores con propietario, inducción dependiente y definiciones
locales transparentes. Sus comprobadores de sustitución y normalización por
evaluación y el comprobador de referencia independiente en Lean reproducen este
fragmento. Los campos recursivos directos reciben hipótesis inductivas
explícitas. Los tipos de campos de constructor pueden depender de campos
precedentes; la construcción sustituye sus valores reales y la inducción
preserva esas dependencias mientras inserta hipótesis recursivas. Se rechazan las
autorreferencias y referencias hacia adelante en los tipos de campo. Las familias
indexadas portan un telescopio de índices comprobado, índices de resultado del
constructor y campos recursivos directos en índices explícitos. Sus motivos de
inducción cuantifican tanto sobre índices como sobre valores. Los grupos
mutuamente recursivos y la recursión anidada o con valores funcionales
permanecen fuera de este fragmento portátil. Las declaraciones nombradas deben
traducirse y comprobarse; no se convierten en certificados portátiles de forma
automática. La eliminación general de registros dependientes y los controles de
evidencia alterada se reproducen mediante
`verification/certificates/check_dependent_constructors.py`. La preservación
general de longitud de vectores indexados y los controles de índices mal
formados se reproducen mediante
`verification/certificates/check_indexed_induction.py`.

La introducción de pares dependientes usa la familia esperada: para un objetivo
`Σ(y : A). B(y)`, el comprobador verifica el primer valor en `A` y el segundo en
`B(first)`. Este tipo esperado se propaga a través de funciones, argumentos,
campos de constructor, ramas de inducción y eliminación de identidad. Un testigo
emparejado con evidencia sobre un valor diferente es rechazado. Los algoritmos
portátiles de sustitución y normalización por evaluación y la reproducción
independiente en Lean comprueban estas reglas. Esto no establece la solidez
completa del comprobador ni extiende la gramática admitida de declaraciones
inductivas.

Las familias esperadas también alcanzan las introducciones a través de
definiciones locales transparentes, incluidas cadenas de alias y usos bajo
ligadores posteriores. Cada definición se comprueba antes de su uso, incluso
cuando no se utiliza. Esto no refina el tipo declarado de un resultado arbitrario
de función ni de una suposición de contexto: estos conservan sus tipos
enunciados. Normalizar una expresión no comprobada borraría obligaciones
relevantes.

El comprobador de referencia en Lean utiliza operaciones totales para el
recorrido de ligadores, la sustitución y la reducción débil de cabeza acotada
por combustible (`fuel`). Las pruebas generales establecen la composición de
recorridos, la cancelación de elevación/descenso y la sustitución tras insertar
un ligador fresco, incluidos campos de tipos de datos anidados. Estas pruebas
conciernen a las operaciones ejecutables sobre términos; la preservación de
tipado, el algoritmo completo de comprobación y la correspondencia con la
implementación en Rust siguen siendo obligaciones separadas. El módulo de prueba
es `VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` demuestra la preservación del ámbito bajo
extensión de contexto, elevación y sustitución, y que todo certificado aceptado
por el verificador de referencia tiene una prueba y un objetivo cerrados. La
admisión nativa y la reproducción independiente comprueban el ámbito antes de la
normalización. El ámbito establece que las variables están ligadas; no establece
tipado ni solidez lógica.

`VerumExternalReplay.ReductionScope` demuestra que toda reducción débil de
cabeza acotada por combustible preserva el ámbito, incluida la inducción de
constructores y las ejecuciones truncadas.
`VerumExternalReplay.ReductionSemantics` conecta cada resultado del evaluador
con una secuencia finita de pasos explícitos beta, let, proyección, transporte de
identidad e inducción. Las reglas no asumen la corrección del evaluador. El
agotamiento del combustible puede dejar un término reducible, por lo que la
alcanzabilidad no implica normalidad. Estos resultados no establecen
preservación de tipado ni correspondencia con el comprobador en Rust.

Los certificados de política de ejecución también comprueban la acción
condicional y la identidad de continuación, la preservación de colas externas,
el rechazo de crédito tras error o desenrollado (`unwind`), y la preservación de
recibos a través de la interpretación. Una interpretación fallida sigue siendo
inadmisible tras transformaciones posteriores. La confirmación de transporte y la
elegibilidad para crédito de resultado son hechos distintos. Estas son leyes
generales del modelo de política explícito, comprobadas junto con controles de
rechazo de políticas alteradas; la correspondencia con el código de aplicación, el
consumo afín, la fidelidad del adaptador y la entrega duradera siguen siendo
obligaciones separadas. El punto de entrada reproducible es
`verification/certificates/check_dispatch_contract.py`.

La localidad de soporte de candidatos se comprueba como un contrato condicional
separado. En un candidato válido fijo, preservar la pertenencia y los testigos
de soporte en un dominio admitido no vacío preserva la admisión de ese mismo
dominio. El soporte temporal y de eventos pueden tener testigos diferentes. La
selección dentro del conjunto elegible conserva la pertenencia en el universo
completo de situaciones; la comparación de identidad exige el mismo dominio y
contexto de puntuación. Estas leyes a nivel de predicado no demuestran umbrales
aritméticos, confianza estadística, completitud del optimizador ni
correspondencia con la aplicación. Expandir el universo completo puede cambiar el
costo de selección. El punto de entrada reproducible del comprobador es
`verification/certificates/check_candidate_locality.py`.

La ejecución finita general y la preservación de observaciones se comprueban
usando este fragmento. El enunciado requiere conmutación de pasos en cada acción
admisible ejecutada y preserva los estados visitados, la terminación y las
cargas útiles de rechazo. No establece selección de programas, aprendizaje,
efectos externos reales ni la correspondencia de una implementación arbitraria
con esas premisas. Consulta
[certificados generales de trazas](/es/docs/architecture/differential-lean-checker#general-trace-certificates).

La inicialización retrospectiva tiene un criterio constructivo: en cada fibra
ocupada de historia alcanzable, el estado consultado tiene un único valor
compatible si y solo si la consulta es constante en esa fibra. No se requiere
ningún valor para un diagnóstico inalcanzable. El refinamiento transporta toda
la familia de estados compatibles conservando cada testigo de historia; no
selecciona un representante arbitrario ni restablece el estado a un valor por
defecto. Estos enunciados están demostrados en
`VerumExternalReplay.DiagnosticFactorization` y se reproducen nativamente
mediante `verification/certificates/check_diagnostic_fibres.py`. El criterio de
unicidad no proporciona por sí mismo un algoritmo ejecutable de reconstrucción.

Los transportes exactos de un paso también se componen: si cada incrustación
conmuta con su ejecución parcial mediante `Option.map`, su composición también lo
hace. La definición (`definedness`) se preserva y se refleja; la inyectividad de
la composición requiere además la inyectividad de ambas incrustaciones. Estas
leyes condicionales tienen pruebas directas en Lean en
`VerumExternalReplay.ExactTransports` y reproducción portátil mediante
`verification/certificates/check_exact_transports.py`. No verifican una gramática
de adquisición, un aprendiz, una implementación ni una generalización empírica.

Los programas finitos de registros tipados tienen un teorema separado de
preservación estructural en `VerumExternalReplay.TypedPrograms`. Las referencias
indexadas por contexto permiten entradas y registros anteriores, incluidos
resultados intermedios compartidos; las listas de argumentos heterogéneas hacen
cumplir la signatura de cada primitiva. La traducción expande cada primitiva
fuente a un programa objetivo finito, con sustitución que evita captura y
empalme de continuaciones. Dada una correspondencia exacta de primitivas y
literales, el teorema preserva todo el resultado de ejecución `Option` en cada
entrada traducida, incluido el fallo en una instrucción cuyo resultado no se usa.

Las clases (`sorts`) fuente y objetivo pueden diferir, y múltiples clases fuente
pueden asignarse a la misma clase objetivo. El reetiquetado de registros
preserva las posiciones, y los programas expandidos pueden usar clases
intermedias fuera de la imagen de esa asignación. La definición se preserva y se
refleja; la reflexión de un resultado particular requiere además una traducción
de valores inyectiva para esa clase de resultado. Estos enunciados cubren
operaciones parciales deterministas puras y programas ansiosos finitos. No
establecen efectos, ejecución recursiva, costos de recursos ni correspondencia
entre compilador y entorno de ejecución. La reproducción y los controles de
prueba alterada están disponibles mediante
`verification/external/lean/check_typed_programs.py`.

`ProgramTotality` deriva condiciones exactas de éxito a partir de esta IR
tipada. Un certificado suministra una precondición de entrada y una relación de
salida; su precondición más débil se cumple exactamente cuando el evaluador
existente devuelve un valor que satisface esa relación. Las pruebas de dominio de
primitivas se componen con contratos de continuación y empalme demostrado de
programas. La misma condición se aplica a través del descenso (`lowering`) de
código finito, de modo que las llamadas fallidas no usadas, los operandos no
resueltos y los destinatarios de llamada ausentes no pueden desaparecer de un
argumento de totalidad. Las condiciones cerradas son decidibles cuando el
predicado de salida es decidible. Estas leyes cubren código ansioso finito; la
compleción de recursos nativos, la ejecución recursiva y la correspondencia de
Branch/Fold necesitan pruebas separadas.

El cálculo portátil nativo comprueba la misma ley general de preservación de
macros, incluidos sus corolarios de definición y reflexión inyectiva de
resultados. Las referencias indexadas por contexto, los entornos heterogéneos,
la sustitución y el empalme de continuaciones son definiciones comprobadas
ordinarias. Los entornos son productos dependientes derivados; las pruebas usan
inducción estructural y transporte de identidad sin asumir extensionalidad de
funciones. Tanto los algoritmos nativos como el comprobador independiente de
reproducción en Lean validan los certificados generados mediante
`verification/certificates/check_typed_programs.py`. Los controles de evidencia
cambiada rechazan las premisas omitidas de correspondencia e inyectividad. Los
controles de ejecución cubren clases fuente fusionadas, clases intermedias solo
del objetivo, instrucciones fallidas no usadas y captura de registros.

El certificado nativo cuantifica sobre portadores de clase y valor del universo
base; el teorema directo en Lean permite niveles de universo independientes.
Estos son resultados de preservación de modelo. La correspondencia con la
elaboración del lenguaje fuente y el compilador/entorno de ejecución reales
sigue siendo una obligación separada. Un productor de certificados nombrado no es
el elaborador del lenguaje fuente Verum.

Los observadores parciales puros usan un estado inicial, una operación de
actualización y una operación separada de lectura. La reproducción concuerda con
el plegado en línea en cada historia finita ordenada de eventos. La conmutación
de estado inicial, actualización y lectura implica preservación exacta de
observaciones y reflexión de definición; estos transportes se componen. Los
productos requieren ambos componentes: sus dominios de actualización y lectura son
las intersecciones de los dominios de los componentes respectivos. Una lectura
indefinida no bloquea silenciosamente las actualizaciones de estado, y un
producto pendiente no puede devolver solo la salida de un componente.

Los observadores pueden compartir la ejecución de actualizaciones cuando tienen
estados iniciales iguales y actualizaciones parciales deterministas puras
extensionalmente iguales sobre la misma historia ordenada.
`VerumExternalReplay/SharedUpdates.lean` demuestra que cada lectura separada
recibe el mismo estado resultante. Una actualización fallida conserva su primera
posición de fallo, estado precedente, evento de entrada y error; añadir eventos
no puede borrar ni reemplazar ese rechazo. Nombres, hashes o salidas muestreadas
iguales no establecen la premisa, y el estado mutable oculto del anfitrión la
invalida. Estas leyes justifican factorizar el cálculo del modelo; la propiedad
nativa, la planificación y los costos de recursos aún necesitan evidencia de
correspondencia independiente.

`VerumExternalReplay/SealedAppend.lean` vincula la evidencia comprobada de
anexión con la fuente, las identidades exactas de historia predecesora y
sucesora, y la longitud completa del prefijo. Contenidos iguales bajo identidades
diferentes no permiten reutilización. La ausencia de evidencia selecciona el
escaneo existente; la evidencia discordante rechaza el límite. La inducción sobre
límites contiguos aceptados preserva la fuente y los eventos originales.
Continuar el evaluador de actualización existente sobre el sufijo exacto
preserva su resultado, incluido el primer rechazo. Estas leyes requieren
historias inmutables y una igualdad de eventos legítima y estable; un `Arc` no
demuestra por sí mismo ninguna de las dos premisas. La contabilidad de trabajo
nativo y la propiedad retenida siguen siendo comprobaciones separadas.

`VerumExternalReplay/PersistentEvents.lean` conecta bosques inmutables de
fragmentos con listas ordenadas de eventos. Cada rama debe almacenar en caché su
conteo exacto de eventos, y la longitud exterior de una instantánea debe ser
igual a la suma a través de sus raíces. Bajo estas invariantes, la búsqueda en
árbol e instantánea concuerda con la indexación de listas, incluido el límite
final. Las fusiones ordenadas con acarreo preservan el predecesor seguido del
nuevo sufijo; las anexiones completadas preservan los índices antiguos y exponen
los índices del sufijo en el desplazamiento correcto. Por lo tanto, continuar el
evaluador compartido de actualización preserva su resultado y el primer rechazo.
Diferentes tamaños de fragmento y bifurcaciones retenidas no cambian la
secuencia de eventos. Vincular identidades de eventos con propietarios reales en
tiempo de ejecución, comprobar transiciones nativas y justificar cotas de
equilibrio o recursos son obligaciones separadas. Estas leyes de representación
no reemplazan la comprobación pagada de igualdad de prefijos.

`check_persistent_history_export.py` comprueba operaciones nativas congeladas de
anexión frente a esta representación, conservando las identidades exactas de
instantánea, nodo y propietario de entrada. Comprueba rechazos de trabajo, orden
de publicación, indexación y conteos de propietarios retenidos; las capacidades
de almacenamiento reportadas se comprueban solo como cotas inferiores. Campos de
ciclo de vida faltantes o esquemas desconocidos rechazan la reproducción. El
esquema de bordes más rico también comprueba los propietarios de anexión
devueltos, el envenenamiento tras un desenrollado del medidor de trabajo, el
comportamiento de reintento y los límites mixtos de iteradores hacia adelante y
hacia atrás. Las etiquetas no sustituyen la identidad del propietario; el tiempo
de vida del cursor sigue las operaciones registradas. Estas exportaciones finitas
usan orígenes abstractos y no establecen propiedad física en tiempo de
ejecución, comportamiento arbitrario ante pánicos ni corrección del motor
completo.

`check_periodic_routing_export.py` comprueba una proyección nativa separada de
enrutamiento automático: cada acción física recibe como máximo su única concesión
de adquisición, los límites periódicos preservan el propietario pendiente y un
primer rechazo de retención sigue siendo persistente (`sticky`). Los recibos
liquidados deben conservar sus concesiones reales y concordar con los totales del
libro mayor. Ejecuciones nativas independientes cubren derecho cero, un
materializador en pausa y rechazo por capacidad a lo largo de múltiples ventanas
de retención. Estas ejecuciones no tienen titulares instalados; no establecen
retención de titulares ni decisiones de daño, propiedad oculta de la VM ni un
teorema universal de refinamiento.

`VerumExternalReplay/ObservableLasso.lean` cubre una trayectoria finita autónoma
de estados que se cierra volviendo a un estado anterior. Para los estados
`0..n-1` que se cierran en `r`, la proyección cronológica `i mod p` preserva
cada transición exactamente cuando el período positivo `p` divide a `n-r`.
Emparejar la etiqueta exacta de cada estado con la etiqueta en `i mod p`
preserva entonces todas las observaciones finitas a través del modelo de
ejecución compartido. Se permite un transitorio interno invisible: los estados
`0,1,2,1,2,…` con etiquetas `0,1,0` producen el ciclo observable puro
`0,1,0,1,…`.

El candidato válido mínimo es el período positivo mínimo de toda la palabra
observable infinita. Recíprocamente, cualquier período observable puro positivo
implica que la longitud del ciclo en bruto es un candidato válido, por lo que el
rechazo exhaustivo de la familia acotada de candidatos demuestra la ausencia de
periodicidad pura. La prueba usa periodicidad bajo restos y máximos comunes
divisores; no infiere un período solo a partir de una muestra finita. Un período
observable arbitrario no minimal no tiene por qué dividir la longitud concreta
del ciclo. El uso nativo requiere un portador cerrado completo, etiquetas
inmutables exactas y correspondencia con la ejecución real de actualización y
lectura. La vinculación de revisión y la propiedad de la publicación actual son
obligaciones adicionales; estos resultados no establecen el período de un entorno
físico ni la eficiencia de adquisición.

La construcción del observador especializa el teorema de programas tipados a
filas arbitrarias heterogéneas de entrada de eventos y consultas de lectura. La
sustitución de registros representa el enlace explícito de entradas, incluidas
referencias repetidas o reordenadas. Tanto los comprobadores nativos como la
reproducción independiente en Lean validan los certificados completos de
preservación y definición de observadores de programas tipados mediante
`verification/certificates/check_partial_observers.py`. Los teoremas directos en
Lean y los controles de prueba causal se comprueban mediante
`verification/external/lean/check_partial_observers.py`. La preservación de
estados visitados también reutiliza el modelo de ejecución de refinamiento
conservador.

Cada teorema concierne a una historia ordenada desde su origen declarado. Las
historias independientes no pueden combinarse sumando sus estados finales, y el
estado suficiente para un observador no tiene por qué soportar otro observador.
Estos resultados asumen la correspondencia declarada de primitivas puras y
entradas. No establecen un aprendiz, un adaptador concreto de tiempo de
ejecución, procedencia física de eventos ni costos de recursos. La indefinición
semántica y los presupuestos agotados de comprobación o ejecución son distintos.

El formato admitido de exportación de observadores puede comprobarse frente a
este modelo con `verification/external/lean/check_observer_export.py`. La
extracción preserva árboles finitos de código propio, llamadas léxicas, aridad
declarada de operandos, toda instrucción ansiosa, salida explícita o del último
registro y enlaces de entrada ordenados. El descenso (`lowering`) usa
sustitución comprobada de registros y empalme. El modelo semántico concreto
representa aritmética comprobada de 64 bits, empaquetado truncado de bytes y
rechazos exactos de primitivas. Las clasificaciones suministradas de rechazo de
primitivas se comprueban explícitamente; un rechazo de recurso no puede
sustituirse por indefinición semántica.

El modelo operacional conserva posiciones de parada, registros de prefijo,
conteos de despacho y contabilidad estructural de trabajo. La admisión de
observadores comprueba la interfaz y el ancho de entrada, comparte la asignación
de despacho entre lecturas y actualizaciones y cobra la selección de raíz por
separado de la ejecución del cuerpo. El teorema `execute_projection` en
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
demuestra que toda ejecución finita que se completa o se rechaza semánticamente
tiene el mismo resultado parcial que el descenso tipado. Una parada por
presupuesto no arroja ninguna conclusión sobre la definición del cálculo puro.

Cada igualdad exportada es comprobada por el núcleo de Lean frente a una
instantánea privada del modelo. Los informes conservan las fuentes de prueba,
identifican los bytes del modelo, de la exportación y del comprobador, y auditan
los axiomas del teorema. Una reejecución fallida reemplaza un veredicto
anterior; solo un informe completo con `status: verified` establece la
aceptación. Por lo tanto, las observaciones reales pueden comprobarse respecto a
rechazos exactos y trabajo acumulado, incluidos fallos después de que un cuerpo
se haya completado. Esta contabilidad modela el medidor acotado exportado y
contadores de 64 bits, con enlaces válidos y estados de presupuesto
alcanzables. No establece comportamiento arbitrario del medidor, cotas físicas
de tiempo o memoria, propiedad externa, comportamiento ante pánicos ni
procedencia de eventos. La conformidad finita es distinta de una prueba
universal del entorno de ejecución externo y de la reproducción de certificados
nativos de Verum.

El modelo de ciclo de vida en `VerumExternalReplay/ObserverOwnership.lean`
comprueba la identidad de instancia antes que la identidad de estado. Un commit
rechazado conserva su preparación original y deja el destino sin cambios. Una
nueva asignación de estado invalida preparaciones anteriores incluso cuando su
valor no haya cambiado. Las lecturas conservan su corte inmutable; una
bifurcación tiene un propietario de instancia independiente. Relacionar estas
identidades con asignaciones vivas y constructores privados es una obligación
explícita de implementación externa; el modelo no establece seguridad de memoria
afín ni comportamiento ante pánicos.

`VerumExternalReplay/ObserverInstallation.lean` comprueba la ruta semántica de
instalación: un prefijo compatible del receptor no contiene huecos y se
reproduce desde el estado inicial de la definición. La historia retenida en
conflicto bajo el mismo origen se rechaza. Las comprobaciones de rechazo
estructural preservan el orden nativo: un corte inválido precede a las
comparaciones de historia, las comparaciones de entrenamiento preceden a las
comparaciones frescas y el primer conflicto precede al primer hueco. Los cortes
son relativos al nacimiento del lenguaje de entrada en el diario; una posición
global de evento no puede sustituir esa longitud relativa. La admisión, la
fidelidad de origen y los rechazos de recursos en tiempo de ejecución siguen
siendo obligaciones separadas.

`VerumExternalReplay/ExactNames.lean` demuestra que una tabla de solo anexión de
claves exactas asigna nombres estables e inyectivos dentro de un espacio de
nombres compartido. Una clave puede contener tanto la entrada completa como una
salida estructurada arbitraria. Los nombres existentes permanecen disponibles al
alcanzar la capacidad; rechazar una nueva clave preserva la tabla. Las
bifurcaciones deben compartir el espacio de nombres para que estas garantías se
apliquen entre ramas. Tablas independientes pueden asignar el mismo número a
claves diferentes, por lo que las etiquetas numéricas de época iguales por sí
solas no establecen propiedad común. Estas son leyes generales del modelo; las
observaciones congeladas de implementación se comprueban por separado.

`verification/external/lean/check_lifecycle_export.py` comprueba la exportación
separada de ciclo de vida. Preserva valores estructurados completos, identidades
de fuente tipadas, historias ordenadas y clases de identidad de asignación
retenidas. Los propietarios repetidos deben conservar sus definiciones y cargas
útiles inmutables; las nuevas bifurcaciones y preparaciones deben tener
identidades frescas. La instalación se reproduce de forma independiente a partir
del prefijo del receptor. Las comprobaciones de nombrado conservan la tabla
compartida a través de las observaciones y comprueban los cargos de comparación y
el comportamiento de rechazo.

Una invocación reanudable puede reportar `Suspended` con su fase de observador,
razón de rechazo de trabajo o despacho, conteo acumulado de despachos y
presencia explícita de error de medidor. El comprobador de ciclo de vida
preserva esto como un rechazo de recurso sin construir un informe de ejecución.
Comprueba la monotonía observable del presupuesto y acota el delta de despacho
de la concesión actual mediante el conteo acumulado de invocaciones. Estos
metadatos no portan los marcos retenidos, operandos ni propiedad necesarios para
reanudar. La corrección de la continuación requiere evidencia separada de
transición de estados; la reproducción heredada de ejecuciones completadas no la
establece.

`verification/external/lean/check_transfer_export.py` comprueba el código
transferido frente a la tarjeta portátil original y su terna correlacionada
declarada de inicializador/actualización/lectura. El puntuador exacto preserva el
alfabeto congelado completo para cada contexto, incluidos resultados no
observados, y agrupa los hijos por valores completos de lectura dentro de cada
contexto. Comprueba el KT hijo tanto frente al KT padre como frente a la máxima
verosimilitud empírica del padre, usando aritmética exacta y umbrales estrictos
de selección y riesgo. La confirmación compara la puntuación conjunta con el
entrenamiento y aplica los umbrales de la familia original; no requiere que la
puntuación solo fresca pase de forma independiente. Un receptor instalado debe
haber comprado entrenamiento y confirmado validación conjunta; recalcular
correctamente una decisión negativa no establece admisión.

La instalación y el estado actual son límites de reproducción separados. El
comprobador pliega el prefijo de instalación original y la historia actual
completa frente a sus respectivos cortes retenidos, comprueba prefijos inmutables
y evidencia posterior, y rechaza una instantánea emparejada con la historia
incorrecta. La publicación bifurca el observador instalado, por lo que el
propietario publicado difiere del propietario de instalación retenido. Sin
observaciones de transición, estas comprobaciones establecen únicamente valores
de extremos y separación de identidades. Cuando se suministra la traza nativa
original, el comprobador sigue los commits de puesta al día, la bifurcación de
publicación y las lecturas en su orden real. Cada commit exitoso debe consumir
el siguiente evento de historia retenida. Sus cortes anterior/posterior, valores
completos y el informe de ejecución del cuerpo expuesto deben concordar con el
modelo independiente; las transiciones faltantes, identidades reutilizadas e
informes cambiados se rechazan.

Los informes de cuerpo se reproducen con trabajo de modelo suficiente. No
reconstruyen el presupuesto de trabajo nativo ni certifican costos de asignación.
El adaptador tampoco establece procedencia física de eventos, transiciones
rechazadas o no observadas, validez arbitraria de tiempos de parada ni límites
de ingreso de letras completas.

`VerumExternalReplay/RetainedExecution.lean` proporciona a la VM retenida marcos
explícitos, ámbitos léxicos, registros, prefijos de argumentos resueltos y fases
de instrucción. Una vista de fuente inmutable suministra el despacho, los
operandos y la salida seleccionada de cada ámbito. El adaptador propio de código
finito preserva estas observaciones; resolver una instrucción no copia su lista
circundante de instrucciones. La ejecución atómica, por fases y sin medidor
comparte las mismas transiciones e interfaz de fuente.
`RetainedExecutionTrace.lean` demuestra que los servicios completados desde el
mismo estado y semántica fija tienen estados finales idénticos y resultados
ordenados de callbacks, con independencia del segmentado (`slicing`). También
demuestra asignaciones originales inmutables, uso monótono y contabilidad exacta
a través de concesiones. Los intentos rechazados permanecen en la historia del
servicio; las concesiones atómicas descartadas por tamaño insuficiente no se
suman para formar una instrucción admitida. Estas son leyes del modelo; su
aplicación a una implementación requiere observaciones originales de transición y
un adaptador semántico explícito.

`VerumExternalReplay/WorkDrain.lean` proporciona un contrato de terminación y
composición para un servicio que drena una concesión de trabajo existente. Todo
callback que continúa debe o bien reducir el trabajo restante o bien disminuir un
rango de fase retenido con trabajo sin cambios. Los pasos pagados pueden
restablecer el rango; los traspasos no pagados no pueden formar un ciclo. En su
lugar, un callback puede ceder el control explícitamente (`yield`), preservando
su estado y devolviendo el control sin afirmar compleción. Las concesiones cero
nunca invocan el callback, y las cesiones, resultados completados y rechazos
conservan su estado exacto, trabajo restante y efectos ordenados.

`GuardedDrain.lean` construye este contrato de progreso a partir de un guardia en
tiempo de ejecución. Un callback pendiente que aumenta el trabajo se rechaza;
uno que no gasta trabajo y no disminuye su rango cede el control. El guardia
conserva todo el estado, trabajo y efectos del callback, y preserva los
resultados listos/rechazados ya devueltos. No oculta un medidor inválido
recortando su valor. Por lo tanto, la contabilidad de trabajo acotado sigue
requiriendo un medidor monótono. Una codificación demostrada de rango finito
preserva la comparación lexicográfica de un ordinal acotado invertido, nivel de
ciclo de vida y fase local, sin añadir aritmética a la implementación nativa.
Invertir un ordinal no acotado no proporcionaría el mismo argumento de
terminación.

El controlador (`driver`) usa directamente el callback suministrado, sin un
límite arbitrario de iteración ni un cargo adicional para el bucle exterior. Las
pruebas componen invariantes del callback, contabilidad y correspondencia de
transiciones, y rechazan una ejecución truncada que aún tenga trabajo y progreso
pendiente. Aplicar este contrato a un servicio nativo requiere evidencia de su
rango de progreso y de cada callback real, incluidos los rechazos de recursos.
Contadores finales iguales o una reproducción de un bucle interno de puntuación
por sí solos no establecen esa correspondencia. El contrato tampoco demuestra
una cota de tiempo de reloj de pared ni terminación dentro de callbacks
externos.

`check_guarded_driver_export.py` comprueba observaciones congeladas del
controlador nativo frente a `GuardedDrainTrace.lean`: cada concesión de trabajo,
par trabajo/rango de callback y cesión explícita o agotamiento debe seguir al
guardia y preservar la continuidad dentro de su concesión. Una concesión cero
no puede contener un callback. Estas comprobaciones usan los rangos finitos de
ordinal, nivel y fase de la representación nativa exportada. La procedencia de
fuente y binario debe establecerse por separado. Los retornos exteriores listos y
rechazados siguen la rama de fuente inspeccionada; el paquete no observa esos
valores de retorno exteriores por separado. Las proyecciones de rango también
omiten cargas útiles de transacción retenidas, por lo que esta reproducción no
establece propiedad completa del receptor o de la VM.

`check_service_export.py` comprueba operaciones reales dentro de un servicio
retenido: compleción de validación, la compuerta pagada de publicación,
preparación del receptor e instalación. Cada operación exportada debe unirse a la
proyección de instantánea completa de su predecesor. El comprobador de
controlador existente verifica consumo de trabajo, progreso de fase y parada;
los resultados exteriores observados por separado deben concordar con la
operación final. Las concesiones cero no contienen operaciones, y tanto los
errores de publicación como los receptores bloqueados conservan sus hechos reales
de trabajo y propiedad.

El adaptador comprueba las identidades de intento, definición, publicación,
admisión de firma y piso instalado dentro de cada traza. El linaje físico y el
ordinal permanecen fijos durante el servicio; la instalación avanza la época de
salida mientras conserva el enlace fuente original. Las identidades de Arc son
etiquetas opacas locales al proceso, por lo que ejecuciones independientes se
comparan mediante un renombrado biyectivo dentro de cada traza. El resultado de
publicación admitido conserva una firma a la espera de su fuente. Las
instantáneas omiten cargas útiles de VM, estado de asignación y otras entradas de
cola; estas comprobaciones establecen la correspondencia exportada de control y
propiedad, no refinamiento completo de la VM, corrección FIFO ni terminación
dentro de un callback.

`check_preaction_export.py` comprueba el límite de registro expuesto. Un
predictor retenido debe concordar con sus asignaciones de consulta/evento, y el
guardia nativo de instantánea actual debe concordar con las identidades de
revisión y puntuación aprendida del predictor. Los propietarios bifurcados
siguen siendo distintos incluso cuando sus valores coinciden.
`RetainedOwnership.lean` comprueba cada registro frente a su enlace anterior: las
asignaciones retenidas de muestra, consulta, evento y predictor no pueden
cambiar bajo la misma clave de propietario/invocación. Una eliminación o reemplazo
observado retira ese enlace, que no puede reaparecer después. Estas propiedades
se componen a lo largo de toda la secuencia de puntos de control aceptados,
incluidas observaciones de propietarios no relacionados. Las evaluaciones
registradas y tardías se comparan con registros observados anteriormente e
identidades de invocación completadas. Los puntos de control de invocación
suministrados deben seguir el modelo de fases: la cancelación y la entrega
desconocida no pueden convertirse en compleción. El modelo suministra un posible
camino de transición entre puntos de control; las fases intermedias omitidas no
se tratan como observaciones.

El adaptador también comprueba que los rechazos expuestos de invocación y
objetivo preserven la frontera de tiempo de ejecución, registro y receptor. El
predicado nativo de coincidencia de captura sigue siendo una observación: este
paquete no expone por separado sus entradas de igualdad de ranuras y presencia.
El constructor privado del registro vincula el predictor con su instantánea;
comprobar los campos expuestos no demuestra ese constructor ni el asignador. Las
cargas útiles de transacciones pendientes, la planificación de listas, la
ejecución de VM y la aritmética de puntuaciones requieren su propia evidencia.
Una etiqueta de fase por sí sola no puede establecer propiedad a través de la
predicción, la observación y el aprendizaje.

`verification/external/lean/check_retained_execution_export.py` reproduce
observaciones nativas congeladas de máquina frente a `RetainedNative.lean`.
Comprueba marcos vinculados a fuente, operandos resueltos, orden de callbacks,
guardias activos, orden de admisión, cargos parciales de trabajo e informes de
consumo. Las llamadas a primitivas interrumpidas conservan su envenenamiento y
trabajo cobrado; no se inventa ningún valor de retorno para un desenrollado. Las
ejecuciones completas y segmentadas deben compartir su fuente real, semántica y
autoridad de entrada antes de comparar sus estados finales y flujos de
callbacks.

`verification/external/lean/check_retained_invocation_export.py` extiende este
límite a la llamada envolvente. Comprueba el corte retenido y la propiedad de
entrada, prefijos pagados de enlace, la asignación original inmutable, cargos de
despacho por servicio, preservación de un cuerpo completado ante trabajo de
salida denegado, y la lectura seleccionada o actualización preparada. Los valores
de enlace y salida se reproducen de forma independiente en Lean; las clases de
identidad de asignación y las instantáneas intermedias de envoltorio se
comprueban mediante el protocolo de extracción. Ninguno de los dos comprobadores
autentica al exportador ni demuestra pureza arbitraria de callbacks, éxito de
asignación, comportamiento no observado de instalación y commit, o corrección
nativa universal.

`VerumExternalReplay/AffineService.lean` separa la propiedad retenida, un
resultado consumido y el envenenamiento. Sus leyes generales demuestran que los
reintentos consumidos preservan el resultado previo y no pueden cambiar la carga
útil ni emitir efectos; el envenenamiento prevalece sobre el consumo. La
clasificación de errores es independiente de la propiedad: un fallo terminal de
recurso consume la llamada, mientras que la suspensión en un límite original
inmutable retiene el estado sin prometer progreso adicional.

El adaptador de invocación conserva el defecto de estado terminal del esquema
original y admite explícitamente el esquema corregido. Los reintentos terminales
corregidos conservan `AlreadyReturned`, `Undefined` o `Resource` según
corresponda, sin trabajo repetido, callbacks ni publicación. La reproducción
vincula retornos normales y guardias de entrada al modelo de ciclo de vida afín.
Las observaciones preservadas ejercitan reintentos a través de la llamada
envolvente; no ejercitan el guardia consumido de la invocación directa ni cada
clasificación y proyección de reanudabilidad. Esas ramas necesitan sus propias
observaciones nativas. Superar estas reproducciones finitas tampoco anula los
fallos en la ejecución de integración más amplia del productor.

`VerumExternalReplay/RetainedNames.lean` modela una comparación o inserción
admitida en un escaneo reanudable de nombres exactos. Su invariante de prefijo
comprobado sobrevive a anexiones en tabla compartida. El trabajo denegado
preserva el cursor; el nombrado exitoso se proyecta al internador exacto y
preserva la inyectividad entre ramas. Esto requiere la misma clave completa y
propietario de espacio de nombres, actualizaciones serializadas de solo anexión,
comparación exacta y asignación exitosa. No establece correspondencia con
continuaciones nativas sin sus observaciones de estado.

`verification/external/lean/check_retained_names_export.py` comprueba una
exportación separada de cursores nativos de nombrado tras la evaluación del
cuerpo. Las concesiones de cero y una unidad se comprueban frente a la
transición de escaneo retenido. La exportación porta las identidades reales de
cursor y de propietario de entrada, la consulta completa y el valor
seleccionado, el corte nativo y el espacio de nombres propiedad del cursor. Las
anexiones cronológicas de hermanos y las concesiones de capacidad se comprueban
frente a la misma tabla. Las instantáneas faltantes, las claves sustituidas y
el progreso no observado se rechazan. Este límite cubre el nombrado; no verifica
la evaluación previa de la VM ni autentica las identidades de puntero
exportadas. CI reproduce las observaciones originales congeladas de cursores
nativos y rechaza la propiedad de entrada alterada, las posiciones de escaneo,
los resultados de hermanos, las tablas compartidas y los límites de capacidad. La
consulta retenida también debe compartir su propietario de entrada nativo real y
su contenido completo con la llamada que produjo el valor seleccionado.

El adaptador semántico de observador adquirido modela operaciones comprobadas de
64 bits, trazas de eventos del más antiguo al más reciente, consultas y
resultados estructurados. La capacidad de traza de primitivas es un rechazo de
recurso; los datos faltantes son indefinición semántica. Controles sintéticos
positivos y de exportación corrupta validan el propio comprobador. La aceptación
de una implementación requiere que su exportación congelada real y las
identidades registradas del productor superen la reproducción; esos controles por
sí solos no constituyen evidencia en tiempo de ejecución. El límite excluye
fallos del asignador, medidores arbitrarios, objetivos de 32 bits, corrección del
aprendizaje e inscripción por defecto.

Las versiones del adaptador son explícitas. `AcquiredV1` conserva el formato
heredado de eventos; `AcquiredV2` requiere un campo opcional `pose` en cada
evento y admite `Unit`, `Zero`, `EmptyTrace`, `Identity`, `EventPose` y
`QueryPose`. Una pose histórica ausente produce un rechazo por datos faltantes,
mientras que un cero presente es un valor. Las versiones desconocidas,
primitivas, campos y combinaciones de versiones no admitidas se rechazan; nunca
se infieren nuevos campos a partir del estado vivo actual.

`VerumExternalReplay/SensoryPort.lean` especifica instantáneas sensoriales
inmutables como bytes exactos de esquema y cuerpo capturados con la observación.
La presencia del puerto forma parte de la identidad de la interfaz; el contenido
de la carga útil sigue siendo datos ordinarios. Una carga útil vacía presente
difiere de un puerto ausente. Las lecturas de eventos y consultas exponen los
mismos bytes capturados, y un indicador de interfaz falsificado no puede fabricar
datos faltantes. El modelo admite longitud en bytes y acceso indexado sin
interpretar el esquema ni recuperar contenido desde una clave compacta.

Las pruebas preservan los valores capturados bajo futuras anexiones de historia
y establecen la concordancia entre las actualizaciones en línea y la reproducción
sobre eventos completos. La instalación rechaza una carga útil o presencia
cambiada incluso cuando los campos escalares anteriores coinciden.
`verification/external/lean/check_sensory_export.py` reproduce exportaciones
nativas congeladas de ciclo de vida sensorial con una definición explícita
`AcquiredV3`. El formato utiliza `sensory: true` para un puerto fuente presente
y un objeto de esquema/cuerpo para una carga útil capturada; los puertos y
cargas útiles ausentes omiten el campo. Se rechazan `false` explícito, `null`,
valores que no sean bytes y campos desconocidos. El adaptador preserva metadatos
de interfaz falsificados para que el modelo deba reproducir el rechazo reportado
por datos faltantes. Los adaptadores heredados conservan su vocabulario cerrado.

Las exportaciones conjuntas seleccionan el mismo adaptador explícito para
inicialización, gramáticas estructurales, programas materializados, estados
retenidos y reproducción de historia. `AcquiredV3` también admite puertos
ordinarios sin datos sensoriales y la primitiva comprobada `Succ`; declarar
`AcquiredV2` no autoriza esa primitiva. El nombrado estructural e indexado puede
portar `declared_triples: null`, pero una declaración de familia correlacionada
no nula requiere su propio adaptador. Los campos desconocidos siguen siendo
errores.

La sección de reproducción física porta una definición y enlaces a la primera
instalación exitosa. La verificación comprueba el prefijo completo de historia
instalada, el plegado del sufijo desde el estado instalado, el plegado completo
desde el inicializador y la igualdad entre los estados semánticos vivo y
reproducido reportados. Los rechazos por historia cambiada conservan la solicitud
de instalación completa. Donde la exportación omite cortes de instancia
anterior/posterior, no suministra evidencia de preservación de marco vivo. Los
valores de reproducción física no tienen identificadores de propietario
separados; cargas útiles iguales no establecen identidad nominal. La propiedad
se comprueba mediante las operaciones de ciclo de vida que realmente suministran
esos identificadores. Estas comprobaciones finitas y las leyes universales del
modelo no establecen tiempos nativos de captura de dispositivo, propiedad de
asignador ni correspondencia para ejecuciones nativas arbitrarias.


`VerumExternalReplay/SignatureCatalogues.lean` separa la publicación inmutable
de signaturas de la selección específica del consumidor de llamadas iniciales, de
actualización y de lectura. La identidad de fuente y la semántica de ejecución
deben concordar antes de incluir cualquier fase. Una discrepancia de puerto
puede excluir la actualización o la lectura conservando el inicializador. Las
leyes universales de proyección preservan el orden y las identidades exactas de
signatura y cuerpo; números de versión iguales o programas impresos iguales no
pueden sustituir a los propietarios nominales.

`verification/external/lean/check_signature_catalogue_export.py` reproduce de
forma independiente las transiciones de catálogo exportadas. Comprueba el
recorrido padre, índices de fase, identidad de cuerpo, aridad, trabajo pagado,
rechazo por capacidad y traspaso de constructor. Una continuación debe comenzar
en un estado retenido observado bajo la misma fuente, semántica y puertos; la
capacidad puede aumentar en un reintento. Un traspaso exitoso requiere un
catálogo completo no tomado y cambia únicamente su estado tomado. Los fallos de
asignación no se modelan como rechazos por capacidad.

El informe de reproducción separa los eventos comprobados de catálogo de los
eventos no comprobados de publicación, enlace, encolado, congelación y
ejecución. Su evidencia finita no establece ejecución arbitraria de la VM ni
admisión empírica. La exportación conserva propietarios de signatura y cuerpo,
pero no identifica cada instancia mutable de biblioteca después de completar el
recorrido. En consecuencia, valores de estado retenido coincidentes no pueden
autenticar la propiedad entre instancias distintas con contenido idéntico.


`VerumExternalReplay/SourceCalibration.lean` modela la calibración propiedad de
la fuente, las comprobaciones previas acotadas y la propiedad de tokens
preparados. Su relación de representación compara la pertenencia al soporte
preservando los metadatos exactos de fuente, revisión y propietario; los mapas
nativos ordenados no tienen por qué ser iguales a listas ordenadas por inserción.

`verification/external/lean/check_source_calibration_export.py` comprueba
transiciones congeladas de perfil, rechazos previos tipados, instantáneas
inmutables de declaración y tartamudeo de servicio (`stuttering`). Su
exportación versionada de calibración añade ordinales de reserva prospectiva e
identidades de fila de apertura. El modelo de reserva existente comprueba que la
declaración gasta el siguiente ordinal antes de la admisión, que los intentos
retenidos lo preservan y que las observaciones físicas no asignan ni reembolsan
una mirada. Las filas de apertura deben seguir el límite congelado de
calibración en orden de fuente. El esquema heredado sigue siendo estricto y no
suministra dicha evidencia. Estas son proyecciones de los propietarios visibles
del descubrimiento; no establecen un inventario global de riesgo, identidad real
de asignación ni fidelidad de carga útil de fila. Los estados iniciales son
límites suministrados. El informe identifica por separado proyecciones faltantes
de capa de corte, tokens preparados y espinas de materializador: la
concordancia de perfil por sí sola no puede establecer la propiedad ni la
causalidad de esas operaciones. La contabilidad lógica de trabajo no demuestra
un recorrido exacto de instantánea. Estas comprobaciones establecen
correspondencia finita para la proyección enunciada, sin demostrar la agenda
completa del observador ni validez estadística.


`VerumExternalReplay/ActionCapture.lean` separa la observación del resultado de
una acción de una observación posterior de nacimiento reanudado. Cada una tiene
presencia opcional independiente; los datos terminales faltantes no pueden
reconstruirse a partir del estado actual o reanudado. Una acción fallida puede
suministrar un resultado solo cuando su terminal pertenece a la misma operación de
acción y tiene ámbito de acción. El fallo original, incluido su detalle
diagnóstico, sigue siendo un fallo. Los datos reanudados requieren un resultado
terminal exitoso con reanudación; no convierten un reinicio fallido en éxito.

El objetivo semántico completo conserva la clase de resultado observada y los
bytes exactos de esquema/cuerpo. El estado de reanudación es separado. El sucesor
que continúa es el resultado para un paso ordinario o rechazo, el nacimiento
distinto para un reinicio exitoso y está ausente tras un fallo o un terminal
detenido. Un guardia de sucesor compara exactamente dos observaciones presentes.
Pasar con datos faltantes no establece igualdad ni suministra bytes faltantes.

El modelo conserva el corte de despacho y la observación previa a la acción por
separado de la compleción. Rechaza el acoplamiento para una acción diferente y
deriva la consulta únicamente de la solicitud retenida. Iniciar una invocación
limpia su ranura de captura previa, incluso cuando el valor de acción se repite.
La solicitud conserva el valor completo de acción; una consulta sensorial utiliza
un codificador de bytes suministrado explícitamente. Esto no establece una
serialización inyectiva de tipos de acción arbitrarios.

`VerumExternalReplay/ActionTargetWire.lean` codifica la clase de resultado y
ambos campos sensoriales delimitados por longitud. Su decodificador es una
inversa por la izquierda para campos cuyas longitudes caben en enteros sin signo
de 64 bits, demostrando que codificaciones iguales implican objetivos semánticos
iguales. Toda materialización exitosa se decodifica al objetivo original y cabe
en la capacidad explícita total de bytes. Se admite el alfabeto completo de
bytes; los campos vacíos siguen siendo distintos de las observaciones ausentes.
El éxito de la asignación nativa es una obligación separada.

`verification/external/lean/check_action_capture_export.py` reproduce
observaciones congeladas y estructuradas de constructor y ejecución. Comprueba
la aceptación del constructor o el rechazo exacto, cada campo de captura
devuelto, los bytes objetivo o el rechazo por datos faltantes, la acción
despachada con valor en bytes, la consulta sensorial retenida previa a la acción
y los bytes reales de admisión. La etapa de fallo, el contexto y la causa se
preservan como datos. El cargador JSON compartido rechaza claves duplicadas y
constantes numéricas no JSON como `NaN` e `Infinity`, incluso en metadatos fuera
de una proyección del modelo. El decodificador rechaza campos desconocidos,
resultados ambiguos y observaciones de capacidad de asignador para las cuales
esta exportación no suministra evidencia.

Estas observaciones finitas no establecen tiempos nativos de captura, igualdad
legítima para tipos de acción arbitrarios, limpieza real de ranuras, llamadas al
guardia de sucesor ni fidelidad del adaptador físico. Las leyes generales
correspondientes del modelo siguen condicionadas a esas obligaciones de
implementación. Ni el formato de transmisión ni la reproducción establecen una
regla de decisión sobre pronósticos ni normalización sobre un subconjunto
recordado de resultados posibles.

`verification/external/lean/check_joint_export.py` acepta una exportación
conjunta separada del productor. Recalcula el inicializador original y el
informe de ejecución, el estado de prefijo del receptor, la transición de
bifurcación y la reproducción completa. Comprueba el recibo nominal de definición
retenido, la coherencia original de familia/índice/mirada y la aritmética exacta
de cargo Uniforme o Kraft, preservando la autoridad declarada del candidato. Los
enteros nativos grandes conservan su representación decimal canónica; nunca se
redondean a punto flotante ni a un rango de tamaño de máquina. Las palabras de
código estructural y los metadatos de perfil de admisión se conservan
explícitamente. El esquema conjunto original preserva estas palabras sin afirmar
una correspondencia de programas. El esquema de testigo estructural incluye los
catálogos inmutables reales, las direcciones con propietario, las direcciones
nativas decodificadas y ambos programas materializados.
`VerumExternalReplay/StructuralNames.lean` recalcula de forma independiente la
decodificación de longitud gamma y de ancho fijo, la codificación y la
materialización. La reproducción comprueba catálogos completos, ámbitos de
operandos, raíces seleccionadas y bibliotecas capturadas, y luego vincula los
resultados a los programas adquiridos de inicializador, actualización y lectura.
Los nombres que superan la decodificación en el mismo catálogo inmutable tienen
direcciones estructurales únicas. Estas comprobaciones no demuestran
correspondencia de índices de enumeración, cardinalidad de gramática,
sumabilidad de Kraft, costos exactos de medidor de auditoría, admisión
estadística ni evaluación de tarifas en punto flotante. Una declaración confiable
fresca es una nueva premisa del productor, no una prueba de independencia
respecto a evidencia anterior. CI también reproduce una exportación nativa
congelada procedente de la adquisición automática ordinaria, comprobando su
inicializador original, el recibo de autoridad retenido, la historia del
receptor y la concordancia de bifurcación/vivo/reproducción completa. Las
historias largas componen igualdades de transición comprobadas por el núcleo sin
ampliar los límites de prueba. Esta evidencia cubre al productor identificado y
las observaciones exportadas; los controles sintéticos por sí solos no establecen
correspondencia nativa, y el comportamiento conjunto de lectura no se exporta
aquí.

`CompositionalFamily` demuestra un conteo exacto para un espacio finito libre de
duplicados de alternativas de instrucción, elecciones de operando, nombres de
programas hijos y registros de salida. Una bifurcación incluye ambas familias
hijas; un plegado (`fold`) incluye su familia completa de cuerpo. Los conteos
usan productos y sumas sin enumerar cada nombre. Las dependencias deben preceder
a su declaración padre, y se rechazan los propietarios repetidos, hijos
faltantes y anchos de cuerpo incompatibles. La condición de bifurcación añadida
debe caber en el ancho nativo de índice de entrada, incluso cuando una familia
hija está vacía. Antes de proyectar aridades, un constructor genérico comprobado
verifica identidades únicas de primitivas, valores literales únicos y un
conjunto no vacío de alternativas de instrucción. Su especificación demuestra
tanto las condiciones de aceptación como las de rechazo. Primitivas distintas
pueden compartir una aridad; las llamadas capturadas siguen siendo alternativas
distintas incluso cuando sus cuerpos son iguales, coincidiendo con el contrato
nativo de declaración. `check_compositional_census.py` comprueba este censo de
declaraciones y el denominador Uniforme de mirada pagada frente a una
exportación nativa congelada de adquisición. Su códec de fuente preserva las
identidades de primitivas del productor y los valores completos de Bit/Sequence,
y valida la estructura de los programas capturados. Otros vocabularios de
primitivas y valores requieren su propio códec vinculado a la fuente. Estas
comprobaciones no establecen que los programas capturados se ejecuten con éxito,
ni el mapeo de índices nativos de enumeración a palabras de código, la
corrección del códec de palabras, la ejecución de VM Branch/Fold, las cotas de
recursos ni la calidad de adquisición. Esos aspectos requieren evidencia de
correspondencia separada.

`DeclarationCoverage` demuestra la cobertura de árboles léxicos finitos de
programas sobre un alfabeto fijo y validado de primitivas y literales. Calcula
cotas separadas para instrucciones por cuerpo, profundidad de anidamiento y ancho
de entrada de hijos. Todo árbol bien formado pertenece a la familia de
declaraciones por capas bajo cualesquiera cotas que cumplan esos requisitos.
Ambos cuerpos de bifurcación se seleccionan de forma independiente de su
catálogo compartido de hijos; los plegados requieren puertos de acumulador y de
elemento. La comprobación de pertenencia preserva los ámbitos de operandos,
cuerpos no vacíos, salidas seleccionadas y anchos exactos de hijos, y su teorema
de solidez descarta árboles mal formados. Este teorema concierne al esquema
matemático de declaración. Las comprobaciones nativas de desbordamiento de
constructor, límites de retención y asignación, renombrado y materialización de
índices de biblioteca, transiciones de cursor y progreso del planificador
requieren pruebas de correspondencia separadas. Aumentar las cotas matemáticas
no demuestra que una máquina finita pueda construir o buscar la declaración
resultante.

Los casos de prueba nativos de ciclo de vida retenido ejercitan rechazos de
commit externo y obsoleto, commit exitoso, lecturas retenidas y actuales,
instalación y reproducción del receptor, fallos estructurales de instalación y
nombrado exacto entre bifurcaciones. También comprueba el agotamiento canónico de
presupuesto y la capacidad de traza adquirida a través del límite real de
rechazo en tiempo de ejecución. CI reproduce estas observaciones frente al
modelo y rechaza mutaciones que restauren las clasificaciones incorrectas de
rechazo. Esta aceptación pertenece al productor congelado identificado; cambios
posteriores en el código fuente requieren nueva evidencia, y los fallos de
regresión nativos no relacionados permanecen separados.

`verification/external/lean/check_physical_read_export.py` reproduce lecturas y
commits nativos retenidos en límites físicos medidos. Comprueba el propietario y
el corte cronológicos, resultados completos de consulta/actualización e informes
de ejecución, puertos de eventos previos, transiciones de espacio de nombres y
comportamiento de tabla terminal. Las consultas hipotéticas se comprueban como
consultas; la correspondencia física requiere además una lectura cuyos puertos
completos y nombre coincidan con el estado anterior o sucesor medido. La clave
en bruto `Next` del corpus y el nombre adquirido de tabla de transición se
comprueban por separado. Un resultado `End` no debe tener sucesor de tabla,
incluso si el entorno de ejecución ya ha reanudado otro episodio.

CI conserva las observaciones congeladas completas de sucesor y terminales en
casos de prueba comprimidos sin pérdida. Su procedencia registra la exportación
original, el JSON compacto, el binario del productor y los hashes de fuente.
Los hechos de trazas largas se demuestran a partir de las listas completas de
eventos, se compilan una vez en una instantánea privada del modelo y se importan
por lotes acotados de afirmaciones; cada teorema generado recibe la misma
auditoría de axiomas.

El esquema `synarc-physical-observer-read-v2` requiere metadatos explícitos de
prefijo inferior. El comprobador actual acepta un primer piso observado sin
pisos inferiores ni diccionario de niveles, comprueba que el piso existe y usa la
época de entrada base, y demuestra que cada entrada de consulta y actualización
es igual a su observación en bruto. Los prefijos no vacíos requieren evidencia
de proyección adicional y se rechazan. El esquema heredado no acepta estos
nuevos campos ni infiere sus valores. Cualquier corrección de esquema aplicada a
una exportación congelada registra tanto los hashes originales como los
derivados y preserva cada observación.

La búsqueda de resultados del productor congelado identificado coincide con la
identidad completa de muestra, época, tiempo y evento, y rechaza múltiples
registros coincidentes. Esta es una auditoría de la fuente fijada del productor,
separada de la reproducción en el núcleo de sus observaciones exportadas. La
reproducción finita no establece la admisión original de presupuesto de trabajo,
la fidelidad general de proyección de prefijo inferior, la fidelidad arbitraria
del mundo ni el retiro. Cambios posteriores del productor requieren una nueva
reproducción congelada; superar estas observaciones no implica que pasen
regresiones nativas no relacionadas.

`VerumExternalReplay/ObserverRetirement.lean` especifica el retiro condicional
de un observador adquirido parcial. Solo un recibo de indefinición semántica
propiedad de la instancia y el corte actuales puede eliminar el observador que
falla y su sufijo dependiente. Se restauran el vocabulario y la época previos
mientras el prefijo superviviente conserva sus estados actuales de observador.
El almacenamiento de recibos está acotado, y los reintentos consumen una única
asignación de trabajo compartida y estrictamente decreciente.

El retiro preserva el registro físico completo que se le suministra. Antes de
una acción, esto permite reintentar la selección y la preparación cuando el
lenguaje previo aún las admite dentro del presupuesto restante. Después de una
acción, el registro suministrado debe contener ya la acción comprometida y el
resultado. La continuación crea una arista solo cuando el corte original se
proyecta exactamente en la época restaurada y el siguiente valor está definido por
los observadores comprometidos supervivientes. El agotamiento de recursos y el
rechazo de fuente externa no constituyen contraejemplos semánticos. Estas son
leyes condicionales del modelo: recibos fieles, transiciones nativas atómicas,
registros físicos y contabilidad real de trabajo requieren evidencia congelada de
implementación. Los controles del modelo por sí solos no establecen esa
correspondencia.

`check_retirement_export.py` comprueba el contrato de límite
`synarc-observer-retirement-v1`. Su productor debe tomar de forma independiente
una instantánea de la entrada al intento vivo, del punto inmediatamente anterior
a la primera mutación de representación y de la salida. Por lo tanto, la
instantánea previa al commit incluye cualesquiera actualizaciones precedentes a
observadores inferiores supervivientes. Tanto los recibos exitosos como los
rechazos de recursos se comparan con estas observaciones; un recibo no puede
suministrar su propia evidencia de antes/después. El comprobador reproduce el
resultado tipado `Undefined`, compara las identidades reales de instancia/estado
y los puertos físicos, preserva el prefijo actual y el resultado comprometido, y
comprueba el diario completo de solo anexión con cargos ponderados por ranura. El
trabajo consumido antes de un rechazo posterior sigue consumido. El modelo usa
la longitud del diario como su revisión lógica; comparaciones separadas
comprueban la identidad del corte nativo. La cobertura nativa se reporta por
separado para `BeforeAct`, `AfterAct` y prefijos supervivientes no vacíos. CI
conserva una exportación nativa congelada que cubre ambos límites de acción,
rechazos de recursos y un observador inferior superviviente avanzado. Sus bytes
originales se reproducen frente al modelo, incluidos cortes independientes
previos al commit. Las mutaciones sintéticas comprueban el comportamiento de
rechazo. Esta evidencia finita no establece la corrección para ejecuciones
arbitrarias ni sustituye la revisión de los ganchos de instantánea del
productor.

`VerumExternalReplay/CommonDescriptionCost.lean` demuestra la ley exacta de
clasificación para un corpus fijo e interpretación de codificación: minimizar el
costo completo de descripción equivale a maximizar la ganancia común de
codificación menos la tarifa de nombre del propio candidato. Los costos de
contexto no seleccionados se cancelan solo cuando no cambian; las tarifas de
dominio y nombre siguen siendo pagaderas. La prueba usa un grupo aditivo
ordenado exacto, no reasociación en punto flotante. La evaluación correcta de
logaritmos, las identidades compartidas de corpus y alfabeto, la evidencia de
admisión y la correspondencia de puntuación nativa siguen siendo obligaciones
separadas.

`VerumExternalReplay/EnumerableMass.lean` especifica la asignación exacta para
una familia enumerable sin requerir su cardinalidad total. Un libro mayor de masa
restante acota toda suma parcial finita; los pesos de mirada pagados de forma
independiente son `1 / ((j + 1) * (j + 2))`. Combinar masa de programa y de
mirada preserva esa cota. Para un nombre de prefijo de longitud `L`, la masa
asignada es exactamente `1 / (2^L * (j + 1) * (j + 2))`. Las palabras inválidas o
no utilizadas no redistribuyen su masa, y las mediciones repetidas requieren
nombres distintos de mirada pagada.

El modelo aritmético en `VerumExternalReplay/ExactMass.lean` usa denominadores
enteros positivos y multiplicación cruzada exacta. La composición de códecs
preserva tanto los valores decodificados como los sufijos no leídos. Un testigo
de enumeración separado suministra un índice estable para cada código,
decodificación exacta y trabajo acumulado finito para alcanzarlo a medida que
crece el presupuesto. La masa positiva por sí sola no demuestra planificación
justa. La ley del decodificador a nivel de interfaz es una premisa. Los
certificados concretos de prueba nativa en
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
derivan decodificación que preserva sufijos y propiedad libre de prefijos para
árboles binarios de análisis sintáctico con rechazo explícito, incluidos campos
de ancho fijo, huecos ordinales rechazados, cortes gamma y árboles de
continuación dependientes de valor. Derivan subprobabilidad de Kraft, masa gamma
exacta no gastada, precios de palabras concatenadas y la suma finita y cola de
mirada pagada. Los mismos términos de prueba se comprueban de forma
independiente en Lean, con listas vacías de axiomas. Estos son certificados
portátiles, no tácticas adicionales de prueba en fuente de Verum ni una
traducción general de Rust.

Para un encabezado gamma/código de operación emitido y un resto arbitrario, los
certificados demuestran la longitud exacta `1 + opcodeWidth + 2*high + restLength`.
Su mínimo obligatorio produce una cota optimista de precio diádico. La palabra
completa emitida sigue determinando el cargo del candidato; la cota de
encabezado no puede reemplazar ese cargo.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
reproduce catálogos nativos congelados completos, palabras de código y cuerpos
materializados frente a un analizador estructural independiente. Comprueba el
orden léxico de hijos Branch/Fold, los campos recursivos de ancestro/miembro/aridad,
sufijos no leídos arbitrarios y precios exactos. Los informes distinguen los
controles reales seleccionados de las entradas de catálogo no utilizadas, y los
recibos conjuntos de candidato de los componentes enumerados de forma
independiente. Cambiar un propietario, orden de hijos, cuerpo, palabra, arista
recursiva o precio se rechaza. Las observaciones de trabajo nativo se comprueban
respecto a coherencia aritmética y de asignación; esto no es un teorema general
de costo ni prueba de propiedad física de punteros.

Las leyes universales de códigos y las observaciones nativas finitas tienen
ámbitos diferentes. La correspondencia general entre el códec en Rust y su
modelo, el recorrido exhaustivo, la ejecución recursiva de VM, la integración
nativa de cota de apertura y la calibración estadística siguen siendo
obligaciones separadas. El protocolo de prefijos no reinterpreta los nombres
finito-uniformes retenidos.

[Masa de eventos clasificados](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
acota la probabilidad de un objetivo a partir de conjuntos disjuntos de
resultados completados correctamente clasificados: el extremo inferior es la
masa que se sabe cumple el objetivo; el extremo superior es uno menos la masa
que se sabe no lo cumple. El trabajo desconocido, mal formado, no visitado o no
terminante no justifica renormalizar estas masas. El modelo racional exacto
admite cualquier compleción de objetivo fuera del portador que quepa en el
presupuesto de masa restante. Añadir evidencia de clasificación o nombres
frescos únicos con pesos antiguos sin cambios estrecha el intervalo. Un extremo
inferior estrictamente superior al extremo superior de otra acción establece una
clasificación estricta de un paso.

[Procesos parciales STOP/BIT](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
suministran pesos de eventos completados para núcleos binarios causales cuya masa
saliente es como máximo uno. Un banco KT congelado con un selector parcial es
uno de tales núcleos: las selecciones indefinidas contribuyen cero sin
condicionar los caminos restantes. Todo corte finito enumera bloques completos
seguidos de un STOP final, tiene nombres únicos y masa total como máximo uno, y
gana masa de forma monótona a medida que crece el corte. Un ancho de bloque
positivo fijo hace inyectivos los nombres planos de transmisión. Estos pesos
pueden alimentar directamente las leyes de eventos clasificados. Mapear el
rechazo nativo o la no terminación a una selección indefinida, el análisis fiel
y la pureza del selector aún requieren correspondencia de implementación; el
teorema no establece terminación casi segura ni un procedimiento ejecutable de
decisión para la divergencia.

Estas son leyes reutilizables del modelo en Lean. Los pesos de eventos
completados, los callbacks de clasificación fieles y puros y la correspondencia
entre un pronóstico aprendido y la dinámica física siguen siendo premisas. Las
cotas de búsqueda de prefijos no pueden suministrar masa de eventos completados.
La semántica de medida infinita y la correspondencia de implementación nativa
requieren pruebas separadas.

`VerumExternalReplay/CanonicalProduct.lean` demuestra cuándo un producto
racional exacto puede omitir una segunda pasada de normalización tras una
cancelación cruzada. Ambas entradas deben tener ya numerador y denominador
coprimos; el par resultante iguala entonces exactamente al producto ordinario
totalmente normalizado. Se admiten numeradores cero, mientras que la división
requiere un divisor positivo. Un testigo canónico portado por un acumulador
preserva esta invariante a través de productos. Las fracciones en bruto no pueden
adquirir ese testigo sin normalización ni una prueba. Las comparaciones
estrictas conservan su resultado exacto. El modelo también demuestra terminación
y corrección de la reducción exacta de resto euclidiano, incluida la ordenación
inicial de operandos y la ruta rápida unitaria. Aplicar estas leyes a un
auxiliar aritmético nativo sigue requiriendo comprobar sus constructores, límites
de mutación y comportamiento ante fallos; el teorema aritmético por sí solo no
suministra cota de tiempo de ejecución.

`VerumExternalReplay/AdditiveTraversal.lean` demuestra la búsqueda exhaustiva de
productos por la suma de costos de componentes. Cada capa de costo debe ser
finita, no contener duplicados y describir su pertenencia con exactitud. Toda
tupla admitida pertenece entonces a un cubo (`bucket`) y se alcanza en un
prefijo finito, incluso para soportes infinitos. Los soportes finitos pueden
tener tamaños diferentes o estar vacíos. Una instancia diádica mantiene solo el
ordinal cero y agrupa ordinales positivos en `[2^(e-1), 2^e)`; el recorte
preserva los valores originales de los componentes. La posición de recorrido no
sustituye a un nombre existente ni a una asignación de probabilidad. Estas son
garantías de enumeración, no cotas sobre el tiempo de ejecución o el trabajo
nativos; una implementación reanudable debe preservar por separado su cursor y
procedencia.

`VerumExternalReplay/RectangularNames.lean` preserva nombres originales cuando
un producto rectangular finito cambia su orden de servicio. La coordenada máxima
de componente selecciona una capa (`shell`); tamaños de caja recortados y un
orden explícito de desempate definen el rango original. La decodificación por
búsqueda binaria y la clasificación son inversas en sus dominios válidos, y
tuplas válidas distintas tienen nombres distintos. Los nombres fuera de rango y
los productos vacíos se rechazan. Las pruebas usan números naturales no
acotados; las implementaciones en palabras de máquina requieren además
aritmética intermedia representable. Un contador de servicio no puede reemplazar
un nombre original, y el siguiente nombre de un cursor no identifica a un
materializador ya retenido. La propiedad en tiempo de ejecución y la
correspondencia de pausa requieren evidencia separada.

`VerumExternalReplay/ExactCardinality.lean` demuestra la preservación de conteos
estructurales finitos cuando los resultados completados se memoizan por
identidad inmutable de propietario. Un rango de dependencia decreciente
construye el conteo único para un grafo acíclico de declaraciones. Las
referencias repetidas siguen contribuyendo factores de elección independientes:
una bifurcación que usa el mismo hijo dos veces contribuye el cuadrado de su
conteo. Conteos iguales no hacen intercambiables a propietarios distintos.

Los grupos de operandos incluyen entradas, literales y registros anteriores.
Podar una alternativa de aridad positiva requiere un grupo de operandos cero en
cada posición representada; las alternativas nularias conservan su única tupla
vacía de operandos. Los lenguajes de hijos vacíos devuelven cero sin una entrada
de memo. La publicación expone únicamente un conteo completado, y la inducción
sobre publicaciones preserva la exactitud. La recurrencia incluye la elección de
registro de salida para todo cuerpo no vacío. Estas son leyes aritméticas y a
nivel de compleción del modelo. Las pruebas nativas congeladas comprueban el
censo concreto, la reutilización y el comportamiento de rechazo; no establecen
una biyección nativa universal de enumeración, latencia acotada de `bigint` ni
progreso de asignación.

`check_dyadic_ownership_export.py` comprueba la proyección finita exportada de
propiedad diádica frente a los modelos de nombre original y recorrido aditivo.
Cada selección emitida tiene un propietario retenido; un nombre de enumeración
pendiente está separado del trabajo emitido. Las comprobaciones preservan la
identidad del inicializador mientras la materialización está en pausa, requieren
trabajo evaluado antes de la promoción y conservan el rechazo reportado al
transferir trabajo al conjunto desconocido. Los pasos de trabajo cero y la
extensión de capacidad preservan el estado exportado. El formato está
explícitamente versionado y no recurre a la interpretación de familia
correlacionada.

El formato más rico de propiedad comprueba además la identidad del inicializador
a través de la promoción, las identidades exactas de búsqueda y fuente durante
la materialización, y conjuntamente la autoridad de mirada pagada, el índice y el
denominador. Las razones tipadas de parada distinguen la escasez de trabajo de
un límite inmutable de despacho; la reanudabilidad también depende del estado de
ejecución retenido. Las operaciones explícitas de reintento denegadas preservan
el estado retenido. Las extensiones de capacidad toman el máximo entre el límite
existente y la concesión solicitada, por lo que una concesión menor es una
operación nula (`no-op`). Un propietario estacionado y su rechazo deben
permanecer intactos o transferirse juntos al conjunto desconocido; un candidato
completado no puede retroceder a un materializador anterior. Los campos
requeridos faltantes rechazan la comprobación en lugar de seleccionar una
interpretación más antigua. El texto diagnóstico opaco no se usa como semántica
de la VM.

El formato con autoridad de procedencia también preserva el propietario exacto de
gramática y su autoridad de fuente a través de la materialización, promoción de
candidato e inscripción de miembros. Una gramática retenida se asigna a una
autoridad inmutable; gramáticas diferentes pueden compartir una autoridad. Las
autoridades de fuente y procedencia usan un mismo espacio de nombres de
identidad, mientras que las identidades de gramática, búsqueda, inicializador y
mirada pagada permanecen separadas. La procedencia debe existir antes de la
inicialización y no puede desaparecer una vez retenida. Los campos faltantes no
seleccionan un formato anterior.

Estos enlaces conciernen a identidades de autoridad. La identidad exacta del
objeto de procedencia y su vinculación con la definición ejecutable, los eventos
de asignación/pago de mirada y los recibos privados de invocación siguen siendo
obligaciones separadas. Ejecutar una prueba nativa congelada y comprobar su
proyección exportada no establece la corrección para toda ejecución en tiempo
de ejecución.

`VerumExternalReplay/AcquisitionScheduling.lean` separa direcciones de
declaración, aperturas pagadas y turnos de servicio. Su enumeración diagonal
alcanza toda profundidad positiva finita y ronda de evidencia. En la proyección
de la cola a identidades estables de intentos con propietario, una entrada con
`k` predecesores se selecciona dentro de `k + 1` turnos de servicio cuando las
nuevas llegadas y los intentos no terminados entran por la cola. Solo la
apertura consume una mirada pagada; una fuente sin abrir diferida por recursos
recibe la mirada actual cuando finalmente se abre. El rechazo de recurso no
suministra ninguna evaluación semántica negativa.

Una ronda de fuente fija conserva las identidades nominales de propietarios
incluso cuando cambian sus posiciones de almacenamiento. Con cada propietario
programado aún disponible, la selección devuelve exactamente el prefijo de lista
congelado; los recién llegados esperan a la siguiente ronda. Perder un
propietario rechaza la selección en lugar de sustituirlo u omitirlo.

La búsqueda persistente alterna una frontera ininterrumpida con un cursor de
revisita. Las revisiones de perfil reemplazan el cursor de revisita sin
restablecer ese turno ni la frontera. Para un cursor cuyo sucesor exitoso
incrementa su rango en uno, `n` declaraciones completadas avanzan el rango de
frontera en al menos `floor(n / 2)`, incluso con revisiones y suspensiones
intercaladas. Una declaración cuenta cuando se conservan su dirección y sucesor:
la apertura puede quedarse sin trabajo posteriormente. Reintentar una dirección
existente, un sucesor rechazado y una consulta ordinaria de servicio no cuentan
como nuevas declaraciones.

Cuando hay un cursor de revisita disponible, el conteo es exacto: comenzar con
un turno de frontera da `ceil(n / 2)` avances de frontera, mientras que comenzar
con un turno de revisita da `floor(n / 2)`. Las revisiones conservan la fase;
las suspensiones preservan todo el estado. La premisa de disponibilidad
importa: sin un cursor de revisita, el respaldo puede avanzar la frontera en
ambos turnos. Estos son conteos de declaraciones completadas, no cotas sobre
llamadas ni tiempo de ejecución.

Aplicar estas cotas requiere propiedad retenida, perfiles de admisión
compatibles, callbacks que retornen, trabajo utilizable tras la captura y el
enrutamiento, y suficiente trabajo atómico o continuaciones reales de la VM. La
proyección de planificación no demuestra que esos recursos vayan a estar
disponibles ni que las cargas útiles de continuación archivadas permanezcan
intactas. Terminar la admisión de una declaración también requiere observaciones
entrantes reales; la equidad de CPU por sí sola no puede completar la
recolección. La cota no establece velocidad de adquisición, retención infinita en
memoria fija ni conformidad nativa del planificador.
`check_acquisition_scheduling.py` comprueba las pruebas y rechaza afirmaciones
alteradas sobre sustitución de propietarios, restablecimientos de frontera,
rechazos de recursos, precios y almacenamiento.

`VerumExternalReplay/FiniteDecoder.lean` demuestra un límite empírico para una
representación fija sobre una cohorte finita etiquetada. Si `n[z,y]` cuenta las
observaciones con valor de representación `z` y etiqueta `y`, ningún
decodificador determinista de esa representación puede etiquetar correctamente
más de `sum_z max_y n[z,y]` observaciones. Una etiqueta mayoritaria seleccionada
constructivamente en cada fibra alcanza la cota. Cualquier estado o historia del
decodificador utilizado para distinguir observaciones debe incluirse en la
representación. Las observaciones repetidas conservan su multiplicidad; las
etiquetas en conflicto dentro de una fibra impiden una decodificación perfecta
incluso cuando se ha conservado la propia entrada en bruto.

Si la representación gruesa se factoriza a través de una más fina, todo
decodificador grueso puede elevarse a la representación más fina, por lo que su
mejor conteo alcanzable no puede disminuir. Esto describe distinciones
disponibles, no si un aprendiz las adquirirá o explotará. La prueba requiere
una codificación fiel de las clases de igualdad reales de la cohorte y un
dominio finito de etiquetas. No certifica un extractor nativo ni extrapola la
precisión de entrenamiento a nuevas observaciones. `test_finite_decoder.py`
comprueba el grafo constructivo de prueba y rechaza cotas que descarten
repeticiones, inviertan el refinamiento o transfieran un resultado específico de
una cohorte a datos no vistos.

`VerumExternalReplay/CategoricalPrediction.lean` demuestra la predicción exacta
de Dirichlet con medio conteo sobre alfabeto finito: una etiqueta con conteo
`c` tiene probabilidad `(2*c + 1) / (2*total + K)`, donde `K` es el tamaño fijo
del alfabeto. Cada observación se puntúa antes de incrementar su conteo. Las
etiquetas desconocidas se rechazan. Las pruebas establecen probabilidades
positivas de camino, normalización sobre todo árbol futuro finito, conteos
independientes para cada contexto y normalización cuando el siguiente contexto se
elige a partir de observaciones previas. Un sufijo reservado para evaluación
comienza desde los conteos de entrenamiento suministrados; componer muestras
preserva cada factor y conteo sin restablecer el predictor.

`VerumExternalReplay/CommonWindow.lean` separa la reevaluación descriptiva de
la admisión. Dentro de cada contexto común, ambas particiones usan el mismo
alfabeto declarado, incluidos resultados ausentes de la ventana observada. Sus
conjuntos de celdas, conteos retenidos y selectores pueden diferir. La selección
de contexto usa el prefijo anterior al siguiente resultado. El modelo demuestra
que ambas particiones aceptan exactamente las mismas palabras finitas y que cada
distribución suma uno sobre ese espacio completo de palabras. Las etiquetas
desconocidas se rechazan; el soporte no se amplía a partir de los resultados que
se están puntuando. Fijar la declaración antes de la admisión sigue siendo una
obligación de la fuente.

Para probabilidades de hijos `q_old`, `q_new` y una referencia positiva
compartida `p`, la razón `(q_new / p) / (q_old / p)` es igual a `q_new / q_old`.
El hijo antiguo también debe tener probabilidad positiva. La comparación
conserva el nombre original y las masas de mirada pagada: su razón ponderada es
`(q_new * mass_new) / (q_old * mass_old)`. Se aceptan fracciones equivalentes sin
reducir. El comprobador de obligaciones del modelo exige la misma identidad de
ventana retenida, soporte ordenado y valor de referencia; filas iguales en
ventanas con propietarios separados no satisfacen ese requisito de identidad. La
igualdad nativa de punteros depende de la construcción inmutable para establecer
las demás propiedades. Estas leyes ni reproducen una implementación externa ni
establecen una garantía estadística de admisión. Una puntuación descriptiva de
reemplazo no puede crear evidencia fresca ni autoridad de instalación.

`check_common_window_export.py` reproduce las probabilidades KT del padre y de
ambos hijos a partir de lecturas nativas exportadas y del soporte declarado
común. Comprueba las razones de compresión exportadas y la cancelación de la
referencia compartida. Cada contexto conserva su propio alfabeto, incluidos
resultados no observados. Los campos de precio original deben concordar con sus
factores declarados de nombre y mirada; una asignación de un solo uso no inventa
una mirada pagada.

Esta reproducción toma las lecturas y la observación de propietario compartido
como entradas. Las descripciones de depuración del programa y los metadatos de
consulta no demuestran ejecución de la VM ni acceso causal. La exportación no
expone la etapa nativa de comparación ponderada por precio, por lo que su
correspondencia sigue siendo una obligación separada. Puntuaciones coincidentes
no establecen que el soporte fuera declarado antes de los resultados ni
autorizan la admisión estadística.

`VerumExternalReplay/CausalCoding.lean` proporciona un núcleo de predicción
binaria cuyas probabilidades dependen del estado retenido antes de observar cada
bit. El espacio completo de palabras finitas se normaliza desde cada estado
inicial. La puntuación de continuación preserva el estado entrenado y cada factor
de probabilidad. Una máscara XOR residual fijada antes del cuerpo preserva su
longitud y permuta este espacio, incluso cuando la máscara es más corta o más
larga que el cuerpo. Elegir la máscara o el estado inicial a partir del cuerpo
que se está puntuando no satisface este contrato.

`VerumExternalReplay/BinaryPrediction.lean` instancia ese núcleo utilizando el
predictor categórico de medio conteo existente. Su teorema de correspondencia
identifica tanto la verosimilitud exacta de camino como los conteos finales
retenidos con la puntuación categórica. Todo cuerpo finito de bits tiene masa
positiva. La biblioteca exacta de fracciones también demuestra la cancelación de
un factor positivo común en una razón de verosimilitud, por lo que factores de
longitud idénticos pueden cancelarse de ambas puntuaciones sin cambiar la razón.

`VerumExternalReplay/KTMerge.lean` compara dos palabras binarias inicializadas
por separado con su concatenación bajo el mismo predictor KT exacto. Para dos
palabras de dieciséis ceros, la razón de fusión es
`315208830571481 / 62142696120150 > 3`; para dieciséis ceros seguidos de
dieciséis unos, es `1 / 601080390 < 1`. Por lo tanto, un peso fijo de nombrado de
`1/3` permite la primera compra y rechaza la segunda. La igualdad en el precio
no produce ganancia. Ambos pares de palabras tienen probabilidad positiva bajo la
misma fuente IID justa, por lo que una ley de fuente compartida no fuerza conteos
de muestra coincidentes ni una fusión rentable.

Estas son probabilidades de palabras ordenadas, no probabilidades de eventos de
conteo con factores multinomiales. Las pruebas identifican las fracciones con la
puntuación secuencial; no infieren un tiempo universal de compra, imposibilidad
de aprendizaje binario, garantía de selección adaptativa ni arrepentimiento
finito independiente de la fuente a partir de una aproximación asintótica. La
auditoría de axiomas de Lean permite únicamente las dependencias heredadas de
extensionalidad proposicional y solidez de cocientes. Comprobar las
desigualdades enteras correspondientes con las tácticas de teoremas de Verum es
una comprobación separada: los metadatos de descarga de tácticas no son un
certificado nativo reproducible por el núcleo.

`VerumExternalReplay/PositionPrediction.lean` modela celdas independientes de
contadores seleccionadas por claves exactas. Demuestra que puntuar un cuerpo
frente a contadores congelados concuerda con la puntuación incremental cuando la
planificación de posiciones es inyectiva. Esta condición importa: reutilizar una
celda dentro del cuerpo cambia probabilidades posteriores. El predictor residual
usa los bytes completos de contexto y la posición de bit como clave; la
referencia en bruto usa solo la posición de bit.

`VerumExternalReplay/ResidualPrediction.lean` reproduce filas completadas de
bytes en orden del bit menos significativo, preservando ambos bancos de
contadores y la razón exacta a través del entrenamiento, evaluación fresca y
continuación en vivo. Su estricto adaptador de exportación nativa comprueba cada
frontera suministrada, incluidas todas las claves y conteos asignados, y consume
todo el flujo. Los testigos de transición intermedios son pistas de cómputo no
confiables: Lean demuestra cada transición antes de reutilizarla en el teorema
del flujo completo. El comprobador audita los axiomas de teoremas y vincula las
identidades de exportación, modelo y productor a una instantánea inmutable de
reproducción.

Esto establece correspondencia para la evidencia de filas completadas
suministrada. No demuestra ejecución nativa de la VM, causalidad física previa a
la observación, comportamiento parcial de transacciones, rechazos por
desbordamiento ni garantías estadísticas de parada. Esos aspectos requieren su
propia evidencia de implementación y suposiciones explícitas.

`VerumExternalReplay/FiniteWire.lean` combina ese núcleo con una ley propia de
longitud. La ley conserva masa en cada corte finito y demuestra que la masa
restante se vuelve menor que toda tolerancia racional positiva. La conservación
por sí sola es insuficiente: una distribución puede dejar masa positiva en
cuerpos infinitos. La ley geométrica concreta asigna a la longitud `n` la masa
`2^-(n+1)` y demuestra que su cola se desvanece. Un ancho fijo de unidad admite
longitudes de bit o byte; la puntuación deriva la longitud del cuerpo completo y
rechaza unidades incompletas.

`VerumExternalReplay/AdaptiveLength.lean` extiende esta ley propia con un
histograma compartido de longitudes de byte completadas. Con conteo `C(n)` y
total `N = sum C(n)`, la siguiente longitud tiene probabilidad
`(C(n) + 2^-(n+1)) / (N+1)`. Un prefijo de `m` bytes usa la cola inclusiva
`(sum(n >= m) C(n) + 2^-m) / (N+1)`. Las pruebas establecen conservación exacta,
cola que se desvanece, soporte positivo para longitudes no vistas y un
incremento de conteo por cada fila completada, incluidas filas vacías. Compartir
este factor positivo entre candidato y referencia preserva exactamente su razón
de verosimilitud; aun así cambia sus probabilidades absolutas.

`VerumExternalReplay/AdaptiveResidual.lean` compone el banco aprendido de
longitudes con los predictores posicionales retenidos. Su partición de prefijos
incluye detenerse en la longitud actual de bytes y los 256 bytes siguientes
posibles. Esto requiere un núcleo causal común, estado retenido y máscara fija a
través de las longitudes finales; la normalización por separado en cada longitud
no implica esa coherencia. El adaptador de filas completadas comprueba el
histograma aprendido frente a cada frontera suministrada. Adaptadores nativos
separados de consulta y límite comprueban probabilidades exactas de candidato y
referencia, pronósticos retenidos, bancos privados de fila parcial y resultados
observados de rechazo y publicación frente a registros congelados. Las historias
repetidas reutilizan pruebas de transición comprobadas por el núcleo; cada
pronóstico y consulta suministrados sigue teniendo su propia afirmación
comprobada. Estas reproducciones finitas no demuestran cada ejecución nativa,
fallo del asignador, ruta de desbordamiento ni evento físico de muestreo.

`VerumExternalReplay/AtomicPublication.lean` modela una publicación que posee
tanto una revisión de observador como un banco aprendido inmutable. La admisión
requiere el corte de lectura exacto y las identidades de banco previas. Una
actualización comprobada también demuestra que su transición preparada pertenece
a esa lectura; esta invariante de constructor privado justifica el commit
subyacente del observador. Los rechazos externos y obsoletos conservan ambos
componentes publicados y devuelven la misma actualización. Por lo tanto, una
transferencia rechazada a un hermano preserva la autoridad de la actualización en
su propietario original.

`VerumExternalReplay/PredictiveReplay.lean` compone lecturas previas al evento,
actualizaciones de la VM y aprendizaje de objetivos completos. Reproducir una
cola retenida por partes da el mismo resultado que reproducirla junta. Cada fila
completada añade una muestra y una observación de longitud, incluido un objetivo
vacío. Avanzar únicamente la VM no puede, por lo tanto, producir la frontera
aprendida coherente para una cola no vacía.
`VerumExternalReplay/ResidualContinuation.lean` conecta la puntuación
incremental de bits con esta operación de fila completa. Un paso separado de fin
de fila publica la muestra, el total de bits y la observación de longitud;
procesar el último bit es insuficiente. Los pasos atómicos de puntuación
denegados conservan todo el cursor privado, y las pausas arbitrarias preservan el
resultado completado sin contar la fila dos veces.

`verification/external/lean/check_predictive_transactions.py` conecta estas
leyes con un flujo completo congelado de eventos nativos. Comprueba identidades
retenidas de corte, entrada, puntuación y modelo; evalúa los programas
exportados de lectura y actualización; y compara cada estado parcial observado
del puntuador con un prefijo comprobado del modelo incremental. La admisión de
commit se deriva de las identidades reales de corte y puntuación. Los rechazos
deben conservar ambos componentes publicados y devolver la misma actualización.
Las identidades frescas de revisión, puntuación y modelo no pueden reutilizar
asignaciones retenidas anteriores, incluso cuando sus cargas útiles concuerdan.
Los pronósticos congelados conservan sus conteos originales de modelo a través
de commits posteriores. Las pruebas de prefijo compartido se comprueban antes de
su reutilización, y cada observación suministrada conserva su propia obligación.

Las fronteras iniciales de puntuación y las codificaciones de callbacks
declaradas explícitamente son premisas de entrada para esta reproducción de
transacciones. Una llamada de preparación de VM puede ganar progreso antes de
un rechazo posterior de recurso; la ley de cursor sin cambios se aplica a un
paso atómico de puntuación denegado. Los marcos internos de la VM y las
clasificaciones nativas de error necesitan evidencia de continuación separada.
Estas observaciones finitas no establecen comportamiento nativo universal de
desbordamiento, asignador, envenenamiento ni causalidad física.

La expresividad es una obligación separada de la propiedad, la normalización y
la reproducción exitosa. `AcquiredBytes` modela un lenguaje de primitivas de
observador adquirido cuyas operaciones preservan hojas existentes de cadenas de
bytes. Una salida exitosa solo puede contener cadenas de bytes procedentes de
sus entradas, historia retenida o literales finitos del programa. Indexar bytes
produce un número; emparejar, seleccionar y extraer datos sensoriales no
construye una nueva cadena de bytes. La prueba eleva esta invariante a través de
la semántica existente de programas tipados y código finito con llamadas
anidadas. Un decodificador exacto `(Bytes context, Bytes mask)` preserva la misma
restricción.

El modelo demuestra una transformación separadora dependiente de la entrada:
anexar un byte a una entrada no puede implementarse para toda entrada finita
mediante ningún programa antiguo fijo. El argumento general da cuenta de sus
literales finitos; el caso sin literales ya tiene un contraejemplo de un byte.
El resultado para entradas no acotadas no asume que una máquina nativa tenga
recursos ilimitados. La fuente fijada en Rust tiene una correspondencia revisada
con el modelo de primitivas; esta revisión no es una traducción verificada por
máquina de la semántica de Rust.

`ProgramProperties` suministra un contrato general de extensión: los programas
antiguos incrustados deben preservar su semántica parcial exacta, mientras que la
expresividad adicional estricta requiere un comportamiento que ningún programa
antiguo pueda realizar. Constructores generales de secuencia instancian este
contrato como ejemplo del modelo. Esto no afirma que esos constructores por sí
solos proporcionen universalidad. La iteración estructural, las continuaciones
retenidas, la simulación semántica de otras arquitecturas, la adquisición y el
costo computacional requieren pruebas adicionales. Callbacks externos arbitrarios
de decodificador y la VM completa quedan fuera del modelo de primitivas que
preservan bytes.

`ConditionalExpressiveness` separa un modelo probabilístico normalizado de la
clase de dependencias que puede expresar. Con el modelo, el contexto, la máscara
y la longitud fijos, los factores posicionales independientes obedecen
`P(00) × P(11) = P(01) × P(10)`. Los factores comunes de longitud y de bits
restantes preservan esta identidad. La ley estrictamente positiva con
probabilidades diagonales `3/8` y probabilidades fuera de la diagonal `1/8` la
viola, a pesar de estar normalizada. Esto aísla un límite de independencia más
que un problema de suavizado de masa cero.

El modelo de núcleo causal existente puede retener el prefijo objetivo y realiza
esa ley correlacionada. Los modelos posicionales se incrustan exactamente, y un
teorema general de transporte requiere tanto concordancia de probabilidad como
preservación de transiciones futuras de estado. Estos son resultados semánticos
de expresividad. No demuestran adquisición, eficiencia computacional ni
correspondencia de implementación nativa, y no imponen tal limitación a
mezclas u otras familias de modelos. Las pruebas de normalización y propiedad
del modelo posicional nativo siguen siendo válidas.

`check_expressiveness_export.py` comprueba testigos separadores nativos
congelados. Reproduce filas completas de entrenamiento, pronósticos, masas
puntuales exactas y el evento condicionante declarado. También evalúa un
programa heredado de actualización previo al evento sobre órdenes de resultados
opuestos, comparando los valores de VM resultantes, bancos aprendidos completos,
bytes objetivo devueltos e identidades nominales observadas. La reproducción usa
la incrustación exacta en el contrato dependiente del resultado. Las identidades
registradas de fuente, binario y registro vinculan los datos suministrados;
controles estrictos rechazan programas, propiedad y probabilidades alterados.
Estas son observaciones finitas con una premisa explícita de banco semilla y
callback, no una reproducción del ciclo de vida causal más nuevo ni una prueba
de ejecución nativa arbitraria.

`FrozenTraining` separa los parámetros retenidos por un pronóstico de su camino
causal en evolución y su delta de entrenamiento pendiente. El camino puede
depender de bits objetivo anteriores; la puntuación siempre lee el banco original
de parámetros. Visitas repetidas a la misma celda estadística acumulan su
multiplicidad completa. La fila completa publica ese delta una sola vez. La
fragmentación (`chunking`) y los pasos de puntuación denegados preservan el
resultado final, y una fila parcial no puede devolver un banco completado.

Esta distinción importa cuando las claves producen alias. Empezando con una
celda KT binaria vacía, dos bits cero tienen verosimilitud congelada `1/4`.
Actualizar esa celda entre bits produce en cambio `3/8`: un contrato de
pronóstico diferente. El modelo genérico demuestra igualdad con el pronóstico
congelado declarado sin exigir claves distintas, y conserva el teorema de
normalización de cuerpos finitos.

`StoppedProcess` extiende la predicción causal a bloques completos con una
elección STOP en cada límite. Una probabilidad puntual incluye su STOP final; un
cilindro de prefijo lo omite. Todo corte finito de posibles continuaciones,
junto con su cola restante, iguala ese mismo cilindro. La interfaz de puntuación
rechaza bloques parciales o sobredimensionados. Una cota uniforme de
continuación suministra una cola geométrica y un corte finito explícito para
toda tolerancia positiva de error, demostrando que no queda masa en salidas
infinitas. Probabilidades de parada positivas en prefijos individuales por sí
solas no suministran esta garantía.

`ContextualStop` instancia este modelo con celdas KT separadas para STOP y BIT.
Un selector total recibe la clase de decisión y los bits en bruto ya revelados
en orden del más reciente al más antiguo. Elige un contexto e inversión opcional
de resultado; la puntuación lee un banco congelado a lo largo de la fila. Los
resultados canónicos de entrenamiento preservan la inversión y cada visita
repetida a celda, incluido el STOP final. Si cada conteo STOP congelado es como
máximo `C`, cualquiera de los resultados tiene probabilidad al menos
`1 / (4*C + 2)`, uniformemente sobre prefijos. Esto establece terminación propia
sin exigir claves de contexto distintas. Los conteos nativos de ancho fijo
requieren aritmética más ancha antes de duplicar su suma.

Estas son leyes exactas del modelo. La correspondencia sigue requiriendo que el
selector real, el orden de bits en transmisión, la aritmética de contadores, las
pausas retenidas y la publicación de fila completa coincidan con ellas. Un
selector indefinido es un rechazo, y el agotamiento de recursos retiene trabajo
pendiente; ninguno de los dos puede reinterpretarse como un resultado de
probabilidad cero. El modelo posicional nativo sigue siendo un contrato
admitido por separado.

El adaptador congelado de exportación contextual comprueba cada intento nativo
suministrado para su caso de prueba de selector declarado: orden de prefijo en
bruto, contexto e inversión seleccionados, rechazos de trabajo, bancos congelados
y en preparación, probabilidades puntuales y de referencia exactas, y el paso
separado de publicación de fila completada. La comparación de bancos dispersos
cubre tanto claves suministradas como esperadas; una comparación comprobada de
soporte demuestra concordancia de conteos en cada clave. Las visitas repetidas
conservan su multiplicidad completa.
`verification/external/lean/check_contextual_rows_export.py` vincula la
reproducción con las identidades congeladas de fuente y artefacto. Esta
comprobación finita de proyección no establece totalidad arbitraria de selector
adquirido, refinamiento nativo Branch/Fold, comportamiento de asignador ni
propiedad de punteros.

`PartialPrediction` suministra un contrato separado para selectores parciales.
Cada decisión resuelta tiene un par normalizado de pesos; las selecciones
rechazadas y pendientes conservan resultados explícitos y su masa entrante. Una
traza completa exitosa tiene exactamente el producto de sus factores resueltos.
Todo corte finito conserva la masa total a través de hojas completas, rechazadas
y pendientes, mientras que la porción completada es como máximo uno. Toda traza
finita exitosa aparece en todos los cortes suficientemente profundos, por lo que
la cota no omite éxitos difíciles.

Por lo tanto, un producto de prefijo definido acota la masa de continuaciones
finitas exitosas. La igualdad requiere pruebas adicionales de totalidad y cola
que se desvanece. Una selección indefinida sigue siendo un rechazo tipado, las
pausas por recursos permanecen pendientes y agotar el horizonte de prueba
preserva la masa no resuelta. La interfaz parcial STOP/BIT usa el mismo
protocolo de bloques y admite el modelo detenido total como caso especial. La
correspondencia nativa y la totalidad del selector siguen requiriendo su propia
evidencia.

`OutcomeTransitions` otorga a la ejecución en vivo y a la reproducción de
historia un único contrato de fila completada. La predicción precede al
resultado; el mismo resultado capturado impulsa tanto la transición de estado
como el aprendizaje. Se rechaza una captura procedente de un despacho retenido
diferente. Las actualizaciones antiguas se incrustan ignorando el resultado, lo
que demuestra su limitación: historias previas al evento iguales dan resultados
de VM iguales sin importar el orden de los resultados. El modelo se compone con
el entrenamiento de filas congeladas y el guardia nominal de publicación
existente. La decodificación de estado y de banco siguen siendo premisas
explícitas.

Una implementación debe conservar resultados completados reales con independencia
de la selección de muestras de entrenamiento, preservar su orden y propiedad de
despacho, y usar la misma semántica de actualización durante la adquisición,
instalación y ejecución en vivo. La comparación de anclas por sí sola no
establece de dónde provino una captura física. Estos modelos especifican las
obligaciones de correspondencia; no certifican cada ruta nativa ni reemplazan la
reproducción vinculada a la fuente.

`CausalJournal` separa un evento físico completado de la disponibilidad de sus
bytes objetivo. La vinculación comprueba un diario completo y el ancla exacta de
revisión retenida. El despacho cierra ese diario hasta su compleción; una acción
externa o entrega no observada devuelve la invocación retenida. Una publicación
exitosa preserva la historia previa, rellena la ranura reservada y conserva el
resultado real. Una acción conocida sin bytes de sensor puede registrarse,
mientras su objetivo permanece no disponible. La confirmación heredada no porta
resultado y no puede tratarse como reproducción causal completa. La proyección de
captura concuerda con la semántica objetivo existente e ignora los bytes de
reinicio. La identidad nativa de ancla y ranura, la fidelidad de callbacks y el
comportamiento interno de cursores requieren evidencia de correspondencia
separada.

`check_physical_causal_export.py` comprueba reservas físicas congeladas, fallos
estructurados de acción, bytes objetivo exactos y observaciones completas de
publicación de diario. La reproducción comprueba cada conyunto exportado de
guardia de propiedad, frescura de ranura reservada, rechazos retenidos, orden de
compleción independiente y preservación heredada de entradas. Los informes
distinguen `captured_publications`, que conservan resultados completados, de
`legacy_publications`, que registran eventos sin resultados. La preparación se
comprueba respecto a continuidad de etapa exterior, propiedad publicada sin
cambios y cotas de presupuesto de trabajo. Las comparaciones de punteros y raíz
nativa siguen siendo observaciones de ejecución suministradas; los cursores
internos de árbol, el comportamiento del asignador y la veracidad del adaptador
físico quedan fuera de esta prueba.

`CausalObservation` conecta el contrato de fila completada con un callback
escalar nativo declarado: decodificar el resultado exacto de ocho bytes en
little-endian, anexarlo a las entradas previas al evento retenidas y preservar su
identificador de interfaz. Los anchos incorrectos y los bytes fuera de rango se
rechazan. La lectura sigue usando la consulta previa al resultado; la
actualización ejecuta el programa adquirido exportado sobre las entradas
completadas.

`AcquiredCausalObservation` extiende ese contrato a eventos estructurados,
consultas, trazas y bytes exactos de resultado. Ambos adaptadores usan la misma
ley de compleción de entrada: anexar un valor decodificado mientras se preserva
la interfaz y todo el prefijo de entrada. El decodificador de bytes tiene un
viaje de ida y vuelta (`round trip`) demostrado y no puede producir alias entre
codificaciones aceptadas distintas. La admisión de fila del receptor compara la
fuente previa al evento completa, la consulta y el contexto, incluidos datos
sensoriales, pose y acción. Una comprobación separada de diario requiere la misma
entrada previa al evento y la codificación completa de resultado. Estas son leyes
del modelo; el adaptador nativo aún debe suministrar las filas comparadas y las
observaciones de publicación para establecer correspondencia de implementación.

`check_causal_snapshot.py` reproduce historias exportadas completas, incluidas
observaciones antes de cada lectura evaluada, y comprueba la instalación frente
a la historia retenida. Los bancos de entrenamiento y evaluación fresca, las
ramas de orden de resultados, las entradas de actualización completadas, las
lecturas finales, los pronósticos y la publicación nominal se comprueban juntos.
Controles estrictos rechazan historia, estado, entrada de resultado, valores de
banco y revisiones reutilizadas falsificados. Las identidades de recibo de
fuente y nativo se conservan con la exportación congelada. Esto establece
correspondencia para las instantáneas exportadas. La fidelidad nativa de
captura, autoridad física del diario, identidad de puntero de interfaz,
aceptación de adquisición y continuaciones internas de VM quedan fuera de esa
evidencia; la semántica de callback escalar y la asociación entre exportación y
programa son premisas explícitas.

La serialización tipada sin pérdida es una obligación separada. El viaje de ida
y vuelta de su decodificador demuestra inyectividad, y la recodificación
identifica la imagen canónica, excluyendo alias aceptados. Restringir las
probabilidades de transmisión a esa imagen da una masa total como máximo de uno.
Está normalizada en una longitud elegida exactamente cuando la masa omitida es
cero; XOR no elimina esta condición. Estos modelos ejecutables establecen
contabilidad de masa, sin establecer una representación aprendida,
correspondencia de puntuador nativo, dominancia de modelo nulo ni una cota
estadística de horizonte infinito.

### Máximo de KT de conteo fijo {#fixed-count-kt-maximum}

Los certificados nativos de prueba establecen el máximo exacto de KT cuando el
histograma completo por resultado es fijo. Para un tamaño de alfabeto declarado
`K > 0`, defínase `R(a,n) = product(i < n, a + 2*i)`. Una celda con conteos
`n_y` tiene verosimilitud `product_y R(1,n_y) / R(K,sum_y n_y)`. Entre todas las
particiones finitas que preservan cada conteo de resultado, el máximo es
`product_y (R(1,n_y) / R(K,n_y))`.

La prueba construye una partición que alcanza este valor: una celda pura por
resultado, incluidas coordenadas de conteo cero. Deriva positividad, división,
fusión, preservación del histograma completo, eliminación de celdas cero y
división por la verosimilitud empírica fija del padre. Una ley separada de rango
de factores relaciona el recorrido agrupado de contadores empezando en cero con
el mismo producto creciente. Conteos totales iguales o el número de resultados
observados no pueden reemplazar al histograma completo ni al alfabeto declarado.

Los [certificados aritméticos constructivos](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
usan inducción y eliminación de identidad. Ambos algoritmos nativos de
comprobación verifican sus términos de prueba; la reproducción independiente en
Lean comprueba los términos exactos con listas vacías de axiomas. El productor
comparte lemas comprobados mediante aplicaciones ordinarias y productos
equilibrados, evitando expansión repetida sin ampliar el núcleo confiable. Estos
son certificados portátiles, no tácticas adicionales del lenguaje fuente.

La [reproducción de puntuador congelado](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
reconstruye conteos a partir de coordenadas ordenadas de contexto, celda y
resultado, y luego comprueba las fracciones exactas de KT y verosimilitud del
padre y la envolvente en Lean. Las comparaciones de fracciones requieren
numeradores y denominadores positivos. La reproducción vincula las identidades
de exportación, modelo capturado, productor y comprobador, y exige una lista de
candidatos fijada de forma independiente. Esta es correspondencia finita de
exportación; la traducción de Rust, las leyes genéricas `Clone`/`Ord`, la
corrección de implementación de `BigUint` y la propiedad física siguen siendo
obligaciones separadas. La cota es diagnóstica: no autoriza un predictor,
admisión, poda ni refijación de precios.

### Capacidad ciega al resultado {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` demuestra una cota superior finita
ajustada sobre la verosimilitud KT hija dividida por la verosimilitud máxima
empírica del padre. Para un tamaño positivo fijo de alfabeto `K` y `n`
observaciones, sean `q = n / K` y `r = n % K`, usando división entera. Con
factorial creciente `(a)_m` y `w(K,m) = (1/2)_m / ((K/2)_m * m^m)`, la cota es
`G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, con `0^0 = 1`. La prueba cubre toda
partición finita de refinamiento de ancho `K` y construye una partición que
alcanza la igualdad: totales equilibrados de etiquetas divididos en hijos de
etiqueta pura. Los contextos vacíos contribuyen uno; las cotas se multiplican a
través de contextos.

`VerumExternalReplay/CapacityRecurrence.lean` demuestra la actualización exacta de
una observación, incluido el desbordamiento de cociente. La cota no es monótona
en el conteo de muestras: por ejemplo, `G(8,1) = 1/8` pero `G(8,2) = 1/16`.
Puede descartar un umbral en un prefijo particular; no puede justificar
descartar permanentemente un candidato ni aceptar uno sin su puntuación exacta.
Un contexto singleton tiene capacidad `1/K`, por lo que refinar contextos
únicos de estado exacto no puede por sí mismo proporcionar generalización
predictiva compartida a través de estados no vistos.

Estas pruebas de aritmética racional usan los axiomas estándar de Lean
`propext`, `Classical.choice` y `Quot.sound`. Establecen un máximo algebraico
finito, no una cota estadística de error, ejecución nativa ni corrección de
contabilidad de recursos. El comprobador finito de reproducción nativa conserva
su política separada y más estrecha de axiomas.

Para verosimilitud positiva del padre y `alpha*q` positivo, la comparación exacta
`Q / Pmax > 1 / (alpha*q)` equivale a `alpha*q*Q > Pmax`. Aquí `q` es la masa
asignada de programa y mirada. La comparación separada de preferencia de código
`q*Qchild > QparentPredictive` no establece una cota de falsos positivos bajo
todo nulo.

`VerumExternalReplay/FiniteAdmission.lean` demuestra una cota condicional finita
de error sobre un espacio común de resultados cuyos átomos son caminos completos
de experimento. Si la masa predictiva suma como máximo uno y la verosimilitud
máxima del padre domina puntualmente la probabilidad nula verdadera, la
probabilidad de rechazo de una prueba es como máximo `alpha*q`. La unión sobre
una familia finita pagada es como máximo `alpha*sum(q)`, y por tanto como máximo
`alpha` cuando las asignaciones suman como máximo uno. Los eventos de rechazo
solapados no necesitan suposición de independencia. Una selección dependiente de
datos queda cubierta solo cuando su rechazo implica que rechaza una de esas
mismas pruebas pagadas. Cada entrada repetida se cobra; un nuevo nombre o mirada
no es gratis. Úsese `0 < alpha < 1` para un nivel de error no trivial.

`VerumExternalReplay/FiniteRisk.lean` extiende esta base a primeros cruces en
horizontes finitos arbitrarios. Una masa predictiva no negativa fluye desde cada
historia hacia su conjunto completo de posibles resultados siguientes sin
aumentar. Las historias de primer cruce forman un corte: los descendientes de un
cruce anterior no se vuelven a contar. El modelo demuestra que su masa iguala al
evento completo de camino bajo un flujo nulo conservador. Si la masa nula está
acotada por una envolvente `D`, entonces cruzar `D <= alpha*q*Q` tiene masa de
evento como máximo `alpha*q`. Esta comparación no usa división y permanece
definida en historias de masa cero; la razón en sí no necesita ser una
supermartingala. Una familia finita predeclarada con asignación total como
máximo uno tiene riesgo de unión como máximo `alpha`, incluidos eventos
solapados.

La publicación diferida queda cubierta cuando todo camino publicado conserva un
cruce de umbral genuino previo de ese mismo experimento. El evento de camino
seleccionado es entonces un subconjunto del evento de cruce, por lo que su
probabilidad obedece la misma cota. La selección puede depender de la historia
finita completa; no necesita publicar el cruce más temprano. Esto no autoriza
un nuevo predictor, un límite de experimento retrospectivo, una asignación
cambiada ni un recibo de cruce inventado. Una implementación debe preservar la
propiedad y el prefijo causal que conectan la publicación con su cruce original.

El teorema requiere ramas completas de resultados, masa predictiva causal y
dominancia puntual nula. No infiere estas propiedades a partir de una traza
nativa exitosa. La semántica de probabilidad de horizonte infinito, las
declaraciones adaptativas, la propiedad retenida de filas y el cálculo exacto de
verosimilitud de la implementación requieren sus propias pruebas de
correspondencia.

Estas son garantías condicionales explícitas. La prueba no deriva dominancia de
verosimilitud nula, selección causal de contexto ni un protocolo válido
congelado de entrenamiento y evaluación a partir de conteos. El predictor de
cada prueba debe tener masa total como máximo uno sobre el mismo espacio muestral
completo; una puntuación marginal o de prefijo por sí sola no suministra esa
premisa. La parada en horizonte infinito, las actualizaciones nativas de conteos,
las identidades de alfabeto, el cálculo de verosimilitud y las decisiones reales
de admisión siguen requiriendo evidencia separada.

La formación nombrada de caminos dependientes comprueba la evidencia del camino
base, el portador de la familia y ambas fibras de extremos. La reducción
homogénea requiere evidencia real de reflexividad; extremos de bucle iguales por
sí solos son insuficientes. Consulta
[reducciones cúbicas](/es/docs/verification/cubical-hott#computational-univalence)
para los límites circundantes del comprobador y del demostrador externo.

El transporte ordinario de caminos comprueba el valor fuente frente al tipo
izquierdo del camino y devuelve su tipo derecho. Solo la evidencia reflexiva
computa al valor fuente. El transporte cúbico generalizado con una cara de
regularidad no está admitido por este término nombrado.

Los términos nombrados en bruto `CoreTerm::HComp` y `CoreTerm::Glue` se rechazan
(`UnsupportedCubical`) porque el enlace general de dimensiones, los elementos
parciales arbitrarios y las equivalencias de pegado dependientes arbitrarias
quedan fuera del comprobador del núcleo nombrado. Su sintaxis en bruto no puede
autorizar reducciones de caras. Por separado,
`crates/verum_kernel/src/total_glue.rs` proporciona reglas derivadas de pegado
estricto (`GlueIndex`, `TotalGlue`, `GlueEquivalence`, `GlueCover`,
`PartialGlue`) para isomorfismos estrictos sobre el fragmento acotado
`Pi`/`Sigma`/`Path` en una cara implicada o una cobertura parcial finita,
reproduciendo proyecciones y sustituciones de intervalos o términos mediante
juicios ordinarios del núcleo; estas reglas derivadas no asignan reglas de
tipado ni de reducción a `CoreTerm::Glue` arbitrarios ni a equivalencias
dependientes generales. El álgebra canónica de caras compartida
(`cofibration.rs`) y su descenso con ámbito en el analizador sintáctico, junto
con el álgebra de intervalos de De Morgan (`interval.rs`) y el ámbito explícito
de dimensiones en `Context`, no reemplazan la composición general de Kan. La
eliminación inductiva superior se rechaza porque no se comprueba la evidencia de
coherencia de caminos.

La solidez completa del cálculo nombrado y la cobertura integral de principio a
fin de pruebas de superficie no se han establecido. La exportación externa de
pruebas sigue sujeta a las restricciones descritas en
[exportación de pruebas](/es/docs/verification/proof-export).

## Véase también {#see-also}

- **[Integración SMT](/es/docs/architecture/smt-integration)** — el subsistema
  SMT circundante (adaptadores de solucionadores, tácticas de búsqueda de
  pruebas).
- **[Verificación → verificación gradual](/es/docs/verification/gradual-verification)** —
  modelo orientado al usuario, atributo `@framework(...)`, auditoría de límite de
  confianza.
- **[Verificación → enrutamiento SMT](/es/docs/verification/smt-routing)** —
  política de selección de solucionadores.
- **[biblioteca estándar de pruebas → PCC](/es/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  formato de certificados.
