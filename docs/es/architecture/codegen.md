---
sidebar_position: 6
title: Generación de código
description: "Documentación de Verum: Generación de código."
locale: "es"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/es/docs/architecture/codegen"
---

# Generación de código {#code-generation}

`verum_codegen` traduce código de bytes VBC (Verum Bytecode) a código máquina
nativo mediante dos backends AOT: **LLVM** para compilación anticipada en CPU
(Nivel 1), y **MLIR** para la ruta de GPU (funciones `@device(gpu)` y kernels
de tensores). Los dos **niveles de ejecución de producción** de Verum son el
intérprete VBC de Nivel 0 y los binarios nativos compilados AOT de Nivel 1.
Existen modos JIT experimentales (`CompilationMode::Jit` mediante
`ExecutionEngine` de LLVM y `CompilationMode::MlirJit` mediante
`ExecutionEngine` de MLIR) para desarrollo interactivo y recarga en caliente,
no para distribuir ejecutables de producción.

## Inicio rápido {#quick-start}

Ejecuta un bucle numérico puro que se reduce de forma idéntica desde VBC a través del intérprete de Nivel 0 y del backend LLVM de Nivel 1:

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## Backend LLVM {#llvm-backend}

Ubicado en `verum_codegen::llvm`. Organizado por responsabilidad: reducción de
instrucciones (`instruction.rs` e `instruction/`), traducción de VBC
(`vbc_lowering.rs`), enlaces de intrínsecos propios de emisión
(`native_intrinsic.rs`), auxiliares IR en tiempo de ejecución (`runtime.rs`),
trampolines FFI (`ffi.rs`), mapeo de intrínsecos tensoriales / SIMD
(`tensor_ir.rs`, `simd.rs`), IR específico de plataforma (`platform_ir.rs`),
registro de llamadas al sistema (`syscall_registry.rs`) y selección por triple
de destino (`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` recorre funciones VBC y emite LLVM IR:

- **Los valores** se convierten en registros SSA.
- **El flujo de control** se mapea a bloques básicos LLVM + `br` / `br-cond`.
- **Las llamadas a función** se mapean a `call` / `invoke` (este último para
  contextos con propagación de excepciones).
- **Las comprobaciones CBGR** se reducen a una secuencia de
  carga-comparación-salto contra `header.generation` en `[ptr - 24]`,
  optimizada después por las pasadas de LLVM.
- **Los códigos de operación cúbicos** se reducen a identidad / noop (borrado
  de pruebas).

### Reducción de intrínsecos VBC y módulos `.ll` de LLVM {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum aplica una frontera de código fuente estricta en todos los niveles de
ejecución: **cero adaptadores C/C++ escritos por el proyecto o capas intermedias
C compiladas** implementan primitivas del lenguaje Verum o de su biblioteca
estándar.

- El registro de intrínsecos VBC (`crates/verum_vbc/src/intrinsics/`) posee la
  identidad canónica de cada primitiva.
- El intérprete de Nivel 0 ejecuta cada primitiva directamente mediante su
  manejador de despacho VBC.
- El backend LLVM de Nivel 1 reduce cada operación VBC directamente a
  instrucciones de destino, LLVM IR construido programáticamente o módulos
  intrínsecos LLVM IR (`.ll`) integrados.
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`) vincula cada identidad intrínseca canónica
  a su cuerpo nativo emitido, garantizando coincidencia exacta de ABI de
  función LLVM y unicidad de propietario.

Las rutinas de tiempo de ejecución de bajo nivel complejas que se benefician de
IR escrito a mano residen como módulos LLVM IR integrados bajo
`crates/verum_codegen/src/llvm/` y se enlazan directamente en el módulo de
reducción:

| Módulo `.ll` de LLVM | Propósito | Módulo cargador |
|----------------------|-----------|-----------------|
| `context_slots.ll` | Búsqueda de ranuras de contexto VBC en tiempo de ejecución y enlaces de marco | `platform_ir.rs` |
| `float_math.ll` | Intrínsecos matemáticos de punto flotante | `instruction/float_math.rs` |
| `x25519.ll` | Aritmética escalar de curva elíptica X25519 | `instruction/x25519.rs` |
| `linux_signal.ll` | Enlace del manejador de vigilancia de señales del núcleo Linux (llamadas al sistema directas, contador atómico) | `linux_signal.rs` |
| `static_initialization.ll` | Coordinación de inicialización única para variables estáticas de módulo | `static_initialization.rs` |
| `recording_guards.ll` | Guardas de registro de gradientes de diferenciación automática | `recording_guards.rs` |
| `dense_hessian.ll` | Auxiliares de hessiano denso para diferenciación automática | `dense_hessian.rs` |
| `reverse_tape.ll` | Registro en cinta de diferenciación automática en modo inverso escalar y reproducción VJP | `dense_hessian.rs` |

Véase **[Contratos de intrínsecos y ABI](/es/docs/architecture/intrinsic-and-abi-contracts)**
para conocer la autoridad completa de despacho de intrínsecos, las reglas de
portador de referencia devuelta y los contratos de búfer de bytes FFI.

### Selección por triple de destino (contrato de compilación cruzada) {#target-triple-gating-cross-compilation-contract}

Toda decisión por plataforma en la emisión de LLVM IR — números de llamadas al
sistema, disposición de `sockaddr`, nombres de función errno, constantes de
opciones de socket, reducción nativa de futex y umbrales de plausibilidad de
puntero de montículo — lee `module.get_triple()` (el triple de **destino**),
**nunca** directivas `#[cfg(target_os = "...")]` del anfitrión de compilación.
Las selecciones `cfg` del anfitrión quedan fijadas cuando se compila el propio
`verum_codegen` y compilan erróneamente de forma silenciosa las compilaciones
cruzadas (por ejemplo, emitiendo llamadas a `libSystem` de Darwin en un binario
Linux o instrucciones `syscall` de Linux en un binario de macOS).

La API canónica de inspección reside en
`crates/verum_codegen/src/llvm/target_triple.rs`:

- **Predicados sobre módulo LLVM** (leen `module.get_triple()`):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex` y `heap_floor`.
- **Predicados sobre cadena de triple sin procesar** (para configuración previa
  del enlazador y del controlador de compilación): `triple_str_is_linux`,
  `triple_str_is_darwin`, `triple_str_is_windows`, `triple_str_is_freebsd`,
  `triple_str_is_bsd` y `triple_str_os_family`.

### Almacenamiento de resultados de llamada de tipo arreglo {#storage-of-array-call-results}

Un tipo de resultado de tamaño fijo `[T; N]` especifica su tipo de elemento y
longitud. El valor devuelto puede usar almacenamiento de lista o almacenamiento
numérico empaquetado, según el productor seleccionado. Tanto los enlaces de
llamada inferidos como los tipados explícitamente preservan esta distinción: la
firma por sí sola no selecciona una carga empaquetada ni copia el resultado a un
búfer contiguo.

La reducción nativa examina el cuerpo ejecutable final seleccionado para la
llamada. Puede seguir asignaciones en línea recta soportadas y movimientos de
valor hasta el registro devuelto, distinguiendo resultados de lista y
empaquetados incluso cuando dos funciones tienen firmas de arreglo idénticas.
La indexación, la asignación indexada y la longitud utilizan la misma evidencia
de almacenamiento. Una bandera de cuerpo fuente en una declaración establece la
presencia de cuerpo, no su disposición física de resultado.

Este análisis es conservador. Los productores desconocidos, los resultados
reenviados desde otra llamada, las rutas de retorno mixtas y la propiedad
ambigua del cuerpo seleccionado no proporcionan prueba de almacenamiento. Los
resultados de arreglo empaquetados o desconocidos en una función con acceso
genérico a elementos o longitud y flujo de control no soportado, incluidos
saltos condicionales y bucles, hacen que la compilación nativa falle. Una
función que combina un parámetro de arreglo fijo, incluida una referencia a uno,
con acceso genérico a elementos o longitud también se rechaza hasta que se
establezca el almacenamiento de su argumento. Estos rechazos informan
`Unproven native array storage`; no pueden sustituirse por un código auxiliar
exitoso de resultado cero.

La implementación reside en
`crates/verum_vbc/src/codegen/statements.rs` y
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Los controles de código fuente y código de bytes decodificado cubren enlaces de
resultado inferidos y explícitos de `Byte`, `UInt32` y `Float` tanto para
productores de lista como empaquetados, incluyendo indexación, mutación y
longitud. Las comprobaciones ordinarias del intérprete también cubren la
[conversión de endianness](/es/docs/stdlib/intrinsics#byte-conversion-limitations)
y una [entrada conocida de SHA-256](/es/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Estos resultados no establecen conversiones generales en la frontera de llamada
ni un ejecutable AOT desplegado. Devolver un arreglo empaquetado como una lista
extensible sigue siendo una
[conversión separada con sus propios límites](/es/docs/language/types#returning-an-array-as-a-list).

### Soporte en tiempo de ejecución {#runtime-support}

`runtime.rs` genera:
- Funciones auxiliares CBGR (ruta rápida codificada en línea; ruta lenta emitida
  como auxiliares IR en el mismo módulo).
- `Heap.new(value)` utiliza el asignador de montículo. Sus auxiliares de
  asignación del sistema operativo son `verum_os_alloc` y `verum_os_free`.
  Ambos son emitidos por `platform_ir.rs` sobre `mmap` / `munmap` en Unix y
  `VirtualAlloc` / `VirtualFree` en Windows. Estos auxiliares implementan la
  frontera del asignador con el sistema operativo; no establecen el conjunto de
  dependencias del ejecutable completo — véase
  **[arquitectura sin libc](/es/docs/architecture/no-libc-architecture)**.
- Primitivas de pila de contextos (empuje, desapilado, búsqueda).
- Maquinaria de pánico y desenrollado de pila.

### Trampolines FFI {#ffi-trampolines}

`ffi.rs` emite trampolines para funciones `extern "C"`:
- Serialización de argumentos (tipos Verum ↔ tipos C).
- Manejo de valores de retorno.
- Conversión de excepciones (errno / códigos de retorno C → `Result` de Verum).
- Protección CBGR de punteros salientes (envueltos como `&unsafe T`).

### Tensores y SIMD {#tensor-and-simd}

`tensor_ir.rs` y `simd.rs` mapean códigos de operación de tensores y SIMD a LLVM
IR e intrínsecos de plataforma — SSE / AVX / AVX-512 en x86_64, NEON en aarch64
y alternativas escalares en otros destinos. Las operaciones tensoriales con una
forma fusionada de destino (flash attention, layer norm, RMS norm, …) permanecen
como una única operación VBC en todo el recorrido para que los intrínsecos de
destino puedan emitirse directamente en lugar de reconstruirse a partir de
bucles primitivos.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` emite IR de lenguaje de sombreado Metal para funciones `@kernel`.

### Ensamblador en línea {#inline-assembly}

`asm.rs` reduce el atributo `@asm(...)` y las llamadas a ensamblador en línea de
Verum directamente a ensamblador en línea LLVM para kernels y controladores, con
plantillas de instrucción específicas de destino emparejadas con
`@cfg(target_arch = ...)` y `@llvm_only(...)`:

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

La disposición de campos de bits se gestiona mediante `bitfield.rs` para E/S
mapeada en memoria, junto con `mmio.rs` e `interrupt.rs`.

## Backend MLIR {#mlir-backend}

Ubicado en `verum_codegen::mlir`. Gestiona la ruta de GPU (funciones
`@device(gpu)` y kernels tensoriales). El backend LLVM se encarga de AOT en CPU;
MLIR es el responsable de la familia de destinos GPU.

En compilaciones AOT de producción (`verum build`), MLIR se ejecuta
estrictamente de forma anticipada — los kernels de GPU se compilan a su IR de
destino (PTX, HSACO, SPIR-V o Metal AIR) y se integran en el ejecutable final.
El tiempo de ejecución busca un kernel por su ID y lo lanza sin invocar a MLIR.

### Pila de dialectos {#dialect-stack}

VBC desciende progresivamente por una escalera fija de dialectos:

```mermaid
flowchart TD
    VBC[["Códigos de operación VBC TensorExtended / GPU"]]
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

Las pasadas en `passes/` impulsan cada etapa de reducción. Los dialectos
estándar (`arith`, `cf`, `math`, `memref`) manejan la infraestructura básica;
`verum.tensor` mantiene viva la información de forma de alto nivel el tiempo
suficiente para que se ejecuten las pasadas de fusión antes de descender a
`linalg`.

### Mapeo VBC → dialectos (selección) {#vbc-dialect-mapping-selected}

Todas las operaciones tensoriales fluyen a través del código de operación
primario `TensorExtended` (`0xFC`), despachando sobre un segundo byte
`TensorSubOpcode` definido en `crates/verum_vbc/src/instruction.rs`. Las
operaciones de desbordamiento en `TensorExtSubOpcode` usan el byte de escape
reservado `TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` en un sobre con prefijo de longitud
(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`, mostrado
abajo mediante el prefijo de código de operación `0xFC 0xFF <ext_sub_op>`):

| Subcódigo VBC (`TensorExtended`, `0xFC`) | Codificación | Operación `verum.tensor` / MLIR | Reducción de destino |
|------------------------------------------|--------------|---------------------------------|----------------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | GEMM implícita |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | MMA / WMMA por lotes |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | contracción específica de destino |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | softmax en línea |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | personalizada | kernel fusionado |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | personalizada | kernel fusionado |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | personalizada | kernel fusionado |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | intrínseco de proveedor |

Flash attention (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`) permanece
como una única operación `verum.tensor.flash_attention` hasta el destino — la
reducción emite intrínsecos del proveedor directamente en lugar de reconstruir
el patrón desde `linalg`.

### Destinos de GPU {#gpu-targets}

Cuatro backends comparten la canalización MLIR. El mapeo canónico es el
enumerado `GpuTarget` en `crates/verum_codegen/src/mlir/vbc_lowering.rs` —
cada fila siguiente es una proyección directa de los accesores
`target_triple()` / `dialect()` / `memory_space()` de ese enumerado:

| Destino | Triple de destino MLIR    | Dialecto primario | Espacio de memoria memref |
|---------|---------------------------|-------------------|:-------------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`            | 1 (global de dispositivo) |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`           | 1 (global de dispositivo) |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`           | 0 (compartido con anfitrión) |
| Metal (Apple)               | `air64-apple-macos`       | `metal`           | 0 (compartido con anfitrión) |

Dos particiones naturales sobre la superficie de `GpuTarget`:

* **Memoria global de dispositivo** (`memory_space == 1`): CUDA + ROCm.
  Estos destinos portan un espacio de direcciones de dispositivo separado; los
  atributos memref fijan las asignaciones en memoria global de dispositivo.
* **Memoria compartida con anfitrión** (`memory_space == 0`): Vulkan + Metal.
  El espacio de direcciones 0 es el predeterminado; el modelo compartido con el
  anfitrión permite que CPU y GPU accedan a la misma asignación sin una copia
  explícita. Una clasificación incorrecta en este eje compila erróneamente de
  forma silenciosa los atributos memref — fijado por la prueba
  `meta_pin_gpu_target_round_trip_unique_and_classification` en
  `crates/verum_codegen/src/mlir/vbc_lowering.rs`.

Los tamaños de mosaico de matmul se seleccionan durante la reducción a GPU en
MLIR según la capacidad detectada del dispositivo en lugar de declararse
estáticamente por destino — los números varían según la versión SM de CUDA, la
variante CDNA de ROCm, el controlador de Vulkan y la familia de GPU Metal, y no
son enumerables como una tabla de una sola fila por destino.

### Compilación AOT {#aot-compilation}

`aot/` ejecuta la canalización completa de pasadas y emite un archivo objeto
enlazado junto con el código de anfitrión producido por LLVM. Cada kernel de
GPU en un binario de producción de Verum se produce de esta manera — durante
`verum build`, nunca en tiempo de ejecución. La salida es un binario específico
de destino (PTX, HSACO, SPIR-V o Metal AIR) integrado en el ejecutable y
cargado por el tiempo de ejecución en el primer lanzamiento del kernel.

### Almacenamiento en caché {#caching}

Los binarios de kernel compilados se almacenan en caché con clave
`(vbc_fingerprint, target, opt_level)` para que una recompilación incremental
toque solo los kernels cuyo VBC realmente cambió. El costo de compilación de la
primera compilación del kernel se paga una vez por edición, no por ejecución
del programa.

### Por qué JIT no es un nivel de ejecución de producción {#why-jit-is-not-a-production-execution-tier}

Los dos niveles de ejecución de **producción** de Verum son el intérprete VBC
de Nivel 0 y el binario nativo compilado AOT de Nivel 1. Existen modos JIT
experimentales en el compilador — `CompilationMode::Jit`
(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`) usando
`ExecutionEngine` de LLVM y `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) usando `ExecutionEngine` de MLIR —
pensados para recarga interactiva en caliente y desarrollo incremental, *no*
para distribuir código de producción.

El razonamiento para mantener JIT fuera de la lista de niveles de producción:

* El intérprete de Nivel 0 ya arranca en milisegundos y maneja el conjunto
  completo de instrucciones VBC (incluidos códigos de operación cúbicos, HoTT
  y de diferenciación automática).
* La ruta AOT de Nivel 1 produce código nativo con optimización completa de
  LLVM y cero latencia de calentamiento.
* Promover JIT a un tercer nivel de producción ampliaría la matriz de
  verificación de backends (intérprete × JIT × AOT, cada uno con sus propias
  reducciones de nivel CBGR) sin atender una carga de trabajo de producción que
  los dos niveles existentes no cubran ya.

Los puntos de entrada JIT experimentales son alcanzables solo al seleccionar
explícitamente `CompilationMode::Jit` o `CompilationMode::MlirJit`; los flujos
canónicos `verum run` y `verum build` pasan respectivamente por el intérprete
de Nivel 0 y el backend AOT de Nivel 1.

### Binarios de GPU {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` proporciona utilidades de
inspección y verificación de MLIR (`GpuBinary`, `gpu_binaries`,
`outlined_modules`, `verify_emission`) sobre los atributos `gpu.binary` y
`#gpu.object` emitidos por la canalización de reducción a GPU, comprobando los
módulos de dispositivo extraídos antes del enlazado nativo.

## Reducción de diferenciación automática {#autodiff-lowering}

La diferenciación automática tiene rutas separadas en el compilador y en el
intérprete. La
[fase `@differentiable`](/es/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
del compilador construye declaraciones derivadas a partir del AST fuente. El
registro en el intérprete escalar se implementa en
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
donde la aritmética ejecutada aporta operaciones a una cinta de gradientes.

Los métodos fuente numéricos seleccionados utilizan llamadas ordinarias del
intérprete, preservando las conexiones de gradiente para las
[rutas soportadas de receptor y argumento escalar](/es/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Esto está separado de la reducción GPU en MLIR. La compilación AOT en CPU, los
gradientes tensoriales y la diferenciación de kernels GPU requieren su propia
validación; los controles del intérprete escalar no establecen fusión ni soporte
nativo de gradientes.

## Enlazado {#linking}

`link.rs` dirige el envoltorio LLD integrado en el árbol (`verum_llvm_sys::lld`)
y define la configuración de enlazado **sin libc** para cada plataforma. Las
fronteras de tiempo de ejecución AOT generadas requeridas son:

- **Linux**: `lld` (variante ELF). Sin libc, sin libm, sin libpthread — las
  operaciones de tiempo de ejecución deben usar llamadas al sistema directas.
- **macOS**: `lld` (variante Mach-O) enlazando únicamente `libSystem.B.dylib`,
  la frontera del sistema soportada por Apple.
- **Windows**: `lld-link` enlazando únicamente `ntdll.dll` + `kernel32.dll` —
  sin MSVC CRT, sin UCRT.
- **FreeBSD**: `lld` (variante ELF) con llamadas al sistema directas.
- **Compilación cruzada**: toda decisión de generación de código por plataforma
  lee el triple de **destino** mediante `target_triple.rs`, nunca el
  `#[cfg(target_os)]` del anfitrión — véase
  [arquitectura sin libc](/es/docs/architecture/no-libc-architecture) para lo
  que esto garantiza y lo que sigue abierto. `verum` **no** empaqueta sysroots
  ni enlazadores cruzados; el enlazado final necesita la cadena de
  herramientas propia del destino, instalada por separado.

La alternativa del controlador de compilación aún no habilita la configuración
completa sin libc de forma predeterminada. Algunas operaciones de tiempo de
ejecución generadas también conservan llamadas a libc. Audite el ejecutable AOT
final; la presencia de `NoLibcConfig` no es prueba de que cada enlace cumpla la
norma. La CLI y el intérprete del anfitrión pueden usar libc bajo su requisito
separado de compatibilidad en destino limpio.

Opciones de LTO:
- `thin` (predeterminado): rápido, buena expansión en línea.
- `full`: más lento, máxima optimización entre módulos.

Véase **[arquitectura sin libc](/es/docs/architecture/no-libc-architecture)**
para el conjunto completo de reglas y el procedimiento de auditoría de enlazado
por plataforma (`readelf` / `otool` / `dumpbin`).

## Información de depuración {#debug-information}

- **DWARF** en Linux / macOS.
- **PDB** en Windows.
- Depuración a nivel de fuente: variables, tipos, expresiones.
- **Conocimiento de cabecera CBGR**: los depuradores pueden mostrar de forma
  legible la generación y la época.

## Disposición de artefactos {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (ejecutable nativo compilado)
├── release/
│   └── <name>         (ejecutable nativo optimizado)
└── cog-vbca/
    └── <name>.vbca    (archivo cog precompilado desde `verum cog precompile`)
```

El desensamblado textual de VBC (`<input>.vbc.txt`) es opcional mediante
`verum build --emit-vbc` en lugar de emitirse incondicionalmente en cada
compilación. Los archivos cog precompilados (`.vbca`) empaquetan código de bytes
VBC y metadatos para su reutilización entre módulos.

## Véase también {#see-also}

- **[Contratos de intrínsecos y ABI](/es/docs/architecture/intrinsic-and-abi-contracts)**
  — autoridad de despacho de intrínsecos VBC, reducción sin adaptadores C y
  contratos ABI.
- **[Código de bytes VBC](/es/docs/architecture/vbc-bytecode)** — la entrada de
  la generación de código.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — cuándo se
  ejecuta cada backend.
- **[Arquitectura sin libc](/es/docs/architecture/no-libc-architecture)** —
  fronteras de SO en AOT y auditoría de enlazado.
- **[Lenguaje → FFI](/es/docs/language/ffi)** — frontera FFI orientada al
  usuario.