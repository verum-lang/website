---
sidebar_position: 2
title: Tubería de compilación
description: "Documentación de Verum: Tubería de compilación."
locale: "es"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "c4024abc35d269df"
slug: "/es/docs/architecture/compilation-pipeline"
---

# Tubería de compilación {#compilation-pipeline}

El compilador tiene una **arquitectura centrada en VBC**: todo programa
se reduce a bytecode VBC (Verum Bytecode), y VBC se interpreta
(Nivel 0) o se compila a código nativo mediante LLVM (Nivel 1). La
orquestación reside en `verum_compiler::pipeline::Pipeline`.

## Estructura general {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Código fuente (.vr)"]]

    subgraph FE["FRONTEND · fases 0–4"]
        direction TB
        F0["0 · preparación de stdlib<br/><i>VBC incrustado, en caché entre compilaciones</i>"]
        F1["1 · análisis léxico → sintáctico<br/><i>verum_fast_parser</i>"]
        F2["2 · registro meta + registro de AST"]
        F29["2.9 · compuerta de seguridad<br/><i>[safety] unsafe/ffi/capacidad</i>"]
        F3["3 · expansión de macros + procesamiento de literales"]
        F3A["3a · verificación de contratos (SMT)"]
        F3B["3b · recomprobación de compuerta de seguridad"]
        F4["4 · análisis semántico<br/><i>inferencia de tipos · CBGR</i>"]
        F4A["4a · compilación autodiff"]
        F4B["4b · validación del sistema de contextos"]
        F4C["4c · validación Send/Sync"]
        F4D["4d · análisis de dependencias"]
        F4E["4e · validación de frontera FFI"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["BACKEND VBC · fases 5–7"]
        direction TB
        B5["5 · generación de código VBC<br/><i>verum_vbc::codegen</i>"]
        B6["6 · monomorfización VBC"]
        B7{{"7 · ejecución (dos modos)"}}
        B7A["Intérprete<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → nativo<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · enlazado final (solo AOT)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Ejecutable (AOT) / resultado interpretado"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Mapa de fases {#phase-map}

| # | Fase | ¿Paralela? | Archivos clave |
|---|---|---|---|
| 0   | Preparación de stdlib                     | una vez por compilación | `phases/phase0_stdlib.rs` |
| 1   | Léxico y análisis sintáctico              | por archivo             | `verum_lexer`, `verum_fast_parser` |
| 2   | Registro meta y registro de AST           | secuencial              | `phases/meta_registry_phase.rs` |
| 2.9 | Compuerta de seguridad                    | por módulo              | `phases/safety_gate.rs` — rechaza `unsafe` / `@ffi` según la configuración `[safety]` |
| 3   | Expansión de macros y procesamiento de literales | secuencial       | `phases/macro_expansion.rs` |
| 3a  | Verificación de contratos (SMT)           | por obligación          | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Recomprobación de compuerta de seguridad  | por módulo              | Misma compuerta que 2.9, reejecutada dentro de `phase_type_check` como defensa en profundidad |
| 4   | Análisis semántico (tipos + CBGR)         | por módulo              | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4a  | Compilación autodiff                      | por `@differentiable`   | `phases/autodiff_compilation.rs` |
| 4b  | Validación del sistema de contextos       | por función             | `phases/context_validation.rs` — controlada por `[context].enabled` |
| 4c  | Validación Send/Sync                      | por módulo              | `phases/send_sync_validation.rs` |
| 4d  | Análisis de dependencias                  | por módulo              | `phases/dependency_analysis.rs` — aplicación del perfil de destino (`no_std` / `no_alloc`) |
| 4e  | Validación de frontera FFI                | por módulo              | `phases/ffi_boundary.rs` — controlada por `[safety].ffi` |
| 4f  | Detección de punto de entrada             | una vez por compilación | `phases/entry_detection.rs` — selecciona `fn main` o el envoltorio de script |
| 4g  | Registro de contratos verificados         | una vez por compilación | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` en el lado de pruebas) |
| 4h  | Comprobación de descarga de puentes       | por puente              | `phases/bridge_discharge_check.rs` — descarga axiomas IOU de Diakrisis |
| 5   | Generación de código VBC                  | por función             | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | Construcción de CFG                       | por función             | `phases/cfg_constructor.rs` (solo pista de verificación) |
| 5b  | Expansión de delegados                    | por función             | `phases/delegate_expansion.rs` (pista de compilación) |
| 6   | Monomorfización VBC                       | por especialización     | `phases/vbc_mono.rs` |
| 6a  | Optimización (pista de verificación)      | por función             | `phases/optimization.rs` sobre MIR de `phases/mir_lowering.rs` — aquí viven las obligaciones de eliminación de límites / eliminación CBGR / SMT-VC, NO en la ruta principal |
| 6b  | Fase de verificación                      | por obligación          | `phases/verification_phase.rs` — dirige el gradiente de verificación gradual + despacho del enrutador de capacidades |
| 7   | Ejecución — Nivel 0 (interpretar)         | por destino             | `pipeline::phase_interpret` |
| 7   | Ejecución — Nivel 1 (AOT)                 | por destino             | `pipeline::run_native_compilation`, `phases/codegen_tiers.rs` |
| 7.5 | Enlazado final                            | secuencial              | `phases/linking.rs` + LLD incrustado |

:::note{title="MIR *no* está en la tubería principal"}
El compilador contiene infraestructura MIR, pero solo la utilizan los
subsistemas de **verificación** y **optimización avanzada** (generación
de obligaciones SMT, eliminación de comprobaciones de límites consciente
de refinamientos). La ruta principal de compilación va de
**TypedAST → VBC → ejecución**, nunca pasa por MIR.
:::

## Fase 0 — Preparación de stdlib {#phase-0-stdlib-preparation}

La compilación normal utiliza metadatos incrustados de la biblioteca
estándar para la comprobación de tipos y un archivo VBC precompilado
para la generación de código. Los registros de módulos completos basados
en archivo pueden reutilizarse dentro del proceso del compilador; un
registro restringido a una sola clausura de importación no se almacena en
caché como completo.

Un árbol fuente de biblioteca estándar seleccionado explícitamente se
analiza sintácticamente y se registra en la sesión de compilación
actual, preservando las identidades de sus archivos fuente. `verum check`
carga las declaraciones de la biblioteca estándar y comprueba los tipos
sin generar ni ejecutar VBC.

## Fase 1 — Léxico y análisis sintáctico {#phase-1-lexical-parsing}

- Tokenización mediante `verum_lexer` (DFA generado por logos).
- Análisis sintáctico por descenso recursivo mediante
  `verum_fast_parser` → un AST de árbol verde sin pérdidas que preserva
  comentarios y espacios en blanco.
- Descubrimiento de puntos de entrada (`main`, `@test`, `@bench`).

El análisis sintáctico a nivel de archivo se paraleliza entre núcleos.

## Fase 2 — Registro meta y registro de AST {#phase-2-meta-registry-ast-registration}

Registra cada `@derive`, manejador de literal etiquetado, atributo
`@verify` y `meta fn` definido por el usuario en un `MetaRegistry`
global. Esto hace que la Fase 3 sea independiente del orden — una macro
puede referirse a un tipo definido más adelante en el mismo archivo.

## Fase 3 — Expansión de macros y procesamiento de literales {#phase-3-macro-expansion-literal-processing}

- Macros procedurales (`@derive`, funciones registradas con
  `@meta_macro`).
- Análisis de literales etiquetados (`json#`, `sql#`, `rx#`, `url#`, …).
  Cada etiqueta valida su contenido en tiempo de compilación; un
  contenido inválido es un **error de compilación**, no un fallo en
  tiempo de ejecución.
- Aplicación de higiene de `quote` / empalme (*splice*) / `lift` (véase
  **[metaprogramación](/es/docs/language/meta/quote-and-hygiene)**).

Los literales de contrato (`contract#"..."`) se analizan aquí y se
verifican en la Fase 3a.

## Fase 3a — Verificación de contratos {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  obligación SMT-LIB  →  solucionador  →  verificado
```

- Recopila obligaciones de contrato a partir de literales `contract#`.
- Traduce a SMT-LIB mediante `verum_smt::expr_to_smtlib`.
- Despacha a un único solucionador o al ejecutor de cartera según el
  modo `@verify(...)` de la función.
- Falla la compilación con un contraejemplo en caso de violación.

Esto se ejecuta entre la Fase 3 y la Fase 4 porque la prueba de un
contrato puede hacer referencia a predicados reflejados registrados en la
Fase 2, pero debe descargarse antes de que el comprobador de tipos vea
la función anotada.

## Fase 4 — Análisis semántico {#phase-4-semantic-analysis}

La admisión de la biblioteca estándar y la API común del compilador
comparten un ejecutor ordenado de trabajadores de comprobación de código
fuente. El grafo completo de declaraciones se registra antes de comenzar
la comprobación. Cada propietario de fuente recibe su propio estado de
inferencia y de solucionador; los trabajadores comparten el grafo de
declaraciones, no las vinculaciones inferidas. Los fallos independientes
de módulos se recogen en orden de fuente, incluso cuando la comprobación
utiliza varios trabajadores.

Los invocadores integradores configuran
`CommonPipelineConfig.source_threads` con un límite de trabajadores
distinto de cero. Su valor por defecto es uno, lo que permite a una
aplicación anfitriona coordinar solicitudes de compilación concurrentes.
La producción de la biblioteca estándar utiliza
`verum stdlib precompile --threads N`. Estos controles paralelizan la
comprobación de fuentes; la reducción a VBC y la publicación del archivo
permanecen secuenciales. Las trazas de los trabajadores conservan el
suscriptor de trazas del invocador y nombran el módulo fuente.

- **Inferencia bidireccional** (`verum_types::infer`).
- **Tipos de refinamiento** — estrechados por análisis de flujo cuando
  es posible; los predicados no resueltos se convierten en obligaciones
  SMT en esta fase. El `DependentVerifier` se ejecuta aquí, como un
  subpaso del análisis semántico, no como una fase posterior
  independiente.
- **Cláusulas de contexto** — `using [...]` resuelto; subtipado de
  capacidades comprobado.
- **Análisis CBGR** — cada `&T` recibe una anotación de nivel
  (gestionado / comprobado / inseguro) mediante el conjunto multimódulo
  de análisis de referencias documentado en
  **[aspectos internos de CBGR](/es/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Puente cúbico** — valores `Type.Eq` traducidos mediante
  `verum_types::cubical_bridge` a términos cúbicos antes de la
  unificación.

Los resultados de verificación que alimentan fases posteriores se
producen aquí como el **subpaso de refinamiento / DependentVerifier de
la Fase 4**, que junto con el subpaso de contratos de la Fase 3a cubre
todo lo que se pide descargar a la capa SMT. Véase
**[tubería de verificación](/es/docs/architecture/verification-pipeline)**
para los detalles internos del lado del solucionador.

## Fase 4a — Compilación autodiff {#phase-4a-autodiff-compilation}

La [fase autodiff](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
lee módulos AST fuente, construye grafos de cómputo para funciones
`@differentiable` compatibles y emite funciones derivadas como
declaraciones AST. Esta transformación del compilador es independiente
del registro en tiempo de ejecución de aritmética escalar del intérprete
y de la reducción a GPU mediante MLIR.

Véase
[diferenciación automática](/es/docs/stdlib/math#layer-6-automatic-differentiation)
para la API y
[gradientes escalares en el intérprete](/es/docs/stdlib/math#scalar-gradients-in-the-interpreter)
para el comportamiento acotado de llamadas. Un resultado de gradiente del
intérprete no valida funciones derivadas complementarias generadas ni
diferenciación nativa.

## Fase 4b — Validación del sistema de contextos {#phase-4b-context-system-validation}

Valida que cada cláusula `using [...]` tenga un `provide`
correspondiente en cada ruta de llamada, aplica la atenuación de
capacidades y rechaza los contextos prohibidos declarados mediante
restricciones negativas del estilo `!IO`.

También ejecuta la aplicación de `Send`/`Sync` para valores que cruzan
`spawn`.

Aquí se validan los contratos `extern "C"` / `ffi { ... }` — los
contratos de frontera (`memory_effects`, `errors_via`, `@ownership`)
deben ser coherentes con la firma declarada.

Las fases 4a y 4b se ejecutan en paralelo después de la comprobación de
tipos principal de la Fase 4.

## Fase 5 — Generación de código VBC {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` reduce `TypedAST` a bytecode VBC función por
función. Cada función del programa —incluida la biblioteca estándar—
termina como VBC.

- **Códigos de operación**: el conjunto de instrucciones VBC — 250
  códigos de operación primarios (1113 con las tablas de suboperaciones
  extendidas)
  (véase [bytecode VBC](/es/docs/architecture/vbc-bytecode)).
- **Códigos de operación CBGR**: la reducción consciente de niveles
  emite `Ref` / `RefMut` para referencias de Nivel 0, `RefChecked` para
  Nivel 1 (seguridad probada por el compilador) y `RefUnsafe` para
  Nivel 2.
- **Borrado cúbico**: los términos de camino, transporte y univalencia
  se reducen a identidad / no-op (el borrado de pruebas está habilitado
  por defecto mediante `[codegen] proof_erasure = true`).

## Fase 6 — Monomorfización VBC {#phase-6-vbc-monomorphization}

Las funciones genéricas se especializan según los tipos de argumento
concretos. Las instanciaciones duplicadas se deduplican mediante
*hashing* estructural, y la caché de monomorfización
(`[codegen] monomorphization_cache = true`) reutiliza especializaciones
entre compilaciones incrementales.

## Fase 7 — Ejecución (modelo de dos niveles v2.1) {#phase-7-execution-two-tier-model-v2-1}

### Nivel 0 — interpretación {#tier-0-interpretation}

`phase_interpret` ejecuta el VBC directamente con comprobaciones
completas de seguridad. Lo utilizan `verum run` (por defecto),
`verum test`, `verum bench`, la ejecución en Verum Studio y la evaluación
de `meta fn` dentro de las Fases 2–4.

### Nivel 1 — AOT {#tier-1-aot}

`run_native_compilation` reduce VBC → LLVM IR mediante
`verum_codegen::llvm::VbcToLlvmLowering`, ejecuta la tubería de
optimización de LLVM, emite archivos objeto y transfiere el control a la
**Fase 7.5 de enlazado** siguiente. Se activa con `verum build`,
`verum run --aot` o `[profile.release] tier = "1"`.

:::note{title="Barrera de trabajadores antes de LLVM"}
LLVM inicializa su registro de pasadas de backend de manera diferida
mediante variables estáticas locales de función. Para mantener esa
inicialización libre de carreras de datos entre el grupo paralelo de
fases, la tubería inicializa el destino en el hilo principal antes de
lanzar cualquier trabajador y, a continuación, emite una barrera de
abanico (*fan-out / fan-in*) justo antes de la generación de código para
que todos los trabajadores hayan terminado su fase previa cuando se
toque LLVM. Esto mantiene deterministas las compilaciones AOT repetidas
en todos los anfitriones soportados.
:::

### Ruta dual: GPU mediante MLIR {#dual-path-gpu-via-mlir}

Las funciones anotadas con `@device(GPU)` (o seleccionadas
automáticamente cuando las operaciones tensoriales superan un umbral de
coste) pasan en su lugar por `verum_codegen::mlir::VbcToMlirGpuLowering`:
VBC → `verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR solo se utiliza para GPU** — el código de CPU siempre pasa por
LLVM.

## Fase 7.5 — Enlazado final (solo AOT) {#phase-7-5-final-linking-aot-only}

Verum incluye **LLD incrustado** y también dispone de rutas de enlazado
mediante controlador de compilador. Las dependencias finales dependen de
la ruta seleccionada y de las entradas del destino.

- **Contrato AOT sin libc**: los intrínsecos de tiempo de ejecución
  emitidos deben usar llamadas al sistema directas en Linux/FreeBSD,
  `libSystem` en macOS y `kernel32`/`ntdll` en Windows, sin glibc, musl
  ni CRT de Windows. Las rutas actuales del entorno de ejecución y del
  enlazador no satisfacen todas este requisito; audite la salida real.
  Véase **[arquitectura sin libc](/es/docs/architecture/no-libc-architecture)**.
- **Variantes de LLD**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF
  (Windows).
- **LTO**: `thin` por defecto (configurable en `[linker]` / `[lto]`).
- **Destinos**: x86_64, aarch64, riscv64, wasm32, además de perfiles
  embebidos como `thumbv7em` y `riscv32imac`.

## Estrategia de paralelización {#parallelisation-strategy}

| Fase   | Trabajo                      | Granularidad                         |
|--------|------------------------------|--------------------------------------|
| 0      | stdlib                       | una vez por compilación              |
| 1      | análisis sintáctico          | por archivo                          |
| 2      | registro meta                | secuencial                           |
| 3      | expansión                    | secuencial                           |
| 3a     | verificación de contratos    | por obligación (grupo SMT)           |
| 4      | semántica + CBGR             | por módulo                           |
| 4a     | autodiff                     | por función `@differentiable`        |
| 4b     | contextos / ffi / Send-Sync  | por función                          |
| 5      | generación de código VBC     | por función                          |
| 6      | monomorfización              | por especialización                  |
| 7      | ejecución (intérprete o AOT) | por destino                          |
| 7.5    | enlazado                     | secuencial (LTO necesita programa completo) |

```mermaid
flowchart TD
    P0["Fase 0 · stdlib<br/><i>una vez</i>"]
    P1["Fase 1 · análisis sintáctico<br/><i>por archivo</i>"]
    P2["Fase 2 · registro meta<br/><i>secuencial</i>"]
    P3["Fase 3 · expansión<br/><i>secuencial</i>"]
    P3A["Fase 3a · verificación de contratos<br/><i>por obligación, grupo SMT</i>"]
    P4["Fase 4 · semántica + CBGR<br/><i>por módulo</i>"]
    P4A["4a · autodiff"]
    P4B["4b · contextos / ffi / Send-Sync"]
    P5["Fase 5 · generación de código VBC<br/><i>por función</i>"]
    P6["Fase 6 · monomorfización<br/><i>por especialización</i>"]
    P7["Fase 7 · ejecución<br/><i>por destino</i>"]
    P75["Fase 7.5 · enlazado<br/><i>secuencial, programa completo</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Compilación incremental {#incremental-compilation}

Véase **[compilación incremental](/es/docs/architecture/incremental-compilation)**
para la estrategia completa. Puntos clave:

- **Huella digital (*fingerprinting*)**: hash de fuente + tipo +
  dependencias + configuración por función.
- **Ubicación de caché**: `target/.verum-cache/{functions,stdlib,smt}/`.
- **Tasa de acierto**: recompilación 10–15× más rápida tras editar una
  sola función en proyectos de 50 K LOC.

## Diagnósticos de la tubería {#pipeline-diagnostics}

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, smt-backend)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Arranque en frío — la parte que no es su programa {#cold-start-the-part-that-is-not-your-program}

Las cifras por fase anteriores representan lo que cuesta *su código*.
Aparte de ellas, cada invocación paga un coste fijo para poner a
disposición la biblioteca estándar: el compilador incluye un archivo de
bytecode precompilado con sus metadatos de comprobación de tipos y su
índice del grafo de llamadas, y estos se cargan antes de examinar su
código fuente.

Este piso explica por qué un programa de cuatro líneas no compila en el
tiempo equivalente a cuatro líneas, y por qué una cifra de rendimiento
(LOC/segundo en un módulo grande) y el tiempo de reloj de un programa
pequeño son dos mediciones distintas. Cite ambas y mídalas por separado:
rendimiento sobre una entrada grande, arranque en frío sobre un `main`
vacío.

Qué mueve este piso, en el orden que importa:

* **Lo que nombra su programa.** El cargador recorre el grafo de llamadas
  a partir de los nombres a los que hace referencia su módulo y
  decodifica únicamente las entradas del archivo que alcanza. Un programa
  que no toca nada carga un puñado de entradas; uno que construye un
  `List` carga más; `mount core.*` carga una gran cantidad (véase
  [módulos](/es/docs/language/modules)).
* **El índice del grafo de llamadas está precalculado** en tiempo de
  compilación y se lee como bytes, por lo que no se reconstruye en cada
  invocación.
* **Los metadatos de comprobación de tipos se decodifican en el primer
  uso**, no por archivo.

Si está investigando una compilación lenta, separe ambos factores antes
de optimizar: compile un `main` vacío para ver el piso y luego su módulo
real. Si el vacío concentra la mayor parte del tiempo, la solución no
está en su código.

### Migas de pan en caso de fallo {#breadcrumbs-on-failure}

Cada fase inserta una miga de pan RAII (`verum_error::breadcrumb`), de
modo que si la tubería entra en pánico o falla con una señal fatal, el
informe emitido en `~/.verum/crashes/` nombra la última fase que estaba
en ejecución y su contexto por fase (archivo que se compilaba, nombre
del módulo, etc.). Véase
**[Herramientas → Diagnósticos de fallos](/es/docs/tooling/diagnostics)**
para el formato del informe y el flujo de trabajo de `verum diagnose`.

## Véase también {#see-also}

- **[Tubería de verificación](/es/docs/architecture/verification-pipeline)**
  — los detalles internos SMT de la Fase 3a / Fase 4.
- **[Compilación incremental](/es/docs/architecture/incremental-compilation)**
  — generación de huellas, estrategia de caché, rendimiento.
- **[Entorno de ejecución (θ+)](/es/docs/architecture/execution-environment)**
  — cómo se unifican memoria / capacidades / recuperación / concurrencia
  en tiempo de ejecución.
- **[Bytecode VBC](/es/docs/architecture/vbc-bytecode)** — salida de la Fase 5.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — el modelo Nivel 0 /
  Nivel 1 hacia el que ejecuta la Fase 7.
- **[Generación de código](/es/docs/architecture/codegen)** — el detalle de LLVM / MLIR
  detrás de AOT en la Fase 7.
