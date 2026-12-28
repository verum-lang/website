---
sidebar_position: 35
title: Test tarifleri
description: "Verum belgeleri: Test tarifleri."
locale: "tr"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/tr/docs/cookbook/testing-recipes"
---

# Test tarifleri {#testing-recipes}

En sık karşılaşılan test örüntüleri için kopyala-yapıştır kullanıma hazır
kısa kod parçaları. Daha uzun anlatım için bkz. **[Kılavuzlar → En iyi test
uygulamaları](/tr/docs/guides/testing-best-practices)**.

## Hızlı Başlangıç {#quick-start}

Verum'un yerleşik `assert`, `assert_eq` ve `assert_ne` işlevlerini (`!` makro
soneki olmadan) kullanarak bir kodlama/çözme gidiş-dönüş değişmezini doğrulayın:

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## Öznitelikler ve doğrulamalar hızlı başvuru tablosu {#testing-cheat-sheet}

| Yapı | Amaç |
|---|---|
| `@test` | `tests/*.vr` altında keşfedilen birim veya entegrasyon testi |
| `@test_case(a, b, expected)` | Parametreli tablo güdümlü test satırı |
| `@property` | Rastgeleleştirilmiş özellik testi (varsayılan `256` durum + küçültme) |
| `@should_panic` / `@ignore("reason")` | Beklenen panik denetimi / geçici olarak sabitlenen test |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Yerleşik doğrulamalar (`!` soneki yoktur) |
| `assert_approx_eq(left, right, eps)` | Konumsal kayan nokta tolerans doğrulaması |

## Gidiş-dönüş özelliği (kodla → çöz = birim) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Bunu her serileştirici için kullanın: JSON, BSON, Protobuf, kendi ikili
biçimleriniz. Test koşucusu negatifleri, MAX, MIN ve sınır durumlarını
sizin için kendiliğinden deneyecektir.

## Cebirsel yasalar {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Cebirsel özdeşlikler dünyadaki en ucuz özellik testleridir — ve yeniden
düzenleme gerilemelerini anında yakalarlar.

## Referans model fark testi {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — güvenilir (yerinde sıralar)
    assert_eq(mine, expected);
}
```

Kodunuzu yavaş ama doğruluğu apaçık bir referansa karşı test edin.
Ayrışma hatayı gösterir; özellik tüm girdi uzayını kapsar.

## Sınırlı iyileştirme güdümlü girdiler {#bounded-refinement-driven-inputs}

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

Üreteç iyileştirmeyi okur ve `[0, 8192]` aralığında kalır; küçültücü
(shrinker) de sınırı gözetir. `gen_len_in_range(...)` yardımcısına gerek yoktur.

## Eşgüçlülük (Idempotence) {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Kurallı (canonical) bir biçime yakınsaması gereken her şey için: büyük/küçük
harf katlama, URL normalleştirme, JSON kurallaştırma, AST sadeleştirme.

## Ters çiftler {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — AST üzerinden gidiş-dönüş
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

`f` ve `f_inv` elinizde olduğunda, `f_inv(f(x)) == x` (veya
`f(f_inv(y)) == y`) özelliği bedava kapsamdır.

## Zaman aşımlı async testi {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

Koşucu `async fn`'yi otomatik olarak işler; `[test].timeout_secs`
bildirim ayarı dış koruma sınırıdır.

## Taklit edilmiş (mock) bağlam (DI) {#mocked-context-di}

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

`provide Ctx = value { ... }` blokları taklitlerin kapsamını belirler;
çıkışta üretim kablolaması geri yüklenir. Üretimde `using [X]` kullanan
her şey testlerde enjekte edilebilir hale gelir.

## Panik yolunu test etme {#testing-a-panic-path}

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // Aynı testte diğer kutup: yasal bir para çekme işlemi
    // yakalanmamalıdır. Tek taraflı bir denetim, her zaman `Err`
    // döndüren bir `catch_unwind` karşısında da aynı şekilde geçer.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind`, `Result<T, PanicInfo>` döndürür — hiçbir zaman `Result<T, Text>`
döndürmez — böylece yakalanan `PanicInfo` değerini inceleyebilir ve hem
panikleyen hem de paniklemeyen yolları doğrulayabilirsiniz. Yalnızca bir
paniğin gerçekleştiğini doğrulaması gereken basit `Unit` döndüren iddialar
için `core.base.panic.assert_panics(f)` doğrudan `catch_unwind(f)` işlevine
devreder ve `f` normal dönerse başarısız olur.

:::caution{title="Panikleri yakalarken dikkat edilmesi gereken iki tuzak"}
**Çalışma zamanı tuzağı (trap) bir panik değildir.**
`catch_unwind(|| { let _ = 10 / 0; })` `Err` DÖNDÜRMEZ — sıfıra bölme
herhangi bir geri sarma (unwind) başlamadan önce `Division by zero` ile
sonlanır. Yalnızca açık bir `panic(…)` (ve `assert` ile `unreachable` dahil
onun üzerine kurulu doğrulama yardımcıları) yakalanabilir.

**Deyimle (statement) biten bir kapatma (closure) gövdesi.** Soysal
`catch_unwind<T, F: fn() -> T>` ile gövdesi noktalı virgülle biten bir kapatma
(`|| { something_bad(); }`) `T = Unit` çıkarımında başarısız olabilir. Bloğu
açık bir `()` ile bitirin veya gövdeyi ifade olarak yazın —
`|| something_bad()`.
:::

## Parametreli gerileme {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // tarihsel Unicode hatası
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Bir hata her ortaya çıktığında yeni bir satır ekleyin; `[6]` tarihsel
kayıt haline gelir.

## Stdout üzerinden anlık görüntü (snapshot) {#snapshot-via-stdout}

Üretilen çıktıyı yakalayın ve depoya eklenmiş bir altın (golden) dosyaya
karşı farkını alın. Sözleşmesi *“tam olarak bu metni üret”* olan her kod
için kullanışlıdır — hata biçimlendiriciler, kod üretimi, güzel yazdırıcılar,
CLI yardım ekranları:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Çıktı kasıtlı olarak değiştirildiğinde altın dosyayı güncelleyin:
`file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Kararsız (flaky) bir testi kilitleme {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* network call */ }
```

```bash
verum test                          # bunu atlar
verum test --include-ignored        # elle çalıştırır
verum test --ignored                # yalnızca kararsız/atlanan yığın
```

Kararsız testleri silmeyin — bir şeylerin ters gittiğinin tek sinyali
onlardır. İşaretleyin, sonra düzeltin.

## CI'da kıyaslama (bench) gerileme denetimi {#bench-regression-check-in-ci}

```bash
# değişiklik öncesi: mevcut sayıları kilitle (target/bench/main.json yazar)
verum bench --aot --save-baseline main

# değişiklik sonrası: anlamlılık denetimiyle yan yana tablo yazdır
verum bench --aot --baseline main --noise-threshold 5.0

# target/bench/main.json'a karşı CI kapısı için makinece okunabilir JSON (verum-bench/v1)
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

Gerileme = medyanın eşikten daha fazla yavaşlaması VE %95 güven
aralıklarının (CI) örtüşmemesi. Her iki koşul da sağlanmalıdır.

## Ayrıca bkz. {#see-also}

- **[Kılavuzlar → En iyi test uygulamaları](/tr/docs/guides/testing-best-practices)** — tasarım kuralları ve karşı-örüntüler.
- **[Öğreticiler → Test rehberi](/tr/docs/tutorials/testing-walkthrough)** — eksiksiz geliştirici yolculuğu.
- **[Araçlar → Özellik testi](/tr/docs/tooling/property-testing)** — üreteç ve küçültücü başvurusu.
- **[Tarif Kitabı → Yansıtmaya uygun yüklemler](/tr/docs/cookbook/logic-functions)** — PBT'ye karşı değişmezler üzerinde kanıtlar.
