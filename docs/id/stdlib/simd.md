---
sidebar_position: 2
title: simd
description: "SIMD portabel — Vec<T,N>, Mask<N>, aritmetika, reduksi, shuffle, gather/scatter, GPU."
status: regression-only
locale: "id"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/id/docs/stdlib/simd"
---

# `core.simd` — SIMD Portabel {#core-simd-portable-simd}

Tipe data tervektorisasi dengan pengiriman (dispatch) platform.

:::caution{title="Dukungan eksekusi"}
Interpreter membangun dan membaca seluruh jalur (lane) dari `Vec<T, N>` melalui
larik tetapnya. Intrinsik aritmetika dan reduksi menggunakan register
skalar. Kompilasi native juga dapat berhenti saat membuktikan penyimpanan
larik yang dikembalikan. Lihat bagian konstruksi dan reduksi di bawah ini.
:::

| Berkas | Isinya |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, aritmetika, reduksi, perbandingan, shuffle, gather/scatter, flag CPU |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, intrinsik perangkat |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, pembantu Base64/Hex |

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

### Alias (lebar yang paling umum digunakan) {#aliases-most-commonly-used-widths}

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit — tipe elemen sama, jumlah jalur dua kali lipat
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

### Konstruksi {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // siarkan skalar
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // sejajar (aligned)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

Larik jalur bersifat privat. `from_array` menerima tepat `N` elemen bertipe
`T`, dan `to_array` mengonsumsi vektor tersebut. `splat` mengevaluasi argumennya
satu kali dan menyiarkannya ke seluruh `N` posisi. Sebagai contoh, interpreter
mempertahankan bit tanda dari nol negatif binary32 di masing-masing dari empat jalur.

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

### Aritmetika {#arithmetic}

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, pembulatan tunggal
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Reduksi {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Aritmetika dan reduksi multi-jalur"}
Reduksi skalar dari vektor empat jalur yang berisi `10.0f32`,
`20.0f32`, `30.0f32`, dan `40.0f32` gagal menghasilkan nilai yang diharapkan
`100.0f32`. Penjumlahan siaran empat jalur dari `3.0f32` dan `4.0f32` dapat
gagal pada pemeriksaan penyimpanan bertipe saat membaca hasilnya. Untuk kode interpreter
yang membutuhkan penjumlahan, konsumsi masukan dengan `to_array()` dan jumlahkan
elemen-elemennya secara eksplisit.

Di macOS, backend native dapat menurunkan operasi siaran larik tetap.
Program yang kemudian membaca larik yang dikembalikan melalui API vektor publik dapat
berhenti saat penurunan (lowering) native dengan `UnprovenArrayStorage`.
:::

### Perbandingan → `Mask<N>` {#comparison-mask}

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Operasi bersyarat melalui mask {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Shuffle / permutasi {#shuffle-permute}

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

| operasi mask |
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

## Flag fitur CPU (konstanta waktu kompilasi) {#cpu-feature-flags-compile-time-constants}

| konstanta kapabilitas | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Digunakan bersama `@cfg` untuk kompilasi bersyarat:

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

Atribut `@multiversion` diurai dan dipertahankan pada deklarasi tanpa
memancarkan bodi multi-versi maupun pengiriman CPUID saat runtime, sehingga fungsi
dikompilasi ke satu bodi tertulisnya saja. Untuk build yang ditetapkan ke satu set instruksi,
gunakan `@target_feature` — lihat
[intrinsik → platform](/id/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Primitif SIMT untuk fungsi `@kernel` dan orkestrasi perangkat.

### Tipe {#types}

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

### Pembantu Grid & GpuBlock {#grid-gpublock-helpers}

| geometri peluncuran |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Pabrik konfigurasi {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // periksa dan pilih
```

### Intrinsik thread (di dalam cakupan `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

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

### Memori bersama {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Contoh — penjumlahan vektor elemen demi elemen {#example-element-wise-vector-addition}

:::caution{title="Baris peluncuran di bawah ini tidak dapat dikompilasi"}

Semua kode di blok ini dapat diurai kecuali pemanggilan `<<<…>>>`: bodi `@kernel`
diurai dan diperiksa, sedangkan sintaks peluncuran triple-chevron di sisi host
tidak didukung.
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

    // GALAT KOMPILASI: sintaks tidak didukung. Peluncuran triple-chevron (`<<<grid, block>>>`)
    // bukan bagian dari `grammar/verum.ebnf`.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Primitif pemindaian byte — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Pemindaian byte menggunakan perulangan skalar. Pembantu checksum dan pengodean berbagi
implementasi portabel di modul checksum dan encoding.

Mulai `crc32c_update` dengan nol dan teruskan hasil sebelumnya ke setiap pemanggilan baru.
Encoder menambahkan ke `out` dan mengembalikan jumlah byte yang ditambahkan. Dekode
mengembalikan jumlah tersebut jika berhasil. Masukan yang rusak membiarkan `out` tidak berubah dan
mengembalikan posisi galat yang diukur dalam byte. Gunakan Base64 standar berbantalan (padded) dan
huruf besar atau kecil untuk masukan heksadesimal.

```verum
// Pencarian satu byte
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Salah satu dari banyak byte
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (indeks, jarum-yang-mana)

// Terminator header HTTP (\r\n\r\n atau \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Substring — two-way + pemindaian blok SIMD
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Validasi UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Lewati karakter struktural JSON / spasi putih
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Enkode/dekode Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Enkode/dekode Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Kasus penggunaan:

| Primitif | Penggunaan kerangka kerja |
|---|---|
| `find_byte` | Parser header HTTP/1.1 — mencari `\r\n`, `:`, `;` |
| `find_any_of` | JSON — mencari karakter struktural apa pun (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Deteksi akhir header HTTP (sekali panggil) |
| `find_subslice` | Pencocokan prefiks router, pencarian jalur dalam buffer |
| `is_valid_utf8` | Dekode teks di batas jaringan |
| `skip_whitespace` | Pra-pemrosesan parser JSON |
| `crc32c` | Integritas header QUIC, checksum blok basis data |
| `base64_encode/decode` | Autentikasi HTTP Basic, JWT, transpor biner |
| `hex_encode/decode` | Tampilan digest hash, format wire bytea |

## Status implementasi {#implementation-status}

| Lapisan | Status |
|---|---|
| Tipe `Vec<T, N>` / `Mask<N>` | Dideklarasikan dengan operasi vektor dan mask publik (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| Blok `implement` `SimdElement` untuk semua primitif integer/float | Diimplementasikan |
| Deklarasi `@intrinsic("simd_*")` | Dideklarasikan, termasuk `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **Penurunan backend LLVM ke operasi vektor `<N x T>`** | **Fallback skalar satu jalur** — `SimdExtended` diturunkan menjadi operasi fallback skalar `f64` karena format wire VBC tidak membawa tipe elemen `T` maupun jumlah jalur `N`; penyimpanan vektor multi-jalur dibatalkan alih-alih menjatuhkan penulisan secara diam-diam |
| Pengiriman fitur CPU runtime `@multiversion` | Belum diimplementasikan (hanya atribut yang diurai; satu bodi tertulis yang dikompilasi) |
| Fallback SWAR untuk target non-SIMD | Belum diimplementasikan (perulangan byte skalar di `core.simd.bytes`) |
| Pembantu pemindaian byte tingkat tinggi (`core.simd.bytes`) | Diimplementasikan dengan perulangan skalar portabel |

## Referensi silang {#cross-references}

- **[math → tensor](/id/docs/stdlib/math)** — operasi tensor yang dibangun di atas SIMD/GPU.
- **[intrinsik → simd / gpu / lowlevel](/id/docs/stdlib/intrinsics)** — fungsi intrinsik tingkat lebih rendah.
- **[Bahasa → atribut](/id/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
