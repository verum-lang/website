---
sidebar_position: 6
title: Generación de código
description: "Documentación de Verum: Generación de código."
locale: "es"
canonicalId: "architecture/codegen"
canonicalSha256: "52bf2961d59dbbf7"
slug: "/es/docs/architecture/codegen"
---

# Generación de código {#code-generation}

`verum_codegen` traduce el bytecode VBC (Verum Bytecode) a código máquina
nativo mediante dos backends: **LLVM** para compilación anticipada (AOT)
en CPU, y **MLIR** para la ruta de GPU (funciones `@device(gpu)`,
kernels tensoriales). Ninguno es un JIT; Verum tiene dos y solo dos modos
de ejecución: el intérprete de VBC y el binario nativo reducido mediante
AOT. Todo lo que `verum_codegen` produce se compila de forma anticipada.

## Backend LLVM {#llvm-backend}

Ubicado en `verum_codegen::llvm`. Organizado por responsabilidad:
reducción de instrucciones (`instruction.rs`), traducción de VBC
(`vbc_lowering.rs`), auxiliares de tiempo de ejecución (`runtime.rs`),
trampolines FFI (`ffi.rs`), mapeo de intrínsecos tensoriales / SIMD
(`tensor_ir.rs`, `simd.rs`), IR específica de plataforma
(`platform_ir.rs`) y selección por tripleta objetivo (`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` recorre funciones VBC y emite LLVM IR:

- **Valores**: se convierten en registros SSA.
- **Flujo de control**: se mapea a bloques básicos de LLVM + `br` /
  `br-cond`.
- **Llamadas a funciones**: se mapean a `call` / `invoke` (esta última
  para contextos que propagan excepciones).
- **Comprobaciones CBGR**: se reducen a una secuencia
  carga-comparación-salto, luego optimizada por las pasadas de LLVM.
- **Códigos de operación cúbicos**: se reducen a identidad / noop
  (borrado de pruebas).

### Almacenamiento de resultados de llamadas con arreglos {#storage-of-array-call-results}

Un tipo de resultado de tamaño fijo `[T; N]` especifica su tipo de
elemento y longitud. El valor retornado puede utilizar almacenamiento de
lista o almacenamiento numérico empaquetado, según el productor
seleccionado. Tanto las vinculaciones de llamada inferidas como las
tipadas explícitamente preservan esta distinción: la firma por sí sola no
selecciona una carga empaquetada ni copia el resultado en un búfer
contiguo.

La reducción nativa examina el cuerpo ejecutable final seleccionado para
la llamada. Puede seguir asignaciones en línea recta compatibles y
movimientos de valor hasta el registro retornado, distinguiendo
resultados de lista y empaquetados incluso cuando dos funciones tienen
firmas de arreglo idénticas. La indexación, la asignación indexada y la
longitud utilizan la misma evidencia de almacenamiento. El indicador de
cuerpo en fuente de una declaración establece la presencia del cuerpo, no
la disposición física de su resultado.

Este análisis es conservador. Los productores desconocidos, los resultados
reenviados desde otra llamada, las rutas de retorno mixtas y la propiedad
ambigua del cuerpo seleccionado no proporcionan prueba de almacenamiento.
Los resultados de arreglo empaquetados o desconocidos en una función con
acceso genérico a elementos o longitud y flujo de control no compatible,
incluidos saltos condicionales y bucles, hacen que la compilación nativa
falle. Una función que combina un parámetro de arreglo fijo —incluida una
referencia a uno— con acceso genérico a elementos o longitud también se
rechaza hasta que se establezca el almacenamiento de su argumento. Estos
rechazos informan `Unproven native array storage`; no pueden sustituirse
por un stub exitoso de resultado cero.

La implementación reside en
`crates/verum_vbc/src/codegen/statements.rs` y
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Los controles de código fuente y bytecode decodificado cubren
vinculaciones de resultado inferidas y explícitas de tipo Byte, UInt32 y
Float tanto para productores de lista como empaquetados, incluyendo
indexación, mutación y longitud. Las comprobaciones ordinarias del
intérprete también cubren la
[conversión de endianness](/es/docs/stdlib/intrinsics#byte-conversion-limitations)
y una
[entrada de respuesta conocida de SHA-256](/es/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Estos resultados no establecen conversiones generales en frontera de
llamada ni un ejecutable AOT desplegado. Retornar un arreglo empaquetado
como una lista extensible sigue siendo una
[conversión separada con sus propios límites](/es/docs/language/types#returning-an-array-as-a-list).

### Soporte en tiempo de ejecución {#runtime-support}

`runtime.rs` genera:
- Funciones auxiliares CBGR (ruta rápida expandida en línea; ruta lenta
  emitida como auxiliares IR en el mismo módulo).
- `Heap.new(value)` utiliza el asignador de montículo. Sus auxiliares de
  asignación del sistema operativo son `verum_os_alloc` y `verum_os_free`.
  Ambos son emitidos por `platform_ir.rs` contra `mmap` / `munmap` en
  Unix y `VirtualAlloc` / `VirtualFree` en Windows. Estos auxiliares
  implementan la frontera del asignador con el sistema operativo; no
  establecen el conjunto de dependencias del ejecutable completo — véase
  **[arquitectura sin libc](/es/docs/architecture/no-libc-architecture)**.
- Primitivas de pila de contextos (empujar, desapilar, consultar).
- Maquinaria de pánico y desenrollado (*unwind*).

### Trampolines FFI {#ffi-trampolines}

`ffi.rs` emite trampolines para funciones `extern "C"`:
- Serialización de argumentos (tipos de Verum ↔ tipos de C).
- Gestión de valores de retorno.
- Conversión de excepciones (errno / códigos de retorno de C → `Result`
  de Verum).
- Resguardo CBGR de punteros salientes (envueltos como `&unsafe T`).

### Tensor y SIMD {#tensor-and-simd}

`tensor_ir.rs` y `simd.rs` mapean códigos de operación tensoriales y SIMD
a intrínsecos de plataforma — SSE / AVX / AVX-512 en x86_64, NEON en
aarch64, alternativas escalares en otros destinos. Las operaciones
tensoriales que tienen una forma intrínseca fusionada en el destino
(atención flash, normalización de capa, …) se mantienen como una sola
operación hasta el final para poder emitir los intrínsecos del fabricante
directamente en lugar de reconstruirlos a partir de `linalg` primitivo.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` emite IR del lenguaje de sombreado Metal para funciones
`@kernel`.

### Ensamblador en línea {#inline-assembly}

`asm.rs` da soporte a `@llvm_only unsafe asm!(...)` para kernels y
controladores. La disposición de campos de bits se gestiona mediante
`bitfield.rs` para E/S mapeada en memoria.

## Backend MLIR {#mlir-backend}

Ubicado en `verum_codegen::mlir`. Gestiona la ruta de GPU (funciones
`@device(gpu)` y kernels tensoriales). El backend LLVM se encarga de AOT
en CPU; MLIR es responsable de la familia de destinos de GPU.

MLIR se invoca **únicamente en tiempo de compilación AOT**. No existe
compilación *just-in-time* en Verum — los kernels de GPU se compilan a
su IR de destino (PTX, HSACO, SPIR-V, Metal AIR) durante `verum build` y
se incrustan en el ejecutable final. El entorno de ejecución busca un
kernel por su ID y lo lanza; nunca invoca a MLIR.

### Pila de dialectos {#dialect-stack}

VBC se reduce progresivamente a través de una escalera fija de dialectos:

```mermaid
flowchart TD
    VBC[["Códigos de operación VBC tensor / SIMD"]]
    VT["verum.tensor<br/><i>personalizado · preserva la semántica de Verum</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

Las pasadas en `passes/` dirigen cada paso de reducción. Los dialectos
estándar (`arith`, `cf`, `math`, `memref`) gestionan la fontanería;
`verum.tensor` mantiene viva la información de forma de alto nivel el
tiempo suficiente para que se ejecuten las pasadas de fusión antes de
descender a `linalg`.

### Mapeo VBC → dialectos (selección) {#vbc-dialect-mapping-selected}

| Código de operación VBC | `verum.tensor` | `linalg` | Reducción de destino |
|-------------------------|----------------|----------|----------------------|
| `TENSOR_MATMUL` (0xE8) | `verum.matmul` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TENSOR_CONV` (0xEA) | `verum.conv2d` | `linalg.conv_2d_nhwc` | GEMM implícita |
| `TENSOR_SOFTMAX` (0xF4) | `verum.softmax` | `scf.for` + `arith` | softmax en línea |
| `TENSOR_LAYERNORM` (0xF5) | `verum.layer_norm` | personalizado | kernel fusionado |
| `TENSOR_BATCHNORM` (0xF6) | `verum.batch_norm` | personalizado | kernel fusionado |
| `TENSOR_EINSUM` (0xEC) | `verum.einsum` | `linalg.generic` | específico del destino |
| `TENSOR_FLASH_ATTENTION` (0xFC) | `verum.attention` | — | intrínseco |

La atención flash permanece como una única operación hasta llegar al
destino — la reducción emite intrínsecos del fabricante directamente en
lugar de reconstruir el patrón desde `linalg`.

### Destinos de GPU {#gpu-targets}

Cuatro backends comparten la tubería MLIR. El mapeo canónico es la
enumeración `GpuTarget` en
`crates/verum_codegen/src/mlir/vbc_lowering.rs` — cada fila siguiente
es una proyección directa de sus accesores `target_triple()` /
`dialect()` / `memory_space()`:

| Destino | Tripleta objetivo de MLIR | Dialecto primario | Espacio de memoria memref |
|---------|---------------------------|-------------------|:-------------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1 (global de dispositivo)  |
| ROCm (AMD)                  | `amdgcn-amd-amdhsa`       | `rocdl`         | 1 (global de dispositivo)  |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0 (compartido con anfitrión) |
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0 (compartido con anfitrión) |

Dos particiones naturales sobre la superficie de `GpuTarget`:

* **Memoria global de dispositivo** (`memory_space == 1`): CUDA + ROCm.
  Estos destinos cuentan con un espacio de direcciones de dispositivo
  separado; los atributos de `memref` fijan las asignaciones en la
  memoria global del dispositivo.
* **Memoria compartida con el anfitrión** (`memory_space == 0`): Vulkan
  + Metal. El espacio de direcciones 0 es el predeterminado; el modelo
  compartido con el anfitrión permite que CPU y GPU accedan a la misma
  asignación sin una copia explícita. Una clasificación errónea en este
  eje compila silenciosamente de forma incorrecta los atributos de
  `memref` — fijado por la prueba
  `meta_pin_gpu_target_round_trip_unique_and_classification` en el crate
  de reducción.

Los tamaños de tesela de `matmul` se eligen en cada lanzamiento mediante
la pasada MLIR `gpu.lower-matmul-tile` en función de la capacidad
detectada del dispositivo en lugar de declararse estáticamente por
destino — los números varían según la versión SM de CUDA, la variante
CDNA de ROCm, el controlador de Vulkan y la familia de GPU Metal, y no
son enumerables como una tabla de una sola fila por destino.

### Compilación AOT {#aot-compilation}

`aot/` ejecuta la tubería completa de pasadas y emite un archivo objeto
enlazado junto con el código de anfitrión producido por LLVM. Cada
kernel de GPU en un binario de Verum se produce de esta manera — durante
`verum build`, nunca en tiempo de ejecución. La salida es un binario
específico del destino (PTX, HSACO, SPIR-V o Metal AIR) incrustado en el
ejecutable y cargado por el entorno de ejecución en el primer
lanzamiento del kernel.

### Almacenamiento en caché {#caching}

Los binarios de kernels compilados se almacenan en caché indexados por
`(vbc_fingerprint, target, opt_level)`, de modo que una recompilación
incremental solo vuelve a procesar los kernels cuyo VBC cambió
realmente. Los tiempos de primera compilación varían según el destino
(~50 ms por kernel para NVPTX en hardware moderno), pero se pagan una
sola vez por edición, no por ejecución del programa.

### Por qué JIT no es un nivel de ejecución de producción {#why-jit-is-not-a-production-execution-tier}

Los dos niveles de ejecución de **producción** de Verum son el
intérprete de VBC (Nivel 0) y el binario nativo compilado en AOT (Nivel
1). Existe un JIT respaldado por `ExecutionEngine` de MLIR como el
**modo experimental `CompilationMode::MlirJit`** (véase
`pipeline.rs::CompilationMode` + `pipeline/mlir.rs::JitEngine`) — su
caso de uso principal es la recarga en caliente durante el desarrollo
interactivo y la recompilación incremental, *no* la distribución de
código en producción.

Las razones para mantener JIT fuera de la lista de niveles de
producción son:

  * El intérprete ya arranca en milisegundos y maneja el conjunto
    completo de instrucciones VBC (incluidos los códigos de operación
    cúbicos, de HoTT y de diferenciación automática que un JIT tendría
    que recompilar cada vez que cambia el comprobador de tipos).
  * La ruta AOT produce código nativo que iguala o supera el rendimiento
    pico de un JIT una vez precalentado — no hay calentamiento que
    evitar porque el intérprete cubre el rol de ejecución sin paso AOT
    previo.
  * Promover JIT a un tercer nivel de producción duplicaría la superficie
    combinatoria del backend (intérprete × JIT × AOT, cada uno con sus
    propias reducciones por niveles de CBGR) sin cubrir un caso de uso
    que los dos existentes no atiendan ya.

La infraestructura JIT conservada bajo
`crates/verum_codegen/src/mlir/jit/` (motor, recarga en caliente,
incremental, REPL, resolvedor de símbolos) solo es accesible
seleccionando explícitamente el modo de compilación experimental
`MlirJit`; los flujos canónicos `verum run` / `verum build` pasan por
Intérprete / AOT respectivamente.

### Binarios de GPU {#gpu-binaries}

`gpu_binary.rs` ensambla archivos `.metallib` de Metal, módulos SPIR-V o
bloques PTX / HSACO a partir de kernels reducidos por MLIR y los
incrusta en el ejecutable final mediante la sección `__TEXT,__const` del
enlazador (macOS) o una sección dedicada `.rodata.verum_gpu` (Linux /
Windows). El entorno de ejecución los busca por ID de kernel en el
momento del lanzamiento; la ruta de lanzamiento no depende de un contexto
MLIR activo.

## Reducción de diferenciación automática {#autodiff-lowering}

La diferenciación automática tiene rutas separadas para el compilador y
el intérprete. La
[fase `@differentiable`](/es/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
del compilador construye declaraciones de derivadas a partir del AST
fuente. El registro escalar del intérprete está implementado en
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
donde la aritmética ejecutada aporta operaciones a una cinta de
gradientes.

Ciertos métodos numéricos seleccionados en fuente utilizan llamadas
ordinarias del intérprete, preservando las conexiones de gradiente para
las
[rutas admitidas de receptor y argumentos escalares](/es/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Esto es independiente de la reducción a GPU mediante MLIR. La
compilación AOT en CPU, los gradientes tensoriales y la diferenciación de
kernels de GPU requieren su propia validación; los controles del
intérprete escalar no establecen soporte de fusión ni de gradientes
nativos.

## Enlazado {#linking}

`link.rs` dirige el envoltorio integrado de LLD (`verum_llvm_sys::lld`)
y define la configuración de enlazado **sin libc** (*no-libc*) para cada
plataforma. Los límites de tiempo de ejecución requeridos para los
binarios AOT generados son:

- **Linux**: `lld` (variante ELF). Sin libc, sin libm, sin libpthread —
  las operaciones en tiempo de ejecución deben usar llamadas al sistema
  directas.
- **macOS**: `lld` (variante Mach-O) enlazando únicamente
  `libSystem.B.dylib`, el límite de sistema soportado por Apple.
- **Windows**: `lld-link` enlazando únicamente `ntdll.dll` +
  `kernel32.dll` — sin MSVC CRT, sin UCRT.
- **FreeBSD**: `lld` (variante ELF) con llamadas al sistema directas.
- **Compilación cruzada**: cada decisión de generación de código por
  plataforma lee la tripleta **objetivo**, nunca el `cfg(target_os)` del
  anfitrión — véase
  [arquitectura sin libc](/es/docs/architecture/no-libc-architecture)
  para lo que esto garantiza y lo que sigue abierto. `verum` **no**
  empaqueta sysroots ni enlazadores cruzados; el enlazado final necesita
  la cadena de herramientas propia del destino, instalada por separado.

El respaldo del controlador del compilador aún no habilita por defecto
la configuración completa sin libc. Algunas operaciones generadas en
tiempo de ejecución también conservan llamadas a libc. Audite el
ejecutable AOT final; la presencia de `NoLibcConfig` no es prueba de que
cada enlace cumpla. La CLI del anfitrión y el intérprete pueden utilizar
libc bajo su requisito separado de compatibilidad en destinos limpios.

Opciones de LTO:
- `thin` (por defecto): rápido, buena expansión en línea.
- `full`: más lento, máxima optimización entre módulos.

Véase
**[arquitectura sin libc](/es/docs/architecture/no-libc-architecture)**
para el conjunto completo de reglas y el procedimiento de auditoría de
enlazado por plataforma (`readelf` / `otool` / `dumpbin`).

## Información de depuración {#debug-information}

- **DWARF** en Linux / macOS.
- **PDB** en Windows.
- Depuración a nivel de código fuente: variables, tipos, expresiones.
- **Conciencia del encabezado CBGR**: los depuradores pueden imprimir de
  forma legible la generación y la época.

## Disposición de artefactos {#artefact-layout}

```
target/
├── debug/
│   ├── <name>         (ejecutable o .cog)
│   ├── <name>.vbc     (bytecode, siempre emitido)
│   └── <name>.dwarf
└── release/
    └── <name>         (con LTO, sin símbolos)
```

`.cog` es un artefacto de biblioteca: VBC + metadatos + certificados de
prueba opcionales.

## Véase también {#see-also}

- **[Bytecode VBC](/es/docs/architecture/vbc-bytecode)** — la entrada
  para la generación de código.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — cuándo
  se ejecuta cada backend.
- **[Lenguaje → FFI](/es/docs/language/ffi)** — frontera FFI orientada
  al usuario.
