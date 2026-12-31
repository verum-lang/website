---
sidebar_position: 1
title: io
description: Berkas, path, stdio, proses, protokol Read/Write, I/O terbuffer.
status: partial
status_detail: "Kesesuaian interpreter mencakup jalur khusus-data dan jalur konstruksi di seluruh submodul I/O. Operasi baca/tulis/geser pada Reader, Writer, Cursor, dan File masih dibatasi oleh pengiriman metode yang peka terhadap cakupan mount. I/O langsung dan eksekusi proses memerlukan cakupan pengujian terpisah."
status_defects:
  - area: "io.protocols"
    summary: "Pengiriman adaptor Read/Write bawaan dan regresi alias Cursor lulus di bawah interpreter; kesetaraan Tier-1 asli masih menunggu verifikasi penuh"
  - area: "io.file"
    summary: "Syscall File Windows mengikat pembungkus kernel32/common pada tingkat sumber; eksekusi waktu jalan asli pada runner Windows belum terverifikasi"
  - area: "io.fs"
    summary: "FileType mengekspos 4 varian (File, Dir, Symlink, Unknown) alih-alih seluruh tipe berkas khusus POSIX"
  - area: "io.process"
    summary: "Command.{spawn,output,status} mengembalikan Result<_, Text> alih-alih IoResult<T>; Output.stdout mengembalikan Text alih-alih byte mentah"
  - area: "io.engine"
    summary: "Polling I/O asinkron melalui IoEngine.poll masih bersifat parsial di berbagai platform"
locale: "id"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/id/docs/stdlib/io"
---

# `core.io` — Berkas, path, aliran, proses {#core-io-files-paths-streams-processes}

I/O berkas, manipulasi path, aliran standar, proses anak, aliran terbuffer,
dan keluarga protokol `Read`/`Write`/`Seek`/`BufRead`. `core.io` berada di
**Ring 2 (`data`)**; protokol I/O asinkron (`AsyncRead`, `AsyncWrite`,
`AsyncBufRead`) berada di [`core.async.io_protocols`](/id/docs/stdlib/async) (Ring 3).

### Preludium (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` mengekspor ulang:

- **Galat:** `IoError`, `IoResult`
- **Protokol sinkron:** `Read`, `Write`, `BufRead` (`AsyncRead` dan `AsyncWrite` berada di `core.async.io_protocols`, bukan `core.io.prelude`)
- **Tipe:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Fungsi:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir`, dan (di Linux, macOS, serta Windows) `read_dir`

Pada tingkat payung `core.io`, `core.io.copy` adalah pembantu salin-aliran dari
`core.io.buffer` (gunakan `core.io.fs.copy` untuk penyalinan berkas-ke-berkas),
dan `Cursor<T>` di-mount dari `core.io.buffer`.

## Memilih abstraksi I/O {#choosing-an-io-abstraction}

| Kebutuhan | Gunakan | Permukaan utama |
| --- | --- | --- |
| Aliran byte atau baris generik dan klasifikasi galat I/O terstruktur | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Membuka, membuat, membaca, atau menulis berkas OS dengan bendera eksplisit | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Mengurangi overhead syscall atau bergeser (seek) di dalam buffer byte dalam-memori | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Memanipulasi path, menelusuri direktori, dan memeriksa izin/metadata | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Aliran konsol standar atau menjalankan proses anak OS eksternal | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Aliran asinkron non-pemblokiran atau multipleksing event platform (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/id/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Mulai cepat {#quick-start}

```verum
mount core.io.path.{Path, PathBuf};
mount core.io.buffer.{BufferCursor, DEFAULT_BUF_CAPACITY};
mount core.io.protocols.{IoErrorKind, StreamError, SeekFrom};

fn main() {
    let mut dir = PathBuf.from(&"/var/log");
    dir.push(&Path.from_str(&"verum"));
    dir.push(&Path.from_str(&"app.log"));
    let path = dir.as_path();
    assert_eq(path.file_name().unwrap(), "app.log");
    assert_eq(path.extension().unwrap(), "log");

    let mut cursor = BufferCursor.new([0x48_u8, 0x69_u8]);
    assert_eq(cursor.position(), 0);
    cursor.set_position(2);
    assert_eq(cursor.position(), 2);

    let err = StreamError.new(IoErrorKind.NotFound);
    assert(err.kind() is IoErrorKind.NotFound);
    let _seek = SeekFrom.Start(0);
    assert_eq(DEFAULT_BUF_CAPACITY, 8192);
}
```

## Resep I/O umum {#common-io-recipes}

| Tugas | API | Modul |
|---|---|---|
| Membaca atau menulis seluruh berkas | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Menyangga pembacaan/penulisan kecil berulang | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Penyangga bita dalam-memori dengan *seek* | `BufferCursor<T>` (alias `Cursor<T>`) | `core.io.buffer` |
| Membangun dan memeriksa jalur sistem berkas | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Menelusuri direktori dan memeriksa metadata | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Meluncurkan proses anak | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| I/O aliran asinkron non-pemblokiran | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Status submodul {#submodule-status}

| Modul | Status | Rangkaian kesesuaian |
|---|---|---|
| `protocols.vr` | **parsial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind` (20 varian), `StreamError`, `SeekFrom`, pemetaan errno POSIX, dan `IoResult` tercakup; beberapa pengiriman metode protokol masih dibatasi oleh pembayangan nama polos (*bare-name shadowing*). |
| `buffer.vr` | **parsial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — konstanta kapasitas buffer (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) dan konstruksi `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter`. |
| `path.vr` | **parsial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — antarmuka tak-berubah `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), varian `Component`, serta konstruksi `PathBuf` dan mutasi `push`. |
| `stdio.vr` | **parsial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — fungsi pabrik (`stdin`/`stdout`/`stderr`), pembungkus kunci, dan `print`/`println`/`eprint`/`eprintln`; pembungkus kunci bertindak sebagai pegangan penanda tanpa eksklusi mutual. |
| `file.vr` | **parsial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — konstanta `O_*`, pembangun fasih `OpenOptions`, pabrik `File.options`, dan pengikatan syscall lintas platform Linux/macOS/Windows (pengujian waktu jalan saat ini berjalan pada host POSIX). |
| `fs.vr` | **parsial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 varian), bolak-balik mode `Permissions`, serta operasi direktori/metadata/`ReadDir` POSIX dan Windows. |
| `process.vr` | **parsial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 varian), `ExitStatus` di atas pengkodean `waitpid` POSIX, dan pembangun fasih `Command`. |
| `core.async.io_protocols` | **parsial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — Konstruksi future baca, tulis, dan flush, serta polling `WriteFuture<W>.await` termiliki di berbagai kondisi tertunda, progres parsial, buffer kosong, `WriteZero`, dan galat I/O. |
| `engine.vr` | **parsial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — konstanta kapasitas dan hukum bendera `Read`/`Write`/`ReadWrite` pada `IoEvent`. |
| `mod.vr` | **parsial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — alias `IoError` untuk `StreamError` dan keterjangkauan `IoErrorKind` / `SeekFrom` / `IoResult` / `print` melalui `core.io.*`. |

| Berkas sumber | Isinya |
|---|---|
| `protocols.vr` | Protokol `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 varian), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (dan kunci); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 varian: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 varian: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; operasi sistem berkas (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (alias `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 varian: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; multiplekser per-platform (kqueue / epoll / IOCP) |

---

## Tipe galat {#error-types}

```verum
type StreamError is {
    kind: IoErrorKind,
    message: Maybe<Text>,
};

type IoErrorKind is
    | NotFound           // ENOENT
    | PermissionDenied   // EACCES
    | ConnectionRefused  // ECONNREFUSED
    | ConnectionReset    // ECONNRESET
    | ConnectionAborted  // ECONNABORTED
    | NotConnected       // ENOTCONN
    | AddrInUse          // EADDRINUSE
    | AddrNotAvailable   // EADDRNOTAVAIL
    | BrokenPipe         // EPIPE
    | AlreadyExists      // EEXIST
    | WouldBlock         // EAGAIN
    | InvalidInput       // EINVAL
    | InvalidData
    | TimedOut           // ETIMEDOUT
    | WriteZero
    | Interrupted        // EINTR
    | UnexpectedEof
    | OutOfMemory        // ENOMEM
    | Unsupported
    | Other;             // penangkap semua (membawa medan message opsional)

type IoResult<T> is Result<T, StreamError>;

// Alias publik: IoError == StreamError. Kedua nama menerima nilai yang sama.
type IoError is StreamError;
```

### Konstruktor {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // kode stabil-POSIX tersemat
StreamError.from_errno(errno: Int) -> StreamError            // alias untuk from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // dari galat OS platform
```

### Pengakses {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### Tabel errno stabil-POSIX {#posix-stable-errno-table}

Kode-kode ini menghasilkan `IoErrorKind` yang identik di setiap platform:

| errno | kode | jenis |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Kode di luar tabel ini dikirim melalui `io_error_kind_from_os_code`,
yang dikondisikan dengan `@cfg` per platform — Linux dan macOS tumpang tindih
secara numerik dengan cara yang saling bertentangan (mis. Linux EAGAIN=11 bertabrakan dengan macOS
EDEADLK=11), sehingga satu tabel bersama akan salah mengklasifikasikan secara diam-diam. Lihat
[`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213) untuk pengirim per-platform selengkapnya.

---

## Protokol Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // bawaan
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // bawaan; coba ulang EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // bawaan
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Pembaca berantai memiliki kedua pembaca masukan. Pembacaan ke tujuan kosong
mengembalikan nol tanpa memanggil salah satu pembaca. Jika pembaca pertama mengembalikan
galat, pembacaan tak-kosong berikutnya mencobanya ulang. Begitu pembaca tersebut mengembalikan nol untuk
tujuan tak-kosong, seluruh data selanjutnya berasal dari pembaca kedua.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // bawaan; coba ulang EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // bawaan
}
```

Penulis dapat memperbarui keadaannya sendiri selama `write` atau `flush`. Peminjaman
penulis berakhir ketika metode kembali. Implementasi berbuffer memiliki
byte yang dibutuhkannya setelah pemanggilan.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // bawaan
    fn rewind(&mut self) -> IoResult<()>;                             // bawaan
    fn stream_len(&mut self) -> IoResult<Int>;                        // bawaan
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // bawaan
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` menambahkan byte ke daftar yang diberikan dan menyertakan pembatas pertama
yang cocok. Metode ini mengembalikan jumlah byte yang ditambahkan. Byte apa pun
setelah pembatas tetap tersedia untuk pembacaan berikutnya. Di akhir masukan,
metode ini mengembalikan nol bila tidak ada byte yang ditambahkan.

### Varian asinkron {#async-variants}

```verum
// core/async/io_protocols.vr — protokol-protokol ini berbasis POLL.
// Inilah yang Anda IMPLEMENTASIKAN, dan tidak satu pun metodenya berupa `async fn`.
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>)
        -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>)
        -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context)    -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

Gunakan `read_async(reader, input)`, `write_async(writer, bytes)`, dan
`flush_async(writer)` untuk membuat future. Menunggu (`await`) `write_async(writer, bytes)`
mengembalikan jumlah byte total atau galat I/O milik penulis.

Setiap pemanggilan `poll_write` memberi penulis sebuah daftar termiliki berisi
byte yang belum tertulis. Penulis dapat menyimpan daftar tersebut. Ketika mengembalikan
`Poll.Pending`, ia melaporkan progres nol. Poll berikutnya mencoba ulang jendela yang sama.
Ketika penulis melaporkan jumlah parsial positif, future membangunkan tugas
dan mengirim akhiran yang tersisa pada poll berikutnya. Masukan kosong selesai
dengan nol. Untuk masukan tak-kosong, jumlah nol menghasilkan `WriteZero`. Jumlah
negatif atau jumlah yang lebih besar dari jendela yang ditawarkan menghasilkan `InvalidData`.

Menunggu `WriteFuture<W>` termiliki — seperti `WriteFuture<TcpStream>.await` —
menyelesaikan keluaran `IoResult<Int>` secara langsung di berbagai alias tipe generik
dan yang diganti namanya saat dikompilasi terhadap arsip pustaka standar tertanam. Future
yang meminjam aliran atau buffer lokal alih-alih memiliki penulis dan buffernya
ditolak oleh pemeriksaan pinjaman (`E312`).

:::caution{title="Nama-nama praktis berada pada tipe konkret, bukan protokol"}

`AsyncRead`, `AsyncWrite`, dan `AsyncBufRead` adalah protokol berbasis poll;
`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async`, dan `AsyncLines` tidak ada pada
protokol tersebut. Metode praktis asinkron berada pada tipe konkret:

| Operasi | Metode | Tipe |
|---|---|---|
| Membaca baris berikutnya secara asinkron | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Membaca sisa byte secara asinkron | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Menulis seluruh byte secara asinkron | `write_all(&[Byte])` | `AsyncFile` |
| Membaca sisa teks UTF-8 secara asinkron | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` mengembalikan `Maybe<Text>` dengan `Maybe.None` menandakan EOF,
alih-alih jumlah byte dengan `0` menandakan EOF. Tulis loop eksplisit untuk
mengiterasi baris secara asinkron.

`AsyncFile` dan `BufReader<FdReader>.next_line_async` mengeksekusi I/O berkas
sinkron pada thread polling ("sync-under-async").

:::

`AsyncFile` membungkus operasi `File` sinkron pada thread polling; perutean
kesiapan `io_uring` / `kqueue` / IOCP secara langsung melalui
`core.io.engine.IoEngine.poll` masih bersifat parsial.

---

## Operasi berkas {#file-operations}

### Pembukaan {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // hanya-baca
File.create(path: &Text) -> IoResult<File>          // potong/buat untuk tulis
File.create_new(path: &Text) -> IoResult<File>      // gagal jika sudah ada

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // gagal jika sudah ada
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### Metode File {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Mengimplementasikan Read, Write, Seek, Drop, Clone
```

### Pembantu praktis (tingkat berkas) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

Payung `core.io` tingkat-atas mengekspor ulang `file.read` sebagai `read_file` dan
`file.write` sebagai `write_file` agar nama fungsi polos tidak membayangi metode
protokol `Read.read` atau `Write.write`.

`core.io.file.read_async(&path).await` mengembalikan urutan byte lengkap,
termasuk daftar kosong untuk berkas kosong. Membuka berkas yang tidak ada menghasilkan
galat I/O yang jenisnya `IoErrorKind.NotFound`.

`AsyncFile` memiliki deskriptornya. Keluar dari cakupan akan menutupnya. `get_ref()` dan
`get_mut()` meminjam `File` yang mendasarinya. `into_inner()` mengonsumsi pembungkus
dan memindahkan deskriptor yang terbuka ke `File` yang dikembalikan.

### Konstanta bendera pembukaan (stabil-POSIX) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Bit pengubah (CREAT/EXCL/TRUNC/APPEND) masing-masing merupakan himpunan bit-tunggal dan
saling lepas berpasangan — diverifikasi oleh `law_modifier_flags_pairwise_disjoint` dalam `core-tests/io/file/property_test.vr`.

---

## I/O Terbuffer {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // kapasitas bawaan 8192
BufReader.with_capacity(capacity: Int, R)           // dijepit ke MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // kapasitas bawaan 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // jumlah byte terbuffer
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // melakukan flush pada '\n'

// Pembantu
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` membaca hingga EOF dan menyelesaikan setiap penulisan sebelum membaca blok berikutnya.
Fungsi ini mengembalikan jumlah byte yang disalin. `read_all` mengembalikan byte sesuai urutan
sumber. Kedua pembantu mencoba ulang pembacaan yang terinterupsi, dan `write_all` bawaan
mencoba ulang penulisan yang terinterupsi. Pembaca atau penulis yang melaporkan jumlah negatif
atau lebih banyak byte daripada irisan yang diberikan menyebabkan `InvalidData`. Penulisan nol
sementara masih ada byte tersisa menyebabkan `WriteZero`.

Setelah penulisan singkat yang diikuti oleh galat, `BufWriter` mempertahankan akhiran yang
belum tertulis. Mencoba ulang `flush()` melanjutkan dari byte pertamanya. Jika `into_inner()`
mengembalikan `IntoInnerError`, metode `into_inner()`-nya memulihkan penulis berbuffer tersebut.

`LineWriter.write()` mengembalikan jumlah byte masukan yang diterimanya. Jika
flush gagal setelah menerima sebagian baris, penulisan berikutnya, flush eksplisit,
atau `into_inner()` melaporkan galat tersebut. Coba ulang mulai dari jumlah byte yang dilaporkan.

### Cursor {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` adalah alias kanonik untuk `BufferCursor<T>` di `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Untuk Cursor<List<Byte>>: mengimplementasikan Read + Write + Seek + BufRead.
```

Untuk daftar byte termiliki atau irisan byte pinjaman, membaca pada atau melampaui akhir mengembalikan nol serta mempertahankan posisi kursor dan byte tujuan. Posisi baca negatif mengembalikan `InvalidInput`. Untuk daftar termiliki, `fill_buf()` mengembalikan irisan kosong pada EOF, dan `consume(n)` memajukan posisi paling banyak sejumlah byte yang tersedia.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // pemanggil yang menutup
FdReader.from_owned_fd(fd: Int) -> FdReader         // drop yang menutup
r.raw_fd() -> Int

// Mengimplementasikan Read. Menjembatani ke verum_fd_read_chunk milik runtime
// yang menghormati percobaan ulang EINTR secara internal.
```

### Pemrosesan baris idiomatik {#idiomatic-line-processing-post-io-1}

> **Keterbatasan yang diketahui — hanya interpreter:** Di bawah kompilasi AOT,
> `BufReader.read_until` mengalami kegagalan pada baris pertama karena loop internal
> `available.iter().enumerate()` kehilangan konvensi referensi iterator dalamnya
> melalui adaptor generik. Oleh karena itu, pembacaan berorientasi-baris melalui
> `BufReader.lines()` hanya berlaku di interpreter; `read_to_string` dan
> `write` bekerja pada kedua tingkat.

```verum
fn process_lines(path: &Path) -> IoResult<Int> {
    let f = File.open(path.as_str())?;
    let mut reader = BufReader.new(f);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;
        if line.starts_with("ERROR") { count = count + 1; }
    }
    Result.Ok(count)
}
```

---

## Aliran standar {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Penguncian (pembungkus penanda — tidak menyediakan eksklusi mutual):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Fungsi cetak (bebas, tanpa IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Pembantu pembacaan {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // tanpa baris baru di akhir
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path dan PathBuf {#path-and-pathbuf}

`Path` adalah nilai Verum tak-berubah yang menyimpan `Text`; `PathBuf` adalah
padanannya yang dapat diubah. Keduanya merupakan UTF-8 yang valid.

### Konstruksi {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Inspeksi {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: diawali /  ; Windows: huruf-drive atau UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // alias untuk is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name tanpa ekstensi
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // per komponen
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // mengakses fs
p.is_file() -> Bool / p.is_dir() -> Bool           // gunakan fs.is_symlink(&p) untuk symlink
```

### Mutasi (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // menambahkan dengan pemisah
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // mengembalikan false jika berada di root
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // huruf drive Windows (mis. "C:") atau UNC
    | RootDir                   // "/" atau "\\" di awal
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some untuk Prefix/Normal, None untuk sisanya
c.to_text() -> Text             // RootDir → "/", CurDir → ".", dst.
```

`PathBuf.as_path()` mengembalikan `Path` termiliki. Pemanggil dapat menyimpannya setelah
buffer keluar dari cakupan. Mengubah buffer membiarkan teks path yang dikembalikan
tetap utuh.

### Kanonikalisasi {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // resolusi leksikal "." / "..", tanpa mengakses fs
fs.canonicalize(&path) -> IoResult<PathBuf>   // menyelesaikan symlink (mengakses disk)
```

Normalisasi leksikal mempertahankan byte UTF-8 dari setiap komponen path biasa. Ia menghapus `.` dan membatalkan komponen sebelumnya untuk setiap `..`. Path absolut berhenti di root-nya. Path relatif mempertahankan komponen `..` di awal, dan hasil kosong menjadi `.`. Di Unix, garis miring terbalik adalah karakter nama berkas biasa. Path Windows menggunakan awalan drive atau UNC dan menerima kedua jenis pemisah di antara komponen.

### Konstanta {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Operasi sistem berkas {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // mengikuti tautan simbolik
fs.symlink_metadata(&path) -> IoResult<Metadata>     // tidak mengikuti symlink
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // seperti mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // harus kosong
fs.remove_dir_all(&path) -> IoResult<()>            // rekursif
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // mengembalikan byte yang disalin
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // iterator DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // rekursif

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Impor `read_dir` dari `core.io.fs`, `core.io`, atau `core.io.prelude` di Linux,
macOS, dan Windows. Di FreeBSD iterator ini tidak tersedia. Implementasi Windows
menggunakan path lebar (*wide paths*) dan menolak nama UTF-16 yang cacat.
Penjelajahan direktori dan resolusi tautan di Windows belum memiliki
validasi menyeluruh (*end-to-end*).

Tautan menggantung (*dangling link*) memiliki metadatanya sendiri. Memanggil `symlink_metadata` pada tautan tersebut
mengembalikan nilai dengan `is_symlink()` aktif. Memanggil `metadata` mengembalikan
galat dari pencarian targetnya yang hilang.


### `Metadata` {#metadata}

```verum
m.len() -> Int
m.is_file() / m.is_dir() / m.is_symlink() -> Bool
m.file_type() -> FileType
m.permissions() -> Permissions
m.modified_secs() -> Int
m.accessed_secs() -> Int
m.created_secs() -> Int
m.is_readonly() -> Bool
```

### `FileType` {#filetype}

```verum
type FileType is
    | File
    | Dir
    | Symlink
    | Unknown;
```

| Metode | Mengembalikan |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Catatan:** `FileType` dengan 4 varian menyusutkan 8 tipe milik POSIX
> (perangkat blok / karakter / fifo / soket masuk ke `Unknown`). Pengguna
> yang membutuhkan himpunan lengkap harus memeriksa bit mode berkas platform melalui
> antarmuka stat tingkat-rendahnya. Uji `S_IS*` POSIX mendeskripsikan klasifikasi
> bit; pengujian tersebut sendiri tidak memerlukan penautan libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // dimasking-bit terhadap PERM_MASK (0o7777)
p.readonly() -> Bool                     // bit tulis pemilik (S_IWUSR) tidak aktif
p.set_readonly(readonly: Bool)
```

> **Catatan:** Didefinisikan di bawah `@cfg(unix)`; tidak ada padanan Windows yang disediakan.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

Penjelajahan direktori rekursif menghasilkan `IoResult<DirEntry>`.

---

## Proses {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // keluar secara normal dengan kode 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0 jika tidak dihentikan sinyal
es.code() -> Int                 // WEXITSTATUS, hanya bermakna jika is_exited()

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // pembangun fasih
type Child is { ... };
```

### Command {#command}

```verum
Command.new(program: Text) -> Command

c.arg(arg: Text) -> &mut Command
c.args(args: &[Text]) -> &mut Command
c.env(key: Text, val: Text) -> &mut Command
c.current_dir(dir: Text) -> &mut Command
c.stdout(cfg: Stdio) -> &mut Command
c.stderr(cfg: Stdio) -> &mut Command
c.stdin(cfg: Stdio) -> &mut Command

c.output() -> Result<Output, Text>
c.status() -> Result<ExitStatus, Text>
c.spawn() -> Result<Child, Text>
```

> **Keterbatasan yang diketahui:** Metode `Command` dan `run` mengembalikan `Result<_, Text>`
> alih-alih `IoResult<_>`, sehingga menjatuhkan nilai `IoErrorKind` terstruktur
> yang dibawa oleh bagian lain `core.io`.

### Child {#child}

```verum
child.id() -> Int
child.wait() -> Result<ExitStatus, Text>
child.try_wait() -> Result<Maybe<ExitStatus>, Text>
child.write_stdin(data: &[Byte]) -> Result<Int, Text>
child.close_stdin()
child.signal(sig: Int) -> Result<(), Text>
child.kill() -> Result<(), Text>           // SIGKILL / TerminateProcess
child.terminate() -> Result<(), Text>      // SIGTERM / TerminateProcess
child.wait_with_output() -> Result<Output, Text>
```

### Pembantu praktis run {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## Mesin I/O (`core.io.engine`) {#i-o-engine-core-io-engine}

Multipleksing I/O asinkron natif-platform melalui `kqueue` (macOS/BSD),
`epoll` (Linux), atau IOCP (Windows), dipasangkan dengan konfigurasi soket
tingkat rendah (`Socket`) dan operasi soket asinkron didukung mesin
(`AsyncSocket`). Digunakan secara internal oleh `core.net.*` dan jalur
perutean I/O non-pemblokiran.

### `IoEngine` dan `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // dijepit ke [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 blokir, 0 non-pemblokiran
e.is_ready(fd: Int, event: IoEvent) -> Bool         // uji kesiapan non-konsumsi
e.take_ready(fd: Int, event: IoEvent) -> Bool       // uji kesiapan konsumsi
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — pembantu opsi soket {#socket-socket-option-helpers}

Metode statis namespace unit yang membungkus intrinsik opsi soket mentah pada deskriptor berkas:

| Metode | Tanda tangan | Perilaku |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Mengaktifkan mode non-pemblokiran pada `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Mengembalikan mode pemblokiran pada `fd`. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Mengaktifkan `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Mengaktifkan `TCP_NODELAY` (menonaktifkan algoritma Nagle). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Mengaktifkan `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Membaca galat soket yang tertunda (`SO_ERROR`). |

### `AsyncSocket` — operasi soket didukung mesin {#asyncsocket-engine-backed-socket-operations}

Membungkus pegangan `IoEngine` bersama untuk melakukan operasi accept, read, dan write berbasis kesiapan dengan batas waktu nanodetik (`-1` memblokir tanpa batas, `0` non-pemblokiran; pegangan, deskriptor, penyangga yang tidak valid, atau batas waktu negatif mengembalikan `-1`, sedangkan pembacaan atau penulisan berpanjang nol mengembalikan `0`):

| Metode | Tanda tangan | Perilaku |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Mengikat operasi soket ke `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Menunggu koneksi masuk pada `listen_fd`; mengembalikan fd yang diterima atau `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Menunggu kesiapan baca dan membaca hingga `len` byte ke alamat penyangga mentah `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Menunggu kesiapan tulis dan menulis hingga `len` byte dari alamat penyangga mentah `buf`. |

---

## Tipe utilitas (di `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // selalu 0 byte; mengimplementasikan Read dan AsyncRead
type ByteRepeat is { byte: Byte };   // selalu mengembalikan byte yang diberikan; mengimplementasikan Read, AsyncRead, dan byte(&self) -> Byte
type Sink is ();                     // penulis yang membuang semua masukan; mengimplementasikan Write dan AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` dan `ByteRepeat` mengimplementasikan `AsyncRead` (dan `Sink` mengimplementasikan `AsyncWrite`) di `core.async.io_protocols`, sehingga ketiganya dapat diteruskan langsung ke `read_async`, `write_async`, dan `flush_async`. `ByteRepeat.byte(&self) -> Byte` membaca byte yang dikonfigurasi tanpa mengekspos bidang privat.

`Cursor<T>` dalam-memori didefinisikan secara kanonik di `core.io.buffer` sebagai
`public type Cursor<T> is BufferCursor<T>;` (pasang dari `core.io.buffer`).

### Pembaca adaptor {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // T sepenuhnya, lalu U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Iterator {#iterators}

Setiap iterator I/O di `core.io` — `BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components`, dan `PathIter` —
mengimplementasikan baik `Iterator` maupun `IntoIterator`, sehingga masing-masing dapat
dijalankan langsung dalam perulangan `for` (`for anc in path.ancestors() { ... }`,
`for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Keterbatasan yang diketahui {#open-defects}

Keterbatasan berikut berlaku di seluruh `core.io`:

| Bidang | Keterbatasan |
|---|---|
| Pengiriman metode protokol | Pembayangan nama polos (*bare-name shadowing*) dapat salah mengirim metode `Read`/`Write`/`Seek`/`BufRead` pada adaptor yang didefinisikan di `protocols.vr` (`EmptyReader`, `Sink`). |
| `Path.file_name` | Pemisah path di akhir memerlukan penanganan hati-hati di sekitar batas karakter/byte. |
| Kunci aliran standar | `Stdin.lock`, `Stdout.lock`, dan `Stderr.lock` bertindak sebagai pembungkus penanda tanpa eksklusi mutual. |
| `FileType` | Mengekspos empat varian (`File`, `Dir`, `Symlink`, `Unknown`) alih-alih tipe berkas perangkat/FIFO/soket POSIX. |
| `Command` / `Output` | `Command.{spawn, output, status}` dan `run` mengembalikan `Result<_, Text>` alih-alih `IoResult<T>`, dan `Output.stdout`/`stderr` mengembalikan `Text` alih-alih byte mentah (medan `stdout_bytes`/`stderr_bytes` menyimpan byte mentah). |
| `ExitStatus` (Windows) | Menyimpan kode keluar proses Windows mentah secara langsung (`is_exited()` selalu `true`; `is_signaled()` selalu `false`, `signal()` adalah `0`). |
| `IoEngine` | Multipleksing I/O asinkron lintas platform (`io_uring` / `kqueue` / IOCP) masih bersifat parsial. |

:::caution{title="Cakupan waktu jalan I/O File Windows"}

`core/io/file.vr` mengikat operasi berkas Windows (`windows_open_file`,
`windows_close_file`, `read_descriptor`, `write_descriptor`,
`windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync`,
dan `truncate`) melalui `core.sys.windows.kernel32` dan `core.sys.common`,
serta `core/io/fs.vr` mengikat operasi direktori, metadata, penghapusan,
penggantian nama, tautan-keras, kanonikalisasi, direktori kerja saat ini,
dan `ReadDir` Windows. Namun, kesesuaian waktu jalan ujung-ke-ujung langsung
untuk `File` dan `fs` saat ini berjalan pada **Linux dan macOS**; eksekusi
waktu jalan Windows belum terverifikasi pada runner CI.

:::

---

## Referensi silang {#cross-references}

- **[net](/id/docs/stdlib/net)** — Soket TCP/UDP mengimplementasikan `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/id/docs/stdlib/async)** — eksekutor yang menggerakkan I/O asinkron.
- **[text](/id/docs/stdlib/text)** — penguraian / pemformatan teks yang dibaca dari berkas.
- **[sys](/id/docs/stdlib/sys)** — syscall V-LLSI yang mendasari `fs.*`.
