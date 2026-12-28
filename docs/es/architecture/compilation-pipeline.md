---
sidebar_position: 2
title: Canalización de compilación
description: "Fases de extremo a extremo del compilador VBC-first de Verum: análisis sintáctico directo a AST, registro de meta, verificación, análisis semántico, reducción a VBC, monomorfización, ejecución y enlazado."
locale: "es"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/es/docs/architecture/compilation-pipeline"
---

# Canalización de compilación {#compilation-pipeline}

El compilador tiene una **arquitectura VBC-first**: todo programa se reduce
a bytecode VBC (Verum Bytecode), y el VBC se interpreta (Nivel 0) o se compila
a código nativo mediante LLVM (Nivel 1). La orquestación reside en
`verum_compiler::pipeline::CompilationPipeline`.

## Inicio rápido {#quick-start}

Compila y ejecuta un módulo de un solo archivo con un tipo de refinamiento para que todas las etapas de la canalización —análisis sintáctico, resolución, comprobación de tipos, verificación, reducción a VBC y ejecución— se ejecuten de extremo a extremo:

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## Depuración por fase {#debugging-by-phase}

| Síntoma del fallo | Fase de la canalización | Crate propietario | Comando / bandera de diagnóstico |
|---|---|---|---|
| Sintaxis / token inesperado / palabra reservada (`E071`) | Fase 1 (Léxico y sintaxis) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| `@macro` desconocida, evaluación meta o literal etiquetado | Fases 2–3 (Meta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| Fallo de refinamiento / `requires` / `ensures` (`E500`) | Fase 3a (Verificación) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Discordancia de tipos (`E400`), protocolo (`E405`) o préstamo (`E312`) | Fase 4 (Semántica) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| Error de escape de `&checked T` (`E310`) o comprobación CBGR inesperada | Fase 4 (Escape CBGR) | `verum_cbgr` | `verum analyze --escape` |
| Contexto indefinido (`E605`) o rechazo de `Send`/`Sync` | Fases 4b–4c | `verum_types` | `verum check` |
| Reducción a VBC / trampa del intérprete o generación LLVM AOT | Fases 5–7 (Backend) | `verum_vbc`, `verum_codegen` | `verum run --interp` frente a `verum build --timings` |

## Estructura de alto nivel {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Código fuente (.vr)"]]

    subgraph FE["FRONTEND · fases 0–4"]
        direction TB
        F0["0 · preparación de stdlib<br/><i>VBC incrustado, en caché entre compilaciones</i>"]
        F1["1 · análisis léxico → análisis sintáctico<br/><i>verum_fast_parser</i>"]
        F2["2 · registro de meta + registro de AST"]
        F29["2.9 · puerta de seguridad<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · expansión de macros + procesamiento de literales"]
        F3A["3a · verificación de contratos (SMT)"]
        F3B["3b · recomprobación de la puerta de seguridad"]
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
        B6["6 · monomorfización de VBC"]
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
| 0   | Preparación de stdlib                      | una vez por compilación | `phases/phase0_stdlib.rs` |
| 1   | Análisis léxico y sintáctico               | por archivo             | `verum_lexer`, `verum_fast_parser` |
| 2   | Registro de meta y registro de AST         | secuencial              | `phases/meta_registry_phase.rs` |
| 2.9 | Puerta de seguridad                        | por módulo              | `phases/safety_gate.rs` — rechaza `unsafe` / `@ffi` según la configuración `[safety]` |
| 3   | Expansión de macros y procesamiento de literales | secuencial        | `phases/macro_expansion.rs` |
| 3a  | Verificación de contratos (SMT)            | por obligación          | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Recomprobación de la puerta de seguridad   | por módulo              | La misma puerta que 2.9, reejecutada dentro de `phase_type_check` como defensa en profundidad |
| 4   | Análisis semántico (tipos + CBGR)          | por módulo              | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Verificación de tipos arquitectónicos | por módulo              | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — comprueba las declaraciones `@arch_module(...)` mediante `verum_kernel::arch_phase` |
| 4a  | Compilación autodiff                       | por `@differentiable`   | `phases/autodiff_compilation.rs` |
| 4b  | Validación del sistema de contextos        | por función             | `phases/context_validation.rs` — controlada por `[context].enabled` |
| 4c  | Validación Send/Sync                       | por módulo              | `phases/send_sync_validation.rs` |
| 4d  | Análisis de dependencias                   | por módulo              | `phases/dependency_analysis.rs` — aplicación del perfil de destino (`no_std` / `no_alloc`) |
| 4e  | Validación de frontera FFI                 | por módulo              | `phases/ffi_boundary.rs` — controlada por `[safety].ffi` |
| 4f  | Detección de punto de entrada              | una vez por compilación | `phases/entry_detection.rs` — selecciona `fn main` o la envoltura de script |
| 4g  | Registro de contratos verificados          | una vez por compilación | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` para la parte de pruebas) |
| 4h  | Comprobación de descarga de puentes        | por puente              | `phases/bridge_discharge_check.rs` — descarga axiomas IOU de Diakrisis |
| 5   | Generación de código VBC                   | por función             | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | Construcción de CFG                        | por función             | `phases/cfg_constructor.rs` (solo vía de verificación) |
| 5b  | Expansión de delegados                     | por función             | `phases/delegate_expansion.rs` (vía de compilación) |
| 6   | Monomorfización de VBC                     | por especialización     | `phases/vbc_mono.rs` |
| 6a  | Optimización (vía de verificación)         | por función             | `phases/optimization.rs` sobre el MIR de `phases/mir_lowering.rs` — las obligaciones de eliminación de límites / eliminación de CBGR / SMT-VC residen aquí, NO en la ruta principal |
| 6b  | Fase de verificación                       | por obligación          | `phases/verification_phase.rs` — dirige el gradiente de verificación gradual y el despacho del enrutador de capacidades |
| 7   | Ejecución — Nivel 0 (interpretar)          | por destino             | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Ejecución — Nivel 1 (AOT)                  | por destino             | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Enlazado final                             | secuencial              | `phases/linking.rs` + LLD incrustado |

:::note{title="MIR *no* está en la canalización principal"}
El compilador contiene infraestructura de MIR, pero solo la utilizan los
subsistemas de **verificación** y **optimización avanzada** (generación de
obligaciones SMT y eliminación de límites consciente de refinamientos). La ruta
principal de compilación va de **TypedAST → VBC → ejecución**, nunca a través
de MIR.
:::

## Fase 0 — Preparación de stdlib {#phase-0-stdlib-preparation}

La compilación normal utiliza metadatos incrustados de la biblioteca estándar para
la comprobación de tipos y un archivo VBC precompilado para la generación de código.
Los registros de módulos completos basados en archivo pueden reutilizarse dentro del
proceso del compilador; un registro restringido a un único cierre de importaciones
no se almacena en caché como completo.

Un árbol de código fuente de la biblioteca estándar seleccionado explícitamente se
analiza sintácticamente y se registra en la sesión de compilación actual, preservando
las identidades de sus archivos fuente. `verum check` carga las declaraciones de la
biblioteca estándar y comprueba los tipos sin generar ni ejecutar VBC.

## Fase 1 — Análisis léxico y sintáctico {#phase-1-lexical-parsing}

- Tokenización mediante `verum_lexer` (escáner nativo escrito a mano sin dependencias externas y con marcos de pila acotados O(1)).
- Análisis sintáctico predictivo por descenso recursivo mediante `verum_fast_parser`
  directamente al AST del compilador (`verum_ast::Module`).
- Descubrimiento de puntos de entrada (`main`, `@test`, `@bench`).

El análisis sintáctico a nivel de archivo se paraleliza entre núcleos.

:::note{title="AST de la ruta de compilación frente a árbol de sintaxis sin pérdidas del IDE"}
`verum_fast_parser` analiza directamente al AST del compilador y **no** construye
un árbol de sintaxis rojo-verde sin pérdidas. Los árboles rojo-verde incrementales
y sin pérdidas (`verum_parser` / `verum_syntax`, mediante `LosslessParser` e
`IncrementalDocument`) son exclusivos del IDE/LSP (`verum_lsp`) y no forman parte
de la canalización de compilación.
:::

## Fase 2 — Registro de meta y registro de AST {#phase-2-meta-registry-ast-registration}

Registra cada `@derive`, manejador de literales etiquetados, atributo `@verify` y
`meta fn` definida por el usuario en un `MetaRegistry` global.
Esto hace que la Fase 3 sea independiente del orden: una macro puede hacer referencia
a un tipo definido más adelante en el mismo archivo.

Las metafunciones `@name(...)` integradas en posición de expresión se validan frente
al registro único y autoritativo `verum_ast::meta_fn`, que registra la aridad de cada
nombre, la expectativa de argumento por posición y el estado de implementación.
El analizador sintáctico (`verum_fast_parser`), el comprobador de tipos (`verum_types`)
y el generador de código VBC (`verum_vbc`) consultan todos esta misma tabla; los
atributos de declaración se validan por separado. Una metafunción reservada cuyo estado
sea `Unimplemented` se rechaza en el punto de llamada en lugar de tiparse o reducirse
silenciosamente.

## Fase 3 — Expansión de macros y procesamiento de literales {#phase-3-macro-expansion-literal-processing}

- Macros procedimentales (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal` y `@interpolation_handler`).
- Análisis de literales etiquetados (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …). En la
  canalización predeterminada de la CLI, `json#` y `sh#` reciben comprobaciones
  estructurales en tiempo de análisis y `sh#` se reduce con escape automático de
  argumentos de shell; otras etiquetas requieren manejadores explícitos en tiempo
  de compilación o analizadores a nivel de biblioteca en lugar del rechazo automático
  de la canalización (véase **[literales etiquetados](/es/docs/language/tagged-literals)**).
- Cumplimiento de higiene de `quote` / empalme / `lift` (véase
  **[metaprogramación](/es/docs/language/meta/quote-and-hygiene)**).

Los literales de contrato (`contract#"..."`) se analizan sintácticamente aquí y se
verifican en la Fase 3a.

## Fase 3a — Verificación de contratos {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  obligación SMT-LIB  →  solucionador  →  verificado
```

- Recopila obligaciones de contrato a partir de literales `contract#`.
- Traduce a SMT-LIB mediante `verum_smt::expr_to_smtlib`.
- Despacha a un único solucionador o al ejecutor de cartera según el
  modo `@verify(...)` de la función.
- Hace fallar la compilación con un contraejemplo en caso de incumplimiento.

Esto se ejecuta entre la Fase 3 y la Fase 4 porque la demostración de un contrato
puede hacer referencia a predicados reflejados registrados en la Fase 2, pero debe
descargarse antes de que el comprobador de tipos vea la función anotada.

## Fase 4 — Análisis semántico {#phase-4-semantic-analysis}

La admisión de la biblioteca estándar y la API común del compilador comparten un
ejecutor de trabajadores de comprobación de fuentes ordenado. El grafo completo de
declaraciones se registra antes de comenzar la comprobación. Cada propietario de
fuente recibe su propio estado de inferencia y de solucionador; los trabajadores
comparten el grafo de declaraciones, no los enlaces inferidos. Los fallos
independientes de módulos se recopilan en orden de fuente, incluso cuando la
comprobación utiliza varios trabajadores.

Los llamadores que incrustan el compilador configuran `CommonPipelineConfig.source_threads`
con un límite de trabajadores distinto de cero. Su valor predeterminado es uno, lo que
permite a una aplicación anfitriona coordinar solicitudes de compilación concurrentes.
La producción de la biblioteca estándar utiliza `verum stdlib precompile --threads N`.
Estos controles paralelizan la comprobación de fuentes; la reducción a VBC y la
publicación del archivo siguen siendo secuenciales. Las trazas de los trabajadores
conservan el suscriptor de trazado del llamador y nombran el módulo fuente.

- **Inferencia bidireccional** (`verum_types::infer`).
- **Tipos de refinamiento** — estrechados mediante análisis de flujo cuando es posible;
  los predicados sin resolver se convierten en obligaciones SMT en esta fase. El
  `DependentVerifier` se ejecuta aquí, como un subpaso del análisis semántico,
  no como una fase posterior independiente.
- **Cláusulas de contexto** — se resuelve `using [...]`; se comprueba el subtipado
  de capacidades.
- **Análisis CBGR** — cada `&T` recibe una anotación de nivel
  (gestionada / comprobada / insegura) mediante el conjunto multimódulo de
  análisis de referencias documentado en
  **[aspectos internos de CBGR](/es/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Puente cúbico** — valores `Type.Eq` traducidos mediante
  `verum_types::cubical_bridge` a términos cúbicos antes de la unificación.

Los resultados de verificación que alimentan fases posteriores se producen aquí como
el **subpaso de refinamiento / DependentVerifier de la Fase 4**, que junto con el
subpaso de contratos de la Fase 3a cubre todo aquello que se le pide descargar a la
capa SMT. Véase **[canalización de verificación](/es/docs/architecture/verification-pipeline)**
para los detalles internos del lado del solucionador.

## Fase 4a — Compilación autodiff {#phase-4a-autodiff-compilation}

La [fase autodiff](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
lee módulos AST de código fuente, construye grafos de cómputo para las funciones
`@differentiable` compatibles y emite funciones derivadas como declaraciones AST.
Esta transformación del compilador es independiente del registro en tiempo de ejecución
de aritmética escalar por parte del intérprete y de la reducción a GPU mediante MLIR.

Véase [diferenciación automática](/es/docs/stdlib/math#layer-6-automatic-differentiation)
para la API y [gradientes escalares en el intérprete](/es/docs/stdlib/math#scalar-gradients-in-the-interpreter)
para el comportamiento de llamadas acotadas. Un resultado de gradiente del intérprete
no valida las funciones derivadas complementarias generadas ni la diferenciación nativa.

## Fase 4b — Validación del sistema de contextos {#phase-4b-context-system-validation}

Valida que cada cláusula `using [...]` tenga un `provide` correspondiente en cada
ruta de llamada, aplica la atenuación de capacidades y rechaza contextos en tiempo
de ejecución prohibidos declarados mediante restricciones negativas `!Context`
(como `!Network` o `!Database`; la pureza en tiempo de compilación se comprueba
por separado mediante las propiedades computacionales de `pure fn`).

También ejecuta la aplicación de `Send`/`Sync` para valores que cruzan `spawn`.

Los contratos `extern "C"` / `ffi { ... }` se validan aquí: los contratos de frontera
(`memory_effects`, `errors_via`, `@ownership`) deben ser coherentes con la firma
declarada.

Las fases 4a y 4b se ejecutan en paralelo después de la comprobación de tipos central
de la Fase 4.

## Fase 5 — Generación de código VBC {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` reduce el TypedAST a bytecode VBC función por
función. Cada función del programa —incluida la stdlib— termina
como VBC.

- **Códigos de operación**: el conjunto de instrucciones VBC (véase [bytecode VBC](/es/docs/architecture/vbc-bytecode)).
- **Códigos de operación CBGR**: la reducción consciente de niveles emite `Ref` / `RefMut`
  para referencias de Nivel 0, `RefChecked` para Nivel 1 (demostradas seguras por el
  compilador) y `RefUnsafe` para Nivel 2.
- **Borrado cúbico**: los términos de camino, transporte y univalencia se reducen
  a identidad / no-op (el borrado de pruebas está habilitado de forma predeterminada
  mediante `[codegen] proof_erasure = true`).

## Fase 6 — Monomorfización de VBC {#phase-6-vbc-monomorphization}

Las funciones genéricas se especializan por cada tipo de argumento concreto. Las
instanciaciones duplicadas se deduplican mediante hash estructural, y la caché de
monomorfización (`[codegen] monomorphization_cache = true`) reutiliza las
especializaciones entre compilaciones incrementales.

## Fase 7 — Ejecución (modelo de dos niveles) {#phase-7-execution-two-tier-model}

### Nivel 0 — interpretación {#tier-0-interpretation}

`phase_interpret` ejecuta el VBC directamente con comprobaciones completas de
seguridad. Lo utilizan `verum run app.vr` de archivo único, `verum run --interp`,
`verum test --interp`, `verum bench --interp`, las pruebas `@property` de forma
predeterminada, la ejecución en Verum Studio y la evaluación de `meta fn` dentro
de las Fases 2–4.

### Nivel 1 — AOT {#tier-1-aot}

`run_native_compilation` reduce VBC → LLVM IR mediante
`verum_codegen::llvm::VbcToLlvmLowering`, ejecuta la canalización de
optimización de LLVM, emite archivos objeto y transfiere el control a la
**Fase 7.5 de enlazado** siguiente. Se activa con `verum build`, `verum run --aot`,
las ejecuciones predeterminadas de `verum test` y `verum bench`, o
`[codegen] tier = "aot"` en `Verum.toml` (el valor predeterminado para la
ejecución de proyectos; establezca `[codegen] tier = "interpret"` o pase
`--interp` para ejecutar un proyecto mediante el intérprete; las opciones
explícitas de la CLI anulan la configuración del manifiesto).

:::note{title="Barrera de trabajadores antes de LLVM"}
LLVM inicializa su registro de pasadas del backend de forma perezosa mediante
variables estáticas locales de función. Para mantener esa inicialización libre de
condiciones de carrera en el grupo paralelo de fases, la canalización inicializa el
destino en el hilo principal antes de lanzar ningún trabajador y luego emite una
barrera *fan-out / fan-in* justo antes de la generación de código para que todos los
trabajadores hayan terminado su fase previa en el momento en que se toca LLVM.
Esto mantiene las compilaciones AOT repetidas deterministas en todos los anfitriones
compatibles.
:::

### Ruta dual: GPU mediante MLIR {#dual-path-gpu-via-mlir}

Las funciones anotadas con `@device(GPU)` (o seleccionadas automáticamente cuando
las operaciones tensoriales superan un umbral de coste) pasan en su lugar por
`verum_codegen::mlir::VbcToMlirGpuLowering`: VBC → `verum.tensor` → `linalg` →
`gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR solo se utiliza para GPU**; el código de CPU siempre pasa por LLVM.

## Fase 7.5 — Enlazado final (solo AOT) {#phase-7-5-final-linking-aot-only}

Verum incluye **LLD incrustado** y también dispone de rutas de enlazado mediante
controlador de compilador. Las dependencias finales dependen de la ruta seleccionada
y de las entradas de destino.

- **Contrato AOT sin libc**: los intrínsecos de ejecución emitidos deben usar
  llamadas al sistema directas en Linux/FreeBSD, libSystem en macOS y
  kernel32/ntdll en Windows, sin glibc, musl ni un CRT de Windows. Las rutas
  actuales de ejecución y enlazado no satisfacen todas este requisito; audite la
  salida real. Véase **[arquitectura sin libc](/es/docs/architecture/no-libc-architecture)**.
- **Variantes de LLD**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF (Windows).
- **LTO**: *thin* de forma predeterminada (configurable en `[linker]` / `[lto]`).
- **Destinos**: x86_64, aarch64, riscv64, wasm32, además de perfiles embebidos
  como `thumbv7em` y `riscv32imac`.

## Estrategia de paralelización {#parallelisation-strategy}

| Fase   | Trabajo                      | Granularidad                                 |
|--------|------------------------------|----------------------------------------------|
| 0      | stdlib                       | una vez por compilación                      |
| 1      | análisis sintáctico          | por archivo                                  |
| 2      | registro de meta             | secuencial                                   |
| 3      | expansión                    | secuencial                                   |
| 3a     | verificación de contratos    | por obligación (grupo SMT)                   |
| 4      | semántica + CBGR             | por módulo                                   |
| 4a     | autodiff                     | por función `@differentiable`                |
| 4b     | contexto / ffi / Send-Sync   | por función                                  |
| 5      | generación de código VBC     | por función                                  |
| 6      | monomorfización              | por especialización                          |
| 7      | ejecución (interp o AOT)     | por destino                                  |
| 7.5    | enlazado                     | secuencial (LTO necesita el programa entero) |

```mermaid
flowchart TD
    P0["Fase 0 · stdlib<br/><i>una vez</i>"]
    P1["Fase 1 · análisis sintáctico<br/><i>por archivo</i>"]
    P2["Fase 2 · registro de meta<br/><i>secuencial</i>"]
    P3["Fase 3 · expansión<br/><i>secuencial</i>"]
    P3A["Fase 3a · verificación de contratos<br/><i>por obligación, grupo SMT</i>"]
    P4["Fase 4 · semántica + CBGR<br/><i>por módulo</i>"]
    P4A["4a · autodiff"]
    P4B["4b · contexto / ffi / Send-Sync"]
    P5["Fase 5 · generación de código VBC<br/><i>por función</i>"]
    P6["Fase 6 · monomorfización<br/><i>por especialización</i>"]
    P7["Fase 7 · ejecución<br/><i>por destino</i>"]
    P75["Fase 7.5 · enlazado<br/><i>secuencial, programa entero</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Compilación incremental {#incremental-compilation}

Véase **[compilación incremental](/es/docs/architecture/incremental-compilation)**
para los límites de caché, claves de invalidación y comandos de inspección. Cada
etapa utiliza su propio directorio de caché y comprobación de validez en lugar de
una única caché unificada:

- **Caché de bytecode de scripts** (`~/.verum/script-cache/`, gestionada por
  `verum cache`): indexada por el resumen de contenido del binario del compilador,
  los bytes fuente, el cierre de dependencias, las opciones de compilación y el
  esquema de bytecode.
- **Caché de objetos AOT nativos** (`target/aot-object-cache/`): indexada por el
  resumen de contenido del binario del compilador, el contenido fuente, las entradas
  de la biblioteca estándar, el destino y la configuración de reducción; se omite en
  proyectos multimódulo fusionados, LTO o emisión de IR en vivo.
- **Caché de verificación SMT** (`.verum/verify-cache`, además de
  `target/.verum_cache/closure-hashes/` para `--closure-cache`): indexada por la
  huella canónica de la obligación SMT-LIB y la tupla de versión del solucionador.
- **Caché local de stdlib del proyecto** (`target/.verum-cache/core/`): almacena
  en caché los metadatos locales de la biblioteca estándar al compilar frente a
  entradas de stdlib del árbol fuente; las compilaciones normales incrustan el archivo
  precompilado.
- **Caché de resúmenes del linter** (`target/lint-cache/`): indexada por `LintConfig`
  y el hash de versión del compilador más la ruta y los bytes fuente por archivo.

## Diagnósticos de la canalización {#pipeline-diagnostics}

Formato ilustrativo de salida de `verum build --timings`:

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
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

Los valores por fase anteriores corresponden al coste de *su código*. Al margen de
ellos, cada invocación paga un coste fijo para poner a disposición la biblioteca
estándar: el compilador distribuye un archivo de bytecode precompilado con sus
metadatos de comprobación de tipos y su índice del grafo de llamadas, y estos se
cargan antes de examinar su código fuente.

Este suelo es el motivo por el que un programa de cuatro líneas no se compila en el
tiempo equivalente a cuatro líneas, y por el que una cifra de rendimiento
(LOC/segundo en un módulo grande) y el tiempo de reloj de pared de un programa
pequeño son dos mediciones distintas. Cite ambas y mídalas por separado: rendimiento
sobre una entrada grande, arranque en frío sobre un `main` vacío.

Qué desplaza ese suelo, en el orden que importa:

* **Lo que nombra su programa.** El cargador recorre el grafo de llamadas desde los
  nombres que referencia su módulo y decodifica únicamente las entradas del archivo
  que alcanza. Un programa que no toca nada carga un puñado de entradas; uno que
  construye un `List` carga más; `mount core.*` carga una gran cantidad
  (véase [módulos](/es/docs/language/modules)).
* **El índice del grafo de llamadas está precomputado** en tiempo de compilación y
  se lee como bytes, de modo que no se reconstruye en cada invocación.
* **Los metadatos de comprobación de tipos se decodifican en el primer uso**, no
  por archivo.

Si está investigando una compilación lenta, separe ambas partes antes de optimizar:
compile un `main` vacío para ver el suelo y después su módulo real. Si el vacío
representa la mayor parte del tiempo, la solución no está en su código.

### Migas de pan ante fallos {#breadcrumbs-on-failure}

Cada fase inserta una miga de pan RAII (`verum_error::breadcrumb`) de modo que, si
la canalización entra en pánico o cae con una señal fatal, el informe emitido en
`~/.verum/crashes/` indica la última fase que estaba ejecutándose y su contexto por
fase (archivo que se estaba compilando, nombre del módulo, etc.). Véase
**[Herramientas → Diagnósticos de fallos](/es/docs/tooling/diagnostics)** para el
formato del informe y el flujo de trabajo con `verum diagnose`.

## Véase también {#see-also}

- **[Canalización de verificación](/es/docs/architecture/verification-pipeline)**
  — los detalles internos de SMT en las Fases 3a / 4.
- **[Compilación incremental](/es/docs/architecture/incremental-compilation)**
  — toma de huellas digitales, estrategia de caché y rendimiento.
- **[Entorno de ejecución (θ+)](/es/docs/architecture/execution-environment)**
  — cómo se unifican memoria / capacidades / recuperación / concurrencia en tiempo de ejecución.
- **[Bytecode VBC](/es/docs/architecture/vbc-bytecode)** — salida de la Fase 5.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — el modelo de
  Nivel 0 / Nivel 1 en el que se ejecuta la Fase 7.
- **[Generación de código](/es/docs/architecture/codegen)** — el detalle de
  LLVM / MLIR detrás de la Fase 7 AOT.
