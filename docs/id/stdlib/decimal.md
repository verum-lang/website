---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational & Modular"
description: "Aritmetika numerik eksak di pustaka standar: Decimal presisi tetap, BigInt dan BigDecimal presisi arbitrer, pecahan Rational kanonik, serta primitif teori bilangan modular."
status: partial
status_detail: "Kesesuaian interpreter mencakup kelima submodul: bigint, rational, dan modular berstatus stable; decimal dan bigdecimal berstatus partial (dengan cakupan regresi interpreter dan natif pada bigdecimal)."
slug: "/id/docs/stdlib/decimal"
locale: "id"
canonicalId: "stdlib/decimal"
canonicalSha256: "add4bba3430df62d"
---

# `core.text.numeric` — Aritmetika numerik eksak {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` adalah keluarga numerik eksak Cincin 2 (`data` di
`core/rings.toml`) milik Verum untuk beban kerja ketika titik kambang biner
IEEE 754 (`Float`) menimbulkan galat representasi. Kelima submodulnya
diimplementasikan dalam Verum murni tanpa intrinsik kompilator atau ekstensi AST,
dan item intinya diekspor ulang dari `core.text.numeric`:

- **`Decimal`** (`core.text.numeric.decimal`) — desimal koefisien 64-bit
  presisi tetap ($\text{coefficient} \times 10^{-\text{scale}}$,
  $0 \le \text{scale} \le 18$), tanpa alokasi heap.
- **`BigInt`** (`core.text.numeric.bigint`) — bilangan bulat bertanda presisi
  arbitrer dalam penyimpanan basis-$10^9$ little-endian dengan pembagian
  Algoritme D Knuth dan serialisasi bita tak bertanda.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — desimal presisi arbitrer
  yang didukung oleh koefisien `BigInt` ($0 \le \text{scale} \le 1024$),
  digunakan untuk PostgreSQL `NUMERIC`, MySQL `DECIMAL`, dan `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — pecahan tereduksi eksak
  `numerator / denominator` di atas `BigInt` di mana pembagian tidak pernah
  kehilangan presisi ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — primitif teori bilangan di atas
  `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`
  (Tonelli-Shanks), `is_probable_prime` Miller-Rabin, dan Teorema Sisa Cina
  (`crt`, `crt2`).

## Memilih tipe numerik yang tepat {#choosing-the-right-numeric-type}

| Beban kerja | Tipe yang disarankan | Alasan |
|---|---|---|
| Desimal eksak cepat dalam ~18 digit signifikan | `core.text.numeric.Decimal` | Koefisien `Int` 64-bit tanpa alokasi dengan pemeriksaan luapan dan `RoundingMode` eksplisit |
| Bilangan bulat presisi arbitrer, penghitung besar, teori bilangan | `core.text.numeric.BigInt` | Bilangan bulat bertanda tak terbatas dalam potongan basis-$10^9$ dengan `div_rem` dan konversi bita |
| Desimal presisi tinggi, pengali keuangan berantai, PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | Koefisien `BigInt` tak terbatas dengan skala hingga `1024`; tanpa luapan koefisien perantara |
| Pembagian nirkehilangan, rasio rekonsiliasi eksak | `core.text.numeric.Rational` | Pecahan `BigInt` tereduksi kanonik; tunda pembulatan hingga tampilan melalui `to_bigdecimal` |
| Jumlah moneter sadar mata uang | [`core.money.Money`](./money.md) | Memasangkan `BigDecimal` dengan `Currency` ISO 4217, menegakkan skala unit minor dan menolak ketidakcocokan mata uang |
| Aritmetika modular, keprimaan, CRT, akar kuadrat modular | `core.text.numeric.modular` | Implementasi `BigInt` murni untuk `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin |
| Limb bita RSA / kunci publik multi-presisi tak bertanda | `core.math.big_uint.BigUint` | Limb tak bertanda basis-$2^{32}$ yang dioptimalkan untuk tata letak bita RFC 8017 dan pemangkatan modular |
| Loop ilmiah, tensor ML, statistik | `Float` | Throughput `f64` IEEE 754 perangkat keras ketika pembulatan biner dapat diterima |
| Cap waktu, offset bita, penghitung eksak | `Int` | Bilangan bulat 64-bit eksak tanpa pembulatan atau alokasi heap |

## Mulai cepat {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Decimal presisi tetap dengan pembulatan bankir
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Aritmetika Rational nirkehilangan
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal presisi arbitrer -> Rational eksak -> BigDecimal terbulat
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Aritmetika modular di atas BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Desimal presisi tetap (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` menyimpan nilai basis-10 eksak $\text{coefficient} \times 10^{-\text{scale}}$
dalam dua bilangan bulat 64-bit. Setiap operasi memeriksa luapan dan batas
skala lalu mengembalikan `Result<Decimal, DecimalError>`.

### Tipe dan konstanta {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // bilangan bulat 64-bit bertanda; membawa tanda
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
    | HalfEven    // pembulatan bankir (bawaan IEEE 754; menghilangkan bias +0.5)
    | HalfUp      // setengah menjauhi nol
    | HalfDown    // setengah mendekati nol
    | Truncate;   // pemotongan tanpa syarat menuju nol
```

- `Decimal` mengimplementasikan `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, dan `Ord` (`Display` menulis `to_text()`, `Debug` menulis `Decimal(<value>)`, dan kesetaraan/pengurutan membandingkan secara numerik melalui `compare`).
- `RoundingMode` mengimplementasikan `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, dan `Eq`.
- `DecimalError` mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, dan `Eq`.

### Konstruktor, komponen, dan predikat {#constructors-components-and-predicates}

| Metode | Tanda tangan | Catatan |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | Kanonik `(0, 0)` dan `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Tak gagal `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Menolak `scale < 0` atau `scale > 18` dengan `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Koefisien bertanda eksak dan jumlah digit pecahan (termasuk nol ekor yang dipertahankan, mis. `-12.340` → `-12340` dan `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Klasifikasi tanda |
| `abs` / `neg` | `fn(&self) -> Decimal` | Magnitudo dan negasi tanda (mempertahankan skala) |

### Aritmetika dan pembulatan {#arithmetic-and-rounding}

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

- `add` dan `sub` menyelaraskan operan berskala lebih kecil melalui tabel
  pencarian `10^k` berisi 19 entri dan menjalankan aritmetika 64-bit terperiksa,
  mengembalikan `DecimalError.Overflow` jika penyelarasan atau penjumlahan
  melampaui rentang bertanda 64-bit.
- `mul` menjumlahkan skala (menolak `scale > 18` dengan `ScaleOutOfRange`) dan
  memeriksa luapan perkalian bertanda 64-bit (menolak `Int64.MIN * k` untuk
  `k` di luar `{0, 1}`).
- `div` menyelaraskan skala operan, mengekstrak `precision + 1` digit pembagian
  panjang dengan bit lengket (sticky bit) untuk residu tersisa, dan membulatkan
  sesuai `mode`. Pembagian peka terhadap tanda (`(-7) / 2` dengan
  `precision = 1` menghasilkan `-3.5`).
- `div_round` menggunakan `RoundingMode.HalfEven` secara bawaan; `div_trunc`
  menghitung hasil bagi bulat pada `scale = 0` dengan `RoundingMode.Truncate`.

Untuk kasus seri kanonik `5 / 2 = 2.5` pada `precision = 0`:

| Mode | Hasil | Aturan pemecah seri |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Membulatkan seri eksak ke digit ekor genap (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Membulatkan setengah menjauhi nol |
| `RoundingMode.HalfDown` | `2` | Membulatkan setengah mendekati nol (naik hanya bila bit lengket disetel) |
| `RoundingMode.Truncate` | `2` | Membuang digit pembulatan tanpa syarat |

### Perbandingan, penguraian, dan perenderan {#comparison-parsing-and-rendering}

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

- `compare` mengambil jalur cepat tanda untuk tanda yang berbeda dan
  menyelaraskan skala untuk tanda yang sama, lalu beralih ke perbandingan teks
  jika penyelarasan skala sendiri akan meluap.
- `parse_decimal` menerima spasi putih ASCII opsional di awal/akhir (`' '`,
  `'\t'`, `'\n'`, `'\r'`), tanda `+` atau `-` opsional, digit bulat, dan tanda `.`
  opsional beserta digit pecahan. Ia menerima `Int64.MIN` dengan mengakumulasi ke
  arah batas negatif, mempertahankan nol pecahan ekor (`"1.50"` →
  `coefficient: 150, scale: 2`), dan menolak notasi ilmiah (`e`/`E`) dengan
  `ParseInvalidShape`.
- `to_text` melakukan round-trip untuk setiap `Decimal` yang valid:
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Bilangan bulat presisi arbitrer (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` merepresentasikan bilangan bulat bertanda sebesar apa pun sebagai bendera
tanda ditambah `List<Int>` little-endian dari potongan basis-$10^9$
(`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`). Invarian kanonik
berlaku di setiap titik masuk publik: tidak ada potongan nol di depan, setiap
potongan berada di `[0, 999_999_999]`, dan nol direpresentasikan sebagai
`sign = false`, `digits = []`.

### Tipe dan permukaan galat {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // true jhj negatif; nol selalu memiliki sign = false
    public digits: List<Int>,  // potongan basis-10^9 little-endian
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, dan `Ord` (`Display` menulis `to_text()`, `Debug` menulis `BigInt(<value>)`, dan kesetaraan/pengurutan mendelegasikan ke `compare`).
- `BigIntError` mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, dan `Eq`.

### Ringkasan API {#api-summary}

| Kategori | Tanda tangan | Catatan |
|---|---|---|
| Konstruktor | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` mengizinkan spasi putih ASCII awal/akhir dan `+`/`-` opsional; menolak titik desimal dan eksponen |
| Predikat & uner | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` hanya memeriksa potongan paling tidak signifikan (`10^9` genap) |
| Aritmetika | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Perkalian standar `O(N·M)`; jalur cepat satu-potongan atau Algoritme D Knuth untuk pembagian multi-potongan. `div_rem` menggunakan konvensi tanda terpotong menuju nol (`rem` mengikuti tanda `self`) |
| Perbandingan | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Jalur cepat tanda, lalu perbandingan jumlah potongan dan magnitudo |
| Konversi skalar & teks | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` mengembalikan `Maybe.Some(n)` jhj nilai muat dalam `Int` 64-bit bertanda (termasuk `Int64.MIN`) |
| Interop bita tak bertanda | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Beroperasi pada magnitudo (tanda diabaikan); `0` dikodekan ke daftar kosong; pengenkode ber-padding mengembalikan daftar kosong jika `byte_length() > length` |

### Contoh {#example}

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

## Desimal presisi arbitrer (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` memasangkan koefisien `BigInt` dengan skala bilangan bulat hingga
`MAX_SCALE_BIG = 1024`. Tipe ini berbagi semantik persis dan `RoundingMode` yang
sama dengan `Decimal` tanpa batas atas koefisien 64-bit, menghilangkan luapan
koefisien perantara dalam perhitungan keuangan atau basis data berantai.

### Tipe dan konstanta {#types-and-constants-1}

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

Perhatikan bahwa `BigDecimalError` tidak memiliki varian `Overflow` karena
koefisien `BigInt` tidak terbatas; `mul` dan `div` hanya mengembalikan
`ScaleOutOfRange` ketika skala yang dihasilkan melampaui `MAX_SCALE_BIG`.

- `BigDecimal` mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, dan `Ord` (`Display` menulis `to_text()`, `Debug` menulis `BigDecimal(<value>)`, dan kesetaraan/pengurutan membandingkan secara numerik lintas skala melalui `compare`).
- `BigDecimalError` mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, dan `Eq`.

### Ringkasan API {#api-summary-1}

| Kategori | Tanda tangan | Catatan |
|---|---|---|
| Konstruktor | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` mempertahankan baik koefisien maupun skala secara nirkehilangan |
| Komponen & predikat | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Meminjam koefisien `&BigInt` eksak tanpa penyempitan |
| Aritmetika | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Semuanya mengembalikan `Result<BigDecimal, BigDecimalError>`; `div` menangani tanda hasil bagi eksak bahkan ketika digit yang dipertahankan bernilai nol |
| Perbandingan & konversi | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` mengembalikan `Maybe.Some` jhj `coefficient` muat dalam `Int` dan `scale` berada di `0..=18` (mengembalikan `Maybe.None` untuk nol pada skala `19`) |

---

## Bilangan rasional eksak (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` merepresentasikan bilangan rasional eksak sebagai pecahan tereduksi
kanonik `numerator / denominator` di atas `BigInt`:

- `denominator > 0` selalu berlaku (tanda berada pada `numerator`).
- `gcd(|numerator|, denominator) == 1` setelah setiap operasi.
- Nol secara kanonik adalah `0 / 1`.

### Tipe dan permukaan galat {#types-and-error-surface-1}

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

- `Rational` mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, dan `Ord` (`Display` menulis `to_text()`, `Debug` menulis `Rational(<value>)`, dan kesetaraan/pengurutan mendelegasikan ke `compare`).
- `RationalError` mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, dan `Eq`.

### Ringkasan API {#api-summary-2}

| Kategori | Tanda tangan | Catatan |
|---|---|---|
| Konstruktor | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` menerima bentuk garis miring (`"3/4"`, `"-22/7"`), bentuk bulat (`"-7"`), atau bentuk desimal (`"-12.340"` → `-617/50`); menolak `"x/0"` dengan `DenominatorIsZero` |
| Predikat & uner | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` gagal dengan `DenominatorIsZero` pada `0` |
| Aritmetika eksak | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Keempat operasi bersifat eksak dan tereduksi otomatis melalui FPB Euclidean |
| Perbandingan, render & pembulatan | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` merender `"num"` ketika `denominator == 1`, selainnya `"num/den"`; `to_bigdecimal` menetapkan skala berhingga di batas |

### Konversi lintas-tipe eksak {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` mempertahankan
  koefisien dan skala eksak.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` berhasil jhj koefisien muat
  dalam `Int` dan `scale` berada dalam `0..=18`.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` dan
  `Rational.from_bigdecimal(&bd)` mengonstruksi pecahan tereduksi secara eksak
  (misalnya, `-12.340` menjadi `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` membulatkan
  pecahan eksak ke skala desimal yang diminta.

---

## Aritmetika modular dan teori bilangan (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` menyediakan algoritme teori bilangan di atas
`BigInt` menggunakan reduksi Euclidean matematis ke `[0, m)` (residu tak negatif).

### Taksonomi galat {#error-taxonomy}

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

`ModularError` mengimplementasikan `Clone`, `Display`, `Debug`, `PartialEq`, dan `Eq`.

### Fungsi {#functions}

| Fungsi | Tanda tangan | Semantik & kondisi galat |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Faktor persekutuan terbesar Euclidean tak negatif; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Kelipatan persekutuan terkecil tak negatif `\|a * b\| / gcd(a, b)`; mengembalikan `0` jika salah satu operan `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Algoritme Euclidean diperluas iteratif yang mengembalikan `(g, s, t)` sehingga `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Kuadrat-dan-kali $base^{exp} \bmod m$; `m == 1` menghasilkan `0`, `exp == 0` menghasilkan `1` (untuk `m > 1`); menolak `m == 0` (`ZeroModulus`) dan `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Nilai unik $x \in [0, m)$ dengan $a \cdot x \equiv 1 \pmod m$ melalui `ext_gcd`; menolak `m == 0` (`ZeroModulus`) atau $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Akar kuadrat modular Tonelli-Shanks ($x^2 \equiv a \pmod p$ untuk bilangan prima ganjil `p`), dengan jalur cepat bentuk tertutup untuk $p \equiv 3 \pmod 4$. Menolak $p < 3$ atau `p` genap (`NotPrime`) dan non-residu melalui kriteria Euler (`NotQuadraticResidue`). Pemanggil harus memastikan `p` prima |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Uji keprimaan Miller-Rabin deterministik atas saksi yang disediakan pemanggil (saksi di luar `[2, n - 2]` dilewati). Menggunakan `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` bersifat deterministik untuk $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Teorema Sisa Cina konstruktif yang mengembalikan nilai unik $x \in [0, \prod m_i)$; menolak panjang tak cocok (`LengthMismatch`), daftar kosong (`EmptyInput`), modulus nol (`ZeroModulus`), atau modulus tidak saling prima (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Pembungkus praktis dua-modulus di atas `crt` |

### Contoh: CRT, Tonelli-Shanks, dan Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Identitas Euclidean diperluas: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Teorema Sisa Cina: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Akar kuadrat modular: r^2 ≡ 10 (mod 13) => r = 6 atau 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Pemeriksaan Miller-Rabin deterministik
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Implementasi protokol standar {#standard-protocol-implementations}

Setiap tipe nilai numerik dan tipe galat di `core.text.numeric` mengimplementasikan protokol pemformatan, kloning, dan kesetaraan standar (dengan `Ord` pada semua nilai numerik terurut dan `Copy` pada tipe yang dialokasikan di tumpukan):

| Tipe | Protokol yang diimplementasikan | Catatan |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` membandingkan secara numerik lintas skala melalui `compare`; `Display` menulis `to_text()`, `Debug` menulis `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` dan `Debug` menulis nama varian (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Didukung `List<Int>` di heap (bukan `Copy`); `Display` menulis `to_text()`, `Debug` menulis `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Didukung oleh `BigInt` (bukan `Copy`); `PartialEq`/`Eq`/`Ord` membandingkan secara numerik lintas skala melalui `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Didukung oleh `BigInt` (bukan `Copy`); `Display` menulis `to_text()`, `Debug` menulis `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Kesetaraan struktural di seluruh varian dan bidang |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Kesetaraan struktural di seluruh varian dan bidang |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Kesetaraan struktural di seluruh varian dan bidang |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Kesetaraan struktural di seluruh varian dan bidang |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Kesetaraan struktural di seluruh varian dan bidang |

---

## Integrasi dengan `NUMERIC` PostgreSQL {#integration-with-postgresql-numeric}

Kodek kawat biner PostgreSQL di `core.database.postgres.wire.codec` menjembatani
baik `Decimal` maupun `BigDecimal` presisi arbitrer langsung ke format kawat
`NUMERIC` basis-10000 PostgreSQL:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Jalur cepat bilangan bulat tanpa alokasi:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Pengenkode Decimal presisi tetap (mendelegasikan melalui BigDecimal ke pengenkode basis-10000 bersama):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Pengenkode BigDecimal presisi arbitrer (rentang NUMERIC PostgreSQL penuh):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Pengenkode teks praktis (mengurai melalui parse_bigdecimal, menghapus batas 18 digit):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Pendekode kawat biner ke BigDecimal (menolak NaN dan ±Infinity PostgreSQL):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Batasan saat ini {#v0-boundaries-and-v1-follow-ups}

| Permukaan | Perilaku saat ini | Catatan |
|---|---|---|
| Presisi & skala `Decimal` | Koefisien `Int` 64-bit (~18 digit signifikan), skala `0..=18` | Gunakan `BigDecimal` bila nilai melampaui rentang 64-bit atau skala `18` |
| Presisi & skala `BigDecimal` | Koefisien `BigInt` tak terbatas, skala `0..=1024` (`MAX_SCALE_BIG`) | Membatasi skala untuk mencegah pertumbuhan memori tak terkendali dalam rantai perkalian |
| Operasi campuran `Decimal` / `BigDecimal` | Memerlukan konversi eksplisit | Konversikan melalui `BigDecimal.from_decimal(&d)` atau `bd.try_to_decimal()` |
| Pembagian & pembulatan | Didukung melalui `div(&other, precision, mode)`, `div_round` (`HalfEven`), dan `div_trunc` | Tersedia pada `Decimal` maupun `BigDecimal`; `Rational.div` bersifat eksak |
| Penguraian notasi ilmiah | Tidak didukung di `parse_decimal` / `parse_bigdecimal` | Berikan bentuk desimal standar (mis. `"1500"` alih-alih `"1.5e3"`) |
| Akar kuadrat & transendental | Tidak didukung pada `Decimal` / `BigDecimal` | Akar kuadrat modular (`mod_sqrt`) didukung pada `BigInt` di atas bilangan prima ganjil |
| Perkalian `BigInt` & interop bita | Perkalian standar `O(N·M)`; konversi basis-$10^9$ ↔ basis-256 `O(N^2)` | Gunakan `core.math.big_uint.BigUint` untuk limb kriptografis basis-$2^{32}$ tak bertanda yang besar |
| `mod_sqrt` & `is_probable_prime` | `mod_sqrt` mengasumsikan prima ganjil `p` (membatasi pencarian non-residu pada `10_000` dan iterasi loop pada `1_024`); `is_probable_prime` menerima saksi eksplisit | Validasi `p` dengan `is_probable_prime` bila keprimaan belum dijamin |

## Status kesesuaian {#conformance-status}

| Submodul | Status | Rangkaian kesesuaian |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Lihat juga {#see-also}

- **[Stdlib → money](./money.md)** — `Money` sadar mata uang yang dibangun di atas `BigDecimal`.
- **[Stdlib → PostgreSQL](./database-postgres.md)** — kodek kawat `NUMERIC` biner yang menggunakan `Decimal` dan `BigDecimal`.
- **[Stdlib → text](./text.md)** — utilitas `Text`, pemformatan, dan penguraian.
- **[Stdlib → math](./math.md)** — matematika titik kambang dan `core.math.big_uint.BigUint`.
