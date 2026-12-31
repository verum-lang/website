---
sidebar_position: 1
title: io
description: "Dosyalar, yollar, standart G/Ç (stdio), süreçler, Read/Write protokolleri, arabellekli G/Ç."
status: partial
status_detail: "Yorumlayıcı uyumluluğu, G/Ç alt modülleri genelindeki yalnızca veri ve oluşturma yollarını kapsar. Reader, Writer, Cursor ve File üzerindeki read/write/seek işlemleri, bağlama kapsamına duyarlı yöntem yönlendirmesi nedeniyle hâlâ sınırlıdır. Canlı G/Ç ve süreç yürütme ayrı fikstür kapsamı gerektirir."
status_defects:
  - area: "io.protocols"
    summary: "Varsayılan Read/Write bağdaştırıcı yönlendirmesi ve Cursor takma ad gerilemeleri yorumlayıcı altında geçer; yerel Katman-1 eşdeğerliği tam doğrulama beklemektedir"
  - area: "io.file"
    summary: "Windows File sistem çağrıları kaynak düzeyinde kernel32/common sarmalayıcılarına bağlanır; Windows çalıştırıcılarında yerel çalışma zamanı yürütmesi doğrulanmamıştır"
  - area: "io.fs"
    summary: "FileType tüm POSIX özel dosya türleri yerine 4 varyant (File, Dir, Symlink, Unknown) sunar"
  - area: "io.process"
    summary: "Command.{spawn,output,status} IoResult<T> yerine Result<_, Text> döndürür; Output.stdout ham baytlar yerine Text döndürür"
  - area: "io.engine"
    summary: "IoEngine.poll aracılığıyla eşzamansız G/Ç yoklaması platformlar genelinde kısmi kalmaktadır"
locale: "tr"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/tr/docs/stdlib/io"
---

# `core.io` — Dosyalar, yollar, akışlar, süreçler {#core-io-files-paths-streams-processes}

Dosya G/Ç, yol işleme, standart akışlar, alt süreçler, arabellekli akışlar
ve `Read`/`Write`/`Seek`/`BufRead` protokol ailesi. `core.io` **Ring 2 (`data`)**
katmanında yer alır; eşzamansız G/Ç protokolleri (`AsyncRead`, `AsyncWrite`,
`AsyncBufRead`) ise [`core.async.io_protocols`](/tr/docs/stdlib/async) (Ring 3)
içinde bulunur.

### Ön yükleme (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` şunları yeniden dışa aktarır:

- **Hatalar:** `IoError`, `IoResult`
- **Eşzamanlı protokoller:** `Read`, `Write`, `BufRead` (`AsyncRead` ve `AsyncWrite`, `core.io.prelude` içinde değil `core.async.io_protocols` içinde yer alır)
- **Türler:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **İşlevler:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir` ve (Linux, macOS ve Windows üzerinde) `read_dir`

`core.io` şemsiye düzeyinde `core.io.copy`, `core.io.buffer` içindeki akış
kopyalama yardımcısıdır (dosyadan dosyaya kopyalama için `core.io.fs.copy`
kullanın) ve `Cursor<T>`, `core.io.buffer` modülünden bağlanır.

## Bir G/Ç soyutlaması seçme {#choosing-an-io-abstraction}

| Gereksinim | Kullanılacak | Birincil yüzey |
| --- | --- | --- |
| Genel bayt veya satır akışları ve yapılandırılmış G/Ç hata sınıflandırması | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Açık bayraklarla işletim sistemi dosyalarını açma, oluşturma, okuma veya yazma | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Sistem çağrısı ek yükünü azaltma veya bellek içi bayt arabelleklerinde konumlandırma (seek) | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Yolları işleme, dizinleri gezme ve izin/üstveri inceleme | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Standart konsol akışları veya harici işletim sistemi alt süreçleri başlatma | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Engelleyici olmayan eşzamansız akışlar veya platform olay çoklama (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/tr/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Hızlı başlangıç {#quick-start}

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

## Yaygın G/Ç tarifleri {#common-io-recipes}

| Görev | API | Modül |
|---|---|---|
| Bir dosyanın tamamını okuma veya yazma | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Yinelenen küçük okuma/yazmaları arabelleğe alma | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Konumlandırmalı (seek) bellek içi bayt arabelleği | `BufferCursor<T>` (takma ad `Cursor<T>`) | `core.io.buffer` |
| Dosya sistemi yolları oluşturma ve inceleme | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Dizinleri gezme ve üstveriyi inceleme | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Alt süreç başlatma | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| Engelleyici olmayan eşzamansız akış G/Ç | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Alt modül durumu {#submodule-status}

| Modül | Durum | Uyumluluk paketi |
|---|---|---|
| `protocols.vr` | **kısmi** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind` (20 varyant), `StreamError`, `SeekFrom`, POSIX errno eşlemesi ve `IoResult` kapsanmaktadır; bazı protokol yöntemi yönlendirmeleri yalın ad gölgelemesi nedeniyle sınırlı kalmaktadır. |
| `buffer.vr` | **kısmi** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — arabellek kapasite sabitleri (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) ve `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter` oluşturma. |
| `path.vr` | **kısmi** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — `Path` değişmez yüzeyi (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), `Component` varyantları ve `PathBuf` oluşturma ile `push` mutasyonu. |
| `stdio.vr` | **kısmi** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — fabrika işlevleri (`stdin`/`stdout`/`stderr`), kilit sarmalayıcıları ve `print`/`println`/`eprint`/`eprintln`; kilit sarmalayıcıları karşılıklı dışlama olmadan işaretçi tanıtıcılar olarak işlev görür. |
| `file.vr` | **kısmi** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — `O_*` sabitleri, `OpenOptions` akıcı oluşturucu, `File.options` fabrikası ve platformlar arası Linux/macOS/Windows sistem çağrısı bağlamaları (çalışma zamanı testleri şu anda POSIX konaklarında yürütülmektedir). |
| `fs.vr` | **kısmi** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 varyant), `Permissions` kip gidiş-dönüşü ve POSIX artı Windows dizin/üstveri/`ReadDir` işlemleri. |
| `process.vr` | **kısmi** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 varyant), POSIX `waitpid` kodlaması üzerinde `ExitStatus` ve `Command` akıcı oluşturucu. |
| `core.async.io_protocols` | **kısmi** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — Okuma, yazma ve boşaltma geleceği (future) oluşturma, ayrıca beklemede, kısmi ilerleme, boş arabellekler, `WriteZero` ve G/Ç hataları genelinde sahip olunan `WriteFuture<W>.await` yoklaması. |
| `engine.vr` | **kısmi** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — kapasite sabitleri ve `IoEvent` `Read`/`Write`/`ReadWrite` bayrak yasaları. |
| `mod.vr` | **kısmi** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — `StreamError` için `IoError` takma adı ve `core.io.*` üzerinden `IoErrorKind` / `SeekFrom` / `IoResult` / `print` erişilebilirliği. |

| Kaynak Dosya | İçeriği |
|---|---|
| `protocols.vr` | `Read`, `Write`, `Seek`, `BufRead` protokolleri; `StreamError`, `IoErrorKind` (20 varyant), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (ve kilitler); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 varyant: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 varyant: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; dosya sistemi işlemleri (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (takma ad `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 varyant: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; platform başına çoklayıcı (kqueue / epoll / IOCP) |

---

## Hata türleri {#error-types}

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
    | Other;             // genel yakalayıcı (isteğe bağlı message alanı taşır)

type IoResult<T> is Result<T, StreamError>;

// Genel takma ad: IoError == StreamError. Her iki ad da aynı değeri kabul eder.
type IoError is StreamError;
```

### Oluşturucular {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // POSIX kararlı kodlar sabitlenmiştir
StreamError.from_errno(errno: Int) -> StreamError            // from_raw_os_error için takma ad
StreamError.from_os(err: OSError) -> StreamError             // bir platform OS hatasından
```

### Erişimciler {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### POSIX kararlı errno tablosu {#posix-stable-errno-table}

Bu kodlar her platformda aynı `IoErrorKind` değerini üretir:

| errno | kod | tür |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Bu tablonun dışındaki kodlar platform başına `@cfg` ile kapılı olan
`io_error_kind_from_os_code` üzerinden yönlendirilir — Linux ve macOS sayısal
olarak çakışan biçimlerde örtüşür (ör. Linux EAGAIN=11 ile macOS EDEADLK=11
çarpışır), bu nedenle tek bir paylaşılan tablo sessizce yanlış sınıflandırmaya
yol açar. Platform başına tam yönlendirici için [`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213)
dosyasına bakın.

---

## Read / Write / Seek / BufRead protokolleri {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // varsayılan
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // varsayılan; EINTR yeniden dener
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // varsayılan
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Zincirlenmiş bir okuyucu her iki girdi okuyucusuna da sahip olur. Boş bir hedefe
yapılan okuma, her iki okuyucuyu da çağırmadan sıfır döndürür. İlk okuyucu bir
hata döndürürse, sonraki boş olmayan okuma onu yeniden dener. Bu okuyucu boş
olmayan bir hedef için sıfır döndürdüğünde, sonraki tüm veriler ikinci
okuyucudan gelir.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // varsayılan; EINTR yeniden dener
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // varsayılan
}
```

Bir yazıcı, `write` veya `flush` sırasında kendi durumunu güncelleyebilir.
Yazıcının ödünç alınması yöntem döndüğünde sona erer. Arabelleğe alan bir
gerçekleştirim, çağrıdan sonra gereksinim duyduğu baytların sahipliğini alır.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // varsayılan
    fn rewind(&mut self) -> IoResult<()>;                             // varsayılan
    fn stream_len(&mut self) -> IoResult<Int>;                        // varsayılan
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // varsayılan
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until`, baytları sağlanan listeye ekler ve ilk eşleşen sınırlayıcıyı dahil
eder. Eklenen bayt sayısını döndürür. Sınırlayıcıdan sonraki tüm baytlar bir
sonraki okuma için kullanılabilir kalır. Girdi sonunda hiç bayt eklememişse
sıfır döndürür.

### Eşzamansız varyantlar {#async-variants}

```verum
// core/async/io_protocols.vr — protokoller POLL (yoklama) tabanlıdır.
// GERÇEKLEŞTİRDİĞİNİZ bunlardır ve hiçbir yöntemi `async fn` değildir.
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

Gelecekler (futures) oluşturmak için `read_async(reader, input)`,
`write_async(writer, bytes)` ve `flush_async(writer)` işlevlerini kullanın.
`write_async(writer, bytes)` beklenilmesi toplam bayt sayısını veya yazıcının
G/Ç hatasını döndürür.

`poll_write` çağrılarının her biri yazıcıya yazılmamış baytları içeren sahip
olunan bir liste verir. Yazıcı bu listeyi tutabilir. `Poll.Pending`
döndürdüğünde sıfır ilerleme bildirir. Sonraki yoklama aynı pencereyi yeniden
dener. Yazıcı pozitif bir kısmi sayı bildirdiğinde, gelecek görevi uyandırır ve
sonraki yoklamasında kalan soneki gönderir. Boş bir girdi sıfır ile tamamlanır.
Boş olmayan girdi için sıfır sayısı `WriteZero` üretir. Negatif bir sayı veya
sunulan pencereden büyük bir sayı `InvalidData` üretir.

Sahip olunan bir `WriteFuture<W>` beklendiğinde — örneğin `WriteFuture<TcpStream>.await` —
gömülü standart kütüphane arşivine karşı derlendiğinde genel ve yeniden
adlandırılmış tür takma adları boyunca `IoResult<Int>` çıktısını doğrudan
çözümler. Yazıcılarına ve arabelleklerine sahip olmak yerine yerel bir akışı
veya arabelleği ödünç alan gelecekler ödünç denetimi (`E312`) tarafından
reddedilir.

:::caution{title="Kolaylık adları protokollerde değil, somut türlerdedir"}

`AsyncRead`, `AsyncWrite` ve `AsyncBufRead` yoklama tabanlı protokollerdir;
`read_to_end_async`, `write_all_async`, `shutdown_async`, `read_line_async`,
`lines_async` ve `AsyncLines` bu protokollerde mevcut değildir. Eşzamansız
kolaylık yöntemleri somut türler üzerinde yer alır:

| İşlem | Yöntem | Tür |
|---|---|---|
| Sonraki satırı eşzamansız oku | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Kalan baytları eşzamansız oku | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Tüm baytları eşzamansız yaz | `write_all(&[Byte])` | `AsyncFile` |
| Kalan UTF-8 metni eşzamansız oku | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()`, `0`'ın EOF sinyali verdiği bir bayt sayısı yerine EOF
sinyali olarak `Maybe.None` ile `Maybe<Text>` döndürür. Satırları eşzamansız
yinelemek için açık bir döngü yazın.

`AsyncFile` ve `BufReader<FdReader>.next_line_async`, yoklama iş parçacığı
üzerinde eşzamanlı dosya G/Ç yürütür ("sync-under-async").

:::

`AsyncFile`, yoklama iş parçacığı üzerinde eşzamanlı `File` işlemlerini sarmalar;
`core.io.engine.IoEngine.poll` üzerinden doğrudan `io_uring` / `kqueue` / IOCP
hazırlık yönlendirmesi kısmi kalmaktadır.

---

## Dosya işlemleri {#file-operations}

### Açma {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // salt okunur
File.create(path: &Text) -> IoResult<File>          // kes/oluştur yazma
File.create_new(path: &Text) -> IoResult<File>      // varsa başarısız ol

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // varsa başarısız ol
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### File yöntemleri {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Read, Write, Seek, Drop, Clone protokollerini gerçekleştirir
```

### Kolaylık yardımcıları (dosya düzeyi) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

Üst düzey `core.io` şemsiyesi, yalın işlev adlarının `Read.read` veya
`Write.write` protokol yöntemlerini gölgelememesi için `file.read` işlevini
`read_file` olarak ve `file.write` işlevini `write_file` olarak yeniden dışa
aktarır.

`core.io.file.read_async(&path).await`, boş bir dosya için boş bir liste dahil
olmak üzere tam bayt dizisini döndürür. Eksik bir dosyayı açmak, türü
`IoErrorKind.NotFound` olan bir G/Ç hatası verir.

`AsyncFile` tanımlayıcısına sahiptir. Kapsamdan çıkış onu kapatır. `get_ref()`
ve `get_mut()` altta yatan `File`'ı ödünç alır. `into_inner()` sarmalayıcıyı
tüketir ve açık tanımlayıcıyı döndürülen `File`'a aktarır.

### Açma bayrağı sabitleri (POSIX kararlı) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Değiştirici bitlerin (CREAT/EXCL/TRUNC/APPEND) her biri tek bit ayarlıdır ve
ikili olarak ayrıktır — `core-tests/io/file/property_test.vr` içindeki
`law_modifier_flags_pairwise_disjoint` tarafından doğrulanmıştır.

---

## Arabellekli G/Ç {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // varsayılan kap. 8192
BufReader.with_capacity(capacity: Int, R)           // MIN=64'e kenetlenir
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // varsayılan kap. 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // arabelleğe alınmış bayt sayısı
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // '\n' üzerinde boşaltır

// Yardımcılar
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy`, EOF'a kadar okur ve sonraki bloğu okumadan önce her yazmayı tamamlar.
Kopyalanan bayt sayısını döndürür. `read_all`, baytları kaynak sırasıyla
döndürür. Her iki yardımcı da kesintiye uğrayan okumaları yeniden dener ve
varsayılan `write_all` kesintiye uğrayan yazmaları yeniden dener. Negatif bir
sayı veya sağlanan dilimden daha fazla bayt bildiren bir okuyucu ya da yazıcı
`InvalidData`'ya yol açar. Baytlar kalmışken sıfır yazma `WriteZero`'ya yol
açar.

Bir hatanın izlediği kısa bir yazmadan sonra `BufWriter`, yazılmamış soneki
korur. `flush()`'ı yeniden denemek ilk baytından devam eder. `into_inner()`
bir `IntoInnerError` döndürürse, `into_inner()` yöntemi arabellekli yazıcıyı
kurtarır.

`LineWriter.write()` kabul ettiği girdi baytlarının sayısını döndürür. Bir
satırın bir kısmını kabul ettikten sonra boşaltma başarısız olursa, sonraki
yazma, açık boşaltma veya `into_inner()` hatayı bildirir. Bildirilen bayt
sayısından itibaren yeniden deneyin.

### İmleç {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>`, `core.io.buffer` içinde `BufferCursor<T>` için kurallı takma addır.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Cursor<List<Byte>> için: Read + Write + Seek + BufRead gerçekleştirir.
```

Sahip olunan bir bayt listesi veya ödünç alınan bir bayt dilimi için, sonda
veya sondan ötede okuma sıfır döndürür ve imleç konumunu ile hedef baytları
korur. Negatif bir okuma konumu `InvalidInput` döndürür. Sahip olunan bir
liste için `fill_buf()` EOF'ta boş bir dilim döndürür ve `consume(n)` en fazla
kullanılabilir bayt sayısı kadar ilerler.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // çağıran kapatır
FdReader.from_owned_fd(fd: Int) -> FdReader         // drop kapatır
r.raw_fd() -> Int

// Read gerçekleştirir. Çalışma zamanının dahili olarak EINTR yeniden
// denemelerini gözeten verum_fd_read_chunk işlevine köprü kurar.
```

### Deyimsel satır işleme {#idiomatic-line-processing-post-io-1}

> **Bilinen sınırlama — yalnızca yorumlayıcı:** AOT derlemesi altında
> `BufReader.read_until` ilk satırda hata verir, çünkü dahili
> `available.iter().enumerate()` döngüsü genel bağdaştırıcı üzerinden iç
> yineleyicinin referans kuralını kaybeder. Bu nedenle `BufReader.lines()`
> aracılığıyla satır odaklı okuma yalnızca yorumlayıcıdadır; `read_to_string`
> ve `write` her iki katmanda da çalışır.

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

## Standart akışlar {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Kilitleme (işaretçi sarmalayıcılar — karşılıklı dışlama sağlamaz):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Yazdırma işlevleri (serbest, IoResult yok) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Okuma yardımcıları {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // satır sonu kırpılmış
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path ve PathBuf {#path-and-pathbuf}

`Path`, bir `Text` tutan değişmez bir Verum değeridir; `PathBuf` ise onun
değiştirilebilir karşılığıdır. Her ikisi de geçerli UTF-8'dir.

### Oluşturma {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### İnceleme {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: / ile başlar ; Windows: sürücü harfi veya UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // is_absolute() için takma ad

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // uzantısız file_name
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // bileşen bazlı
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // fs'e erişir
p.is_file() -> Bool / p.is_dir() -> Bool           // sembolik bağlantılar için fs.is_symlink(&p) kullanın
```

### Mutasyon (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // ayırıcı ile ekler
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // kökteyse false döndürür
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Windows sürücü harfi (ör. "C:") veya UNC
    | RootDir                   // baştaki "/" veya "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Prefix/Normal için Some, diğerleri için None
c.to_text() -> Text             // RootDir → "/", CurDir → ".", vb.
```

`PathBuf.as_path()` sahip olunan bir `Path` döndürür. Çağıran, arabellek
kapsam dışına çıktıktan sonra da onu saklayabilir. Arabelleği değiştirmek
döndürülen yol metnini bozulmadan bırakır.

### Kurallılaştırma {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // sözcüksel "." / ".." çözümlemesi, fs erişimi yok
fs.canonicalize(&path) -> IoResult<PathBuf>   // sembolik bağlantıları çözer (diske erişir)
```

Sözcüksel normalleştirme her sıradan yol bileşeninin UTF-8 baytlarını korur.
`.` bileşenini kaldırır ve her `..` için önceki bir bileşeni iptal eder. Mutlak
bir yol kökünde durur. Göreli bir yol baştaki `..` bileşenlerini korur ve boş
bir sonuç `.` olur. Unix'te ters eğik çizgi sıradan bir dosya adı karakteridir.
Windows yolları sürücü veya UNC ön ekleri kullanır ve bileşenler arasında her
iki ayırıcıyı da kabul eder.

### Sabitler {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Dosya sistemi işlemleri {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // sembolik bağlantıları izler
fs.symlink_metadata(&path) -> IoResult<Metadata>     // sembolik bağlantıları izlemez
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // mkdir -p gibi
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // boş olmalıdır
fs.remove_dir_all(&path) -> IoResult<()>            // özyinelemeli
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // kopyalanan bayt sayısını döndürür
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // DirEntry yineleyicisi
fs.walk_dir(&path) -> IoResult<WalkDir>             // özyinelemeli

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Linux, macOS ve Windows üzerinde `read_dir` işlevini `core.io.fs`, `core.io`
veya `core.io.prelude` içinden içe aktarın. FreeBSD'de yineleyici kullanılamaz.
Windows gerçekleştirimi geniş yollar kullanır ve hatalı biçimlendirilmiş UTF-16
adlarını reddeder. Windows'ta dizin gezinme ve bağlantı çözümlemesi uçtan uca
doğrulamadan yoksundur.

Askıda kalmış (dangling) bir bağlantının kendi üstverisi vardır. Üzerinde
`symlink_metadata` çağırmak `is_symlink()` değeri ayarlı bir değer döndürür.
`metadata` çağırmak ise eksik hedefini aramaktan kaynaklanan hatayı döndürür.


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

| Yöntem | Dönüş |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Not:** 4 varyantlı `FileType`, POSIX'in 8 türünü daraltır (blok / karakter
> aygıtı / fifo / soket `Unknown` içine düşürülür). Tam kümeye gereksinim duyan
> tüketiciler, platformun dosya kip bitlerini düşük düzeyli stat arayüzü
> üzerinden incelemelidir. POSIX `S_IS*` testleri bit sınıflandırmalarını
> tanımlar; kendileri libc bağlamayı gerektirmez.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // bit düzeyinde PERM_MASK (0o7777) ile maskelenir
p.readonly() -> Bool                     // sahip yazma biti (S_IWUSR) ayarlı değil
p.set_readonly(readonly: Bool)
```

> **Not:** `@cfg(unix)` altında tanımlıdır; Windows eşdeğeri sağlanmaz.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

Özyinelemeli dizin gezinmesi `IoResult<DirEntry>` üretir.

---

## Süreçler {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // 0 koduyla normal çıkış yaptı
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // sinyalle sonlanmadıysa 0
es.code() -> Int                 // WEXITSTATUS, yalnızca is_exited() doğruysa anlamlıdır

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // akıcı oluşturucu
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

> **Bilinen sınırlama:** `Command` yöntemleri ve `run`, `IoResult<_>` yerine
> `Result<_, Text>` döndürür; bu da `core.io`'nun geri kalanının taşıdığı
> yapılandırılmış `IoErrorKind` değerlerini düşürür.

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

### Run kolaylığı {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## G/Ç motoru (`core.io.engine`) {#i-o-engine-core-io-engine}

`kqueue` (macOS/BSD), `epoll` (Linux) veya IOCP (Windows) aracılığıyla
platforma özgü eşzamansız G/Ç çoklama; düşük düzeyli soket yapılandırması
(`Socket`) ve motor destekli eşzamansız soket işlemleri (`AsyncSocket`) ile
eşleştirilmiştir. `core.net.*` ve engelleyici olmayan G/Ç yönlendirme yolu
tarafından dahili olarak kullanılır.

### `IoEngine` ve `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // [default, MAX_CAPACITY] aralığına sabitlenir

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 engelle, 0 engellemesiz
e.is_ready(fd: Int, event: IoEvent) -> Bool         // tüketmeyen hazırlık yoklaması
e.take_ready(fd: Int, event: IoEvent) -> Bool       // tüketen hazırlık yoklaması
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — soket seçenek yardımcıları {#socket-socket-option-helpers}

Bir dosya tanımlayıcısı üzerindeki ham soket seçenek yerleşik işlevlerini sarmalayan birim ad alanı (unit-namespace) statik yöntemleri:

| Yöntem | İmza | Davranış |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | `fd` üzerinde engellemesiz kipi etkinleştirir. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | `fd` üzerinde engellemeli kipi geri yükler. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | `SO_REUSEADDR` seçeneğini etkinleştirir. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | `TCP_NODELAY` seçeneğini etkinleştirir (Nagle algoritmasını devre dışı bırakır). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | `SO_KEEPALIVE` seçeneğini etkinleştirir. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Bekleyen soket hatasını (`SO_ERROR`) okur. |

### `AsyncSocket` — motor destekli soket işlemleri {#asyncsocket-engine-backed-socket-operations}

Nanosaniye zaman aşımlarıyla hazırlık güdümlü kabul (accept), okuma ve yazma işlemlerini gerçekleştirmek için paylaşılan bir `IoEngine` tutamacını sarmalar (`-1` süresiz engeller, `0` engellemesizdir; geçersiz tutamaçlar, tanımlayıcılar, arabellekler veya negatif zaman aşımları `-1` döndürürken sıfır uzunluklu bir okuma veya yazma `0` döndürür):

| Yöntem | İmza | Davranış |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Soket işlemlerini `engine` motoruna bağlar. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | `listen_fd` üzerinde gelen bir bağlantıyı bekler; kabul edilen fd'yi veya `-1` döndürür. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Okunabilirliği bekler ve ham arabellek adresi `buf` içine en fazla `len` bayt okur. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Yazılabilirliği bekler ve ham arabellek adresi `buf` üzerinden en fazla `len` bayt yazar. |

---

## Yardımcı türler (`protocols.vr` içinde) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // her zaman 0 bayt; Read ve AsyncRead uygular
type ByteRepeat is { byte: Byte };   // sonsuza kadar verilen baytı döndürür; Read, AsyncRead ve byte(&self) -> Byte uygular
type Sink is ();                     // tüm girdiyi atan yazıcı; Write ve AsyncWrite uygular

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` ve `ByteRepeat` türleri `core.async.io_protocols` içinde `AsyncRead` protokolünü (ve `Sink`, `AsyncWrite` protokolünü) uygular; bu nedenle doğrudan `read_async`, `write_async` ve `flush_async` işlevlerine geçirilebilirler. `ByteRepeat.byte(&self) -> Byte` özel alanı açığa çıkarmadan yapılandırılan baytı okur.

Bellek içi `Cursor<T>`, `core.io.buffer` içinde kurallı olarak
`public type Cursor<T> is BufferCursor<T>;` biçiminde tanımlanmıştır
(`core.io.buffer` üzerinden bağlayın).

### Bağdaştırıcı okuyucular {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // önce tamamen T, sonra U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Yineleyiciler {#iterators}

`core.io` içindeki her G/Ç yineleyicisi — `BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components` ve `PathIter` —
hem `Iterator` hem de `IntoIterator` uygular; böylece her biri doğrudan bir
`for` döngüsünde sürülebilir (`for anc in path.ancestors() { ... }`, `for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Bilinen sınırlamalar {#open-defects}

Aşağıdaki sınırlamalar `core.io` genelinde geçerlidir:

| Alan | Sınırlama |
|---|---|
| Protokol yöntemi yönlendirmesi | Yalın ad gölgelemesi, `protocols.vr` tanımlı bağdaştırıcılarda (`EmptyReader`, `Sink`) `Read`/`Write`/`Seek`/`BufRead` yöntemlerini yanlış yönlendirebilir. |
| `Path.file_name` | Sondaki yol ayırıcıları karakter/bayt sınırları çevresinde dikkatli işleme gerektirir. |
| Standart akış kilitleri | `Stdin.lock`, `Stdout.lock` ve `Stderr.lock` karşılıklı dışlama olmadan işaretçi sarmalayıcılar olarak işlev görür. |
| `FileType` | POSIX aygıt/FIFO/soket dosya türleri yerine dört varyant (`File`, `Dir`, `Symlink`, `Unknown`) sunar. |
| `Command` / `Output` | `Command.{spawn, output, status}` ve `run` işlevleri `IoResult<T>` yerine `Result<_, Text>` döndürür; `Output.stdout`/`stderr` ise ham baytlar yerine `Text` döndürür (`stdout_bytes`/`stderr_bytes` alanları ham baytları tutar). |
| `ExitStatus` (Windows) | Ham Windows süreç çıkış kodunu doğrudan depolar (`is_exited()` her zaman `true` değerindedir; `is_signaled()` her zaman `false` ve `signal()` ise `0` değerindedir). |
| `IoEngine` | Platformlar arası eşzamansız G/Ç çoklama (`io_uring` / `kqueue` / IOCP) kısmi kalmaktadır. |

:::caution{title="Windows File G/Ç çalışma zamanı kapsamı"}

`core/io/file.vr` Windows dosya işlemlerini (`windows_open_file`,
`windows_close_file`, `read_descriptor`, `write_descriptor`,
`windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync`
ve `truncate`) `core.sys.windows.kernel32` ve `core.sys.common` üzerinden,
`core/io/fs.vr` ise Windows dizin, üstveri, silme, yeniden adlandırma,
sabit bağlantı, kurallılaştırma, geçerli dizin ve `ReadDir` işlemlerini
bağlar. Ancak `File` ve `fs` için canlı uçtan uca çalışma zamanı uyumluluğu
şu anda **Linux ve macOS** üzerinde yürütülmektedir; Windows çalışma zamanı
yürütmesi CI çalıştırıcılarında doğrulanmamıştır.

:::

---

## Çapraz referanslar {#cross-references}

- **[net](/tr/docs/stdlib/net)** — TCP/UDP soketleri `Read`/`Write`/`AsyncRead`/`AsyncWrite` protokollerini gerçekleştirir.
- **[async](/tr/docs/stdlib/async)** — eşzamansız G/Ç'yi süren yürütücü.
- **[text](/tr/docs/stdlib/text)** — dosyalardan okunan metni ayrıştırma / biçimlendirme.
- **[sys](/tr/docs/stdlib/sys)** — `fs.*` altında yatan V-LLSI sistem çağrıları.
