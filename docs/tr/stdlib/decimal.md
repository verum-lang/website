---
sidebar_position: 17
title: "core.text.numeric.decimal — sabit duyarlıklı ondalık aritmetik"
description: "Parasal, finansal ve kayıpsız sayısal iş yükleri için temel sabit duyarlıklı Decimal türü. Bankacı yuvarlaması semantiğiyle ayrıştırma / metne dönüştürme / toplama / çıkarma / çarpma / bölme / karşılaştırma."
status: partial
slug: "/tr/docs/stdlib/decimal"
locale: "tr"
canonicalId: "stdlib/decimal"
canonicalSha256: "d8e2af3e56f2a031"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal`; ikili kayan noktalı sayıların (`Float = f64`) uygun olmadığı
kullanım senaryoları için temel bir standart kütüphane türüdür: parasal
tutarlar, finansal hesaplamalar, bilimsel ölçüm cihazı okumaları ve
PostgreSQL `NUMERIC` parametre bağlama. Değerler tam olarak şu biçimde
temsil edilir:

```text
value = coefficient × 10^(-scale)
```

Gerçekleştirim **saf standart kütüphane** kodudur — yeni AST düğümleri
yoktur, yeni derleyici intrinsikleri yoktur. Her işlem taşmaya karşı
denetlenir ve temsilin sonucu tutamadığı durumlarda kesin bir
`DecimalError` varyantı üretir.

## Decimal ne zaman kullanılır {#when-to-use-decimal}

| İş yükü                               | Kullanılacak tür | Neden |
|---------------------------------------|------------------|-------|
| Para (USD, EUR, JPY, …)               | `Decimal`        | Kayan noktalı yuvarlama büyük ölçekte gerçek para kaybına yol açar. |
| PG `NUMERIC` parametre bağlama        | `Decimal`        | İkili kodlama artık `encode_numeric_from_decimal` üzerinden köprülenir. |
| Bilinen ölçekli bilimsel okumalar     | `Decimal`        | Ölçüm cihazının çözünürlüğünü birebir korur. |
| İstatistik, hızlı döngüler, ML        | `Float`          | `Decimal` işlem başına daha yavaştır; yalnızca doğruluk gerektirdiğinde kullanın. |
| Nanosaniye altı zaman damgaları       | `Int` ns         | Zaman yuvarlanmamalıdır. |

## Tür yüzeyi {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // işaretli i64; değerin işareti coefficient işaretini izler
    scale:       Int,    // 0 ≤ scale ≤ 18
};

public type DecimalError is
      ParseEmpty
    | ParseInvalidChar { byte_offset: Int, byte: Int }
    | ParseInvalidShape { reason: Text }
    | ScaleOutOfRange   { scale: Int }
    | Overflow          { op: Text }
    | DivByZero;

public type RoundingMode is
      HalfEven    // bankacı yuvarlaması (IEEE 754 varsayılanı; +0.5 yanlılığını ortadan kaldırır)
    | HalfUp      // yarımları sıfırdan uzağa yuvarlar
    | HalfDown    // yarımları sıfıra doğru yuvarlar
    | Truncate;   // sıfıra doğru koşulsuz kesme
```

`MAX_SCALE = 18` — en az bir anlamlı basamağı olan `i64` bir `coefficient`
içine sığabilen en büyük ölçek değeridir. Bunun ötesinde oluşturma
denemeleri `ScaleOutOfRange { scale }` hatasını üretir.

## Kurucular {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` ve `one` kanoniktir: `(coefficient: 0, scale: 0)` ve
`(coefficient: 1, scale: 0)`. `from_int` başarısız olmaz.
`from_parts` ise `scale ∉ [0, 18]` durumunu reddeder.

## Tam bileşenler ve dönüşümler {#exact-components-and-conversions}

`coefficient()` işaretli tam sayıyı, `scale()` ise sondaki sıfırlar dahil
ondalık basamak sayısını döndürür. Örneğin `-12.340` değerinin bileşenleri
`-12340` ve `3`tür. Her iki metot da ondalık değeri ödünç alır. Sabit
`Decimal` bir `Int` katsayısı döndürürken, `BigDecimal` paylaşılan bir
`&BigInt` döndürür.

`BigDecimal.from_decimal(&value)` her iki bileşeni de korur. Ters yönde
`try_to_decimal()`, katsayı `Int` içine sığdığında ve ölçek `0..=18`
aralığında olduğunda `Maybe.Some` döndürür. Ölçeği 19 olan sıfır dahil
daha büyük katsayı veya ölçekler için `Maybe.None` döndürür.
`Rational.from_decimal` ve `Rational.from_bigdecimal` sadeleştirilmiş kesri
tam olarak oluşturur. Örneğin `-12.340`, `-617/50` sonucunu verir.

## Yüklemler {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Aritmetik {#arithmetic}

```verum
public fn add(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn sub(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn mul(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn div(
    &self,
    other:     &Decimal,
    precision: Int,
    mode:      RoundingMode,
) -> Result<Decimal, DecimalError>;
public fn div_round(&self, other: &Decimal, precision: Int) -> Result<Decimal, DecimalError>;
public fn div_trunc(&self, other: &Decimal)                  -> Result<Decimal, DecimalError>;
```

`add` / `sub`, 19 girdilik `POW10` tablosu üzerinden ölçekleri hizalar,
ardından katsayıları `checked_add` / `checked_sub` ile toplar veya çıkarır.
`mul`, yeniden daraltmadan önce katsayı çarpımı için `i128` ara değerini
kullanır.

`div`, i64 katsayılar üzerinde klasik uzun bölme uygular; `precision + 1`
uzun bölme adımı yineler (+1 yuvarlama basamağıdır), döngü sonrası kalan
üzerinden yapışkan biti (sticky bit) izler ve `(round_digit, sticky)`
demeti üzerine yuvarlama politikasını uygular. Bölme **işaret duyarlıdır**:
`(-7) / 2` HalfEven sonucunda `-3.5` verir.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Yuvarlama modu semantiği {#rounding-mode-semantics}

Kanonik `5/2 = 2.5` yarı-eşitlik (half-tie) durumu için:

| Mod         | Sonuç  | Notlar |
|-------------|--------|--------|
| `HalfEven`  | `2`    | temsil edilebilir son basamak çift (2 çift, 3 tek → 2) |
| `HalfUp`    | `3`    | yarımları sıfırdan uzağa yuvarlar |
| `HalfDown`  | `2`    | yarımları sıfıra doğru yuvarlar |
| `Truncate`  | `2`    | yuvarlama basamağını atar |

`div_round` için varsayılan mod `HalfEven`dır; çünkü sıradan `HalfUp`
modunun birçok işlem boyunca biriktirdiği sistematik +0.5 yanlılığını
ortadan kaldırır.

## Karşılaştırma {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` işaret hızlı yolunu izler: farklı işaretler katsayılara hiç
dokunmadan sıralamayı belirler. Aynı işaretli değerler ölçekleri hizalar ve
katsayıları doğrudan karşılaştırır. Ölçek hizalamanın kendisinin taşacağı
uç durumda `compare`, işlenmiş metinleri karşılaştırmaya geri döner —
yavaştır ama her zaman doğrudur.

## Ayrıştırma ve metne dönüştürme {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` kanonik ondalık dilbilgisini kabul eder:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

Bilimsel gösterim şu anda `parse_decimal` tarafından kabul edilmemektedir.
Kesir kısmındaki sondaki sıfırlar **korunur**:
`parse_decimal("1.50")` ifadesi `(coefficient: 150, scale: 2)` üretir ve
`to_text` çıktısı `"1.50"` olur.

`to_text`, kanonik metin biçimine göre bayt düzeyinde birebirdir.
Gidiş-dönüş özelliği: her iyi biçimlendirilmiş `Decimal d` için
`parse_decimal(d.to_text()) = Ok(d)` sağlanır.

## PostgreSQL `NUMERIC` ile tümleştirme {#integration-with-postgresql-numeric}

`core.db.postgres.codec` konumundaki PG iletim kodeği, her ikisi de
`Decimal` üzerinden köprülenen şu kodlayıcıları sunar:

```verum
// Tam sayı hızlı yolu (Decimal ayırması yok).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Decimal destekli kodlayıcı (tam sayı olmayan değerler).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Kolaylık sarmalayıcısı: Text → Decimal → kodlama.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Her `NUMERIC` parametre bağlama işlemi, PostgreSQL tarafında tam
sadakatle ikili iletim yolunu kullanır.

## Mevcut sınırlar {#v0-boundaries-and-v1-follow-ups}

| Yüzey | Mevcut davranış | Notlar |
|---|---|---|
| Katsayı duyarlılığı | `Int` (i64, ~18 anlamlı basamak) | Keyfi duyarlıklı `BigInt` katsayıları gerçekleştirilmemiştir |
| Ölçek aralığı | `[0, 18]` | 64 bit katsayı aralığıyla sınırlıdır |
| Bilimsel gösterim ayrıştırma | Desteklenmiyor | Ondalık biçimi kullanın (ör. `"1.5e3"` yerine `"1500"`) |
| Karekök, aşkın işlevler | Desteklenmiyor | Genişletilmiş duyarlıklı ara temsil gerektirir |
| Bölme | Destekleniyor (`RoundingMode.HalfEven` varsayılan) | `div_rounded` üzerinden açık yuvarlama modları |
| Bankacı yuvarlaması | Destekleniyor (`RoundingMode.HalfEven`) | Varsayılan eşitlik bozma modu |

## Test etme {#testing}

Kapsamlı işlevsel test düzeneği
`vcs/specs/L2-standard/text/numeric_decimal.vr` konumundadır. Şunları sınar:

- Her kurucu + her hata yolu.
- Toplama / çıkarma / çarpma ölçek hizalaması + taşma algılama.
- Kanonik `5/2` yarı-eşitlik durumu üzerinde dört yuvarlama modunun tümü.
- `i64::MIN` doygunluğu dahil işaret yayılımı.
- Sondaki sıfırların korunması dahil gidiş-dönüş ayrıştırma / metne dönüştürme sadakati.

## Çapraz başvurular {#cross-references}

- [PostgreSQL iletim kodeği](./database-postgres.md) — birincil
  V1 tüketicisi.
- [`stdlib/text`](./text.md) — metin ayrıştırma araçları.
- [`stdlib/math`](./math.md) — kayan noktalı karşılıklar için.
