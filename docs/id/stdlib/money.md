---
sidebar_position: 18
title: "Money — nilai moneter sadar mata uang"
description: "Deskriptor Currency ISO 4217 dan nilai Money berbasis BigDecimal dengan aritmetika terperiksa mata uang, pembulatan eksplisit, dan pembagian yang mempertahankan sisa."
status: partial
status_detail: "core-tests/money/currency dan core-tests/money/money memiliki cakupan interpreter atas deskriptor Currency ISO 4217, ADT MoneyError, serta konstruktor Money berbasis BigDecimal, aritmetika terperiksa mata uang, pembulatan eksplisit, pembagian yang mempertahankan sisa, perbandingan, dan pemformatan ISO; paritas AOT native memerlukan validasi terpisah."
slug: "/id/docs/stdlib/money"
locale: "id"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — Nilai moneter sadar mata uang {#core-money-currency-aware-monetary-values}

`core.money` menyediakan aritmetika finansial eksak bertag mata uang pada **Cincin 5 (domain)**. Setiap nilai `Money` memasangkan jumlah `BigDecimal` presisi arbitrer dengan deskriptor `Currency` ISO 4217, memastikan skala desimal selalu sama dengan presisi unit minor mata uangnya (misalnya, `2` tempat desimal untuk `USD`, `0` untuk `JPY`, dan `3` untuk `BHD`).

Pasang tipe dan konstruktor mata uang pra-definisi langsung dari akar modul (`mount core.money.{Money, MoneyError, Currency, usd, eur};`) atau dari submodul pendefinisinya `core.money.currency` dan `core.money.money`.

## Memilih API moneter atau numerik {#choosing-a-monetary-or-numeric-api}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Jumlah buku besar, harga, faktur, dan saldo eksak dengan penegakan mata uang & skala unit minor | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (diekspor ulang di `core.money`) |
| Metadata mata uang ISO 4217 dan 25 pabrik pra-definisi nol/dua/tiga desimal | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()`, dll. | `core.money.currency` (diekspor ulang di `core.money`) |
| Penskalaan pajak/tarif dengan pembulatan eksplisit dan pembagian tagihan yang mempertahankan sisa | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Tarif nir-dimensi, persentase, basis poin, dan rumus perantara presisi arbitrer | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Matematika titik mengambang ilmiah atau geometris non-finansial | `Float` / `Float32` | `core.base` / `core.math` |

## Mulai cepat {#quick-start}

Contoh ini menghitung subtotal faktur, menerapkan pajak penjualan 8,25% dengan pembulatan bankir (`RoundingMode.HalfEven`), dan membagi total akhir ke tiga pembayar tanpa kehilangan atau menciptakan satu sen pun:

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

    // 108.25 USD = 10825 sen = 3 * 3608 + 1 sen sisa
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

## Tata letak modul {#module-layout}

| Modul | Ekspor |
| --- | --- |
| `core.money` | Ekspor ulang akar untuk `Currency`, seluruh 25 pabrik mata uang ISO 4217 pra-definisi, `Money`, dan `MoneyError`. |
| `core.money.currency` | Tipe deskriptor `Currency`, metode inheren, implementasi protokol, dan 25 pabrik mata uang pra-definisi. |
| `core.money.money` | Tipe nilai `Money`, konstruktor, predikat, aritmetika, pembagian adil, perbandingan, perenderan, dan `MoneyError`. |

## `Currency` {#currency}

`Currency` menyimpan kode mata uang dan presisi desimal unit minornya di field privat. Kloning berbiaya rendah karena `Text` dihitung referensinya. `Currency` mengimplementasikan `Clone`, `Display` (hanya merender kode ISO seperti `"USD"`), `Debug`, `PartialEq`, dan `Eq`.

| Metode | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Mengonstruksi deskriptor mata uang kustom. Pemanggil bertanggung jawab atas keabsahan kode ISO dan presisi unit minor. |
| `code` | `fn code(&self) -> &Text` | Meminjam kode mata uang ISO 4217. |
| `minor_units` | `fn minor_units(&self) -> Int` | Mengembalikan presisi desimal (jumlah digit pecahan dalam satu unit minor). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Membandingkan dua mata uang berdasarkan kode ISO saja (cocok dengan `PartialEq` / `==`). |

### Pabrik ISO 4217 pra-definisi {#predefined-iso-4217-factories}

Semua 25 fungsi pabrik tanpa argumen mengembalikan nilai `Currency` dan diekspor ulang di `core.money`:

| Unit minor | Konstruktor |
| --- | --- |
| `0` (tanpa subunit pecahan) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (sen / standar) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (fils / millimes) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` menyimpan jumlah `BigDecimal` dan `Currency`-nya secara privat serta mempertahankan invarian `money.amount().scale() == money.currency().minor_units()` di setiap konstruktor dan operasi. Menggunakan `BigDecimal` alih-alih `Decimal` 64-bit berlebar tetap menghindari luapan diam-diam pada buku besar bernilai besar atau hasil kali perantara berpresisi tinggi.

### Konstruktor dan pengakses {#constructors-and-accessors}

| Metode | Tanda tangan | Perilaku |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Membungkus `BigDecimal` yang ada. Menolak ketidakcocokan skala apa pun dengan `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Mengonstruksi jumlah eksak dari hitungan bilangan bulat bertanda atas unit minor. Menolak skala di luar rentang `0..=1024` milik `BigDecimal` melalui `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Mengonstruksi jumlah nol pada skala `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Meminjam jumlah `BigDecimal` dasar yang eksak. |
| `currency` | `fn currency(&self) -> &Currency` | Meminjam deskriptor `Currency` terlampir. |

### Predikat, operasi tanda, dan perenderan {#predicates-sign-operations-and-rendering}

Operasi ini tidak pernah gagal serta mempertahankan mata uang dan skala:

| Metode | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` jhj jumlah sama dengan nol. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` jhj jumlah kurang dari nol secara ketat. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` jhj jumlah lebih besar dari nol secara ketat. |
| `abs` | `fn abs(&self) -> Money` | Mengembalikan magnitudo tak-negatif dalam mata uang yang sama. |
| `neg` | `fn neg(&self) -> Money` | Mengembalikan jumlah yang dinegasikan dalam mata uang yang sama. |
| `to_text` | `fn to_text(&self) -> Text` | Memformat sebagai `"<amount> <ISO_CODE>"` (misalnya `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), mempertahankan nol pecahan ekor. |

### Aritmetika dan pembagian adil {#arithmetic-and-fair-splitting}

| Metode | Tanda tangan | Perilaku |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Penjumlahan eksak `self + other`. Gagal dengan `CurrencyMismatch` atau `ScaleMismatch` jika mata uang tidak sepakat. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Selisih eksak `self - other`. Kontrak kesepakatan mata uang sama dengan `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Mengalikan dengan skalar `BigDecimal` nir-dimensi dan membulatkan kembali ke `currency.minor_units()` menggunakan `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Membagi dengan skalar `BigDecimal` nir-dimensi, membulatkan ke `currency.minor_units()`. Pembagi nol menghasilkan `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Mempartisi ke `n` bagian yang jumlah eksaknya sama dengan `self`. `n` tak-positif menghasilkan `MoneyError.InvalidSplit`. |

### Perbandingan {#comparisons}

Semua operasi perbandingan memvalidasi kesepakatan mata uang dan mengembalikan `Result` agar perbandingan lintas mata uang tidak pernah diurutkan secara diam-diam:

| Metode | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Perbandingan tiga arah (`Less`, `Equal`, `Greater`) dalam satu mata uang. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Pemeriksaan kesetaraan (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Kurang dari secara ketat. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Lebih dari secara ketat. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Kurang dari atau sama dengan. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Lebih dari atau sama dengan. |

## Pembagian sisa secara adil {#fair-remainder-splitting}

`split(n)` mengonversi jumlah ke hitungan bilangan bulat bertanda atas unit minor $M$, menghitung hasil bagi $q = M / n$ dan sisa $r = M \bmod n$ melalui pembagian terpotong, serta mendistribusikan $|r|$ unit minor tersisa satu per bagian ke seluruh $|r|$ elemen pertama:

- Untuk jumlah positif, $r$ bagian pertama menerima $q + 1$ unit minor dan $n - r$ bagian sisanya menerima $q$.
- Untuk jumlah negatif, $|r|$ bagian pertama menerima $q - 1$ unit minor (satu unit lebih jauh dari nol) dan $n - |r|$ bagian sisanya menerima $q$.

Jumlah total bagian yang dikembalikan selalu sama persis dengan nilai `Money` asli, tanpa penyimpangan pembulatan.

## Taksonomi galat {#error-taxonomy}

`MoneyError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`:

| Varian | Field publik | Kapan dikembalikan |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub`, atau perbandingan apa pun menerima operan dengan kode mata uang ISO berbeda. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` menerima `BigDecimal` yang skalanya berbeda dari `currency.minor_units()`, atau dua operan berbagi kode ISO namun membawa `minor_units` kustom berbeda. |
| `DivByZero` | *(tidak ada)* | `div_scalar` menerima `divisor` nol. |
| `InvalidSplit` | `reason: Text` | `split(n)` menerima `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Operasi `BigDecimal` yang mendasarinya gagal (seperti `BigDecimalError.ScaleOutOfRange` untuk mata uang kustom di luar `0..=1024`). |

:::note{title="Kesetaraan pada MoneyError.Underlying"}
Meskipun `BigDecimalError` mengimplementasikan `PartialEq` dan `Eq`, implementasi `PartialEq` milik `MoneyError` saat ini membandingkan dua varian `MoneyError.Underlying` mana pun sebagai sama tanpa memeriksa muatan `source` yang dibungkusnya. Cocokkan pada `MoneyError.Underlying { source }` secara langsung (dan bandingkan nilai `source` dengan `==`) saat Anda perlu membedakan penyebab `BigDecimalError`.
:::

## Keamanan, presisi, dan semantik memori {#safety-precision-and-memory-semantics}

- **Presisi tak terbatas:** `Money` menyimpan `BigDecimal` yang didukung oleh `BigInt` alih-alih bilangan bulat 64-bit berlebar tetap. Jumlah kas yang besar dan hasil kali skalar berpresisi tinggi tidak pernah melingkar (wrap) atau kehilangan digit signifikan secara diam-diam. Saat menjembatani jumlah kecil ke aritmetika lebar-tetap jalur panas, periksa `money.amount().try_to_decimal()`.
- **Invarian skala:** Setiap konstruktor dan operasi `Money` menjamin `money.amount().scale() == money.currency().minor_units()`. Baik `mul_scalar` maupun `div_scalar` mensyaratkan `RoundingMode` eksplisit (`HalfEven`, `HalfUp`, `HalfDown`, atau `Truncate`) sehingga kebijakan pembulatan selalu terlihat di lokasi pemanggilan.
- **Inspeksi nir-salin:** `amount()`, `currency()`, dan `Currency.code()` mengembalikan peminjaman terperiksa-CBGR (`&BigDecimal`, `&Currency`, `&Text`) tanpa mengkloning penyangga dasarnya. Mengkloning `Currency` hanya menaikkan penghitung referensi pada kode `Text`-nya.

### Konversi mata uang eksplisit dan penanganan galat {#explicit-currency-conversion-and-error-handling}

Karena `add`, `sub`, dan perbandingan menolak mata uang yang tidak cocok, konversi lintas mata uang dilakukan secara eksplisit dengan nilai tukar yang disediakan pemanggil:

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

## Jebakan dan keterbatasan saat ini {#pitfalls-and-current-limitations}

:::warning{title="Pemeriksaan lintas mata uang dan skala kustom"}
`Currency.eq` (dan `==`) hanya membandingkan kode ISO, sedangkan operasi `Money` memverifikasi **baik** kode ISO maupun `minor_units()`. Dua deskriptor kustom seperti `Currency.new("USD", 2)` dan `Currency.new("USD", 4)` dibandingkan sama sebagai nilai `Currency`, namun menjumlahkan nilai `Money` yang dibangun darinya mengembalikan `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Implementasi protokol pada `Money`:** `Money` saat ini belum mengimplementasikan `Clone`, `PartialEq`, `Eq`, `Ord`, `Display`, atau `Debug`. Gunakan `a.eq(&b)?`, `a.compare(&b)?`, dan `a.to_text()` alih-alih `==`, `<`, atau interpolasi format langsung.
- **Tanpa konversi FX bawaan:** Aritmetika lintas mata uang selalu ditolak. Untuk mengonversi mata uang, kalikan dengan nilai tukar `BigDecimal` eksplisit dan konstruksikan nilai `Money` baru dalam mata uang target pada skala unit minornya.
- **Tanpa pencarian ISO 4217 atau pemformatan lokal saat runtime:** Hanya 25 konstruktor pra-definisi dan `Currency.new` yang tersedia; `to_text()` selalu memancarkan `"<amount> <ISO_CODE>"` tanpa simbol mata uang atau pengelompokan lokal.

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Hanya ekspor ulang akar. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — pabrik pra-definisi ISO 4217, `Currency.new`, `Currency.eq`, dan hukum properti lulus di bawah interpreter. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — mencakup ADT `MoneyError`; cakupan aritmetika `Money` bergantung pada stabilisasi `BigDecimal`. |

## Lihat juga {#see-also}

- [Aritmetika desimal dan konversi eksak](./decimal.md) — `Decimal`, `BigInt`, `BigDecimal`, `Rational`, dan `RoundingMode`.
- [Pemrosesan teks](./text.md) — primitif pemformatan dan penguraian `Text`.
