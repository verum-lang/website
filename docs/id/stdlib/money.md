---
sidebar_position: 18
title: "Money — nilai moneter sadar mata uang"
description: "Tipe Currency dengan unit minor ISO 4217, tipe Money dengan aritmetika yang benar secara mata uang, pembagian adil, serta galat eksplisit untuk mata uang yang tidak kompatibel."
status: regression-only
slug: "/id/docs/stdlib/money"
locale: "id"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` memasangkan nilai `BigDecimal` dengan sebuah mata uang. Setiap jumlah
memiliki skala dari unit terkecil mata uangnya.

## Mata uang {#currency}

`Currency.code()` meminjam kode mata uang sebagai `&Text`.
`Currency.minor_units()` mengembalikan presisi desimalnya sebagai `Int`.
`Currency.eq(&other)` (dan `==`) hanya membandingkan kode ISO. Gunakan pabrik
pra-definisi di bawah ini, atau panggil `Currency.new(code, minor_units)`
untuk deskriptor kustom. `core.money` mengekspor ulang `Currency`, ke-25 pabrik
pra-definisi, `Money`, dan `MoneyError` di akar modul.

### Mata uang pra-definisi {#predefined-currencies}

| Grup | Konstruktor | Unit minor |
|---|---|---|
| Nol-desimal | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Dua-desimal | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Tiga-desimal | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Membangun nilai uang {#constructing-money}

`Money.from_minor_units(units, currency)` menerima hitungan bertanda `BigInt`
dari unit minor. `Money.zero(currency)` membangun nilai nol pada skala yang
sama. Keduanya mengembalikan `Result<Money, MoneyError>`. Jika mata uang kustom
meminta skala di luar `0..=1024`, galatnya adalah `MoneyError.Underlying` yang
membawa `BigDecimalError.ScaleOutOfRange` dan skala yang diminta.

`Money.from_amount(amount, currency)` menerima `BigDecimal` yang sudah ada dan
memeriksa bahwa skalanya cocok dengan `currency.minor_units()`. Ketidakcocokan
mengembalikan `MoneyError.ScaleMismatch` dengan skala yang diharapkan dan
skala aktual. `money.amount()` meminjam jumlah persisnya untuk inspeksi.
`is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, dan
`to_text()` (memformat `"<amount> <CODE>"`) beroperasi pada nilai `Money` apa
pun tanpa gagal.

## Aritmetika dan pembagian {#arithmetic-and-splitting}

`add`, `sub`, `compare`, dan pembantu perbandingan `eq`, `lt`, `gt`, `le`, dan
`ge` mensyaratkan kode mata uang dan presisi unit minor yang cocok. Kode yang
berbeda menghasilkan `MoneyError.CurrencyMismatch`. Deskriptor dengan kode yang
sama dan presisi berbeda menghasilkan `MoneyError.ScaleMismatch`. Untuk
konversi mata uang, pemanggil menyediakan kurs pertukaran.

`mul_scalar` dan `div_scalar` menerima `BigDecimal` dan `RoundingMode`.
Keduanya membulatkan hasil ke presisi mata uang. Pembagian dengan nol
menghasilkan `MoneyError.DivByZero`.

`split(n)` membagi jumlah bertanda menjadi `n` bagian. Masing-masing bagian
pertama menerima satu unit minor tambahan dalam magnitudo hingga sisanya
habis. Ini mempertahankan jumlah total persis baik untuk jumlah positif maupun
negatif. Jumlah bagian yang tidak positif menghasilkan
`MoneyError.InvalidSplit`.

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

## Referensi silang {#cross-references}

- [Aritmetika desimal dan konversi tepat](./decimal.md)
