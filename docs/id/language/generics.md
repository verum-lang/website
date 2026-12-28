---
sidebar_position: 7
title: Generik
description: "Parameter tipe, batasan (bounds), HKT, tipe eksistensial, anotasi kind, polimorfisme konteks, polimorfisme semesta (universe)."
locale: "id"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/id/docs/language/generics"
---

# Generik {#generics}

Generik di Verum memparameterisasi item berdasarkan **tipe**, **nilai waktu-kompilasi**,
**kind**, **konteks**, dan (jarang) **tingkat semesta** (*universe levels*). Halaman ini
membahas setiap bentuknya.

## Mulai cepat {#quick-start}

Parameterisasi sebuah rekaman (`BoxPair<A, B>`) dan fungsi berkendala (`max_of<T: Ord>`)
yang diselesaikan dengan monomorfisasi tanpa biaya:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Jenis parameter sekilas {#parameter-kinds-at-a-glance}

| Jenis parameter | Sintaks | Diselesaikan | Biaya runtime |
|---|---|---|---|
| **Tipe** | `<T: Ord>` | Dimonomorfisasi pada waktu kompilasi | 0 ns |
| **Nilai meta / konstan** | `<N: meta USize>` | Konstanta waktu kompilasi | 0 ns |
| **Higher-kinded (HKT)** | `<F<_>: Functor>` | Konstruktor tipe waktu kompilasi | 0 ns |
| **Polimorfisme konteks** | `<using C>` | Set DI yang diwariskan / disebarkan | 0–30 ns |
| **Fungsi polimorfik Rank-2** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | Dikuantifikasi di dalam tipe fungsi | Pengiriman di situs pemanggilan |
| **Tingkat semesta (*universe level*)** | `<universe u>` | Stratifikasi waktu kompilasi (bukti) | 0 ns (dihapus) |

## Parameter tipe {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Berdasarkan konvensi:

- `T`, `U`, `V` — tipe elemen serbaguna.
- `K`, `V` — kunci / nilai peta (*map*).
- `A`, `B`, `C` — komposisi ter-curry (*functor*, *transducer*).
- `E` — tipe galat (*error*).
- `F<_>`, `G<_>` — konstruktor tipe (HKT).
- `I` — iterator; `S` — aliran (*stream*).

Kompilator tidak memaksakan konvensi ini; pustaka standar
mengikutinya.

## Argumen tipe eksplisit {#explicit-type-arguments}

Tempatkan argumen tipe eksplisit tepat setelah nama fungsi. Sebuah pemanggilan juga dapat
menginferensikannya dari penerima (*receiver*), argumen nilai, atau tipe hasil yang diharapkan.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

Pada pemanggilan pertama, `<Int>` mengunci tipe operan. Pada pemanggilan kedua,
akhiran `_i16` menentukan `Int16` melalui negasi. Kedua nilai tersebut
masing-masing menempati delapan dan dua byte, sehingga `widths()` mengembalikan `10`.
Berikan argumen tipe eksplisit ketika kendala yang tersedia masih membiarkan sebuah
parameter belum ditentukan.

## Batasan {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Semantik:

- `T: Bound1 + Bound2` — irisan (keduanya harus berlaku).
- `T: !Bound` — batasan **negatif**. Tipe tersebut **tidak boleh** mengimplementasikan
  `Bound`.
- `T: Protocol<A, B>` — batasan terparameterisasi.
- `T: Protocol<Item = U>` — batasan dengan pengikatan tipe terasosiasi (*associated-type binding*).
- `F: fn(Float) -> Float` mensyaratkan objek yang dapat dipanggil (*callable*) yang menerima satu `Float`
  dan mengembalikan `Float`. Rutin diferensiasi numerik dapat menggunakan batasan ini
  untuk memanggil argumennya pada dua titik berdekatan. Kompilator memeriksa
  jumlah argumen, tipe parameter, dan tipe hasil di titik pemanggilan. Fungsi bernamai
  maupun closure yang menangkap nilai lokal sama-sama dapat memenuhi
  tanda tangan (*signature*) yang sama. Pemanggil memanggil salah satunya sebagai `f(x)`.

Batasan callable bersifat terarah: fungsi sinkron dapat memenuhi kelonggaran
pemanggilan asinkron, sedangkan fungsi asinkron tidak dapat memenuhi persyaratan
khusus-sinkron. Parameter callable bersarang diperiksa secara
kontravarian dan hasil callable secara kovarian; komponen lain mempertahankan
identitas tipe yang persis dan persyaratan konteksnya. Sebaliknya, `where F = fn(A)
-> B` adalah persamaan tipe yang persis, bukan kelonggaran callable. Baik pemeriksa sumber
maupun deklarasi arsip yang dipertahankan menjaga perbedaan ini.

Sebuah protokol dapat menempatkan batasan callable pada salah satu parameter tipenya sendiri.
Sebagai contoh, `Family<A, R: fn(A, A) -> Bool>` menerima
`fn(Int, Int) -> Bool` untuk `R` ketika `A` adalah `Int`. Implementasi dan
tipe protokol dinamis memeriksa batasan callable yang sama. Parameter kedua
bertipe `Bool`, hasil `Int`, atau callable asinkron akan gagal dalam contoh ini.
Implementasi generik dapat menyediakan batasan callable miliknya sendiri yang cocok.

### Batasan tipe terasosiasi {#associated-type-bounds}

Batasi tipe terasosiasi milik suatu protokol:

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Implementasi bersyarat {#conditional-implementations}

Implementasi itu sendiri dapat bersifat generik terhadap batasan:

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` mengimplementasikan `Display` **hanya jika** `T` juga mengimplementasikannya.

### Pengiriman per instansiasi {#per-instantiation-dispatch}

Ketika blok `implement` inheren mengunci satu atau lebih parameter tipe ke
tipe konkret, metode yang didefinisikan di sana **hanya** dapat dijangkau pada
instansiasi yang cocok. Beginilah `core.sys.mmio` memodelkan tipe bertanda-akses
seperti `MmioRegister<T, MODE>` (dan `VerifiedRegister<T, MODE>`):

```verum
// `read` only exists when MODE = ReadOnly / ReadWrite / WriteOneToClear.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` only exists when MODE = WriteOnly / ReadWrite / …
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly memiliki `read`
    status.write(0x0001);        // ✗ E400 pada pemeriksaan tipe — ReadOnly tidak memiliki `write`
}
```

Pencocokan menggunakan tipe penerima lengkap milik implementasi yang dipilih:

- Parameter implementasi diinferensikan dari penerima dan harus memenuhi
  batasan yang dideklarasikan. Kemunculan berulang dari satu parameter harus sepakat.
- Argumen konkret dan bersarang mempertahankan identitas deklarasinya, izin
  referensi, dan batasan callable-nya. Alias diselesaikan ke target deklarasinya.
- Argumen nilai mempertahankan jenis skalar dan domain yang dideklarasikan. Predikat
  penyempurnaan harus mendeskripsikan nilai-nilai yang diizinkan yang sama di kedua arah.
- Variabel inferensi titik pemanggilan biasa dapat diinferensikan. Parameter pemanggil yang
  terkuantifikasi secara universal mempertahankan identitasnya dan tidak dapat dispesialisasikan oleh
  kandidat implementasi.

Parameter metode diinferensikan dari pemanggilan metode tersebut secara independen dari
parameter penerima milik implementasi.

## Klausa `where` {#where-clauses}

Ketika batasan menjadi kompleks, pindahkan ke `where`:

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // batasan tipe terasosiasi
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Empat bentuk klausa dapat ditumpuk pada satu fungsi — dua di bawah `where`
(batasan / meta) dan dua klausa kontrak (kata kunci polos, ditambah
`where ensures` untuk paskakondisi):

- `where T: Bound` — kendala generik (setelah kata kunci `where`).
- `where meta <expr>` — predikat waktu-kompilasi pada generik.
- `requires <expr>` — klausa prakondisi. Polos, pada baris tanda tangannya
  sendiri; beberapa predikat dapat dipisahkan koma (`requires a, b`) atau
  ditulis dengan mengulangi kata kunci `requires`.
- `ensures <expr>` — klausa paskakondisi. Polos (`ensures p, q` atau klausa
  `ensures` berulang), atau ditulis dengan `where ensures <expr>` (item
  `ensures` dipisahkan koma).

`where requires` **tidak** dapat diurai — selalu tulis prakondisi dengan
kata kunci `requires` polos.

Lihat [language/functions](/id/docs/language/functions#contracts) dan
[verification → contracts](/id/docs/verification/contracts) untuk
tata bahasa lengkapnya.

## Parameter meta {#meta-parameters}

**Parameter meta** adalah nilai waktu-kompilasi yang berpartisipasi dalam identitas
tipe. Tulis `N: meta Int` untuk mendeklarasikan parameter nilai dengan pembawa `Int`.
Parameter tipe dan parameter nilai menempati posisi deklarasinya masing-masing;
suatu nilai tidak dapat menggantikan argumen tipe, atau tipe menggantikan argumen nilai.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Setiap pemanggilan menginstansiasi parameter fungsi itu sendiri. Pada `inferred_call`,
`Cell<7>` menentukan `N`; pada `forward`, hasilnya mempertahankan `M` milik pemanggil.
`Cell<1>` dan `Cell<2>` adalah tipe yang berbeda. Dua parameter yang dideklarasikan secara
independen tidak menjadi sama semata-mata karena keduanya memiliki pembawa `Int` atau
berbagi nama yang sama.

Array berukuran tetap dapat membawa parameter nilai pada panjangnya. Diberikan parameter
`bytes: &mut [Byte; N]`, pemanggil dengan array 12-byte dapat memberikan `<12>`
secara eksplisit atau membiarkan argumen menentukan `N`. Memberikan `<16>` untuk array
tersebut menghasilkan ketidakcocokan panjang.

### Domain nilai {#value-domains}

Suatu penyempurnaan membatasi nilai mana saja yang boleh diberikan:

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

Identitas dan domain adalah kewajiban yang terpisah:

- Konstanta harus memenuhi penyempurnaan yang dideklarasikan. `Extent<-1>` ditolak.
- Domain yang dideklarasikan dari argumen simbolik harus mengimplikasikan domain yang disyaratkan.
  Di sini `M > 0` dan `M >= 7` masing-masing menetapkan `M >= 0`. `M: meta Int`
  yang tidak dibatasi tidak dapat digunakan sebagai argumen untuk `Extent<M>`.
- Argumen fungsi eksplisit maupun terinferensi harus memenuhi domain yang sama.
  Inferensi tidak menggugurkan penyempurnaan. Alias mempertahankan kewajiban ini.

Domain meta sebaris (*inline*) dapat menamai parameternya secara eksplisit. Dalam
`N: meta USize {N > 0}`, `N`, `it`, dan `self` merujuk pada nilai yang sama.
Pengikatan tersebut tetap melekat pada deklarasinya melintasi impor, pemanggilan
fungsi, dan cakupan implementasi; pemanggil dapat menggunakan nama parameter yang
berbeda. Penyempurnaan yang diwarisi dari alias tipe tetap menyimpan pengikatan milik alias tersebut.
Pengikat penyempurnaan eksplisit hanya mengikat nama yang dideklarasikannya.

Pemeriksaan domain simbolik mendukung kombinasi boolean dari perbandingan antara
parameter bilangan bulat primitif dan literal bilangan bulat yang direpresentasikan secara persis dalam
jangkauan pembawanya. Predikat yang tidak dikenal
dan ekspresi yang tidak didukung ditolak; teks predikat yang identik
bukanlah sebuah bukti dengan sendirinya.

### Generik `const` {#const-generics}

Ejaan lawas `const N: Int` juga mendeklarasikan parameter nilai. Utamakan
`N: meta Int` dalam kode baru; `const` dipertahankan untuk deklarasi yang sudah ada.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Ekspresi `const` pada posisi generik {#const-expressions-in-generic-positions}

Aritmetika tertutup seperti `2 + 3` dievaluasi sebelum memeriksa argumen
nilai. Melewatkan parameter yang ada mempertahankan identitas parameter tersebut.
Aritmetika indeks simbolik umum tidak direpresentasikan: `Extent<N + 1>` dan
`Extent<N - 1>` ditolak, termasuk ketika hasilnya akan memenuhi
domain yang disyaratkan. Keduanya tidak dapat diam-diam diperlakukan sebagai `Extent<N>`.

Keluarga tipe terasosiasi juga mendukung parameter nilai (`meta Int`, `meta Bool`,
domain nilai dengan penyempurnaan, dan teleskop campuran tipe/nilai) dengan identitas
pembawa milik deklarasi serta pemeriksaan domain; lihat
**[Protokol → Tipe terkait generik (GAT)](/id/docs/language/protocols#generic-associated-types-gats)**.

### Batas waktu-jalan dan pustaka {#runtime-and-library-boundaries}

VBC (bytecode Verum) mempertahankan parameter nilai milik deklarasi melalui tanda tangan fungsi,
pemanggilan, dan serialisasi bytecode. Argumen eksplisit, inferensi dari argumen
nominal, dan penerusan dari fungsi generik lain menggunakan slot saksi (*witness*)
yang sama. Parameter lokal metode tetap terpisah dari parameter
penerimanya, termasuk ketika keduanya memiliki nama yang sama.

VBC menyimpan argumen nilai integral dalam slot bertanda 64-bit. Deklarasi
menyediakan tipe bilangan bulatnya. Oleh karena itu, dimensi `USize` yang diinferensikan mempertahankan
jangkauan tak-bertandanya ketika metode meneruskannya. Suatu nilai harus muat baik dalam tipe
yang dideklarasikan maupun slotnya. Sebagai contoh, `UInt8` dapat menampung 255, sedangkan nilai `UInt64`
di atas 9,223,372,036,854,775,807 melampaui slot tersebut.

Pemeriksa sumber saat ini menolak argumen eksplisit seperti `7_u8` dalam
pemanggilan bebas dengan `N: meta UInt8`. Inferensi dari penerima nominal berfungsi untuk
dimensi matriks `USize` positif.

Metadata pustaka harus mempertahankan parameter nilai dan domain deklarasinya.
Tipe waktu-jalan yang terhapus (*erased*) tidak dapat menetapkan jaminan tersebut. Bangun ulang pustaka
yang metadatanya kekurangan deklarasi sumber alih-alih mengandalkan nama parameter
terinferensi atau tipe pengganti tanpa batasan.

## Tipe ber-kind lebih tinggi (HKT) {#higher-kinded-types-hkt}

Konstruktor tipe — tipe yang menerima tipe — adalah warga kelas satu:

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` adalah konstruktor tipe ber-kind `Type -> Type`.
`F<A>` menerapkannya.

### Anotasi kind eksplisit {#explicit-kind-annotations}

Dua sintaksis yang setara:

```verum
// Bentuk placeholder:
type Functor<F<_>> is protocol { ... };

// Bentuk anotasi-kind:
type Functor<F: Type -> Type> is protocol { ... };
```

Kind yang lebih tinggi:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Tipe eksistensial {#existential-types}

Sembunyikan tipe konkret di balik batasan protokol:

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

Pemanggil melihat "*suatu* iterator `Int`" — mereka dapat mengiterasinya, tetapi
mereka tidak mengetahui tipe konkretnya. Tiga hal yang berkaitan tetapi berbeda:

- `some I: P` (posisi kembalian) — eksistensial itu sendiri: fungsi ini
  menyembunyikan satu tipe konkret di balik batasan `P`, dipilih oleh
  fungsi, buram (*opaque*) bagi pemanggil.
- Batasan generik biasa, `<T: P>` (posisi parameter) — pemanggil
  memilih tipe konkretnya; fungsi dimonomorfisasi per tipe,
  sama seperti [Pengiriman statis vs dinamis](/id/docs/language/protocols#static-vs-dynamic-dispatch).
  Parameter `<T: P>` eksplisit merupakan gaya idiomatik, sementara tata
  bahasa juga menerima tipe protokol statis yang ditulis `implement P`
  (atau alias kontekstual `impl P`).
- `dyn T` — polimorfisme waktu-jalan melalui vtable; kurang efisien tetapi
  koleksi heterogen dapat bekerja.

Alias tipe eksistensial:

```verum
type Plugin is some P: PluginInterface;
```

Lihat [language/types](/id/docs/language/types#existential-opaque-types).

## Fungsi tingkat-tipe {#type-level-functions}

Hitung tipe dari tipe pada waktu kompilasi:

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

Sisi kanan adalah ekspresi tipe yang menggunakan parameter; tidak ada
badan fungsi untuk dijalankan — kompilator mensubstitusikannya saat instansiasi.

## Parameter konteks {#context-parameters}

Suatu fungsi dapat mengabstraksikan konteks *mana* yang digunakannya:

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// Pemanggil menspesialisasikan:
forward<Kafka>(msg);
forward<Redis>(msg);
```

Polimorfisme konteks memungkinkan Anda menulis kombinator tingkat-tinggi yang
**merambatkan** konteks dari callback ke pemanggil:

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // pemanggil juga harus menyediakan C
{
    items.iter().map(f).collect()
}
```

## Polimorfisme tingkat-2 {#rank-2-polymorphism}

Medan bertipe `fn<R>(...)` menyimpan fungsi yang bekerja untuk setiap `R`.
Setiap pemanggilan menyediakan tipe akumulatornya sendiri. Medan tersebut dapat menyimpan
nilai tangkapan (*captured values*) yang sama di seluruh pemanggilan tersebut.

Fungsi tingkat-2 sinkron dapat dilewatkan berdasarkan nilai ke parameter yang
menerima `async fn<R>` dengan tipe argumen, hasil, dan persyaratan
konteks yang sama. Parameter yang dideklarasikan dengan `fn<R>` mensyaratkan fungsi sinkron.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Kedua pemanggilan mengonsumsi item bilangan bulat. Reducer pertama menjumlahkannya ke
akumulator bilangan bulat. Yang kedua memperbarui Boolean ketika suatu item sama dengan tujuh.
Menetapkan fungsi yang dispesialisasikan untuk akumulator bilangan bulat ke `step` akan gagal
karena medan tersebut juga menerima tipe akumulator lainnya.

Nama `R` berada dalam cakupan di dalam tipe fungsi medan tersebut. Saat membangun
medan, parameter closure `sink` mendapatkan tipenya dari deklarasi tersebut.

Dalam tanda tangan teorema dependen yang diperiksa di bawah `verum-source-pi-id/1`, tipe fungsi
tingkat-2 juga dapat mengkuantifikasi murni atas parameter meta dengan daftar
parameter nilai yang kosong—seperti `fn<i: meta X>() -> E(w(r(i)), w(i))`—tanpa memerlukan
parameter waktu-jalan boneka. Penerapan suku eksplisit (`law(j)`) menginstansiasi
parameter meta yang terikat dan mengelaborasi ke produk dependen yang sama seperti
`forall i: X. ...` di bawah pemutaran ulang bukti asli; lihat
[Profil Verifikasi Sistem Pengetahuan](/id/docs/verification/knowledge-systems#exact-verum-source-profile).

## Parameter masa hidup / wilayah {#lifetime-region-parameters}

Tata bahasa menerima masa hidup (*lifetime*) di mana pun parameter tipe dapat muncul,
sehingga kode ini dapat diurai:

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**Ini tidak membatasi apa pun.** Anotasi masa hidup diurai lalu
dibuang: `&'static Text` dan `&Text` diperiksa secara identik, dan
tanda tangan yang anotasinya saling bertentangan satu sama lain diterima
persis seperti yang anotasinya selaras. Keamanan referensi di Verum
berasal dari CBGR dan analisis pelolosan (*escape analysis*), yang membaca kodenya — bukan dari
anotasinya.

Tulis anotasi tersebut hanya sebagai dokumentasi, jika memang ditulis, dan jangan pernah sebagai klaim bahwa
kompilator akan memaksakannya kepada Anda. *Inferensi* wilayah adalah tempat jaminan itu
berada; lihat [Referensi](/id/docs/language/references).

## Polimorfisme semesta {#universe-polymorphism}

Semesta membedakan tipe dari semesta yang memuatnya. Parameter tingkat
eksplisit memerlukan pengaturan sistem tipe proyek:

```toml
[types]
universe_polymorphism = true
```

Fungsi bebas dapat mempertahankan semesta milik suatu nilai tingkat-tipe:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Ejaan alternatifnya mendeklarasikan jenis parameter tingkat yang sama:

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Setiap pemanggilan menginstansiasi `u` secara independen; pemeriksaan badan fungsi mempertahankannya
tetap kaku (*rigid*). Parameter tingkat bukanlah parameter tipe biasa maupun
nilai waktu-jalan. Batasan pembentukan semesta seperti `A: Type(u)` dan
tanda tangan tingkat-tinggi pembawa semesta tidak diterima. Untuk polimorfisme
nilai biasa, gunakan `fn identity<A>(value: A) -> A { value }`.

Lihat [semesta](/id/docs/language/universes) untuk hierarki, tanda tangan
yang diimpor, inferensi tingkat terperiksa, dan batasannya.

## Nilai bawaan pada parameter generik {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

Nilai bawaan digunakan ketika pemanggil menghilangkan argumen tipe (perhatikan bahwa
`core.collections.Map<K, V>` sendiri menerima dua parameter tipe dan menggunakan
`DefaultHasher`):

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H adalah DefaultHasher secara bawaan

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H secara eksplisit CustomHasher
```

Nilai bawaan di akhir dapat menggunakan argumen tipe sebelumnya. Misalnya, dengan `Packet<A, B = Boxed<A>, C = B>`, menulis `Packet<Int>` memberikan baik `B` maupun `C` tipe `Boxed<Int>`. Menulis `Packet<Int, Bool>` memberikan `C` tipe `Bool`.

Nilai bawaan seperti `V = S.Item` memilih `Item` melalui batasan protokol yang dideklarasikan pada `S`. Hal ini juga berlaku ketika tipe konkret mengimplementasikan protokol lain dengan tipe terasosiasi bernama `Item`.

## Koherensi dan aturan yatim piatu {#coherence-and-orphan-rules}

`implement P for T` bersifat koheren hanya jika *salah satu*:

- `T` didefinisikan di `cog` saat ini, *atau*
- `P` didefinisikan di `cog` saat ini.

Ini adalah **aturan yatim piatu** (*orphan rule*): aturan ini mencegah dua cog mengimplementasikan
protokol yang sama untuk tipe eksternal yang sama dengan cara yang tidak kompatibel.

Pelanggaran saat ini dilaporkan sebagai peringatan `[coherence]` alih-alih
ditolak — kode tetap dikompilasi dan berjalan. Lihat
[Protokol → Koherensi](/id/docs/language/protocols#coherence-orphan-rule)
untuk diagnostik dan apa yang harus ditulis sebagai gantinya.

Hierarki spesialisasi memungkinkan blok `implement` yang *lebih spesifik* menggantikan
yang *kurang spesifik*:

```verum
implement<T: Display> MyProto for T { ... }          // blok implement generik
@specialize
implement MyProto for Text { ... }                    // menang ketika T = Text
```

Lihat [language/protocols](/id/docs/language/protocols#specialisation).

## Jebakan unifikasi generik {#generic-unification-gotchas}

### `T: U` alih-alih `T = U` {#t-u-instead-of-t-u}

`T: U` adalah batasan (*T mengimplementasikan U*). `T = U` adalah kendala
kesamaan (*T adalah tipe yang sama dengan U*). Keduanya terlihat mirip tetapi melakukan
hal yang berbeda:

```verum
where T: Into<U>     // T dapat dikonversi ke U
where T = U          // T secara harfiah adalah U (restriktif)
```

### Varians {#variance}

Verum tidak mengekspos anotasi varians pada parameter tipe.
Subtipe antara `Container<T>` dan `Container<U>` mensyaratkan `T = U`
kecuali untuk beberapa tipe pustaka standar (`&T` kovarian dalam `T`,
`fn(T) -> U` kontravarian dalam `T` + kovarian dalam `U`). Hal ini menjaga
sistem tipe tetap sederhana; dengan biaya beberapa konversi yang seharusnya
Anda dapatkan secara gratis.

### Kedalaman inferensi tipe {#type-inference-depth}

Generik yang bersarang sangat dalam dapat membuat inferensi macet. Anotasikan tipe
perantara ketika solver mengeluh:

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## Lihat juga {#see-also}

- **[Tipe](/id/docs/language/types)** — tata bahasa tipe.
- **[Protokol](/id/docs/language/protocols)** — tipe terasosiasi, GAT.
- **[Tipe dependen](/id/docs/language/dependent-types)** — Σ / Π / path.
- **[Tipe kapabilitas](/id/docs/language/capability-types)** — `T with [...]`.
- **[Tipe penyempurnaan](/id/docs/language/refinement-types)** —
  penyempurnaan pada parameter.
