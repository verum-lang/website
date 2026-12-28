---
sidebar_position: 7
title: Test yazma en iyi uygulamaları
description: "Verum belgeleri: Test yazma en iyi uygulamaları."
locale: "tr"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/tr/docs/guides/testing-best-practices"
---

# Test yazma en iyi uygulamaları {#testing-best-practices}

Verum'da bakımı kolay, hızlı ve *güvenilir* test paketleri yazmaya yönelik
kapsamlı bir rehber. Buradaki her öneri test çalıştırıcısıyla birebir
uyumludur — örneklerde gösterilen tüm öznitelikler, doğrulamalar ve CLI
bayrakları `verum test` ve `verum bench` tarafından desteklenir.

:::tip{title="verum test çalıştırıcısını temel alır"}
Aşağıda gösterilen tüm doğrulama çağrıları, öznitelikler ve CLI bayrakları
`core/base/panic.vr` ile birlikte `test.rs`, `property.rs` ve `bench.rs`
içindeki çalıştırıcı uygulamasına karşılık gelir. Bağlam tabanlı sahte
nesneler (mocks), kullanıcı tanımlı sahte uygulamalarla standart `provide`
bağlamalarını kullanır.
:::

Kullanıcıya yönelik yüzey (komutlar, çıktı biçimleri, gerileme
veritabanı) için **[Araçlar → Test etme](/tr/docs/tooling/testing)** ve
**[Araçlar → Özellik tabanlı test](/tr/docs/tooling/property-testing)**
sayfalarına bakın. Bu sayfa *bunların nasıl iyi kullanılacağını* anlatır.

## Hızlı başlangıç {#quick-start}

Verum'un yerleşik `assert_eq` ve `assert_ne` işlevleriyle birim denetimlerini
deterministik ve tablo tabanlı tutun:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## Özet (TL;DR) {#tl-dr}

1. İşlev türlendirilmiş girdiler aldığında `@test` yerine varsayılan
   olarak `@property` kullanın — iyileştirme güdümlü üreteçler bedava
   kapsam sağlar.
2. Test yolu başına bir doğrulama (assertion) yazın; hangi yolun
   başarısız olduğunu test altyapısının test başına raporlaması söylesin.
3. Yavaş testleri yorum satırına almak yerine
   `@ignore("…")` ile işaretleyin — `--include-ignored` bunları
   çalıştırılabilir tutar.
4. Tablo tabanlı testler için `@test_case` kullanın; tek bir test içinde
   `for` döngüsü yazmaktan kaçının — `[N]` soneki kesin hata adresleri
   verir.
5. Kayan nokta karşılaştırmalarını `assert_approx_eq` ile yapın. Her
   zaman.
6. `target/test/pbt-regressions.json` dosyasını depoya işleyin (commit)
   — bu, ara sıra oluşan hataları (flakes) kalıcı kılar ve CI sizi her
   birinden tekrar korur.
7. Varsayılan katmanın AOT olmasının bir nedeni vardır; hızlı iç döngü
   yinelemeleri için `--interp`, kullanıcının çalıştıracağı derleme için
   `--aot` kullanın.
8. CI'da `--format junit` tercih edin; insanlar için pretty/terse
   kullanın. JSON ise özel bir pano istediğinizde içindir.

## Adlandırma, yerleşim ve kapsam {#naming-layout-scope}

### Dosyaların konumu {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # üretim kodu
├── tests/
│   ├── arith.vr         # her uyumlu alan için bir .vr dosyası
│   ├── parser.vr
│   └── fixtures/        # altın (golden) dosyalar, anlık görüntüler, JSON fikstürleri
└── verum.toml
```

`verum test`, `tests/*.vr` dosyalarını özyinelemeli olarak tarar. Her
dosya bağımsız olarak ayrıştırılır ve derlenir. Dosyanın temel adı test
çıktısında modül etiketi olur: `tests/arith.vr` → `arith::test_name`.

### Testleri adlandırma {#naming-tests}

Test çalıştırıcısına verilen *komutlar* gibi değil, *sistem hakkındaki*
ifadeler gibi okunan adlar seçin:

```verum
// iyi — bir iddia gibi okunur
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// kaçının — bariz olanı tekrarlar
@test fn test_list() { … }
@test fn check_thing() { … }
```

İlgili iddiaları tek bir dosyada gruplayın. İlgisiz testler denizinde
gizlenmiş tek bir test adını daha sonra bulmak zordur.

### Dosya başına tek bir sorumluluk {#one-concern-per-file}

`tests/parser.vr` dosyası birbirinden ayrık sorumlulukları (ör. sözcük
çözümleyici + ayrıştırıcı + AST fark alma) kapsayan ~20 testi aşarsa
dosyayı bölün. Çalıştırıcı derleme için dosya düzeyinde çalışır; daha
küçük dosyalar düzenlemelerde daha hızlı yinelenir.

## Doğrulamalar — doğru olanı seçin {#assertions-pick-the-right-one}

| Durum | Doğrulama |
|-------|-----------|
| Mantıksal yüklem (Boolean predicate) | `assert(cond, "msg")` |
| `Eq` türlerinde eşitlik | `assert_eq(left, right)` |
| Eşitsizlik | `assert_ne(a, b)` |
| Kayan nokta karşılaştırması | `assert_approx_eq(a, b, tol)` |
| Aralık denetimi | `assert_between(v, lo, hi)` |
| Artan sırada liste | `assert_is_sorted(&xs)` |
| Üyelik | `assert_contains(&xs, &needle)` |
| Panik beklentisi | `catch_unwind(\|\| risky())` (`core.base.panic` içinden) |
| İsteğe bağlı/Sonuç (Optional/Result) başarısı | `assert_some(opt)`, `assert_ok(res)` |
| İsteğe bağlı/Sonuç başarısızlığı | `assert_none`, `assert_err` |

`assert_eq` veya `assert_ne` üzerindeki üçüncü bir metin sabiti, hataya
teste özel bir mesaj ekler.

### Kayan nokta karşılaştırması — asla yapılmaması gereken tek hata {#float-comparison-the-one-bug-to-never-write}

```verum
// Yanlış. IEEE 754'te 0.1 + 0.2 != 0.3'tür. Bu test gerçek CPU'larda başarısız olur.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Doğru.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

Varsayılan tolerans `1e-9` değeridir; işlemin beklenen hatasına göre her
test için daraltın veya genişletin.

### Özel mesajlar — neyin başarısız olduğunu değil, neyin yanlış olduğunu söyleyin {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// gürültü — doğrulama makrosu bana zaten X != Y olduğunu söylüyor
assert_eq(a, b, "values not equal");

// sinyal — artık bunun neden gerçekleşmiş olabileceğini biliyorum
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` ve `@property` — karar ağacı {#test-vs-property-a-decision-tree}

```
İşlev, PBT üreteçleriyle eşleşen türlendirilmiş parametreler alıyor mu
(Bool, Int, iyileştirilmiş Int, Float, Text, Maybe, Result, List, Ordering, demetler)?
├── Evet
│   ├── Özellik "X tanım kümesindeki TÜM girdiler için P sağlanır" mı?  →  @property
│   ├── Yalnızca birkaç belirli durum mu?                                →  @test_case (parametreleştir)
│   └── Elle seçilmiş tek bir durum mu?                                →  @test
└── Hayır (durum değiştiren, G/Ç bağımlı, async, PBT tarafından desteklenmeyen özel tür)
    └── @test
```

**Örnekler:**

```verum
// tüm tam sayılar hakkında bir iddia — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// elle seçilmiş köşe durumlar — @test_case skaler sabitler alır (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 değeri Int.MIN değerine sarar
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// durum değiştiren, parametresiz — düz @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Özellik testleri — küçültme için tasarım {#property-tests-designing-for-shrinking}

Test altyapısı her karşı örneği en küçük haline küçültür (shrink).
Kullanışlı küçültmeler elde etmek için özellikleri **daha küçük
başarısız girdilerin de geçerli kalacağı** şekilde yazın:

```verum
// İyi — her Int geçerli bir girdidir, serbestçe küçülür.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Kötü — özellik yalnızca boş olmayan listeler için tetiklenir; erken dönüş
// nedeniyle küçültücü xs'i []'e küçültemez, bu yüzden hatalar en küçük
// başarısız değerde değil, RNG'nin çektiği herhangi bir uzunlukta kalır.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// İyi — üretilen her girdinin geçerli olması ve `tail` listesinin
// serbestçe [] değerine küçülebilmesi için ayrı bir baş eleman ve
// kuyruktan boş olmayan bir liste oluşturun.
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

Şüpheye düştüğünüzde `verum test --filter your_prop` komutunu iki kez
çalıştırın ve gerileme veritabanındaki tohumlara (seeds) bakın.
Tekrarlanan hatalar aynı en küçük değere küçülüyorsa özelliğiniz iyi
biçimlendirilmiştir.

### `runs` ve `seed` seçimi {#picking-runs-and-seed}

```verum
// Varsayılan — `[test].proptest_cases` ayarını çalıştırır (varsayılan olarak 256).
@property fn fast(x: Int) { … }
```

Durum sayısını ve deterministik yeniden oynatma tohumunu `verum.toml`
içinde (`[test].proptest_cases` ve `[test].property_seed = "0x..."`)
veya CLI geçersiz kılmalarıyla (`-Z test.proptest_cases=10000`,
`-Z test.property_seed=0xDEADBEEFCAFEBABE`) yapılandırın. (`@property(runs = ...)`
veya `@property(seed = ...)` gibi test başına adlandırılmış argümanlar şu
anda öznitelik argümanı işleyicisi tarafından ayrıştırılmaz ve çalışma
zamanında yoksayılır.)

## `@test_case` — tablo tabanlı testleri doğru yazmak {#testcase-table-driven-tests-done-right}

Her `@test_case` çağrısı bir `name[N]` testi üretir. Çalıştırıcı her
birini bağımsız olarak raporlar — hatalar tam olarak ilgili satırı
işaret eder.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // unicode — baytları değil karakterleri say
@test_case("a\u{0301}", 2)      // birleşik: a + birleştirici vurgu işareti
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Çıktı:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← birleşik karakter satırı
```

**Anti-kalıp: tek bir test içinde `for` döngüsü:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

İlk hata döngüyü durdurur; birincisini düzeltene kadar sonraki satırlar
hakkında bilgi alamazsınız. `@test_case` ile her satır bağımsız olarak
çalışır ve tüm hata yüzeyini tek seferde görürsünüz.

## Testleri yoksayma — arkanızda iz bırakın {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Yoksayılanlar dahil tüm testleri çalıştırın:
```bash
verum test --include-ignored
```

*Yalnızca* yoksayılanları çalıştırın (ör. kararsız test yığınını ayıklarken):
```bash
verum test --ignored
```

`reason` argümanı isteğe bağlı düz metindir; atlanan testlerin kendini
belgelemeye devam etmesi için her zaman bir neden belirtin.

## Filtreleme, tam eşleşme ve `--skip` kaçış yolu {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# alt dize eşleşmesi — hızlı ve kayıplı
verum test --filter parser

# tam eşleşme — filtre çok fazla eşleşme getirdiğinde
verum test --filter "parser::handles_empty_input" --exact

# negatif filtre — alt dize eşleşmesinin fazla hevesli davrandığı bir
# durumu hariç tutun. Tekrarlanabilir.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Filtre mantığı:
1. `--filter` dizeyi içeren (veya `--exact` ile birebir eşleşen) her adı tutar.
2. `--skip <PAT>` kalanlardan `PAT` içeren her adı çıkarır.
3. `--ignored` / `--include-ignored` etkin kümeyi daha da daraltır.

## Katman seçimi — hangisini ne zaman kullanmalı {#tier-choice-when-to-use-which}

`verum test --interp` (Katman 0):

| Kullanım alanları | Kullanılmaması gereken alanlar |
|-------------------|--------------------------------|
| Geliştirme sırasında iç döngü yinelemesi | Alt süreç başlatan entegrasyon testleri |
| Bir `@property` hatasını tam tanılama ile yeniden üretme | Kapsam ölçümü (`--coverage` AOT derlemelerini hedefler) |
| FFI ilkellerine yoğun biçimde başvuran testler | Birleştirme öncesi son doğruluk kontrolü |

`verum test --aot` (Katman 1, varsayılan):

| Kullanım alanları | Kullanılmaması gereken alanlar |
|-------------------|--------------------------------|
| CI kapıları ve bağımsız SDK doğrulaması | Hızlı yerel geri bildirim (LLVM ısınması gerçektir) |
| Sürümle birebir yerel (native) doğrulama | Hata ayıklama sırasında tek test yeniden üretimleri |
| Gerçek dünya başarım doğrulamaları | Etkileşimli iç döngü düzenlemeleri |

AOT ve yorumlayıcı birbiriyle çeliştiğinde, çelişkinin *kendisi hatadır*.
Hata raporu oluşturun.

## Test paralelliği {#test-parallelism}

`verum.toml` içinde:

```toml
[test]
parallel     = true        # varsayılan: true (seri yürütme için false ayarlayın)
timeout_secs = 60          # varsayılan: 60; 0 = test başına zaman aşımı yok
```

`parallel = true` iken iş parçacığı sayısı için CLI geçersiz kılması
(varsayılan olarak `--aot` eşzamanlı LLVM belleğini sınırlamak için 2
işçi kullanırken `--interp` konak CPU sayısını kullanır):

```bash
verum test --test-threads 4    # en fazla 4 işçi ile sınırla
verum test --test-threads 1    # [test].parallel ayarına rağmen seri çalıştır
```

Paralel yürütme varsayılan olarak etkindir (`parallel = true`), bu nedenle
testler değiştirilebilir küresel durumu paylaşmamalıdır. Bir paket
paylaşılan dış duruma bağımlıysa `verum.toml` içinde `parallel = false`
ayarlayın (veya `--test-threads 1` geçirin) ve triyaj sırasında
eşzamanlılığın hemen elenebilmesi için nedenini belgeleyin.

### Eşzamansız (async) testler {#async-tests}

`verum test`'in ürettiği test düzeneği sarmalayıcısının her `@test`
işlevini eşzamanlı olarak çağırdığını (`public fn {runner}() -> Int { {name}(); 0 }`)
unutmayın; bu nedenle `@test`'in çıplak bir `async fn`'i otomatik olarak
yoklamasını (poll) beklemek yerine eşzamansız mantığı eşzamanlı bir test
sarmalayıcısı veya yerel bir çalışma zamanı yürütücüsü üzerinden açıkça
sürün ve `Result` değerlerini açıkça doğrulayın (`()` döndüren bir `@test`,
`?` ile hata yayamaz):

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

Sahte bir saate veya yalnızca teste özel bir bağlama mı ihtiyacınız var?
Sahte saat test kalıpları için **[Yemek Kitabı → Dayanıklılık
kalıpları](/tr/docs/cookbook/resilience)** sayfasına bakın.

## CI entegrasyonu {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Code Scanning / SARIF için:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### Klasik / TAP uyumlu CI (Jenkins, BuildKite vb.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Özel panolar (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

JSON şeması kararlıdır ve gerileme veritabanı için
`verum-pbt-regressions/v1` şemasını, kıyaslamalar için ise buna benzer
bir bench-result şemasını izler. Gerilemeleri ana dala girmeden
yakalamak için CI'da çalıştırmalar arasındaki farkı alın.

## Kapsam (Coverage) {#coverage}

```bash
verum test --aot --coverage
```

`--coverage`, AOT test ikili dosyalarını işlev başına bir giriş sayacı
dizisiyle enstrümante eder ve kaç işlevin enstrümante edildiğini
raporlar. Bu sayaçları harici profil biçimlerine (`.profraw` /
`llvm-cov` gibi) dışa aktarma henüz uygulanmamıştır; kesin kapsam için
**[Araçlar → Test etme (Kapsam)](/tr/docs/tooling/testing#coverage)**
bölümüne bakın.

### Neyi takip etmeli {#what-to-track}

Test kapsamlılığını değerlendirirken ham satır kapsamı yerine **dal kapsamına
(branch coverage)** öncelik verin: tek bir deyim içeren bir `match` kolu
tek bir girdiyle kapsanabilirken test edilmemiş bir dalı hâlâ
gizleyebilir. Doğrulama bilincine sahip projelerde dal testini
iyileştirme sözleşmeleri ve `@property` üreteçleriyle birleştirin.

## Kıyaslama (Benchmarking) — ne zaman, neyi, nasıl {#benchmarking-when-what-how}

### Ne zaman `@bench` yazılmalı {#when-to-write-a-bench}

- İşlev sıcaktır — bir `--profile` alev grafiğinde yer alıyordur veya
  önemsediğiniz bir kıyaslamanın ölçülebilir bir yüzdesini oluşturuyordur.
- İşlevin, daha hızlı olduğunu göstermek istediğiniz bilinen kötü bir
  alternatifi vardır (ör. "dize birleştirme, bir Builder'dan 5× daha
  yavaştır").
- Bir CI temel çizgi denetimiyle belirli bir sıcak yolda gerilemelere
  karşı koruma sağlıyorsunuzdur.

### Ne zaman `@bench` yazılmamalı {#when-not-to-write-a-bench}

- İşlev bir sıcak nokta (hotspot) değildir. Kıyaslama çabası = gürültü.
- Varyans, başlık ±CI95 aralığının tespit etmek istediğiniz gerilemeden
  daha geniş olacağı kadar yüksektir. Önce varyansı düşürün.
- İşlev G/Ç veya sistem çağrıları yapıyordur — bunlar işlev gövdesinde
  ölçtüğümüz her şeyi bastırır. Saf hesaplama için mikro kıyaslamalar
  kullanın.

### Kurallar ve uzlaşımlar {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // yineleme başına ek yükü amorti et

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

`ITERS` değerini tek bir `@bench` çağrısı ~1-10 ms sürecek şekilde
seçin. Çok kısa olursa zamanlayıcı gürültüsü baskın çıkar; çok uzun
olursa düzenle-kıyasla döngüsünü hızlı yineleyemezsiniz.

Yorumlayıcı modu kıyaslamaları (`--interp`) için test altyapısı 100M
VBC yönerge sınırını devre dışı bırakır — bkz. **[Araçlar → Özellik
tabanlı test](/tr/docs/tooling/property-testing#gotchas)**.

### Temel çizgiler (Baselines) {#baselines}

```bash
# Herkesin karşılaştırma yapabileceği bir temel çizgiyi kaydedin
verum bench --aot --save-baseline main

# Değişikliğinizden sonra kaydedilmiş temel çizgiyle karşılaştırın (insan tarafından
# okunabilir fark; `--format json` seçeneğinin temel çizgi karşılaştırma çıktısını
# bastırdığını ve `BenchResult` türünün `regressed` alanı içermediğini unutmayın)
verum bench --aot --baseline main --noise-threshold 5.0
```

Anlamlılık testi: bir gerileme yalnızca (a) medyan gürültü eşiğinden
fazla hareket ettiğinde VE (b) mevcut değer ile temel çizginin %95
güven aralıkları (CI) örtüşmediğinde işaretlenir. Her iki koşul da
sağlanmalıdır.

## Gerileme (Regression) DB iş akışı {#regression-db-workflow}

`target/test/pbt-regressions.json` dosyasını depoya işleyin (küçük ve
kararlı bir JSON dosyasıdır). Temiz bir klon üzerindeki bir CI
çalıştırması, yeni tohumlar çekmeden önce geçmişteki tüm başarısız
tohumları **ilk olarak** yeniden çalıştırır — test paketiniz geçmiş
hataları *bilir*.

Bir gerileme veritabanı tohumu (hata düzeltildiği için) geçtiğinde,
girdi otomatik olarak budanır. Hata düzeltmesi = veritabanında bir
satır daha az, elle bakım gerekmez.

Bir yeniden düzenleme sonrasında veritabanı yönetilemeyecek kadar
büyümüşse:
```bash
rm target/test/pbt-regressions.json   # sil; bir sonraki hatadan yeniden oluştur
```

## Sahte nesneler (Mocks ve fakes) {#mocks-and-fakes}

Verum'un bağlam sistemi bağımlılık enjeksiyonunu doğrudan yönetir. Bir
bağlamın sahte uygulamasını tanımlayın ve bir test süresi boyunca
`provide` ile bağlayın:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// üretim
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// test
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Kapsamlı bir `provide Database = fake { ... }` bloğu sahte bağlamı kendi
gövdesi için bağlar ve çıkışta dış sağlayıcıyı geri yükler.
`using [Logger]`, `using [Clock]`, `using [Random]` ve benzeri
bağlamları kullanan belirlenimci testler için bu kalıbı kullanın.

## Yaygın anti-kalıplar {#common-anti-patterns}

### Test = içine `assert` serpiştirilmiş üretim kodu {#test-production-code-with-assert-sprinkled-in}

```verum
// KÖTÜ — sıkı bağlılık: üretim kodunun bu birebir yeniden yazımı,
// üretim kodunun sahip olduğu aynı hata sınıfını yakalayamaz.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Bir test üretim kodundan *bağımsız* olmalıdır. Bir **modele** — yavaş
ama bariz bir referansa, elle hesaplanmış bir beklenen değere veya
matematiksel bir değişmeze — karşı test edin. Kendinizi test içinde
üretim mantığını yeniden uygularken buluyorsanız, test etmiyorsunuzdur.

### Testlerde uyutma (sleep) kullanmak {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

Bir `sleep`, makinenizin o anda ne yaptığına bağlı gizli bir yarış
koşuludur. Sistemi bilinen bir duruma sürün (bir eşzamanlılık ilkeli,
zaman aşımlı bir yoklama döngüsü, sahte bir saat) ve durumu denetleyin.

### Kararsız (flaky) bir testi silerek devre dışı bırakmak {#disabling-a-flaky-test-by-deletion}

Test bir uyarı işaretidir (canary). Onu öldürmeyin.
`@ignore("requires external platform fixture")` özniteliği,
CI'ı kırmadan hatayı `--list` çıktısında ve `--include-ignored`
çalıştırmalarında görünür tutar. Sonra *hatayı düzeltin.*

### Test yardımcısının içine mantık gizlemek {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 satırlık kurulum */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Yardımcılar iyidir; dallanma mantığını test gövdesinden gizleyen
yardımcılar iyi değildir. `make_request` kendi karar ağacına sahipse,
yukarıdaki testler sisteminizi değil, yardımcıyı test ediyor demektir.

## Test paketinin kendi performansı için ipuçları {#performance-tips-for-the-test-suite-itself}

- **Her test dosyasını bir kez derleyin.** Çalıştırıcı bunu otomatik
  olarak yapar; yalnızca tek bir yardımcıyı çağırmak için devasa
  geçişli ağaçları `mount` etmeyin.
- **Yalnızca `--release` doğrulamaları** testlere değil
  `@cfg(debug_assertions)` içine aittir. Geliştirmede testleri hızlı
  tutun.
- **Büyük fikstür verileri** `tests/fixtures/` içinde yaşar ve
  `fs.read_to_string` ile yüklenir. Bir test dosyasına 10 bin satırlık
  bir JSON sabiti yapıştırmayın — ayrıştırıcı her yeniden derlemede
  bunun bedelini öder.
- **İlgili testleri gruplayın** ki dosyanın az sayıda içe aktarması
  olsun. Tek bir içe aktarılmış modülü paylaşan 20 test, her biri kendi
  kopyasını içe aktaran 20 dosyadan daha hızlı derlenir.
- **`[test].proptest_cases` değerini doğru boyutlandırın.** Varsayılan 256
  durum geliştirme döngüleri için hızlıdır; gecelik CI için
  `-Z test.proptest_cases=10000` ile artırın.

## Ayrıca bakınız {#see-also}

- **[Araçlar → Test etme](/tr/docs/tooling/testing)** — bayrak düzeyinde başvuru.
- **[Araçlar → Özellik tabanlı test](/tr/docs/tooling/property-testing)** — PBT derinlemesine inceleme.
- **[Başvuru → CLI komutları](/tr/docs/reference/cli-commands#verum-test)** — her bayrak.
- **[Başvuru → Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry#testing)** — her öznitelik.
- **[Başvuru → verum.toml](/tr/docs/reference/verum-toml)** — `[test]` şeması.
- **[Rust'tan geçiş → test etme](/tr/docs/migrating/from-rust#testing)** — `cargo test` ↔ `verum test` hızlı başvuru rehberi.
