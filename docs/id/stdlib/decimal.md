---
sidebar_position: 17
title: "core.text.numeric.decimal — aritmetika desimal presisi tetap"
description: "Tipe Decimal presisi tetap fundamental untuk beban kerja moneter, keuangan, dan numerik nirkehilangan. Penguraian / rendering / penjumlahan / pengurangan / perkalian / pembagian / perbandingan dengan semantik pembulatan bankir (banker's rounding)."
status: partial
slug: "/id/docs/stdlib/decimal"
locale: "id"
canonicalId: "stdlib/decimal"
canonicalSha256: "d8e2af3e56f2a031"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` adalah tipe stdlib fundamental untuk kasus penggunaan di mana
float biner (`Float = f64`) tidak sesuai: jumlah moneter,
perhitungan keuangan, pembacaan instrumen ilmiah, dan
pengikatan parameter `NUMERIC` PostgreSQL. Nilai direpresentasikan
secara eksak sebagai

```text
value = coefficient × 10^(-scale)
```

Implementasinya adalah **stdlib murni** — tanpa node AST baru, tanpa
intrinsik kompiler baru. Setiap operasi diperiksa terhadap
luapan (overflow) dan memunculkan varian `DecimalError` yang presisi ketika
representasi tidak dapat menampung hasilnya.

## Kapan menggunakan Decimal {#when-to-use-decimal}

| Beban Kerja                           | Gunakan        | Alasan |
|---------------------------------------|----------------|--------|
| Uang (USD, EUR, JPY, …)               | `Decimal`      | Pembulatan float menyebabkan kerugian uang nyata pada skala besar. |
| Pengikatan parameter `NUMERIC` PG     | `Decimal`      | Pengodean biner kini menjembatani melalui `encode_numeric_from_decimal`. |
| Pembacaan ilmiah dengan skala diketahui | `Decimal`    | Pelestarian eksak atas resolusi instrumen. |
| Statistik, loop cepat, ML             | `Float`        | Decimal lebih lambat per operasi; gunakan hanya ketika kebenaran memerlukannya. |
| Stempel waktu sub-nanodetik           | `Int` ns       | Waktu tidak boleh dibulatkan. |

## Permukaan tipe {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // i64 bertanda; tanda nilai mengikuti tanda koefisien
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
      HalfEven    // pembulatan bankir (bawaan IEEE 754; menghilangkan bias +0.5)
    | HalfUp      // setengah menjauhi nol
    | HalfDown    // setengah menuju nol
    | Truncate;   // pemotongan tanpa syarat menuju nol
```

`MAX_SCALE = 18` — skala terbesar yang muat di dalam koefisien `i64`
dengan setidaknya satu digit signifikan. Konstruksi
di luar batas ini memunculkan `ScaleOutOfRange { scale }`.

## Konstruktor {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` dan `one` bersifat kanonik: `(coefficient: 0, scale: 0)` dan
`(coefficient: 1, scale: 0)`. `from_int` tidak dapat gagal.
`from_parts` menolak `scale ∉ [0, 18]`.

## Komponen eksak dan konversi {#exact-components-and-conversions}

`coefficient()` mengembalikan bilangan bulat bertanda dan `scale()` mengembalikan jumlah tempat desimal, termasuk nol di belakang. Sebagai contoh, komponen dari `-12.340` adalah `-12340` dan `3`. Kedua metode meminjam desimal tersebut. `Decimal` tetap mengembalikan koefisien `Int`, dan `BigDecimal` mengembalikan `&BigInt` bersama.

`BigDecimal.from_decimal(&value)` mempertahankan kedua komponen. Di arah sebaliknya, `try_to_decimal()` mengembalikan `Maybe.Some` ketika koefisien muat dalam `Int` dan skalanya berada dalam `0..=18`. Metode ini mengembalikan `Maybe.None` untuk koefisien atau skala yang lebih besar, termasuk nol pada skala 19. `Rational.from_decimal` dan `Rational.from_bigdecimal` menyusun pecahan tereduksi secara eksak. Sebagai contoh, `-12.340` menghasilkan `-617/50`.

## Predikat {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Aritmetika {#arithmetic}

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

`add` / `sub` menyelaraskan skala melalui tabel `POW10` beranggotakan 19 entri, lalu
menjumlahkan atau mengurangkan koefisien dengan `checked_add` /
`checked_sub`. `mul` menggunakan perantara `i128` untuk
hasil kali koefisien sebelum mempersempit kembali.

`div` menjalankan pembagian bersusun baku pada koefisien i64,
mengiterasi `precision + 1` langkah pembagian bersusun (+1 adalah
digit pembulatan), melacak bit lekat (sticky bit) melalui sisa
pasca-loop, dan menerapkan kebijakan pembulatan pada
tupel `(round_digit, sticky)`. Pembagian bersifat **sadar-tanda**:
`(-7) / 2` HalfEven menghasilkan `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Semantik mode pembulatan {#rounding-mode-semantics}

Untuk seri setengah kanonik `5/2 = 2.5`:

| Mode        | Hasil | Catatan |
|-------------|-------|---------|
| `HalfEven`  | `2`   | digit terakhir yang dapat direpresentasikan genap (2 genap, 3 ganjil → 2) |
| `HalfUp`    | `3`   | membulatkan setengah menjauhi nol |
| `HalfDown`  | `2`   | membulatkan setengah menuju nol |
| `Truncate`  | `2`   | membuang digit pembulatan |

`HalfEven` adalah bawaan untuk `div_round` karena menghilangkan
bias sistematis +0.5 yang diperkenalkan oleh `HalfUp` biasa di
banyak operasi.

## Perbandingan {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` berjalur-cepat-tanda: tanda yang berbeda menentukan pengurutan
tanpa menyentuh koefisien. Nilai bertanda sama menyelaraskan skala
dan membandingkan koefisien secara langsung. Pada kasus degenerasi
di mana penyelarasan skala itu sendiri akan meluap, `compare` beralih
membandingkan teks yang dirender — lebih lambat namun selalu benar.

## Penguraian dan rendering {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` menerima tata bahasa desimal kanonik:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

Notasi ilmiah saat ini tidak diterima oleh `parse_decimal`.
Nol di belakang pada bagian pecahan **dipertahankan**:
`parse_decimal("1.50")` menghasilkan `(coefficient: 150, scale: 2)`, dan
`to_text` mengeluarkan `"1.50"`.

`to_text` tepat hingga level byte relatif terhadap format teks kanonik.
Properti pulang-pergi (round-trip):
`parse_decimal(d.to_text()) = Ok(d)` untuk setiap `Decimal d` yang terstruktur dengan baik.

## Integrasi dengan `NUMERIC` PostgreSQL {#integration-with-postgresql-numeric}

Codec wire PG di `core.db.postgres.codec` mengekspos dua
encoder yang keduanya menjembatani melalui `Decimal`:

```verum
// Jalur cepat bilangan bulat (tanpa alokasi Decimal).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Encoder berbasis Decimal (nilai bukan bilangan bulat).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Pembungkus praktis: Text → Decimal → encode.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Setiap pengikatan parameter `NUMERIC` menggunakan jalur wire biner dengan kesetiaan
penuh di sisi PostgreSQL.

## Batasan saat ini {#v0-boundaries-and-v1-follow-ups}

| Permukaan | Perilaku saat ini | Catatan |
|---|---|---|
| Presisi koefisien | `Int` (i64, ~18 digit signifikan) | Koefisien `BigInt` presisi arbitrer belum diimplementasikan |
| Rentang skala | `[0, 18]` | Dibatasi oleh rentang koefisien 64-bit |
| Penguraian notasi ilmiah | Tidak didukung | Gunakan bentuk desimal (mis. `"1500"` alih-alih `"1.5e3"`) |
| Akar kuadrat, transendental | Tidak didukung | Memerlukan representasi perantara berpresisi diperluas |
| Pembagian | Didukung (`RoundingMode.HalfEven` bawaan) | Mode pembulatan eksplisit melalui `div_rounded` |
| Pembulatan bankir | Didukung (`RoundingMode.HalfEven`) | Mode pemecah seri bawaan |

## Pengujian {#testing}

Fixture pengujian fungsional menyeluruh berada di
`vcs/specs/L2-standard/text/numeric_decimal.vr`. Berkas ini menguji:

- Setiap konstruktor + setiap jalur galat.
- Penyelarasan skala add / sub / mul + deteksi luapan.
- Keempat mode pembulatan pada seri setengah kanonik `5/2`.
- Propagasi tanda termasuk saturasi `i64::MIN`.
- Kesetiaan penguraian / rendering pulang-pergi termasuk pelestarian nol di belakang.

## Referensi silang {#cross-references}

- [Codec wire PostgreSQL](./database-postgres.md) — konsumen
  V1 utama.
- [`stdlib/text`](./text.md) — utilitas penguraian teks.
- [`stdlib/math`](./math.md) — untuk padanan titik mengambang.
