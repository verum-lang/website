---
sidebar_position: 4
title: Tipe Penyempurnaan
description: "Dokumentasi Verum: Tipe Penyempurnaan."
locale: "id"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/id/docs/language/refinement-types"
---

# Tipe Penyempurnaan {#refinement-types}

**Tipe penyempurnaan** (refinement type) adalah tipe beserta predikat yang harus
dipenuhi oleh setiap nilai bertipe tersebut. Predikat ditulis dalam
fragmen penyempurnaan Verum — himpunan bagian yang dapat diputuskan (decidable) yang dapat
dinalar langsung oleh lapisan SMT.

## Mulai cepat {#quick-start}

Nyatakan prakondisi kepositifan dan pembagian tak-nol secara langsung sebagai tipe
penyempurnaan (`Positive`, `NonZero`) yang diverifikasi pada waktu kompilasi:

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## Sintaks {#syntax}

Tiga bentuk yang ekuivalen:

```verum
// 1. Sebaris, pada definisi tipe
type Positive is Int { self > 0 };

// 2. Pada ekspresi tipe
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. Pada bidang
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

Ketiganya didesugar ke konstruksi inti yang sama: tipe dasar `B` ditambah
predikat `P(x)`, yang dalam literatur ditulis `{x: B | P(x)}`.

## Apa yang dapat dimuat dalam predikat {#what-can-go-in-a-predicate}

Bahasa penyempurnaan sengaja dibuat kecil dan dapat diputuskan:

- **Perbandingan**: `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **Konektif Boolean**: `&&`, `||`, `!`.
- **Aritmetika**: `+`, `-`, `*`, `/`, `%` (dengan nonlinearitas diarahkan ke backend yang memiliki inti nonlinear lebih kuat).
- **Bitwise**: `&`, `|`, `^`, `<<`, `>>`.

:::info{title="Apa yang menamai nilai, dan apa yang terjadi pada salah ketik"}
Bentuk predikat menentukan nama mana yang mengikat nilai tersebut:

- Penyempurnaan sebaris menerima `self` atau `it`, seperti pada `Int{ it >= 0 }`.
- Domain meta sebaris juga menerima nama parameternya:
  `N: meta USize {N > 0}`.
- Pengikat eksplisit, seperti `T where |x| x > 0`, hanya mengikat `x`.
  Ia tidak sekaligus mengikat `it` atau `self`.

**Setiap nama lain dalam predikat harus berada dalam cakupan.** Nama yang tidak dikenal
menghasilkan `error<E100>: unbound variable in refinement predicate`.
Misalnya, `type P is Int { slef > 0 };` ditolak karena `slef`
tidak menamai nilai yang sedang disempurnakan.

Pemeriksaan ini berlaku pada predikat **milik deklarasi tipe itu sendiri**. Sebuah
penyempurnaan pada parameter dapat menamai parameter saudaranya — `fn
combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` adalah benar — dan nama-nama
tersebut bersifat lokal fungsi, sehingga posisi itu dibiarkan tidak dinilai alih-alih
ditebak.
:::

- **Akses bidang**: `self.field`, `self.field.subfield`.
- **Pengindeksan**: `xs[i]`, `xs[i..j]`.
- **Pemanggilan fungsi terefleksi**: fungsi pengguna murni berekspresi tunggal
  direfleksikan ke dalam solver sebagai definisi (lihat
  [Refleksi penyempurnaan](/id/docs/verification/refinement-reflection)).
- **Kuantor** (terbatas): `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **Predikat bawaan**: `self.is_sorted()`, `self.is_empty()`,
  `self.contains(x)`, dll.

Pemanggilan fungsi umum, rekursi, mutasi, dan I/O **tidak** diperbolehkan
dalam predikat.

### Pemanggilan dependen mempertahankan cakupan leksikal {#dependent-calls-preserve-lexical-scope}

Sebuah predikat dapat bergantung pada parameter fungsi sebelumnya. Pada pemanggilan, parameter
tersebut disubstitusikan secara serentak: ekspresi dari pemanggil
mempertahankan maknanya meskipun nama variabelnya juga muncul di sisi terpanggil.
Subjek milik predikat itu sendiri tetap terikat secara terpisah. Pengikatan `let` lokal, closure,
match, dan kuantor tidak dapat menangkap variabel dari pemanggil;
pengikat internal dapat dinamai ulang untuk mempertahankan pembedaan tersebut.

Konstruksi yang memerlukan cakupan atau aturan transpor tipe-dependen yang tidak didukung
menghasilkan galat kompilator. Pemeliharaan cakupan saja tidak membuktikan
bahwa predikat bernilai benar. Secara khusus, `W0500` berarti kewajiban tersebut
tidak terverifikasi dan tidak ditegakkan di lokasi itu; kompilasi yang berhasil dengan
peringatan tersebut bukanlah bukti maupun janji adanya pemeriksaan runtime.

## Di mana penyempurnaan diperiksa {#where-refinements-get-checked}

Di mana pun suatu nilai mengalir dari tipe tak tersaring ke tipe tersaring.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // pembagi konkret tak nol
    if x != 0 {
        divide(10, x);  // OK: penyempurnaan peka-aliran memperkuat x
    }
}
```

Analisis peka-aliran kompilator mempersempit `x` di dalam cabang `if`
dari `Int` menjadi `Int { self != 0 }`, sehingga pemanggilan kedua berhasil.

### Posisi mana yang membawa pemeriksaan {#which-positions-carry-a-check}

"Di mana pun nilai mengalir ke dalam tipe penyempurnaan" adalah maksud desainnya. Posisi-posisi
yang membawanya saat ini adalah berikut:

| Tempat penyempurnaan ditulis | Diperiksa |
|---|---|
| Tipe parameter | ya |
| Tipe kembalian | ya |
| Tipe bidang rekaman | ya |
| Anotasi `let`, termasuk destrukturisasi | ya |
| Muatan varian — `Consistent(Int{it >= 0})` | ya |
| Di balik **tipe bernama** — `type Positive is Int{it > 0}` | ya |
| Di dalam **argumen generik** — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **tidak** |

Baris tipe bernama perlu dinyatakan secara eksplisit karena itulah
ejaan yang benar-benar digunakan program — Anda menamai tipe domain sekali
(`Positive`, `Port`, `NonEmpty`) lalu menulis nama tersebut di mana-mana setelahnya.
Nilai yang dapat dibantah oleh kompilator
ditolak pada waktu kompilasi (`error<E500>: refinement constraint failed`),
sedangkan kewajiban yang belum terselesaikan memerlukan pemeriksaan diagnostik dan
mode verifikasi; hal itu tidak boleh diasumsikan memiliki pemeriksaan runtime.

Arsip pustaka menyimpan baik representasi dasar yang dideklarasikan maupun
predikat asli dari penyempurnaan bernama. Tata letak dan kepemilikan menggunakan dasar;
pengetikan dan pemeriksaan runtime yang dihasilkan menggunakan predikat dari deklarasi
terpilih. Impor terkualifikasi dan bernama ulang tetap mempertahankan pemilik tersebut, bahkan saat
modul lain mendeklarasikan nama tipe yang sama. Representasi dasar tidak
membuktikan predikat maupun menetapkan kesetaraan semantik dengan tipe dasar.
Kueri identitas tipe VBC (bytecode Verum) menolak pembawa tersaring ketika predikatnya tidak dapat
direpresentasikan, alih-alih mengembalikan identitas tipe dasar.

Setelah pembangkitan bytecode memilih predikat runtime, kegagalan menyelesaikan atau
mengompilasinya adalah sebuah galat; kompilator tidak dapat secara diam-diam mengabaikan asersinya.
Pemeriksaan muatan varian juga mensyaratkan deklarasi tipe yang dipilih:
nama konstruktor dan tag saja tidak memadai. Pemeriksaan runtime mempertahankan
kedua nama subjek implisit (`it` dan `self`), atau hanya pengikat eksplisit
bila pengikat eksplisit dideklarasikan.

Untuk anotasi parameter, kembalian, dan pengikatan bernama, penurunan runtime mengikuti
rantai alias terdeklarasi dan memeriksa setiap predikat di modulnya sendiri, di bawah
argumen tipe dan nilai yang dideklarasikannya. Variabel lokal konsumen serta fungsi pembantu
atau konstanta bernama sama tidak dapat menggantikan pengikatan tersebut. Predikat terkompilasi
harus menghasilkan `Bool`; bilangan bulat atau iterator bukan nilai kebenaran.
Predikat muatan varian nongenerik juga mempertahankan modul pendeklarasinya.

Konstruksi rekaman dan penugasan bidang, termasuk penugasan majemuk,
memilih bidang dari aplikasi rekaman terdeklarasi yang lengkap. Pemeriksaan runtime-nya
mengikuti alias bidang tersaring dalam modul pemilik. Pustaka terkompilasi
mempertahankan deklarasi dan dependensi pembantu yang diperlukan untuk menjalankan pemeriksaan
tersebut pada konsumen baru; deklarasi atau predikat yang tidak tersedia menghalangi
pembangkitan bytecode.

Predikat yang bergantung pada nilai bidang tersimpan lainnya dan muatan varian generik
yang terinstansiasi penuh masih belum memiliki transpor cakupan deklarasi yang lengkap.
Dukungan terhadap anotasi bernama tidak menetapkan jaminan-jaminan tersebut.

Baris terakhir penting untuk diketahui, karena tidak ada penanda di sisi
deklarasi: penyempurnaan diterima, terbaca seperti jaminan,
dan tidak ada pemeriksaan yang dipancarkan. Hal ini berasal dari *menginstansiasi* generik yang
deklarasinya sendiri (`Result<T, E>`) tidak membawa penyempurnaan, sehingga tidak ada
lokasi deklarasi yang memegang predikat tersebut.

Jika Anda membutuhkan jaminan di sana, letakkan di tempat yang membawanya — tipe
bernama dengan bidang tersaring, atau tipe kembalian tersaring pada fungsi yang
menghasilkan nilai tersebut:

```verum
// Tidak diperiksa: penyempurnaan menumpang pada argumen tipe.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// Penyempurnaan adalah tipe kembalian itu sendiri.
fn count() -> Int{it >= 0} { 0 }
```

### Membaca dan mengganti nilai majemuk {#reading-and-replacing-compound-values}

Penyempurnaan mempertahankan struktur terbaca dari pembawanya. Proyeksi tupel
seperti `.0` dan `.1` bekerja melalui penyempurnaan bernama, alias, dan referensi
dari ketiga tingkat. Indeks dan tipe hasil diperiksa terhadap pembawa;
penyempurnaan terhadap skalar tidak menjadikan skalar tersebut sebuah tupel.

Membaca bidang tidak memberi izin untuk mengubah nilai pembungkusnya.
Penugasan terproyeksi dan peminjaman bidang mutabel ditolak apabila berpotensi
membuka sebagian pembawa tersaring untuk mutasi. Gantilah seluruh nilai dengan
nilai lain yang memenuhi tipe terdeklarasinya. Pembatasan ini juga
berlaku melalui alias dan referensi yang dikembalikan fungsi; kompilator
belum membuktikan pelestarian invarian untuk pembaruan bidang sembarang.

Metode yang dipilih melalui alias mempertahankan properti komputasional terdeklarasi
dan kewajiban generiknya. Pemanggil murni tidak dapat memperoleh izin memanggil metode
tak murni dengan melewati sebuah alias.

## Pola umum {#common-patterns}

### Taknol / positif {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### Interval terbatas {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### Koleksi dengan penyempurnaan panjang {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### Keterurutan / struktur {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### Bentuk tekstual {#textual-shape}

Gunakan validator eksplisit yang mengembalikan `Bool`. `Text.matches` adalah iterator
sub-string, bukan predikat ekspresi reguler, dan tidak dapat menetapkan penyempurnaan
teks. [Pengidentifikasi konfigurasi](/id/docs/stdlib/configuration#error-taxonomy) pada pustaka
standar menggunakan validator byte untuk tata bahasa penamaan ASCII terbatas.

## Membuktikan penyempurnaan saat konstruksi {#proving-the-refinement-at-construction}

Saat Anda membuat nilai tersaring, solver SMT harus membuktikan bahwa
predikatnya terpenuhi.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // aman: xs.len() > 0, sehingga xs[0] terdefinisi dengan baik
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // Penyempurnaan xs dipromosikan di dalam cabang ini.
        let nonempty: &NonEmpty<T> = xs;  // pelepasan: xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## Pascakondisi sebagai penyempurnaan {#postconditions-as-refinements}

`where ensures P` adalah penyempurnaan pada tipe kembalian:

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

`self` dalam penyempurnaan tipe kembalian merujuk pada nilai kembalian;
`result` juga dapat digunakan dalam klausa `ensures`.

## Pemeriksaan implikasi otomatis {#automatic-implication-checks}

Pemeriksa subtipe dapat membuktikan implikasi antara penyempurnaan `Int` langsung
tanpa memanggil solver. Pemeriksa ini mendukung literal Boolean, konjungsi,
disjungsi, dan perbandingan subjek penyempurnaan dengan literal bilangan bulat
tanpa akhiran yang dapat direpresentasikan oleh `Int`. Ia mempertahankan pengikatan yang tercatat:
`self` dan `it` menamai subjek implisit, sedangkan pengikat eksplisit hanya menamai
subjeknya sendiri.

Perbandingan di awal dapat menghilangkan subjeknya. Prioritas operator biasa
berlaku, sehingga `== 1 || == 2 && > 1` berarti `it == 1 || (it == 2 && it > 1)`.
Nilai `1` memenuhi alternatif pertama.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

Pemeriksa ini membangun derivasi Boolean terbatas dan memeriksa sertifikatnya
terhadap ekspresi yang tepat dan arah implikasinya. Pelemahan numerik menggunakan
aturan perbandingan bilangan bulat tanpa overflow pada nilai titik ujung. Pemanggilan,
variabel bebas, aritmetika pada subjek, perbandingan kustom, dan predikat floating-point
memerlukan mekanisme verifikasi lain; semuanya tidak menjadi sah hanya
karena teks sumbernya tampak serupa.

Implikasi yang tidak terbukti atau anggaran pencarian yang habis tidak memberikan bukti.
Secara khusus, mengetahui bahwa suatu nilai bertipe `Int` tidak menetapkan
penyempurnaan sembarang dari `Int`. Jalur otomatis ini terpisah dari kewajiban
berbasis SMT dan tidak menetapkan bahwa setiap posisi bahasa menegakkan
penyempurnaannya; keterbatasan di bawah ini tetap berlaku.

## Bukti protokol {#protocol-evidence}

Implementasi protokol dimiliki oleh tipe penerimanya yang tepat. Konversi nilai
dari penyempurnaan ke pembawanya tidak memindahkan saksi protokol. Sebaliknya,
implementasi untuk pembawa tidak membuktikan bahwa produsen atau metode
pemutasi mempertahankan penyempurnaan. Deklarasikan dan periksa implementasi yang diperlukan
untuk tipe penyempurnaan itu sendiri.

Implementasi pembawa dan penyempurnaan dapat memiliki keluaran terkait yang berbeda; suatu
kewajiban memeriksa keluaran dari implementasi yang cocok. Penerima simbolis
tidak dapat meminjam saksi tersaring konkret tanpa bukti dari batasannya sendiri.

## Hubungan dengan SMT {#relation-to-smt}

Penyempurnaan bersifat:
- **Ditulis** dalam sintaks ekspresi Verum;
- **Diterjemahkan** ke SMT-LIB pada waktu kompilasi;
- **Dilepaskan** oleh lapisan SMT (router kapabilitas memilih adapternya);
- **Dihapus** dari biner akhir.

Ketika kompilator membantah penyempurnaan langsung terhadap nilai yang diketahui
secara statis (seperti meneruskan `0` ke `b: Int { self != 0 }`), `verum
check` menolak pemanggilan tersebut dengan `error<E500>: refinement constraint failed`.
Klausa kontrak fungsi (`requires` / `ensures`) dilepaskan oleh
`verum verify`, yang melaporkan putusan per fungsi dan mengidentifikasi
kewajiban yang dilanggar saat gagal — misalnya, memanggil fungsi dengan
`requires b != 0` pada `0` menggagalkan `verum verify` dengan `Violates: call to
'...' requires b != 0 (precondition)`.

## Keterbatasan {#limitations}

- **Predikat di luar fragmen yang dapat diputuskan dilaporkan, bukan
  ditolak.** Kompilator mengurai predikat, memancarkan `warning<W0500>`
  untuk menyatakan bahwa batasan tidak ditegakkan di lokasi itu, lalu
  melanjutkan — sesuai dengan model verifikasi bertahap Verum. Baik
  nilai yang melanggar maupun yang memenuhi ditunjukkan di bawah ini agar pemeriksaan yang diputuskan
  terbedakan dari predikat yang belum diputuskan:

  | predikat | melanggar | memenuhi |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | bersih |
  | `Int{it * 2 >= 10}` | `error<E500>` | bersih |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | bersih |
  | `Int{f"{it}" == "…"}` | `error<E500>` | bersih |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  Empat predikat pertama diputuskan: keempatnya menolak nilai yang
  melanggar dan menerima nilai yang memenuhi. Dua yang terakhir
  tidak, dan memberi peringatan pada kedua polaritas alih-alih menebak — predikat
  yang memanggil fungsi yang tidak dapat diuraikan solver, atau mengindeks daftar,
  diurai dan dibiarkan tidak ditegakkan. Peringatan `W0500` yang sama muncul untuk
  nilai waktu kompilasi negatif atau bertanda kurung (`-5`, `(5)`) dan untuk
  nama predikat telanjang (`Int{is_positive}` atau `Int where is_positive`).

  Peringatan tersebut menamai predikat dan menyebutkan langkah yang perlu diambil:

  > refinement `{… >= 10}` was NOT verified against a value known
  > at compile time (SMT solver returned unknown), so the constraint is
  > not enforced here — express the predicate in terms the solver decides
  > (comparisons, arithmetic, `&&`/`||`/`!`), or check it explicitly in
  > code

  Ada dua konsekuensi bagi siapa pun yang mengandalkan penyempurnaan. Predikat yang
  terkompilasi bersih telah *diperiksa*; predikat yang terkompilasi dengan
  `W0500` telah *diurai*. Dan peringatan tersebut hanya muncul apabila nilainya
  diketahui pada waktu kompilasi — solver menjawab `unknown` untuk setiap
  predikat atas nilai yang belum dilihatnya, sehingga penyempurnaan pada
  parameter fungsi tidak membawa sinyal semacam itu pada deklarasinya.

- **Predikat rekursif tidak terefleksi**: tidak ada
  pengkodean rekursif yang diperiksa `decreases`, sehingga fungsi yang memanggil dirinya sendiri
  tetap tak terinterpretasi dan tujuannya tetap tak terkekang.
- **Mutasi tidak dapat diekspresikan**: predikat penyempurnaan bersifat murni;
  `self.is_sorted()` membahas sebuah cuplikan sesaat, bukan invarian yang terus berlangsung.

Untuk invarian yang melintasi mutasi, lihat
**[Kontrak](/id/docs/verification/contracts)** dan invarian perulangan di
**[Fungsi](/id/docs/language/functions)**.

## Contoh terapan {#worked-examples}

### Rekaman rekening bank tersaring (batas sistem) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Solver SMT melepaskan pascakondisi tersebut — asalkan pemanggil
menetapkan `from != to` dan `from.balance >= amount`.

### Invarian daftar terurut terverifikasi {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)
membahas contoh lengkap ini beserta invarian perulangan dan penggabungan.

## Hubungan dengan kernel tepercaya {#relation-to-the-trusted-kernel}

Tipe penyempurnaan mencapai kernel sebagai konstruktor `Refine { base, binder,
predicate }` konstruktor di `verum_kernel::CoreTerm`. Aturan kernelnya adalah:

> `base` menghuni suatu `Universe(u)`; `predicate` bertipe baik di bawah
> konteks diperluas ctx ∪ `binder : base`; penyempurnaan juga berada dalam
> `Universe(u)`.

Ketika predikat tidak sepele secara sintaktis, pelepasan SMT berjalan di luar
TCB. `SmtCertificate` didefinisikan di `verum_kernel::cert` (dengan rekaman
sertifikat pendamping di `verum_verification::cert_replay`); `replay_smt_cert`
milik `verum_kernel` saat ini gagal secara tertutup
(`Err(KernelError::UnsupportedSmtCertificate)`) alih-alih mempercayai keluaran
solver secara diam-diam atau merekonstruksi saksi `CoreTerm` dari bukti SMT
eksternal.

Lihat **[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**
untuk aturan `Refine` dan kisah kepercayaan di sekitarnya.

## Tombol konfigurasi kompilator (internal crate Rust) {#configuration-knobs}

Di dalam crate `verum_types` milik kompilator, `RefinementConfig` (diteruskan ke `RefinementChecker::new`) mengekspos empat bidang konfigurasi, yang semuanya dipatuhi oleh pemeriksa:

| Bidang           | Bawaan  | Yang dikendalikannya                                    |
|------------------|---------|---------------------------------------------------------|
| `enable_smt`     | `true`  | Sakelar utama untuk subsumpsi berbasis SMT. Jika `false`, hanya pemeriksa sintaktis yang berjalan; kewajiban khusus SMT mengembalikan `Unknown`. |
| `timeout_ms`     | `100`   | Batas waktu SMT per kueri, diteruskan ke backend melalui `SmtBackend::set_timeout_ms(ms)` **sebelum setiap pemanggilan `check`**. Backend meneruskan anggaran batas waktu per kueri ke solver di baliknya. |
| `enable_cache`   | `true`  | Memoisasi kondisi verifikasi (VC). Kunci cache adalah `hash(predicate, value)`; kewajiban yang identik langsung dipintas. |
| `max_cache_size` | `10000` | Mengeluarkan 1/10 bagian terbawah saat cache mencapai jumlah entri ini (pemangkasan bergaya LRU). |

Adaptor solver kustom di dalam kompilator mengimplementasikan trait Rust `SmtBackend` di `verum_smt` dan dapat mengesampingkan `set_timeout_ms` untuk meneruskan anggaran per kueri (atau mewarisi bawaan tanpa operasi yang kompatibel secara sumber).

## Referensi silang {#cross-references}

- **[Buku panduan → pola penyempurnaan](/id/docs/cookbook/refinements)** —
  idiom yang benar-benar akan Anda gunakan.
- **[Buku panduan → validasi](/id/docs/cookbook/validation)** — penyempurnaan
  pada batas sistem.
- **[Buku panduan → predikat ramah-refleksi](/id/docs/cookbook/logic-functions)**
  — memperluas kosakata penyempurnaan.
- **[Buku panduan → penelusuran galat SMT](/id/docs/cookbook/smt-debug)** — ketika
  solver tidak dapat membuktikan kewajiban Anda.
- **[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)**
  — penggunaan menyeluruh dengan invarian perulangan.
- **[Verifikasi → verifikasi bertahap](/id/docs/verification/gradual-verification)**
  — sembilan strategi operasional (`runtime`, `static`, `formal`,
  `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`)
  dan arsitektur pengiriman dua lapis.
- **[Verifikasi → refleksi penyempurnaan](/id/docs/verification/refinement-reflection)**
  — fragmen yang terefleksi, serta gerbang penutup yang mencegah
  daun yang buruk meracuni modul.
- **[Verifikasi → aksioma kerangka kerja](/id/docs/verification/framework-axioms)**
  — mempostulatkan hasil terkait penyempurnaan dari matematika
  eksternal (monotonisitas metrik-kuantum Petz, batas Bures, ...).
- **[Arsitektur → kernel tepercaya](/id/docs/architecture/trusted-kernel)**
  — aturan `Refine` dan cara pelepasan SMT tetap berada di luar TCB.
