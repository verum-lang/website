---
sidebar_position: 12
title: "Adım adım test rehberi"
description: "Verum belgeleri: Adım adım test rehberi."
locale: "tr"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/tr/docs/tutorials/testing-walkthrough"
---

# Adım adım test rehberi — sıfırdan olgun bir test paketine {#testing-walkthrough-from-zero-to-a-mature-suite}

Uygulamalı bir eğitim: küçük bir metin yardımcı aracı cog’u oluşturacak ve
test paketini tek bir basit doğrulamadan başlayarak özellik tabanlı
testlere, parametreli durumlara, regresyon kilitlemeye, performans testlerine
(benchmark) ve CI çıktısına kadar büyüteceğiz. Her kod parçası dağıtılan
`verum` ikili dosyasıyla derlenir — varsayımsal sözdizimi yoktur.

Yolculuk yerine doğrudan referansa geçmek istiyorsanız **[Araçlar
→ Test etme](/tr/docs/tooling/testing)** sayfasına atlayın.

## Hızlı başlangıç {#quick-start}

Tam bir `verum test` projesi iskeleti oluşturmadan önce hem somut doğrulamaları
hem de bir eşgüçlülük (idempotence) özelliğini gösteren kendi kendine yeten bir
metin yardımcı aracı denetimi çalıştırın:

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## Kurulum {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Küçük bir metin işleme kütüphanesi yazacağız: `reverse`, `is_palindrome`,
`title_case`. `src/lib.vr` dosyasını şu içerikle değiştirin:

```verum
// src/lib.vr
public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

`title_case` içine gizlenmiş ince hataya dikkat edin: zaten büyük harf olan
karakterleri yeniden büyük harfe çevirmeyi atlamaya çalıştık; bu da onları
`else` dalına yönlendirip bunun yerine küçük harfe dönüştürüyor. 4. Adım,
özellik tabanlı testin bu hatayı otomatik olarak bulup küçültmesini sağlayacaktır.

Kendi test dosyalarımızı eklemeden önce iskele olarak oluşturulan `tests/lib_test.vr` dosyasını silin.

## 1. Adım — ilk `@test` {#step-1-the-first-test}

`tests/reverse.vr` dosyasını oluşturun:

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Çalıştırın:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Bilmeniz gereken iki şey:

- Test koşucusu, `@test` özniteliği sayesinde `reverse_hello` işlevini buldu
  ve onu `reverse::reverse_hello` (`dosya::fn`) şeklinde adlandırdı.
- Varsayılan AOT katmanı, her test dosyası için yerel (native) bir ikili dosya
  derler. Hızlı iç döngü yinelemesi için `--interp` kullanın:

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## 2. Adım — `@test_case` ile çoklu durumlar {#step-2-many-cases-with-testcase}

`reverse_world`, `reverse_empty`, … gibi ayrı işlevler yazabilirdik.
Daha iyisi: `@test_case` özniteliklerini tek bir işlevin üzerine yığın ve
koşucunun bunları genişletmesine izin verin.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

Her durum kendi test adına dönüşür:

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

3. satır başarısız olursa `reverse::reverse_table[3] ... FAILED` çıktısını
görürsünüz — hangi satırın bozulduğunu anlamak için hata detayını okumanıza
gerek kalmaz. Bunu büyük bir `for` döngüsü kullanma anti-kalıbıyla karşılaştırın:
ilk hata döngüyü durdurur ve sonraki tüm satırları gizler.

Tek bir satırı filtrelemek tam dize eşitliği ile çalışır:

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## 3. Adım — ilk özellik testi {#step-3-the-first-property-test}

*Her Text için* `reverse(reverse(x)) == x` olduğunu fark ediyoruz. Bu bir
özelliktir — test düzeneğinin rastgele girdiler (varsayılan olarak 256 adet,
`verum.toml` içindeki `[test].proptest_cases` ile yapılandırılır) üretmesine izin verin:

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

Test düzeneği `Text` üretecinden (generator) rastgele dizeler üretir (yazdırılabilir
ASCII karakterlerinin yanı sıra çok baytlı Unicode kod noktaları da dahil).

Daha kapsamlı bir keşif istiyorsanız:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## 4. Adım — PBT ile hata bulma {#step-4-find-a-bug-with-pbt}

Şimdi `is_palindrome` ve `title_case` işlevlerini test edin. `tests/props.vr` dosyasını oluşturun:

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Çalıştırın:

```bash
$ verum test --interp
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

Test düzeneği:

1. Biri özelliği bozana kadar rastgele dizeler çekti (4. yineleme).
2. 16 karakterlik başarısız girdiyi tek bir karaktere `("c")` küçülttü.
3. Tohumu (seed) `target/test/pbt-regressions.json` dosyasına kaydetti.
4. Tek satırlık bir yeniden oynatma komutu yazdırdı.

Kaydedilen tohumu inceleyin:

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

Bu dosyayı commit’leyin. Bundan sonraki her CI çalıştırması **önce bu tohumu
yeniden oynatır**; hata bir gün geri dönerse test paketiniz onu hemen yakalar.

## 5. Adım — hatayı düzeltin, veritabanının budanmasını izleyin {#step-5-fix-the-bug-watch-the-db-prune}

Küçültülmüş girdi `("c")`, kusuru anında açığa çıkarır: 1. geçiş `"c"`yi
`"C"`ye dönüştürür ve 2. geçişte `start_of_word && !c.is_uppercase()`
ifadesi `false` olur, bu yüzden `else` dalı `"C"`yi tekrar `"c"`ye küçültür.
`src/lib.vr` içindeki `title_case` işlevini düzeltin:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

Yeniden çalıştırın:

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

Regresyon veritabanındaki tohum ilk sırada yeniden oynatıldı (hâlâ başarısız
olan tohuma sabitlenmiş durumda), düzeltme testi geçti ve kayıt **otomatik olarak
budandı**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

Veritabanı yalnızca *şu anda başarısız olan* tohumları tutar. Hata düzeltmeleri
elle bakım gerektirmez.

## 6. Adım — sınırlı iyileştirme güdümlü üreteçler {#step-6-bounded-refinement-driven-generators}

Uzunluk sınırlı bir test ekleyin:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

Bu zaten yeterince özlü. Ancak küçük girdiler *gerektiren* bir işlevi test
etmek istediğinizi varsayalım. İyileştirme türleri üreteci doğrudan besler:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // Küçük n değerleri için elle ayarlanmış; sınırlar tür tarafından denetlenir.
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

Üreteç `Int{ it >= 1 && it <= 64 }` türünü okur ve bu sınır içinde değerler
üretir; küçültücü (shrinker) de bu sınırın içinde kalır. Sıfır şablon kod.

## 7. Adım — `seed` ile bir regresyonu kilitleme {#step-7-locking-down-a-regression-with-seed}

Bir yeniden düzenleme (refactor) sırasında `title_case` hatasının geri
döndüğünü varsayalım. Düzelttikten sonra *tam olarak* o tarihsel tohumun
test paketine kalıcı olarak gömülmesini istersiniz:

```verum
// Regresyon testi — title_case içinde kelime başındaki büyük harfler
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

`seed` ayarlandığında test düzeneği o tohum üzerinde *tam olarak tek bir yineleme*
çalıştırır. Fiilen, belgelenmiş tarihsel bir girdiye sahip bir `@test` işlevi gibidir.

## 8. Adım — katmanı bilinçli seçin {#step-8-pick-a-tier-on-purpose}

Varsayılan katman AOT’tur. Geliştirme sırasında hızlı geri bildirim için `--interp`,
CI’ın çalıştırdığı derleme için `--aot` kullanın:

```bash
verum test --interp                       # geliştirme döngüsü
verum test --interp --filter title_case   # tek bir alana odaklanma
verum test --aot                          # birleştirme öncesi doğruluk kontrolü
verum test --aot --coverage               # işlev başına giriş sayaçlarıyla enstrümante etme
```

`--coverage`, AOT test ikili dosyalarını işlev başına giriş sayaçlarıyla
enstrümante eder ve kaç işlevin enstrümante edildiğini bildirir (`.profraw`
/ `llvm-cov` gibi harici biçimlere dışa aktarım henüz gerçekleştirilmemiştir).
Özellik testleri `--tier` değerinden bağımsız olarak **her zaman** yorumlayıcı
üzerinden çalışır — bkz. **[Araçlar → Özellik testleri](/tr/docs/tooling/property-testing#how-a-property-is-run)**.

## 9. Adım — CI’a bağlayın {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Code Scanning için (hatalar PR farklarında satır içi görünür):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

TAP uyumlu altyapı için:

```bash
verum test --aot --format tap | prove -e cat -
```

`target/test/pbt-regressions.json` dosyasını commit’lemeyi unutmayın —
bu, her tarihsel PBT hatasını test paketine kalıcı olarak kilitleyen küçük bir JSON dosyasıdır.

## 10. Adım — bir performans testi (benchmark) yazın {#step-10-write-a-benchmark}

`reverse` işlevinin maliyetini ölçmek için onu aynı girdi üzerinde art arda
çalıştırın ve değişiklikler arasındaki sonuçları karşılaştırın. `verum bench`,
sıfır argümanlı her `@bench` işlevini ısınma (warm-up) ve ölçüm aşamaları
boyunca art arda çağırır:

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

Optimizasyondan önce bir taban çizgisi (baseline) kaydedin:

```bash
verum bench --aot --save-baseline pre-opt
```

Değişiklikten sonra bununla karşılaştırın:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

Test düzeneği yalnızca değişim % 5’i aştığında VE mevcut ile taban
çizgisinin % 95 güven aralıkları (CI) örtüşmediğinde bir regresyon bildirir —
her iki koşulun da sağlanması gerekir, böylece tekil gürültülü çalıştırmalar
yanlış alarm vermez.

## 11. Adım — belirli bir hatayı ayıklama {#step-11-debugging-a-specific-failure}

Her hatada yazdırılan tohum, hata ayıklamayı tek satırlık bir komuta dönüştürür:

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Etkileşimli yorumlayıcı ile bir adım daha ileri gidin — ara değerleri
yazdırın, sorunu daraltın:

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // tek yineleme -> yazdırmak güvenli
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture`, yazdırma çıktılarının terminalinize ulaşmasını sağlar.

## 12. Adım — alışkanlık özeti {#step-12-summary-of-muscle-memory}

| Görev | Komut |
|-------|-------|
| Hızlı yerel geri bildirim | `verum test --interp` |
| Yalnızca tek bir test | `verum test --interp --filter foo` |
| Tek bir özellik hatasını yeniden oynatma | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| Birleştirme öncesi | `verum test --aot` |
| Keşfedilen testleri listeleme | `verum test --list` |
| Yalnızca yoksayılanları çalıştırma | `verum test --ignored` |
| Yoksayılanlar dahil tümü | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Kapsam (Coverage) | `verum test --aot --coverage` |
| Benchmark taban çizgisi kaydetme | `verum bench --aot --save-baseline main` |
| Taban çizgisine göre karşılaştırma | `verum bench --aot --baseline main` |

## Sırada ne var {#what-next}

- **[Araçlar → Test etme](/tr/docs/tooling/testing)** — tam referans.
- **[Araçlar → Özellik testleri](/tr/docs/tooling/property-testing)** — üreteç/küçültücü derinlemesine inceleme.
- **[Kılavuzlar → Test en iyi uygulamaları](/tr/docs/guides/testing-best-practices)** — tasarım kuralları, anti-kalıplar.
- **[Referans → CLI komutları](/tr/docs/reference/cli-commands#verum-test)** — her bayrak.
- **[Referans → Öznitelik kaydı](/tr/docs/reference/attribute-registry#testing)** — her öznitelik.
