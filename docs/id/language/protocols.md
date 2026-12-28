---
sidebar_position: 6
title: Protokol
description: "Dokumentasi Verum: Protokol."
locale: "id"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/id/docs/language/protocols"
---

# Protokol {#protocols}

**Protokol** adalah mekanisme antarmuka Verum — sekumpulan tanda tangan
metode dan tipe terkait yang dapat diimplementasikan oleh suatu tipe.
Protokol merupakan jembatan antara polimorfisme statis yang Anda minta
dan pengiriman (*dispatch*) yang diatur oleh kompiler.

## Bentuk pengiriman (*dispatch*) sekilas {#dispatch-forms-at-a-glance}

| Bentuk | Sintaks | Pengiriman | Paling cocok untuk |
|---|---|---|---|
| **Batasan generik statis** | `fn f<T: Display>(x: &T)` | Dimonomorfisasi (0 ns) | Jalur panas, koleksi, abstraksi tanpa overhead |
| **Kembalian eksistensial** | `fn items() -> some I: Iterator<Item = Int>` | Tipe konkret statis tersembunyi di balik protokol | Mengembalikan adaptor iterator/future kompleks secara rapi |
| **Objek protokol dinamis** | `&dyn Widget`, `Heap<dyn Shape>` | Indireksi vtable | Koleksi heterogen, plugin, ekstensibilitas runtime |
| **Protokol konteks** | `context type Logger is protocol { ... }` | DI lokal-tugas (`using [Logger]` / `provide`) | Layanan yang dapat ditukar (DB, Clock, Logger, HTTP) lintas pohon pemanggilan |

## Mendefinisikan protokol {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` mendeklarasikan protokol.
- Tanda tangan metode menggunakan `fn name(...) -> ReturnType` tanpa badan.
- **Tipe terkait** (`type Item;`) memungkinkan implementasi menyediakan
  parameter tingkat tipe.
- `Self` merujuk pada tipe pengimplementasi; `Self.Item` pada tipe
  terkaitnya.

:::warning{title="protocol P { ... } saja bukan merupakan tata bahasa yang sah"}

Tata bahasa hanya mencapai `protocol` melalui definisi tipe, sehingga
`type P is protocol { ... };` adalah bentuk kanonisnya. Menulis

```verum
public protocol P {           // not the grammar
    fn f(&self) -> Int;
}
```

masih diterima oleh pengurai dan mungkin lolos pemeriksaan tipe di dalam
berkasnya sendiri, tetapi deklarasi `protocol` polos tidak diekspor
secara andal melintasi impor modul.

Selalu gunakan bentuk `type P is protocol { ... };`.

:::

## Mengimplementasikan {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

Ketika penerima konkret memiliki metode inheren yang berlaku, pemanggilan
seperti `g.reading()` memilih metode tersebut meskipun suatu protokol
mendefinisikan anggota dengan nama yang sama. Urutan kedua implementasi
tidak memengaruhi pemilihan tersebut. Dalam fungsi generik dengan
`T: Sample`, pemeriksa menggunakan tanda tangan yang dideklarasikan oleh
`Sample` untuk memeriksa pemanggilan pada `T`.

Implementasi konkret mempertahankan tipe jumlah yang dideklarasikan pada
parameter dan hasilnya. Metode instans dan metode terkaitnya dapat saling
bertukar nilai dari tipe jumlah yang sama. Dua deklarasi terpisah tetap
berbeda meskipun mencantumkan varian yang sama dengan tipe muatan yang
sama.

Beberapa protokol dapat mewarisi metode yang sama untuk penerima konkret.
Ketika keduanya merujuk pada satu deklarasi dan penerima memiliki satu
implementasi, implementasi tersebut menentukan ke mana referensi yang
dikembalikan menunjuk. Sebagai contoh, `ListIter<Int>.next()` dapat
menghasilkan referensi ke dalam daftar asli. Daftar tersebut harus tetap
hidup selama elemennya digunakan.

Pembersihan otomatis menggunakan implementasi deklarasi kanonis
`core.base.protocols.Drop`; pengaitan (*mount*) yang memenuhi syarat dan
yang diganti namanya mempertahankan identitas tersebut. Protokol tak
terkait bernama `Drop` atau metode inheren bernama `drop` tidak
mendaftarkan pembersihan otomatis.

## Pewarisan protokol {#protocol-inheritance}

Protokol dapat memperluas protokol lain:

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marker: types are trivially copyable. No new methods.
};
```

## Metode bawaan {#default-methods}

`PartialEq` mendeklarasikan metode perbandingan. `Eq` menambahkan kontrak refleksivitas.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Default methods — overridable in implementations.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

Metode dengan badan menyediakan nilai bawaan yang dapat ditimpa oleh
implementasi. Metode tanpa badan bersifat wajib. Implementasikan `eq` pada
`PartialEq` dan `cmp` pada `Ord`. Implementasi `Eq` juga harus memenuhi
`PartialEq`, dan implementasi `Ord` harus memenuhi `Eq`. Setiap kewajiban
induk diperiksa dengan argumen tipe dan pengikatan terkait yang
dideklarasikan.

Di dalam metode bawaan, `Self.number()` memanggil metode `number` tanpa
penerima yang disediakan oleh tipe pengimplementasi. Protokol dapat
mendeklarasikan metode itu sendiri atau mewarisinya dari induk. Pemanggilan
tersebut memeriksa argumen tipe yang diterapkan induk dan konteks `using`
apa pun yang diperlukan. Jika dua induk mendeklarasikan metode independen
dengan nama yang sama, pemanggilan tersebut bersifat ambigu.

Sebagai contoh, sebuah kunci bilangan bulat dapat menyediakan perbandingannya
lalu mendeklarasikan kesetaraan refleksif.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` menggunakan badan perbandingan bawaan. Menempatkan `eq` di dalam
implementasi penanda akan menghasilkan diagnostik implementasi `PartialEq`
yang hilang.

## Spesialisasi {#specialisation}

Implementasi generik dapat memiliki penimpaan yang lebih spesifik:

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // generic
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // memcpy fast path
        /* ... */
    }
}
```

Kompiler menjalankan fase koherensi pada setiap kompilasi, yang diatur
oleh `[protocols].coherence` di `Verum.toml` (`strict` secara bawaan,
dengan `lenient` dan `unchecked` tersedia). Fase ini memeriksa tiga aturan:

- **Tumpang tindih (*Overlap*)** — dua implementasi tidak boleh berlaku
  pada pasangan `(protocol, type)` yang sama tanpa `@specialize`. Di
  bawah mode bawaan `strict`, implementasi yang tumpang tindih ditolak
  dengan `error<E405>` (dan diturunkan menjadi peringatan di bawah `lenient`).
- **Keikutsertaan eksplisit (*Opt-in*)** — spesialisasi yang tumpang
  tindih harus menyertakan `@specialize`.
- **Aturan yatim (*Orphan rule*)** — suatu implementasi harus berada di
  tempat protokol atau tipenya didefinisikan (saat ini dilaporkan sebagai
  peringatan `[coherence]`; lihat [Koherensi (aturan yatim / orphan rule)](#coherence-orphan-rule)).

Yang **tidak** diperiksa adalah kesetaraan kontrak. Tidak ada yang
memverifikasi bahwa badan yang dispesialisasi memenuhi kontrak yang sama
dengan badan generiknya: penimpaan `@specialize` yang berperilaku berbeda
dari implementasi generik tetap diterima — menjaga keduanya tetap dapat
saling menggantikan adalah tanggung jawab Anda.

## Proyeksi tipe terkait — `Self.Item` {#associated-type-projections-self-item}

Tipe terkait merupakan milik protokol yang mendeklarasikannya. Dalam
contoh ini, `Samples` mendeklarasikan `Item`. Anaknya `Readable`
menggunakan tipe yang sama tersebut sebagai hasil dari `read`.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

Klausa `where` suatu metode menggunakan tipe terkait dari protokol yang
mendeklarasikannya. Jika baik `Supplier` maupun `Sibling` mendefinisikan
`Item` untuk satu tipe konkret, sebuah metode `Supplier` dengan
`where Self.Item: Enabled` memeriksa tipe yang dipilih oleh `Supplier`.
Aturan yang sama berlaku ketika protokol berasal dari modul yang diimpor.

Ketika implementasi mendeklarasikan `S: Source` dan `P: fn(&S.Item) -> Bool`,
batasan `Source` menentukan argumen bagi `P`. Untuk tipe dengan
`Source.Item = Int` dan `Alternate.Item = Bool`, predikat menerima `&Int`.
Kesetaraan tipe terkait dapat menyediakan tipe konkret `S` sebelum kompiler
memeriksa predikat tersebut.

Sebuah metode dapat mendestrukturisasi item yang bentuknya ditetapkan oleh
kesetaraan tipe terkait. Dengan `where Self.Piece = (Int, Int)`, metode
yang membaca `Self.Piece` dapat membongkarnya dengan
`let (left, right) = self.read();`. Dengan `where Self.Piece = Choice<Int>`,
metode dapat mencocokkan `Choice.Value(value)` dan `Choice.Empty`.
Visibilitas bidang mengikuti tipe jumlah yang dideklarasikan.

Metode bawaan dapat meneruskan itemnya ke fungsi generik berbatas. Untuk
fungsi yang dideklarasikan sebagai `fn identity<T: Mark>(value: T) -> T`,
baik `identity(value)` maupun `identity<Self.Item>(value)` menggunakan
batasan `Self.Item: Mark` milik metode tersebut.

Metode protokol dapat menggunakan tipe terkait sebagai argumen untuk
rekaman terkendala. Misalnya, `Pool` basis data mendeklarasikan
`type Conn: Connection`. Batasan tersebut memungkinkan metode `acquire`-nya
mengembalikan `PoolHandle<Self.Conn>` di dalam `Result`, karena
`PoolHandle<C>` mensyaratkan `C: Connection`.
[Protokol pool basis data](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

Untuk `Sample<T>`, implementasi `Samples` menetapkan `Item = T` kapan pun
`T: Sensor`. Batasan yang sama pada implementasi `Readable` memastikan
bahwa metode `read`-nya mengembalikan tipe yang disyaratkan. Menghapus
batasan tersebut membuat implementasi induk tidak terbukti.

Implementasi harus mempertahankan setiap tanda tangan metode yang berlaku,
termasuk tanda tangan yang diwarisi, setelah menyubstitusi argumen protokol
dan tipe terkaitnya. Memilih `Item = Bool` tidak dapat memenuhi metode
yang mengembalikan `Self.Item` dengan metode yang mengembalikan `Int`.
Kepemilikan penerima dan mode asinkron juga harus cocok. Nama generik
lokal metode boleh berbeda, tetapi implementasi tidak boleh mensyaratkan
batasan yang lebih kuat daripada yang harus disediakan oleh pemanggil
protokol. Hal ini memeriksa kesesuaian tipe; hukum perilaku tetap
memerlukan pembuktiannya sendiri.

Untuk penyempurnaan bilangan bulat, kesesuaian metode mensyaratkan tipe
dasar yang sama dan implikasi terperiksa di kedua arah. Mengulang
`Int{>=0}` dalam deklarasi terpisah mempertahankan domain; menggantinya
dengan `Int{>0}` tidak. Predikat di luar fragmen pembuktian yang didukung
memerlukan identitas bersama yang mapan, seperti alias yang sama yang
dideklarasikan; teks yang cocok saja tidak cukup. Lihat
[pemeriksaan implikasi otomatis](/id/docs/language/refinement-types#automatic-implication-checks)
untuk predikat yang didukung dan kasus penolakan.

Batasan pada tipe terkait menyediakan metodenya kepada pemanggil generik.
Jika `Source` mendeklarasikan `type Failure: Render;` dan
`issue(&self) -> Self.Failure`, pemanggil yang dibatasi oleh `S: Source`
dapat memanggil `sample.issue().status()` ketika `Render` mendeklarasikan
`status`. Implementasi yang dipilih adalah milik tipe kegagalan aktual.
Batasan `Source<Int>` yang diwarisi juga mempertahankan argumen `Int` dari
`Render<Int>`. Jika dua batasan mendeklarasikan metode yang sama,
pemanggilan tanpa kualifikasi bersifat ambigu.

### Generik lokal metode di bawah proyeksi {#method-local-generics-under-projection}

Metode protokol dapat memperkenalkan generiknya sendiri, yang berpadu
dengan tipe terkait protokol dalam tanda tangan yang sama:

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` berasal dari implementasi iterator. Setiap pemanggilan memilih
`U`. Pemeriksaan tanda tangan mempertahankan kedua cakupan. Penurunan VBC
masih menolak pemanggilan seperti `self.iter.rfold(init, f)` di `Rev.fold`
pustaka standar, di mana penerima diketahui melalui batasan protokol dan
metode yang dipilih memiliki parameter tipenya sendiri.

### Badan metode bawaan {#default-method-bodies}

Badan metode bawaan diperiksa terhadap permukaan proyeksi yang
dideklarasikannya, bukan penyempurnaan pengimplementasi di kemudian hari.
Badan bawaan yang mengembalikan `Maybe<Self.Item>` diperiksa tipenya
sekali saat deklarasi protokol dan diinstansiasi ulang per implementasi;
badan tersebut tidak dapat bergantung pada pilihan `Item` pengimplementasi
tertentu.

## Tipe terkait generik (GAT) {#generic-associated-types-gats}

Tipe terkait dapat menerima parameter tipe atau parameter nilai. GAT
diaktifkan secara bawaan (`[protocols].generic_associated_types = true` di
`Verum.toml`, yang mensyaratkan `associated_types = true`); proyek yang
menonaktifkan flag tersebut menolak deklarasi tipe terkait generik.
Protokol berikut memetakan setiap tipe masukan ke tipe keluaran.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

Implementasi harus mengikat tipe terkait dengan **jumlah parameter yang
sama** seperti yang dideklarasikan oleh protokol. Mengikat `type Out = Int`
terhadap deklarasi `type Out<T>` adalah galat kesesuaian (`E405`), yang
dilaporkan pada pengikatan tersebut.

Nilai bawaan tipe terkait dapat menyertakan penyempurnaan:
`type Size = Int{it > 0};` menempatkan predikat pada tipe bawaan. Batasan
yang mengikuti `:` menamai protokol; penyempurnaan skalar bukanlah
batasan protokol. Deklarasi terkait dapat menempatkan klausa `where`-nya
sebelum atau sesudah nilai bawaan, tetapi tidak di kedua posisi sekaligus.

### Batasan pada famili terkait {#bounds-on-associated-families}

Untuk famili yang diparameterkan oleh tipe biasa, pemeriksa sumber
memeriksa batasan protokol dan kesetaraan tipe terkait bagi setiap
argumen yang diterima. Deklarasi seperti `type Rows<R>: Stream<Item = R>;`
menjanjikan bahwa famili yang dipilih mengimplementasikan `Stream` dan
bahwa `Item`-nya tepat `R`. Suatu implementasi tidak dapat memenuhi janji
ini dengan aliran `Text` untuk `R` sembarang, atau dengan implementasi
bersyarat yang memerlukan asumsi `R: Row` yang tidak dideklarasikan.
Deklarasikan persyaratan tersebut pada famili protokol bila menjadi bagian
dari API. Suatu implementasi tidak dapat memperketat persyaratan tersebut
bahkan ketika famili tidak memiliki batasan hasil.

Parameter pemilik, parameter famili, dan parameter metode memiliki
cakupan terpisah. Batasan yang diwarisi dan nilai bawaan tipe terkait
diperiksa menggunakan cakupan deklarasinya. Implementasi yang mungkin
dispesialisasi harus mempertahankan kesetaraan tipe terkait yang
dijanjikan oleh famili. Bukti yang hilang, berkonflik, atau tidak didukung
menghasilkan diagnostik kesesuaian.

**Batas implementasi:** Famili dengan parameter tipe biasa mempertahankan
cakupan parameter penerima dan parameter lokal yang terpisah melalui
pemeriksaan sumber dan arsip VBC. Penerapan menyubstitusi parameter lokal
milik implementasi itu sendiri, termasuk parameter yang diganti namanya
atau dibayangi (*shadowed*), tanpa mengganti tipe tetap pada hasilnya.
Parameter penerima yang diurutkan ulang mempertahankan identitasnya.
Setiap penerapan memeriksa jumlah argumen dan domain yang dideklarasikan;
kondisi implementasi, termasuk kontrak yang dapat dipanggil, juga harus
berlaku. Famili yang diwarisi mempertahankan argumen aktual protokol yang
mendeklarasikannya.

Metadata arsip mempertahankan header implementasi serta parameter lokal
dan ekspresi hasil famili. Publikasi dan impor mengelaborasi tanda tangan
ini dalam modul yang mendeklarasikannya serta memeriksa kepemilikan
protokol dan penerima, domain yang dideklarasikan, dan batasan hasil. Bukti
deklarasi yang hilang atau tidak konsisten ditolak. Pemeriksaan ini
memvalidasi tanda tangan dan penerapan tipe; kesepadanan implementasi
runtime memerlukan verifikasi terpisah.

Parameter nilai seperti `type Cell<N: meta Int{>= 0}>;` mengindeks hasil
berdasarkan bilangan bulat nonnegatif tertentu. Jika implementasi
mendefinisikan `Cell<M>` sebagai `Indexed<M>`, maka `Owner.Cell<3>`
bertipe `Indexed<3>`. Pemanggil yang meminta `Indexed<4>` menerima
ketidakcocokan tipe. Aturan yang sama berlaku untuk indeks simbolik dan
parameter Boolean yang dideklarasikan dengan `meta Bool`. Implementasi
harus menerima setiap nilai dalam domain yang dideklarasikan oleh
protokol. Kompiler memeriksa aturan-aturan ini saat menerbitkan pustaka
dan saat menyelesaikan penerapan dari arsipnya.

Parameter famili bertingkat tinggi (*higher-kinded*) dan parameter
masa hidup (*lifetime*) tetap tidak didukung. Penerapan famili yang
dikualifikasikan protokol secara eksplisit dan penyempurnaan hasil terkait
tanpa bukti terperiksa ditolak. Rujukan ke famili yang diwarisi melalui
`Self` di dalam deklarasi protokol itu sendiri belum sepenuhnya didukung.

### Masa hidup (lifetime) tidak memparameterkan GAT {#lifetimes-do-not-parameterise-a-gat}

Pengurai menerima `type Item<'a>`, tetapi pemeriksaan sumber menolak
parameter famili terkait tersebut dengan `E405`. Bentuk tersebut bukan
daftar parameter kosong dan tidak menyediakan kuantifikasi masa hidup
bergaya Rust. Gunakan parameter tipe untuk famili yang hasilnya bervariasi
mengikuti tipe.

## Pengiriman statis vs dinamis {#static-vs-dynamic-dispatch}

Dengan penerima konkret, pemanggilan generik mempertahankan tipe
penerima tersebut. Objek `dyn` memungkinkan pemanggil memilih di antara
berbagai tipe penerima saat runtime. Kesetaraan tipe terkait menjaga
tanda tangan metode tetap terlihat melintasi batas tersebut.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` memeriksa pemanggilan menggunakan batasan pada `R`. Pada
`read_dynamic`, pemanggil mengetahui bahwa `read()` mengembalikan `Int`
dan objek tersebut memilih metode pengimplementasinya. Implementasi
dengan `Item = Bool` tidak dapat diteruskan ke salah satu fungsi tersebut.

Ketika suatu metode mengembalikan `Self.Item`, ikat `Item` secara eksplisit
pada objek. Hal ini juga berlaku ketika hasilnya berisi proyeksi tersebut
di dalam tupel atau tipe lain. Nilai bawaan tipe terkait menyediakan
pilihan bagi pengimplementasi, yang dapat menimpanya. Metode yang
mengembalikan tipe penerima `Self` itu sendiri memerlukan penerima konkret.

Referensi objek mempertahankan bukti protokol yang dideklarasikannya pada
pemanggilan generik. Penerima bertipe `&dyn Reading<Item = Int>` juga
dapat diteruskan ke `read_static`. Bukti tersebut mencakup protokol
pendefinisi, kesetaraan terkait yang tepat, serta batasan yang diwarisi
dengan argumen yang dideklarasikannya. Kompiler mempertahankan persyaratan
ini saat memuat pustaka yang dikompilasi.

Argumen protokol posisional dalam anotasi objek, seperti `dyn Policy<Int>`,
saat ini menghasilkan `E405`. Kesetaraan tipe terkait bernama, seperti
`dyn Reading<Item = Int>`, mendeskripsikan kontrak tipe terkait yang
didukung.

Penurunan VBC mempertahankan penerapan protokol yang lengkap saat
menyelesaikan penerima melalui implementasi `Deref` yang dideklarasikan
atau sebuah alias. `Self` tersembunyi milik objek tetap bercakupan pada
objek tersebut; ia tidak dapat menjadi parameter generik pemanggil.
Keterbatasan frontend di atas tetap berlaku. Pembukaan eksistensial umum
dan hasil tipe terkait sembarang memerlukan saksi deklarasi yang didukung
masing-masing.

Muatan dinamis pemilik (*owning dynamic payloads*) memerlukan deskriptor
sumber daya runtime yang konkret. Interpreter menolak saksi deklarasi yang
hilang atau tidak terselesaikan dengan
`generic ownership requires a resolved declaration witness`. Batasan
protokol mendeskripsikan operasi yang tersedia; batasan tersebut tidak
menetapkan tata letak alokasi atau rencana destruksi. Pembawa yang
melingkupinya harus mempertahankan kontrak sumber dayanya sendiri yang
dideklarasikan. Pemanggilan metode objek pinjaman, termasuk metode yang
mengembalikan tipe terkait berbatas, dieksekusi melalui VBC dan
mempertahankan kontraknya setelah serialisasi.

Sebuah `Heap<dyn P>` pemilik mempertahankan tipe konkret yang digunakan
oleh `Heap.new`. Ketika pemilik keluar dari cakupan, interpreter dan kode
asli menjalankan destruktor untuk nilai konkret tersebut, termasuk
bidang-bidang yang dimilikinya. Meneruskan heap ke fungsi lain mentransfer
pemilik yang sama.

### Referensi dinamis mutabel {#mutable-dynamic-references}

Referensi dinamis mutabel langsung mendukung metode yang dideklarasikan
dengan `&mut self`. Implementasi yang dipilih beroperasi pada penyimpanan
penerima konkret. Metode seperti `fn measure(&mut self, q: &Quota) -> Int64`
dapat memperbarui penerima dan membaca `q.amount` dari rekaman yang
disediakan oleh setiap pemanggilan. Referensi objek mutabel juga dapat
diteruskan ke parameter generik `&mut T` yang batasannya mendeklarasikan
metode-metode yang dipanggil.

Referensi mutabel ke wadah nominal mempertahankan argumen tipe tepatnya.
Untuk rekaman `type Carrier<T> is { value: T };`, sebuah
`&mut Carrier<Counter>` tidak dapat menjadi `&mut Carrier<dyn Reading<Item = Int>>`.
Referensi semacam itu akan memungkinkan penggantian `Counter` yang
tersimpan dengan implementasi yang berbeda. Alias, konversi eksplisit
(*cast*), dan konversi nilai-fungsi mempertahankan aturan ini. Aturan ini
berlaku untuk tingkat referensi terkelola, terperiksa, dan tak aman.

Penyalinan nilai utuh melalui referensi terhapus (*erased reference*)
masih memiliki keterbatasan pemeriksaan penyimpanan yang belum
terselesaikan. Fungsi generik yang menugaskan `*destination = *source`
dapat menerima penerima yang terhapus secara independen yang tipe
konkretnya berbeda. Pemeriksaan pengiriman metode dan invariansi wadah
tidak menjamin kebenaran operasi tersebut. Pertahankan tipe titik-tuju
(*pointee*) konkret saat menyalin atau mengganti nilai utuh melalui
sebuah referensi.

## Batasan negatif {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

Dibaca "`T` harus `Send` tetapi _tidak_ boleh `Sync`." Berguna untuk API
pemilik-tunggal-per-utas.

## Protokol konteks {#context-protocols}

Sebuah protokol dapat dideklarasikan sebagai konteks:

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

Protokol konteks dapat **diperlukan** oleh fungsi (`using [Logger]`)
sekaligus **diimplementasikan** oleh tipe yang berfungsi sebagai backend
pencatat (*logger*). Lihat **[Sistem konteks](/id/docs/language/context-system)**.

## Koherensi (aturan yatim / orphan rule) {#coherence-orphan-rule}

Implementasi `implement P for T` bersifat koheren hanya jika salah satu
dari kondisi berikut terpenuhi:
- Cog yang menyediakan implementasi tersebut mendefinisikan protokol `P`, atau
- Cog yang menyediakan implementasi tersebut mendefinisikan tipe `T`.

Dua cog yang sama-sama menyediakan `implement P for T` membuat pemanggilan
di hilir menjadi ambigu, dan itulah yang dicegah oleh aturan ini.

Implementasi yang tumpang tindih dari protokol yang sama untuk tipe
konkret yang sama tanpa `@specialize` ditolak dengan `error<E405>` di
bawah mode bawaan `strict`. Implementasi yatim yang tidak tumpang tindih
saat ini mengeluarkan peringatan `[coherence]` yang menyebut cog-cog yang
terlibat dan menyarankan pembungkus *newtype*:

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Tulislah kode seolah-olah aturan yatim diberlakukan secara ketat —
pembungkus *newtype* adalah bentuk yang portabel.

## Protokol penanda {#marker-protocols}

Protokol tanpa metode yang mengomunikasikan suatu fakta kepada pemeriksa
tipe. Dari `core/base/protocols.vr`:

```verum
type Send  is protocol {};                  // safe to move across threads
type Sync  is protocol {};                  // safe to share across threads
type Copy  is protocol extends Clone {};    // trivial copy semantics
type Sized is protocol {};                  // statically sized
type Unpin is protocol {};                  // can be moved while pinned
```

Kompiler menurunkan protokol ini secara otomatis di mana ia dapat
membuktikannya; Anda dapat menolaknya dengan `!Send`, `!Sync`, dan
seterusnya.
