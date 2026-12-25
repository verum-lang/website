---
sidebar_position: 5
title: "Performans"
description: "Verum performansını ölçme, anlama ve iyileştirme."
locale: "tr"
canonicalId: "guides/performance"
canonicalSha256: "d41a32ef8b94e960"
slug: "/tr/docs/guides/performance"
---

# Performans {#performance}

Verum kodu hızlı başlar (LLVM AOT, CBGR kaçış analizi) ve hedefli
çabayla çok hızlı hale getirilebilir. Bu kılavuz, nasıl ölçüm
yapılacağını ve bu çabanın nereye harcanacağını kapsar.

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

`Bencher` yardımcısıyla karşılaştırmalar yazın:

```verum
@bench
fn bench_sort_10k(b: &mut Bencher) {
    let data = generate_test_vec(10_000);
    b.iter(|| data.clone().sorted());
}
```

Profil çıkarmadan önce asla mikro optimizasyon yapmayın. Özellikle:

- **CBGR ek yükü genellikle sıfırdır** (`&checked T`’ye yükseltilir).
- **LLVM**, `optimize = "aggressive"` altında **agresif satır içi yerleştirme yapar**.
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
lto = "thin"           # veya çok daha yüksek derleme maliyetiyle yüzde bir daha fazlası için "full"
codegen-units = 1      # daha az çeviri birimi = daha iyi satır içi yerleştirme
```

`thin` LTO, LTO olmayan derlemeye göre ~2× derleme süresinde faydanın
çoğunu sağlar. `full` LTO, 5–10× derleme süresinde birkaç ekstra yüzde
ekler.

### 3. Hedefe özgü CPU {#3-target-specific-cpu}

```toml
[build]
target-cpu = "native"       # dağıtım yapacağınız makineler için
# veya belirli bir ISA tabanı için:
target-cpu = "x86_64-v3"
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
@multiversion
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Tek sürümlü derleme"}

Öznitelik kabul edilir ve varyantları kaydedilir, ancak derleyici çalışma
zamanı CPUID dağıtımı olmadan tek bir derlenmiş gövde üretir.
Yürütülen tek sürüm bu olduğundan, varsayılan uygulamayı tek başına
eksiksiz ve doğru olacak şekilde yazın.

:::

### `@inline(always)` ve `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

İdareli kullanın — LLVM’nin kendi sezgisel kuralları çok iyidir. Bunları
yalnızca profillemenin önemli olduğunu gösterdiği durumlar için ayırın.

### Döngü açma ve vektörleştirme ipuçları {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(factor = 4)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(lanes = 8)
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
2. **Bir arena** (`GenerationalArena<T>`) — başta tek bir ayırma,
   O(1) toplu serbest bırakma.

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

Kilit üzerinden her şeyi sıraya sokar. Bunun yerine: ihtiyacınız olan
veriyi toplayın, korumayı bırakın, ardından `await` yapın.

```verum
// Yapmayın
let mut guard = mu.lock().await;
let data = guard.fetch_or_load().await;     // diğer çağıranları engeller
guard.commit(data);

// Yapın
let info;
{
    let mut g = mu.lock().await;
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().await;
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

`full` varsayılandır. Gecikmeye duyarlı tek iş parçacıklı iş yükleri
(oyunlar, GUI’ler, gömülü sistemler) için `single_thread` deneyin — her
görev uyanışındaki eşitleme ek yükünü kaldırır.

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
codegen-units = 256      # daha fazla paralellik
lto = "off"
incremental = true

[profile.release]
codegen-units = 16
lto = "thin"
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
