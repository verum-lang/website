---
sidebar_position: 2
title: simd
description: "Portables SIMD — Vec<T,N>, Mask<N>, Arithmetik, Reduktion, Shuffle, Gather/Scatter, GPU."
status: partial
status_detail: "core-tests/simd/bytes ist unter dem Interpreter stable und core-tests/simd/gpu verfügt über partielle Interpreter-Abdeckung für Metadatentypen; Hardware-Vektor-Lowering und native Speicherbeweise für Array-Rückgaben werden weiterhin verfolgt."
locale: "de"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/de/docs/stdlib/simd"
---

# `core.simd` — Portables SIMD {#core-simd-portable-simd}

Vektorisierte Datentypen mit Plattform-Dispatch, GPU-Kernel-Metadaten und
-Intrinsics sowie portable Byte-Scan-Helfer.

### Eine SIMD-Oberfläche wählen {#choosing-a-simd-surface}

| Bedarf | Modul | Warum |
|---|---|---|
| Byte-Suche, UTF-8-Prüfungen, CRC-32C, Base64/Hex | `core.simd.bytes` | Portable Byte-Routinen mit stabiler Interpreter-Abdeckung |
| Portable Vektor-Lanes fester Breite und Masken | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Lane-weise Arithmetik, Shuffles, Vergleiche und Reduktionen |
| GPU-Geräte-/Grid-/Puffer-Metadaten und -Intrinsics | `core.simd.gpu` | Kernel-Startgeometrie (`Grid`, `GpuBlock`) und Pufferdeskriptoren |
| Hochstufige lineare Algebra oder Tensoren | [`core.math`](./math.md) (`linalg`, `tensor`) | Matrixzerlegungen, Strided Views und automatische Differentiation |

## Schnellstart {#quick-start}

Beginnen Sie mit `core.simd.bytes` für portable Prüfsummen und Puffer-Codecs:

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

### Ring-Schichtung {#ring-layering}

| Modul | Ring | Abhängigkeiten | Inhalt |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Ring 1 (`platform`, kohäsiv)** | Nur Grundlagen & Intrinsics | `SimdElement`, `Vec<T, N>`, `Mask<N>`, CPU-Feature-Konstanten sowie `core.simd.gpu`-Kerneltypen und Geräte-Intrinsics. |
| `core.simd.bytes` | **Ring 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Hochstufige Byte-Scans (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C und Base64-/Hex-Pufferhelfer. |

:::caution{title="Ausführungsunterstützung"}
Der Interpreter konstruiert und liest alle Lanes eines `Vec<T, N>` über
sein festes Array. Die Arithmetik- und Reduktions-Intrinsics nutzen
skalare Register. Die native Kompilierung kann außerdem abbrechen, wenn der
Speicher eines zurückgegebenen Arrays nachgewiesen wird. Siehe die Abschnitte
zu Konstruktion und Reduktion weiter unten.
:::

| Datei | Ring | Inhalt |
|---|---|---|
| `mod.vr` | Ring 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, Arithmetik, Reduktion, Vergleich, Shuffle, Gather/Scatter, CPU-Feature-Konstanten |
| `gpu.vr` | Ring 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, Geräte- & Shared-Memory-Intrinsics |
| `bytes.vr` | Ring 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, Base64-/Hex-Helfer |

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

### Aliase (am häufigsten verwendete Breiten) {#aliases-most-commonly-used-widths}

```verum
// 128-Bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-Bit — dieselben Elementtypen, doppelte Lane-Anzahl
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512-Bit
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Konstruktion {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // Skalar auf alle Lanes verteilen
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

Das Lane-Array ist privat. `from_array` übernimmt genau `N` Elemente vom Typ
`T`, und `to_array` konsumiert den Vektor. `splat` wertet sein Argument
einmal aus und verteilt es auf alle `N` Positionen. Beispielsweise bewahrt der
Interpreter das Vorzeichenbit der binary32-negativen Null in jeder von vier Lanes.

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

### Arithmetik {#arithmetic}

Erfordert `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, einfache Rundung
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Reduktion {#reduction}

Erfordert `T: SimdElement + Numeric`:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::caution{title="Mehrspur-Arithmetik und Reduktionen"}
Die skalare Reduktion eines vierspurigen Vektors mit `10.0f32`, `20.0f32`,
`30.0f32` und `40.0f32` liefert nicht das erwartete `100.0f32`. Das Addieren
vierspuriger Broadcasts von `3.0f32` und `4.0f32` kann beim Lesen des Ergebnisses
eine typisierte Speicherprüfung fehlschlagen lassen. Für Interpreter-Code, der eine
Summe benötigt, konsumieren Sie die Eingabe mit `to_array()` und akkumulieren Sie
die Elemente explizit.

Unter macOS kann das native Backend die Broadcast-Operation für feste Arrays
absenken. Ein Programm, das anschließend ein zurückgegebenes Array über die
öffentliche Vektor-API liest, kann beim nativen Lowering mit
`UnprovenArrayStorage` anhalten.
:::

### Vergleich → `Mask<N>` {#comparison-maskn}

Erfordert `T: SimdElement + Ord`:

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Bedingte Operationen über Masken {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Shuffle / Permutieren {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Gather / Scatter {#gather-scatter}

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

// Aliase
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| Masken-Operation | Verhalten |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Alle `N` Lanes aktiv (`true`) |
| `Mask<N>.none() -> Mask<N>` | Keine Lanes aktiv (`false`) |
| `m.count() -> USize` | Anzahl aktiver Lanes |
| `m.any() -> Bool` | `true`, wenn mindestens eine Lane aktiv ist |
| `m.all_active() -> Bool` | `true`, wenn jede Lane aktiv ist |
| `m.and(other: Mask<N>) -> Mask<N>` | Spurweises logisches UND |
| `m.or(other: Mask<N>) -> Mask<N>` | Spurweises logisches ODER |
| `m.not() -> Mask<N>` | Spurweises logisches NICHT |

---

## CPU-Feature-Flags (Compile-Time-Konstanten) {#cpu-feature-flags-compile-time-constants}

| Konstante | Typ | Zielbedingung |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Schützen Sie architekturspezifische Pfade mit `@cfg(target_feature = "...")`
(oder werten Sie die booleschen Konstanten zur Laufzeit/Kompilierzeit aus) und
verwenden Sie `load_unaligned` für beliebige Slices (verwenden Sie
`load_aligned` nur, wenn der Zeiger `ptr.is_aligned_to(N * T.size)` erfüllt):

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

Das Attribut `@multiversion` wird geparst und an Deklarationen beibehalten,
ohne mehrfach versionierte Rümpfe oder Laufzeit-CPUID-Dispatch auszugeben;
die Funktion kompiliert daher zu ihrem einzelnen geschriebenen Rumpf. Für
einen auf einen einzelnen Befehlssatz festgelegten Build verwenden Sie
`@target_feature` — siehe [Intrinsics → Plattform](/de/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

SIMT-Kompilierungsmetadaten, Startgeometrie-Deskriptoren und geräteseitige
Intrinsics in `core.simd.gpu` (Ring 1).

`GpuBackend` zählt **Kompilierungsziele** auf (`Cuda | Rocm | Metal | Vulkan`),
was sich bewusst von `core.math.gpu.GPUBackend` unterscheidet (Geräteverfügbarkeit,
die `SYCL` und `None` einschließt). `GpuDevice` und `GpuBuffer<T>` sind einfache
Deskriptor-Records — `GpuDevice` ist **keine** `context`-Deklaration, und
`GpuBuffer<T>` trägt rohe Gerätezeiger-Metadaten ohne hostseitige Allokations-
oder Transfermethoden in `core.simd.gpu`.

### Typen {#types}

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

`Grid` und `GpuBlock` stellen `public`-Koordinatenfelder bereit; `GpuDevice`,
`GpuConfig` und `GpuBuffer<T>` halten ihre Felder privat (konstruieren Sie
`GpuConfig` über die untenstehenden Fabriken).

### `Grid`- & `GpuBlock`-Helfer {#grid-gpublock-helpers}

| Konstruktor / Methode | Signatur | Beschreibung |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | 1D-Grid `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | 2D-Grid `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | 3D-Grid `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | 1D-Thread-Block `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | 2D-Thread-Block `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | 3D-Thread-Block `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Gibt `self.x * self.y * self.z` zurück |

### Konfigurations-Fabriken {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB Shared, Block 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (Tensor Cores >= SM 70, Async Copy >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB Shared, Block 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB Shared, Block 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### Thread-Intrinsics (innerhalb des `@device(gpu)`-Scopes) {#thread-intrinsics-inside-device-gpu-scope}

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

### Shared-Memory-Intrinsics {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Beispiel — Kernel-Definition und Startkonfiguration {#example-kernel-definition-and-launch-configuration}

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

:::note{title="Hostseitiger Gerätespeicher und Kernel-Dispatch"}
`core.simd.gpu` definiert ausschließlich Kompilierungsziele, Startgeometrie
sowie geräteseitige Thread- und Shared-Memory-Intrinsics — es stellt keine
hostseitige Pufferallokation (`GpuBuffer` besitzt keine Konstruktor- oder
Transfermethoden) und keine Triple-Chevron-Startsyntax (`<<<...>>>`, nicht
Teil von `grammar/verum.ebnf`) bereit. Für hardwarenahe Host-GPU-Speicher-,
Stream- und Graph-Intrinsics siehe [`core.intrinsics.gpu`](/de/docs/stdlib/intrinsics#gpu).
:::

---

## Byte-Scan-Primitive — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Die Byte-Scans verwenden skalare Schleifen. Die Prüfsummen- und
Kodierungshelfer nutzen die portablen Implementierungen in den
Prüfsummen- und Kodierungsmodulen.

Beginnen Sie `crc32c_update` mit null und übergeben Sie das vorherige
Ergebnis an jeden weiteren Aufruf. Die Encoder hängen an `out` an und geben
die Anzahl hinzugefügter Bytes zurück. Das Dekodieren gibt bei Erfolg diese
Anzahl zurück. Eine fehlerhafte Eingabe lässt `out` unverändert und liefert
eine in Bytes gemessene Fehlerposition zurück. Verwenden Sie gepaddetes
Standard-Base64 sowie beliebige Groß-/Kleinschreibung für hexadezimale Eingaben.

```verum
// Suche nach einem einzelnen Byte
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Beliebiges aus mehreren Bytes
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (Index, welches-gesuchte-Byte)

// HTTP-Header-Abschluss (\r\n\r\n oder \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Teilslice — skalare Suche über find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8-Validierung
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON-Strukturzeichen / Leerraum überspringen
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Base64-Kodierung/-Dekodierung
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Hex-Kodierung/-Dekodierung
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Anwendungsfälle:

| Primitiv | Einsatz im Framework |
|---|---|
| `find_byte` | HTTP/1.1-Header-Parser — `\r\n`, `:`, `;` finden |
| `find_any_of` | JSON — beliebiges Strukturzeichen finden (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Erkennung des Endes von HTTP-Headern (ein Aufruf) |
| `find_subslice` | Router-Präfix-Abgleich, Pfad-im-Puffer-Suche |
| `is_valid_utf8` | Textdekodierung an der Netzwerkgrenze |
| `skip_whitespace` | Vorlauf des JSON-Parsers |
| `crc32c` | QUIC-Header-Integrität, DB-Block-Prüfsummen |
| `base64_encode/decode` | HTTP-Basic-Auth, JWT, binärer Transport |
| `hex_encode/decode` | Hash-Digest-Darstellung, `bytea`-Wire-Format |

## Implementierungsstatus {#implementation-status}

| Schicht | Status / Zustand | Testsuite |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — mit öffentlichen Vektor-/Maskenoperationen deklariert; LLVM-Backend senkt `SimdExtended` derzeit über einen Einspur-Skalar-Fallback ab | — |
| `core.simd.gpu` | `partial` — reine Daten-ADTs, Konfigurationsfabriken und Deklarationen von Geräte-Intrinsics | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Ring 2) | `stable` — portable skalare Byte-Scans, UTF-8-Validierung, CRC-32C, Base64-/Hex-Helfer | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| `@multiversion` Laufzeit-CPU-Feature-Dispatch | Nicht implementiert — geparst und an Deklarationen erhalten; einzelner geschriebener Rumpf kompiliert | — |

## Querverweise {#cross-references}

- **[math → Tensor](/de/docs/stdlib/math)** — Tensoroperationen auf Basis von SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/de/docs/stdlib/intrinsics)** — die hardwarenäheren Intrinsic-Funktionen.
- **[Sprache → Attribute](/de/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
