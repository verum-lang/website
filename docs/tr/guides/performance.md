---
sidebar_position: 5
title: "Performans"
description: "Verum performansını ölçme, anlama ve iyileştirme."
locale: "tr"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/tr/docs/guides/performance"
---

# Performans {#performance}

Verum kodu hızlı başlar (LLVM AOT, CBGR kaçış analizi) ve hedefli
çabayla çok hızlı hale getirilebilir. Bu kılavuz, nasıl ölçüm
yapılacağını ve bu çabanın nereye harcanacağını kapsar.

## Hızlı başlangıç {#quick-start}

Sıcak iç döngü dilim veya sabit dizi parametrelerini açıkça Katman 1
`&checked` referanslarına yükseltin; böylece kaçış analizi sıfır CBGR denetim
ek yükünü garanti eder:

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## Verum’un hızı {#the-speed-of-verum}

Kutudan çıktığı haliyle beklenenler:

| İş yükü | C’ye göre çıta |
|---|---|
| Sıkı sayısal döngüler | 1× — eşitlik |
| İşaretçi ağırlıklı yapılar | 1× — eşitlik (CBGR denetimleri katman analiziyle elenir) |
| Eşzamansız / G/Ç bağımlı sunucular | Rust tokio ile karşılaştırılabilir |
| Matematik / tensör işlemleri | SIMD ile ≥1× |
| Ayırıcı ağırlıklı iş yükleri | Mimalloc sınıfı |

C ile eşitlik her iş yükü sınıfı için kabul çıtasıdır — 1×’in
altındaki bir karşılaştırma, yayımlanmış bir hedef değil kapatılmakta
olan bir hatadır. Tüm-program optimizasyonunun (füzyon, sanal çağrı
kaldırma, sınır denetimi eleme) bir C derleyicisinin görebileceğinden
daha fazlasını gördüğü durumlarda eşitlik üstü sonuçlar tasarım amacıdır.

Aralık içindeki değişkenlik, CBGR kaçış analizinin kendi kodunuzdaki
referansları ne kadar iyi yükselttiğini izler.

## Önce ölçün {#measure-first}

```bash
verum bench                              # tüm @bench işlevlerini çalıştır
verum profile --cpu [file.vr]            # geçen derleyici süresi
verum profile --memory [file.vr]         # derleyici referans katmanları ve statik maliyet modeli
verum profile --compilation [file.vr]    # aşama bazlı derleme süreleri
verum analyze --escape                   # referans katmanı yükseltme raporu
verum analyze --refinement               # iyileştirme kapsamı
verum build --timings                    # aşama bazlı derleme süresi
```

Karşılaştırmaları `verum bench` tarafından `benches/`, `tests/` ve `src/`
genelinde keşfedilen sıfır argümanlı `@bench` işlevleri olarak yazın:

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench`, sıfır argümanlı her `@bench` işlevini ısınma ve ölçüm
aşamaları boyunca çağırır ve medyan ile güven aralıklarını hesaplar.
(`verum bench` dışındaki programatik kod içi zamanlama donanımları için
`core.runtime.Bencher`, `Bencher.new()` ve `.iter(...)` yöntemlerini
sağlar.)

Profil çıkarmadan önce asla mikro optimizasyon yapmayın. Özellikle:

- **CBGR ek yükü genellikle sıfırdır** (`&checked T`’ye yükseltilir).
- **LLVM**, `[optimization] level = 3` (sürüm derlemeleri) altında **agresif satır içi yerleştirme yapar**.
- **`Iterator.fold` genellikle elle yazılmış bir döngü kadar hızlıdır.**

## İlk 5 kazanım {#the-top-5-wins}

### 1. Sürüm (release) kipini açın {#1-turn-on-release-mode}

```bash
verum build --release
```

Varsayılan hata ayıklama derlemeleri 2–20× daha yavaştır. Bu en büyük
tekil kazanımdır; her zaman sürüm derlemelerinde ölçüm yapın.

### 2. Sürüm profilinde LTO’yu etkinleştirin {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # daha az çeviri birimi = daha iyi satır içi yerleştirme

[lto]
enabled = true
mode = "thin"          # veya çok daha yüksek derleme maliyetiyle yüzde bir daha fazlası için "full"
```

`thin` LTO, LTO olmayan derlemeye göre ~2× derleme süresinde faydanın
çoğunu sağlar. `full` LTO, 5–10× derleme süresinde birkaç ekstra yüzde
ekler.

### 3. Hedefe özgü CPU {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # dağıtım yapacağınız makineler için
# veya belirli bir ISA tabanı için:
target_cpu = "x86_64-v3"
```

`native`, hedefte bulunan AVX2 / AVX-512 / BMI / FMA veya diğer
özelliklerin kilidini açar. Heterojen donanıma dağıtılan sürüm ikilileri
için sıcak işlevlerde `@multiversion` kullanın (aşağıya bakın).

### 4. CBGR katman yükseltmesi {#4-cbgr-tier-promotion}

`verum analyze --escape` sıcak bir işlevde düşük bir yükseltme oranı
gösteriyorsa, derleyicinin yerel kapsamı kanıtlayabileceği şekilde kodu
yeniden yazın. Yaygın kaçış nedenleri:

- Kapsamdan daha uzun yaşayan bir kayıtta referans saklamak (sahiplik
  için `Heap<T>` veya paylaşım için `Shared<T>` kullanın).
- Opak bir işleve referans geçirmek (derleyici ona ne olduğunu göremez).
- Tüm girdileri sahip olunan (owned) bir işlevden referans döndürmek
  (referansın ödünç alabileceği hiçbir şey yoktur).

Yeniden yazdıktan sonra açıkça `&checked T` isteyin — derleyici
yükseltmenin mümkün olduğunu doğrulayacaktır.

### 5. Doğru veri yapısını seçin {#5-choose-the-right-data-structure}

- **Küçük n’lerde doğrusal taramalar**: Küme karma maliyetini amorti edecek
  kadar büyüyene kadar `List<T>`, `Set<T>`’yi yener. Genel kural:
  < 16 öğe için `List` tercih edin.
- **Sıralı yineleme + arama**: `Map` yerine `BTreeMap`. Rust ile aynı
  O(log n) ve O(1) ödünleşimi.
- **Üretici/tüketici**: `Mutex<List<T>>` + `Condvar` yerine `channel`
  (MPSC) tercih edin.

## Hedefli optimizasyonlar {#targeted-optimisations}

### `core.simd` üzerinden açık SIMD {#explicit-simd-via-core-simd}

Açık SIMD, bilinen bir dağıtım hedefi gerektirir. Platform CPU özelliği
sorgusunun yürütülebilir bir uygulaması yoktur; bu nedenle
`@cfg(target_has_feature("avx2"))` hedefin AVX2’yi desteklediğini
doğrulayamaz. Komutları yalnızca dağıtım hedefi onları garanti
ettiğinde seçin.

Bkz. [`simd`](/tr/docs/stdlib/simd).

### `@multiversion` ile çalışma zamanı CPU dağıtımı {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Tek sürümlü derleme"}

`@multiversion` en az bir adlandırılmış `variant = "features"` girdisi
gerektirir; varyantları ön uç tarafından kaydedilir, ancak derleyici çalışma
zamanı CPUID dağıtımı olmadan tek bir derlenmiş gövde üretir.
Yürütülen tek sürüm bu olduğundan, varsayılan uygulamayı tek başına
eksiksiz ve doğru olacak şekilde yazın.

:::

### `@inline(always)` ve `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

İdareli kullanın — LLVM’nin kendi sezgisel kuralları çok iyidir. Bunları
yalnızca profillemenin önemli olduğunu gösterdiği durumlar için ayırın.

### Döngü açma ve vektörleştirme ipuçları {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // konumsal sayı N veya @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // veya konumsal @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Profil kılavuzlu optimizasyon {#profile-guided-optimisation}

Profil kılavuzlu optimizasyon (`--pgo`) `verum build` tarafından
desteklenmez. Sürüm derlemeleri için bunun yerine bağlantı zamanı
optimizasyonunu ve derleme profillerini kullanın:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build`, `--release`, `--profile <NAME>`, `--lto thin|full` ve
`--emit-*` inceleme bayraklarını (`--emit-llvm`, `--emit-asm`,
`--emit-bc`, `--emit-vbc`) sunar; komut satırında ne `--pgo` ne de
`--opt-level` kabul edilir.

## Bellek / ayırma {#memory-allocation}

### `Shared<T>` / `Heap<T>`’yi bilinçli kullanın {#use-shared-heap-deliberately}

Her `Heap.new` / `Shared.new` bir bellek ayırmadır. Çok sayıda kısa
ömürlü heap değeri oluşturan sıcak bir yol için şunları değerlendirin:

1. Yinelemeler arasında yeniden kullanılan **yerel bir arabellek**.
2. **Bir arena** (`core.mem.arena.GenerationalArena`) — parçalı sabitlemeli
   büyümeye ve O(1) toplu sıfırlamaya sahip, jenerik olmayan bir bayt
   yığın (bump) arenası.

### Parametrelerde `List<T>` yerine `&[T]` tercih edin {#prefer-t-over-list-in-parameters}

`&List<T>` almak, çağıranın somut bir `List`’e sahip olmasını gerektirir;
`&[T]` almak daha geneldir ve çağıranın bir dilim, dizi veya bir `List`’in
alt aralığını geçirmesine olanak tanır.

### Boyut biliniyorsa önceden ayırın {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

karşısında

```verum
let out: List<_> = iter.map(transform).collect();   // size_hint() üzerinden de doğru boyutlandırır
```

Yineleyici kesin bir boyut ipucuna sahipse ikinci biçim eşdeğer
olabilir. İkisini de profilleyin.

## Eşzamansız (async) performans {#async-performance}

### Bir `Mutex` koruması içinde `await` yapmayın {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` eşzamanlıdır (senkron) ve işletim sistemi
iş parçacığını engeller. `MutexGuard` korumasını bir `.await` noktası
boyunca tutmak işçi iş parçacığını engeller ve diğer görevleri sıraya
sokar. İhtiyacınız olan veriyi toplayın, korumayı bırakın, ardından
`await` yapın:

```verum
// Yapmayın
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // .await boyunca işçi iş parçacığını engeller
guard.commit(data);

// Yapın
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### CPU bağımlı işler için `spawn_blocking` kullanın {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Eşzamansız yürütücünün diğer görevleri işlemeye devam etmesi için bir
iş parçacığı havuzu iş parçacığı ayırır.

### Doğru yürütücüyü seçin {#pick-the-right-executor}

Eşzamansız zamanlayıcıyı `verum.toml` içinde `[runtime].async_scheduler`
altında yapılandırın. `work_stealing` varsayılandır (`multi_threaded` de
mevcuttur). Gecikmeye duyarlı tek iş parçacıklı iş yükleri (oyunlar,
GUI’ler, gömülü sistemler) için `single_threaded` seçin — her görev
uyanışındaki iş parçacıkları arası eşitleme ek yükünü kaldırır.

## Doğrulama performansı {#verification-performance}

### SMT kanıtlarını önbelleğe alın {#cache-smt-proofs}

Varsayılan olarak etkindir — sonuçlar yükümlülüğün SMT-LIB parmak izi
üzerinden anahtarlanır. Derlemeler arasında ~%85 isabet oranı tipiktir.
Denetleyin:

```bash
verum smt-stats
```

### Sınırsız niceleyicilerden kaçının {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)`, çözücüyü tetikleyiciler sentezlemeye zorlar.
Mümkün olduğunda niceleyiciyi sınırlayın: `forall x in 0..n. P(x)`.

### Yaygın yüklemleri yansıtın (reflect) {#reflect-common-predicates}

10 satırlık bir yüklemi 50 farklı iyileştirmenin içine satır içi
yerleştirmek yerine, onu yansıtılmış (reflected) bir işleve ayırın.
Çözücü aksiyomu yükümlülükler arasında yeniden kullanır.

## Derleme zamanı performansı {#compile-time-performance}

Temiz derlemelerde `verum build` yavaşsa:

```toml
[profile.dev]
codegen_units = 256      # daha fazla paralellik
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` zamanın nereye gittiğini gösterir. Tipik sıcak
noktalar:

- Jenerik ağırlıklı kodda anlamsal analiz ve CBGR kaçış analizi.
- Çok sayıda `@verify(formal)` işlevi büyük yükümlülükler taşıdığında
  biçimsel doğrulama.
- LTO `full` olduğunda yerel AOT alçaltma (VBC’den LLVM’ye).

## Ayrıca bakınız {#see-also}

- **[intrinsics](/tr/docs/stdlib/intrinsics)** — alt düzey performans
  ilkelleri.
- **[simd](/tr/docs/stdlib/simd)** — taşınabilir vektörleştirme.
- **[Sorun giderme](/tr/docs/guides/troubleshooting)** — performans
  felaket derecede kötü olduğunda.
- **[Mimari → çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)**
  — yorumlayıcı / AOT yürütme modeli, CBGR güvenlik katmanları ve beş
  çalışma zamanı profili.
