---
sidebar_position: 18
title: "Money — para birimi farkındalıklı parasal değer"
description: "Para birimi denetimli aritmetik, açık yuvarlama ve kalan koruyucu bölme ile ISO 4217 Currency tanımlayıcıları ve BigDecimal destekli Money değerleri."
status: partial
status_detail: "core-tests/money/currency ve core-tests/money/money; ISO 4217 Currency tanımlayıcıları, MoneyError ADT'si ile BigDecimal destekli Money kurucuları, para birimi denetimli aritmetik, açık yuvarlama, kalan koruyucu bölme, karşılaştırmalar ve ISO biçimlendirmesi üzerinde yorumlayıcı kapsamına sahiptir; yerel AOT denkliği ayrı doğrulama gerektirir."
slug: "/tr/docs/stdlib/money"
locale: "tr"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — Para birimi farkındalıklı parasal değerler {#core-money-currency-aware-monetary-values}

`core.money`, **Halka 5 (domain)** düzeyinde kesin, para birimi etiketli
finansal aritmetik sağlar. Her `Money` değeri keyfi duyarlıklı bir `BigDecimal`
tutarını bir ISO 4217 `Currency` tanımlayıcısıyla eşleştirerek ondalık ölçeğin
her zaman para biriminin alt birim duyarlılığına (örneğin `USD` için `2`,
`JPY` için `0` ve `BHD` için `3` ondalık basamak) eşit olmasını zorunlu kılar.

Türleri ve önceden tanımlanmış para birimi kurucularını doğrudan modül kökünden
(`mount core.money.{Money, MoneyError, Currency, usd, eur};`) veya tanımlayıcı
alt modüller olan `core.money.currency` ve `core.money.money` üzerinden bağlayın.

## Parasal veya sayısal bir API seçme {#choosing-a-monetary-or-numeric-api}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| Zorunlu para birimi ve alt birim ölçeğiyle kesin defter tutarları, fiyatlar, faturalar ve bakiyeler | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (`core.money` içinde yeniden dışa aktarılır) |
| ISO 4217 para birimi üstverisi ve önceden tanımlanmış 25 adet sıfır/iki/üç ondalıklı üretici | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()`, vb. | `core.money.currency` (`core.money` içinde yeniden dışa aktarılır) |
| Açık yuvarlamalı vergi/oran ölçeklendirme ve kalan koruyucu hesap bölme | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Boyutsuz oranlar, yüzdeler, baz puanlar ve keyfi duyarlıklı ara formüller | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Finansal olmayan bilimsel veya geometrik kayan noktalı matematik | `Float` / `Float32` | `core.base` / `core.math` |

## Hızlı başlangıç {#quick-start}

Bu örnek bir fatura ara toplamını hesaplar, bankacı yuvarlaması
(`RoundingMode.HalfEven`) ile %8,25 satış vergisi uygular ve son toplamı bir
kuruş bile kaybetmeden veya uydurmadan üç ödeyici arasında böler:

```verum
mount core.money.{Money, MoneyError, usd};
mount core.text.numeric.{BigInt, RoundingMode, parse_bigdecimal};

fn invoice_per_person() -> Result<List<Money>, MoneyError> {
    let subtotal = Money.from_minor_units(BigInt.from_int(10000), usd())?;
    let tax_rate = parse_bigdecimal(&"0.0825").unwrap();

    let tax = subtotal.mul_scalar(&tax_rate, RoundingMode.HalfEven)?;
    let total = subtotal.add(&tax)?;
    assert_eq(total.currency().code(), &"USD");
    assert_eq(total.to_text(), "108.25 USD");

    // 108.25 USD = 10825 sent = 3 * 3608 + 1 artan sent
    let shares = total.split(3)?;
    assert_eq(shares[0].to_text(), "36.09 USD");
    assert_eq(shares[1].to_text(), "36.08 USD");
    assert_eq(shares[2].to_text(), "36.08 USD");
    Result.Ok(shares)
}

fn main() {
    let shares = invoice_per_person().unwrap();
    print(f"shares: {shares[0].to_text()}, {shares[1].to_text()}, {shares[2].to_text()}\n");
}
```

## Modül düzeni {#module-layout}

| Modül | Dışa aktarımlar |
| --- | --- |
| `core.money` | `Currency`, önceden tanımlanmış 25 ISO 4217 para birimi üreticisinin tamamı, `Money` ve `MoneyError` kök yeniden dışa aktarımları. |
| `core.money.currency` | `Currency` tanımlayıcı türü, içkin yöntemler, protokol uygulamaları ve önceden tanımlanmış 25 para birimi üreticisi. |
| `core.money.money` | `Money` değer türü, kurucular, yüklemler, aritmetik, adil bölme, karşılaştırmalar, işleme ve `MoneyError`. |

## `Currency` {#currency}

`Currency`, bir para birimi kodunu ve alt birim ondalık duyarlılığını özel
alanlarda saklar. `Text` referans sayımlı olduğu için klonlama maliyetsizdir.
`Currency`; `Clone`, `Display` (yalnızca `"USD"` gibi ISO kodunu işler),
`Debug`, `PartialEq` ve `Eq` uygular.

| Yöntem | İmza | Açıklama |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Özel bir para birimi tanımlayıcısı oluşturur. ISO kodu geçerliliğinden ve alt birim duyarlılığından çağıran sorumludur. |
| `code` | `fn code(&self) -> &Text` | ISO 4217 para birimi kodunu ödünç alır. |
| `minor_units` | `fn minor_units(&self) -> Int` | Ondalık duyarlılığı döndürür (bir alt birimdeki kesirli basamak sayısı). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | İki para birimini yalnızca ISO koduna göre karşılaştırır (`PartialEq` / `==` ile eşleşir). |

### Önceden tanımlanmış ISO 4217 üreticileri {#predefined-iso-4217-factories}

Sıfır argümanlı 25 üretici işlevinin tamamı bir `Currency` değeri döndürür
ve `core.money` içinde yeniden dışa aktarılır:

| Alt birimler | Kurucular |
| --- | --- |
| `0` (kesirli alt birim yok) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (sent / standart) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (fils / millime) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money`, `BigDecimal` tutarını ve `Currency` değerini özel olarak saklar ve
her kurucu ve işlem boyunca `money.amount().scale() == money.currency().minor_units()`
değişmezini korur. Sabit genişlikli 64 bit `Decimal` yerine `BigDecimal`
kullanmak, büyük defterlerde veya yüksek duyarlıklı ara çarpımlarda sessiz
taşmayı önler.

### Kurucular ve erişimciler {#constructors-and-accessors}

| Yöntem | İmza | Davranış |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Var olan bir `BigDecimal` değerini sarmalar. Herhangi bir ölçek uyuşmazlığını `MoneyError.ScaleMismatch { expected, actual }` ile reddeder. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | İşaretli bir alt birim tamsayı sayımından kesin tutar oluşturur. `BigDecimal`'in `0..=1024` aralığı dışındaki ölçekleri `MoneyError.Underlying` üzerinden reddeder. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | `currency.minor_units()` ölçeğinde sıfır tutar oluşturur. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Alttaki kesin `BigDecimal` tutarını ödünç alır. |
| `currency` | `fn currency(&self) -> &Currency` | Ekli `Currency` tanımlayıcısını ödünç alır. |

### Yüklemler, işaret işlemleri ve işleme {#predicates-sign-operations-and-rendering}

Bu işlemler asla başarısız olmaz ve para birimini ile ölçeği korur:

| Yöntem | İmza | Açıklama |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | Tutar sıfıra eşitse `true`. |
| `is_negative` | `fn is_negative(&self) -> Bool` | Tutar sıfırdan kesin olarak küçükse `true`. |
| `is_positive` | `fn is_positive(&self) -> Bool` | Tutar sıfırdan kesin olarak büyükse `true`. |
| `abs` | `fn abs(&self) -> Money` | Aynı para biriminde negatif olmayan büyüklüğü döndürür. |
| `neg` | `fn neg(&self) -> Money` | Aynı para biriminde işareti terslenmiş tutarı döndürür. |
| `to_text` | `fn to_text(&self) -> Text` | Sondaki kesir sıfırlarını koruyarak `"<amount> <ISO_CODE>"` (örneğin `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`) biçiminde işler. |

### Aritmetik ve adil bölme {#arithmetic-and-fair-splitting}

| Yöntem | İmza | Davranış |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Kesin toplam `self + other`. Para birimleri uyuşmazsa `CurrencyMismatch` veya `ScaleMismatch` ile başarısız olur. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Kesin fark `self - other`. `add` ile aynı para birimi anlaşma sözleşmesine sahiptir. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Boyutsuz bir `BigDecimal` skaler ile çarpar ve `mode` kullanarak `currency.minor_units()` ölçeğine geri yuvarlar. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Boyutsuz bir `BigDecimal` skalere böler ve `currency.minor_units()` ölçeğine yuvarlar. Sıfır bölen `MoneyError.DivByZero` üretir. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Kesin toplamları `self` değerine eşit olan `n` paya böler. Pozitif olmayan `n`, `MoneyError.InvalidSplit` üretir. |

### Karşılaştırmalar {#comparisons}

Tüm karşılaştırma işlemleri para birimi anlaşmasını doğrular ve çapraz para
birimi karşılaştırmalarının asla sessizce sıralanmaması için `Result` döndürür:

| Yöntem | İmza | Açıklama |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Tek bir para birimi içinde üç yönlü karşılaştırma (`Less`, `Equal`, `Greater`). |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Eşitlik denetimi (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Kesin küçük. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Kesin büyük. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Küçük veya eşit. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Büyük veya eşit. |

## Adil kalan bölme {#fair-remainder-splitting}

`split(n)`, tutarı işaretli alt birim tamsayı sayımına ($M$) dönüştürür,
kırpılmış bölme yoluyla bölümü $q = M / n$ ve kalanı $r = M \bmod n$ olarak
hesaplar ve artan $|r|$ alt birimi ilk $|r|$ öğeye birer birer dağıtır:

- Pozitif tutarlar için ilk $r$ pay $q + 1$ alt birim, kalan $n - r$ pay $q$
  alt birim alır.
- Negatif tutarlar için ilk $|r|$ pay $q - 1$ alt birim (sıfırdan bir birim
  daha uzak), kalan $n - |r|$ pay $q$ alt birim alır.

Döndürülen payların toplamı her zaman yuvarlama sapması olmaksızın özgün
`Money` değerine birebir eşittir.

## Hata taksonomisi {#error-taxonomy}

`MoneyError`; `Display`, `Debug`, `PartialEq` ve `Eq` uygular:

| Varyant | Genel alanlar | Ne zaman döndürülür |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` veya herhangi bir karşılaştırma farklı ISO para birimi kodlarına sahip işlenenler aldığında. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` ölçeği `currency.minor_units()` değerinden farklı bir `BigDecimal` aldığında veya iki işlenen aynı ISO kodunu paylaşıp farklı özel `minor_units` taşıdığında. |
| `DivByZero` | *(yok)* | `div_scalar` sıfır `divisor` aldığında. |
| `InvalidSplit` | `reason: Text` | `split(n)` çağrısı `n <= 0` aldığında. |
| `Underlying` | `source: BigDecimalError` | Alttaki bir `BigDecimal` işlemi başarısız olduğunda (`0..=1024` dışındaki özel bir para birimi için `BigDecimalError.ScaleOutOfRange` gibi). |

:::note{title="MoneyError.Underlying üzerinde eşitlik"}
`BigDecimalError`, `PartialEq` ve `Eq` uygulasa da `MoneyError` üzerindeki
`PartialEq` uygulaması şu anda herhangi iki `MoneyError.Underlying`
varyantını sarmalanmış `source` yükünü incelemeden eşit olarak
karşılaştırmaktadır. `BigDecimalError` nedenlerini ayırt etmeniz
gerektiğinde doğrudan `MoneyError.Underlying { source }` üzerinde eşleme
yapın (ve `source` değerlerini `==` ile karşılaştırın).
:::

## Güvenlik, duyarlılık ve bellek anlambilimi {#safety-precision-and-memory-semantics}

- **Sınırsız duyarlılık:** `Money`, sabit genişlikli 64 bit tamsayı yerine
  `BigInt` ile desteklenen bir `BigDecimal` saklar. Büyük hazine toplamları
  ve yüksek duyarlıklı skaler çarpımlar asla sessizce taşmaz veya anlamlı
  basamak kaybetmez. Küçük tutarları sıcak yol sabit genişlikli aritmetiğe
  aktarırken `money.amount().try_to_decimal()` sonucunu inceleyin.
- **Ölçek değişmezi:** Her `Money` kurucusu ve işlemi
  `money.amount().scale() == money.currency().minor_units()` koşulunu garanti
  eder. Yuvarlama ilkesinin çağrı noktasında her zaman görünür olması için
  hem `mul_scalar` hem de `div_scalar` açık bir `RoundingMode` (`HalfEven`,
  `HalfUp`, `HalfDown` veya `Truncate`) gerektirir.
- **Sıfır kopyalı inceleme:** `amount()`, `currency()` ve `Currency.code()`,
  alttaki arabellekleri klonlamadan CBGR denetimli ödünç almalar
  (`&BigDecimal`, `&Currency`, `&Text`) döndürür. Bir `Currency` klonlamak
  yalnızca `Text` kodu üzerindeki referans sayacını artırır.

### Açık para birimi dönüşümü ve hata işleme {#explicit-currency-conversion-and-error-handling}

`add`, `sub` ve karşılaştırmalar uyuşmayan para birimlerini reddettiğinden,
çapraz para birimi dönüşümü çağıran tarafından sağlanan bir döviz kuruyla
açıkça gerçekleştirilir:

```verum
mount core.money.{Currency, Money, MoneyError, eur, usd};
mount core.text.numeric.{BigDecimal, BigInt, RoundingMode, parse_bigdecimal};

fn convert_currency(
    source: &Money,
    fx_rate: &BigDecimal,
    target: Currency,
    mode: RoundingMode,
) -> Result<Money, MoneyError> {
    let raw = match source.amount().mul(fx_rate) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    let one = BigDecimal.one();
    let rounded = match raw.div(&one, target.minor_units(), mode) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    Money.from_amount(rounded, target)
}

fn reject_mixed_currencies() {
    let a = Money.from_minor_units(BigInt.from_int(500), usd()).unwrap();
    let b = Money.from_minor_units(BigInt.from_int(500), eur()).unwrap();
    assert(a.add(&b) is Result.Err(MoneyError.CurrencyMismatch { left: _, right: _ }));

    let rate = parse_bigdecimal(&"0.92").unwrap();
    let converted = convert_currency(&a, &rate, eur(), RoundingMode.HalfEven).unwrap();
    assert_eq(converted.to_text(), "4.60 EUR");
}
```

## Tuzaklar ve güncel sınırlamalar {#pitfalls-and-current-limitations}

:::warning{title="Çapraz para birimi ve özel ölçek denetimleri"}
`Currency.eq` (ve `==`) yalnızca ISO kodlarını karşılaştırırken, `Money`
işlemleri **hem** ISO kodunu **hem de** `minor_units` değerini doğrular.
`Currency.new("USD", 2)` ve `Currency.new("USD", 4)` gibi iki özel
tanımlayıcı `Currency` değerleri olarak eşit çıkar; ancak bunlardan oluşturulan
`Money` değerlerini toplamak `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`
döndürür.
:::

- **`Money` üzerinde protokol uygulamaları:** `Money` şu anda `Clone`,
  `PartialEq`, `Eq`, `Ord`, `Display` veya `Debug` uygulamamaktadır. `==`,
  `<` veya doğrudan biçim ara değerlemesi yerine `a.eq(&b)?`, `a.compare(&b)?`
  ve `a.to_text()` kullanın.
- **Yerleşik döviz dönüşümü yok:** Çapraz para birimi aritmetiği her zaman
  reddedilir. Para birimlerini dönüştürmek için açık bir `BigDecimal` döviz
  kuruyla çarpın ve hedef para biriminin alt birim ölçeğinde yeni bir `Money`
  değeri oluşturun.
- **Çalışma zamanı ISO 4217 araması veya yerel biçimlendirme yok:** Yalnızca
  önceden tanımlanmış 25 kurucu ve `Currency.new` mevcuttur; `to_text()` her
  zaman para birimi simgeleri veya yerel gruplama olmadan
  `"<amount> <ISO_CODE>"` yayar.

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Yalnızca kök yeniden dışa aktarımlar. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — önceden tanımlanmış ISO 4217 üreticileri, `Currency.new`, `Currency.eq` ve özellik yasaları yorumlayıcı altında geçer. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — `MoneyError` ADT'sini kapsar; `Money` aritmetik kapsamı `BigDecimal` kararlılığına bağlıdır. |

## Ayrıca bkz. {#see-also}

- [Ondalık aritmetik ve kesin dönüşümler](./decimal.md) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` ve `RoundingMode`.
- [Metin işleme](./text.md) — `Text` biçimlendirme ve ayrıştırma ilkelleri.
