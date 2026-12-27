---
sidebar_position: 8
title: Fungsi
description: "Dokumentasi Verum: Fungsi."
locale: "id"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/id/docs/language/functions"
---

# Fungsi {#functions}

## Mulai cepat {#quick-start}

Gabungkan `pure fn`, parameter fungsi tingkat tinggi (`fn(Int) -> Int`), dan
pembaruan parameter `&mut` dalam satu contoh yang dapat dijalankan:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Anatomi {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

Dari luar ke dalam:

- `public` — visibilitas; `pub` juga diterima.
- `async` — mengizinkan operasi asinkron; pemanggilan berjalan secara langsung (*eager*) dan mengembalikan hasil yang dideklarasikannya.
- `fn` — deklarasi fungsi.
- `callback: async fn(&mut Int) -> Int` — parameter callable dengan kontrak asinkron eksplisit.
- `counter: &mut Int` — parameter referensi yang dapat diubah (*mutable reference*).
- `-> Int` — tipe hasil, tanpa pembungkus *future* implisit.
- `{ ... }` — badan fungsi; ekspresi terakhirnya menyediakan hasil.

Parameter generik, kebutuhan konteks `using [...]`, batas kesalahan bertipe,
serta prakondisi atau pascakondisi adalah komponen tanda tangan (*signature*) yang terpisah. Konteks
menyediakan dependensi waktu eksekusi; properti komputasional mendeskripsikan operasi
yang disimpulkan dari badan fungsi. Anotasi callable tidak menetapkan kemurnian.
Lihat [injeksi konteks](./context-system.md),
[penanganan kesalahan](./error-handling.md), dan
[asinkron dan konkurensi](./async-concurrency.md).

## Pengubah fungsi {#function-modifiers}

Visibilitas mendahului pengubah fungsi (`visibility` dan `function_modifiers`
merupakan produksi terpisah dalam `verum.ebnf`). Bentuk visibilitas meliputi
`public` (atau singkatan `pub`), `public(cog)`, `public(super)`, `public(in path)`,
`internal` (saat ini dibatasi pada modul yang mendefinisikannya), `protected`, dan
`private` (bawaan jika dihilangkan).

Urutan penting untuk `function_modifiers`:

| Pengubah | Arti | Implikasi |
|----------|------|-----------|
| `pure` | meminta pemeriksaan properti komputasional yang disimpulkan | tanpa perluasan klausa konteks; lihat batasan di bawah |
| `meta` / `meta(N)` | dapat dieksekusi pada waktu kompilasi di tahap N | `pure`; hanya boleh `using` konteks meta |
| `async` | dieksekusi secara *eager* dan mengembalikan hasil yang dideklarasikan | gunakan `spawn` untuk tugas terpisah; *future* eksplisit memiliki kontrak *polling*-nya sendiri |
| `cofix` | titik tetap koinduktif (*corecursive*) | harus memenuhi pemeriksaan produktivitas |
| `unsafe` | dapat melakukan operasi yang tidak diperiksa | pemanggil memerlukan blok `unsafe { ... }` |

Pengubah dan kebutuhan konteks menyatakan kontrak yang berbeda. Secara khusus,
`async` tidak meminta kemurnian, dan `using [...]` mendeklarasikan dependensi waktu eksekusi
alih-alih sekumpulan properti komputasional.

### Templat urutan tanda tangan {#signature-order-template}

Setiap tanda tangan fungsi Verum mengikuti satu urutan klausa kanonik (`grammar/verum.ebnf`):

```verum
@verify(formal)                                 // 1. atribut
public                                          // 2. visibilitas (public | pub | public(cog) | ...)
pure async unsafe                               // 3. pengubah (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. konteks DI runtime
    where T: Display                            // 6. batas generik
    requires items.len() > 0                    // 7. prakondisi
    ensures result >= 0                         // 8. pascakondisi
{
    items.len()
}
```

### Kemurnian dan properti komputasional {#purity-and-computational-properties}

`pure fn` memeriksa kebutuhan komputasional dari badannya dan
callable yang dipanggilnya. Aturan propertinya mengecualikan `IO`, `Async`, `Mutates`,
`ReadsExternal`, `WritesExternal`, `FFI`, dan `Spawns`. Aturan tersebut mengizinkan
`Fallible`, `Divergent`, dan `Allocates`: kemurnian tidak menetapkan
penghentian (*termination*) atau kebebasan dari kegagalan. Varian properti khusus sumber daya
tidak semuanya tercakup oleh aturan pengecualian ini; lihat
[implementasi kebutuhan properti](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

Fungsi murni dapat memperbarui field dari rekaman yang dimilikinya. Menetapkan nilai ke
field yang sama melalui referensi yang dapat diubah akan mengubah rekaman milik pemanggil dan
menyumbangkan `Mutates`. Akses field implisit melalui `DerefMut` mengikuti
aturan yang sama. Membaca field mempertahankan batasan murni.

Ekspresi argumen bawaan dan klausa `requires`/`ensures` juga menyumbang
pada batasan fungsi yang diperiksa. Operasi yang tidak diketahui dalam ekspresi-ekspresi ini tetap
tidak diketahui melalui pembungkus penerusan (*forwarding wrapper*).

Fungsi rekursif dapat memenuhi kebutuhan callback sinkron ketika
kompilator dapat mengikuti setiap pemanggilan yang terjangkau dan menyingkirkan penangguhan (*suspension*). Hal ini juga
berlaku untuk fungsi yang saling rekursif di modul yang berbeda. Pemanggilan asinkron atau
yang belum terselesaikan yang dapat dijangkau membuat batasan tetap terbuka. Fungsi rekursif sinkron
tetap dapat berjalan tanpa batas waktu.

Kebutuhan pemanggilan berasal dari tipe callable yang dipilih. Jejak badan yang diketahui
atau pembatasan yang dideklarasikan dapat menetapkan properti yang disyaratkan;
informasi yang hilang tidak dapat menetapkan kemurnian. Secara khusus, baik
`fn(A) -> B` maupun `async fn(A) -> B` saja tidak menjanjikan callback yang murni.

Parameter bertipe `pure fn(A) -> B` memerlukan callback sinkron
yang operasinya memenuhi batasan murni. Batasan yang sama berlaku untuk
callback terkuantifikasi lokal seperti `pure fn<T>(T) -> T`.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Memanggil fungsi murni yang dipinjam memeriksa pemanggilannya. Mengambil kepemilikan
juga mengharuskan memperhitungkan pembersihan tangkapannya (*captures*). Dalam indeks tipe,
callback murni bebas-konteks yang diterapkan pada masukan stabil mempertahankan identitas
callback dan urutan argumennya. Sebagai contoh, diberikan
`p: C.at(f(x))`, mengembalikan `p` sebagai `C.at(g(x))` memerlukan bukti bahwa
nilai indeksnya selaras.

Sebuah closure atau fungsi bernama dapat memenuhi parameter callback sinkron
ketika metode sumber konkretnya memanggil operasi sinkron lainnya. Ketika
badan beriterasi atas nilai yang dimiliki, pemeriksa mengikuti metode
`into_iter` dan `next` yang dipilih serta memeriksa pembersihan kursor dan
elemen-elemennya. Fungsi atau closure melepaskan parameter berdasarkan nilai yang masih dimilikinya
ketika kembali. Mengembalikan seluruh parameter memindahkan kepemilikan ke pemanggil.
Sebuah callback dapat meneruskan satu-satunya field dari dua rekaman afin ke fungsi sinkron.
Sebagai contoh, dalam `sink(left.take(), right.take())`, setiap `take`
mengonsumsi rekamannya dan mengembalikan field-nya. Jika sebuah rekaman memiliki destruktornya sendiri
atau pengembalian lebih awal membuatnya tidak terkonsumsi, pembersihannya tetap dihitung dalam
batasan callback tersebut.
Konstruktor rekaman yang menyimpan salinan callback menjaga tangkapannya tetap hidup
di dalam rekaman yang dikembalikan. Rekaman masukan dengan `Drop`-nya sendiri tetap dapat menjalankan
destruktor tersebut ketika salinan aslinya keluar dari lingkup. Operasi yang tidak diketahui di salah satu
jalur ini membuat batasan callback tetap terbuka.
Sebagai contoh, sebuah callback dapat mengurai `Text` dengan `parse_int()`, mengubah
nilai keberhasilan dengan `Result.map`, dan mengubah kesalahan dengan
`Result.map_err`. Kedua transformasi tersebut harus memenuhi tipe
callback sinkron yang dideklarasikannya. Meneruskan transformasi asinkron akan gagal
pada pemanggilan yang membutuhkannya.

Aturan yang sama berlaku untuk `@intrinsic(...)`: memeriksa operannya tidak
menetapkan properti komputasional operasi tersebut. Tanpa kontrak operasi yang diketahui,
pemeriksa mempertahankan jejak tak terbatas (*unrestricted footprint*) dan menolak menggunakannya
sebagai bukti kemurnian. Operasi yang diturunkan ke konstanta memperoleh kontrak murninya
dari registri VBC (bytecode Verum) kanonik; hal ini tidak memberikan kemurnian pada
operasi waktu eksekusi atau argumennya. Penjumlahan, pengurangan,
perkalian, dan pembagian bertanda skalar yang diperiksa (*checked*) memiliki batasan konstruksi nilai: operasi tersebut dapat
mengalokasikan hasil `Maybe`-nya dan gagal mengalokasikan, tetapi tidak memanggil kode pengguna atau
mengakses keadaan eksternal. Luapan (*overflow*) aritmetika direpresentasikan oleh `Maybe.None`.
Batasan ini juga berlaku untuk konstruktor data terpilih, terlepas dari
kebutuhan argumennya. Pernyataan yang dikecualikan oleh predikat `@cfg` target
kompilasi tidak menyumbangkan properti apa pun.

Deklarasi intrinsik tanpa badan hanya mewarisi batasan yang ditetapkan oleh
penurunan VBC yang dipilihnya, termasuk melalui alias yang diimpor. Anotasi intrinsik
pada badan sumber tidak menggantikan pemeriksaan badan tersebut. Batasan sinkron
mengecualikan penangguhan; hal ini tidak menetapkan kemurnian atau menghapus
kebutuhan ekspresi argumen. Operasi yang tidak terklasifikasi tetap tidak terbatas.

Panjang byte dan tampilan byte `Text`, panjang irisan, serta tampilan pointer irisan/larik
bawaan memiliki batasan konstruksi nilai. Mereka membaca masukan yang diberikan dan dapat
mengalokasikan atau gagal; komputasi operannya mempertahankan kebutuhannya sendiri.

Pembungkus khusus-referensi dapat mempertahankan batasan intrinsik sebelum badan penuhnya
diperiksa ketika ia meneruskan parameter yang dideklarasikan secara langsung ke operasi
yang dipilih tersebut. Parameter generik harus milik deklarasi, tipe argumen
harus cocok secara persis, dan konversi skalar apa pun harus lulus pemeriksaan cast
biasa. Kerja ekstra yang dapat dieksekusi, masukan tersembunyi, atau konversi yang tidak terbukti tidak
mewarisi bukti ini.

Setelah badan metode diperiksa, batasan yang disimpulkannya tetap melekat pada
metode tersebut untuk pemanggilan langsung maupun penggunaan sebagai nilai fungsi. Metode lain dengan
nama yang sama tidak dapat menyediakan bukti tersebut.

Ketika field rekaman dan metode instans memiliki nama yang sama, ekspresi anggota
membaca field tersebut. Jika tidak, metode terpilih seperti
`counter.read` mempertahankan tipe penerima konkretnya ketika menjadi callable.
Parameter biasa, hasil, dan batasan `async`-nya tetap berlaku. Sebagai contoh,
metode `async fn read(&self, n: Int) -> Int` dapat disimpan sebagai
`async fn(Int) -> Int`. Konsumen yang mensyaratkan `fn(Int) -> Int` akan menolaknya.
Tanda tangan `pure fn` yang diimpor menyediakan batasan sinkron bahkan ketika
badan implementasinya tidak tersedia.

Informasi properti yang disimpulkan bisa jadi tidak tersedia untuk pemanggilan maju (*forward calls*) dan
deklarasi yang diimpor. Pemanggilan tanpa bukti yang cukup oleh karenanya dapat ditolak
di dalam fungsi murni bahkan ketika implementasinya murni. Tidak ada
jaminan umum mengenai inferensi properti yang tidak bergantung pada urutan deklarasi ataupun
pengangkutan properti secara penuh melalui pustaka terkompilasi.

Kebutuhan konteks bersifat terpisah. `using [C]` mendeklarasikan dependensi waktu eksekusi
dan tidak diperbolehkan dalam fungsi murni. `using [!C]` bukanlah anotasi kemurnian,
dan pengecualian penggunaan konteks dari
badan tidak sepenuhnya ditegakkan. Properti komputasional seperti IO bukanlah
deklarasi konteks yang tersedia secara implisit. Lihat
[injeksi konteks](./context-system.md) untuk pemeriksaan konteks yang didukung.

## Parameter {#parameters}

Pola parameter, bukan sekadar nama:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

Parameter penerima (*receiver*) menggunakan bentuk khusus:

```verum
fn method(&self) { ... }               // pinjaman tak dapat diubah
fn mutate(&mut self) { ... }           // pinjaman dapat diubah
fn consume(self) { ... }               // berdasarkan nilai
fn read_checked(&checked self) { ... } // pinjaman yang terbukti aman
```


Pada fungsi sinkron yang aman, `@noescape` pada parameter `&T` atau `&mut T` bernama
membatasi pinjaman hanya pada pemanggilan tersebut. Implementasinya dapat membaca
referennya dan dapat memodifikasinya melalui referensi yang dapat diubah. Mengembalikan
pinjaman tersebut, menyimpannya dalam objek yang bertahan hidup, atau menangkapnya dalam closure yang dikembalikan
adalah kesalahan masa hidup (*lifetime error*). Referensi yang sudah tersimpan di dalam
referen mempertahankan masa hidupnya sendiri ketika disalin.

Closure `move` dapat memiliki sebuah rekaman dan meneruskannya ke fungsi berlingkup (*scoped*) pada setiap
pemanggilan. Jika fungsi tersebut menyalin referensi bersama dari rekaman ke dalam
hasilnya, hasil tersebut meminjam referen aslinya. Referensi ke
field milik tangkapan itu sendiri tetap berada di dalam pemanggilan.

Atribut yang sama pada `&self` atau `&mut self` membatasi lingkup pinjaman penerima
pada pemanggilan tersebut. Sebuah metode dapat mengembalikan referensi yang sebelumnya tersimpan di dalam penerima
ketika referennya hidup cukup lama. Meminjam penyimpanan milik penerima sendiri dan
mengembalikan pinjaman tersebut adalah kesalahan masa hidup.
Metode seperti `pair.exchange(first, last)` dapat mengembalikan kedua nilai sebelumnya
dan menyimpan dua referensi baru. Setiap referen baru harus tetap hidup selama
pemanggil menggunakan referensi tersimpan yang bersesuaian.

Implementasi protokol mewarisi persyaratan ini pada posisi penerima maupun argumen,
termasuk ketika implementasi menggunakan nama parameter yang berbeda.
Pemanggil dapat meneruskan buffer lokal baik melalui batasan protokol generik
maupun penerima protokol dinamis.

### Nilai parameter bawaan {#default-parameter-values}

Parameter di bagian akhir dapat mendeklarasikan ekspresi nilai bawaan yang dievaluasi setiap kali
pemanggilan menghilangkan argumen-argumen tersebut:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // mengevaluasi menjadi 42 menggunakan seed milik modul pendeklarasi
}
```

Evaluasi argumen bawaan menegakkan empat kontrak waktu kompilasi:

- **Isolasi lingkup leksikal.** Ekspresi bawaan yang dihilangkan dievaluasi dalam
  lingkup leksikal modul pendeklarasinya (menyelesaikan konstanta,
  pembantu, tipe, dan lingkup penerima milik modul pendeklarasi). Ia tidak pernah menangkap variabel lokal pemanggil,
  pengikatan modul pemanggil, petunjuk tipe kembalian pemanggil, maupun pengikatan generik pemanggil.
- **Penolakan siklus dan kedalaman.** Rantai argumen bawaan siklik langsung maupun saling-mengacu
  ditolak pada waktu kompilasi, dan elaborasi argumen bawaan bersarang
  dibatasi hingga kedalaman penyarangan maksimum 8.
- **Pembawa skalar yang dideklarasikan.** Nilai bawaan literal terserialisasi divalidasi
  terhadap pembawa skalar semantik yang dideklarasikan pada parameter alih-alih
  slot ABI pointer yang terhapus atau petunjuk tipe tekstual. Alias bilangan bulat selebar pointer
  (`USize`, `UIntSize`, `usize`, `ISize`, `IntSize`, `isize`, dan alias tipe
  transparan di atasnya) mempertahankan tanda dan domain 64-bit penuhnya
  (`0..=18446744073709551615` untuk `USize`;
  `-9223372036854775808..=9223372036854775807` untuk `ISize`). Akhiran literal bilangan bulat
  harus cocok dengan pembawa yang dideklarasikan; literal di luar rentang, akhiran yang tidak cocok,
  serta nilai bawaan literal skalar pada pointer mentah atau referensi tak aman
  (`*const T`, `*mut T`, `&unsafe T`) ditolak.
- **Nilai bawaan yang diimpor dari arsip.** Nilai bawaan literal skalar diserialisasikan dalam metadata
  modul dan diputar ulang melintasi batas arsip terkompilasi dengan pemeriksaan pembawa
  penuh. Ekspresi bawaan non-literal bergantung pada lingkup leksikal
  pendefinisiannya dan ditolak dengan diagnostik eksplisit ketika dihilangkan dalam pemanggilan ke
  fungsi yang diimpor dari arsip alih-alih gagal diam-diam atau melaporkan kesalahan
  jumlah argumen (*arity*) yang salah.

### Nama dalam tipe fungsi {#names-in-function-types}

Masukan bernama dalam tipe fungsi dapat muncul dalam tipe masukan berikutnya dan dalam
hasilnya. Setiap pemanggilan menyubstitusikan argumennya sesuai urutan
penerusannya. Di sini hasilnya diindeks oleh dua nilai yang diberikan ke `op`.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

Deklarasi `pure fn` bebas-konteks dapat menyediakan indeks. Sebagai contoh,
`difference(left, right)` dan `difference(right, left)` memilih indeks yang berbeda.
Alias impor mempertahankan identitas fungsi aslinya.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

Tipe fungsi bersarang dapat menggunakan masukan luar. Masukan dalam dengan
nama yang sama membayanginya (*shadow*). Nama yang diperkenalkan di dalam penyempurnaan seperti
`Int where |x| true` bersifat lokal bagi predikatnya.

## Pengembalian {#return}

Ekspresi terakhir di dalam badan adalah nilai kembaliannya. `return expr;`
adalah operator alur kendali untuk pengembalian lebih awal.

Anotasi kembalian yang dihilangkan dapat disimpulkan dari badan fungsi. Gunakan tipe
kembalian eksplisit pada batas publik; fungsi yang tidak mengembalikan nilai
memiliki tipe `()`.

Fungsi generik dapat mengembalikan hasil dari metode yang dipinjam pada parameter
yang dimilikinya. Dalam contoh ini kursor dikonsumsi ketika `take_first` kembali.
Implementasi `next` yang dipilih menentukan apakah itemnya dapat bertahan lebih lama dari
kursor.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

Kursor yang menghasilkan bilangan bulat dapat mengembalikannya berdasarkan nilai. Kursor yang menyalin
referensi bersama dari sebuah field dapat mengembalikan referensi tersebut selama
target aslinya hidup. Mengembalikan referensi ke bilangan bulat yang tersimpan
di dalam kursor menghasilkan `E312` karena penyimpanan kursor berakhir saat
pengembalian. Pemeriksaan yang sama berlaku melalui fungsi penerusan dan
melalui deklarasi yang diimpor.

Sebuah *worker* dapat menyimpan referensi ke data milik pemanggil melintasi *poll* yang tertunda.
Sebagai contoh, pembungkus dapat memanggil `self.work.read(&mut self.clock)` dan mengembalikan
*worker* ke pemanggil. Jika `read` yang dipilih menyimpan referensi ke
*clock* milik pembungkus di dalam *worker* yang dikembalikan, pemanggilan menghasilkan `E312` karena
*clock* dihancurkan bersama pembungkus. Pemeriksaan yang sama berlaku ketika
pemanggil mengimpor implementasi dari sebuah arsip.

Aturan yang sama berlaku ketika fungsi mengambil *worker* keluar dari slot `Maybe<F>`
yang dapat diubah. Ia dapat mengembalikan *worker* pada status `Pending` dan membaca hasil
dari data milik pemanggil pada *poll* berikutnya. Menyimpan referensi ke konteks
sementara milik *poll* tersebut di dalam *worker* menghasilkan `E312` bahkan ketika fungsi
hanya mengembalikan Boolean.

Metode statis dapat mengembalikan jenis hasil yang sama. Sebagai contoh, implementasi
`Source<T>` dapat mendeklarasikan
`origin<I: Feed<Item = T>>(input: I) -> T`. Jika metode `read` yang dipilih
menyalin referensi yang ada dari `input`, `Source<&Int>.origin(input)`
mengembalikan referensi ke bilangan bulat aslinya. Bilangan bulat tersebut harus bertahan lebih lama dari
hasilnya. Persyaratan yang sama berlaku ketika `origin` meneruskan `input`
ke pembantu generik yang memanggil `read`.

Sebuah tupel dapat membawa hasil metode berdampingan dengan masukan aslinya. Di sini
`pair(73)` mengembalikan `(73, 73)`. Untuk rekaman dengan field referensi-bersama,
`clone` yang dipilih dapat menyalin referensi yang ada pada field tersebut ketika targetnya
bertahan lebih lama dari pasangan yang dikembalikan.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

Hasil `List<T>` yang dideklarasikan mendukung penyalinan larik numerik padat (*packed*) yang dihasilkan
secara langsung ke dalam daftar baru yang dapat tumbuh, tunduk pada
[batasan pengembalian larik](./types.md#returning-an-array-as-a-list).
Hal ini berlaku pada batas pengembalian fungsi atau closure itu sendiri.

Penyebaran kesalahan dengan `?` menggunakan batas pengembalian fungsi atau closure
terdekat, kecuali `try` pada callable yang sama menangani kegagalan tersebut.
Tipe yang diharapkan untuk field rekaman, argumen, dan variabel lokal beranotasi tipe tidak
menggantikan tipe kembalian callable tersebut. Lihat
[penyebaran kesalahan](/id/docs/language/error-handling).

## Fungsi generator {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**Generator mendeklarasikan tipe yang DIHASILKAN (`yield`), bukan tipe yang dikembalikannya.**
`fn* fibonacci() -> Int` adalah fungsi yang pemanggilnya menerima
`Iterator<Item = Int>`; `-> Int` mendeskripsikan satu `yield`. Menulis
`-> Iterator<Int>` berarti generator tersebut menghasilkan iterator utuh.

- `fn*` — generator sinkron; deklarasikan `-> T`, pemanggil memperoleh `Iterator<Item = T>`.
- `async fn*` — generator asinkron; deklarasikan `-> T`, pemanggil memperoleh
  `AsyncIterator<Item = T>`, yang merupakan `Stream<T>`.

`grammar/verum.ebnf` menyatakan aturan tersebut pada produksi `yield`
(`fn* range(n: Int) -> Int`), dan pustaka standar menuliskannya dengan cara yang sama:
`core/shell/command.vr` mendeklarasikan
`async fn* stream_lines(&self) -> Result<Text, ShellError>`, yang menghasilkan
satu hasil setiap kalinya.

## Invarian perulangan dan `decreases` {#loop-invariants-and-decreases}

Perulangan di dalam fungsi terverifikasi menerima dua klausa:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — harus berlaku saat masuk dan setelah setiap iterasi.
- `decreases` — ukuran terurut baik (*well-founded*) yang nilainya berkurang secara ketat pada setiap
  iterasi. Membuktikan penghentian (*termination*).

## Kontrak {#contracts}

### `requires` — prakondisi {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Beberapa prakondisi dapat dipisahkan dengan koma pada satu klausa
`requires` atau digabung secara konjungsi dengan mengulang kata kunci
`requires` pada baris terpisah.

### `ensures` — pascakondisi {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Beberapa pascakondisi dapat ditulis baik secara terpisah dengan koma pada
satu klausa `ensures` maupun dengan mengulang kata kunci `ensures`;
`where ensures <expr>` juga diterima untuk pascakondisi (`where requires`
tidak dapat diurai). `result` merujuk pada nilai kembalian. Lihat
**[verifikasi → kontrak](/id/docs/verification/contracts)** untuk tata
bahasa klausa lengkapnya.

### `old(expr)` dalam pascakondisi {#old-expr-in-postconditions}

`old(expr)` menangkap nilai `expr` saat masuk fungsi — berguna
untuk kontrak "delta":

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — kontrak perulangan {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // benar pada setiap iterasi
        decreases hi - lo                             // berkurang ketat → penghentian
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

`invariant` harus mengimplikasikan pascakondisi ketika dikonjungsikan dengan
negasi kondisi perulangan. Ekspresi `decreases` harus berupa nilai tak negatif
yang terurut baik (*well-founded*) dan berkurang secara ketat pada setiap
iterasi — ini membuktikan perulangan berhenti.

### Bagaimana kontrak diselesaikan {#how-contracts-are-discharged}

1. Klausa `requires` / `ensures` menghasilkan kewajiban SMT pada
   **Fase 3a** (kontrak) dan **Fase 4** (analisis semantik).
2. `invariant + decreases` menghasilkan kewajiban lokal-perulangan pada
   Fase 4.
3. Setiap kewajiban dikirimkan ke adaptor *solver* tunggal atau
   portofolio sesuai strategi `@verify(...)` fungsi tersebut.
4. Hasil di-cache dengan kunci sidik jari SMT-LIB dan digunakan kembali
   di seluruh build inkremental.

Lihat **[verifikasi → kontrak](/id/docs/verification/contracts)** untuk
semantik lengkap dan **[cookbook → menambahkan verifikasi](/id/docs/cookbook/adding-verification)** untuk panduan langkah demi langkah.

## Penanganan kesalahan {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` menyebarkan `Result.Err` atau `Maybe.None` melalui konversi
  pengembalian callable atau penangan `try` lokalnya.
- `throw E` membangun dan menyebarkan kesalahan. Di luar blok `try ... recover`,
  penggunaan `throw` dalam fungsi tanpa klausa `throws(...)` yang cocok
  memancarkan peringatan kompilator (deklarasikan `throws(...)` pada tanda
  tangan atau tangani kesalahan di `try ... recover`).

## Closure {#closures}

Nilai `fn(T) -> U` biasa dapat merepresentasikan fungsi bernama atau closure
dengan lingkungan bersama. Closure menggunakan `|parameters| expression`; tulis
`|| expression` ketika tidak ada parameter.

Kontrak callable menyediakan tipe parameter closure yang dihilangkan. Ketika Anda
menganotasi parameter, parameter tersebut harus menerima setiap masukan yang dapat diteruskan pemanggil. Sebagai
contoh, closure yang menerima `Bool` tidak dapat mengisi parameter `fn(Int) -> Int`.
Aturan yang sama berlaku untuk `fn<A>(A) -> A` bagi setiap pilihan `A`.

Konversi (*cast*) ke tipe fungsi memerlukan callable dengan tanda tangan yang kompatibel.
Bilangan bulat atau pointer mentah tidak dapat menyediakan callback, bahkan di dalam `unsafe`.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

Fungsi ini mengembalikan `7`. Pembuatan closure memeriksa tipe deklarasi asli
dari setiap nilai yang ditangkap. Tangkapan yang dimiliki (*owned captures*) harus memiliki penggunaan tak terbatas:
sumber daya afin atau linear tidak dapat masuk ke callable bersama biasa.
Bukti tipe yang hilang adalah penolakan, bukan izin untuk menyalin. Tipe parameter
dan tipe hasil fungsi tidak mendeskripsikan kepemilikan lingkungannya.

Dalam interpreter, tangkapan yang tak dapat diubah memiliki salinan yang dibuat menggunakan aturan
penyalinan nilai (*value-copy*) biasa dari tipe yang ditangkap. Menyalin callable yang dihasilkan mempertahankan
lingkungan yang sama. Nilai yang ditangkapnya dihancurkan ketika pemilik callable
terakhir dilepaskan. Mengikat callable yang dibaca dari field rekaman juga mempertahankan
pemilik; mengakhiri pengikatan tersebut tidak membatalkan callable milik rekaman tersebut.

Fungsi generik dapat mengembalikan closure yang memanggil fungsi yang disediakan.
Ketika fungsi tersebut mengembalikan salinan referensi bersama yang ditangkap,
referensi yang dikembalikan tetap menunjuk ke nilai aslinya. Dalam contoh ini
`later(4)` mengembalikan referensi ke `value`, dan `probe_reference()` membaca `73`.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

Nilai aslinya harus hidup hingga penggunaan terakhir referensi tersebut. Jika
fungsi yang disediakan meminjam field dari penerimanya sendiri yang ditangkap,
penerima tersebut juga harus tetap hidup selama hasilnya masih digunakan.

Callback murni membawa persyaratan penyimpanan yang sama ketika closure yang dikembalikan
memanggilnya. Batasan masukan `A: Copy` memungkinkan setiap pemanggilan meneruskan argumennya
ke callback pertama dan melepaskan argumen aslinya secara sinkron.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

Dengan menggandakan lalu menambahkan tiga, komposisi tersebut memetakan 20 ke 43.
Membalik urutan callback memetakan 20 ke 46 dan 11 ke 28. Jika callback generik
dapat mengembalikan referensi ke dalam penyimpanannya sendiri yang ditangkap, pemanggil harus
membuktikan bahwa referensi tersebut tetap valid. Mengimpor komposisi tersebut
dari modul terkompilasi mempertahankan pemeriksaan ini.

Metode instans juga dapat disimpan sebagai callable. Mengevaluasi
`let read = make_counter().read` mengevaluasi `make_counter()` satu kali dan menjaga
penerima yang dihasilkan tetap tersedia untuk setiap pemanggilan. Nilai sementara asli dan
salinan milik callable masing-masing mengikuti aturan penghancuran biasa. Untuk menyimpan metode
yang menerima `&mut self` pada rekaman, ikat melalui referensi dapat diubah yang masih hidup,
seperti `let loan = &mut counter; let update = loan.update;`. Pemanggilan melalui
`update` kemudian mengubah `counter`. Rekaman dapat diubah yang akan memerlukan
sel tangkapan pemilik (*owning capture cell*) menerima diagnostik apabila sel tersebut tidak memiliki siklus hidup bertipe.

Tangkapan yang dapat diubah menggunakan sel bersama. Pemeriksaan berlaku pada isi sel tersebut,
sehingga membungkus sumber daya dalam sel tidak melewati pembatasan kepemilikannya:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

Fungsi ini mengembalikan `9`: kedua pemanggilan mengakses sel yang sama. Berbagi
callable tidak menjanjikan keadaan yang independen ataupun keamanan utas (*thread safety*). Referensi eksplisit
mempertahankan tipe referensinya dan tetap tunduk pada aturan peminjaman dan
masa hidup; pemeriksaan kepemilikan ini tidak membuktikan aturan tersebut dengan sendirinya.
Sel tangkapan yang dapat diubah tidak membawa siklus hidup bertipe yang dibutuhkan untuk argumen
callable yang dimiliki maupun pemilik callable yang ditangkap. Batas-batas tersebut menolak
pembawa yang tidak didukung; pemanggilan berbasis sel lokal tetap tersedia di
interpreter.

Closure generik mempertahankan argumen tipe persis milik pembuatnya, secara terpisah
dari nilai yang ditangkap. Argumen tersebut tetap tersedia setelah pembuatnya kembali,
termasuk ketika closure membuat closure lain:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

Fungsi ini mengembalikan `7`. Instansiasi yang berbeda mempertahankan argumen tipe
yang terpisah. Pemanggilan, callback sinkron, dan pemulihan *panic* menggunakan bukti
milik closure itu sendiri. Spesialisasi natif mengikuti pembuatan closure dan
menspesialisasi badan bersarang, menghapus argumen tipe dinamis. Eksekusi natif mensyaratkan produsen persis dari callable tersebut tetap tersedia bagi
penurun (*lowerer*). Lingkungan tak dapat diubah yang dibentuk dan disalin secara lokal memiliki siklus hidup
bertipe; nilai callable yang melintasi parameter, nilai kembalian, penyimpanan
agregat, atau percabangan alur kendali ditolak apabila kontrak produsennya tidak dapat
ditetapkan. Baik tanda tangan yang cocok maupun pointer dengan bentuk yang diharapkan
tidak memberikan otoritas yang hilang tersebut. Reklamasi menyeluruh atas semua nilai fungsi
bernama dan lingkungan yang dapat diubah berada di luar kontrak penurunan natif.

Argumen yang hilang, tipe terkait yang belum terselesaikan, dan slot generik warisan yang ambigu
ditolak. Nilai fungsi generik bernama memerlukan tanda tangan callable yang diharapkan secara lengkap
untuk menentukan argumen tipenya. Bytecode warisan dengan nilai
yang ditangkap tetapi tanpa tipe tangkapan yang dideklarasikan harus dibangun ulang.

Closure memiliki batas pengembalian dan pemulihannya sendiri. `?`-nya menggunakan tipe
kembaliannya sendiri, baik ditulis secara eksplisit maupun disimpulkan dari tanda tangan
callable-nya. `try` luar yang melingkupi ekspresi closure tidak
menjadi penangan milik closure tersebut. Lihat
[callable bersarang dan pemulihan](/id/docs/language/error-handling#nested-callables-and-recovery).

## Deklarasi maju {#forward-declarations}

Di dalam blok `extern` dan badan protokol, `fn` diakhiri dengan `;` alih-alih
badan fungsi:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
