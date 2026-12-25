---
sidebar_position: 2
title: simd
description: SIMD portabile — Vec<T,N>, Mask<N>, aritmetica, riduzione, shuffle, gather/scatter e GPU.
status: regression-only
locale: "it"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/it/docs/stdlib/simd"
---

# `core.simd` — SIMD portabile {#core-simd-portable-simd}

Tipi di dati vettoriali con dispatch per piattaforma.

:::caution{title="Supporto all'esecuzione"}
L'interprete costruisce e legge tutte le lane di un `Vec<T, N>` tramite il suo
array fisso. Le intrinsic aritmetiche e di riduzione usano registri scalari.
Anche la compilazione nativa può arrestarsi quando dimostra la memoria di un
array restituito. Vedere le sezioni su costruzione e riduzione qui sotto.
:::

| File | Contenuto |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, aritmetica, riduzione, confronto, shuffle, gather/scatter, flag CPU |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, intrinsic di dispositivo |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, helper Base64/Hex |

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

### Alias (ampiezze più utilizzate) {#aliases-most-commonly-used-widths}

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit — stessi tipi di elemento, il doppio delle lane
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512-bit
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Costruzione {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // broadcast dello scalare
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // allineato
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

L'array delle lane è privato. `from_array` accetta esattamente `N` elementi di
tipo `T`, mentre `to_array` consuma il vettore. `splat` valuta il proprio
argomento una sola volta e lo trasmette a tutte le `N` posizioni. Ad esempio,
l'interprete preserva il bit di segno dello zero negativo binary32 in ciascuna
delle quattro lane.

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

### Aritmetica {#arithmetic}

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, singolo arrotondamento
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Riduzione {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Aritmetica e riduzioni multi-lane"}
La riduzione scalare di un vettore a quattro lane contenente `10.0f32`,
`20.0f32`, `30.0f32` e `40.0f32` non produce il risultato atteso `100.0f32`.
Sommare broadcast a quattro lane di `3.0f32` e `4.0f32` può fallire un
controllo di memoria tipizzata durante la lettura del risultato. Per il codice
interprete che necessita di una somma, consumare l'input con `to_array()` e
accumulare esplicitamente gli elementi.

Su macOS, il backend nativo può abbassare (lower) l'operazione di broadcast
su array fisso. Un programma che poi legge un array restituito tramite l'API
pubblica dei vettori può arrestarsi durante l'abbassamento nativo con
`UnprovenArrayStorage`.
:::

### Confronto → `Mask<N>` {#comparison-mask}

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Operazioni condizionali tramite maschere {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Shuffle / permutazione {#shuffle-permute}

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

| operazione sulla maschera |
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

## Flag delle funzionalità CPU (costanti a tempo di compilazione) {#cpu-feature-flags-compile-time-constants}

| costante di capability | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Usate con `@cfg` per la compilazione condizionale:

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

L'attributo `@multiversion` viene analizzato e mantenuto sulle dichiarazioni
senza emettere corpi multi-versione né dispatch CPUID a runtime, quindi la
funzione viene compilata nel suo unico corpo scritto. Per una build vincolata a
un singolo set di istruzioni, usare `@target_feature` — vedere
[intrinsic → piattaforma](/it/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Primitive SIMT per funzioni `@kernel` e orchestrazione del dispositivo.

### Tipi {#types}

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

### Helper per Grid e GpuBlock {#grid-gpublock-helpers}

| geometria di lancio |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Factory di configurazione {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // sonda e seleziona
```

### Intrinsic di thread (all'interno dell'ambito `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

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

### Memoria condivisa {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Esempio — somma vettoriale elemento per elemento {#example-element-wise-vector-addition}

:::caution{title="La riga di lancio qui sotto non compila"}

Tutto ciò che compare in questo blocco viene analizzato correttamente tranne
la chiamata `<<<…>>>`: i corpi `@kernel` vengono analizzati e verificati,
mentre la sintassi di lancio lato host con tripla parentesi angolare non è
supportata.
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

    // ERRORE DI COMPILAZIONE: sintassi non supportata. Il lancio con tripla parentesi angolare (`<<<grid, block>>>`)
    // non fa parte di `grammar/verum.ebnf`.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Primitive di scansione dei byte — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Le scansioni dei byte usano cicli scalari. Gli helper di checksum e codifica
condividono le implementazioni portabili presenti nei moduli di checksum e
codifica.

Iniziare `crc32c_update` con zero e passare il risultato precedente a ciascuna
nuova chiamata. I codificatori aggiungono in coda a `out` e restituiscono il
numero di byte aggiunti. La decodifica restituisce tale conteggio in caso di
successo. Un input malformato lascia `out` invariato e restituisce una posizione
di errore misurata in byte. Usare Base64 standard con padding e indifferentemente
maiuscole o minuscole per l'input esadecimale.

```verum
// Ricerca di un singolo byte
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Uno qualsiasi tra più byte
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (indice, indice-del-needle)

// Terminatore di header HTTP (\r\n\r\n o \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Sottostringa — two-way + scansione a blocchi SIMD
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Validazione UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Salto caratteri strutturali / spazi bianchi JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Codifica/decodifica Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Codifica/decodifica esadecimale
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Casi d'uso:

| Primitiva | Uso nei framework |
|---|---|
| `find_byte` | Parser header HTTP/1.1 — trova `\r\n`, `:`, `;` |
| `find_any_of` | JSON — trova qualsiasi carattere strutturale (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Rilevamento della fine degli header HTTP (chiamata singola) |
| `find_subslice` | Corrispondenza prefisso router, ricerca percorso nel buffer |
| `is_valid_utf8` | Decodifica di testo al confine di rete |
| `skip_whitespace` | Pre-passaggio del parser JSON |
| `crc32c` | Integrità degli header QUIC, checksum dei blocchi DB |
| `base64_encode/decode` | Autenticazione HTTP Basic, JWT, trasporto binario |
| `hex_encode/decode` | Visualizzazione di digest hash, formato wire bytea |

## Stato di implementazione {#implementation-status}

| Livello | Stato |
|---|---|
| Tipi `Vec<T, N>` / `Mask<N>` | Dichiarati con operazioni pubbliche su vettori e maschere (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| Blocchi `implement` di `SimdElement` per tutte le primitive int/float | Implementati |
| Dichiarazioni `@intrinsic("simd_*")` | Dichiarate, incluse `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **Abbassamento del backend LLVM a operazioni vettoriali `<N x T>`** | **Fallback scalare su singola lane** — `SimdExtended` viene abbassato a operazioni scalari di fallback `f64` perché il formato wire VBC (bytecode Verum) non trasporta il tipo di elemento `T` né il numero di lane `N`; le scritture vettoriali multi-lane interrompono l'esecuzione anziché ignorare silenziosamente le scritture |
| Dispatch runtime delle funzionalità CPU per `@multiversion` | Non implementato (solo attributo analizzato; viene compilato l'unico corpo scritto) |
| Fallback SWAR per target non SIMD | Non implementato (cicli scalari sui byte in `core.simd.bytes`) |
| Helper ad alto livello per la scansione dei byte (`core.simd.bytes`) | Implementati con cicli scalari portabili |

## Riferimenti incrociati {#cross-references}

- **[math → tensori](/it/docs/stdlib/math)** — operazioni sui tensori costruite su SIMD/GPU.
- **[intrinsic → simd / gpu / lowlevel](/it/docs/stdlib/intrinsics)** — le funzioni intrinsic di livello inferiore.
- **[Linguaggio → attributi](/it/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
