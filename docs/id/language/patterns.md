---
sidebar_position: 9
title: Pola
description: "Dokumentasi Verum: Pola."
locale: "id"
canonicalId: "language/patterns"
canonicalSha256: "a78a727750eca339"
slug: "/id/docs/language/patterns"
---

# Pola {#patterns}

Pola muncul pada cabang `match`, pengikatan `let`, parameter fungsi,
`if let`, `while let`, dan `for`.

## Pola sederhana {#simple-patterns}

| Pola | Mencocokkan |
|------|-------------|
| `42`, `"str"`, `true`, `'c'` | literal persis |
| `x`, `name` | mengikat nilai |
| `_` | apa saja, tanpa pengikatan |
| `..` | sisanya (dalam tupel / larik / rekaman) |
| `mut x` | mengikat dan menandai sebagai dapat diubah |
| `ref x` | meminjam nilai yang dicocokkan secara tidak dapat diubah |
| `ref mut x` | meminjam nilai yang dicocokkan secara dapat diubah |

## Meminjam payload varian {#borrowing-variant-payloads}

Pilih masukan match sesuai dengan apakah Anda perlu memeriksa atau mengubah
nilai aslinya. Mencocokkan `&value` meminjam payload-nya secara tidak dapat diubah; mencocokkan
`&mut value` meminjamnya secara dapat diubah. Metode yang dipanggil pada pengikatan payload dapat diubah
akan memperbarui payload asli, termasuk ketika varian tersebut merupakan bidang rekaman.

Referensi payload juga dapat menjadi hasil dari `match`. Referensi tersebut tetap meminjam
sumbernya setelah cakupan pola berakhir: varian asli tidak dapat
diganti selama referensi tersebut masih hidup. Setiap cabang yang mencapai
kelanjutan menyumbangkan kemungkinan sumbernya; cabang yang kembali dari
fungsi tidak menyumbangkan hasil di sana. Mengembalikan referensi ke penyimpanan lokal
tidak memperpanjang masa hidup penyimpanan tersebut.

Sebagian peminjaman dipertahankan secara konservatif hingga blok pelingkupnya berakhir.
Gunakan blok yang mengembalikan hasil milik sendiri ketika kode berikutnya perlu mengubah
nilai asli setelah pemeriksaan.

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

Pola `ref mut` eksplisit meminjam bidang payload individual. Ini berfungsi
baik pada varian tupel maupun varian bidang bernama. Tetapkan nilai melalui referensi
dengan `*binding = value`:

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` membuat pengikatan lokal dapat ditetapkan ulang; ia tidak meminta peminjaman
dapat diubah atas bidang aslinya. Gunakan `ref mut` atau masukan match dapat diubah ketika
perubahan harus mencapai nilai asli. Peminjaman tidak dapat diubah tidak mengizinkan
mutasi. Contoh-contoh di atas dijalankan melalui interpreter.

## Tupel dan larik {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## Rekaman {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// Juga tersedia: penyingkatan bidang
let User { id, email, .. } = user;
```

## Varian {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## Rentang {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` bersifat eksklusif; `..=` bersifat inklusif.

## Pola-atau {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## Pola-dan {#and-patterns}

`&` mensyaratkan setiap pola penyusun cocok. Pengikatan tidak menghapus
pembatasan dari penyusun lainnya:

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## Penjaga {#guards}

Penjaga adalah kondisi boolean yang dievaluasi setelah polanya cocok:

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

Cabang bersyarat tidak memberikan cakupan tanpa syarat. Pemeriksa sumber biasa
tidak secara otomatis membuktikan ekspresi penjaga sembarang: bahkan
kondisi yang saling melengkapi secara matematis tetap memerlukan cabang penutup tanpa syarat
kecuali cakupannya ditetapkan secara independen oleh jalur pembuktian yang didukung.

## Pemeriksaan cakupan {#coverage-checking}

Kompilator memeriksa cakupan untuk boolean, tipe jumlah, `Int`, dan `Float` baik pada
ekspresi beranotasi maupun yang disimpulkan. Rentang `Int` diperiksa di seluruh
domain bertanda 64-bit penuh, dengan titik ujung inklusif dan eksklusif yang tepat. Sebagai contoh,
partisi ini tidak memerlukan wildcard:

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

Penyempurnaan bilangan bulat dapat membatasi domain yang harus dicakup. Pemeriksa
sumber mengenali perbandingan antara subjek yang dideklarasikan dan literal bilangan
bulat, yang digabungkan dengan `&&`, `||`, dan `!`, termasuk penyempurnaan bersarang:

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

Predikat yang tidak didukung tidak menetapkan domain yang lebih sempit atau membenarkan suatu
contoh penyangkal. Misalnya, kendala modulo memerlukan cakupan tanpa syarat
ketika pemeriksa cakupan tidak dapat menetapkan nilai-nilainya yang diizinkan. Memeriksa beberapa
nilai dari suatu rentang tidak pernah menetapkan cakupan seluruh rentang tersebut.

Pola literal `Float` menggunakan kesetaraan IEEE. Sertakan cadangan: `NaN` tidak
sama dengan literal titik-ambang mana pun. Pola-atau menggabungkan cakupan; pola-dan
mengiriskannya.

Kasus hilang yang telah ditetapkan menghasilkan `E0601`. Ketika cabang bersyarat mencegah
penetapan cakupan, diagnostik menyatakan **cakupan tidak ditetapkan** (*coverage is not established*);
ia tidak menyajikan kandidat yang belum terbukti sebagai contoh penyangkal. Studio dan LSP
mempertahankan perbedaan tersebut.

Analisis cakupan tidak lengkap untuk semua pola majemuk. Sebagian pola rekaman,
larik, uji-tipe, dan tampilan bersarang menghasilkan `W0601` ketika cakupan tidak dapat
ditetapkan. Peringatan ini tidak mensertifikasi totalitas. Jika tidak ada cabang yang cocok pada
waktu jalan, interpreter melaporkan pencocokan yang tidak tuntas; ia tidak menjalankan
cabang terakhir secara tanpa syarat.

## Uji tipe {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` adalah pola yang mencocokkan nilai yang tipe waktu jalannya adalah `T`
dan mempersempit pengikatannya. Ia juga hadir sebagai ekspresi untuk predikat
boolean:

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## Pola referensi {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // dereferensikan lalu destrukturisasi
    &(ref a, _)  => ...,     // pertahankan `a` sebagai referensi
}
```

## Pola aktif {#active-patterns}

Pola aktif adalah pencocok bernama buatan pengguna. Terdapat dua jenis:

### Total (mengembalikan boolean) {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### Parsial (mengembalikan `Maybe` — mengekstrak nilai) {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(s: Text) -> Maybe<Int> = parse_int(s);

match input {
    ParseInt()(n) => f"got {n}",
    _             => "not a number",
}
```

## Sisa {#rest}

`..` melewati bidang atau elemen:

```verum
let Point { x, .. } = p;              // abaikan bidang lainnya
let [first, .., last] = xs;           // pertama dan terakhir, abaikan tengah
match tuple { (a, _, _, d) => ..., }  // berbasis posisi (untuk tupel)
```

## Ketuntasan {#exhaustiveness}

Ekspresi `match` diperiksa cakupannya di seluruh `Bool`, tipe jumlah
(`Variant`), `Int`, dan `Float` (termasuk referensi dan penyempurnaan bilangan bulat
yang dikenali). Kasus yang hilang menghasilkan `E0601`; pola bersarang kompleks di mana
cakupan matriks penuh tidak dapat ditetapkan memancarkan `W0601` (lihat
[Pemeriksaan cakupan](#coverage-checking)).

### Bagaimana ketuntasan diputuskan {#how-exhaustiveness-is-decided}

Setiap cabang menjadi satu baris dalam matriks cakupan; setiap kolom berkorespondensi dengan
satu komponen dari scrutinee. Algoritma mengajukan dua pertanyaan:

1. **Apakah setiap nilai dapat dijangkau?** — untuk setiap konstruktor dari
   tipe scrutinee, periksa apakah ada baris yang mencakupnya. Konstruktor yang hilang
   menghasilkan `E0601`.
2. **Apakah setiap cabang berguna?** — baris berikutnya *berguna* hanya jika ia
   mencocokkan sesuatu yang tidak dicocokkan oleh baris-baris sebelumnya. Baris redundan
   menghasilkan `W0602 unreachable pattern`.

Cakupan untuk setiap jenis pola:

| Jenis pola | Perlakuan |
|------------|-----------|
| Wildcard / pengenal | Mencakup semuanya (mengakhiri analisis) |
| Literal | Mencakup tepat satu nilai |
| Varian / rekaman / tupel | Rekursif: dekomposisi produk atau jumlah |
| Rentang | Aritmetika interval — celah dan tumpang tindih terdeteksi |
| Or (Atau) | Gabungan dari alternatif |
| And (Dan) | Irisan konservatif (lebih ketat daripada salah satunya) |
| Penjaga | **Konservatif** — diperlakukan sebagai *dapat gagal* |
| Aktif (`Bool`) | Konservatif, seperti penjaga |
| Aktif (`Maybe<T>`) | Pencocokan konstruktor, seperti `Some/None` |
| Aktif (mengembalikan varian) | Ketuntasan penuh pada varian kembalian |
| TypeTest (`x is T`) | Cakupan atas varian tipe yang diuji |
| Stream | Kasus nil / tunggal / dua-atau-lebih |

### Penjaga tidak pernah membuktikan ketuntasan (secara bawaan) {#guards-never-prove-exhaustiveness-by-default}

Karena penjaga dapat bernilai false, suatu `match` yang semua cabangnya
berpenjaga **tidaklah** tuntas:

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601: `0` tidak tercakup — kedua penjaga bernilai false untuk x == 0
}
```

Tambahkan cabang tanpa penjaga (`0 => zero()` atau `_ => other()`) untuk menutup
`match`.

### Verifikasi penjaga dengan SMT {#guard-verification-with-smt}

Aktifkan verifikasi SMT formal untuk penjaga boolean dan aritmetika dengan
`@verify(formal)` saat verifikasi penjaga SMT diaktifkan:

```verum
@verify(formal)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT membuktikan ketiga penjaga mempartisi Int
    }
}
```

Solver membuktikan (atau menyangkal) bahwa disjungsi penjaga mencakup
tipe scrutinee. Kasus yang tidak dapat dibuktikan turun tingkat menjadi `W0603 match with all
guarded patterns (may fail)` alih-alih lolos secara diam-diam.

### Pola aktif yang mengembalikan varian {#variant-returning-active-patterns}

Pola aktif kustom yang mengembalikan *tipe jumlah* memungkinkan kompilator
membuktikan ketuntasan meskipun pencocokannya tampak didefinisikan pengguna:

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // terbukti tuntas — tidak perlu wildcard
}
```

### Deteksi tumpang tindih rentang {#range-overlap-detection}

Rentang yang tumpang tindih memicu `W0606`, dan kompilator menyarankan suatu
partisi:

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### Kode galat dan peringatan {#error-and-warning-codes}

| Kode  | Tingkat keparahan | Makna |
|-------|-------------------|-------|
| E0601 | galat             | pencocokan pola tidak tuntas |
| W0602 | peringatan        | pola tidak terjangkau |
| W0603 | peringatan        | semua cabang berpenjaga — pencocokan dapat gagal |
| E0604 | galat             | pola tidak valid untuk tipe scrutinee |
| W0605 | peringatan        | `is T` pada tipe konkret (redundan) |
| W0606 | peringatan        | pola rentang tumpang tindih |
| W0607 | peringatan        | rentang sepenuhnya tercakup oleh cabang sebelumnya |

### Pengaturan konfigurasi {#configuration-knobs}

Pemeriksa ketuntasan memaparkan empat permukaan konfigurasi, yang masing-masing
bidangnya mengendalikan perilaku analisis secara langsung.
`ExhaustivenessConfig` utama dan varian pola-dependen berbagi semantik emisi
yang sama — mengalihkan `warn_all_guarded` atau `max_witnesses` menghasilkan
perilaku teramati yang sama melalui pemeriksa mana pun.

#### `ExhaustivenessConfig` (jalur utama) {#exhaustivenessconfig-main-path}

| Bidang              | Bawaan  | Apa yang dikendalikannya                                        |
|---------------------|---------|-----------------------------------------------------------------|
| `max_witnesses`     | `3`     | Memotong enumerasi kasus tak tercakup setelah pemeriksaan standar / sadar-penyempurnaan mengisi daftarnya. `0` berarti "tak terbatas"; nilai positif apa pun membatasi enumerasi untuk membatasi ukuran diagnostik pada scrutinee ber-kardinalitas meledak. |
| `check_redundancy`  | `true`  | Mengaktifkan/menonaktifkan pass redundansi atas matriks. |
| `warn_all_guarded`  | `true`  | Ketika setiap pola dalam match non-kosong membawa penjaga, memancarkan peringatan W0603 `AllGuarded` ke daftar `warnings` hasil. |
| `use_refinement`    | `true`  | Merutekan tipe penyempurnaan (`Int{x: x > 0}` dll.) melalui analisis sadar-penyempurnaan yang mengeliminasi kasus yang tidak mungkin. |
| `use_smt_guards`    | `false` | Sakelar utama atas jalur verifikasi penjaga berbasis SMT. Jalur ini juga mensyaratkan `guard_verifier` bernilai `Some` (pemanggil menginjeksikan dari `verum_smt::exhaustiveness_backend::SmtGuardVerifier`). |
| Batas waktu kueri penjaga | `100` ms | Diteruskan ke `SmtGuardConfig.timeout_ms` ketika verifikasi penjaga formal berjalan. |
| `guard_verifier`    | `None`  | `&dyn GuardVerifier` opsional yang diinjeksikan (trait Rust internal kompilator di `verum_types`; implementasi adaptor konkret berada di `verum_smt`). |

#### `CacheConfig` {#cacheconfig}

| Bidang                     | Bawaan   | Apa yang dikendalikannya                                    |
|----------------------------|----------|-------------------------------------------------------------|
| `max_entries`              | `10_000` | Pemicu penggusuran bergaya LRU.                             |
| `max_age`                  | `5 min`  | Kedaluwarsa per entri sebelum komputasi ulang.              |
| `enable_structural_cache`  | `true`   | Sakelar utama. Saat `false`, `get` selalu miss dan `put` menjadi no-op — berguna untuk mengunci kebenaran atau men-debug invarian tembolok. |
| `track_type_definitions`   | `true`   | Melakukan hash definisi tipe ke dalam kunci tembolok sehingga mendefinisikan ulang tipe membatalkan entri dependen. |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| Bidang                    | Bawaan  | Apa yang dikendalikannya                                         |
|---------------------------|---------|------------------------------------------------------------------|
| `max_witnesses`           | `3`     | Membatasi jumlah kasus tak tercakup yang dienumerasi. |
| `check_redundancy`        | `true`  | Mengaktifkan/menonaktifkan pass redundansi atas matriks.    |
| `warn_all_guarded`        | `true`  | Memancarkan diagnostik W0603 `AllGuarded` ketika setiap pola membawa penjaga. Dipaparkan melalui `warn_all_guarded_enabled()`. |
| `use_smt_for_guards`      | `false` | Dipaparkan melalui `use_smt_for_guards_enabled()`. Orkestrator hilir yang membungkus pemeriksa dengan `SmtGuardVerifier` (dari `verum_smt`) berkonsultasi dengan ini untuk memutuskan apakah pola berpenjaga dilewatkan melalui SMT sebelum menyatakan pencocokan tuntas. |
| `track_index_refinements` | `true`  | Melacak penyempurnaan indeks per pola untuk scrutinee dependen dan terindeks. |

#### `SmtGuardConfig` (antarmuka verum_types, implementasi verum_smt) {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| Bidang              | Bawaan | Apa yang dikendalikannya                                        |
|---------------------|--------|-----------------------------------------------------------------|
| `timeout_ms`        | `100`  | Batas waktu per kueri yang diteruskan ke adaptor solver aktif. |
| `max_guards`        | `10`   | Melewati analisis SMT ketika jumlah penjaga melebihi nilai ini — kembali ke putusan sintaktis saja dengan `skipped: true`. |
| `extract_witnesses` | `true` | Apakah contoh penyangkal SAT dimunculkan sebagai entri `SmtWitness`. |
| `max_witnesses`     | `1`    | Membatasi jumlah saksi contoh penyangkal penjaga SMT yang diekstrak per match. |
| `detect_redundancy` | `true` | Apakah pass redundansi berjalan bersamaan dengan cakupan. |

## Pembuatan saksi {#witness-generation}

Ketika pemeriksaan cakupan menetapkan kasus yang hilang, `E0601` melaporkan pola saksi
tak tercakup yang konkret secara langsung (`non-exhaustive patterns: \`...\` not
covered`, dibatasi oleh `max_witnesses`). Ketika penjaga bersyarat atau pola kompleks
yang tidak didukung mencegah penetapan contoh penyangkal konkret, diagnostik
secara eksplisit melaporkan bahwa cakupan pencocokan tidak ditetapkan alih-alih mengarang
sebuah saksi.

IDE memunculkan diagnostik ini secara waktu nyata melalui LSP.

## Kinerja {#performance}

Algoritma kebergunaan memiliki kompleksitas tipikal O(n²) dan dimemoisasi di seluruh
ekspresi match melalui tembolok LRU. Target anggaran: di bawah 10 ms untuk pencocokan
umum, di bawah 100 ms untuk pencocokan bersarang dalam dengan puluhan
pola-atau.

## Pola tak terbantahkan {#irrefutable-patterns}

Dalam `let` dan parameter fungsi, polanya harus mencocokkan setiap nilai
dari tipe tersebut (tak terbantahkan / *irrefutable*). `Point { x, y }` bersifat tak terbantahkan (rekaman
hanya memiliki satu bentuk); `Shape.Circle { .. }` tidak demikian (ia adalah satu varian
dari beberapa).

## Lihat juga {#see-also}

- **[Fungsi](/id/docs/language/functions)** — bagaimana ketuntasan
  berinteraksi dengan `ensures` dan totalitas.
- **[Tipe penyempurnaan](/id/docs/language/refinement-types)** — mempersempit
  pengikatan melalui pola penjaganya.
- **[Tipe dependen](/id/docs/language/dependent-types)** — pencocokan pola
  terindeks panjang dan bentuk.
- **[Buku Resep → pola penyempurnaan](/id/docs/cookbook/refinements)**.
