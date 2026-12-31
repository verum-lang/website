---
sidebar_position: 2
title: simd
description: "Taşınabilir SIMD — Vec<T,N>, Mask<N>, aritmetik, indirgeme, karıştırma (shuffle), toplama/dağıtma (gather/scatter), GPU."
status: partial
status_detail: "core-tests/simd/bytes yorumlayıcı altında stable durumundadır ve core-tests/simd/gpu üstveri türleri için kısmi yorumlayıcı kapsamına sahiptir; donanım vektör indirmesi ve yerel dizi-dönüş depolama kanıtları izlenmektedir."
locale: "tr"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/tr/docs/stdlib/simd"
---

# `core.simd` — Taşınabilir SIMD {#core-simd-portable-simd}

Platform yönlendirmeli vektörleştirilmiş veri türleri, GPU çekirdek üstverisi
ve içsel işlevleri ile taşınabilir bayt tarama yardımcıları.

### SIMD yüzeyi seçme {#choosing-a-simd-surface}

| İhtiyaç | Modül | Neden |
|---|---|---|
| Bayt arama, UTF-8 denetimleri, CRC-32C, Base64/Hex | `core.simd.bytes` | Kararlı yorumlayıcı kapsamına sahip taşınabilir bayt düzeyinde yordamlar |
| Taşınabilir sabit genişlikli vektör şeritleri ve maskeleri | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Şerit bazlı aritmetik, karıştırma, karşılaştırma ve indirgemeler |
| GPU aygıt/ızgara/arabellek üstverisi ve içsel işlevleri | `core.simd.gpu` | Çekirdek başlatma geometrisi (`Grid`, `GpuBlock`) ve arabellek tanımlayıcıları |
| Üst düzey doğrusal cebir veya tensörler | [`core.math`](./math.md) (`linalg`, `tensor`) | Matris ayrıştırmaları, adımlı görünümler ve otomatik türevlendirme |

## Hızlı başlangıç {#quick-start}

Taşınabilir sağlama toplamları ve arabellek kodekleri için `core.simd.bytes` ile başlayın:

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

### Halka katmanlaması {#ring-layering}

| Modül | Halka | Bağımlılıklar | İçerik |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Halka 1 (`platform`, bütünleşik)** | Yalnızca temel ve içsel işlevler | `SimdElement`, `Vec<T, N>`, `Mask<N>`, CPU özellik sabitleri ve `core.simd.gpu` çekirdek türleri ile aygıt içsel işlevleri. |
| `core.simd.bytes` | **Halka 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Üst düzey bayt taramaları (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C ve Base64/Hex arabellek yardımcıları. |

:::caution{title="Yürütme desteği"}
Yorumlayıcı, bir `Vec<T, N>` türünün tüm şeritlerini sabit dizisi
üzerinden oluşturur ve okur. Aritmetik ve indirgeme içsel işlevleri
skaler yazmaçlar kullanır. Yerel derleme de döndürülen bir dizinin
depolamasını kanıtlarken durabilir. Aşağıdaki oluşturma ve indirgeme
bölümlerine bakın.
:::

| Dosya | Halka | İçindekiler |
|---|---|---|
| `mod.vr` | Halka 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, aritmetik, indirgeme, karşılaştırma, karıştırma, toplama/dağıtma, CPU özellik sabitleri |
| `gpu.vr` | Halka 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, aygıt ve paylaşılan bellek içsel işlevleri |
| `bytes.vr` | Halka 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, Base64/Hex yardımcıları |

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

### Takma adlar (en yaygın kullanılan genişlikler) {#aliases-most-commonly-used-widths}

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit — same element types, twice the lanes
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

### Oluşturma {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // broadcast scalar
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

Şerit dizisi özeldir. `from_array`, `T` türünde tam olarak `N` öğe alır ve
`to_array` vektörü tüketir. `splat` argümanını bir kez değerlendirir ve tüm
`N` konumlara yayar. Örneğin, yorumlayıcı dört şeridin her birinde binary32
negatif sıfırın işaret bitini korur.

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

### Aritmetik {#arithmetic}

`T: SimdElement + Numeric` gerektirir:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, single rounding
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### İndirgeme {#reduction}

`T: SimdElement + Numeric` gerektirir:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::warning{title="Çok şeritli aritmetik ve indirgemeler"}
`10.0f32`, `20.0f32`, `30.0f32` ve `40.0f32` içeren dört şeritli bir vektörün
skaler indirgemesi gereken `100.0f32` değerini üretemez. `3.0f32` ve
`4.0f32` değerlerinin dört şeritli yayınlarını (broadcast) toplamak, sonucu
okurken türlenmiş bir depolama denetiminde başarısız olabilir. Toplam
gerektiren yorumlayıcı kodunda girdiyi `to_array()` ile tüketin ve öğeleri
açıkça toplayın.

macOS üzerinde yerel arka uç, sabit dizi yayın işlemini alçaltabilir.
Ardından döndürülen bir diziyi genel vektör API'si üzerinden okuyan bir
program, yerel alçaltma sırasında `UnprovenArrayStorage` ile durabilir.
:::

### Karşılaştırma → `Mask<N>` {#comparison-maskn}

`T: SimdElement + Ord` gerektirir:

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Maskeler üzerinden koşullu işlemler {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Karıştırma / permütasyon {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Toplama / dağıtma {#gather-scatter}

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

// Aliases
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| Maske işlemi | Davranış |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Tüm `N` şeritler etkin (`true`) |
| `Mask<N>.none() -> Mask<N>` | Hiçbir şerit etkin değil (`false`) |
| `m.count() -> USize` | Etkin şerit sayısı |
| `m.any() -> Bool` | En az bir şerit etkinse `true` |
| `m.all_active() -> Bool` | Her şerit etkinse `true` |
| `m.and(other: Mask<N>) -> Mask<N>` | Şerit bazında mantıksal VE |
| `m.or(other: Mask<N>) -> Mask<N>` | Şerit bazında mantıksal VEYA |
| `m.not() -> Mask<N>` | Şerit bazında mantıksal DEĞİL |

---

## CPU özellik bayrakları (derleme zamanı sabitleri) {#cpu-feature-flags-compile-time-constants}

| Sabit | Tür | Hedef koşulu |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Mimariye özgü yolları `@cfg(target_feature = "...")` ile kapılayın (veya
çalışma zamanında/derleme zamanında boole sabitlerini inceleyin) ve
rastgele dilimlerde `load_unaligned` kullanın (`load_aligned` işlevini
yalnızca işaretçi `ptr.is_aligned_to(N * T.size)` koşulunu sağladığında
kullanın):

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

`@multiversion` özniteliği çok sürümlü gövdeler veya çalışma zamanı CPUID
dağıtımı üretmeden bildirimler üzerinde ayrıştırılır ve korunur; bu nedenle
işlev tek yazılı gövdesine derlenir. Tek bir komut kümesine sabitlenmiş bir
derleme için `@target_feature` kullanın — bkz.
[intrinsics → platform](/tr/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

`core.simd.gpu` (Halka 1) içindeki SIMT derleme üstverisi, başlatma geometrisi
tanımlayıcıları ve aygıt tarafı içsel işlevleri.

`GpuBackend` **derleme hedeflerini** (`Cuda | Rocm | Metal | Vulkan`)
sıralar ve `core.math.gpu.GPUBackend` (aygıt kullanılabilirliği; `SYCL` ve
`None` içerir) türünden bilinçli olarak ayrıdır. `GpuDevice` ve
`GpuBuffer<T>` düz tanımlayıcı kayıtlarıdır — `GpuDevice` bir `context`
bildirimi **değildir** ve `GpuBuffer<T>`, `core.simd.gpu` içinde konak
tarafı ayırma veya aktarım yöntemleri olmadan ham aygıt işaretçisi
üstverisi taşır.

### Türler {#types}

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

`Grid` ve `GpuBlock` türleri `public` koordinat alanlarını dışa açar; `GpuDevice`, `GpuConfig` ve `GpuBuffer<T>` alanlarını gizli tutar (`GpuConfig` değerini aşağıdaki fabrika yöntemleri aracılığıyla oluşturun).

### Grid ve GpuBlock yardımcıları {#grid-gpublock-helpers}

| Kurucu / Yöntem | İmza | Açıklama |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | 1B ızgara `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | 2B ızgara `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | 3B ızgara `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | 1B iş parçacığı bloğu `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | 2B iş parçacığı bloğu `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | 3B iş parçacığı bloğu `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | `self.x * self.y * self.z` değerini döndürür |

### Yapılandırma fabrikaları {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB shared, block 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (tensor cores >= SM 70, async copy >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB shared, block 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB shared, block 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### İş parçacığı içsel işlevleri (`@device(gpu)` kapsamı içinde) {#thread-intrinsics-inside-device-gpu-scope}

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

### Paylaşılan bellek içsel işlevleri {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Örnek — çekirdek tanımı ve başlatma yapılandırması {#example-kernel-definition-and-launch-configuration}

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

:::note{title="Konak tarafı aygıt belleği ve çekirdek dağıtımı"}
`core.simd.gpu` yalnızca derleme hedeflerini, başlatma geometrisini ve
aygıt tarafı iş parçacığı/paylaşılan bellek içsel işlevlerini tanımlar —
konak tarafı arabellek ayırma (`GpuBuffer` kurucu veya aktarım yöntemlerine
sahip değildir) ya da üçlü köşeli ayraç (`<<<...>>>`) başlatma sözdizimi
(`grammar/verum.ebnf` parçası değildir) sağlamaz. Alt düzey konak GPU
belleği, akış ve grafik içsel işlevleri için
[`core.intrinsics.gpu`](/tr/docs/stdlib/intrinsics#gpu) sayfasına bakın.
:::

---

## Bayt tarama ilkelleri — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Bayt taramaları skaler döngüler kullanır. Sağlama toplamı ve kodlama
yardımcıları, sağlama toplamı ve kodlama modüllerindeki taşınabilir
gerçeklemeleri paylaşır.

`crc32c_update` çağrısına sıfırla başlayın ve önceki sonucunu her yeni
çağrıya geçirin. Kodlayıcılar `out` sonuna ekler ve eklenen bayt sayısını
döndürür. Kod çözme başarı durumunda bu sayımı döndürür. Hatalı biçimlendirilmiş
bir girdi `out` içeriğini değiştirmeden bırakır ve bayt cinsinden ölçülen
bir hata konumu döndürür. Doldurulmuş standart Base64 ve onaltılık girdi
için herhangi bir harf büyüklüğü kullanın.

```verum
// Single-byte search
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Any-of-many bytes
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (index, which-needle)

// HTTP header terminator (\r\n\r\n or \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Substring — scalar search over find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 validation
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON structural-char / whitespace skip
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Base64 encode/decode
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Hex encode/decode
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Kullanım senaryoları:

| İlkel | Çatı kullanımı |
|---|---|
| `find_byte` | HTTP/1.1 üstbilgi ayrıştırıcısı — `\r\n`, `:`, `;` bul |
| `find_any_of` | JSON — herhangi bir yapısal karakteri bul (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | HTTP üstbilgilerinin sonu algılaması (tek çağrı) |
| `find_subslice` | Yönlendirici-önek eşleşmesi, arabellekte yol bulma |
| `is_valid_utf8` | Ağ sınırında metin kod çözme |
| `skip_whitespace` | JSON ayrıştırıcı ön geçişi |
| `crc32c` | QUIC üstbilgi bütünlüğü, DB blok sağlama toplamları |
| `base64_encode/decode` | HTTP Basic auth, JWT, ikili aktarım |
| `hex_encode/decode` | Özet gösterimi, bytea iletim biçimi |

## Gerçekleştirim durumu {#implementation-status}

| Katman | Durum | Test paketi |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — genel vektör/maske işlemleriyle bildirilmiştir; LLVM arka ucu şu anda `SimdExtended` işlemlerini tek şeritli skaler geri dönüşle alçaltır | — |
| `core.simd.gpu` | `partial` — saf veri ADT'leri, yapılandırma fabrikaları ve aygıt içsel işlev bildirimleri | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Halka 2) | `stable` — taşınabilir skaler bayt taramaları, UTF-8 doğrulaması, CRC-32C, Base64/Hex yardımcıları | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| `@multiversion` çalışma zamanı CPU özelliği dağıtımı | Gerçekleştirilmemiştir — bildirimlerde ayrıştırılır ve korunur; tek yazılı gövde derlenir | — |

## Çapraz başvurular {#cross-references}

- **[math → tensör](/tr/docs/stdlib/math)** — SIMD/GPU üzerine kurulu tensör işlemleri.
- **[intrinsics → simd / gpu / lowlevel](/tr/docs/stdlib/intrinsics)** — daha alt düzey içsel işlevler.
- **[Dil → öznitelikler](/tr/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
