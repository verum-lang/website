---
title: Pola penyempurnaan yang benar-benar akan Anda gunakan
description: Pemodelan domain dengan tipe penyempurnaan — idiom umum dan pertukarannya.
locale: "id"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/id/docs/cookbook/refinements"
---

# Pola penyempurnaan {#refinement-patterns}

Tipe penyempurnaan melekatkan sebuah predikat pada sebuah tipe: setiap nilai
dari penyempurnaan tersebut harus memenuhi predikatnya. Mesin verifikasi formal
memeriksa hal ini pada waktu kompilasi; tidak ada biaya waktu jalan kecuali
penyempurnaan divalidasi pada batas dinamis (deserialisasi, FFI).

Untuk tata bahasa dan detail formalnya, lihat
[language/refinement-types](/id/docs/language/refinement-types). Halaman ini
adalah daftar resepnya.

## Mulai cepat {#quick-start}

Definisikan alias domain terbatas (`Port`, `Percentage`) dan predikat
parameter yang disempurnakan yang diperiksa langsung oleh sistem tipe:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Memilih bentuk penyempurnaan {#choosing-a-refinement-form}

| Bentuk | Sintaks | Cakupan | Paling cocok untuk |
|---|---|---|---|
| Penyempurnaan tipe sebaris | `Int { self > 0 }` | Nilai tunggal atau alias | Skalar domain yang dapat digunakan kembali (`Port`, `Percentage`, `NonEmpty<T>`) |
| `where` seluruh rekaman | `type R is { ... } where self.head < self.capacity;` | Invarian lintas bidang | Struktur yang bidang-bidangnya saling membatasi (ring buffer, interval) |
| `requires` fungsi | `fn f(a: Int, b: Int) where requires b != 0` | Prakondisi lintas parameter | Hubungan antara dua atau lebih argumen |
| `ensures` fungsi | `where ensures result >= lo && result <= hi` | Pascakondisi pada `result` | Menjamin properti keluaran bagi pemanggil hilir |
| Parameter `meta` dependen | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Parameter ukuran waktu kompilasi | Batas panjang/dimensi berparameter tanpa larik tetap |

## Batas numerik {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

Aritmetika mempertahankan penyempurnaan ketika mesin verifikasi dapat membuktikannya:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // tetap positif; kompiler memverifikasi
}
```

Untuk operasi yang tidak secara langsung mempertahankan predikat, kompiler
meminta bukti — biasanya `@verify(formal)` atau klausa `ensures` eksplisit.

## Koleksi terindeks panjang {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // pengindeksan aman — penyempurnaan membuktikannya
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // pembagian aman — len > 0
}
```

### Vektor terindeks panjang {#length-indexed-vectors}

Untuk vektor berukuran statis, gunakan tipe larik (array), bukan daftar yang disempurnakan:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // tanpa pemeriksaan panjang
}
```

`[Float; 3]` adalah tipe yang berbeda dari `List<Float>`; panjangnya ada di
dalam tipe, bukan pada predikat.

## Invarian struktural {#structural-invariants}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Predikat yang dinyatakan melalui fungsi definisi pengguna alih-alih aritmetika
bawaan atau kuantor terbatas memerlukan refleksi; lihat
[verification/refinement-reflection](/id/docs/verification/refinement-reflection).

## Teks tervalidasi pola {#pattern-validated-text}

Untuk invarian panjang dan kelas karakter, sempurnakan `Text` secara langsung
dengan predikat yang dapat diputuskan (decidable):

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Untuk format ekspresi reguler lengkap (email, slug, UUID), **jangan** memanggil
`self.matches(...)` di dalam predikat penyempurnaan: `Text.matches` melakukan
iterasi kemunculan substring literal alih-alih mengevaluasi ekspresi reguler,
dan pemeriksaan penyempurnaan waktu kompilasi tidak menyelesaikan pemanggilan
regex waktu jalan yang sembarang. Validasi format tersebut sekali pada batas
sistem dengan `core.text.regex.Regex.new` dan bungkus nilai yang tervalidasi
dalam tipe baru (newtype) nominal:

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Lihat [cookbook/regex](/id/docs/cookbook/regex) dan
[cookbook/validation](/id/docs/cookbook/validation) untuk pola validasi batas
yang lengkap.

## Penyempurnaan lintas-parameter {#cross-parameter-refinements}

Ketika satu parameter membatasi parameter lainnya:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` menyatakan "`hi` tidak boleh kurang dari `lo`".
Penyempurnaan nilai kembaliannya adalah hasil yang sudah dibatasi.

Untuk batasan lintas-parameter yang kompleks, gunakan `requires`:

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

Kewajiban verifikasi pada setiap titik pemanggilan adalah
`0 <= start && 0 <= len && start + len <= s.len()`; jika gagal memenuhi salah
satu klausa, kompilasi akan menolak pemanggilan tersebut.

## Invarian tingkat rekaman {#record-level-invariants}

Penyempurnaan pada tipe rekaman membatasi keseluruhan nilai, mengikat
medan-medannya bersama-sama:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Klausa `where` di bagian akhir adalah predikat untuk seluruh rekaman: "kapan pun
`balance` tidak bernilai nol, stempel waktu `last_activity` harus tercatat" —
jenis invarian yang hanya dapat dinyatakan lintas beberapa medan.

### Penyempurnaan tupel {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // non-negatif berdasarkan penyempurnaan
}
```

## Invarian yang bertahan melintasi operasi {#invariants-that-survive-operations}

Gunakan klausa `ensures` pada fungsi pemutasi untuk mempertahankan penyempurnaan:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Mesin verifikasi formal menyelesaikan pascakondisi: penyisipan pada
`partition_point` mempertahankan keterurutan, dan panjangnya bertambah 1.

### Pengamatan baca-saja {#read-only-observation}

Metode yang sekadar *mengamati* nilai yang disempurnakan bersifat gratis:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // elemen terakhir adalah maksimum (terurut)
    }
}
```

## Penyempurnaan pada hasil fungsi {#refinement-on-function-results}

Tandai tipe kembaliannya:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

Penyempurnaan `{ self implies u.email.is_some() }` pada kembalian `Bool`
menyatakan: "jika hasilnya benar, maka `u.email.is_some()` berlaku." Berguna
untuk *predikat yang disempurnakan* — mengembalikan penanda sekaligus invarian.

## Menggunakan penyempurnaan yang sudah dipahami mesin {#using-refinements-the-engine-already-understands}

Terkadang predikat berada langsung di dalam teori bawaan yang dapat diputuskan —
aritmetika, operasi bitwise, pengindeksan, kuantor terbatas — dan tidak
memerlukan refleksi sama sekali:

```verum
type NonNegative is Float { self >= 0.0 };               // aritmetika yang dapat diputuskan
type Bounded     is Int   { 0 <= self && self <= 100 };  // aritmetika yang dapat diputuskan
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // bitwise
```

Pembantu struktural khusus memerlukan refleksi — tulis pembantu agar memenuhi
syarat (murni, ekspresi tunggal):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Lihat [verification/refinement-reflection](/id/docs/verification/refinement-reflection).

## Konversi dan koersi {#conversion-and-coercion}

Tipe penyempurnaan adalah **subtipe** dari tipe dasarnya. Pelebaran dari tipe
yang disempurnakan ke tipe dasarnya berlangsung otomatis:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // pelebaran otomatis
}
```

Untuk mempersempit (`Int` → `Positive<Int>`), Anda harus membuktikan predikatnya:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // kondisi cabang membuktikan self > 0
    else     { Maybe.None }
}
```

Cabang `if x > 0` memberikan fakta yang dibutuhkan mesin verifikasi untuk
membuktikan bahwa `x` memenuhi `self > 0`. Perhatikan bahwa pemeriksaan
penyempurnaan diberlakukan pada parameter, kembalian, medan, pengikatan `let`,
muatan varian, dan tipe penyempurnaan bernama — bukan pada predikat sebaris
polos yang ditempatkan di dalam argumen tipe generik (seperti
`Result<Int { self >= 0 }, E>`). Tempatkan penyempurnaan pada tipe domain
bernama atau langsung pada tipe kembalian.

## Jebakan umum {#pitfalls}

### Membatasi secara berlebihan itu mahal {#overconstraining-is-expensive}

Fungsi yang menerima `NonEmpty<T>` menuntut setiap pemanggil membuktikan daftar
tidak kosong pada waktu kompilasi. Cadangkan penyempurnaan hanya untuk invarian
yang benar-benar menopang kebenaran atau keselamatan.

Pilih penyempurnaan ketika:
- Invarian merupakan prakondisi untuk keselamatan (pengindeksan, pembagian).
- Invarian menopang kebenaran (saldo ≥ 0).
- Batas tipe adalah tempat invarian tersebut penting.

Hindari penyempurnaan ketika:
- Invarian bersifat oportunistik (petunjuk performa).
- Invarian mudah dibuktikan secara lokal tetapi sulit dibuktikan secara global.
- Pemeriksaan memiliki biaya yang dapat diabaikan pada waktu jalan (`if` + pengembalian awal).

### Penyempurnaan non-monoton {#non-monotone-refinements}

`Sorted<T>` hanya dipertahankan oleh `.push` jika elemen baru `>=` elemen
terakhir. Jika Anda sering menambahkan elemen sembarang, gunakan `List<T>` dan
konversi dengan `.sort()` hanya saat keterurutan diperlukan.

### Penyempurnaan pada status bersama yang dapat dimutasi {#refinements-on-mutable-shared-state}

Penyempurnaan pada `&mut T` melacak invarian di seluruh pengamatan, tetapi
`Shared<Mutex<T>>` yang menyimpan `T` yang disempurnakan hanya menegakkan invarian
pada batas penguncian — di antara perolehan penjaga melalui `lock()` dan
`drop(guard)`, mutasi perantara dapat membuat nilai di dalamnya sementara
keluar dari spesifikasi. Rancang penyempurnaan agar berlaku pada **titik
pelepasan**, bukan di tengah mutasi.

### Biaya pada waktu kompilasi {#cost-at-compile-time}

Penyempurnaan yang berat meningkatkan waktu verifikasi. Jika waktu kompilasi
membengkak, beri anotasi pada bagian padat dengan `@verify(fast)` atau gunakan
`@verify(runtime)` pada jalur non-kritis.

## Lihat juga {#see-also}

- **[language/refinement-types](/id/docs/language/refinement-types)** —
  referensi sintaks.
- **[verification/refinement-reflection](/id/docs/verification/refinement-reflection)** —
  fungsi mana yang direfleksikan, dan menjadi apa fungsi tersebut.
- **[language/dependent-types](/id/docs/language/dependent-types)** —
  ketika penyempurnaan memerlukan nilai di dalam tipe.
- **[verification/smt-routing](/id/docs/verification/smt-routing)** —
  bagaimana penyempurnaan sulit dikirimkan.
- **[tutorials/refinement-types](/id/docs/tutorials/refinement-types)** —
  contoh langkah demi langkah.
- **[tutorials/verified-data-structure](/id/docs/tutorials/verified-data-structure)** —
  penyempurnaan yang bertahan melintasi mutasi.
