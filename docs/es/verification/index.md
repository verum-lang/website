---
sidebar_position: 0
title: Verificación
slug: "/es/docs/category/verification"
description: "Documentación de Verum: Verificación."
locale: "es"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Verificación en Verum {#verification-in-verum}

Verum conecta programas ejecutables, contratos y pruebas explícitas. La
interfaz de verificación debe hacer que cada resultado sea inspeccionable: el
enunciado comprobado, sus suposiciones, el mecanismo de decisión y cualquier
trabajo pendiente. Distintas rutas proporcionan distintos tipos de
evidencia. Comienza por
[las fronteras del núcleo](../architecture/trusted-kernel.md) cuando un
resultado vaya a autorizar decisiones de otro sistema.

Esta página es el **punto de entrada arquitectónico profundo**. Explica *qué
problema resuelve la verificación en Verum*, *cómo codifica ese problema el
compilador* y *dónde vive cada característica en el pipeline*. Las
subsecciones que la siguen son cada una un primer plano de una capa; lee esta
página primero y luego navega hacia la capa que necesites.

:::note{title="Quién debería leer esta página"}
Cualquiera que diseñe pruebas, extienda el solucionador, escriba un axioma de
marco o audite la base de cómputo confiable. Si solo quieres añadir una
cláusula `requires`/`ensures` y seguir adelante, empieza mejor por
[Contratos](./contracts.md).
:::

---

## Inicio rápido {#quick-start}

Ejecuta un único módulo de Verum que reúne un tipo de refinamiento, un contrato de función, un teorema descargado por SMT y una función ejecutable `main`:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. La tesis central {#1-the-core-thesis}

El objetivo de diseño es un lenguaje donde los contratos, la implementación y
las obligaciones de prueba de un programa permanecen conectados a lo largo de
la compilación. Los refinamientos expresan valores admisibles, las
declaraciones de teoremas expresan afirmaciones formales y las estrategias de
verificación eligen cómo investigar esas afirmaciones.

La conexión tiene varias obligaciones independientes: traducir fielmente el
enunciado fuente, obtener una derivación válida, comprobar sus suposiciones y
preservar el comportamiento en tiempo de ejecución durante la compilación.
Compartir un AST o un hash de obligación ayuda a rastrear esas obligaciones; no
las demuestra todas.

Verum expone mecanismos concretos para este trabajo: un verificador mínimo de
términos de prueba, integración de solucionadores, inventarios de citas de
marcos, verificadores de comparación y registros de atestación del compilador.
Su evidencia debe componerse sin confundirse. El
[perfil de sistemas de conocimiento](./knowledge-systems.md) hace explícita esa
disciplina para Noesis y otros sistemas de gestión de teorías.

---

## 2. El modelo de despacho en dos capas {#2-the-two-layer-dispatch-model}

Toda obligación de prueba fluye por **dos capas independientes**. La primera
elige *qué tipo de garantía quieres*; la segunda elige *qué motor la
entrega*. Confundir estas capas es la fuente más común de informes de errores
mal dirigidos: la mayoría de los problemas de «mi prueba es lenta» o «mi prueba
no se ejecuta» son desajustes entre intención y motor.

### Capa 1 — `VerificationLevel` {#layer-1-verificationlevel}

Enum de tres valores definido en `verum_verification::level`:

| Nivel      | Intención                                                     | Efecto en el pipeline                                                                 |
|------------|---------------------------------------------------------------|---------------------------------------------------------------------------------------|
| `Runtime`  | Comprobar al ejecutar; no requiere prueba.                    | Compila comprobaciones de refinamiento en guardas de bytecode. Sin invocación SMT.    |
| `Static`   | Demostrar en tiempo de compilación; fallar si falla la prueba. | Invoca SMT; informa de los fallos mediante el pipeline de diagnósticos.               |
| `Proof`    | Demostrar en tiempo de compilación Y emitir un certificado.   | Invoca SMT o pruebas por tácticas; los términos de prueba nativos cerrados (`.vproof` / `verum-native/1`) son comprobados por el núcleo, mientras que las trazas opacas de solucionadores SMT son rechazadas por `replay_smt_cert` con `KernelError::UnsupportedSmtCertificate`. |

La selección de nivel es por declaración, por archivo o por proyecto. El
compilador toma por defecto `Static` para código con refinamientos y `Runtime`
en caso contrario; las anulaciones viven en `verum.toml` (proyecto),
`@verify(<strategy>)` (declaración) o `--mode` (CLI).

### Capa 2 — `VerifyStrategy` {#layer-2-verifystrategy}

Enum de trece estrategias definido en `verum_smt::verify_strategy`, ordenado a
lo largo de una escalera monótona (con `Synthesize` ortogonal):

| Estrategia        | Significado operacional                                                                                          |
|-------------------|------------------------------------------------------------------------------------------------------------------|
| `Runtime`         | Emite aserciones en tiempo de ejecución; sin descarga mediante solucionador en tiempo de compilación.            |
| `Static`          | Análisis estático conservador (CBGR, flujo de datos, plegado de constantes, simplificación de límites); sin SMT. |
| `Fast`            | SMT con un único solucionador y tiempo límite acotado breve (100 ms por defecto).                                |
| `ComplexityTyped` | Verificación de aritmética acotada sobre estratos de tiempo polinomial.                                          |
| `Formal`          | Portafolio SMT con tiempo límite equilibrado por defecto (5 s por defecto).                                      |
| `Proof`           | Bloque explícito de tácticas `proof { … }` recomprobado por el núcleo (admite inducción).                        |
| `Thorough`        | `Formal` más cláusulas obligatorias `decreases`, `invariant` y `frame`.                                          |
| `Reliable`        | `Thorough` más validación cruzada con doble solucionador que exige acuerdo en `unsat`.                           |
| `Certified`       | `Reliable` más validación cruzada y comprobaciones del núcleo (los términos de prueba nativos usan `.vproof` / `verum-native/1`; `verum export` admite `typed-ir` y `owl2-fs` y rechaza formatos de asistentes de pruebas externos con salida `106`). |
| `CoherentStatic`  | Comprobación certificada de articulación junto con afirmación simbólica de coherencia de acción.                 |
| `CoherentRuntime` | Comprobación certificada de articulación junto con un monitor de coherencia en tiempo de ejecución.              |
| `Coherent`        | Verificación bidireccional en tiempo de compilación de articulación y coherencia de acción.                      |
| `Synthesize`      | Búsqueda inversa / síntesis SyGuS a partir de la especificación `ensures` (ortogonal a la escalera).             |

### Proyección a `VerificationLevel` {#projection-to-verificationlevel}

En la capa gruesa del pipeline (`VerificationLevel::from_annotation`), `runtime`
se asigna a `Runtime`, `static` se asigna a `Static` y todas las estrategias de
prueba y SMT (`fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
`reliable`, `certified`, `coherent_static`, `coherent_runtime`, `coherent`,
`synthesize`) se proyectan sobre `Proof`, mientras que el enrutamiento fino y
las políticas de tiempo límite y validación cruzada se despachan mediante
`VerifyStrategy`. Los conversores tipados posteriores
(`VerifyStrategy::from_attribute_value`, `VerificationLevel::from_annotation`,
`VerifyAttr::from_attribute`) y las opciones de CLI `--mode` / `--ladder` /
`--coord` rechazan nombres de estrategias desconocidos en lugar de ignorarlos
en silencio (el analizador sintáctico de superficie y `Manifest::validate()` sin
procesar aceptan formas arbitrarias de atributo/cadena).

---

## 3. El pipeline de verificación de extremo a extremo {#3-the-verification-pipeline-end-to-end}

La ruta SMT orientada al compilador organiza las obligaciones de IR en las
etapas siguientes. Es independiente del puente mínimo de código fuente `.vproof`.
Un tipo de datos común para los objetivos no demuestra que cada forma fuente
tenga una traducción fiel; véase la
[frontera fuente-a-objetivo](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A[AST tipado] --> B[Generación de obligaciones]
    B --> C[Traducción]
    C --> D[Despacho de estrategia]
    D --> E[Resolver / demostrar]
    E --> F[Comprobaciones de evidencia<br/>ruta seleccionada]
    F --> G[Certificado]
    B -.-> H[Hipótesis<br/>axiomas<br/>lemas]
    H -.-> C
    D -.-> I[Caché]
    I -.-> D
```

### 3.1 Generación de obligaciones {#3-1-obligation-generation}

La pasada de AST tipado en `verum_types` emite **obligaciones de prueba a
nivel de IR** mientras verifica cada declaración. Fuentes:

- **Tipos de refinamiento.** Cada `Int { p }`, `List<T> { p }` o alias de
  refinamiento nombrado se reduce a una obligación en cada sitio de enlace:
  `p` debe cumplirse para cada entrada, cada asignación y cada retorno.
- **Contratos de función.** `requires p` se convierte en una hipótesis a la
  entrada del cuerpo; `ensures q` se convierte en el objetivo a la salida del
  cuerpo. Las cláusulas cuantificadas (`forall i in 0..len(xs)`) se expanden en
  una fórmula cuantificada universalmente.
- **Especificaciones de bucles.** `invariant p` debe cumplirse en cada entrada
  y salida del cuerpo del bucle; `decreases m` debe decrecer en cada iteración
  (una comprobación de buena fundación).
- **Declaraciones de teoremas.** La ruta de IR representa la proposición
  enunciada y sus premisas como obligaciones. Esto no implica soporte en el
  puente fuente mínimo: `from_theorem_decl` rechaza parámetros genéricos o de
  valor y cláusulas `requires` en lugar de alterar el objetivo formal.
- **Codificación de tipos de datos algebraicos.** Los tipos nularios y de
  variantes emiten axiomas estructurales (disyunción, exhaustividad) — véase
  [Codificación de ADT](./adt-encoding.md).

Cada obligación transporta su **intervalo fuente (*source span*)**,
**procedencia**
(`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`) y
**contexto de hipótesis** hacia la etapa siguiente. Ninguna obligación se emite
jamás sin un intervalo real: los diagnósticos siempre apuntan a algo que
escribió el usuario.

### 3.2 Traducción {#3-2-translation}

El módulo `verum_smt::translate` convierte una obligación de IR en una fórmula
SMT-LIB. Responsabilidades clave:

- **Selección de teorías.** Int / Real / Bool / Bitvector / Array / String /
  Sequence — cada término elige su orden (*sort*) SMT nativo.
- **Símbolos no interpretados.** Una función definida por el usuario que no
  califica para reflexión se convierte en un símbolo de función no
  interpretado; las formas de sus argumentos se preservan, pero su cuerpo queda
  oculto para el solucionador.
- **Reflexión de refinamientos.** Una función pura, de una sola expresión y
  parametrizada cuyo cuerpo está dentro del fragmento traducido obtiene un
  axioma definitorio que restringe su símbolo, de modo que los solucionadores
  pueden razonar sobre su comportamiento. Véase
  [Reflexión de refinamientos](./refinement-reflection.md).
- **Codificación de variantes.** Los ADT usan el esquema de disyunción y
  exhaustividad descrito en [Codificación de ADT](./adt-encoding.md). El
  traductor mantiene un registro de etiquetas de variantes por tipo para que
  patrones como `x is Cons(_, _)` se conviertan en axiomas sólidos.
- **Selección de disparadores de cuantificadores.** Las cláusulas `forall` /
  `exists` obtienen disparadores (*triggers*) extraídos automáticamente a partir
  de la forma de los términos por `verum_smt::translate::PatternExtractor` y
  validados estructuralmente frente a los diagnósticos `W502` / `W503` /
  `W504` (los disparadores se infieren automáticamente; no existe ningún
  atributo manual de disparador).
- **Canal de axiomas pendientes.** La aditividad de longitud para concatenación,
  la identidad para colecciones vacías, la lectura a través de arreglos
  (`arr.update(i, v).at(i) == v`) y leyes algebraicas genéricas similares se
  emiten de forma perezosa solo cuando la obligación hace referencia a ellas.

### 3.3 Despacho de estrategia {#3-3-strategy-dispatch}

El enrutador de capacidades en `verum_smt::capability_router` clasifica la
fórmula SMT según **qué teorías y patrones de cuantificadores toca**, y luego
consulta `VerifyStrategy` para elegir un backend:

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

Véase [Enrutamiento SMT](./smt-routing.md) para la tabla completa. El enrutador
es **transparente para el usuario**: tú solicitas una estrategia, no un
solucionador. Reemplazar o ampliar backends de solucionadores no requiere
cambios en el código de usuario.

### 3.4 Resolver / demostrar {#3-4-solve-prove}

Cada estrategia se traduce en una invocación concreta al solucionador:

- `Static` / `Formal`: llamada única `(check-sat)` con un tiempo límite.
- `Thorough`: una **carrera de portafolio** — múltiples trabajadores de
  solucionador lanzados en paralelo; el primero en devolver `unsat` gana; en
  caso de desacuerdo el resultado se registra como `Split` y se escala.
- `Certified`: verificación de portafolio con validación cruzada más
  comprobaciones de formación del núcleo sobre las obligaciones de prueba
  soportadas.
- `Synthesize`: síntesis de funciones al estilo SyGuS a partir de la cláusula
  `ensures`; devuelve un cuerpo candidato + un certificado de su corrección.

Cada llamada escribe telemetría (taxonomía de teorías, backend, desenlace,
tiempo) en la caché de estadísticas de sesión; véase `verum smt-stats`.

### 3.5 Comprobación del núcleo y certificados SMT {#3-5-kernel-checking-and-smt-certificates}

Hay dos rutas distintas de artefactos de verificación:

- Un certificado `.vproof` cerrado (o un juicio portable `verum-native/1`)
  transporta un término de prueba explícito y un tipo reclamado para el
  verificador mínimo de tipos Π/Σ/identidad. `verum check-proof` vuelve a
  comprobar ese juicio directamente dentro de `verum_kernel`.
- `SmtCertificate` transporta una traza opaca del solucionador, el nombre del
  backend, una etiqueta de regla y un hash de obligación. `replay_smt_cert`
  valida la versión del esquema, el backend conocido, la traza no vacía, la
  etiqueta de regla y el hash de obligación, y luego devuelve
  `Err(KernelError.UnsupportedSmtCertificate)` — los certificados SMT **no**
  se confían ni se reproducen como derivaciones del núcleo. El envoltorio
  `replay_smt_cert_with_obligation` verifica adicionalmente que el hash de
  obligación del certificado coincida con el hash esperado del invocador antes
  de delegar en `replay_smt_cert`.

La asociación de hash impide intercambiar artefactos entre obligaciones
nombradas, pero no demuestra que una traza del solucionador sea sólida. Las
obligaciones descargadas mediante SMT mantienen la confianza en el solucionador
y en la capa de traducción porque los pasos de inferencia del solucionador no
se reconstruyen ni se comprueban de forma independiente en `verum_kernel`. Ni
una estrategia llamada `Certified` ni una auditoría exitosa convierten un
resultado SMT opaco en una derivación mínima de términos de prueba.

Véase [fronteras de confianza del núcleo](../architecture/trusted-kernel.md)
para las comprobaciones implementadas y
[reglas de términos de prueba](./trusted-kernel.md) para el cálculo mínimo
separado.


---

## 4. Dónde vive cada característica en la pila {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User[Código de usuario<br/>contratos + pruebas] --> Types[verum_types<br/>emisión de obligaciones]
    Types --> Translate[verum_smt::translate<br/>IR → SMT-LIB]
    Translate --> Router[capability_router<br/>taxonomía de teorías]
    Router --> Adapter1[adaptador primario]
    Router --> Adapter2[adaptador de respaldo]
    Router --> Portfolio[carrera de portafolio]
    Adapter1 --> Certificate[SmtCertificate]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>valida la envolvente, devuelve Err(UnsupportedSmtCertificate)"]

    TacticDSL[DSL de tácticas<br/>verum_smt::proof_search] --> NativeProof[Término de prueba nativo<br/>verum_kernel::verify_full]
    NativeProof --> Module[juicio comprobado]
    Logic[predicados puros<br/>reflexión de refinamientos] --> Translate
    Framework[axiomas de marco] --> Registry[Registro CoreTerm ampliado]
    Cubical[términos cúbicos/HoTT] --> Registry
```

- **Tipos de refinamiento y predicados reflejados** → codificados como axiomas
  en el traductor; invisibles para el núcleo (restringen símbolos no
  interpretados, no términos del núcleo).
- **Declaraciones `theorem`/`lemma`** → elaboración y generación de
  obligaciones. Los términos de prueba nativos soportados se comprueban
  contra su tipo formal reclamado; las exportaciones no soportadas y
  la correspondencia fuente-a-objetivo permanecen explícitas. Los convertidores
  mínimos de AST rechazan teoremas parametrizados o con premisas, contratos de
  función y tipos de refinamiento; los objetivos formales explícitos y las
  obligaciones SMT del compilador siguen siendo interfaces distintas.
- **`@framework(id, "citation")`** → atribución de marco en el registro
  ampliado. La auditoría de marcos inventaría esas declaraciones, no cada
  componente de la frontera de confianza de ejecución o traducción.
- **Cúbica / HoTT** → constructores y reglas de verificación en la
  infraestructura `CoreTerm` ampliada. Están fuera del cálculo mínimo
  `.vproof`; la preservación en la generación de código es una obligación
  separada.
- **Certificados SMT** → las envolventes `SmtCertificate` se validan en cuanto a
  esquema, backend, etiqueta de regla e integridad del hash de obligación
  mediante `replay_smt_cert`, que luego devuelve
  `Err(KernelError.UnsupportedSmtCertificate)` en lugar de admitir una traza
  no comprobada del solucionador dentro del núcleo.

---

## 5. Tipos de obligación, tipos de prueba {#5-kinds-of-obligation-kinds-of-proof}

No toda garantía tiene el mismo aspecto. Verum admite **cuatro familias
distintas de obligaciones**, cada una con su técnica de prueba natural:

### 5.1 Proposicional de primer orden {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Booleano puro / LIA /
aritmética. Todo solucionador lo maneja; normalmente por debajo del
milisegundo.

### 5.2 Refinamiento + reflexión {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. El predicado hace referencia a
funciones de usuario (p. ej., `len`). Si la función se refleja, el solucionador
razona simbólicamente; en caso contrario se convierte en una UF opaca.

### 5.3 Inductiva / estructural {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. Necesita inducción sobre
`xs`. Verum ofrece tres mecanismos:
- `proof by induction(xs)` — la táctica genera los casos y la base.
- Axiomas de cuantificadores a partir de predicados reflejados — funciona para
  leyes simples cuando el manejo de cuantificadores del solucionador coopera.
  La reflexión de refinamientos no es recursiva, por lo que un predicado que se
  llama a sí mismo no se convierte en un axioma.
- Prueba estructurada manual (cadena `have` + táctica `ind`) para casos que el
  solucionador no puede cerrar directamente.

### 5.4 Ecuacional / cúbica {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. Caminos HoTT,
univalencia, tipos `Glue`. No se descarga mediante SMT; el núcleo tiene reglas
nativas (`Refl`, `HComp`, `Transp`, `Glue`). Véase
[Cúbica y HoTT](./cubical-hott.md).

### 5.5 Condicional a axioma de marco {#5-5-framework-axiom-conditional}

`La prueba de estabilidad de Arnold depende de los fundamentos de ∞-topos de Lurie`.
El axioma no se comprueba: se **confía explícitamente en él** con una cita.
`verum audit` lista cada axioma de marco en el cono de dependencias, de modo
que la frontera de confianza es enumerable y auditable.

---

## 6. El DSL de tácticas {#6-the-tactic-dsl}

Un bloque `proof { … }` es un pequeño programa que produce un término del
núcleo de forma incremental. Formas integradas de tácticas reconocidas por
`grammar/verum.ebnf` y `verum_fast_parser` (referencia completa en
[Pruebas](./proofs.md)):

**Procedimientos de decisión**: `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Estructurales**: `assumption`, `intro` / `intros`, `split`, `left`,
`right`, `exists`, `witness`, `cases`, `induction`.

**Cúbica / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check` (además de `refl` para reflexividad).

**Combinadores**: `try` / `try ... else`, `first`, `repeat`, `all_goals`,
`focus`, `fail`, `;`, `|`.

**Andamiaje**: `have`, `show`, `suffices`, `let`, `obtain`,
`calc`, `apply`, `rewrite` (los modificadores `using` se rechazan en las tácticas de prueba).

**Escotillas de escape**: `admit` (asume el objetivo, marcado en el
certificado), `sorry` (asume el objetivo). Usa `verum audit --proof-honesty` y
`verum audit --framework-axioms` para enumerar las obligaciones admitidas y las
dependencias de marcos confiados.

El DSL de tácticas es extensible: las tácticas personalizadas se declaran con
la palabra clave `tactic` (`tactic name(...) { ... }`), componen tácticas
integradas y de biblioteca mediante combinadores algebraicos y permanecen fuera
del núcleo confiable porque los términos de prueba producidos se vuelven a
comprobar. Véase [DSL de tácticas](./tactic-dsl.md) para escribir tácticas
personalizadas.

---

## 7. Estratificación de axiomas de marco {#7-framework-axiom-stratification}

Los teoremas del mundo real dependen de marcos matemáticos externos: una prueba
de teoría cuántica de campos descansa en la teoría de la medida; una prueba
estadística descansa en los axiomas de Kolmogórov; un resultado de teoría de
categorías puede citar la HTT de Lurie. Verum hace que esta dependencia sea
**explícita y enumerable**:

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

Ejecutar `verum audit --framework-axioms` lista cada axioma de marco alcanzable
desde la API pública de un módulo, con sus citas. La salida `--format json` es
analizable por máquina para su exigencia en CI (p. ej., «el PR está prohibido
si añade una nueva dependencia de marco»).

La biblioteca estándar incluye módulos de axiomas de marco bajo
`core/math/frameworks/`, entre ellos `lurie_htt`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
`baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_acts`,
`diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic` y `msfs`. Véase
[Axiomas de marco](./framework-axioms.md) para el inventario completo y para
crear nuevos marcos.

---

## 8. Estrategia de migración gradual {#8-gradual-migration-strategy}

Un proyecto realista no empieza completamente verificado. El gradiente de Verum
te permite ascender:

1. **Prototipo** — sin anotaciones. Todo está en nivel `Runtime`; `check` y
   `run` funcionan con cero llamadas SMT.
2. **Añade refinamientos** — `Int { > 0 }` en un parámetro clave. El valor
   predeterminado escala al nivel `Static` con estrategia `Formal`; las pruebas
   que fallan aparecen como errores de compilación. Marcar declaraciones
   individuales con `@verify(runtime)` te permite diferir fallos mientras
   iteras.
3. **Añade contratos** — `requires` / `ensures` en las firmas de funciones.
   Las obligaciones de prueba se expanden; un predicado auxiliar se refleja
   automáticamente si es puro y de una sola expresión. La reflexión es barata.
4. **Escribe teoremas** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Ahora estás escribiendo pruebas, no solo anotaciones.
5. **Certifica** — `@verify(certified)` en los teoremas y funciones que
   requieren comprobación con validación cruzada y verificación de formación en
   el núcleo.
6. **Reproduce y audita** — `verum check-proof <file.vproof>` para volver a
   verificar certificados nativos a través del núcleo confiable, y
   `verum audit --external-prover-replay` para las comprobaciones de esquemas
   soportadas en demostradores externos. Ten en cuenta que `verum export`
   admite `typed-ir` y `owl2-fs`, y rechaza los formatos de asistentes de
   pruebas externos (`lean`, `coq`, `agda`, `dedukti`, `metamath`) con código de
   salida `106` antes de escribir ningún archivo.

Véase [Flujo de trabajo CLI](./cli-workflow.md) para el conjunto completo de
comandos; véase [Corpus de pruebas](./proof-corpora.md) para cómo se
estructuran los corpus a gran escala sobre Verum.

---

## 9. Qué NO hace la verificación {#9-what-verification-does-not-do}

La honestidad es parte del diseño. El compilador **no**:

- **Elimina todos los errores.** La verificación demuestra las *propiedades que
  escribes.* La corrección de la especificación en sí está fuera del sistema.
- **Elimina el solucionador de la TCB para obligaciones SMT.** `Fast`, `Formal`,
  `Thorough`, `Reliable` y `Certified` dependen del solucionador SMT y de la
  capa de traducción para las obligaciones descargadas mediante SMT, porque
  `replay_smt_cert` devuelve `Err(KernelError.UnsupportedSmtCertificate)` en
  lugar de aceptar trazas opacas del solucionador como derivaciones del núcleo.
  La comprobación independiente del núcleo se aplica a términos de prueba
  nativos cerrados (`.vproof` / `verum-native/1`).
- **Maneja el no determinismo concurrente no acotado.** El razonamiento
  asíncrono es secuencial (happens-before + planificación bien fundada); la
  apropiación arbitraria no es un objetivo de verificación de primera clase.
  Usa `@lock_level(level: N)` y `@lock_order` para comprobar el orden de
  adquisición de bloqueos para la ausencia de interbloqueos.
- **Reemplaza las pruebas (*testing*).** Las pruebas formales cubren la
  máquina abstracta; el *testing* cubre la concreta (precisión de flotantes,
  peculiaridades del SO, bordes de ABI). Ejecuta ambos.
- **Reemplaza la revisión.** Un axioma `@framework` es tan confiable como su
  cita. Si la cita es errónea, la prueba es vacua. Los axiomas de marco deben
  ser revisados por el mantenedor.

---

## 10. Secuencia de lectura {#10-reading-sequence}

Si eres nuevo en la verificación de Verum y quieres el panorama completo, lee
las subsecciones en este orden:

1. [Contratos](./contracts.md) — el lenguaje de anotaciones.
2. [Reflexión de refinamientos](./refinement-reflection.md) — cómo se
   extienden los tipos de refinamiento con lógica definida por el usuario.
3. [Codificación de ADT](./adt-encoding.md) — cómo se axiomatizan los tipos
   suma.
4. [Enrutamiento SMT](./smt-routing.md) — cómo llegan las obligaciones a un
   solucionador.
5. [Ajuste del solucionador](./solver-tuning.md) — cada perilla de
   configuración que expone el subsistema del solucionador, con recetas listas
   para copiar y pegar para flujos comunes (sensible a latencia, CI,
   depuración, investigación).
6. [Pruebas](./proofs.md) — el DSL de tácticas.
7. [DSL de tácticas](./tactic-dsl.md) — creación de tácticas personalizadas.
8. [Núcleo confiable](./trusted-kernel.md) — el núcleo LCF.
9. [Contraejemplos](./counterexamples.md) — qué devuelve el solucionador
   cuando falla una prueba.
10. [Exportación de pruebas](./proof-export.md) — formato de envolvente,
    importación entre herramientas.
11. [Cúbica y HoTT](./cubical-hott.md) — razonamiento ecuacional más allá de
    SMT.
12. [Axiomas de marco](./framework-axioms.md) — confianza estratificada.
13. [Verificación gradual](./gradual-verification.md) — el espectro de
    estrategias (referencia completa).
14. [Flujo de trabajo CLI](./cli-workflow.md) — uso de comandos de extremo a
    extremo.
15. [Corpus de pruebas](./proof-corpora.md) — cómo se estructuran los corpus
    de pruebas a gran escala en Verum.
16. [Auditoría de honestidad de pruebas](./proof-honesty.md) — clasificación
    de cuerpos de prueba, diagnósticos fuente y la salida JSON de
    `verum audit --proof-honesty`.
17. [Auditorías de consistencia de coordenadas + solidez de marcos](./coord-consistency-audit.md)
    — `verum audit --coord-consistency` (puerta de supremo de coordenadas
    citadas) y `verum audit --framework-soundness` (clasificador K-FwAx del
    lado del corpus), tendiendo un puente entre las comprobaciones de solidez
    en tiempo de núcleo y en tiempo de auditoría.
18. [Coherencia operacional](./coherence.md) —
    `core/verify/coherence.vr`: protocolo portador `CoherenceCert`, suma de
    3 vías `CoherenceVerdict`, instancia concreta `IdentityCoherenceCert` y los
    peldaños `coherent_static` / `coherent_runtime` / `coherent` de
    `VerifyStrategy` (ν = ω·2+3 / ω·2+4 / ω·2+5).

Si solo tienes diez minutos, lee
[Verificación gradual](./gradual-verification.md) y
[Núcleo confiable](./trusted-kernel.md). Juntos cubren el 80% del diseño.

---

## 11. La disciplina multinúcleo {#11-the-multi-kernel-discipline}

Verum compara la verificación directa de términos de prueba con una
implementación de Normalización por Evaluación (*Normalisation-by-Evaluation*).
Ambas consumen el mismo lenguaje de certificados y comparten representaciones de
sintaxis y niveles de universo. Una tercera ranura de registro,
`KernelV0Kernel`, invoca al verificador directo antes de comprobar la política
del manifiesto de arranque; no es un tercer algoritmo independiente de
verificación de términos.

La auditoría diferencial en proceso, la auditoría de mutación y la auditoría del
verificador de referencia en Lean ejercitan modos de fallo complementarios. Los
controles positivos establecen los casos soportados; los controles de rechazo y
un doble de prueba que siempre acepta comprueban que los fallos sean
observables. La concordancia en estas entradas es evidencia de regresión, no
una prueba general de solidez ni una afirmación de tecnología única.

Véase [verificación diferencial](./two-kernel-architecture.md) para los
mecanismos y [el perfil de Noesis](./knowledge-systems.md) para cómo registrar
sus resultados por separado.

---

## 12. Más allá del núcleo — capas de metasolidez {#12-beyond-the-kernel-meta-soundness-layers}

Módulos adicionales describen la reflexión, las dependencias de teorías, la
lógica de separación y las obligaciones de preservación del compilador. Su
contribución debe leerse al nivel que implementan:

- **Los inventarios de reflexión y fundamentos** registran requisitos
  declarados de metateoría. Un levantamiento de universo o una comprobación de
  inclusión de conjuntos sobre etiquetas de requisitos no es una prueba de la
  consistencia propia de una teoría.
- **El razonamiento de separación** tiene aserciones explícitas de montículo y
  clasificaciones de fidelidad de puente. La preservación a través del puente
  seleccionado es parte de la afirmación, no una implicación de su nombre.
- **La atestación de generación de código** registra invariantes de simulación
  propuestos y su estado de evidencia. Un teorema del compilador citado no
  verifica automáticamente las pasadas de descenso (*lowering*) de Verum.
- **El corpus `kernel_v0`** describe juicios y manifiestos de arranque. El
  envoltorio en Rust del registro comprueba estas declaraciones; no ejecuta un
  verificador Verum autoalojado.

Estas superficies respaldan un objetivo ambicioso: dependencias inspeccionables
desde los fundamentos hasta los programas y el comportamiento operacional. Cada
mecanismo añadido necesita su propio contrato ejecutable y su propia evidencia
antes de que los resultados aguas abajo puedan depender de él.

---

## 13. El catálogo completo de puertas de auditoría {#13-the-full-audit-gate-catalog}

Cada afirmación de verificación es mecánicamente inspeccionable. `verum audit`
expone **51 puertas individuales de auditoría** en ocho bandas de inspección más
el agregador `--bundle` (52 indicadores de puerta en total), junto con siete
modificadores específicos del comando para salida y selección: `--backend`,
`--details`, `--direct-only`, `--docker` (modificador de backend de contenedor
para `--cross-format-roundtrip`), `--format`, `--no-coord` (omite la auditoría
por teorema `coord` activada por defecto durante `verum audit` sin argumentos)
y `--strict`.

**Banda de solidez del núcleo** (12 puertas): `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**Banda ATS-V** (6 puertas): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`.

**Banda de marcos + citas** (10 puertas): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Banda de higiene + coherencia** (7 puertas): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Banda de formato cruzado + exportación** (3 puertas): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Banda de mecanización + cobertura** (6 puertas): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Banda de herramientas** (2 puertas): `--proof-term-library` ·
`--signatures`.

**Banda de biblioteca estándar precompilada + registro** (5 puertas):
`--stdlib-layers` (clasificación de capas sobre el archivo incrustado) ·
`--proof-archive` (decodifica la tabla `theorems` del archivo y vuelve a
resolver cada uno) · `--cross-format-roundtrip` (ida y vuelta por teorema sobre
cada `theorem` / `lemma` / `corollary`) ·
`--trust-extension-report` (instantánea por regla de demostrado/admitido) ·
`--attribute-registry` (exporta cada atributo que el compilador conoce, con
destinos y aridad).

**Agregador**: `--bundle` ejecuta las puertas de auditoría configuradas y
publica recibos de ejecución actuales en `target/audit-reports/bundle.json`,
con un ID de ejecución nuevo y hash del ejecutable. `checks_passed` registra el
estado de ejecución; `l4_load_bearing` es falso. El paquete no carga informes
anteriores por puerta como evidencia y no certifica cada teorema ni capa de
verificación. Usa [reproducción nativa de pruebas](../tooling/native-proof-replay.md)
para la admisión exacta de certificados por ejecución.

Véase [Puertas de solidez](./soundness-gates.md) para la formalización a nivel
de predicado y
[ATS-V → protocolo de auditoría](../architecture-types/audit-protocol.md) para
el detalle banda por banda y los esquemas JSON.

---

## Inventario de características {#feature-inventory}

Resumen de los componentes de verificación en esta sección:

**Núcleo de verificación**

- **Despacho en dos capas** — `VerificationLevel` × `VerifyStrategy` con tabla
  de políticas verificada por máquina (`evaluate_attempt`). Trece estrategias en
  la escalera gradual.
- **Tipos de refinamiento + reflexión** — predicados puros de usuario elevados
  a axiomas del solucionador, incluidas proyecciones sobre campos de registro y
  métodos de protocolo.
- **Codificación de ADT** — tipos de datos SMT nativos por variante con
  reutilización de orden (*sort*) en caché.
- **Primitivas cúbicas / HoTT** — `PathTy`, `HComp`, `Transp`, `Glue` como
  reglas de núcleo de primera clase con validación de subtérminos.
- **DSL de tácticas** — combinadores en forma de bloque, metaprogramación
  Quote/Unquote/GoalIntro, registro de paquetes de tácticas a nivel de cog
  (sombreado Project &gt; ImportedCog &gt; Stdlib) y módulos de tácticas de la
  biblioteca estándar.
- **Ciclo de vida de contraejemplos** — extracción → minimización sintáctica
  (pura, siempre activa) → minimización semántica (delta-debugging,
  Thorough/Certified) → sugerencias de corrección.
- **Diagnósticos de disparadores** — validación estructural W502 / W503 / W504
  de cada disparador de cuantificador.

**Frontera de confianza**

- **Verificador mínimo de certificados** — términos cerrados de tipos
  Π/Σ/identidad; su autoridad es independiente de los mecanismos `CoreTerm`
  ampliados.
- **Comparación NbE** — un algoritmo alternativo con sintaxis y ayudantes de
  niveles de universo compartidos.
- **Envolventes de certificados SMT** — `replay_smt_cert` valida el esquema de
  la envolvente, el backend, la etiqueta de regla y el hash de obligación antes de
  devolver `Err(KernelError.UnsupportedSmtCertificate)`; las trazas del
  solucionador no se reproducen ni se confían como derivaciones de prueba del
  núcleo.
- **Inventarios de fundamentos y reflexión** — requisitos declarados y
  comprobaciones de política, distintos de pruebas de consistencia.
- **Lógica de separación y atestación del compilador** — obligaciones explícitas
  de puente y preservación con su estado individual de evidencia.
- **Corpus de arranque `kernel_v0`** — descripciones de reglas del lado de
  Verum y un envoltorio respaldado por manifiesto alrededor del verificador
  directo.

**Salidas**

- **Exportación (`verum export`)** — admite `typed-ir` (AST tipado versionado
  de un solo archivo) y `owl2-fs` (ontología OWL 2); rechaza formatos de
  asistentes de pruebas externos (`lean`, `coq`, `agda`, `dedukti`, `metamath`)
  con código de salida `106` antes de escribir ninguna salida; véase
  [Exportación de pruebas](./proof-export.md).
- **Extracción de programas** — elevación Curry-Howard de pruebas
  constructivas a código ejecutable (Verum / OCaml / Lean / Coq) mediante
  `@extract` / `@extract_witness` / `@extract_contract` más la directiva
  `realize="<fn>"` para envoltorios de enlaces nativos.

**Observabilidad**

- **Perfilado a nivel de obligación** — desglose `--profile-obligation` con
  tiempos por obligación.
- **Canales laterales de diagnóstico del solucionador** — `--dump-smt` /
  `--solver-protocol` / `--lsp-mode` canalizados a través de cada adaptador de
  solucionador.
- **Biblioteca estándar `core.verify`** — superficie orientada al usuario que
  refleja los tipos del compilador `VerificationLevel` / `ProofAttempt` /
  `VerificationOutcome` / `CoherenceCert` / envolvente de certificado.
- **Envolvente `SmtCertificate` (esquema v1)** — puerta `schema_version`,
  `verum_version` + `created_at` + `metadata` libre, validación de esquema
  verificada por máquina antes del rechazo con `UnsupportedSmtCertificate` al
  reproducir.
- **Catálogo de puertas de auditoría** — 51 puertas individuales de inspección
  en ocho bandas más el agregador `--bundle` que registra recibos de ejecución
  por corrida (`l4_load_bearing: false`) y siete modificadores específicos del
  comando.

## Véase también {#see-also}

- [Arquitectura → núcleo confiable](../architecture/trusted-kernel.md)
  (perspectiva de hardware/ABI sobre el mismo núcleo)
- [Arquitectura → integración SMT](../architecture/smt-integration.md)
  (puntos de integración para reemplazar backends)
- [Lenguaje → tipos de refinamiento](../language/refinement-types.md)
  (sintaxis superficial)
- [Herramientas → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
