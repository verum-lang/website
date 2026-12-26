---
sidebar_position: 3
title: Tipe
description: "Sistem tipe terpadu Verum — tipe primitif, rekaman, tipe jumlah, tupel, larik, irisan, fungsi, generik, tipe penyempurnaan, tipe dependen, dan tipe kapabilitas."
locale: "id"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/id/docs/language/types"
---

# Tipe {#types}

Verum memiliki satu bentuk definisi tipe tunggal: `type Name is ...;`. Apa
yang mengikuti `is` menentukan jenis tipe apa yang Anda definisikan — rekaman,
tipe jumlah, newtype, alias tipe, penyempurnaan, pasangan dependen, atau protokol:

```verum
type Point is { x: Float, y: Float };                     // rekaman
type Shape is Circle { radius: Float } | Point;           // tipe jumlah
type UserId is (Int);                                     // newtype
type NonEmptyText is Text { self.len() > 0 };             // penyempurnaan
type Show is protocol { fn show(&self) -> Text; };        // protokol
```

Semua tipe koleksi dan string semantik menggunakan nama yang mengungkapkan maksud —
`List<T>`, `Map<K, V>`, `Set<T>`, `Text`, `Maybe<T>`, `Result<T, E>`,
dan `Heap<T>` — alih-alih nama yang spesifik terhadap implementasi.

## Tipe primitif {#primitives}

| Tipe | Deskripsi |
|------|-------------|
| `Bool` | `true` atau `false` (1 bita) |
| `Int` | bilangan bulat bertanda 64-bit kanonis |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | bilangan bulat bertanda berukuran tetap |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | bilangan bulat tak bertanda berukuran tetap |
| `ISize`, `USize` | bilangan bulat berukuran penunjuk (pointer) platform |
| `Float` / `Float64` | bilangan titik mengambang IEEE 754 64-bit kanonis |
| `Float32` | bilangan titik mengambang IEEE 754 32-bit (lihat catatan Tingkat 0 di bawah) |
| `Char` | nilai skalar Unicode (4 bita, U+0000..U+10FFFF) |
| `Text` | string UTF-8 (di `core.text`) |
| `Byte` | alias untuk `UInt8` |
| `()` | unit (0 bita) |
| `!` / `Never` | never (tipe bawah tak berpenghuni) |
| `unknown` | tipe atas (harus dipersempit sebelum digunakan) |

:::warning{title="`Float32` tidak menyempit pada Tingkat 0"}
Dalam juru bahasa VBC Tingkat 0, nilai `Float32` membawa pola bit `f64`
dan dikirimkan ke metode `Float`:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (pengodean f64; f32 adalah 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, tidak dapat direpresentasikan di f32
print(f"{y}");                  // 16777217 (f32 sejati membulatkan ke 16777216)

let small: Float32 = 1e-40;     // subnormal sebagai f32
print(f"{small.is_normal()}");  // true (dievaluasi pada rentang f64)
```

Anotasi `Float32` diperiksa oleh sistem tipe, tetapi Tingkat 0
mempertahankan penyimpanan waktu jalan 64-bit. Setiap metode `Float32` yang jawabannya
bergantung pada lebar bit (`to_bits`, `from_bits`, `is_normal`,
`is_subnormal`, dan batas pembulatan) dievaluasi pada presisi 64-bit
di juru bahasa, sementara pemeriksaan yang invarian terhadap lebar (`is_finite`, `is_nan`)
sepakat pada kedua lebar tersebut.
:::

## Tipe kosong {#empty-type}

Tipe `!` tidak memiliki nilai. Ekspresi yang divergen dapat digunakan di mana saja
tipe hasil apa pun diharapkan; ini tidak menjadikan `!` sama dengan tipe tersebut.
Baik `()`, nilai `unknown`, maupun literal rekaman tidak dapat mengonstruksinya.
Alias mempertahankan aturan ini, sementara penulisan tipe nominal yang tidak terkait
tidak memberikan perilaku khusus apa pun.

`core.math.logic.Void` adalah alias dari `!`. Rekaman `Proof<P>` miliknya menyimpan
nilai aktual dari `P` sebagai saksinya; bilangan bulat sembarang tidak
membuktikan proposisi sembarang.

## Rekaman (tipe produk) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Literal rekaman:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

Sebuah literal rekaman harus menyebutkan **setiap** medan yang dideklarasikan tipe tersebut:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Aturan ini berlaku di mana pun literal rekaman muncul dan terlepas dari
bagaimana kepalanya ditulis — `Point { … }`, `Self { … }` di dalam blok
`implement`, pengikatan `let` beranotasi, atau ekspresi pengembalian
fungsi.

Pembaruan rekaman mengisi medan yang tersisa dari nilai dasar dan merupakan
satu-satunya bentuk yang boleh menyebutkan himpunan bagian dari medan:

```verum
let p2 = Point { x: 3.0, ..p };    // menyalin y dari p
```

### Visibilitas medan {#field-visibility}

Mengekspor suatu rekaman membiarkan medan yang tidak ditandai tetap privat bagi modul deklarasinya. Jadikan sebuah
medan `public` untuk mengizinkan akses langsung dari modul lain. Pabrik (factory) dan pengakses (accessor)
publik dapat menyediakan akses terkontrol sebagai gantinya. Contoh-contoh di atas menggunakan medan di dalam
modul deklarasinya masing-masing.

Membaca, menulis, atau menyebutkan medan dalam sebuah pola memerlukan akses ke medan tersebut.
Konstruksi memerlukan akses ke setiap medan, termasuk yang disuplai oleh `..base` atau
nilai bawaan. Anda dapat meneruskan atau meminjam nilai dari tipe bernama tersebut tanpa mengakses
medan-medan privatnya.

Mengonversi ke rekaman struktural tertutup tidak dapat mengekspos medan privat. Mengonversi
kembali ke tipe bernama memerlukan izin untuk mengonstruksinya, meskipun medan-medannya memiliki
nama dan tipe yang identik.

### Polimorfisme baris {#row-polymorphism}

Tipe rekaman dapat bersifat *ekstensibel* — tentukan medan yang diketahui dan biarkan
sisanya terbuka melalui variabel baris di akhir. Fungsi polimorfik baris bekerja
dengan rekaman apa pun yang memiliki setidaknya medan-medan yang tercantum:

```verum
// Menerima rekaman apa pun dengan medan `x: Int`, terlepas dari apa lagi
// yang dikandungnya. Variabel baris `r` menangkap medan yang tersisa.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r berunifikasi dengan { y: Int }
get_x(p3d);  // OK — r berunifikasi dengan { y: Int, z: Int }
```

Beberapa medan yang diketahui ditambah sebuah variabel baris:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Polimorfisme baris bersarang — setiap rekaman bagian dalam dapat membawa variabel barisnya
sendiri:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Rekaman tertutup — tanpa variabel baris — memerlukan kecocokan persis pada
himpunan medan; kode polimorfik baris dirancang agar jauh lebih
permisif. Perhatikan bahwa bentuk terbuka saat ini *diurai* (parsed) tanpa menegakkan
kendala keberadaan medan: rekaman yang kehilangan medan bernama tersebut belum
ditolak. Lihat **[Polimorfisme Baris](/id/docs/language/row-polymorphism)**
untuk status terkini.

## Tipe jumlah (varian) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Varian tanpa muatan (payload), dengan medan bernama, atau dengan muatan tupel
semuanya didukung dalam deklarasi yang sama.

Medan varian bernama memiliki visibilitasnya sendiri. Mengekspor tipe jumlah
tidak mengekspor medan privatnya. Di luar modul deklarasi,
konstruksi memerlukan akses ke setiap medan dalam muatan yang dipilih.
Pola dapat mengikat medan yang terlihat dan menghilangkan sisanya dengan `..`; secara eksplisit
menyebutkan medan privat ditolak bahkan dengan `_`. Impor yang diganti namanya dan
alias tipe mempertahankan visibilitas medan deklarasi aslinya.

Konstruktor bermuatan tupel menyalin nilai tak terbatas yang dibaca dari
tempat bernama atau dereferensi eksplisit. Variabel lokal afin atau linear mentransfer
kepemilikannya ke dalam muatan. Muatan referensi mempertahankan tipe referensinya
dan menunjuk ke nilai asli. Nilai yang baru dihitung menjadi
muatan secara langsung.

Keluaran asli (native) masih memiliki keterbatasan untuk muatan rekaman yang dikonstruksi
dari dereferensi eksplisit: dengan `Choice.Value(*borrowed)`, mutasi
rekaman asli di kemudian hari dapat mengubah muatan tersebut.

Konstruktor ditempatkan di ruang nama di bawah nama tipe:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Sebuah konstruktor mempertahankan tipe jumlah deklarasinya dan argumen tipenya. Sebagai
contoh, `Color.Red` bertipe `Color`; batas protokol diperiksa
terhadap tipe yang dideklarasikan tersebut. Mengonstruksi kasus yang dideklarasikan atau rekaman tupel
dapat mengalokasikan dan gagal, tetapi tidak memanggil callback pengguna atau mengakses
keadaan eksternal, sehingga diizinkan dalam `pure fn`. Pemanggilan yang menghitung
muatan mempertahankan properti komputasionalnya sendiri; membungkus
pemanggilan asinkron atau tidak murni di dalam konstruktor tidak membuat pemanggilan tersebut
menjadi murni. Fungsi yang membayangi nama konstruktor tetap mempertahankan kontrak
fungsi itu sendiri.

Deklarasi tipe jumlah yang berbeda tetap merupakan tipe yang berbeda meskipun kasus
dan muatannya kebetulan sama, atau ketika satu deklarasi berisi semua kasus dari
deklarasi lainnya. Konversikan di antara keduanya dengan mengonstruksi kasus tujuan secara
eksplisit. Sebuah [alias](#type-aliases) yang transparan mempertahankan deklarasi
aslinya; memeriksa kasus-kasusnya dengan pencocokan pola tidak mengubah
identitas tersebut.

## Tupel {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

Koma di akhir mengonstruksi tupel satu elemen baik pada nilai
`(42,)` maupun pada tipe `(Int,)`. Tanda kurung saja mengelompokkan
ekspresi atau tipe yang diapitnya.

Komponen tupel dapat menamai nilai yang digunakan untuk menentukan tipe komponen berikutnya. Dalam
`(key: Int, C.at(key))`, metode murni `C.at` memilih tipe dari
komponen kedua. Pasangan `p` memiliki `p.1: C.at(p.0)`. Mendestrukturisasi kedua
komponen bersama-sama mempertahankan hubungan tersebut. Mencampurkan komponen pertama
dari satu pasangan dengan komponen kedua dari pasangan lain memerlukan
bukti bahwa indeks keduanya sepakat.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Penulisan ke `p.0` atau peminjaman mutabel terhadapnya akan membatalkan `p.1`.
Ganti seluruh pasangan ketika muatan lamanya dapat dibuang. Sebuah
penyempurnaan mentah seperti `(key: Int, Int where |value| value == key)` menerima
diagnostik; gunakan keluarga tipe yang diperiksa untuk ketergantungan pada nilai
sebelumnya.

Memilih medan afin dari tupel yang baru dikembalikan akan mentransfer medan
tersebut dan menjatuhkan (drop) saudara-saudaranya. Sebagai contoh,
`let sender = oneshot<Int>().0;` mempertahankan pengirimnya; penerima yang dibuang
menutup saluran sebelum pernyataan berikutnya, dan pemanggilan
`sender.send(73)` kemudian mengembalikan `Result.Err(73)`.

Deklarasi seperti `type Position is (Int, Int);` memperkenalkan rekaman tupel
bernama. Konstruksikan dengan `Position(12, 5)`. Ekspresi
`(12, 5)` memiliki tipe anonim `(Int, Int)`. Kedua bentuk mendukung
pola posisional. Dalam pola seperti `(first, .., last)`, pengikatan terakhir
memilih medan terakhir yang dideklarasikan, termasuk saat produk tersebut
bersarang di dalam sebuah kasus jumlah.

## Larik dan irisan {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // larik berukuran tetap
let zeros: [Int; 10] = [0; 10];                // elemen berulang
let ys: &[Int]       = &xs[..];                // irisan (referensi pembawa panjang)
```

`[T; N]` adalah tipe **berukuran tetap**: `N` adalah bagian darinya, sehingga `xs.len()` adalah
konstanta waktu-kompilasi dan tidak dapat berubah di bawah suatu pengikatan.

Larik tetap dapat memanggil metode yang dideklarasikan pada irisan. Sebagai contoh,
`mac.finalize().to_list()` mengevaluasi intisari (digest) larik tetap satu kali dan
menyalin bita-bitanya ke dalam daftar. Penerima bersama dapat membaca larik
asli; metode irisan mutabel memerlukan larik yang dapat ditulis atau nilai larik
yang baru.

Parameter bertipe `[T; _]` membiarkan panjangnya tidak ditentukan sambil
mempertahankan tipe elemen `T`. Dengan `pairs: &[(Int, Bool); _]`, perulangan
`for pair in pairs` membaca sebuah `Int` dari `pair.0` dan sebuah `Bool` dari
`pair.1`.

Referensi ke sebuah larik **melepas ukurannya (unsizes) menjadi irisan**. Ketiga penulisan
di bawah menghasilkan referensi irisan pembawa panjang, sehingga fungsi yang menerima
`&[T]` menerima sebuah larik secara langsung:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // referensi polos — melepas ukuran menjadi panjang 5
total(&xs[..]);     // sub-irisan rentang penuh eksplisit — panjang 5
total(&xs[1..3]);   // jendela lebih sempit — panjang 2
```

Sebuah rentang pada larik, irisan, atau `List<T>` meminjam elemen-elemennya. Baik
`xs[1..3]` maupun `&xs[1..3]` menghasilkan `&[T]` bersama atas dua elemen yang
sama. Ketika `xs` dapat ditulis, `&mut xs[1..3]` mengizinkan pembaruan pada
elemen-elemen tersebut. Tampilan (view) meminjam penyimpanan pendukungnya selama masa hidupnya.

Menulis melalui irisan mutabel memperbarui larik pemanggil:

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys sekarang [0, 10, 20, 30]
```

### Mengembalikan larik sebagai daftar {#returning-an-array-as-a-list}

Untuk fungsi atau closure dengan hasil `List<T>` yang dideklarasikan, larik numerik
terkemas yang dikembalikan secara langsung dapat disalin ke dalam daftar baru. Pengembalian tersebut
mengalokasikan penyimpanan daftar dan menyalin setiap elemen, sehingga pemanggil dapat memperbesar
hasilnya dengan `push`. Larik kosong menghasilkan daftar kosong yang juga dapat
bertumbuh. Penyalinan memakan waktu sebanding dengan jumlah elemen.

Konversi ini menggunakan deklarasi `List` kanonis dan operasi konstruksinya yang
didukung. Tipe pengguna bernama sama, argumen generik yang cocok,
atau penanda `ArrayCoercible` saja tidak mengotorisasinya.

Dukungan ini mencakup `return` eksplisit dan ekspresi ekor untuk larik bita,
bilangan bulat, dan titik mengambang yang dikonstruksi secara lokal. Kompiler harus
dapat mengikuti konstruksi larik dan perpindahan nilai langsung hingga ke
pengembalian, termasuk melalui blok bersarang sederhana. Sebuah closure menggunakan tipe
hasil deklarasinya sendiri.

Konversi otomatis tidak ditetapkan untuk parameter larik sembarang,
hasil dari pemanggilan fungsi lain, atau nilai yang dipilih lintas cabang
dan perulangan. Anotasi tipe larik saja tidak menetapkan konversi
ini. Mengembalikan daftar yang sudah ada mempertahankan penyimpanan daftar; mendeklarasikan
tipe daftar pada argumen, medan rekaman, atau variabel lokal tidak
mengaktifkan konversi pengembalian yang sama di lokasi lain tersebut.

### Penyangga bita dan FFI {#byte-buffers-and-ffi}

Literal larik bita yang diberi tipe secara eksplisit membuat penyangga terkemas
yang berisi `N` bita bersebelahan. `[0; N]` yang tidak beranotasi menggunakan penyimpanan
daftar umum. Menganotasi nilai yang dikembalikan oleh pemanggilan sebagai `[Byte; N]` tidak
dengan sendirinya menyalin nilai tersebut ke dalam penyangga bita yang bersebelahan. Akses bita
mentah harus mengikuti
**[kontrak penyangga bita FFI](/id/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**
untuk konstruksi penyangga aktual dan backend target.

```verum
let mut buf: [Byte; 128] = [0; 128];   // terkemas, bersebelahan-ABI
let ptr = buf.as_ptr();                 // mengalamatkan buf[0], bukan header
```

Untuk penyangga terkemas di atas, `.as_ptr()` dan `.as_mut_ptr()` mengembalikan
alamat elemen pertama, baik dipanggil pada penyangga maupun pada
sub-irisan. Aritmetika pengindeksan berlaku: penunjuk dari `&buf[1..]` adalah
tepat satu bita melewati penunjuk dari `&buf[..]`.

## Tipe fungsi {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

**Tipe** fungsi mencakup:

- penanda `async` atau `pure` opsional,
- tipe parameter (secara opsional diberi nama untuk tanda tangan dependen),
- tipe pengembalian,
- klausa konteks `using [...]` opsional,
- kuantifikasi universal peringkat-2 untuk tipe peringkat lebih tinggi:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (pemanggil _tidak_
  memilih `R` — fungsi tersebut harus bekerja untuk setiap `R`).

Hasil dari `async fn(A) -> B` adalah `B`: memanggilnya tidak mengonstruksi
future implisit. Callable sinkron dapat memenuhi parameter callable
asinkron; kebalikannya mensyaratkan kontrak sinkron untuk
ditetapkan. Tidak satu pun anotasi menjanjikan kemurnian. `using [...]` menjelaskan
ketergantungan konteks waktu jalan, terpisah dari properti komputasional yang
diinferensikan. Batas galat bertipe merupakan bagian dari deklarasi fungsi;
`throws(E)` bukanlah sintaks tipe-callable.

## Alias tipe {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Alias bersifat transparan — kompiler memperlakukan `UserId` dan
`Int` tersempurna yang mendasarinya sebagai tipe yang sama untuk unifikasi.

Pemanggilan statis melalui alias tipe mempertahankan tipe parameter metode yang
dipilih dan properti komputasionalnya. Callback sinkron dapat
memanggil metode sinkron yang sama melalui salah satu penulisan. Konstruktor
muatan yang dijangkau melalui alias juga memeriksa komputasi dalam
argumennya.

Pabrik generik dapat mengembalikan rekaman yang menyimpan callback. Sebagai contoh,
`Rule<Int>.new(even)` dapat menyimpan fungsi bernama `even` dalam sebuah
`Rule<Int>`. Pabrik yang menyimpan argumen pinjaman juga membawa masa
hidupnya ke dalam rekaman yang dikembalikan.

Cakupan bahasa mencakup alias tingkat rendah `Epoch` (`Int`), `u32`
(`UInt32`), dan `RawPtr` (`*mut Int`). Parameter tipe yang dideklarasikan, deklarasi
tipe lokal, dan tipe yang dipasang secara eksplisit dapat membayangi nama-nama ini.
Deklarasi arsip berkualifikasi mempertahankan pemiliknya alih-alih menggantikan
alias bahasa melalui nama pendek yang cocok.

Representasi ABI VBC dari penunjuk mentah bersifat buram. Tata letaknya saja
tidak menetapkan kepemilikan atau saksi salin/destruksi bertipe. Metadata
medan sumber mempertahankan tipe semantik hanya ketika setiap komponen memiliki
representasi yang dideklarasikan; lihat
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

:::note{title="`is` tingkat atas vs `=` tipe terkait"}
Definisi tipe tingkat atas selalu menggunakan `is`, tidak pernah `=`. Bentuk `=`
dikhususkan untuk **pengikatan tipe-terkait di dalam blok `implement` dan
`protocol`** (misalnya, `type Item = WatchEvent<T>;` di dalam
`implement Iterator for Watch { … }`). Lihat
[Referensi tata bahasa — Definisi tipe](/id/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)
untuk aturan lengkapnya.
:::

## Tipe baru (newtype) {#newtypes}

Newtype adalah tipe nominal yang berbeda atas satu muatan tunggal:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` TIDAK dapat ditetapkan ke `Fahrenheit` tanpa konversi.
```

Newtype menggunakan representasi waktu jalan muatannya. Salinan nilai dan
pembersihan struktural mengikuti aturan kepemilikan yang dideklarasikan milik muatannya; muatan
afin atau linear tidak menjadi dapat disalin. Lihat
**[menyalin nilai yang dimiliki](/id/docs/language/references#copying-owned-values)**.

Destruksi bertipe saat ini menolak implementasi `Drop` eksplisit pada
newtype transparan alih-alih melewati destruktor yang dideklarasikan dengan
menjatuhkan muatannya saja secara diam-diam.

## Tipe unit {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Tipe unit bernama biasa memiliki ukuran dan stride nol serta perataan (alignment)
satu bita. Tipe unit generik memiliki tata letak yang sama untuk setiap argumen
tipe.

## Tipe eksistensial (buram) {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

Pemanggil melihat _suatu_ tipe yang mengimplementasikan `Iterator<Item = Int>` tanpa
tipe konkretnya bocor ke dalam tanda tangan.

## Objek dinamis (protokol) {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` adalah objek protokol polimorfik-waktu-jalan yang tidak berukuran tetap
(*unsized*), sehingga koleksi heterogen menyimpan pegangan pemilik berkotak
(`Heap<dyn P>`) atau referensi pinjaman (`&dyn P`) alih-alih nilai tanpa kotak.
`List<T>` dikonstruksi langsung dari literal larik `[a, b, c]` — tidak ada makro
koleksi yang dibutuhkan. Lihat **[Protokol](/id/docs/language/protocols)** untuk
mengetahui kapan harus lebih memilih batas generik statis dibanding `dyn`.

## Generik {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Batas ditulis dengan `:` dan digabungkan dengan `+`. Batas negatif
menggunakan `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Lihat **[Generik](/id/docs/language/generics)** untuk sintaks parameter-tipe
lengkap.

## Tipe penyempurnaan (pratinjau) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Dibahas di **[Tipe Penyempurnaan](/id/docs/language/refinement-types)**.

## Tipe dependen (pratinjau) {#dependent-types-preview}

```verum
// Tipe Sigma — vektor berindeks panjang
type SizedVec is n: Int, data: [Int; n];

// Konstruktor tipe jalur (HoTT kubikal): jalur dari `a` ke `b` di `A`
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Dibahas di **[Tipe Dependen](/id/docs/language/dependent-types)**.

## Klausa where {#where-clauses}

Penyempurnaan nilai juga dapat ditulis setelah klausa `where` ketika itu
terbaca lebih alami:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Tipe afin {#affine-types}

Tipe Verum biasa bersifat tak terbatas (salin-berdasarkan-nilai). Awali definisi
tipe dengan `affine` (paling banyak satu kali: hanya-pindah, boleh dijatuhkan) atau `linear`
(tepat satu kali: harus dikonsumsi secara eksplisit) saat memodelkan sumber daya
eksklusif:

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

Lihat **[Linearitas](/id/docs/language/linearity)** dan
**[Model Memori](/id/docs/language/memory-model)**.

## Tipe terbatas kapabilitas {#capability-restricted-types}

Tipe terbatas kapabilitas (`T with [...]`) mempersempit metode mana yang boleh
dipanggil pada suatu nilai pada waktu kompilasi:

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

Kosakata kapabilitas bawaan mencakup `Read`, `Write`, `ReadWrite`,
`Admin`, `Transaction`, `Network`, `FileSystem`, `Query`, `Execute`,
`Logging`, `Metrics`, `Config`, `Cache`, dan `Auth`, dan pengenal apa pun
dapat mendefinisikan kapabilitas kustom.

Atenuasi kapabilitas bersifat **menyempit secara monotonik**:
`Database with [Read, Write]` adalah subtipe dari `Database with [Read]`, sehingga
meneruskan pegangan (handle) yang lebih kaya di tempat yang mengharapkan himpunan yang lebih sempit berhasil
secara otomatis, sedangkan memperluas kapabilitas ditolak pada waktu
kompilasi. Tipe terbatas kapabilitas juga dapat disusun langsung dengan klausa `using [...]`
(misalnya, `using [Database with [Read], Logger]`).

Lihat **[Tipe Kapabilitas](/id/docs/language/capability-types)** untuk
aturan tingkat-tipe lengkap, dan
**[Internal CBGR → Bit kapabilitas](/id/docs/architecture/cbgr-internals#capability-bits)**
untuk topeng kapabilitas 8-bit waktu jalan yang dibawa pada referensi CBGR.
