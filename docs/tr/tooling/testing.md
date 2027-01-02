---
sidebar_position: 8
title: Test Etme
description: "Verum belgeleri: Test Etme."
locale: "tr"
canonicalId: "tooling/testing"
canonicalSha256: "871bee634414414e"
slug: "/tr/docs/tooling/testing"
---

# Verum'da Test Etme {#testing-in-verum}

Verum'un test altyapısı doğrudan `verum` ikili dosyasının içine
yerleştirilmiştir. Kurulacak ayrı bir test çalıştırıcısı, başlangıç için
oluşturulacak bir yapılandırma dosyası ve `cargo test`, `nextest`, `proptest`,
`insta`, `criterion` veya `tap-junit` ayrımına benzer bir yapı yoktur — bir
üretim kod tabanının ihtiyaç duyduğu her test biçimine tek bir komuttan
ulaşılabilir.

Bu sayfadaki her örnek, `verum test` ve `verum bench` tarafından kabul edilen
standart öznitelikleri, standart kütüphane doğrulama ifadelerini ve CLI
bayraklarını kullanır. Her bölüm, geçerli olduğu yerde daha kapsamlı bir
başvuru sayfasına bağlantı verir.

```bash
verum test                    # tüm @test, @property, @test_case ögelerini çalıştır
verum test --interp           # aynısı, ancak Katman 0 yorumlayıcısı üzerinden
verum test --list             # çalıştırma, yalnızca keşfedilenleri yazdır
verum test --format junit     # CI için JUnit XML çıktısı üret
verum bench                   # tüm @bench ögelerini zaman bütçeli örnekleme ile çalıştır
```

## Hızlı başlangıç {#quick-start}

Durumları `@test` altında düzenlemeden önce Verum'un yerleşik `assert_eq` ve
`assert_ne` işlevleriyle (`!` makro soneki olmadan) sınır davranışını denetleyin:

```verum
fn clamp_unit(x: Float) -> Float {
    if x < 0.0 { 0.0 } else if x > 1.0 { 1.0 } else { x }
}

fn main() {
    assert_eq(clamp_unit(-0.5), 0.0);
    assert_eq(clamp_unit(0.4), 0.4);
    assert_eq(clamp_unit(1.8), 1.0);
    assert_ne(clamp_unit(0.4), 0.5);
    print(f"tooling-testing ok: {clamp_unit(0.4)}");
}
```

## Test veya doğrulama stili seçimi {#choosing-a-testing-style}

| Mekanizma | Kapsam | Ne zaman kullanılır |
|---|---|---|
| `@test` | Somut örnek / gerileme testi | `tests/` altındaki belirli senaryolar, uç durumlar, tümleştirme akışları |
| `@test_case(...)` | Parametreli tablo | Seçilmiş girdi/çıktı satırları üzerinde tek bir doğrulama gövdesi çalıştırma |
| `@property` | Rastgeleleştirilmiş (varsayılan `256` durum + küçültme) | Geniş girdi alanları üzerinde cebirsel yasalar, gidiş-dönüş (round-trip) ve değişmezler |
| `@bench` | Zaman bütçeli istatistiksel örnekleme | `verum bench` ile başarım takibi ve temel çizgi karşılaştırmaları |
| `verum verify` | Kapsamlı SMT kanıtı | *Tüm* girdiler üzerinde matematiksel güvenceler (`requires`, `ensures`, iyileştirmeler) |

## Keşif {#discovery}

Yalnızca `mod.vr` içeren `core/` dizinindeki `core` adlı paket için `../core-tests/` dizini de taranır.

`verum test` komutu `tests/*.vr` ve `core-tests/*.vr` dosyalarını (özyinelemeli olarak) tarar ve
şunları toplar:

| Öznitelik | Neye dönüşür |
|-----------|--------------|
| `@test fn f() { … }` | `modulename::f` adlı tek bir test kaydı |
| `@property fn f(args…) { … }` | tek bir **özellik tabanlı** kayıt — test koşucusu rastgele girdiler besler ve başarısızlık durumunda girdiyi küçültür (shrink) |
| tek bir işlev üzerinde `@test_case(args…)` | N adet kayıt: `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | kayıt mevcuttur ancak varsayılan olarak atlanır |
| tam dosya testi (dosyada `fn main()` vardır ve `@test`, `@test_case` veya `@property` yoktur) | dosya adıyla adlandırılmış tek bir kayıt |

`tests/` altındaki bir test düzeneği kendi `Verum.toml` veya `verum.toml`
dosyasına sahip bir paket içeriyorsa, keşif işlemi o paketin `target/` derleme
dizinini atlar. `tests/` içinde paket bildirimi (manifest) bulunmadığında,
olağan test kaynakları için `tests/target/` dizinini yine de kullanabilirsiniz.

Çalıştırıcı her dosyayı ayrıştırır ve testleri listelemeden veya çalıştırmadan
önce `@cfg` koşullarını değerlendirir. Test kipi `@cfg(test)` koşulunu
etkinleştirir. Bildirimin `[features].default` listesi etkinleştirilen
özellikleri sağlar. Devre dışı bırakılmış bir test, aynı dosya yardımcı bir
`main` tanımlasa bile hiçbir kayıt bırakmaz. Tüm testler devre dışı
bırakılmışsa, JSON paketi ve özeti sıfır test bildirir.

Yorumlayıcı her test dosyasını ayrı ayrı derler. `tests/` veya `core-tests/`
altındaki iki dosya, aynı adlara sahip `main` işlevleri ve özel yardımcılar
tanımlayabilir. Paket kökünde bir betik çalıştırmak, bu test dizinlerini
uygulama modülleri olarak yüklemez. `src/tests/` gibi bir dizin ise hâlâ
uygulamaya aittir.

Testlerle paylaşılan bildirimler için `src/lib.vr` dosyasını kullanın. Kaynak
girişi olarak yalnızca `src/main.vr` dosyasına sahip bir pakette, kendi
`main` işlevini tanımlayan bir test dosyası uygulama girişinden bağımsız olarak
çalışır. `main` işlevi içermeyen bir test dosyası, uygulama girişindeki
bildirimleri kullanabilir.

Sözdizimi hataları ve hatalı biçimlendirilmiş `@cfg` koşulları keşfi durdurur.
İleti, çalıştırıcının ayrıştırdığı dosyadaki satır ve sütunu gösterir. Eksik
veya belirsiz bir gövde, test çalıştırıldığında derleme hatasına neden olur.
Yorumlayıcı, başka bir modül aynı ada sahip bir işlev tanımladığında bile
seçilen bildirimi kendi kaynak dosyasında denetler.

Etkin test listesini incelemek için şu komutlardan birini çalıştırın.

```bash
verum test --list
verum test --list --format json     # makine tarafından okunabilir
```

## Yürütme katmanları {#execution-tiers}

`verum run` gibi test çalıştırıcısı da VBC (Verum bayt kodu) yorumlayıcısını
veya AOT ile derlenmiş yerel ikili dosyayı sürebilir. Başarılı testlerde birebir
aynı davranırlar; farklar başarısızlık kipi raporlaması ve başarımdadır:

|  | Yorumlayıcı (`--interp`) | AOT (`--aot`, varsayılan) |
|--|--------------------------|---------------------------|
| Testin çalışma biçimi | denetlenmiş kaynağı derle → VBC | dosyayı derle → yerel ikili dosya → süreç başlat |
| Panik raporlaması | Verum `Panic` numaralandırması, tam yorumlayıcı tanılaması | çıkış kodu + yakalanan stdout/stderr |
| `@property` | Desteklenir (PBT'yi destekleyen tek katman — yineleme başına argüman enjeksiyonu süreç içi Value oluşturmayı gerektirir) | otomatik olarak yorumlayıcıya düşer |
| Kapsam (`--coverage`) | geçerli değil | işlev başına giriş sayacı enstrümantasyonu (yalnızca bellek içi; diske profil dışa aktarımı yok) |
| Tipik kullanım | hızlı yerel yineleme, kararsız test (flaky test) yeniden üretimi | CI, sürüm doğrulaması |

`--interp` — Birden çok test dosyası seçildiğinde Verum genellikle her dosya için ayrı bir süreç başlatır.

Hem `--interp` hem de `--aot` doğrudan `verum` ikili dosyasının gömülü önceden
derlenmiş standart kütüphane arşiviyle (`runtime.vbca` ve
`runtime.core_metadata`) çalışır; bu nedenle tek başına SDK ikili dosyaları
bitişiğinde bir `core/` kaynak dizini gerektirmeden testleri yürütür.

Aynı durum dizinini kullanan `--interp` ve `--aot` çalıştırmaları toplam iki iş yuvasını paylaşır. Testleri sırayla çalıştırmak için `--test-threads 1` kullanın. Her yuva talebi en fazla 120 saniye bekleyebilir. Kilit dosyalarının varsayılan konumu `~/.verum/state/test-workers` dizinidir. Durum dizinini değiştirmek için `VERUM_STATE_DIR` değişkenine mutlak bir yol atayın.

`verum test --interp` seçilen test dosyasını, cog kökünü (varsa `src/lib.vr`
veya `src/main.vr`) ve içe aktardığı kardeş `src` modüllerini tür denetiminden
geçirir ve derler. Bir kök işlev imzasında kardeş bir türü kullanabilir,
kardeş bir işlevi çağırabilir veya `@const` ile hesaplanan bir değer
döndürebilir. Bir tür uyuşmazlığı, test o işlevi hiç çağırmasa bile kardeş
işlevdeki hatalı satırı gösterir. Hatalı biçimlendirilmiş bir kök de
yürütmeden önce testi durdurur. `--ignored` veya `--include-ignored` ile
seçilen yoksayılmış testler de aynı denetimden geçer.

CLI bayrakları `verum run` ile birebir aynıdır:

```bash
verum test --interp                  # Katman 0
verum test --aot                     # Katman 1 (varsayılan)
verum test --tier interpret          # uzun biçim, --interp ile aynı
```

Varsayılan katmanı `verum.toml` içinde de sabitleyebilirsiniz:

```toml
[codegen]
tier = "interpret"     # proje genelinde tercih edilen katman

[test]
parallel = true        # etkin testleri bir rayon havuzunda çalıştır
timeout_secs = 30      # bu süreyi aşan testleri sonlandır
deny_warnings = true   # -D warnings ile derle
coverage = false
```

## Filtreleme {#filtering}

`cargo test` / libtest'ten aşina olunan tüm kalıplar:

```bash
verum test --filter my_module        # ad üzerinde alt dize eşleşmesi
verum test --filter foo --exact      # tam eşleşme gerektir
verum test --skip slow               # alt dizeye göre hariç tut (yinelenebilir)
verum test --include-ignored         # @ignore ile işaretli kayıtları da çalıştır
verum test --ignored                 # YALNIZCA @ignore ile işaretli kayıtları çalıştır
```

## Çıktı biçimleri — `verum test` {#output-formats}

Tek bir bayrak sunumu değiştirir; çalıştırıcı sonuçları toplar ve seçilen
serileştirmeyi üretir. Biçimler iki grupta sunulur:

**İnsana yönelik** (varsayılan `pretty`, seçenek `terse`):

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**Makineye yönelik** — başlangıç özetini gizler ve ayrıştırılabilir tek bir
belge üretir:

| `--format …` | Tüketici |
|--------------|----------|
| `json` | Bir `suite` olayı, her sonuç için adlandırılmış bir `test` olayı ve sonda bir `summary` olayı içeren satır sonu ile ayrılmış JSON. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | YAML hata bloklarıyla TAP v13 — klasik CI meta-çalıştırıcıları, Perl araç zincirleri, `prove` ve çoğu kurumsal pano. |
| `sarif` | SARIF 2.1.0 — GitHub Code Scanning yüklemeleri, Azure DevOps güvenlik panoları, statik analiz toplama ardışık düzenleri. |

Yürütülen bir test `outcome` ve `duration_ms` değerlerini bildirir. Derleme
reddi `compile-error` sonucunu verir. `error` alanı, kullanılabilir olduğunda
kaynak tanılama kodları ve iletileri de dahil olmak üzere derleyicinin gerekçesini
içerir. Çakışan çağrılabilir bildirimler için (örneğin bir test dosyası
`src/main.vr` içinde zaten tanımlanmış bir yardımcıyı yeniden bildirdiğinde),
hem `--interp` hem de `--aot` dahili işlev tanımlayıcılarını açığa çıkarmadan
hem `pretty` hem de `json` çıktısında her iki fiziksel `file:line:column`
kaynak konumunu bildirir. Yakalanan `stdout` ve `stderr` boş olmadığında
görünür. Yalıtılmış bir AOT başarısızlığı, biliniyorsa test sürecinin
`exit_code` veya Unix `signal` bilgisini içerir. Yerel bir test durumu
üretmeden önce başarısız olan bir çalışan (worker), kendi sonlanmasını
bildirir.

Örnek (kısaltılmış):

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Doğrulamalar {#assertions}

`core.base.panic` modülünden — hiçbir ek işlem gerektirmeden otomatik olarak
içe aktarılır:

```verum
// Çekirdek
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Referans düzeyinde test için eklendi
assert_approx_eq(left, right, 1e-9);              // Float karşılaştırması (konumsal tolerans)
assert_between(value, lo, hi);                    // kapsayıcı aralık
assert_is_sorted(&list);                          // artan sıralama
assert_contains(&list, &needle);                  // üyelik
```

Her doğrulama ifadesi başarısızlıkta kararlı bir ileti ön ekiyle panikler;
çalıştırıcı oluşan `InterpreterError.Panic` değerini veya 1 çıkış kodunu
okur ve testi başarısız olarak sınıflandırır.

:::caution{title="Beklenen panikleri doğrulamak için catch_unwind kullanın"}
Panik bekleyen testlerde `assert_panics` çağırmak yerine doğrudan
`catch_unwind` çağırın:

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

Kapanım (closure) gövdesi somut bir ifade türü üretmelidir. Noktalı virgülle
biten bir blok — `|| { something_bad(); }` — soysal dönüş türünü bağlamaz ve
`expected '_', found 'Unit'` hatasıyla reddedilir; birim (unit) döndüren
blokları açık bir `()` ile sonlandırın. Sıfıra bölme gibi çalışma zamanı
tuzakları (traps) geri sarmak (unwind) yerine süreci durdurur (abort), bu
nedenle `catch_unwind` bunları yakalamaz.
:::

## Özellik tabanlı test {#property-based-testing}

Özellik testleri türlendirilmiş parametreler alır. Test koşucusu parametre
türlerinden (**iyileştirme türleri** dahil — dolayısıyla `Int{ it > 0 && it < 1024 }`
türü kendiliğinden sınır içinde üretilir) üreteçler sentezler, işlevi
varsayılan olarak 256 kez çalıştırır (`[test].proptest_cases = 256`) ve her başarısızlığı en küçük karşı
örneğe kadar küçültür (shrink).

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

Derinlemesine anlatım kendi sayfasındadır: **[Araçlar → Özellik
testi](/tr/docs/tooling/property-testing)**.

## Parametreli testler {#parametrised-tests}

Her `@test_case` bir argüman satırı sağlar. `@test` özniteliğini
atlayabilirsiniz. Çalıştırıcı her satır için ayrı bir sonuç verir; böylece
başarısız olan bir doğrulama tam olarak hangi girdilerin başarısız olduğunu
gösterir. Bu örnek dört satır tanımlar.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Dosya `tests/prop_cases.vr` olarak kaydedildiğinde `verum test --list`
çıktısı `prop_cases::add_table[0]` ile `prop_cases::add_table[3]` arasındaki
kayıtları içerir.

Her konumsal parametre için bir değişmez (literal) sağlayın. `@property`
testleri için ayrı bir işlev kullanın.

- Tamsayı değişmezleri hem parametre türüne hem de varsa açık son eke
  sığmalıdır. `Int` işaretlidir ve 64 bit genişliğindedir. Bir `UInt64`
  parametresi `9223372036854775808u64` değerini alabilir. Bir `Byte`
  parametresi 0 ile 255 arasındaki değerleri kabul eder.
- Kayan nokta değişmezleri sonlu olmalıdır. Bir `Float32` parametresi veya
  `f32` son eki tek duyarlıkta da sonlu bir sonuç gerektirir.
- `Bool` için `true` veya `false` kullanın. Bir `Text` parametresi,
  çevreleyen tırnak işaretleri olmadan dize içeriğini alır. Bir yardımcı
  işlev `&Text` gerektiriyorsa `input: Text` kabul edin ve test içinde
  yardımcıya `&input` geçirin.

Keşif aşaması eksik argümanları, aralık dışı değişmezleri ve `1 + 2` gibi
ifadeleri reddeder. Yoksayılmış bir satır normal bir çalıştırmanın dışında
kalabilir. Testleri listelediğinizde, satırı tam adıyla istediğinizde veya
`--ignored` ya da `--include-ignored` ile seçtiğinizde çalıştırıcı satırın
argümanlarını doğrular. Sözdizimi hataları yine de keşfi durdurur.

Her iki yürütme katmanı da seçilen her satır için çağrıyı tür denetiminden
geçirir. Yukarıdaki yalnızca üçüncü satırı çalıştırmak için
`verum test --exact --filter 'prop_cases::add_table[2]'` komutunu kullanın.
Filtreleme, çalıştırıcının hangi çağrıları üreteceğini sınırlar. Test
dosyasının etkin işlev gövdelerindeki tür hataları yine de derlemeyi
engelleyebilir.

## Kapsam (Coverage) {#coverage}

```bash
verum test --coverage
```

Her AOT test ikili dosyasını işlev başına bir giriş sayacı dizisiyle
(`__verum_coverage_counters`) enstrümante eder ve kaç işlevin enstrümante
edildiğini yazdırır.

:::caution{title="Yalnızca bellek içi sayaçlar (diske profil dışa aktarımı yok)"}
`--coverage`, derlenmiş AOT test ikili dosyasındaki her işlev girişinde
artırılan dahili bir `__verum_coverage_counters` sayaç dizisi üretir, ancak
sayaçlar süreç belleğinde kalır ve diske yazılmaz. Araç zinciri `llvm-cov`
için `.profraw` veya `.profdata` dosyaları üretmez.
:::

## Kıyaslama (Benchmarking) {#benchmarking}

`verum bench` komutu `verum test` ile paralel çalışır: `src/`, `tests/` ve
`benches/` altındaki `@bench` işlevlerini keşfeder, her birini derler ve
Criterion'daki bütçe odaklı örnekleme kuralını kullanarak bunları ölçer.

```bash
verum bench                                            # varsayılanlar
verum bench --interp                                   # Katman 0
verum bench --filter hot_path                          # filtrele
verum bench --warm-up-time 0.5 --measurement-time 3.0  # bütçeleri kırp
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # gerileme farkı
verum bench --format json | tee target/bench/latest.json
```

Her kıyaslama şunları raporlar:

- **Ortanca (median)** (ana değer), **ortalama (mean)**, **standart sapma
  (stddev)**, **en küçük (min)**, **MAD** (ortanca mutlak sapma).
- Ortanca için **%95 bootstrap güven aralığı (CI)** (1 000 yeniden örnekleme) —
  bir gerilemenin gerçek mi yoksa gürültü mü olduğunu anlayabilmeniz için `±X%`
  olarak yazdırılır.
- **Tukey aykırı değer çitleri** (1.5 × IQR ve 3 × IQR) — sessizce atılmaz,
  sayım olarak (`N/M` aykırı değerin örneğe oranı) raporlanır.

Taban çizgileri (baselines) `target/bench/` altındaki JSON dosyalarıdır ve
tam örnek vektörünü içerirler; böylece dilediğiniz çevrimdışı analizi
çalıştırabilirsiniz.

Gerileme tespiti hem gürültü eşiği HEM DE %95 güven aralığı örtüşmesini
kullanır — eşikten küçük bir ana değer farkı VEYA örtüşen güven aralıkları
*noise* olarak raporlanır; yalnızca eşiğin üzerindeki örtüşmeyen değişiklikler
*slower* veya *faster* olarak işaretlenir.

## Gerileme veritabanı (PBT) {#regression-database-pbt}

Bir `@property` başarısız olduğunda, başarısızlığı üreten tohum (seed)
`target/test/pbt-regressions.json` dosyasına kaydedilir. Sonraki her
çalıştırma, yeni tohumlar çekmeden önce **ilk olarak bu tohumları yeniden
oynatır**. Bundan iki yararlı özellik doğar:

1. **Kararsız hatalar kalıcı hale gelir.** Belirli bir tohuma denk gelen
   milyonda birlik bir başarısızlık, siz düzeltene kadar test paketinin kalıcı
   bir parçası olur.
2. **Düzeltmede otomatik budama.** Yeniden oynatılan bir tohum artık başarılı
   olduğunda, yakaladığı hata giderilmiş demektir — kayıt veritabanından
   otomatik olarak kaldırılır.

Her başarısızlık tek satırlık bir yeniden oynatma komutu yazdırır:

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Bunu bir terminale kopyalayıp yapıştırdığınızda, git geçmişini kazmaya gerek
kalmadan aynı başarısızlığı birebir yeniden üretirsiniz.

## Proje yapılandırması (`verum.toml`) {#project-configuration-verum-toml}

Testle ilgili anahtarlar:

```toml
[test]
parallel = true              # etkin testler için rayon iş parçacığı havuzu
timeout_secs = 30            # 0 = sınır yok
deny_warnings = false        # test başına derlemede -D warnings
coverage = false             # bu proje için her zaman açık kapsam

[codegen]
tier = "aot"                 # run/test/bench için varsayılan katman
```

Tam bildirim şeması için **[Başvuru → `verum.toml`](/tr/docs/reference/verum-toml)**
sayfasına bakın.

## Yeteneklere genel bakış {#capability-overview}

Test ve kıyaslama çalıştırıcısının yetenek düzeyinde özeti:

| Yetenek | Size ne sağlar |
|---------|----------------|
| `@test`, `@test_case`, `@property` | Tek bir CLI'dan yönetilen üç test biçimi — tekil, parametreli, rastgele |
| Genişletilmiş doğrulamalar | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains` ve beklenen panikler için `catch_unwind` — her biri yalnızca *"assertion failed"* demek yerine yapısal tanılama yazdırır |
| Özellik çalıştırıcısı | Hedgehog tarzı tümleşik küçültme (shrinking), iyileştirme türü odaklı üreteçler, tohum tabanlı yeniden oynatma, otomatik budanan gerileme veritabanı |
| CI tümleştirmesi | JUnit XML, TAP v13, SARIF 2.1.0, NDJSON çıktı biçimleri — tümü kararlı şemalar |
| Kapsam (Coverage) | `verum test --coverage`, AOT test ikili dosyalarını işlev başına giriş sayaçlarıyla enstrümante eder (yalnızca bellek içi; diske profil dışa aktarımı yok) |
| Kıyaslama koşucusu | Criterion tarzı zaman bütçeleri, bootstrap %95 güven aralığı, Tukey aykırı değer sınıflandırması, taban çizgisi kaydetme / yükleme / fark alma |
