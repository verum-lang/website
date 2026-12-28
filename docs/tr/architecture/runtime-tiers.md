---
sidebar_position: 4
title: Çalışma Zamanı Katmanları ve Profilleri
description: "Yürütme kipleri (yorumlayıcı ve AOT), CBGR güvenlik katmanları ve standart kütüphanenin düzenlendiği altı çalışma zamanı profili — her eksende nelerin gerçeklendiği belirtilerek."
locale: "tr"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "888d9d6571a0ef0f"
slug: "/tr/docs/architecture/runtime-tiers"
---

# Çalışma Zamanı Katmanları ve Profilleri {#runtime-tiers-and-profiles}

Bir Verum programının nasıl çalıştığını üç bağımsız eksen belirler. Bunlar
sıklıkla birbirine karıştırılır; bu sayfa bunları birbirinden ayrı tutar.

| Eksen                           | Neyi seçer                                                  | Nerede yer alır                          |
|---------------------------------|-------------------------------------------------------------|------------------------------------------|
| **Yürütme kipi**                | yorumlanan VBC ve önceden derlenmiş yerel kod               | `--interp` / `--aot`, `[codegen].tier`   |
| **CBGR güvenlik katmanı**       | ne kadar çalışma zamanı bellek güvenliği denetimi üretileceği | Referans sözdizimi ve derleyici analizi |
| **Çalışma zamanı profili**      | hedefinizin çalışma zamanının hangi alt kümesini destekleyebileceği | Derleme zamanında `@cfg(runtime = "...")` |

Sayfanın geri kalanı her ekseni sırayla ele alır ve ardından bunların
nasıl birleştiğini açıklar.

## Hızlı başlangıç {#quick-start}

Çalışma zamanı katmanları arasında bit düzeyinde özdeş sonuçları doğrulamak için aynı deterministik sayısal çekirdeği Katman 0 (`verum run --interp`) ve Katman 1 (`verum run --aot`) üzerinde yürütün:

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## Eksen 1 — Yürütme kipi {#axis-1-execution-mode}

Verum, VBC yorumlama ve önceden (AOT) yerel derleme sunar. `verum check`
kaynağı yürütmeden denetler; üçüncü bir yürütme katmanı değildir.

| Kip | Komut | Sonuç |
|---|---|---|
| Yorumlayıcı | `verum run --interp app.vr` | VBC'ye derler ve yorumlayıcıda yürütür. |
| AOT | `verum run --aot app.vr` | LLVM aracılığıyla yerel yürütülebilir dosya derler ve çalıştırır. |
| Yalnızca denetim | `verum check app.vr` | Programı çalıştırmadan kaynak tanılamalarını bildirir. |

Proje yürütmesinde, açık bir CLI kipi `[codegen].tier` değerine göre
önceliklidir. Bölüm veya `tier` anahtarı atlandığında bile varsayılan proje
değeri `"aot"` olur. Bir projeyi yorumlayıcı üzerinden çalıştırmak için
`tier = "interpret"` ayarlayın veya `--interp` bayrağını geçirin. `--release`
derleme ayarlarını seçer; yapılandırılmış yürütme kipini geçersiz kılmaz.

`verum run app.vr` gibi açık bir dosya çağrısı varsayılan olarak
yorumlayıcıyı kullanır. Arka uçları karşılaştırırken açık bayraklar kullanın.

**Bilinen sınırlama:** yorumlayıcı ve yerel davranış tam olarak birbirinin
yerine geçebilir değildir. Genel çağrılabilir zincirler, içe aktarılmış tür
bilgileri, panik işleme ve sahip olunan kaynak temizliği hâlâ başarısız
olabilen durumlara sahiptir. Başarılı bir yorumlayıcı çalıştırması yerel
programı doğrulamaz. Bekleyen derleyici değişiklikleri yayımlanmış bir
eşdeğerlik garantisi değildir.

### Yorumlayıcı — VBC {#interpreter-vbc}

VBC yorumlayıcısı, bir LLVM derleme adımı olmadan bayt kodunu yürütür.
Etkileşimli geliştirme, REPL ve kaynak düzeyindeki denetimler için
kullanışlıdır. Başlatma ve yürütme maliyeti programa ve yüklediği standart
kütüphane kodunun miktarına bağlıdır.

Yorumlayıcı, oluşturulma anında güven varsayımını bildirir. **Esnek
(lenient)** yükleme, bu süreçte derleyiciden yeni çıkmış bayt kodu içindir;
**doğrulanmış (validated)** yükleme ise diskten, ağdan veya paylaşılan bir
cog arşivinden gelen bayt kodu üzerinde yönerge başına bayt kodu
doğrulayıcısının yanı sıra içerik ve bağımlılık sağlama toplamı doğrulaması
çalıştırır. Bkz. **[VBC Bayt Kodu → Modül yükleme güven
sınırı](/tr/docs/architecture/vbc-bytecode#module-load-trust-boundary)**.

#### Yerel yakalama katmanı {#native-intercept-layer}

Yorumlayıcı, belirli standart kütüphane çağrılarını bayt kodu gövdelerini
çalıştırmadan önce yerel olarak çözümler. Bu katmandan iki yüzey sınıfı
geçer:

  - *Sistem çağrısı biçimli yüzeyler* — dosya G/Ç, ortam değişkeni
    işlemleri, stdin / stdout, kabuk süreci başlatma, ağ iletişimi.
    Yorumlayıcı bu çağrıları konak taraflı çalışma zamanı işleyicileri
    aracılığıyla karşılar. Ağ iletişimi dahil bazıları Rust `std` ve
    libc kullanır. Bu, temiz hedef CLI uyumluluğu ve AOT ile aynı API
    anlambilimi koşuluyla konak yorumlayıcısı için serbesttir. Yerel
    yakalama, doğrudan bir sistem çağrısı anlamına gelmez; bkz. [ayrı
    konak ve AOT sözleşmeleri](/tr/docs/architecture/no-libc-architecture).
  - *Kanonik standart kütüphane fabrikaları* — sözleşmesi sabitlenmiş
    iyi bilinen kurucular (`Path.new`, `Text.new`, `Text.with_capacity`,
    `Text.from_str`, `Text.from_char`, …). Yorumlayıcı standart kütüphane
    gövdesini yeniden yürümeden kanonik değeri döndürür.

Yerel yakalama katmanı tarafından işlenen yüzeyler:

| Yüzey             | Örnekler                                               |
|-------------------|--------------------------------------------------------|
| Kabuk (Shell)     | `sh#"..."`, `sh_check`, `sh`                           |
| Dosya sistemi     | `core.io.fs.*` serbest fonksiyonları                   |
| Ortam             | `core.base.env.var`, `set_var`, `remove_var`           |
| Stdin             | `read_line`, `read_int`, `read_to_end`                 |
| Path / PathBuf    | `Path.new`, `PathBuf.from`, özgü yol yöntemleri        |
| Text fabrikaları  | `Text.new`, `Text.with_capacity`, `Text.from_str`, …   |
| Süreç             | `Process.spawn`, `Command.*`                           |

Bu yakalamalar bayt kodu gövdeleriyle aynı API sözleşmelerini gerçeklemek
üzere tasarlanmıştır. Yine de bir yorumlayıcı sonucu yerel koddan farklı
bir gerçeklenimi çalıştırabilir; ayrım önemli olduğunda her ikisini de
doğrulayın.

:::note{title="Yorumlayıcı geri dönüş kümesi"}

Tasarım gereği yorumlayıcı, yerel araç zincirleri gerektiren üç özellik
ailesi için `NotImplemented` döndürür:

- **GPU gönderimi** — gerçek `@device(GPU)` çekirdek başlatma. Uygun
  GPU arka ucuyla (`metal`, `cuda`, `rocm`, `vulkan`) `verum run --aot --gpu`
  veya `verum build` kullanın.
- **Dinamik FFI çözümlemesi** — `dlopen`/`LoadLibrary` tarzı sembol arama.
  Bağlama zamanında çözümlenen statik `extern "C"` bildirimleri AOT içinde
  çalışır.
- **ML `vmap` / `pmap`** — vektörleştirilmiş/paralel eşlenmiş çekirdek
  JIT'leri. Tensör işlemi derleme yoluyla AOT kullanın.

Diğer özellikler de arka uca özgü doğrulama gerektirir. Özellikle güncel
[eşzamansız değerlendirme sözleşmesine](/tr/docs/language/async-concurrency#async-functions)
bakın.

:::

### AOT — LLVM {#aot-llvm}

Yerel yol VBC'yi LLVM üzerinden indirger ve yürütülebilir bir dosya bağlar.
Yerel dağıtım, kod üretimi ve kaynak davranışını değerlendirmek için bunu
kullanın. LLVM eniyilemesi, hedef desteği ve bağlama yapılandırması
[codegen](/tr/docs/architecture/codegen) sayfasında açıklanmıştır.

**Doğrulanmış davranış:** AOT yürütme açıkça istendiğinde, bir derleme
hatası kaynağı yorumlayıcı üzerinden çalıştırmak yerine hata döndürür.
Yerel kabul için çıkış durumunu ve tanılamaları denetleyin ve yeni
derlenmiş bir yürütülebilir dosyanın çalıştığını doğrulayın. Daha eski bir
derlemedeki yorumlayıcı geri dönüşünden alınan çıktı yerel yolu doğrulamaz.

## Çift yollu derleme (CPU ve GPU) {#dual-path-compilation-cpu-vs-gpu}

MLIR bir katman değildir. **Yalnızca GPU yolu için** kullanılır. CPU kodu
doğrudan LLVM üzerinden indirgenir:

```mermaid
flowchart TD
    VBC[["VBC bayt kodu"]]
    CPU["CPU yolu<br/>VBC → LLVM IR → yerel x86_64 / aarch64"]
    GPU["GPU yolu<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>tetikleyici:</b> @device(GPU) veya tensör işlemi eşiği"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

MLIR diyalekt yığını ve hedef başına karo (tile) boyutları için
**[codegen](/tr/docs/architecture/codegen)** sayfasına bakın.

## Neden iki yürütme kipi var? {#why-two-execution-modes}

Yorumlama yerel derleme olmadan bir geliştirme yolu sağlar; AOT ise hedef
platform için bir yürütülebilir dosya üretir. Bunlar desteklenen CLI
yürütme seçenekleridir. İkisinin de mevcut olması, her dil özelliğinin
özdeş arka uç kapsamına sahip olduğu anlamına gelmez.

Deneysel bir MLIR JIT iç geliştirme için korunmaktadır. Üçüncü bir `--tier`
seçeneği değildir. Derleyici yolları ve hedef arka uçlar için
[codegen](/tr/docs/architecture/codegen) sayfasına bakın.

## Eksen 2 — CBGR güvenlik katmanları {#axis-2-cbgr-safety-tiers}

Referans güvenliği, yorumlayıcı ile yerel yürütmeden bağımsızdır.
Derleyicinin `ReferenceTier` ve `CbgrTier` yapıları üç varyant kullanır:

| Referans | Derleyici katmanı | Güvenlik yükümlülüğü |
|---|---|---|
| `&T`, `&mut T` | Katman 0 | Statik analizin ortadan kaldıramadığı yerlerde çalışma zamanı CBGR doğrulaması. |
| `&checked T`, `&checked mut T` | Katman 1 | Derleyici tarafından kanıtlanmış yaşam süresi ve erişim geçerliliği. |
| `&unsafe T`, `&unsafe mut T` | Katman 2 | Güvenlik gerekçesini programcı sağlar. |

Dolayısıyla «Katman 1» adlı bir yürütme katmanı yerel derleme anlamına
gelirken, «Katman 1» adlı bir referans katmanı derleyici tarafından
kanıtlanmış bir referans anlamına gelir. AOT seçmek tüm referansları
denetlenmiş (`checked`) referanslara dönüştürmez.

Standart kütüphanede ayrıca `core/runtime/env.vr` içinde
`MemoryContext.cbgr_tier` üzerinden sunulan derleme çapında bir ilke
enum'u vardır. Bunun dört adı (`Tier0_Full`, `Tier1_Epoch`, `Tier2_Gen`
ve `Tier3_Unchecked`) o çalışma zamanı yapısına aittir. Bunlar derleyicinin
referans başına seçimleri değildir ve `&checked T` ya da `&unsafe T`
yapılarını yorumlamak için kullanılmamalıdır.

### Derleyicide katman seçimi {#tier-selection-in-the-compiler}

CBGR analizi kaçış, yaşam süresi, takma ad (aliasing) ve denetim akışı
olgularını dikkate alır. Yönetilen bir referans, bu olgular kullanımlarının
güvenli olduğunu kanıtladığında yükseltilebilir. Kesin olmayan analiz
çalışma zamanı denetimini korur.

`&checked T` bir kanıt gereksinimi ifade eder; `&unsafe T` ise
yükümlülüğü programcıya aktarır. Her iki ek açıklama da bir sahiplik veya
kaynak temizleme garantisi değildir. Sözdizimi ve güncel yaşam süresi
sınırlamaları için [referanslar](/tr/docs/language/references) sayfasına
bakın.

## Eksen 3 — Çalışma zamanı profilleri {#axis-3-runtime-profiles}

Üçüncü eksen, bir kod parçasının çalışma zamanının **hangi alt kümesini**
kullanmak üzere tasarlandığını adlandırır. Standart kütüphane bu grupları
`@cfg(runtime = "…")` nitelikleriyle işaretler.

:::caution{title="Çalışma zamanı profili seçimi"}

**Bilinen sınırlama:** standart kütüphane modüllere `@cfg(runtime = "...")`
nitelikleriyle ek açıklama ekler, ancak `verum_cli` bir profil seçici
sunmaz. `TargetConfig::matches`; `target_os`, `target_arch`, `target_family`,
`target_pointer_width`, `target_endian`, `target_env`, `target_vendor` ve
`feature` anahtarlarını değerlendirir ve diğer tüm anahtarları yalnızca
`CompilerOptions::with_cfg_custom` üzerinden doldurulan bir `custom`
haritasına devreder. `verum_cli` içinde `--cfg` bayrağı yoktur ve
`Verum.toml` içindeki `[build]` bölümünün `runtime` alanı yoktur (alanları
`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`,
`windows_subsystem` ve `strict_codegen` şeklindedir).

Standart kütüphane ön derlemesi sırasında `verum_compiler::module_utils`
içindeki `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]`, bu iki profil
etiketini taşıyan dosyaları nitelik değerine göre hariç tutarken, kalan dört
profil arşivde derlenmiş olarak kalır.
:::

| Profil           | Yürütücü                | Yığın (Heap)      | İş parçacıkları | G/Ç sürücüsü             | Kullanım senaryosu                   |
|------------------|-------------------------|-------------------|-----------------|--------------------------|--------------------------------------|
| `full`           | İş çalma (Work-stealing)| Sistem ayırıcısı  | İS iş parçacıkları | `io_uring` / `kqueue` / IOCP | Sunucular, CLI'lar, masaüstü uygulamalar |
| `single_thread`  | İşbirlikçi              | Sistem ayırıcısı  | Yalnızca geçerli | Tek iş parçacıklı reaktör | WASM, tarayıcı, tek çekirdekli gömülü |
| `no_async`       | —                       | Sistem ayırıcısı  | İS iş parçacıkları | Engelleyici POSIX / Windows | Toplu iş araçları, future'sız CLI'lar |
| `no_heap`        | İşbirlikçi              | Yalnızca yığıt    | Yalnızca geçerli | Yalnızca yoklama         | Gerçek zamanlı, güvenlik kritik      |
| `embedded`       | —                       | Yalnızca yığıt    | Yalnızca geçerli | Yalnızca MMIO / yazmaçlar | Mikrodenetleyiciler, bağımsız (freestanding) |
| `none`           | —                       | Yalnızca yığıt    | Yalnızca geçerli | Yok                      | Hiç çalışma zamanı yok — `core/sys/no_runtime.vr` |

`no_heap` altında geçişli bir `Heap<T>` ayırmasını bağlamayı reddetmek
gibi derleme zamanı profil zorlaması `verum build` tarafından yapılmaz.
`verum.toml` içinde `[build]` altına `runtime = "..."` yazmanın hiçbir
etkisi yoktur ve `core/collections` ayrı bir `core/stack` modülüyle
değiştirilmek yerine hariç tutulmayan tüm profiller genelinde derlenir.

## Eşzamanlı zamanlayıcı {#async-scheduler}

Çalışma zamanı iş çalma (work-stealing) yürütücüsü kullanır:

- **Çekirdek başına işçi iş parçacıkları**: sayı varsayılan olarak
  `num_cpus()` değeridir (`[runtime]` içinde `async_worker_threads = 0`).
- Her işçi en yeni görevini çıkarır. Bir hırsız en eski görevi alır.
  Başarılı bir çıkarma görevin sahipliğini çağırıcıya devreder; çağırıcı
  işçi yuvası yok edildikten sonra bile onu elinde tutabilir. Yerel kuyruk
  dolu olduğunda bir ekleme (push) işlemi gönderilen görevi çağırıcıya
  geri döndürür.
- **Genel kuyruk**: yürütücünün dışından başlatılan (spawn edilen)
  görevler içindir.
- **G/Ç reaktörü**: `io_uring` (Linux) / `kqueue` (macOS/BSD) / `IOCP`
  (Windows) süren tek bir iş parçacığı.

Görev çalışma zamanı, yürütme bağlamını görev sınırları boyunca taşır.
Bunu doğrudan `async fn` değerlendirmesinden ayrı tutun: hevesli (eager)
bir çağrı, yalnızca `.await` yanında göründüğü için askıya alınabilir bir
göreve dönüşmez. Bkz.
[eşzamanlılık ve eşzamanlı çalışma](/tr/docs/language/async-concurrency).

## Bellek: birleşik CBGR arenası {#memory-unified-cbgr-arena}

Bellek yönetimi modeli, ayırmaları ve referans geçerliliğini izlemek için
CBGR üstverilerini kullanır. Bu modeli paylaşmak, keyfi yorumlayıcı ve
yerel değerleri ABI uyumlu hale getirmez. Çalışma zamanları arasında geçiş
yaparken bildirilen gömme veya FFI sınırını kullanın. Bkz.
[ayırma iç yapısı](/tr/docs/language/memory-model#allocation-internals).

## Yürütme kipini seçme {#selecting-the-execution-mode}

### Çağrı başına {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # geçerli projeyi derle
```

`--interp`, `--aot` ve `--tier` alternatif seçicilerdir. Kabul edilen
`--tier` adları `interpret` (ayrıca `interpreter`) ve `aot` değerleridir.
`--tier check` reddedilir: `check` komutunu kullanın.

### Proje başına (`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # verum run için interpret | aot
```

Açık bir CLI seçicisi bu değeri geçersiz kılar. Bölümü veya `tier`
anahtarını atlamak yine varsayılan değeri olan `"aot"` seçimini yapar.
Daha eski `[profile.dev].tier` ve `[profile.release].tier` ayarlarına
yalnızca etkin codegen değeri tanınmadığında başvurulur; anahtarı atlamak
bu geri dönüşü etkinleştirmez. `[build].tier` yürütme kipi ayarı değildir.

Yapılandırma modeli `"check"` değerini de tanımasına rağmen, `verum run`
yalnızca denetim amaçlı bir derlemeyi yürütemeyeceği için
`[codegen].tier = "check"` ayarını reddeder.

## Yürütme kipine göre bir CBGR denetiminin maliyeti {#cost-of-a-cbgr-check-by-execution-mode}

Bir referans denetimi, bayt kodu gönderimi ve program tarafından yapılan
iş farklı maliyetlerdir. Referans denetimi ortadan kaldırmasının önemli
olup olmadığına karar vermeden önce seçilen arka uçta iş yükünün tamamını
ölçün.

### Yorumlayıcı {#interpreter}

Yorumlayıcı yönerge gönderimi ve çalışma zamanı muhasebesi gerçekleştirir.
CBGR hızlı yolunun yerel bir mikro kıyaslaması, yorumlanan bir alan
erişiminin veya yöntem çağrısının maliyetini öngörmez.

### AOT {#aot}

Katman duyarlı indirgeme, kanıtlanmış referanslar için çalışma zamanı
doğrulamasını atlayabilir. Hayatta kalan yönetilen referans denetimleri
hâlâ doğrulama gerçekleştirir. Ortadan kaldırılan iş miktarı analizin o
program için neyi kanıtladığına bağlıdır; debug veya release profili
tarafından seçilen sabit bir yüzde değildir.

### Katmanlar arası geçişler {#cross-tier-transitions}

Gömme API'leri bir yorumlayıcı/yerel sınırını geçebilir. Çağrı
kuralları, değer yerleşimleri ve referans yaşam süresi kuralları uyumlu
olmalıdır; her iki arka ucun da VBC tüketmesi olgusundan sıfır maliyetli
bir geçiş çıkarımı yapmayın.

## Katmanlar arası bellek maliyetleri {#memory-costs-across-tiers}

Her iki arka uç da Verum'un bellek yönetimi modelini kullanır, ancak
indirgeme ve çalışma zamanı temsili ayırma ve erişim maliyetlerini etkiler.
Tek bir ayırma veya referans çözme zamanlamasını bir dil garantisi olarak
ele almak yerine hedef platformu ve iş yükünü kıyaslayın.

### Paylaşılan ve katman başına durum {#shared-vs-per-tier-state}

Kod önbellekleri ve özelleştirme durumu yürütme arka ucuna bağlıdır.
Hangi çalışma zamanı kaynaklarının paylaşıldığını seçilen API belirler.
Çalışma zamanı yapıları için [yürütme ortamı](/tr/docs/architecture/execution-environment)
sayfasına ve sahiplik ile ayırma için [bellek modeli](/tr/docs/language/memory-model)
sayfasına bakın.

## Ayrıca bkz. {#see-also}

- **[VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)** — her iki
  katmanın da paylaştığı ara temsil (IR).
- **[Kod üretimi](/tr/docs/architecture/codegen)** — AOT LLVM ardışık
  düzeni artı MLIR çift yollu GPU.
- **[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals)** — katmanlar
  arası referanslar, 0x70–0x77 işlem kodu satırı.
- **[Stdlib → çalışma zamanı](/tr/docs/stdlib/runtime)** — çalışma
  zamanı yapılandırması.
- **[Başvuru → verum.toml](/tr/docs/reference/verum-toml)** —
  `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
