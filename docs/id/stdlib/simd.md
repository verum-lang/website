---
sidebar_position: 2
title: simd
description: "SIMD portabel — Vec<T,N>, Mask<N>, aritmetika, reduksi, shuffle, gather/scatter, GPU."
status: partial
status_detail: "core-tests/simd/bytes berstatus stable di bawah interpreter dan core-tests/simd/gpu memiliki cakupan interpreter parsial untuk tipe metadata; penurunan vektor perangkat keras dan bukti penyimpanan nilai-kembali array natif tetap dilacak."
locale: "id"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/id/docs/stdlib/simd"
---

# `core.simd` — SIMD Portabel {#core-simd-portable-simd}

Tipe data tervektorisasi dengan pengiriman (dispatch) platform, metadata dan
intrinsik kernel GPU, serta pembantu pemindaian byte portabel.

### Memilih permukaan SIMD {#choosing-a-simd-surface}

| Kebutuhan | Modul | Alasan |
|---|---|---|
| Pencarian byte, pemeriksaan UTF-8, CRC-32C, Base64/Hex | `core.simd.bytes` | Rutin tingkat-byte portabel dengan cakupan interpreter yang stabil |
| Jalur vektor berlebar-tetap portabel dan mask | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Aritmetika per-jalur, shuffle, perbandingan, dan reduksi |
| Metadata dan intrinsik perangkat/grid/buffer GPU | `core.simd.gpu` | Geometri peluncuran kernel (`Grid`, `GpuBlock`) dan deskriptor buffer |
| Aljabar linear tingkat tinggi atau tensor | [`core.math`](./math.md) (`linalg`, `tensor`) | Dekomposisi matriks, tampilan berlangkah, dan diferensiasi otomatis |

## Mulai cepat {#quick-start}

Mulai dengan `core.simd.bytes` untuk checksum portabel dan kodek buffer:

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

### Pelapisan cincin {#ring-layering}

| Modul | Cincin | Ketergantungan | Isi |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Cincin 1 (`platform`, kohesif)** | Fondasi & intrinsik saja | `SimdElement`, `Vec<T, N>`, `Mask<N>`, konstanta fitur CPU, serta tipe kernel dan intrinsik perangkat `core.simd.gpu`. |
| `core.simd.bytes` | **Cincin 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Pemindaian byte tingkat tinggi (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C, dan pembantu buffer Base64/Hex. |

:::caution{title="Dukungan eksekusi"}
Interpreter membangun dan membaca seluruh jalur (lane) dari `Vec<T, N>` melalui
larik tetapnya. Intrinsik aritmetika dan reduksi menggunakan register
skalar. Kompilasi native juga dapat berhenti saat membuktikan penyimpanan
larik yang dikembalikan. Lihat bagian konstruksi dan reduksi di bawah ini.
:::

| Berkas | Cincin | Isinya |
|---|---|---|
| `mod.vr` | Cincin 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, aritmetika, reduksi, perbandingan, shuffle, gather/scatter, konstanta fitur CPU |
| `gpu.vr` | Cincin 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, intrinsik perangkat & memori bersama |
| `bytes.vr` | Cincin 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, pembantu Base64/Hex |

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

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

Larik jalur bersifat privat. `from_array` menerima tepat `N` elemen bertipe
`T`, dan `to_array` mengonsumsi vektor. `splat` mengevaluasi argumennya
satu kali dan menyiarkannya ke semua `N` posisi. Sebagai contoh, interpreter
mempertahankan bit tanda dari nol negatif binary32 di setiap dari empat jalur.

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

Mensyaratkan `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, pembulatan tunggal
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Reduksi {#reduction}

Mensyaratkan `T: SimdElement + Numeric`:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::warning{title="Aritmetika dan reduksi multi-jalur"}
Reduksi skalar dari vektor empat-jalur yang berisi `10.0f32`,
`20.0f32`, `30.0f32`, dan `40.0f32` gagal menghasilkan `100.0f32`
yang semestinya. Menambahkan siaran empat-jalur `3.0f32` dan `4.0f32` dapat
menggagalkan pemeriksaan penyimpanan bertipe saat membaca hasilnya. Untuk kode
interpreter yang memerlukan penjumlahan, konsumsi masukan dengan `to_array()`
dan akumulasikan elemen-elemennya secara eksplisit.

Di macOS, backend native dapat menurunkan operasi siaran larik tetap.
Program yang kemudian membaca larik kembalian melalui API vektor publik dapat
berhenti selama penurunan native dengan `UnprovenArrayStorage`.
:::

### Perbandingan → `Mask<N>` {#comparison-maskn}

Mensyaratkan `T: SimdElement + Ord`:

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Operasi kondisional melalui mask {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Acak / permutasi {#shuffle-permute}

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

| Operasi mask | Perilaku |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Semua `N` jalur aktif (`true`) |
| `Mask<N>.none() -> Mask<N>` | Tidak ada jalur aktif (`false`) |
| `m.count() -> USize` | Jumlah jalur yang aktif |
| `m.any() -> Bool` | `true` jika setidaknya satu jalur aktif |
| `m.all_active() -> Bool` | `true` jika setiap jalur aktif |
| `m.and(other: Mask<N>) -> Mask<N>` | AND logis per jalur |
| `m.or(other: Mask<N>) -> Mask<N>` | OR logis per jalur |
| `m.not() -> Mask<N>` | NOT logis per jalur |

---

## Flag fitur CPU (konstanta waktu kompilasi) {#cpu-feature-flags-compile-time-constants}

| Konstanta | Tipe | Kondisi target |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Batasi jalur spesifik arsitektur dengan `@cfg(target_feature = "...")` (atau periksa konstanta boolean pada waktu jalan/kompilasi), dan gunakan `load_unaligned` pada irisan sembarang (gunakan `load_aligned` hanya ketika pointer memenuhi `ptr.is_aligned_to(N * T.size)`):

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

Atribut `@multiversion` diurai dan dipertahankan pada deklarasi tanpa
memancarkan bodi multi-versi atau pengiriman CPUID saat runtime, sehingga fungsi
dikompilasi ke satu bodi tertulisnya saja. Untuk build yang tetap pada satu set
instruksi, gunakan `@target_feature` — lihat
[intrinsics → platform](/id/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Metadata kompilasi SIMT, deskriptor geometri peluncuran, dan intrinsik sisi
perangkat di `core.simd.gpu` (Cincin 1).

`GpuBackend` mencacah **target kompilasi** (`Cuda | Rocm | Metal | Vulkan`),
yang secara sengaja berbeda dari `core.math.gpu.GPUBackend` (ketersediaan
perangkat, yang mencakup `SYCL` dan `None`). `GpuDevice` dan `GpuBuffer<T>`
adalah rekaman deskriptor biasa — `GpuDevice` **bukan** deklarasi `context`,
dan `GpuBuffer<T>` membawa metadata pointer perangkat mentah tanpa metode alokasi
atau transfer sisi host di `core.simd.gpu`.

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

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` dan `GpuBlock` mengekspos bidang koordinat `public`; `GpuDevice`, `GpuConfig`, dan `GpuBuffer<T>` menjaga bidang-bidangnya tetap privat (konstruksi `GpuConfig` melalui metode pabriknya di bawah).

### Pembantu Grid & GpuBlock {#grid-gpublock-helpers}

| Konstruktor / Metode | Tanda tangan | Deskripsi |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | Grid 1D `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | Grid 2D `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | Grid 3D `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | Blok thread 1D `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | Blok thread 2D `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | Blok thread 3D `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Mengembalikan `self.x * self.y * self.z` |

### Pabrik konfigurasi {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB shared, blok 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (tensor core >= SM 70, async copy >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB shared, blok 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB shared, blok 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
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

### Intrinsik memori bersama {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Contoh — definisi kernel dan konfigurasi peluncuran {#example-kernel-definition-and-launch-configuration}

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

:::note{title="Memori perangkat sisi host dan pengiriman kernel"}
`core.simd.gpu` hanya mendefinisikan target kompilasi, geometri peluncuran,
dan intrinsik thread/memori-bersama sisi perangkat — modul ini tidak menyediakan
alokasi buffer sisi host (`GpuBuffer` tidak memiliki metode konstruktor/transfer)
atau sintaks peluncuran tiga-chevron (`<<<...>>>`) (bukan bagian dari
`grammar/verum.ebnf`). Untuk intrinsik memori GPU host, aliran, dan graf
tingkat rendah, lihat [`core.intrinsics.gpu`](/id/docs/stdlib/intrinsics#gpu).
:::

---

## Primitif pemindaian byte — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Pemindaian byte menggunakan perulangan skalar. Pembantu checksum dan pengodean
berbagi implementasi portabel di modul checksum dan encoding.

Mulai `crc32c_update` dengan nol dan teruskan hasil sebelumnya ke setiap pemanggilan
baru. Encoder menambahkan ke `out` dan mengembalikan jumlah byte yang ditambahkan.
Dekode mengembalikan hitungan tersebut saat berhasil. Masukan yang salah format membiarkan
`out` tidak berubah dan mengembalikan posisi galat yang diukur dalam byte. Gunakan
Base64 standar berbantalan (padded) dan huruf besar/kecil mana pun untuk masukan heksadesimal.

```verum
// Pencarian satu-byte
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Salah-satu-dari-banyak byte
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (indeks, jarum-mana)

// Penghenti tajuk HTTP (\r\n\r\n atau \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Substring — pencarian skalar melalui find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Validasi UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Lewati karakter struktural / spasi putih JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Encode/decode Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Encode/decode Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Kasus penggunaan:

| Primitif | Penggunaan kerangka kerja |
|---|---|
| `find_byte` | Pengurai tajuk HTTP/1.1 — mencari `\r\n`, `:`, `;` |
| `find_any_of` | JSON — mencari karakter struktural apa pun (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Deteksi akhir-tajuk-HTTP (satu pemanggilan) |
| `find_subslice` | Pencocokan prefiks router, pencarian jalur dalam buffer |
| `is_valid_utf8` | Dekode teks pada batas jaringan |
| `skip_whitespace` | Pra-lintasan pengurai JSON |
| `crc32c` | Integritas tajuk QUIC, checksum blok DB |
| `base64_encode/decode` | Autentikasi HTTP Basic, JWT, transpor biner |
| `hex_encode/decode` | Tampilan ringkasan hash, format wire bytea |

## Status implementasi {#implementation-status}

| Lapisan | Status / Keadaan | Rangkaian uji |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — dideklarasikan dengan operasi vektor/mask publik; backend LLVM saat ini menurunkan `SimdExtended` melalui fallback skalar satu-jalur | — |
| `core.simd.gpu` | `partial` — ADT data murni, pabrik konfigurasi, dan deklarasi intrinsik perangkat | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Cincin 2) | `stable` — pemindaian byte skalar portabel, validasi UTF-8, CRC-32C, pembantu Base64/Hex | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| Pengiriman fitur CPU runtime `@multiversion` | Belum diimplementasikan — diurai dan dipertahankan pada deklarasi; hanya satu bodi tertulis yang dikompilasi | — |

## Referensi silang {#cross-references}

- **[math → tensor](/id/docs/stdlib/math)** — operasi tensor yang dibangun di atas SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/id/docs/stdlib/intrinsics)** — fungsi intrinsik tingkat lebih rendah.
- **[Bahasa → atribut](/id/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
