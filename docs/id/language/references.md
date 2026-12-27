---
sidebar_position: 11
title: Referensi
description: "Dokumentasi Verum: Referensi."
locale: "id"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/id/docs/language/references"
---

# Referensi {#references}

Verum memiliki tiga tingkat referensi ditambah pointer mentah. Sintaks referensi
memilih kewajiban keamanan; sintaks ini tidak memilih backend eksekusi
atau memindahkan kepemilikan nilai yang direferensikan.

| Bentuk | Siapa yang menetapkan validitas? |
|---|---|
| `&T` / `&mut T` | Referensi terkelola menggunakan validasi CBGR runtime jika diperlukan. |
| `&checked T` / `&checked mut T` | Kompilator harus menetapkan bukti yang diperlukan. |
| `&unsafe T` / `&unsafe mut T` | Pemrogram bertanggung jawab atas validitas. |

Hal ini terlepas dari [mode eksekusi](/id/docs/architecture/runtime-tiers) interpreter/asli.
Tata letak di bawah ini menjelaskan struktur runtime CBGR (referensi generasional berbasis kapabilitas), bukan ABI
fungsi asing yang stabil untuk setiap referensi yang diturunkan.

## Kepemilikan dan peminjaman sekilas {#ownership-and-borrowing-at-a-glance}

| Bentuk | Kepemilikan | Pemeriksaan keamanan | Penggunaan umum |
|---|---|---|---|
| `T` | Nilai dimiliki (salin-berdasar-nilai / pindah untuk `affine`) | Waktu kompilasi | Pengiriman data bawaan dan nilai lokal |
| `&T` / `&mut T` | Referensi terkelola yang dipinjam | Pemeriksaan header CBGR (~1.2–1.7 ns; anggaran `< 15 ns`) | Peminjaman bawaan di mana saja |
| `&checked T` / `&checked mut T` | Referensi statis yang dipinjam | Bukti pelolosan kompilator (0 ns) | Loop panas yang terbukti lokal |
| `&unsafe T` / `&unsafe mut T` | Referensi tak diperiksa yang dipinjam | Bukti keamanan pemrogram (0 ns) | Internal unsafe teraudit & kernel |
| `Heap<T>` | Alokasi heap unik | Header CBGR + drop deterministik | Tipe rekursif, alamat tersemat yang stabil |
| `Shared<T>` | Pemilik heap terhitung-referensi atomik | Refcount atomik + CBGR | State tak-mutabel / bermutasi-internal bersama lintas tugas |
| `*const T` / `*mut T` | Pointer C-ABI mentah | `unsafe` wajib untuk dereferensi | Batas FFI (`extern "C"`) dan MMIO |

## Tingkat 0 — `&T` (terkelola) {#tier-0-t-managed}

Bawaan. Referensi 16-byte (`ThinRef<T>`) yang terdiri dari:

- pointer 8-byte ke objek;
- tag generasi 4-byte;
- metadata epoch/kapabilitas 4-byte.

Untuk tipe tanpa ukuran tetap (slice, `dyn Protocol`), referensinya adalah
`FatRef<T>` 32-byte yang membawa pointer panjang atau vtable tambahan.

**Setiap dereferensi** melakukan satu pemeriksaan CBGR terhadap header
objek, dengan anggaran target rancangan `< 15 ns` (dihilangkan menjadi `0 ns`
ketika analisis pelolosan mempromosikan referensi ke `&checked T`). Jika
generasi telah bertambah, pemeriksaan langsung membatalkan eksekusi dengan
`UseAfterFreeError`.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**Saat kompilator dapat membuktikan referensi tidak mungkin menggantung (dangling)**, analisis pelolosan (escape analysis)
dapat memilih tingkat terperiksa untuk penggunaannya dan menghilangkan validasi
runtime. Promosi adalah keputusan waktu kompilasi berdasarkan aliran
referensi aktual; contoh singkat saja bukan bukti terjadinya promosi.

Rekaman by-value dapat menyimpan referensi mutabel. Sebagai contoh, jika
bidang rekaman `entry.current` bertipe `&mut Cell`, sebuah metode yang mengambil
`self` dapat menetapkan nilai ke `self.current.value`. Mengganti referensi dalam
`self.current` memerlukan akses mutabel ke rekaman. Meminjam rekaman
melalui `&Entry` memberikan akses baca di sepanjang jalur tersebut.

## Tingkat 1 — `&checked T` (tanpa biaya) {#tier-1-checked-t-zero-cost}

Pointer mentah 8-byte dengan **bukti waktu kompilasi** bahwa pointer tersebut
hidup selama durasi penggunaannya.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` menyatakan kebutuhan akan referensi yang dibuktikan kompilator.
Ini berguna pada batas tempat fakta masa hidup dan aliasing
tersedia bagi analisis. Ini bukan cast yang membuat memori sembarang
menjadi aman, dan tidak menghapus kewajiban pemanggil ketika pointer
berasal dari kode tidak aman (`unsafe`).

`&checked T` biasanya digunakan:
- pada jalur panas (hot path) di mana pemeriksaan CBGR per-dereferensi pun menumpuk menjadi
  overhead yang terukur (miliaran iterasi per frame);
- pada batas fungsi tempat pemanggil secara alami menyediakan referensi berumur pendek;
- dalam kode numerik / iterator generik di mana analisis pelolosan (escape analysis)
  kompilator bekerja tangguh.

## Tingkat 2 — `&unsafe T` (Anda yang membuktikan) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` memiliki tata letak 8-byte yang sama dengan `&checked T`, tetapi tidak memerlukan
bukti kompilator. Membuat, meneruskan, dan menyimpannya adalah aman;
**mendereferensikannya** memerlukan blok `unsafe { ... }`.

Anda menggunakan `&unsafe T` ketika:
- berantarmuka dengan kode C;
- kompilator benar-benar tidak dapat memverifikasi properti yang Anda ketahui berlaku
  (misalnya, pointer yang bersumber dari wilayah memori terpetakan);
- menulis primitif di dalam `core.mem`.

Dalam kode aplikasi, `&unsafe T` semestinya jarang — biasanya dibatasi
pada satu fungsi dengan komentar yang menjelaskan kewajibannya.

## Tingkat sebagai penerima metode {#tiers-as-method-receivers}

Penerima metode menerima tingkat dengan cara yang sama seperti referensi lainnya:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Tingkat 0
    fn read_fast(&checked self) -> Int { self.value } // Tingkat 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Tingkat 2
}
```

Ketiganya adalah metode, dipanggil dengan cara yang sama — `c.read_fast()`. Tingkatnya
mengubah kewajiban keamanan referensi. Pencarian metode tetap menggunakan
tipe terdeklarasi penerima.
Penerima pemilik (`%self`) dan penerima by-value (`self`) juga merupakan metode;
hanya fungsi tanpa penerima sama sekali yang merupakan fungsi terkait (associated function),
yang dipanggil sebagai `Counter.new()`.

## Aturan koersi {#coercion-rules}

```
&checked T   ≤   &T             (pelebaran otomatis)
&unsafe T    ≤   &checked T     (memerlukan `unsafe`)
&T           ↛   &checked T     (memerlukan bukti)
&T           ↛   &unsafe T      (memerlukan `unsafe`)
```

## Menjangkau melalui pembungkus — `Deref` {#reaching-through-a-wrapper-deref}

`Deref` mengaitkan pembungkus dengan sebuah `Target` dan menyediakan referensi ke
target tersebut. Akses bidang, pengindeksan, dan pencarian metode dapat mengikuti hubungan
ini. Penulisan eksplisit `(*wrapper).method()` membuat
dereferensi perantara terlihat dalam kode sumber.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

Dalam deklarasi ini, `Boxy<Item>` memiliki `Target = Item`. Ia tidak menjadi
`Item`: pembungkus mempertahankan tipenya sendiri serta semua metode yang dideklarasikan
padanya. Metode milik penerima lebih diutamakan daripada mencari melalui rantai
`Deref`. Operasi mutabel juga membutuhkan referensi mutabel yang sesuai
dan kontrak `DerefMut`; `Deref` saja tidak memberikan izin mutasi.

Gunakan `&*guard` untuk meminjam target dari implementasi `Deref`. Jika
ikatannya mutabel dan tipenya mengimplementasikan `DerefMut`, `&mut *guard`
meminjam target yang sama secara eksklusif. Penulisan melalui referensi tersebut tetap
terlihat melalui guard setelah peminjaman berakhir.

Batasan generik pemanggil menentukan apakah implementasi bersyarat tersedia pada pembungkus. Untuk `value: &Maybe<T>` dalam fungsi dengan `T: Clone`, `value.clone()` mengembalikan `Maybe<T>`. Nilai yang ada menggandakan muatannya satu kali. Nilai kosong mengembalikan `None`.

Target `Deref` dipinjam bahkan ketika pembungkusnya sendiri dimiliki penuh.
Oleh karena itu, memanggil metode yang mengambil target afinitas (affine) atau linear secara by-value
memerlukan kepemilikan yang tidak disediakan `Deref`. Metode yang mengambil `&self`
dapat memeriksa target berulang kali. Perbedaan ini juga berlaku melalui
alias referensi dan dereferensi bersarang.

`Heap<T>` dan `Shared<T>` mendeklarasikan hubungan ini dalam pustaka
standar. Ketika guard afinitas mengimplementasikan `Drop`, referensi yang diperoleh
melalui implementasi `Deref` atau `DerefMut`-nya hanya dapat digunakan selama
guard masih hidup. Ini juga berlaku ketika guard menyimpan referensi
ke data yang hidup lebih lama darinya. Baca atau perbarui nilai yang dilindungi sebelum
guard keluar dari cakupan.

**Keterbatasan yang diketahui:** penerima pembungkus terkualifikasi,
hasil metode berantai, dan bidang bersarang melalui `Deref` masih memiliki
celah kompilator pada beberapa build. Secara khusus, akses langsung yang bekerja
di interpreter tidak membuktikan bahwa rantai generik terimpor
mempertahankan tipenya melalui kompilasi asli. Perbaikan yang sedang dalam
validasi bukanlah jaminan kompatibilitas menyeluruh.

## Identitas tipe terkualifikasi {#qualified-type-identity}

Nama terkualifikasi mengidentifikasi modul pendeklarasi sekaligus tipenya.
Me-mount tipe memperkenalkan ejaan lokal untuk identitas tersebut:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Di sini `Shared<AtomicBool>` merujuk ke argumen tipe yang sama dengan
ejaan terkualifikasi, karena mount eksplisit menyelesaikan `AtomicBool`
ke deklarasi tersebut. `Shared<Int>` adalah instansiasi yang berbeda.
Dua modul tidak terkait yang mendeklarasikan tipe dengan nama pendek yang sama
tidak membuat kedua tipe tersebut dapat dipertukarkan.

Aturan identitas yang sama berlaku di dalam referensi dan argumen generik
bersarang. Gunakan mount eksplisit atau nama terkualifikasi pada batas modul
untuk memperjelas deklarasi yang dimaksud; kualifikasi tidak melakukan
konversi. Lihat [modul](/id/docs/language/modules).

**Keterbatasan yang diketahui:** tanda tangan terimpor dan
parameter referensi terkualifikasi-sumber masih memiliki propagasi identitas tipe
yang belum lengkap pada beberapa jalur kompilator. Jangan memendekkan nama tipe
agar tipe yang tidak terkait dapat diterima, atau menganggap diagnostik tebakan-bidang
sebagai bukti bahwa kompilator memilih tata letak rekaman yang tepat.

## Masa hidup sumber daya {#resource-lifetime}

Ketika parameter atau hasil fungsi mensyaratkan `Int`, ia dapat menerima
bilangan bulat pinjaman. Misalnya, fungsi yang dideklarasikan `fn slot(n: &Int) -> Int`
dapat mengembalikan `n`, dan pemanggil dapat menggunakan hasilnya sebagai indeks array. Rekaman
tak terbatas yang diteruskan dengan cara ini memasok salinan independen. Parameter
yang tipe terpilihnya `&T` mempertahankan referensi beserta izin aksesnya.

Sebuah rekaman dapat menyimpan slice ke dalam penyimpanan milik pemanggilnya. Untuk bidang
`data: &[Int]`, `&cursor.data[i]` meminjam sebuah elemen dari penyimpanan tersebut.
`&cursor.data[start..end]` meminjam rentang dengan batas masa hidup yang sama.
Kursor lokal dapat mengembalikan salah satu nilai tersebut selama penyimpanan pendukung tetap
hidup. Mengambil `&cursor.data` meminjam bidang deskriptor dalam kursor
itu sendiri. Metode dengan beberapa pengembalian harus memenuhi batas masa hidup pada
setiap cabang pengembalian.

Sebuah metode dapat meminjam bidang dari elemen yang disimpan dalam daftar. Misalnya, ketika `row = &rows[i]`, metode `clone` pada `row.0` dapat mengembalikan nilai yang menyimpan referensi ke bidangnya sendiri. Daftar sumber harus tetap hidup selama salinan memegang referensi tersebut.

Metode yang mengambil `@noescape &mut self` dan `@noescape other: &Holder<T>`
dapat mengembalikan referensi yang sudah tersimpan di salah satu holder. Kedua peminjaman berakhir
saat pemanggilan kembali. Pemanggil dapat meminjam penerima lagi saat menggunakan
hasilnya, asalkan nilai yang direferensikan tetap hidup.

Sebuah frame polling dapat memegang worker melalui referensi eksklusif dan meneruskan bidang
scratch terpisah ke metode worker. Jika worker mengembalikan `&Int` yang sudah
dipegangnya, pemanggil dapat menyimpan referensi tersebut setelah frame dikonsumsi.
Bilangan bulat aslinya harus tetap hidup. Worker yang menyimpan referensi ke
scratch dalam keadaannya sendiri akan hidup lebih lama daripada frame pemilik scratch. Kompilator
menolak pemanggilan itu bahkan ketika metode mengembalikan bilangan bulat milik sendiri.
Pemanggil generik memeriksa implementasi worker yang dipilih, termasuk saat
ia mengimpor protokol dan frame dari arsip terkompilasi.

Closure yang dikembalikan di dalam sebuah varian mempertahankan setiap nilai yang ditangkap. Metode
protokol konkret yang dideklarasikan sebagai `fn command(&self) -> Job` dapat menyalin bidang `Int`
dengan `let n = self.n` dan mengembalikan `Job.Run(move || n)`. Perintah tersebut
dapat berjalan setelah model keluar dari cakupan. Jika `n` adalah bidang bertipe
`&Int`, menyalin bidang tersebut mempertahankan referensi aslinya. Referennya harus
tetap hidup hingga penggunaan terakhir perintah tersebut. Mengambil `&self.n` untuk bidang
`Int` meminjam model itu sendiri dan mencegah mutasi bidang tersebut
selama perintah memegang pinjaman. Pemeriksaan masa hidup ini juga berlaku saat
pemanggil mengimpor implementasi dari arsip terkompilasi.

Referensi meminjam akses ke suatu nilai; pemilik sumber daya menentukan cara
nilai tersebut dihancurkan. Meneruskan `&T`, mendereferensikan pembungkus, atau
melakukan cast alamat tidak menetapkan pemilik baru. Oleh karena itu, pemeriksaan
validitas referensi tidak dapat menggantikan perilaku `Drop` yang benar.

Disiplin sumber daya melekat pada nilainya, bukan pada referensi yang menunjuk
kepadanya. Mencocokkan atau meminjam ulang referensi ke nilai afinitas atau linear
tidak mengonsumsi pemiliknya. Membaca sumber daya by-value dari penyimpanan
pinjaman ditolak, termasuk melalui bidang, elemen tupel, pengindeksan,
dan konversi argumen implisit. Tingkat referensi tidak menghapus persyaratan
kepemilikan ini.

**Keterbatasan yang diketahui:** penghancuran objek-milik asli secara umum
dan pelepasan lock-guard belum lengkap. Pemeriksaan mutex interpreter
juga dapat melaporkan kunci dilepaskan saat guard-nya masih berada dalam
cakupan. Akses pinjaman dapat berfungsi sementara masa hidup pemiliknya keliru;
validasi kepemilikan di seluruh penggunaan dan pembersihan guard pada setiap backend.

Penggunaan hasil pinjaman asli melalui pengakses inisialisasi-malas juga
dapat gagal setelah inisialisasi berhasil. Rantai pengakses `root_supervisor()`
adalah salah satu kasus yang terdampak. Memeriksa nilai yang tersimpan saja tidak
memvalidasi referensi yang dikembalikan melalui seluruh rantai pemanggilan. Lihat
[cakupan runtime](/id/docs/stdlib/runtime#submodule-status-overview).

## Menyalin nilai milik sendiri {#copying-owned-values}

Pemanggilan `.clone()` eksplisit menggunakan metode terpilih dan kontrak terdeklarasinya. Pasangan `(A, B)` mengimplementasikan protokol `Clone` ketika kedua komponen mengimplementasikannya. Mengkloning pasangan memanggil implementasi masing-masing komponen dan mempertahankan posisinya. Kode generik yang mensyaratkan `T: Clone` memeriksa kedua saksi tersebut.

Array tetap `[T; N]` mengimplementasikan `Clone` ketika `T` mengimplementasikannya. Mengkloning array memanggil metode elemen satu kali per indeks dalam urutan menaik dan menempatkan setiap hasil ke array baru dengan panjang yang sama. Array kosong tidak memanggil metode elemen dan tetap mensyaratkan `T: Clone`.

Ketika tidak ada metode terdeklarasi yang berlaku, kompilator dapat menerima salinan struktural dari
nilai tak terbatas yang tata letak lengkapnya diketahui. Rekaman bersarang, tupel,
muatan jumlah, dan array tetap menyalin komponen miliknya secara independen:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

Hasilnya adalah `73`: mengubah `copied.item` membiarkan `original.item` tidak berubah.
Bidang referensi mempertahankan referensi dan masa hidupnya; menyalin rekaman
pembungkus tidak menyalin referennya atau membiarkan pinjaman lokal lolos.

Getter dapat mengembalikan rekaman yang berisi salinan tertahan dari sebuah handle bersama.
Misalnya, mengonsumsi token yang dikembalikan oleh `CancellationTokenSource.token()`
membiarkan sumber tetap tersedia untuk `cancel()`. Referensi yang disimpan dalam handle
mempertahankan masa hidup aslinya. Handle yang membawa referensi ke nilai lokal
harus tetap berada dalam masa hidup nilai tersebut.

Penyalinan struktural memerlukan izin untuk setiap komponen milik. Sumber daya afinitas dan
linear, referensi mutabel, tangkapan callable tak dikenal, dan penyimpanan
buram (opaque) ditolak. Oleh karena itu, fungsi generik tidak dapat mengasumsikan bahwa setiap
kemungkinan `T` mendukung operasi ini. Metode koleksi dan handle bersama
mempertahankan kontrak kepemilikan terdeklarasinya sendiri; aturan struktural bukanlah
cuplikan universal dari graf objek sembarang.

Pemeriksaan kepemilikan yang gagal mengidentifikasi bukti yang diperlukan untuk menyalin nilai atau
membagikan tangkapan closure. Deklarasi VBC (bytecode Verum) yang hilang menamai tipe yang
deskriptornya dibutuhkan bytecode. Tipe bidang yang hilang menunjuk ke rekaman
pendeklarasi dan bidangnya, bahkan saat nilai luar memuat beberapa rekaman.
Diagnostik kepemilikan afinitas atau linear menamai komponen yang memberlakukan
batasan tersebut. Pinjam komponen tersebut atau pindahkan pemiliknya ketika duplikasi
akan melanggar batasan itu.

## Referensi mutabel {#mutable-references}

Setiap tingkat memiliki varian mutabel.

```verum
&mut T            // eksklusif, diperiksa CBGR
&checked mut T    // eksklusif, tanpa biaya
&unsafe mut T     // eksklusif, Anda yang membuktikan
```

Aturan aliasing standar berlaku di setiap tingkat: selama referensi mutabel
ada, tidak ada referensi lain ke nilai yang sama (dari tingkat mana pun)
yang boleh hidup bersamaan.

Referensi eksklusif dapat berpindah di dalam sebuah hasil. Referensi yang diekstrak mempertahankan pemilik aslinya tetap terpinjam.
Di sini blok dalam melepaskan peminjaman pertama sebelum kode meminjam
alokasi heap yang sama lagi. Mempertahankan kedua referensi tetap hidup menyebabkan
galat peminjaman pada pemanggilan kedua.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

Rekaman dapat memiliki daftar alokasi heap. Jika bidangnya adalah `children: List<Heap<Node<T>>>`, pemanggilan `bucket.children[0].as_mut()` meminjam simpul yang tersimpan. Anak yang dipilih tetap terpinjam selama handle hidup. Setelah handle keluar dari cakupan, pemanggil dapat memperbarui bidang saudara seperti `bucket.keys`. Referensi yang ditambahkan ke simpul melalui handle harus hidup cukup lama agar simpul dapat menyimpannya.

AOT Tingkat 1 asli mempertahankan penyimpanan elemen tupel pinjaman di seluruh pemanggilan metode maupun fungsi yang bersifat mutabel maupun bersama. Meminjam elemen tupel yang disimpan dalam daftar (`&mut rows[i].1` atau `&rows[i].1`), meminjam tupel stack langsung, mengembalikan referensi elemen mutabel di dalam varian seperti `Maybe<&mut T>`, dan meneruskan pinjaman mutabel melalui metode baca-saja `&self` semuanya mempertahankan identitas slot untuk pembaruan bidang, penggantian seluruh nilai, dan pembacaan bersama yang diperlemah.

## Mutabilitas interior {#interior-mutability}

Terkadang Anda memerlukan mutasi melalui referensi imutabel (caching,
inisialisasi malas). Pustaka standar mengekspos ini melalui:

- `Cell<T>` — mutabilitas interior berbasis salinan, `!Sync`.
- `RefCell<T>` — diperiksa peminjamannya pada runtime, `!Sync`.
- `OnceCell<T>` — tulis-sekali, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — atomik bebas-kunci (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — terkunci, `Sync`.

Tipe-tipe ini membawa API mutasi; referensinya tetap `&T` di
luar.

## Referensi dalam struktur data {#references-in-data-structures}

Menyimpan referensi dalam rekaman tidak memperpanjang masa hidup referennya.
Kompilator menolak pelolosan penyimpanan lokal yang diketahui, termasuk referensi
yang dipilih oleh `match` dan referensi yang dibawa dalam data kembalian. Referensi
terkelola juga menerima pemeriksaan CBGR saat didereferensikan. Gunakan bidang pemilik
ketika struktur data harus menjaga isinya tetap hidup:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

Sebuah rekaman dapat meminjam rekaman lain yang sudah memegang referensi bersama.
Misalnya, jika `handle.cell` menunjuk ke rekaman lokal dan `cell.loan`
menyimpan referensi yang diberikan pemanggil, membaca `handle.cell.loan` menyalin
referensi tersebut. Ia dapat hidup lebih lama dari kedua rekaman. Jika bidang terpilih
memegang referensi ke bilangan bulat lokal, kompilator menolak mengembalikannya.

Bidang tipe jumlah dapat menyimpan referensi bersama yang disediakan pemanggil. Untuk `type Slot is Missing | Held(&Int);`, sebuah setter dapat menetapkan `self.slot = Slot.Held(input);`. Pemanggil dapat mengembalikan rekaman selama referen aslinya hidup. Mengembalikannya dengan referensi ke nilai lokal yang keluar dari cakupan adalah galat masa hidup.

Gunakan tipe pemilik seperti `Shared<T>` ketika rekaman perlu menjaga suatu
nilai tetap hidup melampaui cakupan yang membuatnya. Referensi pinjaman, bahkan
dengan parameter masa hidup eksplisit, tidak memindahkan kepemilikan atau
memperpanjang masa hidup referen. Keterbatasan pembersihan sumber daya di atas
tetap berlaku untuk eksekusi asli.

## Meminjam selama iterasi {#borrowing-during-iteration}

Peminjaman terkelola yang dibuat untuk iteran `for` berakhir bersama perulangan bila tidak ada
referensi yang lolos. Koleksi kemudian dapat diubah:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Menyimpan referensi item dalam variabel luar atau struktur data menjaga
sumbernya tetap terpinjam setelah perulangan. Meneruskan referensi melalui fungsi
tidak menghapus kewajiban tersebut. Referensi ke dalam penyimpanan iterasi sementara
tidak dapat disimpan di tempat yang hidup lebih lama daripada penyimpanan itu.

### Peminjaman sementara dan masa hidup pernyataan {#temporary-borrows-and-statement-lifetime}

Peminjaman nilai sementara sah apabila dikonsumsi dalam pernyataan yang sama
(misalnya, meneruskan `Text.from("hello").as_bytes()` atau `&['a', 'e', 'i']`
langsung ke dalam pemanggilan). Mempertahankan pinjaman tetap hidup melewati pernyataan yang membuat
pemilik sementaranya ditolak dengan `E312`; ikat pemilik ke variabel bernama
terlebih dahulu ketika pinjaman harus melintasi pernyataan berikutnya:

```verum
// Sah: pinjaman sementara dikonsumsi dalam pernyataan yang sama.
let len = Text.from("hello").as_bytes().len();

// Sah: pemilik bernama hidup lebih lama daripada slice yang dipinjam.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Mengambil alamat {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // memerlukan bukti
let u: &unsafe Int  = &unsafe x;    // eksplisit
```

Operator ambil-alamat mengikuti tingkat penyimpanannya. `&x` dari variabel lokal
selalu diambil sebagai `&T`; kompilator dapat mempromosikannya ke `&checked T`
jika analisis berhasil.

## Pointer mentah {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

Pointer mentah dapat melintasi batas FFI dan dibentuk melalui cast pointer
eksplisit. Pointer mentah tidak membawa masa hidup terkelola; mendereferensikannya bersifat
`unsafe`. Cast tidak menjaga alokasi sumber tetap hidup.

Gunakan pointer mentah untuk:
- FFI dengan API C yang menerima `void*` / `T*`;
- I/O terpetakan memori (varian `*volatile` melarang pengurutan ulang kompilator);
- implementasi subsistem memori itu sendiri.

## Bit kapabilitas pada referensi {#capability-bits-on-references}

Kata `epoch_caps` dari setiap `ThinRef` / `FatRef` membawa 8
bit kapabilitas yang diambil dari himpunan kapabilitas CBGR:

| Bit | Nama | Arti |
|-----|------|------|
| 0 | `READ` | pembacaan diizinkan |
| 1 | `WRITE` | penulisan diizinkan |
| 2 | `EXECUTE` | target dapat dipanggil |
| 3 | `DELEGATE` | dapat diserahkan ke konteks lain |
| 4 | `REVOKE` | pemegang dapat mencabut salinan |
| 5 | `BORROWED` | ini adalah pinjaman, bukan pemilik |
| 6 | `MUTABLE` | semantik `&mut` |
| 7 | `NO_ESCAPE` | petunjuk optimasi — referensi tidak dapat lolos |

Kapabilitas melemah secara **monoton**: referensi `Database with [READ]`
memiliki bit `WRITE` yang dibersihkan dan tidak pernah bisa mendapatkannya kembali. Pelemahan
referensi runtime eksplisit (`r.attenuate(Capability.ReadOnly)` dan
`r.attenuate(Capability.ReadWrite)`) mengkodekan bitmask kapabilitas CBGR yang otoritatif
(`READ` atau `READ | WRITE`) di baik Tingkat 0 (interpreter
VBC) maupun Tingkat 1 (AOT asli). Melemahkan referensi mutabel
ke `Capability.ReadOnly` mencabut izin tulis di seluruh `ThinRef`,
`FatRef`, slot terproyeksi, dan peminjaman bidang terekspos, sedangkan
melemahkan referensi baca-saja atau yang sudah diperlemah dengan
`Capability.ReadWrite` tidak pernah memperlebarnya kembali menjadi dapat ditulis. Kapabilitas yang tidak didukung
(seperti `WriteOnly` telanjang atau kapabilitas domain kustom)
serta mask kapabilitas wire yang dipalsukan atau tak dikenal ditolak secara eksplisit saat
codegen, dekode bytecode, pengiriman Tingkat 0, dan penurunan Tingkat 1.
Pemeriksaan kapabilitas saat runtime membutuhkan satu AND + satu cabang (~1 ns).

## Protokol hazard-pointer {#hazard-pointer-protocol}

Antara saat pembaca memuat generasi dari `ThinRef` dan
saat pembaca mendereferensikan pointer, alokator bisa membebaskan
target dan menaikkan generasi. CBGR mencegah race ini melalui
**hazard pointer** (`core/mem/hazard.vr`) dan nilai `ThinRefGuard<T>`
`affine` bercakupan yang dikembalikan oleh `ThinRef<T>.try_deref` dan
`deref_thin`:

1. Setelah menolak pointer null dan kapabilitas baca yang hilang, pembaca
   mempublikasikan alamat target ke slot hazard per-thread dengan pengurutan `SeqCst`
   sebelum membaca metadata alokasi.
2. Validasi generasi dan epoch CBGR penuh berjalan pada setiap tingkat eksekusi
   termasuk AOT (tanpa jalan pintas null-saja).
3. Saat berhasil, `try_deref` / `deref_thin` mengembalikan `ThinRefGuard<T>`
   `affine` bercakupan (yang mengimplementasikan `Deref<Target = T>`, `as_ref`,
   `as_ptr`, `release`, dan `Drop`) yang menahan slot hazard terpublikasi
   di seluruh pembacaan hingga di-drop, secara statis mengikat pinjaman turunan
   pada cakupan guard tersebut.
4. `Heap<T>.drop` dan `cbgr_dealloc` mengoordinasikan penarikan melalui
   `core/mem/hazard.vr`: generasi segera dicabut sementara penghancuran
   muatan dan dealokasi fisik ditunda jika ada slot hazard yang
   melindungi target, lalu direklamasi secara deterministik ketika guard pelindung
   terakhir di-drop.

## Opcode VBC per tingkat {#vbc-opcodes-per-tier}

Setiap tingkat diturunkan ke instruksi VBC yang berbeda sehingga keputusan tingkat
bertahan sepanjang jalur dari kompilator ke eksekutor:

| Opcode | Hex | Tingkat | Perilaku runtime |
|--------|-----|---------|------------------|
| `Ref` | 0x70 | 0 | buat referensi terkelola Tingkat 0 (`&src`) |
| `RefMut` | 0x71 | 0 | buat referensi terkelola mutabel Tingkat 0 (`&mut src`) |
| `Deref` | 0x72 | — | dereferensi dengan validasi CBGR (target `< 15 ns`) |
| `DerefMut` | 0x73 | — | dereferensi mutabel dengan validasi CBGR |
| `ChkRef` | 0x74 | — | guard validasi eksplisit |
| `RefChecked` | 0x75 | 1 | 0 ns — terbukti aman oleh kompilator |
| `RefUnsafe` | 0x76 | 2 | 0 ns — tidak aman, disahkan pengguna |
| `DropRef` | 0x77 | — | melepas referensi (pencatatan) |

Backend harus mempertahankan tingkat dan alamat nilai yang direferensikan
saat menurunkan instruksi ini. Referensi ke sebuah bidang harus
tetap mengalamatkan bidang tersebut ketika diteruskan ke fungsi lain; isinya
bukan pengganti alamatnya. Lihat
**[Internal CBGR → opcode tingkat VBC](/id/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Model promosi analisis pelolosan {#escape-analysis-promotion-model}

Rangkaian analisis pelolosan kompilator (`verum_cbgr`) mengklasifikasikan
setiap referensi ke dalam salah satu dari empat status pelolosan:

| Status | Arti | Keputusan tingkat |
|--------|------|-------------------|
| `NoEscape` | referensi terbukti tetap lokal | → Tingkat 1 (`RefChecked`) |
| `MayEscape` | tidak konklusif | → Tingkat 0 (`Ref`) |
| `Escapes` | disimpan ke lokasi heap, dikembalikan, dll. | → Tingkat 0 (`Ref`) |
| `Unknown` | analisis gagal | → Tingkat 0 (`Ref`, konservatif) |

Hanya `NoEscape` yang memenuhi syarat untuk promosi. Analisis alias SMT
(`smt_alias_verification.rs`) dipanggil ketika analisis yang lebih sederhana
tidak konklusif. Laju promosi tipikal pada kode idiomatik: 60–95 %.

## Contoh terapan — ketiga tingkat {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Tingkat 0 (&T): referensi `data` dapat lolos ke Logger
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Tingkat 1 (&checked): kompilator membuktikan `record` tidak dapat
        // lolos dari badan perulangan. Tidak ada overhead CBGR di sini.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Tingkat 2 (&unsafe): pointer mentah ke buffer terpetakan memori.
    // Kita tahu buffer hidup lebih lama daripada pemanggilan ini karena pemanggil
    // memegang guard mmap.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## Lihat juga {#see-also}

- **[Model memori](/id/docs/language/memory-model)** — kepemilikan,
  mutabilitas, drop, internal alokator.
- **[CBGR](/id/docs/language/cbgr)** — cara kerja pemeriksaan generasional.
- **[Internal CBGR](/id/docs/architecture/cbgr-internals)** — tata letak
  header, sistem 8-bit kapabilitas, rangkaian analisis waktu kompilasi.
- **[Buku panduan → referensi](/id/docs/cookbook/references)** — kapan menggunakan
  setiap tingkat dalam praktik.
