---
sidebar_position: 18
title: "Money — para birimi farkındalıklı parasal değer"
description: "ISO 4217 alt birimleriyle Currency türü, para birimine uygun aritmetik, adil bölme ve uyumsuz para birimleri için açık hatalar içeren Money türü."
status: regression-only
slug: "/tr/docs/stdlib/money"
locale: "tr"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money`, bir `BigDecimal` tutarını bir para birimiyle eşleştirir. Her tutar, para biriminin en küçük biriminin ölçeğine sahiptir.

## Para birimi {#currency}

`Currency.code()`, para birimi kodunu `&Text` olarak ödünç alır. `Currency.minor_units()`, ondalık duyarlılığını `Int` olarak döndürür. `Currency.eq(&other)` (ve `==`) yalnızca ISO kodlarını karşılaştırır. Aşağıdaki önceden tanımlanmış üreticileri (factories) kullanın veya özel bir tanımlayıcı için `Currency.new(code, minor_units)` çağırın. `core.money`, modül kökünde `Currency`, önceden tanımlanmış 25 üreticinin tamamı, `Money` ve `MoneyError` öğelerini yeniden dışa aktarır.

### Önceden tanımlanmış para birimleri {#predefined-currencies}

| Grup | Kurucular | Alt birimler |
|---|---|---|
| Sıfır ondalıklı | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| İki ondalıklı | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Üç ondalıklı | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Para oluşturma {#constructing-money}

`Money.from_minor_units(units, currency)`, alt birimlerin işaretli bir `BigInt` sayımını kabul eder. `Money.zero(currency)` aynı ölçekte sıfır oluşturur. Her ikisi de `Result<Money, MoneyError>` döndürür. Özel bir para birimi `0..=1024` aralığı dışında bir ölçek isterse hata, `BigDecimalError.ScaleOutOfRange` ve istenen ölçeği taşıyan `MoneyError.Underlying` olur.

`Money.from_amount(amount, currency)`, mevcut bir `BigDecimal` kabul eder ve ölçeğinin `currency.minor_units()` ile eşleştiğini denetler. Bir uyuşmazlık, beklenen ve gerçek ölçeklerle birlikte `MoneyError.ScaleMismatch` döndürür. `money.amount()`, inceleme için kesin tutarı ödünç alır. `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` ve `to_text()` (`"<amount> <CODE>"` biçiminde) herhangi bir `Money` değeri üzerinde başarısız olmadan çalışır.

## Aritmetik ve bölme {#arithmetic-and-splitting}

`add`, `sub`, `compare` ve karşılaştırma yardımcıları `eq`, `lt`, `gt`, `le` ve `ge`, eşleşen para birimi kodları ve alt birim duyarlılığı gerektirir. Farklı kodlar `MoneyError.CurrencyMismatch` üretir. Aynı koda ve farklı duyarlılıklara sahip tanımlayıcılar `MoneyError.ScaleMismatch` üretir. Para birimi dönüştürme için çağıran taraf bir döviz kuru sağlar.

`mul_scalar` ve `div_scalar`, bir `BigDecimal` ve bir `RoundingMode` kabul eder. Sonucu para biriminin duyarlılığına yuvarlarlar. Sıfıra bölme `MoneyError.DivByZero` üretir.

`split(n)`, işaretli bir tutarı `n` paya böler. Kalan tükenene kadar ilk payların her biri büyüklük açısından bir fazladan alt birim alır. Bu, pozitif ve negatif tutarlar için kesin toplamı korur. Pozitif olmayan bir pay sayısı `MoneyError.InvalidSplit` üretir.

```verum
mount core.money.currency.usd;
mount core.money.money.Money;
mount core.text.numeric.bigint.BigInt;

fn main() {
    let bill = Money.from_minor_units(BigInt.from_int(10000), usd()).unwrap();
    let thirds = bill.split(3).unwrap();
    assert_eq(thirds[0].to_text(), "33.34 USD");
    assert_eq(thirds[2].to_text(), "33.33 USD");
}
```

## Çapraz başvurular {#cross-references}

- [Ondalık aritmetik ve kesin dönüşümler](./decimal.md)
