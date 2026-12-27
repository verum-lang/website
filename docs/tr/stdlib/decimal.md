---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational ve Modular"
description: "Standart kütüphanede kesin sayısal aritmetik: sabit duyarlıklı Decimal, keyfi duyarlıklı BigInt ve BigDecimal, kanonik Rational kesirler ve modüler sayılar kuramı ilkelleri."
status: partial
status_detail: "Yorumlayıcı uyumluluğu beş alt modülün tamamını kapsar: bigint, rational ve modular kararlıdır; decimal ve bigdecimal kısmi durumdadır (bigdecimal üzerinde yorumlayıcı ve yerel regresyon kapsamı vardır)."
slug: "/tr/docs/stdlib/decimal"
locale: "tr"
canonicalId: "stdlib/decimal"
canonicalSha256: "ac2e541ca9136215"
---

# `core.text.numeric` — Kesin sayısal aritmetik {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric`, IEEE 754 ikili kayan noktalı sayıların (`Float`) temsil
hatasına yol açtığı iş yükleri için Verum'un Halka 2 (`core/rings.toml` içinde
`data`) kesin sayısal ailesidir. Beş alt modülün tamamı derleyici intrinsikleri
veya AST uzantıları olmaksızın saf Verum ile gerçekleştirilmiştir ve temel
öğeleri `core.text.numeric` üzerinden yeniden dışa aktarılır:

- **`Decimal`** (`core.text.numeric.decimal`) — sıfır yığın ayırmalı, sabit
  duyarlıklı 64 bit katsayılı ondalık ($\text{coefficient} \times 10^{-\text{scale}}$,
  $0 \le \text{scale} \le 18$).
- **`BigInt`** (`core.text.numeric.bigint`) — Knuth Algoritma D bölmesi ve
  işaretsiz bayt serileştirmesine sahip, little-endian $10^9$ tabanlı
  depolamada keyfi duyarlıklı işaretli tamsayı.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — `BigInt` katsayısı
  ile desteklenen keyfi duyarlıklı ondalık ($0 \le \text{scale} \le 1024$);
  PostgreSQL `NUMERIC`, MySQL `DECIMAL` ve `core.money.Money` için kullanılır.
- **`Rational`** (`core.text.numeric.rational`) — bölmenin asla duyarlılık
  kaybetmediği ($1/3 + 1/3 + 1/3 = 1$), `BigInt` üzerinde kesin sadeleştirilmiş
  `numerator / denominator` kesirleri.
- **`modular`** (`core.text.numeric.modular`) — `BigInt` üzerinde sayılar kuramı
  ilkelleri: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`
  (Tonelli-Shanks), Miller-Rabin `is_probable_prime` ve Çin Kalan Teoremi
  (`crt`, `crt2`).

## Doğru sayısal türü seçme {#choosing-the-right-numeric-type}

| İş yükü | Önerilen tür | Neden |
|---|---|---|
| Yaklaşık 18 anlamlı basamak içinde hızlı kesin ondalıklar | `core.text.numeric.Decimal` | Denetimli taşmalı ve açık `RoundingMode` seçenekli sıfır ayırmalı 64 bit `Int` katsayısı |
| Keyfi duyarlıklı tamsayılar, büyük sayaçlar, sayılar kuramı | `core.text.numeric.BigInt` | `div_rem` ve bayt dönüşümlü, $10^9$ tabanlı parçalarda sınırsız işaretli tamsayı |
| Yüksek duyarlıklı ondalıklar, zincirleme finansal çarpanlar, PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | `1024`'e kadar ölçekle sınırsız `BigInt` katsayısı; ara katsayı taşması yok |
| Kayıpsız bölme, kesin mutabakat oranları | `core.text.numeric.Rational` | Kanonik sadeleştirilmiş `BigInt` kesri; yuvarlamayı `to_bigdecimal` ile görüntülemeye kadar erteleyin |
| Para birimi güvenli parasal tutarlar | [`core.money.Money`](./money.md) | `BigDecimal`'i bir ISO 4217 `Currency` ile eşleştirir, alt birim ölçeğini zorlar ve para birimi uyuşmazlıklarını reddeder |
| Modüler aritmetik, asallık, CRT, modüler karekökler | `core.text.numeric.modular` | `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin'in saf `BigInt` uygulamaları |
| İşaretsiz çok duyarlıklı RSA / açık anahtar bayt uzuvları | `core.math.big_uint.BigUint` | RFC 8017 bayt düzenleri ve modüler üs alma için eniyilenmiş $2^{32}$ tabanlı işaretsiz uzuvlar |
| Bilimsel döngüler, ML tensörleri, istatistik | `Float` | İkili yuvarlama kabul edilebilir olduğunda donanım IEEE 754 `f64` verimi |
| Zaman damgaları, bayt ofsetleri, kesin sayaçlar | `Int` | Yuvarlama veya yığın ayırması olmadan kesin 64 bit tamsayı |

## Hızlı başlangıç {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Bankacı yuvarlamalı sabit duyarlıklı Decimal
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Kayıpsız Rational aritmetiği
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // Keyfi duyarlıklı BigDecimal -> kesin Rational -> yuvarlanmış BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // BigInt üzerinde modüler aritmetik
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Sabit duyarlıklı ondalık (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal`, kesin bir 10 tabanlı değeri $\text{coefficient} \times 10^{-\text{scale}}$
biçiminde iki 64 bit tamsayıda saklar. Her işlem taşmayı ve ölçek sınırlarını
denetler ve `Result<Decimal, DecimalError>` döndürür.

### Türler ve sabitler {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // işaretli 64 bit tamsayı; işareti taşır
    scale:       Int,    // 0 <= scale <= MAX_SCALE (18)
};

public type DecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | Overflow          { public op: Text }
    | DivByZero;

public type RoundingMode is
    | HalfEven    // bankacı yuvarlaması (IEEE 754 varsayılanı; +0.5 sapmasını ortadan kaldırır)
    | HalfUp      // yarımları sıfırdan uzağa yuvarlar
    | HalfDown    // yarımları sıfıra doğru yuvarlar
    | Truncate;   // sıfıra doğru koşulsuz kırpma
```

- `Decimal`, `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` ve `Ord` uygular (`Display` `to_text()` yazar, `Debug` `Decimal(<value>)` yazar ve eşitlik/sıralama `compare` aracılığıyla sayısal olarak karşılaştırır).
- `RoundingMode`, `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular.
- `DecimalError`, `Clone`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular.

### Kurucular, bileşenler ve yüklemler {#constructors-components-and-predicates}

| Yöntem | İmza | Notlar |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | Kanonik `(0, 0)` ve `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Hata vermez `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | `scale < 0` veya `scale > 18` olduğunda `ScaleOutOfRange` ile reddeder |
| `coefficient` / `scale` | `fn(&self) -> Int` | Kesin işaretli katsayı ve kesirli basamak sayısı (korunan sondaki sıfırlar dahil, örn. `-12.340` → `-12340` ve `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | İşaret sınıflandırması |
| `abs` / `neg` | `fn(&self) -> Decimal` | Büyüklük ve işaret tersleme (ölçeği korur) |

### Aritmetik ve yuvarlama {#arithmetic-and-rounding}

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
public fn div_trunc(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
```

- `add` ve `sub`, daha küçük ölçekli işleneni 19 girdili bir `10^k` arama
  tablosuyla hizalar ve denetimli 64 bit aritmetik gerçekleştirir; hizalama
  veya toplama 64 bit işaretli aralığı aşarsa `DecimalError.Overflow` döndürür.
- `mul` ölçekleri toplar (`scale > 18` durumunu `ScaleOutOfRange` ile reddeder)
  ve işaretli 64 bit çarpma taşmasını denetler (`{0, 1}` dışındaki `k` için
  `Int64.MIN * k` reddedilir).
- `div` işlenen ölçeklerini hizalar, kalan artık için bir yapışkan (sticky) bit
  ile `precision + 1` uzun bölme basamağı çıkarır ve `mode` değerine göre
  yuvarlar. Bölme işarete duyarlıdır (`precision = 1` ile `(-7) / 2` -> `-3.5`).
- `div_round` varsayılan olarak `RoundingMode.HalfEven` kullanır; `div_trunc`
  `scale = 0` düzeyinde `RoundingMode.Truncate` ile tamsayı bölümü hesaplar.

`precision = 0` düzeyinde kanonik `5 / 2 = 2.5` yarım eşitliği için:

| Kip | Sonuç | Eşitlik bozma kuralı |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Tam yarımları çift sondaki basamağa yuvarlar (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Yarımları sıfırdan uzağa yuvarlar |
| `RoundingMode.HalfDown` | `2` | Yarımları sıfıra doğru yuvarlar (yalnızca yapışkan bit ayarlıysa yukarı artırır) |
| `RoundingMode.Truncate` | `2` | Yuvarlama basamağını koşulsuz olarak atar |

### Karşılaştırma, ayrıştırma ve işleme {#comparison-parsing-and-rendering}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;

public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self) -> Text;
```

- `compare`, farklı işaretler için hızlı işaret yolu alır ve eşleşen işaretler
  için ölçekleri hizalar; ölçek hizalaması taşacaksa metin karşılaştırmasına
  geri döner.
- `parse_decimal`, isteğe bağlı baştaki/sondaki ASCII boşluklarını
  (`' '`, `'\t'`, `'\n'`, `'\r'`), isteğe bağlı `+` veya `-` işaretini, tamsayı
  basamaklarını ve kesir basamaklarıyla isteğe bağlı `.` işaretini kabul eder.
  Negatif sınıra doğru biriktirerek `Int64.MIN` değerini kabul eder, sondaki
  kesir sıfırlarını korur (`"1.50"` → `coefficient: 150, scale: 2`) ve bilimsel
  gösterimi (`e`/`E`) `ParseInvalidShape` ile reddeder.
- `to_text` her geçerli `Decimal` için gidiş-dönüş yapar:
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Keyfi duyarlıklı tamsayılar (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt`, keyfi büyüklükteki işaretli tamsayıları bir işaret bayrağı artı
little-endian $10^9$ tabanlı parçalardan (`BIGINT_BASE = 1_000_000_000`,
`BIGINT_DIGITS_PER_CHUNK = 9`) oluşan bir `List<Int>` olarak temsil eder.
Kanonik değişmezler her genel giriş noktasında korunur: baştaki sıfır parçası
yoktur, her parça `[0, 999_999_999]` aralığındadır ve sıfır `sign = false`,
`digits = []` olarak temsil edilir.

### Türler ve hata yüzeyi {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // ancak ve ancak negatifse true; sıfırda sign = false
    public digits: List<Int>,  // little-endian 10^9 tabanlı parçalar
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt`, `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` ve `Ord` uygular (`Display` `to_text()` yazar, `Debug` `BigInt(<value>)` yazar ve eşitlik/sıralama `compare` işlevine devreder).
- `BigIntError`, `Clone`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular.

### API özeti {#api-summary}

| Kategori | İmzalar | Notlar |
|---|---|---|
| Kurucular | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` baştaki/sondaki ASCII boşluklarına ve isteğe bağlı `+`/`-` işaretine izin verir; ondalık noktaları ve üsleri reddeder |
| Yüklemler ve tekli işlemler | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` yalnızca en az anlamlı parçayı inceler (`10^9` çifttir) |
| Aritmetik | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Klasik `O(N·M)` çarpma; çok parçalı bölme için tek parça hızlı yolu veya Knuth Algoritma D. `div_rem` sıfıra doğru kırpılmış işaret kuralını kullanır (`rem`, `self` işaretini alır) |
| Karşılaştırma | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Hızlı işaret yolu, ardından parça sayısı ve büyüklük karşılaştırması |
| Skaler ve metin dönüşümü | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()`, değer işaretli 64 bit `Int` içine (`Int64.MIN` dahil) sığdığında `Maybe.Some(n)` döndürür |
| İşaretsiz bayt birlikte çalışabilirliği | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Büyüklük üzerinde çalışır (işaret yok sayılır); `0` boş listeye kodlanır; dolgulu kodlayıcılar `byte_length() > length` ise boş liste döndürür |

### Örnek {#example}

```verum
mount core.text.numeric.bigint.{BigInt, parse_bigint};

fn bigint_example() {
    let a = parse_bigint(&"123456789012345678901234567890").unwrap();
    let b = BigInt.from_int(987654321);
    let (q, r) = a.div_rem(&b).unwrap();
    assert(q.mul(&b).add(&r).eq(&a));

    let bytes = BigInt.from_int(0x0102).to_unsigned_bytes_be_padded(4);
    assert_eq(bytes.len(), 4);
    assert(BigInt.from_unsigned_bytes_be(&bytes).eq(&BigInt.from_int(0x0102)));
}
```

---

## Keyfi duyarlıklı ondalıklar (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal`, bir `BigInt` katsayısını `MAX_SCALE_BIG = 1024` değerine kadar
bir tamsayı ölçeğiyle eşleştirir. 64 bit katsayı tavanı olmadan `Decimal`'in
kesin anlambilimini ve `RoundingMode` türünü paylaşarak zincirleme finansal
veya veritabanı hesaplamalarındaki ara katsayı taşmasını ortadan kaldırır.

### Türler ve sabitler {#types-and-constants-1}

```verum
public const MAX_SCALE_BIG: Int = 1024;

public type BigDecimal is {
    coefficient: BigInt,
    scale:       Int,       // 0 <= scale <= MAX_SCALE_BIG (1024)
};

public type BigDecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | DivByZero;
```

- `BigInt`, `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` ve `Ord` uygular (`Display` `to_text()` yazar, `Debug` `BigInt(<value>)` yazar ve eşitlik/sıralama `compare` işlevine devreder).
- `BigIntError`, `Clone`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular.

`BigInt` katsayısı sınırsız olduğu için `BigDecimalError` türünün `Overflow`
varyantı olmadığına dikkat edin; `mul` ve `div` yalnızca ortaya çıkan ölçek
`MAX_SCALE_BIG` sınırını aştığında `ScaleOutOfRange` döndürür.

- `BigDecimal`, `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` ve `Ord` uygular (`Display` `to_text()` yazar, `Debug` `BigDecimal(<value>)` yazar ve eşitlik/sıralama ölçekler arası sayısal karşılaştırmayı `compare` aracılığıyla yapar).
- `BigDecimalError`, `Clone`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular.

### API özeti {#api-summary-1}

| Kategori | İmzalar | Notlar |
|---|---|---|
| Kurucular | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` hem katsayıyı hem ölçeği kayıpsız korur |
| Bileşenler ve yüklemler | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Kesin `&BigInt` katsayısını daraltmadan ödünç alır |
| Aritmetik | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Tümü `Result<BigDecimal, BigDecimalError>` döndürür; `div`, korunan basamaklar sıfır olduğunda bile tam bölüm işaretini işler |
| Karşılaştırma ve dönüşüm | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()`, `coefficient` `Int` içine sığdığında ve `scale` `0..=18` aralığında olduğunda `Maybe.Some` döndürür (`19` ölçeğindeki sıfır için `Maybe.None` döner) |

---

## Kesin rasyonel sayılar (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational`, kesin rasyonel sayıları `BigInt` üzerinde kanonik sadeleştirilmiş
`numerator / denominator` kesirleri olarak temsil eder:

- Her zaman `denominator > 0` (işaret `numerator` içinde taşınır).
- Her işlemden sonra `gcd(|numerator|, denominator) == 1`.
- Sıfır kanonik olarak `0 / 1` şeklindedir.

### Türler ve hata yüzeyi {#types-and-error-surface-1}

```verum
public type Rational is {
    numerator:   BigInt,
    denominator: BigInt,
};

public type RationalError is
    | DenominatorIsZero
    | ParseEmpty
    | ParseInvalidShape { public reason: Text }
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int };
```

- `Rational`, `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` ve `Ord` uygular (`Display` `to_text()` yazar, `Debug` `Rational(<value>)` yazar ve eşitlik/sıralama `compare` işlevine devreder).
- `RationalError`, `Clone`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular.

### API özeti {#api-summary-2}

| Kategori | İmzalar | Notlar |
|---|---|---|
| Kurucular | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` kesir biçimini (`"3/4"`, `"-22/7"`), tamsayı biçimini (`"-7"`) veya ondalık biçimini (`"-12.340"` → `-617/50`) kabul eder; `"x/0"` girdisini `DenominatorIsZero` ile reddeder |
| Yüklemler ve tekli işlemler | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()`, `0` üzerinde `DenominatorIsZero` hatası verir |
| Kesin aritmetik | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Dört işlemin tamamı kesindir ve Öklid EBOB'u (GCD) ile otomatik sadeleştirilir |
| Karşılaştırma, işleme ve yuvarlama | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()`, `denominator == 1` olduğunda `"num"`, aksi halde `"num/den"` işler; `to_bigdecimal` sınırda sonlu bir ölçeğe yuvarlar |

### Kesin türler arası dönüşümler {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` kesin katsayı ve
  ölçeği korur.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()`, yalnızca katsayı `Int`
  içine sığdığında ve ölçek `0..=18` aralığında olduğunda başarılı olur.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` ve
  `Rational.from_bigdecimal(&bd)` sadeleştirilmiş kesri kesin olarak kurar
  (örneğin `-12.340`, `-617/50` olur).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` kesin kesri
  istenen ondalık ölçeğe yuvarlar.

---

## Modüler aritmetik ve sayılar kuramı (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular`, `[0, m)` aralığına matematiksel Öklid
indirgemesi (negatif olmayan kalanlar) kullanarak `BigInt` üzerinde sayılar
kuramı algoritmaları sunar.

### Hata taksonomisi {#error-taxonomy}

```verum
public type ModularError is
    | ZeroModulus
    | NoInverse           { reason: Text }
    | NegativeExponent    { reason: Text }
    | LengthMismatch      { residues_len: Int, moduli_len: Int }
    | EmptyInput          { what: Text }
    | NotCoprime          { reason: Text }
    | NotQuadraticResidue { reason: Text }
    | NotPrime            { reason: Text };
```

`ModularError`, `Clone`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular.

### İşlevler {#functions}

| İşlev | İmza | Anlambilim ve hata koşulları |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Negatif olmayan Öklid en büyük ortak böleni; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Negatif olmayan en küçük ortak kat `\|a * b\| / gcd(a, b)`; işlenenlerden biri `0` ise `0` döndürür |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | `a * s + b * t == g` olacak biçimde `(g, s, t)` döndüren yinelemeli genişletilmiş Öklid algoritması |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Kare al ve çarp $base^{exp} \bmod m$; `m == 1` -> `0`, `exp == 0` -> `1` (`m > 1` için); `m == 0` (`ZeroModulus`) ve `exp < 0` (`NegativeExponent`) durumlarını reddeder |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | `ext_gcd` ile $a \cdot x \equiv 1 \pmod m$ koşulunu sağlayan benzersiz $x \in [0, m)$; `m == 0` (`ZeroModulus`) veya $\gcd(a, m) \ne 1$ (`NoInverse`) durumlarını reddeder |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | $p \equiv 3 \pmod 4$ için kapalı biçimli hızlı yolla Tonelli-Shanks modüler karekökü (tek asal `p` için $x^2 \equiv a \pmod p$). $p < 3$ veya çift `p` (`NotPrime`) ile Euler ölçütü aracılığıyla kalan olmayanları (`NotQuadraticResidue`) reddeder. Çağıran `p`'nin asal olduğundan emin olmalıdır |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Çağıran tarafından sağlanan tanıklar üzerinde deterministik Miller-Rabin asallık testi (`[2, n - 2]` dışındaki tanıklar atlanır). `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` kullanımı $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$ için deterministiktir |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Benzersiz $x \in [0, \prod m_i)$ döndüren yapıcı Çin Kalan Teoremi; uzunluk uyuşmazlığını (`LengthMismatch`), boş listeleri (`EmptyInput`), sıfır modülü (`ZeroModulus`) veya aralarında asal olmayan modülleri (`NotCoprime`) reddeder |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | `crt` üzerinde iki modüllü kolaylık sarmalayıcısı |

### Örnek: CRT, Tonelli-Shanks ve Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Genişletilmiş Öklid özdeşliği: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Çin Kalan Teoremi: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Modüler karekök: r^2 ≡ 10 (mod 13) => r = 6 veya 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Deterministik Miller-Rabin denetimi
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Standart protokol uygulamaları {#standard-protocol-implementations}

`core.text.numeric` içindeki her sayısal değer türü ve hata türü standart biçimlendirme, klonlama ve eşitlik protokollerini uygular (tüm sıralı sayısal değerlerde `Ord` ve yığın üzerinde değil stack üzerinde ayrılan türlerde `Copy` ile):

| Tür | Uygulanan protokoller | Notlar |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` ölçekler arasında `compare` ile sayısal karşılaştırma yapar; `Display` `to_text()`, `Debug` `Decimal(<value>)` yazar |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` ve `Debug` varyant adını (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) yazar |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Yığın (heap) destekli `List<Int>` (`Copy` değildir); `Display` `to_text()`, `Debug` `BigInt(<value>)` yazar |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `BigInt` desteklidir (`Copy` değildir); `PartialEq`/`Eq`/`Ord` ölçekler arasında `compare` ile sayısal karşılaştırma yapar |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `BigInt` desteklidir (`Copy` değildir); `Display` `to_text()`, `Debug` `Rational(<value>)` yazar |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Varyantlar ve alanlar arasında yapısal eşitlik |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Varyantlar ve alanlar arasında yapısal eşitlik |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Varyantlar ve alanlar arasında yapısal eşitlik |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Varyantlar ve alanlar arasında yapısal eşitlik |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Varyantlar ve alanlar arasında yapısal eşitlik |

---

## PostgreSQL `NUMERIC` ile entegrasyon {#integration-with-postgresql-numeric}

`core.database.postgres.wire.codec` içindeki PostgreSQL ikili aktarım kodeği,
hem `Decimal` hem de keyfi duyarlıklı `BigDecimal` türlerini doğrudan
PostgreSQL'in 10000 tabanlı `NUMERIC` aktarım biçimine bağlar:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Sıfır ayırmalı tamsayı hızlı yolu:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Sabit duyarlıklı Decimal kodlayıcı (BigDecimal üzerinden paylaşılan 10000 tabanlı kodlayıcıya yönlendirir):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Keyfi duyarlıklı BigDecimal kodlayıcı (tam PostgreSQL NUMERIC aralığı):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Kolaylık metin kodlayıcı (parse_bigdecimal ile ayrıştırır, 18 basamak sınırını kaldırır):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// BigDecimal içine ikili aktarım çözücüsü (PostgreSQL NaN ve ±Infinity değerlerini reddeder):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Güncel sınırlar {#v0-boundaries-and-v1-follow-ups}

| Yüzey | Güncel davranış | Notlar |
|---|---|---|
| `Decimal` duyarlılığı ve ölçeği | 64 bit `Int` katsayısı (~18 anlamlı basamak), ölçek `0..=18` | Değerler 64 bit aralığını veya `18` ölçeğini aştığında `BigDecimal` kullanın |
| `BigDecimal` duyarlılığı ve ölçeği | Sınırsız `BigInt` katsayısı, ölçek `0..=1024` (`MAX_SCALE_BIG`) | Çarpma zincirlerinde kontrolsüz bellek büyümesini önlemek için ölçeği sınırlar |
| Karışık `Decimal` / `BigDecimal` işlemleri | Açık dönüşüm gerekir | `BigDecimal.from_decimal(&d)` veya `bd.try_to_decimal()` ile dönüştürün |
| Bölme ve yuvarlama | `div(&other, precision, mode)`, `div_round` (`HalfEven`) ve `div_trunc` ile desteklenir | Hem `Decimal` hem `BigDecimal` üzerinde kullanılabilir; `Rational.div` kesindir |
| Bilimsel gösterim ayrıştırma | `parse_decimal` / `parse_bigdecimal` içinde desteklenmez | Standart ondalık biçim sağlayın (ör. `"1.5e3"` yerine `"1500"`) |
| Karekök ve aşkın işlevler | `Decimal` / `BigDecimal` üzerinde desteklenmez | Modüler karekök (`mod_sqrt`) tek asallar üzerinde `BigInt` için desteklenir |
| `BigInt` çarpma ve bayt birlikte çalışabilirliği | Klasik `O(N·M)` çarpma; `O(N^2)` $10^9$ tabanı ↔ 256 tabanı dönüşümü | Büyük işaretsiz $2^{32}$ tabanlı kriptografik uzuvlar için `core.math.big_uint.BigUint` kullanın |
| `mod_sqrt` ve `is_probable_prime` | `mod_sqrt` tek asal `p` varsayar (kalan olmayan aramasını `10_000` ve döngü yinelemelerini `1_024` ile sınırlar); `is_probable_prime` açık tanıklar alır | Asallık önceden garanti değilse `p`'yi `is_probable_prime` ile doğrulayın |

## Uyumluluk durumu {#conformance-status}

| Alt modül | Durum | Uyumluluk paketi |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Ayrıca bkz. {#see-also}

- **[Stdlib → money](./money.md)** — `BigDecimal` üzerine kurulu para birimi farkındalıklı `Money`.
- **[Stdlib → PostgreSQL](./database-postgres.md)** — `Decimal` ve `BigDecimal` kullanan ikili `NUMERIC` aktarım kodeği.
- **[Stdlib → text](./text.md)** — `Text` biçimlendirme ve ayrıştırma yardımcıları.
- **[Stdlib → math](./math.md)** — kayan noktalı matematik ve `core.math.big_uint.BigUint`.
