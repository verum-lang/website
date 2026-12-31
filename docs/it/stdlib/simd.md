---
sidebar_position: 2
title: simd
description: SIMD portabile — Vec<T,N>, Mask<N>, aritmetica, riduzione, shuffle, gather/scatter e GPU.
status: partial
status_detail: "core-tests/simd/bytes è stable sotto l'interprete e core-tests/simd/gpu dispone di copertura parziale nell'interprete per i tipi di metadati; l'abbassamento vettoriale hardware e le prove native di archiviazione per valori di ritorno di array restano tracciati."
locale: "it"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/it/docs/stdlib/simd"
---

# `core.simd` — SIMD portabile {#core-simd-portable-simd}

Tipi di dati vettoriali con dispatch per piattaforma, metadati e intrinsic per
kernel GPU, e helper portabili per la scansione dei byte.

### Scegliere una superficie SIMD {#choosing-a-simd-surface}

| Esigenza | Modulo | Perché |
|---|---|---|
| Ricerca di byte, verifiche UTF-8, CRC-32C, Base64/Hex | `core.simd.bytes` | Routine portabili a livello di byte con copertura stabile nell'interprete |
| Lane vettoriali portabili a larghezza fissa e maschere | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Aritmetica per lane, shuffle, confronti e riduzioni |
| Metadati e intrinsic per dispositivi/griglie/buffer GPU | `core.simd.gpu` | Geometria di lancio dei kernel (`Grid`, `GpuBlock`) e descrittori di buffer |
| Algebra lineare ad alto livello o tensori | [`core.math`](./math.md) (`linalg`, `tensor`) | Decomposizioni di matrici, viste con stride e differenziazione automatica |

## Avvio rapido {#quick-start}

Inizia con `core.simd.bytes` per checksum portabili e codec di buffer:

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

### Stratificazione degli anelli {#ring-layering}

| Modulo | Anello | Dipendenze | Contenuto |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Anello 1 (`platform`, coeso)** | Solo fondamenti e intrinsic | `SimdElement`, `Vec<T, N>`, `Mask<N>`, costanti delle funzionalità CPU, e tipi per kernel e intrinsic di dispositivo di `core.simd.gpu`. |
| `core.simd.bytes` | **Anello 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Scansioni di byte ad alto livello (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C e helper per buffer Base64/Hex. |

:::caution{title="Supporto all'esecuzione"}
L'interprete costruisce e legge tutte le lane di un `Vec<T, N>` tramite il suo
array fisso. Le intrinsic aritmetiche e di riduzione usano registri scalari.
Anche la compilazione nativa può arrestarsi quando dimostra la memoria di un
array restituito. Vedere le sezioni su costruzione e riduzione qui sotto.
:::

| File | Anello | Contenuto |
|---|---|---|
| `mod.vr` | Anello 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, aritmetica, riduzione, confronto, shuffle, gather/scatter, costanti delle funzionalità CPU |
| `gpu.vr` | Anello 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, intrinsic di dispositivo e memoria condivisa |
| `bytes.vr` | Anello 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, helper Base64/Hex |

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

### Alias (larghezze più usate) {#aliases-most-commonly-used-widths}

```verum
// 128 bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256 bit — stessi tipi di elemento, doppio delle lane
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512 bit
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Costruzione {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // trasmette lo scalare a tutte le lane
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

L'array delle lane è privato. `from_array` accetta esattamente `N` elementi di
tipo `T` e `to_array` consuma il vettore. `splat` valuta il proprio argomento
una sola volta e lo propaga a tutte le `N` posizioni. Ad esempio, l'interprete
preserva il bit di segno dello zero negativo binary32 in ciascuna delle quattro
lane.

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

Richiede `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, singolo arrotondamento
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Riduzione {#reduction}

Richiede `T: SimdElement + Numeric`:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Aritmetica multi-lane e riduzioni"}
La riduzione scalare di un vettore a quattro lane contenente `10.0f32`,
`20.0f32`, `30.0f32` e `40.0f32` non produce il risultato atteso `100.0f32`.
La somma di broadcast a quattro lane di `3.0f32` e `4.0f32` può fallire un
controllo tipizzato della memoria durante la lettura del risultato. Per il
codice eseguito nell'interprete che necessita di una somma, consumare
l'ingresso con `to_array()` e accumulare gli elementi esplicitamente.

Su macOS, il backend nativo può abbassare l'operazione di broadcast su array
fisso. Un programma che poi legge un array restituito tramite l'API pubblica
dei vettori può arrestarsi durante l'abbassamento nativo con
`UnprovenArrayStorage`.
:::

### Confronto → `Mask<N>` {#comparison-maskn}

Richiede `T: SimdElement + Ord`:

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

| Operazione su maschera | Comportamento |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Tutte le `N` lane attive (`true`) |
| `Mask<N>.none() -> Mask<N>` | Nessuna lane attiva (`false`) |
| `m.count() -> USize` | Numero di lane attive |
| `m.any() -> Bool` | `true` se almeno una lane è attiva |
| `m.all_active() -> Bool` | `true` se ogni lane è attiva |
| `m.and(other: Mask<N>) -> Mask<N>` | AND logico lane per lane |
| `m.or(other: Mask<N>) -> Mask<N>` | OR logico lane per lane |
| `m.not() -> Mask<N>` | NOT logico lane per lane |

---

## Flag delle funzionalità CPU (costanti a tempo di compilazione) {#cpu-feature-flags-compile-time-constants}

| Costante | Tipo | Condizione sul target |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Proteggi i percorsi specifici dell'architettura con `@cfg(target_feature = "...")`
(oppure ispeziona le costanti booleane a runtime/compile time), e usa
`load_unaligned` su slice arbitrarie (usa `load_aligned` solo quando il
puntatore soddisfa `ptr.is_aligned_to(N * T.size)`):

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

L'attributo `@multiversion` viene analizzato e conservato sulle dichiarazioni
senza emettere corpi multi-versione o dispatch CPUID a runtime, quindi la
funzione viene compilata nel suo unico corpo scritto. Per una build vincolata a
un solo set di istruzioni, usare `@target_feature` — si veda
[intrinsics → piattaforma](/it/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Metadati di compilazione SIMT, descrittori della geometria di avvio e intrinsic
lato dispositivo in `core.simd.gpu` (Anello 1).

`GpuBackend` enumera i **target di compilazione** (`Cuda | Rocm | Metal | Vulkan`),
ed è intenzionalmente distinto da `core.math.gpu.GPUBackend` (disponibilità del
dispositivo, che include `SYCL` e `None`). `GpuDevice` e `GpuBuffer<T>` sono
semplici record descrittori — `GpuDevice` **non** è una dichiarazione `context`,
e `GpuBuffer<T>` trasporta metadati di puntatore dispositivo grezzo senza metodi
di allocazione o trasferimento lato host in `core.simd.gpu`.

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

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` e `GpuBlock` espongono campi di coordinate `public`; `GpuDevice`, `GpuConfig` e `GpuBuffer<T>` mantengono i propri campi privati (costruisci `GpuConfig` tramite i suoi metodi factory di seguito).

### Helper di `Grid` e `GpuBlock` {#grid-gpublock-helpers}

| Costruttore / Metodo | Firma | Descrizione |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | Griglia 1D `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | Griglia 2D `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | Griglia 3D `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | Blocco di thread 1D `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | Blocco di thread 2D `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | Blocco di thread 3D `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Restituisce `self.x * self.y * self.z` |

### Factory di configurazione {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB condivisa, blocco 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (tensor core >= SM 70, copia asincrona >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB condivisa, blocco 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB condivisa, blocco 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### Intrinsic dei thread (dentro lo scope `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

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

### Intrinsic della memoria condivisa {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Esempio — definizione di kernel e configurazione di avvio {#example-kernel-definition-and-launch-configuration}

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

:::note{title="Memoria del dispositivo lato host e dispatch dei kernel"}
`core.simd.gpu` definisce solo target di compilazione, geometria di avvio e
intrinsic lato dispositivo per thread/memoria condivisa — non fornisce
allocazione di buffer lato host (`GpuBuffer` non ha metodi costruttori o di
trasferimento) né la sintassi di avvio a triplo chevron (`<<<...>>>`, non
presente in `grammar/verum.ebnf`). Per gli intrinsic di basso livello su
memoria GPU, stream e grafi lato host, si veda
[`core.intrinsics.gpu`](/it/docs/stdlib/intrinsics#gpu).
:::

---

## Primitive di scansione dei byte — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Le scansioni di byte usano cicli scalari. Gli helper per checksum e codifica
condividono le implementazioni portabili nei moduli di checksum e codifica.

Inizia `crc32c_update` con zero e passa il risultato precedente a ogni nuova
chiamata. I codificatori accodano in `out` e restituiscono il numero di byte
aggiunti. La decodifica restituisce tale conteggio in caso di successo. Un
ingresso malformato lascia `out` invariato e restituisce una posizione di errore
misurata in byte. Usa Base64 standard con padding e indifferentemente
maiuscole o minuscole per l'ingresso esadecimale.

```verum
// Ricerca di singolo byte
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Uno qualsiasi tra più byte
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (indice, quale ago)

// Terminatore di intestazione HTTP (\r\n\r\n o \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Sottostringa — ricerca scalare su find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Validazione UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Salto di caratteri strutturali JSON / spazi bianchi
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Codifica/decodifica Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Codifica/decodifica Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Casi d'uso:

| Primitiva | Uso nel framework |
|---|---|
| `find_byte` | Parser di intestazioni HTTP/1.1 — trova `\r\n`, `:`, `;` |
| `find_any_of` | JSON — trova qualsiasi carattere strutturale (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Rilevamento di fine intestazioni HTTP (singola chiamata) |
| `find_subslice` | Corrispondenza di prefisso nel router, ricerca di percorso nel buffer |
| `is_valid_utf8` | Decodifica del testo al confine di rete |
| `skip_whitespace` | Pre-passaggio del parser JSON |
| `crc32c` | Integrità dell'intestazione QUIC, checksum dei blocchi DB |
| `base64_encode/decode` | Autenticazione HTTP Basic, JWT, trasporto binario |
| `hex_encode/decode` | Visualizzazione di digest hash, formato wire bytea |

## Stato di implementazione {#implementation-status}

| Livello | Stato | Suite di test |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — dichiarato con operazioni pubbliche su vettori/maschere; il backend LLVM attualmente abbassa `SimdExtended` tramite fallback scalare a singola lane | — |
| `core.simd.gpu` | `partial` — ADT di soli dati, factory di configurazione e dichiarazioni di intrinsic di dispositivo | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Anello 2) | `stable` — scansioni scalari portabili di byte, validazione UTF-8, CRC-32C, helper Base64/Hex | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| Dispatch delle funzionalità CPU a runtime `@multiversion` | Non implementato — analizzato e mantenuto sulle dichiarazioni; compilato il singolo corpo scritto | — |

## Riferimenti incrociati {#cross-references}

- **[math → tensor](/it/docs/stdlib/math)** — operazioni tensoriali costruite su SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/it/docs/stdlib/intrinsics)** — le funzioni intrinsic di livello inferiore.
- **[Linguaggio → attributi](/it/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
