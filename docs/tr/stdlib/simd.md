---
sidebar_position: 2
title: simd
description: "Taşınabilir SIMD — Vec<T,N>, Mask<N>, aritmetik, indirgeme, karıştırma (shuffle), toplama/dağıtma (gather/scatter), GPU."
status: regression-only
locale: "tr"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/tr/docs/stdlib/simd"
---

# `core.simd` — Taşınabilir SIMD {#core-simd-portable-simd}

Platform gönderimli vektörleştirilmiş veri türleri.

:::caution{title="Yürütme desteği"}
Yorumlayıcı, bir `Vec<T, N>` türünün tüm şeritlerini sabit dizisi
üzerinden oluşturur ve okur. Aritmetik ve indirgeme içsel işlevleri
skaler yazmaçlar kullanır. Yerel derleme de döndürülen bir dizinin
depolamasını kanıtlarken durabilir. Aşağıdaki oluşturma ve indirgeme
bölümlerine bakın.
:::

| Dosya | İçindekiler |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, aritmetik, indirgeme, karşılaştırma, karıştırma, toplama/dağıtma, CPU bayrakları |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, aygıt içsel işlevleri |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, Base64/Hex yardımcıları |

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

### Takma adlar (en sık kullanılan genişlikler) {#aliases-most-commonly-used-widths}

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit — aynı eleman türleri, iki kat şerit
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
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // skaler yayınlama
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // hizalı
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

Şerit dizisi özeldir. `from_array` tam olarak `T` türünde `N` eleman alır
ve `to_array` vektörü tüketir. `splat` argümanını bir kez değerlendirir
ve tüm `N` konumuna yayınlar. Örneğin yorumlayıcı, binary32 negatif
sıfırının işaret bitini dört şeridin her birinde korur.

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

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, tek yuvarlama
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### İndirgeme {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Çok şeritli aritmetik ve indirgemeler"}
`10.0f32`, `20.0f32`, `30.0f32` ve `40.0f32` içeren dört şeritli bir
vektörün skaler indirgemesi gereken `100.0f32` sonucunu üretemez.
`3.0f32` ve `4.0f32` dört şeritli yayınlarının toplanması, sonuç okunurken
türlendirilmiş bir depolama denetiminde başarısız olabilir. Toplam
gerektiren yorumlayıcı kodları için girdiyi `to_array()` ile tüketin ve
elemanları açıkça toplayın.

macOS'ta yerel arka uç sabit dizi yayınlama işlemini alçaltabilir (lower).
Ardından herkese açık vektör API'si üzerinden döndürülen bir diziyi okuyan
bir program, yerel alçaltma sırasında `UnprovenArrayStorage` ile durabilir.
:::

### Karşılaştırma → `Mask<N>` {#comparison-mask}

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

// Takma adlar
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| maske işlemi |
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

## CPU özellik bayrakları (derleme zamanı sabitleri) {#cpu-feature-flags-compile-time-constants}

| yetkinlik sabiti | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Koşullu derleme için `@cfg` ile kullanılır:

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

`@multiversion` özniteliği, çok sürümlü gövdeler veya çalışma zamanı CPUID
gönderimi üretilmeden bildirimler üzerinde ayrıştırılır ve korunur; bu
nedenle işlev yalnızca yazıldığı tek gövdeye derlenir. Tek bir komut
kümesine sabitlenmiş bir derleme için `@target_feature` kullanın — bkz.
[içsel işlevler → platform](/tr/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

`@kernel` işlevleri ve aygıt orkestrasyonu için SIMT ilkelleri.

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

type Grid     is { x: Int, y: Int, z: Int };
type GpuBlock is { x: Int, y: Int, z: Int };
```

### Grid ve GpuBlock yardımcıları {#grid-gpublock-helpers}

| başlatma geometrisi |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Yapılandırma fabrikaları {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // yokla ve seç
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

### Paylaşılan bellek {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Örnek — eleman bazlı vektör toplama {#example-element-wise-vector-addition}

:::caution{title="Aşağıdaki başlatma satırı derlenmez"}

Bu bloktaki `<<<…>>>` çağrısı dışındaki her şey ayrıştırılır: `@kernel`
gövdeleri ayrıştırılır ve denetlenirken, konak tarafı üçlü şivron
başlatma sözdizimi desteklenmez.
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

    // DERLEME HATASI: desteklenmeyen sözdizimi. Üçlü şivron başlatma (`<<<grid, block>>>`)
    // `grammar/verum.ebnf` parçası değildir.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Bayt tarama ilkelleri — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Bayt taramaları skaler döngüler kullanır. Sağlama toplamı ve kodlama
yardımcıları, sağlama toplamı ve kodlama modüllerindeki taşınabilir
gerçeklemeleri paylaşır.

`crc32c_update` çağrısını sıfırla başlatın ve her yeni çağrıya önceki
sonucunu geçin. Kodlayıcılar `out` sonuna ekleme yapar ve eklenen bayt
sayısını döndürür. Kod çözme, başarılı olduğunda bu sayıyı döndürür.
Hatalı biçimlendirilmiş bir girdi `out` değerini değiştirmeden bırakır ve
bayt cinsinden ölçülen bir hata konumu döndürür. Doldurulmuş (padded)
standart Base64 ve onaltılık girdi için büyük veya küçük harf kullanın.

```verum
// Tek bayt arama
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Birçok bayttan herhangi biri
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (dizin, hangi-iğne)

// HTTP başlık sonlandırıcısı (\r\n\r\n veya \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Alt dize — iki yönlü + SIMD blok taraması
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 doğrulaması
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON yapısal karakter / boşluk atlama
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Base64 kodlama/kod çözme
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Hex kodlama/kod çözme
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Kullanım senaryoları:

| İlkel | Çerçeve kullanımı |
|---|---|
| `find_byte` | HTTP/1.1 başlık ayrıştırıcısı — `\r\n`, `:`, `;` bulma |
| `find_any_of` | JSON — herhangi bir yapısal karakteri bulma (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | HTTP başlık sonunu algılama (tek çağrı) |
| `find_subslice` | Yönlendirici öneki eşleştirme, arabellekte yol bulma |
| `is_valid_utf8` | Ağ sınırında metin kod çözme |
| `skip_whitespace` | JSON ayrıştırıcısı ön geçişi |
| `crc32c` | QUIC başlık bütünlüğü, DB blok sağlama toplamları |
| `base64_encode/decode` | HTTP Basic kimlik doğrulaması, JWT, ikili aktarım |
| `hex_encode/decode` | Özet (hash-digest) görüntüleme, bytea iletim biçimi |

## Gerçekleştirim durumu {#implementation-status}

| Katman | Durum |
|---|---|
| `Vec<T, N>` / `Mask<N>` türleri | Herkese açık vektör ve maske işlemleriyle bildirildi (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| Tüm tam/kayan nokta ilkelleri için `SimdElement` `implement` blokları | Gerçeklendi |
| `@intrinsic("simd_*")` bildirimleri | `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` dahil bildirildi |
| **LLVM arka ucunun `<N x T>` vektör işlemlerine alçaltılması** | **Tek şeritli skaler geri dönüş** — `SimdExtended`, VBC (Verum bayt kodu) iletim biçiminin eleman türü `T` veya şerit sayısı `N` bilgisini taşımaması nedeniyle skaler `f64` geri dönüş işlemlerine alçalır; çok şeritli vektör depolamaları yazmaları sessizce düşürmek yerine işlemi iptal eder |
| `@multiversion` çalışma zamanı CPU özelliği gönderimi | Gerçeklenmedi (yalnızca ayrıştırılan öznitelik; yazılan tek gövde derlenir) |
| SIMD olmayan hedefler için SWAR geri dönüşü | Gerçeklenmedi (`core.simd.bytes` içinde skaler bayt döngüleri) |
| Üst düzey bayt tarama yardımcıları (`core.simd.bytes`) | Taşınabilir skaler döngülerle gerçeklendi |

## Çapraz başvurular {#cross-references}

- **[math → tensör](/tr/docs/stdlib/math)** — SIMD/GPU üzerine kurulu tensör işlemleri.
- **[içsel işlevler → simd / gpu / düşük düzey](/tr/docs/stdlib/intrinsics)** — alt düzey içsel işlevler.
- **[Dil → öznitelikler](/tr/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.