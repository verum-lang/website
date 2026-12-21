---
sidebar_position: 2
title: simd
description: "SIMD portable — Vec<T,N>, Mask<N>, aritmética, reducción, permutación (shuffle), gather/scatter y GPU."
status: regression-only
locale: "es"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/es/docs/stdlib/simd"
---

# `core.simd` — SIMD portable {#core-simd-portable-simd}

Tipos de datos vectorizados con despacho por plataforma.

:::caution{title="Soporte de ejecución"}
El intérprete construye y lee todos los carriles de un `Vec<T, N>` a través de su arreglo fijo. Los intrínsecos de aritmética y reducción usan registros escalares. La compilación nativa también puede detenerse al probar el almacenamiento de un arreglo devuelto. Véanse las secciones de construcción y reducción más abajo.
:::

| Archivo | Contenido |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, aritmética, reducción, comparación, permutación (*shuffle*), *gather/scatter*, indicadores de CPU |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, intrínsecos de dispositivo |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, auxiliares Base64/Hex |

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

### Alias (anchos usados con mayor frecuencia) {#aliases-most-commonly-used-widths}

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
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // difusión escalar
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // alineado
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

El arreglo de carriles es privado. `from_array` recibe exactamente `N` elementos de tipo `T`, y `to_array` consume el vector. `splat` evalúa su argumento una sola vez y lo difunde a todas las `N` posiciones. Por ejemplo, el intérprete conserva el bit de signo del cero negativo binary32 en cada uno de los cuatro carriles.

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

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, redondeo único
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Reducción {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Aritmética y reducciones multicarril"}
La reducción escalar de un vector de cuatro carriles que contiene `10.0f32`, `20.0f32`, `30.0f32` y `40.0f32` no logra producir el valor requerido `100.0f32`. Sumar difusiones de cuatro carriles de `3.0f32` y `4.0f32` puede fallar una comprobación de almacenamiento tipado al leer el resultado. Para código en el intérprete que necesite una suma, consuma la entrada con `to_array()` y acumule los elementos explícitamente.

En macOS, el backend nativo puede reducir a nivel inferior la operación de difusión sobre arreglo fijo. Un programa que luego lee un arreglo devuelto a través de la API pública de vectores puede detenerse durante la reducción nativa con `UnprovenArrayStorage`.
:::

### Comparación → `Mask<N>` {#comparison-mask}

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

### Permutación / mezcla {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Gather / scatter {#gather-scatter}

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

| operación de máscara |
|---|
| `Mask<N>.all()` |
| `Mask<N>.none()` |
| `m.count() -> USize` |
| `m.any() -> Bool` |
| `m.all_active() -> Bool` |
| `m.and(other)` |
| `m.or(other)` |
| `m.not()` |


---

## Indicadores de características de CPU (constantes en tiempo de compilación) {#cpu-feature-flags-compile-time-constants}

| constante de capacidad | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Se usan con `@cfg` para compilación condicional:

```verum
@cfg(HAS_AVX2)
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0);
    for chunk in (0..a.len()).step_by(8) {
        let va = Vec8f.load_aligned(&a[chunk]);
        let vb = Vec8f.load_aligned(&b[chunk]);
        acc = va.fma(vb, acc);
    }
    acc.reduce_add()
}
```

El atributo `@multiversion` se analiza y se conserva en las declaraciones sin emitir cuerpos multiversión ni despacho CPUID en tiempo de ejecución, por lo que la función se compila a su único cuerpo escrito. Para una compilación fijada a un único conjunto de instrucciones, utilice `@target_feature` — véase [intrínsecos → plataforma](/es/docs/stdlib/intrinsics#platform).

---


## GPU (`simd.gpu`) {#gpu-simd-gpu}

Primitivas SIMT para funciones `@kernel` y orquestación de dispositivos.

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

type Grid     is { x: Int, y: Int, z: Int };
type GpuBlock is { x: Int, y: Int, z: Int };
```

### Auxiliares de `Grid` y `GpuBlock` {#grid-gpublock-helpers}

| geometría de lanzamiento |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Fábricas de configuración {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // sondear y elegir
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

### Memoria compartida {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Ejemplo — suma de vectores elemento a elemento {#example-element-wise-vector-addition}

:::caution{title="La línea de lanzamiento de abajo no compila"}

Todo en este bloque se analiza sintácticamente excepto la llamada `<<<…>>>`: los cuerpos `@kernel` se analizan y comprueban, mientras que la sintaxis de lanzamiento de triple ángulo desde el host no está soportada.
:::

```verum
@kernel
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn main() using [GpuDevice] {
    let cfg = GpuConfig.auto();
    let a = GpuBuffer.from_slice(&[1.0, 2.0, 3.0, 4.0]);
    let b = GpuBuffer.from_slice(&[10.0, 20.0, 30.0, 40.0]);
    let mut c = GpuBuffer<Float>.allocate(4);

    // ERROR DE COMPILACIÓN: sintaxis no soportada. El lanzamiento de triple ángulo
    // (`<<<grid, block>>>`) no forma parte de `grammar/verum.ebnf`.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Primitivas de escaneo de bytes — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Los escaneos de bytes usan bucles escalares. Los auxiliares de suma de verificación y codificación comparten las implementaciones portables de los módulos de suma de verificación y codificación.

Inicie `crc32c_update` con cero y pase su resultado anterior a cada nueva llamada. Los codificadores añaden datos a `out` y devuelven el número de bytes añadidos. La decodificación devuelve ese recuento en caso de éxito. Una entrada malformada deja `out` intacto y devuelve una posición de error medida en bytes. Use Base64 estándar con relleno y cualquier combinación de mayúsculas o minúsculas para entrada hexadecimal.

```verum
// Búsqueda de un solo byte
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Cualquiera de varios bytes
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (índice, cuál-aguja)

// Terminador de cabecera HTTP (\r\n\r\n o \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Subcadena — algoritmo two-way + escaneo por bloques SIMD
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Validación UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Omisión de caracteres estructurales / espacios en blanco JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Codificación/decodificación Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Codificación/decodificación Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Casos de uso:

| Primitiva | Uso en el framework |
|---|---|
| `find_byte` | Analizador de cabeceras HTTP/1.1 — encontrar `\r\n`, `:`, `;` |
| `find_any_of` | JSON — encontrar cualquier carácter estructural (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Detección de fin de cabeceras HTTP (una sola llamada) |
| `find_subslice` | Coincidencia de prefijo de enrutador, búsqueda de ruta en búfer |
| `is_valid_utf8` | Decodificación de texto en el borde de red |
| `skip_whitespace` | Prepaso del analizador JSON |
| `crc32c` | Integridad de cabecera QUIC, sumas de verificación de bloques de BD |
| `base64_encode/decode` | Autenticación HTTP Basic, JWT, transporte binario |
| `hex_encode/decode` | Visualización de resúmenes hash, formato de cable bytea |

## Estado de implementación {#implementation-status}

| Capa | Estado |
|---|---|
| Tipos `Vec<T, N>` / `Mask<N>` | Declarados con operaciones públicas de vector y máscara (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| Bloques implement de `SimdElement` para todos los primitivos enteros/flotantes | Implementado |
| Declaraciones `@intrinsic("simd_*")` | Declarado, incluidas `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **Reducción en el backend LLVM a operaciones vectoriales `<N x T>`** | **Respaldo escalar de un solo carril** — `SimdExtended` desciende a operaciones escalares `f64` porque el formato de cable VBC no transporta el tipo de elemento `T` ni el número de carriles `N`; las escrituras vectoriales de varios carriles abortan en lugar de descartarse silenciosamente |
| Despacho de características de CPU en tiempo de ejecución `@multiversion` | Sin implementar (solo atributo analizado; se compila el único cuerpo escrito) |
| Respaldo SWAR para objetivos sin SIMD | Sin implementar (bucles escalares de bytes en `core.simd.bytes`) |
| Auxiliares de escaneo de bytes de alto nivel (`core.simd.bytes`) | Implementado con bucles escalares portables |

## Referencias cruzadas {#cross-references}

- **[math → tensor](/es/docs/stdlib/math)** — operaciones tensoriales construidas sobre SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/es/docs/stdlib/intrinsics)** — las funciones intrínsecas de más bajo nivel.
- **[Lenguaje → atributos](/es/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
