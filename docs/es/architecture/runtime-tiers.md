---
sidebar_position: 4
title: Niveles y perfiles de ejecución
description: "Modos de ejecución (intérprete frente a AOT), niveles de seguridad CBGR y los seis perfiles de ejecución según los cuales se organiza la stdlib — indicando qué está implementado en cada eje."
locale: "es"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "888d9d6571a0ef0f"
slug: "/es/docs/architecture/runtime-tiers"
---

# Niveles y perfiles de ejecución {#runtime-tiers-and-profiles}

Tres ejes independientes determinan cómo se ejecuta un programa en Verum. A menudo se
confunden; esta página los mantiene separados.

| Eje | Qué selecciona | Dónde reside |
|-----|----------------|--------------|
| **Modo de ejecución** | VBC interpretado frente a código nativo compilado anticipadamente (AOT) | `--interp` / `--aot`, `[codegen].tier` |
| **Nivel de seguridad CBGR** | cuánta comprobación de seguridad de memoria en tiempo de ejecución se emite | Sintaxis de referencia y análisis del compilador |
| **Perfil de ejecución** | qué subconjunto del entorno de ejecución puede soportar su destino | `@cfg(runtime = "...")` en tiempo de compilación |

El resto de la página trata cada eje por separado y luego describe
cómo se combinan.

## Inicio rápido {#quick-start}

Ejecuta el mismo núcleo numérico determinista en el Nivel 0 (`verum run --interp`) y en el Nivel 1 (`verum run --aot`) para confirmar resultados idénticos bit a bit entre niveles de ejecución:

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## Eje 1 — Modo de ejecución {#axis-1-execution-mode}

Verum ofrece interpretación de VBC y compilación nativa anticipada (AOT).
`verum check` comprueba el código fuente sin ejecutarlo; no es un tercer
nivel de ejecución.

| Modo | Comando | Resultado |
|------|---------|-----------|
| Intérprete | `verum run --interp app.vr` | Compila a VBC y lo ejecuta en el intérprete. |
| AOT | `verum run --aot app.vr` | Compila un ejecutable nativo mediante LLVM y lo ejecuta. |
| Solo comprobación | `verum check app.vr` | Informa diagnósticos del código fuente sin ejecutar el programa. |

Para la ejecución de proyectos, un modo explícito de la CLI tiene prioridad sobre
`[codegen].tier`. El valor predeterminado del proyecto es `"aot"`, incluso cuando
se omite la sección o su clave `tier`. Establezca `tier = "interpret"` o
pase `--interp` para ejecutar un proyecto mediante el intérprete. `--release`
selecciona ajustes de compilación; no anula el modo de ejecución configurado.

Una invocación explícita de archivo como `verum run app.vr` usa el intérprete
por defecto. Utilice opciones explícitas al comparar backends.

**Limitación conocida:** el comportamiento del intérprete y el nativo
no son completamente intercambiables. Las cadenas de invocables genéricos,
la información de tipos importados, el manejo de pánicos y la limpieza de recursos
propios aún presentan casos con fallos. Una ejecución exitosa en el intérprete no
valida el programa nativo. Los cambios pendientes en el compilador no constituyen
una garantía de paridad publicada.

### Intérprete — VBC {#interpreter-vbc}

El intérprete de VBC ejecuta bytecode sin un paso de compilación con LLVM.
Resulta útil para el desarrollo interactivo, el REPL y comprobaciones a nivel de
código fuente. El coste de inicio y ejecución depende del programa y de la cantidad
de código de la biblioteca estándar que cargue.

El intérprete declara su supuesto de confianza al construirse. Una
carga **indulgente** (*lenient*) es para bytecode que acaba de salir del compilador
en este proceso; una carga **validada** ejecuta el validador de bytecode por
instrucción más la verificación de hashes de contenido y de dependencias
sobre bytecode procedente de disco, red o un archivo cog compartido.
Consulte **[Bytecode VBC → Límite de confianza en la carga de módulos](/es/docs/architecture/vbc-bytecode#module-load-trust-boundary)**.

#### Capa de intercepción nativa {#native-intercept-layer}

El intérprete resuelve de forma nativa ciertas llamadas de la stdlib antes de
ejecutar sus cuerpos de bytecode. Dos clases de superficie fluyen por esta capa:

  - *Superficies con forma de llamada al sistema* — E/S de archivos, operaciones
    de variables de entorno, stdin / stdout, lanzamiento de procesos de shell, redes.
    El intérprete atiende estas llamadas mediante manejadores de ejecución del lado
    anfitrión. Algunos usan `std` de Rust y libc, incluidas las redes. Esto está
    permitido para el intérprete anfitrión, sujeto a la compatibilidad de la CLI en
    destinos limpios y a la misma semántica de API que AOT. La intercepción nativa
    no implica una llamada directa al sistema; consulte los [contratos separados del anfitrión y AOT](/es/docs/architecture/no-libc-architecture).
  - *Factorías canónicas de la stdlib* — constructores bien conocidos
    cuyo contrato es fijo (`Path.new`, `Text.new`,
    `Text.with_capacity`, `Text.from_str`, `Text.from_char`,
    …). El intérprete devuelve el valor canónico sin volver a recorrer el cuerpo
    en la stdlib.

Superficies atendidas por la capa de intercepción nativa:

| Superficie | Ejemplos |
|------------|----------|
| Shell | `sh#"..."`, `sh_check`, `sh` |
| Sistema de archivos | Funciones libres `core.io.fs.*` |
| Entorno | `core.base.env.var`, `set_var`, `remove_var` |
| Stdin | `read_line`, `read_int`, `read_to_end` |
| Path / PathBuf | `Path.new`, `PathBuf.from`, métodos inherentes de ruta |
| Factorías de Text | `Text.new`, `Text.with_capacity`, `Text.from_str`, … |
| Proceso | `Process.spawn`, `Command.*` |

Estas intercepciones pretenden implementar los mismos contratos de API que los
cuerpos de bytecode. Un resultado del intérprete puede no obstante ejercitar una
implementación distinta de la del código nativo; valide ambos cuando la distinción
importe.

:::note{title="Conjunto de respaldo del intérprete"}

Por diseño, el intérprete devuelve `NotImplemented` para tres familias de
características que requieren cadenas de herramientas nativas:

- **Despacho en GPU** — lanzamiento real de núcleos `@device(GPU)`. Use
  `verum run --aot --gpu` o `verum build` con el backend de GPU apropiado
  (`metal`, `cuda`, `rocm`, `vulkan`).
- **Resolución dinámica de FFI** — búsqueda de símbolos al estilo `dlopen`/`LoadLibrary`.
  Las declaraciones estáticas `extern "C"` resueltas en tiempo de enlazado
  funcionan en AOT.
- **ML `vmap` / `pmap`** — compiladores JIT de núcleos vectorizados o mapeados en paralelo.
  Use AOT con la ruta de compilación de operaciones tensoriales.

Otras características también requieren validación específica del backend. En particular,
consulte el [contrato actual de evaluación asíncrona](/es/docs/language/async-concurrency#async-functions).

:::

### AOT — LLVM {#aot-llvm}

La ruta nativa reduce VBC a través de LLVM y enlaza un ejecutable.
Úsela para evaluar el despliegue nativo, la generación de código y el comportamiento
de recursos. La optimización con LLVM, el soporte de destinos y la configuración
de enlazado se describen en [generación de código](/es/docs/architecture/codegen).

**Comportamiento verificado:** cuando se solicita explícitamente la ejecución AOT,
un fallo de compilación devuelve un error en lugar de ejecutar el código fuente
mediante el intérprete. Para la aceptación nativa, compruebe el estado de salida
y los diagnósticos, y confirme que se ejecutó un ejecutable recién compilado. La salida
de un respaldo al intérprete en una compilación anterior no valida la ruta nativa.

## Compilación de ruta dual (CPU frente a GPU) {#dual-path-compilation-cpu-vs-gpu}

MLIR no es un nivel. Se usa **únicamente para la ruta de GPU**. El código de CPU
se reduce directamente a través de LLVM:

```mermaid
flowchart TD
    VBC[["Bytecode VBC"]]
    CPU["Ruta CPU<br/>VBC → LLVM IR → nativo x86_64 / aarch64"]
    GPU["Ruta GPU<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>disparador:</b> @device(GPU) o umbral de operaciones tensoriales"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

Consulte **[generación de código](/es/docs/architecture/codegen)** para ver la pila
de dialectos MLIR y los tamaños de mosaico (*tile*) por destino.

## Por qué dos modos de ejecución {#why-two-execution-modes}

La interpretación proporciona una ruta de desarrollo sin compilación nativa;
AOT produce un ejecutable para la plataforma de destino. Estas son las opciones de
ejecución admitidas en la CLI. Su disponibilidad no implica que cada característica
del lenguaje tenga idéntica cobertura en ambos backends.

Se conserva un JIT experimental de MLIR para desarrollo interno. No es una tercera
opción de `--tier`. Consulte [generación de código](/es/docs/architecture/codegen)
para ver las rutas del compilador y los backends de destino.

## Eje 2 — Niveles de seguridad CBGR {#axis-2-cbgr-safety-tiers}

La seguridad de referencias es independiente de la ejecución en intérprete o nativa.
`ReferenceTier` y `CbgrTier` del compilador usan tres variantes:

| Referencia | Nivel del compilador | Obligación de seguridad |
|------------|----------------------|-------------------------|
| `&T`, `&mut T` | Nivel 0 | Validación CBGR en tiempo de ejecución donde el análisis estático no puede eliminarla. |
| `&checked T`, `&checked mut T` | Nivel 1 | Validez de tiempo de vida y acceso demostrada por el compilador. |
| `&unsafe T`, `&unsafe mut T` | Nivel 2 | El programador aporta el argumento de seguridad. |

Por tanto, un nivel de ejecución llamado «Nivel 1» significa compilación nativa,
mientras que un nivel de referencia llamado «Nivel 1» significa una referencia
demostrada por el compilador. Seleccionar AOT no convierte todas las referencias en
referencias comprobadas.

La biblioteca estándar también tiene un enum de política global de compilación en
`core/runtime/env.vr`, expuesto a través de `MemoryContext.cbgr_tier`. Sus
cuatro nombres (`Tier0_Full`, `Tier1_Epoch`, `Tier2_Gen` y
`Tier3_Unchecked`) pertenecen a esa estructura del entorno de ejecución. No son
las elecciones por referencia del compilador y no deben usarse para interpretar
`&checked T` o `&unsafe T`.

### Selección de nivel en el compilador {#tier-selection-in-the-compiler}

El análisis CBGR considera hechos de escape, tiempo de vida, aliasing y flujo de
control. Una referencia gestionada puede promoverse cuando esos hechos demuestran
que sus usos son seguros. Un análisis no concluyente mantiene la comprobación en
tiempo de ejecución.

`&checked T` expresa un requisito de prueba; `&unsafe T` transfiere la obligación
al programador. Ninguna anotación constituye una garantía de propiedad o de
limpieza de recursos. Consulte [referencias](/es/docs/language/references) para ver
la sintaxis y las limitaciones actuales de tiempo de vida.

## Eje 3 — Perfiles de ejecución {#axis-3-runtime-profiles}

El tercer eje nombra **qué subconjunto del entorno de ejecución** está pensado
para que use un fragmento de código. La biblioteca estándar marca estos grupos con
atributos `@cfg(runtime = "…")`.

:::caution{title="Selección de perfil de ejecución"}

**Limitación conocida:** la biblioteca estándar anota los módulos con atributos
`@cfg(runtime = "...")`, pero `verum_cli` no expone ningún selector de perfiles.
`TargetConfig::matches` evalúa `target_os`, `target_arch`, `target_family`,
`target_pointer_width`, `target_endian`, `target_env`, `target_vendor` y
`feature`, y delega el resto de claves en un mapa `custom` que solo se rellena
mediante `CompilerOptions::with_cfg_custom`. `verum_cli` no dispone de una
opción `--cfg`, y `[build]` en `Verum.toml` no tiene campo `runtime` (sus
campos son `target`, `opt_level`, `incremental`, `lto`, `codegen_units`,
`panic`, `windows_subsystem` y `strict_codegen`).

Durante la precompilación de la biblioteca estándar,
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` en
`verum_compiler::module_utils` excluye los archivos que llevan esas dos
etiquetas de perfil por el valor del atributo, mientras que los cuatro
perfiles restantes permanecen compilados en el archivo.
:::

| Perfil | Ejecutor | Montículo (Heap) | Hilos | Controlador de E/S | Caso de uso |
|--------|----------|------------------|-------|--------------------|-------------|
| `full` | Robo de trabajo (*work-stealing*) | Asignador del sistema | Hilos del SO | `io_uring` / `kqueue` / IOCP | Servidores, CLI, aplicaciones de escritorio |
| `single_thread` | Cooperativo | Asignador del sistema | Solo actual | Reactor monohilo | WASM, navegador, embebido de un solo núcleo |
| `no_async` | — | Asignador del sistema | Hilos del SO | POSIX / Windows bloqueante | Herramientas por lotes, CLI sin futuros |
| `no_heap` | Cooperativo | Solo pila | Solo actual | Solo sondeo (*polling*) | Tiempo real, crítico para la seguridad |
| `embedded` | — | Solo pila | Solo actual | Solo MMIO / registros | Microcontroladores, *freestanding* |
| `none` | — | Solo pila | Solo actual | Ninguno | Sin entorno de ejecución en absoluto — `core/sys/no_runtime.vr` |

La aplicación de perfiles en tiempo de compilación —como rechazar el enlazado
de una asignación transitiva de `Heap<T>` bajo `no_heap`— no es realizada por
`verum build`. Escribir `runtime = "..."` bajo `[build]` en `verum.toml` no
tiene efecto, y `core/collections` se compila en todos los perfiles no
excluidos en lugar de sustituirse por un módulo `core/stack` independiente.

## Planificador asíncrono {#async-scheduler}

El entorno de ejecución usa un ejecutor de robo de trabajo (*work-stealing*):

- **Hilos trabajadores por núcleo**: cantidad = `num_cpus()` por defecto
  (`async_worker_threads = 0` en `[runtime]`).
- Cada trabajador extrae su tarea más reciente. Un ladrón toma la tarea más antigua.
  Una extracción exitosa transfiere la propiedad de la tarea al llamador, que puede
  retenerla después de que se destruya la ranura del trabajador. Cuando la cola local
  está llena, una inserción devuelve al llamador la tarea enviada.
- **Cola global**: para tareas lanzadas desde fuera del ejecutor.
- **Reactor de E/S**: un hilo que impulsa `io_uring` (Linux) / `kqueue`
  (macOS/BSD) / `IOCP` (Windows).

El entorno de ejecución de tareas transporta el contexto de ejecución a través de
los límites de tareas. Mantenga esto separado de la evaluación directa de `async fn`:
una llamada ansiosa (*eager*) no se convierte en una tarea suspendible solo porque
aparezca junto a `.await`.
Consulte [asincronía y concurrencia](/es/docs/language/async-concurrency).

## Memoria: arena CBGR unificada {#memory-unified-cbgr-arena}

El modelo de gestión de memoria utiliza metadatos CBGR para rastrear asignaciones
y validez de referencias. Compartir ese modelo no hace que valores arbitrarios del
intérprete y nativos sean compatibles a nivel de ABI. Utilice el límite declarado de
incrustación o FFI al cruzar entornos de ejecución. Consulte [detalles internos de asignación](/es/docs/language/memory-model#allocation-internals).

## Selección del modo de ejecución {#selecting-the-execution-mode}

### Por invocación {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # compila el proyecto actual
```

`--interp`, `--aot` y `--tier` son selectores alternativos. Los nombres aceptados
para `--tier` son `interpret` (también `interpreter`) y `aot`.
`--tier check` es rechazado: utilice el comando `check`.

### Por proyecto (`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # interpret | aot para verum run
```

Un selector explícito en la CLI anula este valor. Omitir la sección o la clave
`tier` sigue seleccionando su valor predeterminado, `"aot"`. Los ajustes más
antiguos `[profile.dev].tier` y `[profile.release].tier` solo se consultan
cuando el valor efectivo de codegen no se reconoce; omitir la clave no activa
ese respaldo. `[build].tier` no es el ajuste del modo de ejecución.

Aunque el modelo de configuración también reconoce `"check"`,
`verum run` rechaza `[codegen].tier = "check"` porque no puede ejecutar una
compilación de solo comprobación.

## Coste de una comprobación CBGR, por modo de ejecución {#cost-of-a-cbgr-check-by-execution-mode}

Una comprobación de referencia, el despacho de bytecode y el trabajo realizado por el
programa son costes distintos. Mida toda la carga de trabajo en el backend seleccionado
antes de decidir si importa la eliminación de comprobaciones de referencia.

### Intérprete {#interpreter}

El intérprete realiza despacho de instrucciones y contabilidad en tiempo de ejecución.
Un microbenchmark nativo de la ruta rápida de CBGR no predice el coste de un acceso
a campo o una llamada a método interpretados.

### AOT {#aot}

La reducción consciente del nivel puede omitir la validación en tiempo de ejecución
para referencias demostradas. Las comprobaciones de referencias gestionadas que
sobreviven siguen realizando validación. La cantidad de trabajo eliminado depende de
lo que el análisis demuestre para ese programa; no es un porcentaje fijo seleccionado
por el perfil de depuración o lanzamiento.

### Transiciones entre niveles {#cross-tier-transitions}

Las API de incrustación pueden cruzar un límite entre intérprete y nativo. Sus
convenciones de llamada, disposiciones de valores y reglas de tiempo de vida de
referencias deben coincidir; no infiera una transición de coste cero del hecho de
que ambos backends consuman VBC.

## Costes de memoria entre niveles {#memory-costs-across-tiers}

Ambos backends usan el modelo de gestión de memoria de Verum, pero la reducción y
la representación en tiempo de ejecución afectan los costes de asignación y acceso.
Ejecute benchmarks en la plataforma de destino y con la carga de trabajo real en lugar
de tratar la temporización de una asignación o desreferencia como una garantía del lenguaje.

### Estado compartido frente a estado por nivel {#shared-vs-per-tier-state}

Las cachés de código y el estado de especialización dependen del backend de ejecución.
La API elegida determina qué recursos del entorno de ejecución se comparten. Consulte
[entorno de ejecución](/es/docs/architecture/execution-environment) para ver las
estructuras en tiempo de ejecución y [modelo de memoria](/es/docs/language/memory-model)
para propiedad y asignación.

## Véase también {#see-also}

- **[Bytecode VBC](/es/docs/architecture/vbc-bytecode)** — la IR que ambos niveles comparten.
- **[Generación de código](/es/docs/architecture/codegen)** — tubería AOT de LLVM más ruta dual MLIR para GPU.
- **[Detalles internos de CBGR](/es/docs/architecture/cbgr-internals)** — referencias entre niveles, la fila de códigos de operación 0x70–0x77.
- **[Stdlib → entorno de ejecución](/es/docs/stdlib/runtime)** — configuración del entorno de ejecución.
- **[Referencia → verum.toml](/es/docs/reference/verum-toml)** — `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
