---
sidebar_position: 8
title: "Tipe Linear & Afine"
description: "Sumber daya tepat-satu-kali dan paling-banyak-satu-kali pada tingkat tipe, ditegakkan pada waktu kompilasi tanpa biaya waktu-jalan."
locale: "id"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/id/docs/language/linearity"
---

# Linearitas — tipe linear dan afine {#linearity-linear-and-affine-types}

> **Ringkasnya.** Nilai *linear* harus dikonsumsi **tepat satu kali**. Nilai
> *afine* dapat dikonsumsi **paling banyak satu kali**. Nilai biasa
> bersifat **tak terbatas** (digunakan nol kali atau lebih). Linearitas adalah
> properti waktu-kompilasi — properti ini menghilang pada waktu-jalan.

```verum
type affine FileHandle is { fd: Int };   // boleh dibuang, tidak boleh diduplikasi
type linear Promise<T> is { pending: Shared<Cell<T>> }; // harus diselesaikan
type Point is { x: Int, y: Int };        // biasa — duplikasi/buang dengan bebas
```

:::caution{title="Pembersihan sumber daya"}
Pengubah sumber daya membatasi bagaimana suatu nilai boleh digunakan; mereka tidak, dengan
sendirinya, menjamin bahwa destruktornya berjalan dengan benar pada setiap jalur
eksekusi. Baik interpreter maupun AOT asli mendukung destrukturisasi
tuple afine dan linear yang dimiliki (`let (key, value) = entry;`, termasuk parsial
`(key, _)`), dan interpreter mendukung pemindahan dari variabel lokal afine
yang terselesaikan ke dalam rekaman dan varian. Pemanggilan generik, kepemilikan pool, dan penghancuran
otomatis secara umum pada program asli masih belum lengkap. Periksa kontrak
pembersihan API yang bersangkutan sebelum mengandalkan keluarnya cakupan untuk menutup pegangan atau
melepaskan kunci. Lihat [status implementasi](#implementation-status).
:::

## Mulai cepat {#quick-start}

Deklarasikan sumber daya `affine` (dibuang secara aman saat keluar cakupan) bersama sumber daya
`linear` (`OneTimeTicket`) yang harus dikonsumsi tepat satu kali oleh `redeem`:

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## Mengapa linearitas? {#why-linearity}

Sebagian besar sistem tipe melacak **apa** suatu nilai itu. Linearitas menambahkan
pertanyaan yang ortogonal: **berapa kali** Anda boleh menggunakannya. Itulah
tepatnya pertanyaan yang Anda ajukan ketika suatu nilai merepresentasikan sebuah *sumber daya*:

| Sumber daya | Masalah tanpa linearitas | Kontrak sumber daya yang diinginkan |
|---|---|---|
| Pegangan berkas | Penutupan ganda / kebocoran | Penutupan berjalan **tepat** (linear) atau **paling banyak** (afine) satu kali |
| Penjaga kunci | Membuka kunci dua kali / tidak pernah | `MutexGuard` tidak dapat lolos dari wilayah yang mengambil kunci |
| Koneksi jaringan | Kebocoran soket | Setiap `Connection` berakhir pada `.close()` — secara statis |
| Transaksi basis data | Commit ganda tak disengaja | `Tx` dikonsumsi oleh `commit()` atau `rollback()`, tidak pernah keduanya |
| Nonce kriptografis | Penggunaan ulang nonce | `Nonce` bersifat linear — penggunaan ulang adalah galat tipe |
| Kapabilitas fisik | Duplikasi tak disengaja | `AdminToken` digunakan sekali per operasi |
| Penyangga GPU | Free-after-unmap | Pemetaan mengonsumsi penyangga, lepas-peta memulihkannya |
| Pengirim sekali pakai | Mengirim dua kali | `oneshot.Sender<T>` berpindah ke `.send(v)` dan lenyap |

Jawaban Verum — terinspirasi oleh **teori tipe substruktural** (Girard,
Wadler) dan **Linear Haskell** — adalah atribut kelas satu pada
definisi tipe. Kompilator kemudian menolak membiarkan Anda menduplikasi atau
membuang nilai yang tidak seharusnya diduplikasi atau dibuang.

### Dibandingkan dengan alternatif {#compared-with-alternatives}

| Pendekatan | Keterbatasan | Verum |
|---|---|---|
| Move/borrow Rust | Linearitas bersifat implisit — setiap tipe non-`Copy` bersifat afine, tidak ada cara melarang drop. Trait `Drop` berjalan saat keluar cakupan. | `linear` eksplisit memaksa konsumsi; `affine` cocok dengan bawaan Rust. |
| `unique_ptr` C++ | Tanpa duplikasi, tetapi destruktor yang disisipkan kompilator berarti Anda **selalu** men-drop — tidak ada pemeriksaan "harus dikonsumsi". | `linear` membuktikan konsumsi secara statis. |
| `LinearTypes` Haskell | Linearitas berada pada panah (`a %1 -> b`), bukan pada tipe. Bertele-tele untuk dirambatkan. | Linearitas pada **tipe** — merambat otomatis melalui rekaman/varian. |
| Tipe sesi (mis. `session-haskell`) | DSL terpisah, sulit dicampur dengan kode normal. | Tipe sesi menjadi nilai linear biasa — satu model. |
| Pengelola sumber daya waktu-jalan | Penutupan ganda tertangkap pada waktu-jalan, jika tertangkap. | Tertangkap oleh pemeriksa tipe sebelum program berjalan. |

## Tiga jenis sumber daya {#the-three-resource-kinds}

Setiap tipe di Verum memiliki **jenis sumber daya** (*resource kind*) — klasifikasi yang
diturunkan kompilator dari definisi tipe.

```
ResourceKind = Copy      // penggunaan tak terbatas
             | Affine    // paling banyak satu kali
             | Linear    // tepat satu kali
```

Aturan:

- Nilai biasa memiliki penggunaan **tak terbatas**. Untuk batasan `T: Copy`,
  pemeriksa memverifikasi implementasi `Copy` kanonik terhadap
  medan tersimpan dan muatan (*payload*) varian. Referensi tak-dapat-diubah dapat
  diduplikasi. Referensi eksklusif serta muatan afine atau linear
  ditolak. Medan generik bertipe `T` memerlukan bukti bahwa `T: Copy`.
  Spesialisasi `Drop` dapat hidup berdampingan ketika argumen tipenya mengecualikan
  setiap kasus yang dicakup oleh `Copy`.
- Suatu tipe bersifat **Afine** jika dideklarasikan `affine` **atau** ada medannya
  yang bersifat Afine.
- Suatu tipe bersifat **Linear** jika dideklarasikan `linear` **atau** ada medannya
  yang bersifat Linear.

Inilah *aturan penularan* (*contagion rule*): kontainer struktural **mewarisi**
disiplin sumber daya terkuat dari muatan mana pun. Hal inilah yang membuat
linearitas dapat dikomposisikan tanpa anotasi.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile secara otomatis Afine — muatan Some bersifat Afine
```

## Sintaksis {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Meskipun Verum hanya menetapkan `let`, `fn`, dan `is` sebagai kata kunci
kosakata intinya, baik `linear` maupun `affine` adalah token tercadang dalam
leksikal (lexer) dan ditolak pada posisi pengikatan variabel (`E071`).

### Contoh sintaksis {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// generik dengan konten yang sadar linearitas
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> secara otomatis Linear karena penularan.
```

## Contoh pertama — berkas yang tak terlupakan ditutup {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f telah dipindahkan ke pemanggilan ini; f dikonsumsi.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

Menggunakannya:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // pinjam, tidak mengonsumsi
    close(f);                    // dikonsumsi tepat di sini
    // close(f); // GALAT: f sudah dikonsumsi
}
```

Jika Anda lupa `close(f)`, `f` sekadar *dibuang* (*dropped*) — yang diizinkan oleh `affine`.
Jika Anda ingin menjadikan penutupan **wajib**, deklarasikan secara
linear:

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // GALAT di akhir cakupan: f adalah nilai linear dan belum dikonsumsi
}
```

Program yang sama kini menolak untuk dikompilasi hingga Anda memanggil `close(f)`
pada setiap jalur alur kontrol.

## Memindahkan, meminjam, mengonsumsi {#moving-borrowing-consuming}

Tiga operasi ada pada nilai mana pun; linearitas mengubah mana yang
diperbolehkan.

| Operasi | Copy | Affine | Linear |
|---|---|---|---|
| Salin implisit `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| Pindah `let b = a; use(b)` | ✓ | ✓ | ✓ |
| Buang (akhir cakupan, tanpa pengonsumsi) | ✓ | ✓ | ✗ |
| Pinjam `&a` / `&mut a` | ✓ | ✓ | ✓ |
| Pencocokan pola tanpa pengikatan | ✓ | ✓ | ✗ |

Peminjaman **selalu** diperbolehkan terlepas dari linearitas. Sebuah
referensi tidak pernah mengonsumsi targetnya:

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` menerima referensi bersama; pemanggil masih memiliki koneksi
linear tersebut setelah pemanggilan kembali.

## Mengonsumsi dengan pencocokan pola {#consuming-by-pattern-matching}

Mendestrukturisasi rekaman linear mengonsumsinya dan menghasilkan medan-medannya
secara terpisah, masing-masing dengan jenis sumber dayanya sendiri:

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o dikonsumsi; slot bersifat Linear
    slot.take().unwrap()         // slot dikonsumsi di sini
}
```

Untuk tipe *varian* linear, setiap cabang pada `match` harus mengonsumsi
muatannya:

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // mengonsumsi sock
    Live(conn)      => conn.shutdown(),  // mengonsumsi conn
    Closed          => {},                // tidak ada yang perlu dikonsumsi
}
```

Kompilator memverifikasi bahwa **setiap** cabang mempertanggungjawabkan muatannya.
Melewati cabang tanpa mengonsumsi muatan adalah galat tipe
(linear) atau peringatan (afine + `@must_use`).

## Memecah nilai linear {#splitting-a-linear-value}

Terkadang satu nilai linear perlu menjadi dua, misalnya pemecahan
koneksi dupleks penuh menjadi pembaca (*reader*) dan penulis (*writer*):

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

Kedua belahan yang dikembalikan mewarisi linearitas, sehingga pemanggil tetap harus
mengonsumsi masing-masingnya.

Mendestrukturisasi tuple afine atau linear yang dimiliki dan bernamai (`let (key, value) = entry;`,
termasuk pola parsial seperti `let (key, _) = entry;` dan alias tipe
transparan) memindahkan kepemilikan setiap konstituen yang terikat secara langsung tanpa mengkloning
dan memberhentikan konstituen yang dilewati saat keluar cakupan baik pada AOT Tingkat 0 maupun Tingkat 1.
Memindahkan konstituen afine atau linear keluar dari pinjaman yang didereferensikan atau
melalui pemindahan medan yang tidak sah tetap ditolak.

## Meminjam nilai linear {#borrowing-a-linear-value}

Linearitas **tidak** merusak referensi. `&T` atau `&mut T` ke suatu
`T` linear tetap merupakan pinjaman yang dapat disalin dengan bebas selama masa hidupnya:

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db masih hidup dan linear; harus dikonsumsi di bawah
    db.close();
}
```

Aturan praktisnya: **linearitas mengatur kepemilikan, referensi mengatur
masa hidup.** Keduanya berkomposisi secara ortogonal, dan CBGR (sistem referensi
generasional berbasis kapabilitas) membuat sisi masa hidup aman
tanpa GC.

## Panah fungsi linear {#linear-function-arrows}

Verum menggunakan linearitas tingkat-tipe, bukan tingkat-panah. Namun ada satu
kasus di mana panah menjadi penting: **pengonsumsi tingkat-tinggi**. Closure
yang mengonsumsi argumen linear tidak dapat diduplikasi dengan sendirinya atau
argumen tunggalnya akan dikonsumsi dua kali. Kompilator menginferensikannya
secara otomatis:

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// Closure yang dilewatkan diperlakukan sebagai penangkap-linear jika ia memindahkan
// nilai linear ke dalam lingkungannya.
```

Anda jarang perlu memikirkan hal ini secara eksplisit; aturan penangkapan closure
membuat jenis yang tepat muncul dengan sendirinya.

## Linearitas dan async {#linearity-and-async}

Sebuah `async fn` yang menerima parameter linear mengonsumsinya satu kali saat
dipanggil. Melahirkan tugas (*spawning a task*) yang menangkap data linear
menghasilkan pegangan tugas yang tidak dapat ditunggu (`await`) atau diduplikasi
lebih dari satu kali:

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // GALAT: tugas menangkap data linear dan sudah di-await
}
```

Tugas atau `Future<T>` yang menangkap data linear mewarisi linearitas dan
harus dikonsumsi satu kali.

## Pola: API linear kanonik {#patterns-canonical-linear-apis}

### Typestate melalui parameter `self` linear {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

Setiap transisi **mengonsumsi** keadaan lama dan **menghasilkan**
keadaan baru. Kompilator membuktikan bahwa Anda tidak akan pernah dapat mengirim pada
koneksi yang tertutup atau menutup dua kali.

### Builder dengan kelengkapan waktu-kompilasi {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

`.build()` hanya dapat dipanggil setelah `.host(..)` dan `.auth(..)`.
Builder perantara bersifat linear, sehingga Anda tidak dapat membuangnya
di tengah jalan.

### Kanal sekali pakai {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // mengonsumsi Sender, tidak dapat mengirim dua kali
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### Token kapabilitas {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n dikonsumsi; mustahil digunakan ulang
    ...
}
```

Penggunaan ulang nonce — kesalahan fatal kriptografi klasik — menjadi *galat
tipe*. Tanpa pemeriksaan waktu-jalan, tanpa disiplin tinjauan kode.

## Interaksi dengan fitur lain {#interaction-with-other-features}

### Dengan tipe penyempurnaan {#with-refinement-types}

Linearitas dan penyempurnaan bersifat ortogonal. Anda dapat memiliki tipe linear
yang disempurnakan:

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

Penyempurnaan diperiksa oleh SMT; linearitas diperiksa oleh
pelacak sumber daya. Keduanya tidak saling menggantikan.

### Dengan sistem konteks {#with-context-system}

Nilai linear yang mengalir melewati batas konteks tetap bersifat linear:

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx dikonsumsi oleh action, atau action mengalami galat
}
```

### Dengan CBGR (referensi tiga-tingkat) {#with-cbgr-three-tier-references}

Referensi tidak mengonsumsi, terlepas dari tingkatnya:

| Referensi | Interaksi dengan `T` linear |
|---|---|
| `&T` | Meminjam `T` linear tanpa mengonsumsi. Masa hidup dikelola oleh CBGR. |
| `&mut T` | Meminjam secara eksklusif; pemanggil memperoleh kembali kepemilikan setelah peminjaman berakhir. |
| `&checked T` | Semantik yang sama; bukti masa hidup waktu-kompilasi. |
| `&unsafe T` | Pemanggil harus mendokumentasikan secara manual mengapa peminjaman tidak melanggar linearitas. |

### Dengan copattern {#with-copatterns}

Aliran `cofix` dapat menghasilkan nilai linear jika pengonsumsinya menggerakkannya
secara linear. Beginilah cara generator `async` menjaga semantik
sekali pakai (*one-shot*).

## Jebakan umum {#common-pitfalls}

### "Saya tidak bisa menggunakan `match` karena setiap cabang memindahkan nilainya" {#i-can-t-use-match-because-every-arm-moves-the-value}

Memang itulah tujuannya. Jika setiap cabang memindahkan nilai linear keluar,
kompilator puas. Jika beberapa cabang tidak mengonsumsi, Anda mendapatkan
galat — dan itu adalah bug nyata: kebocoran sumber daya pada jalur tersebut.

### "Saya perlu berbagi nilai linear antar tugas" {#i-need-to-share-a-linear-value-between-tasks}

Anda tidak bisa — itu akan melanggar konsumsi tunggal. Bungkus dalam
`Shared<Cell<T>>` atau lewatkan melalui kanal ke tugas pengonsumsi.
"Kepemilikan bersama" dan "linearitas" saling bertentangan; nilai linear
dimiliki oleh tepat satu pengonsumsi.

### "Saya ingin linear, tetapi medan saya `Int`, yang bersifat Copy" {#i-want-linear-but-my-field-is-int-which-is-copy}

Linearitas merambat **ke atas**, bukan **ke bawah**. Rekaman linear dapat
berisi medan `Copy`; membaca medan-medan tersebut dengan pencocokan pola mengonsumsi
rekaman dan melepaskan primitifnya. Primitif tersebut kemudian dapat digunakan
secara bebas.

### "`Drop` menjalankan destruktor untuk saya di Rust, mengapa Verum berbeda?" {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

`linear` di Verum secara khusus melarang kemudahan ini karena
**drop diam-diam menyembunyikan bug**. Jika Anda menginginkan pembersihan otomatis saat keluar
cakupan, gunakan `affine` ditambah atribut `@must_use` — kompilator
akan memperingatkan Anda tetapi tidak menghentikan Anda.

### "Saya lupa mengonsumsi di salah satu cabang `if`" {#i-forgot-to-consume-in-one-branch-of-an-if}

Pemeriksa sumber daya mensyaratkan nilai linear dikonsumsi di sepanjang **setiap**
jalur alur kontrol yang dapat dijangkau. Jika satu cabang mengonsumsi `tx` (misalnya,
`tx.commit()`) dan cabang lain melewatinya tanpa mengonsumsinya, kompilator
menolak fungsi tersebut. Konsumsilah `tx` di setiap cabang (`tx.commit()` atau
`tx.rollback()`), atau pindahkan pemanggilan pengonsumsi setelah ekspresi `if`.

## Linearitas dan generik {#linearity-and-generics}

Generik atas `T: Any` diperbolehkan terlepas dari jenis sumber daya
`T`, tetapi kompilator merambatkan kendala jenis:

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

Jika dipanggil dengan `T` linear, argumen `v` harus mengalir ke tepat
satu penggunaan — dalam hal ini, ke dalam `Some(v)`, yang merupakan satu penggunaan. Kode
generik tidak peduli; instansiasinya yang peduli.

Untuk mensyaratkan suatu jenis secara eksplisit, gunakan **batasan linearitas**:

```verum
fn drop_silently<T: Affine>(_: T) {}
// hanya dapat dipanggil ketika T adalah Copy atau Affine, tidak pernah Linear
```

Fungsi yang membutuhkan duplikasi implisit dari parameter yang tidak diketahui dapat
mensyaratkan `T: Copy`. Pemanggil harus menyediakan deklarasi yang cocok.

Antarmuka deklarasi yang dikompilasi mempertahankan tipe parameter sumber dan hasil
secara terpisah dari konvensi pemanggilan yang terhapus (*erased*). Oleh karena itu, hasil konstruktor dan batasan
callable dapat menyediakan saksi kepemilikan generik setelah serialisasi,
penautan (*linking*), dan spesialisasi. Bukti deklarasi yang hilang tetap tidak diketahui; tipe
kembalian yang terhapus atau petunjuk tipe tekstual tidak dapat mengesahkan transfer kepemilikan.
Pelestarian metadata ini tidak menetapkan pembersihan generik yang lengkap ataupun
cakupan destruktor asli.

## Linearitas dan protokol {#linearity-and-protocols}

Metode protokol dapat menerima `self`, `&self`, atau `&mut self`. Pada tipe
linear, `fn(self)` **mengonsumsi** penerimanya:

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // mengonsumsi
    fn size(&self) -> Int { fs_size(self.fd) } // meminjam
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

Protokol yang ingin dapat diimplementasikan oleh tipe linear harus
mendeklarasikan penerimanya dengan hati-hati — jika tidak, pengimplementasi tidak dapat
menyediakan metodenya.

## Status implementasi {#implementation-status}

| Fitur | Status | Catatan |
|---|---|---|
| `type_def` `linear` / `affine` | **Stabil** | dideklarasikan pada tingkat tipe |
| Pelacakan jenis sumber daya | **Stabil** | tiga jenis: Copy / Affine / Linear |
| Aturan penularan (jenis yang digerakkan oleh medan) | **Stabil** | rekaman mewarisi jenis medan yang paling ketat |
| Konsumsi-sekali pada `self` linear | **Stabil** | ditegakkan dalam inferensi |
| Drop-check di seluruh cabang `if`/`match` | **Matang** | setiap cabang harus mengonsumsi / memindahkan secara setara |
| Drop-check di seluruh perulangan | **Eksperimental** | dicakup oleh rangkaian uji linearitas |
| Batasan jenis `Linear` / `Affine` dalam generik | **Eksperimental** | pengurai memahaminya, inferensi parsial |
| Destrukturisasi tuple afine dan linear | **Didukung** | variabel lokal yang dimiliki dan bernamai, parameter, `(k, _)` parsial, dan alias transparan di AOT Tingkat 0 dan Tingkat 1 |
| Pemindahan afine ke dalam rekaman dan varian | Parsial | deklarasi lokal terselesaikan di interpreter; kepemilikan generik masih belum lengkap |
| Penghancuran asli otomatis | Belum lengkap | pengubah sumber daya bukan jaminan eksekusi destruktor asli |
| Panah polimorfik-linearitas | Tidak didukung | — |

Perlengkapan (*fixtures*) kesesuaian berada di bawah `vcs/specs/L0-critical/memory-safety/`
(termasuk `cbgr-analysis/linear_types.vr` dan
`linear_unconsumed_on_one_branch.vr`). Pemeriksaan penggunaan waktu-kompilasi dan
pembersihan waktu-jalan adalah persyaratan terpisah; lolos satu hal tidak
menetapkan hal lainnya.

## Tanya Jawab {#faq}

**Apakah linearitas diwarisi oleh `&T`?** Tidak. Referensi selalu
tak terbatas; hanya pemilik yang mendasarinya yang dilacak.

**Dapatkah saya mengimplementasikan `Clone` untuk tipe linear?** Ya. `clone` eksplisit
dapat membangun sumber daya baru yang membawa kewajiban konsumsinya sendiri.
Mendeklarasikan penanda `Copy` kanonik pada penyimpanan linear yang sama menghasilkan E405.

**Apakah linearitas memengaruhi kinerja waktu-jalan?** Tidak. Ini adalah
disiplin waktu-kompilasi. Kode yang dihasilkan identik dengan apa yang akan ditulis
secara manual oleh pemrogram Rust.

**Bagaimana dengan `Shared<T>` dan `Heap<T>`?** `Shared<T>` dihitung
referensinya sehingga dapat diduplikasi, oleh karena itu tidak dapat membungkus muatan
linear secara langsung. `Heap<T>` adalah kotak pemilik unik dan secara bebas
membawa muatan linear.

**Apa bedanya dengan kepemilikan milik Rust?** Tipe non-`Copy` di Rust
sudah bersifat afine — hanya-pindah (*move-only*), dapat di-drop. Verum
menambahkan tingkat **linear** untuk tipe yang harus dikonsumsi, dan menjadikan
kedua tingkat tersebut deklarasi kelas satu pada tipe.

**Dapatkah saya mencampur medan linear dan non-linear?** Ya. Jenis
rekaman adalah jenis terkuat dari medan-medannya. Membaca medan non-linear dengan
pencocokan pola mengonsumsi rekaman tersebut.

## Lihat juga {#see-also}

- [Referensi dan CBGR](./references.md) — bagaimana peminjaman berinteraksi dengan linearitas.
- [Model memori](./memory-model.md) — semantik move/copy/drop di Verum.
- [Resep buku panduan typestate](../cookbook/shape-safe.md) — contoh typestate lengkap.
- [Sistem konteks](./context-system.md) — injeksi dependensi yang ramah linearitas.
