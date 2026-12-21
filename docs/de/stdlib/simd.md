---
sidebar_position: 2
title: simd
description: "Portables SIMD — Vec<T,N>, Mask<N>, Arithmetik, Reduktion, Shuffle, Gather/Scatter, GPU."
status: regression-only
locale: "de"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/de/docs/stdlib/simd"
---

# `core.simd` — Portables SIMD {#core-simd-portable-simd}

Vektorisierte Datentypen mit Plattform-Dispatch.

:::caution{title="Ausführungsunterstützung"}
Der Interpreter konstruiert und liest alle Lanes eines `Vec<T, N>` über
sein festes Array. Die Arithmetik- und Reduktions-Intrinsics nutzen
skalare Register. Die native Kompilierung kann außerdem abbrechen, wenn der
Speicher eines zurückgegebenen Arrays nachgewiesen wird. Siehe die Abschnitte
zu Konstruktion und Reduktion weiter unten.
:::

| Datei | Inhalt |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, Arithmetik, Reduktion, Vergleich, Shuffle, Gather/Scatter, CPU-Flags |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, Geräte-Intrinsics |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, Base64-/Hex-Helfer |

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

// 256-Bit — gleiche Elementtypen, doppelte Anzahl Lanes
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

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // ausgerichtet (aligned)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

Das Lane-Array ist privat. `from_array` übernimmt exakt `N` Elemente vom Typ
`T`, und `to_array` konsumiert den Vektor. `splat` wertet sein Argument einmal
aus und verteilt es auf alle `N` Positionen. Beispielsweise bewahrt der
Interpreter das Vorzeichenbit einer binary32-negativen Null in jeder der vier
Lanes.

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

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, einfache Rundung
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Reduktion {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Mehr-Lane-Arithmetik und Reduktionen"}
Die skalare Reduktion eines vier-spurigen Vektors mit `10.0f32`,
`20.0f32`, `30.0f32` und `40.0f32` liefert nicht das geforderte Ergebnis
`100.0f32`. Das Addieren vier-spuriger Broadcasts von `3.0f32` und `4.0f32`
kann beim Lesen des Ergebnisses an einer typisierten Speicherprüfung
scheitern. Für Interpreter-Code, der eine Summe benötigt, konsumieren Sie die
Eingabe mit `to_array()` und akkumulieren die Elemente explizit.

Unter macOS kann das native Backend die Broadcast-Operation für feste Arrays
absenken (lower). Ein Programm, das anschließend über die öffentliche Vektor-API
ein zurückgegebenes Array liest, kann während des nativen Lowerings mit
`UnprovenArrayStorage` abbrechen.
:::

### Vergleich → `Mask<N>` {#comparison-mask}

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

### Shuffle / Permute {#shuffle-permute}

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

| Maskenoperation |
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

## CPU-Feature-Flags (Kompilierzeit-Konstanten) {#cpu-feature-flags-compile-time-constants}

| Capability-Konstante | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Verwendung mit `@cfg` für bedingte Kompilierung:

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

Das Attribut `@multiversion` wird geparst und an Deklarationen beibehalten,
ohne mehrversionierte Rümpfe oder Laufzeit-CPUID-Dispatch zu erzeugen, sodass
die Funktion zu ihrem einzigen geschriebenen Rumpf kompiliert. Für einen Build,
der auf einen Befehlssatz festgelegt ist, verwenden Sie `@target_feature` —
siehe [Intrinsics → Plattform](/de/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

SIMT-Primitive für `@kernel`-Funktionen und Geräteorchestrierung.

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

type Grid     is { x: Int, y: Int, z: Int };
type GpuBlock is { x: Int, y: Int, z: Int };
```

### Grid- & GpuBlock-Helfer {#grid-gpublock-helpers}

| Launch-Geometrie |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Konfigurations-Fabriken {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // prüfen und auswählen
```

### Thread-Intrinsics (innerhalb des `@device(gpu)`-Gültigkeitsbereichs) {#thread-intrinsics-inside-device-gpu-scope}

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

### Gemeinsamer Speicher {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Beispiel — elementweise Vektoraddition {#example-element-wise-vector-addition}

:::caution{title="Die folgende Launch-Zeile kompiliert nicht"}

Alles in diesem Block wird geparst, außer dem `<<<…>>>`-Aufruf: `@kernel`-Rümpfe
werden geparst und geprüft, während die hostseitige Triple-Chevron-Launch-Syntax
nicht unterstützt wird.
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

    // KOMPILIERFEHLER: nicht unterstützte Syntax. Die Triple-Chevron-Launch-Syntax (`<<<grid, block>>>`)
    // ist nicht Teil von `grammar/verum.ebnf`.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Byte-Scan-Primitive — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Die Byte-Scans verwenden skalare Schleifen. Die Prüfsummen- und
Kodierungshelfer teilen sich die portablen Implementierungen in den
Prüfsummen- und Kodierungsmodulen.

Starten Sie `crc32c_update` mit null und übergeben Sie dessen vorheriges
Ergebnis an jeden neuen Aufruf. Die Encoder hängen an `out` an und liefern
die Anzahl der hinzugefügten Bytes zurück. Das Dekodieren liefert diese Anzahl
bei Erfolg zurück. Eine fehlerhafte Eingabe lässt `out` unverändert und gibt
eine in Bytes gemessene Fehlerposition zurück. Verwenden Sie aufgefülltes
Standard-Base64 und beliebige Groß-/Kleinschreibung für hexadezimale Eingaben.

```verum
// Einzelbyte-Suche
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Beliebiges aus mehreren Bytes
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (Index, welches-Needle)

// HTTP-Header-Terminator (\r\n\r\n oder \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Teilstring — Two-Way + SIMD-Block-Scan
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8-Validierung
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON-Strukturzeichen- / Leerzeichen-Überspringung
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Base64-Kodierung/-Dekodierung
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Hex-Kodierung/-Dekodierung
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Anwendungsfälle:

| Primitive | Framework-Verwendung |
|---|---|
| `find_byte` | HTTP/1.1-Header-Parser — `\r\n`, `:`, `;` finden |
| `find_any_of` | JSON — beliebiges Strukturzeichen finden (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Erkennung des HTTP-Header-Endes (einzelner Aufruf) |
| `find_subslice` | Router-Präfix-Abgleich, Pfadsuche im Puffer |
| `is_valid_utf8` | Text-Dekodierung an der Netzwerkgrenze |
| `skip_whitespace` | Vorlauf des JSON-Parsers |
| `crc32c` | QUIC-Header-Integrität, DB-Block-Prüfsummen |
| `base64_encode/decode` | HTTP Basic Auth, JWT, binärer Transport |
| `hex_encode/decode` | Hash-Digest-Darstellung, Bytea-Wire-Format |

## Implementierungsstatus {#implementation-status}

| Schicht | Stand |
|---|---|
| `Vec<T, N>`- / `Mask<N>`-Typen | Deklariert mit öffentlichen Vektor- und Maskenoperationen (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| `SimdElement`-`implement`-Blöcke für alle Int-/Float-Primitive | Implementiert |
| `@intrinsic("simd_*")`-Deklarationen | Deklariert, einschließlich `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **LLVM-Backend-Lowering auf `<N x T>`-Vektoroperationen** | **Einspuriger Skalar-Fallback** — `SimdExtended` wird auf skalare `f64`-Fallback-Operationen abgesenkt, da das VBC-Wire-Format weder Elementtyp `T` noch Spuranzahl `N` trägt; mehrspurige Vektor-Stores brechen ab, statt Schreibvorgänge still zu verwerfen |
| `@multiversion`-Laufzeit-CPU-Feature-Dispatch | Unimplementiert (nur geparstes Attribut; einziger geschriebener Rumpf wird kompiliert) |
| SWAR-Fallback für Nicht-SIMD-Ziele | Unimplementiert (skalare Byte-Schleifen in `core.simd.bytes`) |
| High-Level-Byte-Scan-Helfer (`core.simd.bytes`) | Implementiert mit portablen skalaren Schleifen |

## Querverweise {#cross-references}

- **[math → Tensor](/de/docs/stdlib/math)** — Tensor-Operationen auf Basis von SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/de/docs/stdlib/intrinsics)** — die zugrundeliegenden Intrinsic-Funktionen.
- **[Sprache → Attribute](/de/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
