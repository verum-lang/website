---
sidebar_position: 2
title: simd
description: "SIMD portable — Vec<T,N>, Mask<N>, aritmética, reducción, permutación (shuffle), gather/scatter, GPU y escaneo de bytes."
status: partial
status_detail: "core-tests/simd/bytes es stable bajo el intérprete y core-tests/simd/gpu cuenta con cobertura parcial en el intérprete para tipos de metadatos; el descenso a vectores de hardware y las pruebas nativas de almacenamiento de retorno de arreglos siguen bajo seguimiento."
locale: "es"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/es/docs/stdlib/simd"
---

# `core.simd` — SIMD portable {#core-simd-portable-simd}

Tipos de datos vectorizados con despacho por plataforma, metadatos e intrínsecos de núcleos de GPU y auxiliares portables de escaneo de bytes.

### Elegir una superficie SIMD {#choosing-a-simd-surface}

| Necesidad | Módulo | Por qué |
|---|---|---|
| Búsqueda de bytes, comprobaciones UTF-8, CRC-32C, Base64/Hex | `core.simd.bytes` | Rutinas portables a nivel de bytes con cobertura estable en el intérprete |
| Carriles vectoriales portables de ancho fijo y máscaras | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Aritmética por carril, permutaciones (*shuffles*), comparaciones y reducciones |
| Metadatos e intrínsecos de dispositivo/malla/búfer de GPU | `core.simd.gpu` | Geometría de lanzamiento de núcleos (`Grid`, `GpuBlock`) y descriptores de búfer |
| Álgebra lineal de alto nivel o tensores | [`core.math`](./math.md) (`linalg`, `tensor`) | Descomposiciones matriciales, vistas con paso y diferenciación automática |

## Inicio rápido {#quick-start}

Comience con `core.simd.bytes` para sumas de verificación portables y códecs de búfer:

```verum
mount core.simd.bytes.{crc32c, base64_encode, hex_encode};

fn main() {
    let payload = "123456789";
    assert_eq(crc32c(payload.as_bytes()), 0xE3069283_u32);

    let mut encoded: List<Byte> = List.new();
    let b64_len = base64_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    let hex_len = hex_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    assert_eq(b64_len, 4);
    assert_eq(hex_len, 4);
}
```

### Capas de anillos {#ring-layering}

| Módulo | Anillo | Dependencias | Contenido |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Ring 1 (`platform`, cohesivo)** | Solo fundamentos e intrínsecos | `SimdElement`, `Vec<T, N>`, `Mask<N>`, constantes de características de CPU y tipos de núcleo e intrínsecos de dispositivo de `core.simd.gpu`. |
| `core.simd.bytes` | **Ring 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Escaneos de bytes de alto nivel (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C y auxiliares de búfer Base64/Hex. |

:::caution{title="Soporte de ejecución"}
El intérprete construye y lee todos los carriles de un `Vec<T, N>` a través de
su arreglo fijo. Los intrínsecos de aritmética y reducción usan registros
escalares. La compilación nativa también puede detenerse al probar el almacenamiento de un
arreglo devuelto. Véanse las secciones de construcción y reducción más abajo.
:::

| Archivo | Anillo | Contenido |
|---|---|---|
| `mod.vr` | Ring 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, aritmética, reducción, comparación, permutación (*shuffle*), *gather/scatter*, constantes de características de CPU |
| `gpu.vr` | Ring 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, intrínsecos de dispositivo y memoria compartida |
| `bytes.vr` | Ring 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, auxiliares Base64/Hex |

---

## `Vec<T, N>` {#vec}

```verum
type SimdElement is protocol {
    const BITS: USize;
    const LANES_128: USize;
    const LANES_256: USize;
    const LANES_512: USize;
};

type Vec<T: SimdElement, N: meta USize> is { lanes: [T; N] };
```

### Alias (anchos de uso más frecuente) {#aliases-most-commonly-used-widths}

```verum
// 128 bits
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256 bits — mismos tipos de elemento, el doble de carriles
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512 bits
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Construcción {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // difunde un escalar
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

El arreglo de carriles es privado. `from_array` recibe exactamente `N` elementos de tipo
`T`, y `to_array` consume el vector. `splat` evalúa su argumento
una sola vez y lo difunde a todas las `N` posiciones. Por ejemplo, el intérprete
preserva el bit de signo del cero negativo binary32 en cada uno de los cuatro carriles.

```verum
mount core.simd.{Vec, Vec4f};
mount core.intrinsics.float.{f32_from_bits, f32_to_bits};

fn main() {
    let bits = 2147483648_u32;
    let v: Vec4f = Vec4f.splat(f32_from_bits(bits));
    let lanes = v.to_array();
    for i in 0..4 { assert(f32_to_bits(lanes[i]) == bits); }
}
```

### Aritmética {#arithmetic}

Requiere `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, un único redondeo
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Reducción {#reduction}

Requiere `T: SimdElement + Numeric`:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::warning{title="Aritmética y reducciones de múltiples carriles"}
La reducción escalar de un vector de cuatro carriles que contiene `10.0f32`,
`20.0f32`, `30.0f32` y `40.0f32` no produce el valor requerido
`100.0f32`. Sumar difusiones de cuatro carriles de `3.0f32` y `4.0f32` puede
fallar una comprobación de almacenamiento tipado al leer el resultado. Para código en el intérprete
que necesite una suma, consume la entrada con `to_array()` y acumula los
elementos explícitamente.

En macOS, el backend nativo puede descender la operación de difusión de arreglo fijo.
Un programa que luego lea un arreglo devuelto a través de la API pública de vectores puede
detenerse durante el descenso nativo con `UnprovenArrayStorage`.
:::

### Comparación → `Mask<N>` {#comparison-maskn}

Requiere `T: SimdElement + Ord`:

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Operaciones condicionales mediante máscaras {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Permutación (*shuffle / permute*) {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### *Gather / scatter* {#gather-scatter}

```verum
Vec<T, N>.gather(base: *const T, indices: Vec<Int32, N>) -> Vec<T, N>
v.scatter(base: *mut T, indices: Vec<Int32, N>)
Vec<T, N>.masked_gather(base: *const T, indices: Vec<Int32, N>, mask: Mask<N>, default: Vec<T, N>) -> Vec<T, N>
v.masked_scatter(base: *mut T, indices: Vec<Int32, N>, mask: Mask<N>)
```

---

## `Mask<N>` {#mask}

```verum
type Mask<N: meta USize> is { lanes: [Bool; N] };

// Alias
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| Operación de máscara | Comportamiento |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Todos los `N` carriles activos (`true`) |
| `Mask<N>.none() -> Mask<N>` | Ningún carril activo (`false`) |
| `m.count() -> USize` | Número de carriles activos |
| `m.any() -> Bool` | `true` si al menos un carril está activo |
| `m.all_active() -> Bool` | `true` si todos los carriles están activos |
| `m.and(other: Mask<N>) -> Mask<N>` | AND lógico por carril |
| `m.or(other: Mask<N>) -> Mask<N>` | OR lógico por carril |
| `m.not() -> Mask<N>` | NOT lógico por carril |

---

## Indicadores de características de CPU (constantes en tiempo de compilación) {#cpu-feature-flags-compile-time-constants}

| Constante | Tipo | Condición de destino |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Protege las rutas específicas de arquitectura con `@cfg(target_feature = "...")` (o inspecciona las constantes booleanas en tiempo de ejecución o compilación), y usa `load_unaligned` sobre rebanadas arbitrarias (usa `load_aligned` únicamente cuando el puntero satisfaga `ptr.is_aligned_to(N * T.size)`):

```verum
mount core.simd.Vec8f;

@cfg(target_feature = "avx2")
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0f32);
    let mut i = 0;
    while i + 8 <= a.len() && i + 8 <= b.len() {
        let va = Vec8f.load_unaligned(&a[i] as *const Float32);
        let vb = Vec8f.load_unaligned(&b[i] as *const Float32);
        acc = va.fma(vb, acc);
        i = i + 8;
    }
    acc.reduce_add()
}
```

El atributo `@multiversion` se analiza y se conserva en las declaraciones sin
emitir cuerpos multiversionados ni despacho CPUID en tiempo de ejecución, por lo que la función
se compila en su único cuerpo escrito. Para una compilación fijada a un conjunto de instrucciones,
usa `@target_feature` — consulta
[intrinsics → platform](/es/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Metadatos de compilación SIMT, descriptores de geometría de lanzamiento e intrínsecos
del lado del dispositivo en `core.simd.gpu` (Ring 1).

`GpuBackend` enumera **objetivos de compilación** (`Cuda | Rocm | Metal | Vulkan`),
que es intencionalmente distinto de `core.math.gpu.GPUBackend` (disponibilidad
de dispositivos, que incluye `SYCL` y `None`). `GpuDevice` y `GpuBuffer<T>`
son registros descriptores simples — `GpuDevice` **no** es una declaración `context`,
y `GpuBuffer<T>` transporta metadatos de puntero de dispositivo sin procesar sin métodos de
asignación o transferencia en el lado del anfitrión dentro de `core.simd.gpu`.

### Tipos {#types}

```verum
type GpuBackend is Cuda | Rocm | Metal | Vulkan;

type GpuDevice is {
    id: Int,
    name: Text,
    compute_capability: Int,
    memory_bytes: Int,
    max_threads_per_block: Int,
    max_shared_memory: Int,
    warp_size: Int,
};

type GpuConfig is {
    backend: GpuBackend,
    opt_level: Int,
    enable_tensor_cores: Bool,
    max_shared_memory: Int,
    default_block_size: Int,
    enable_async_copy: Bool,
    compute_capability: Int,
};

type GpuBuffer<T> is { ptr: Int, len: Int, size_bytes: Int, device_id: Int };

type TransferKind is HostToDevice | DeviceToHost | DeviceToDevice;

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` y `GpuBlock` exponen campos de coordenadas `public`; `GpuDevice`, `GpuConfig` y `GpuBuffer<T>` mantienen sus campos privados (construye `GpuConfig` mediante sus métodos factoría más abajo).

### Auxiliares de `Grid` y `GpuBlock` {#grid-gpublock-helpers}

| Constructor / Método | Signatura | Descripción |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | Malla 1D `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | Malla 2D `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | Malla 3D `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | Bloque de hilos 1D `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | Bloque de hilos 2D `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | Bloque de hilos 3D `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Devuelve `self.x * self.y * self.z` |

### Factorías de configuración {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB compartida, bloque 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (tensor cores >= SM 70, copia asíncrona >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB compartida, bloque 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB compartida, bloque 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### Intrínsecos de hilo (dentro del ámbito `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

```verum
thread_id_x() -> Int       thread_id_y() -> Int       thread_id_z() -> Int
block_id_x() -> Int        block_id_y() -> Int        block_id_z() -> Int
block_dim_x() -> Int       block_dim_y() -> Int       block_dim_z() -> Int
grid_dim_x() -> Int        grid_dim_y() -> Int        grid_dim_z() -> Int

sync_threads()             sync_warp()
warp_size() -> Int
global_thread_id() -> Int
global_thread_id_2d() -> (Int, Int)
```

### Intrínsecos de memoria compartida {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Ejemplo — definición de núcleo y configuración de lanzamiento {#example-kernel-definition-and-launch-configuration}

```verum
mount core.simd.gpu.{
    GpuConfig, Grid, GpuBlock,
    global_thread_id, sync_threads,
    shared_alloc, shared_load_f64, shared_store_f64,
};

@device(gpu)
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn plan_launch(len: Int) -> (GpuConfig, Grid, GpuBlock) {
    let cfg = GpuConfig.auto();
    let block = GpuBlock.d1(256);
    let blocks = (len + block.total_threads() - 1) / block.total_threads();
    (cfg, Grid.d1(blocks), block)
}
```

:::note{title="Memoria de dispositivo en el anfitrión y despacho de núcleos"}
`core.simd.gpu` define únicamente objetivos de compilación, geometría de lanzamiento e
intrínsecos de hilo y memoria compartida en el lado del dispositivo — no proporciona
asignación de búferes en el anfitrión (`GpuBuffer` no tiene métodos de constructor/transferencia)
ni sintaxis de lanzamiento con triple ángulo (`<<<...>>>`, que no forma parte de
`grammar/verum.ebnf`). Para intrínsecos de bajo nivel de memoria GPU, flujos y grafos en el
anfitrión, consulta [`core.intrinsics.gpu`](/es/docs/stdlib/intrinsics#gpu).
:::

---

## Primitivas de escaneo de bytes — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Los escaneos de bytes utilizan bucles escalares. Los auxiliares de suma de verificación y
codificación comparten las implementaciones portables de los módulos de suma de verificación y codificación.

Inicia `crc32c_update` con cero y pasa su resultado anterior a cada nueva llamada.
Los codificadores añaden a `out` y devuelven el número de bytes agregados. La decodificación
devuelve ese conteo en caso de éxito. Una entrada mal formada deja `out` sin cambios y
devuelve una posición de error medida en bytes. Usa Base64 estándar con relleno y
cualquier combinación de mayúsculas/minúsculas para entrada hexadecimal.

```verum
// Búsqueda de un solo byte
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Cualquiera de varios bytes
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (índice, cuál-aguja)

// Terminador de cabecera HTTP (\r\n\r\n o \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Subcadena — búsqueda escalar sobre find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Validación UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Salto de espacios en blanco / caracteres estructurales JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Codificación/decodificación Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Codificación/decodificación Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Casos de uso:

| Primitiva | Uso en frameworks |
|---|---|
| `find_byte` | Analizador de cabeceras HTTP/1.1 — encontrar `\r\n`, `:`, `;` |
| `find_any_of` | JSON — encontrar cualquier carácter estructural (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Detección de fin de cabeceras HTTP (una sola llamada) |
| `find_subslice` | Coincidencia de prefijo de enrutador, búsqueda de ruta en búfer |
| `is_valid_utf8` | Decodificación de texto en la frontera de red |
| `skip_whitespace` | Pre-pasada del analizador JSON |
| `crc32c` | Integridad de cabeceras QUIC, sumas de verificación de bloques de BD |
| `base64_encode/decode` | Autenticación HTTP Basic, JWT, transporte binario |
| `hex_encode/decode` | Visualización de resúmenes hash, formato de cable `bytea` |

## Estado de implementación {#implementation-status}

| Capa | Estado | Suite de pruebas |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — declarado con operaciones públicas de vector/máscara; el backend LLVM actualmente desciende `SimdExtended` mediante respaldo escalar de un solo carril | — |
| `core.simd.gpu` | `partial` — ADT de datos puros, factorías de configuración y declaraciones de intrínsecos de dispositivo | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Ring 2) | `stable` — escaneos de bytes escalares portables, validación UTF-8, CRC-32C, auxiliares Base64/Hex | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| Despacho en tiempo de ejecución de características de CPU `@multiversion` | No implementado — se analiza y conserva en declaraciones; se compila el único cuerpo escrito | — |

## Referencias cruzadas {#cross-references}

- **[math → tensor](/es/docs/stdlib/math)** — operaciones tensoriales construidas sobre SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/es/docs/stdlib/intrinsics)** — las funciones intrínsecas de nivel inferior.
- **[Lenguaje → atributos](/es/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
