---
sidebar_position: 1
title: io
description: Файли, шляхи, stdio, процеси, протоколи Read/Write, буферизоване введення-виведення.
status: partial
status_detail: "Відповідність в інтерпретаторі покриває шляхи, пов’язані лише з даними та конструюванням, у підмодулях введення-виведення. Операції read/write/seek для Reader, Writer, Cursor та File залишаються обмеженими диспетчеризацією методів з урахуванням області видимості mount. Живе введення-виведення та виконання процесів потребують окремого тестового покриття з фікстурами."
status_defects:
  - area: "Протоколи (io.protocols)"
    summary: "Sink.write / EmptyReader.read / Cursor.read помилково диспетчеризуються до sys_read/sys_write (перекриття простим іменем)"
  - area: "Протоколи (io.protocols)"
    summary: "Cursor<T> визначено двічі (protocols.vr + псевдонім у buffer.vr)"
  - area: "Протоколи (io.protocols)"
    summary: "Оператор `?` для IoResult<T> втрачає StreamError.kind під час поширення Err"
  - area: "Шляхи (io.path)"
    summary: "Дрейф рівності Text у PathBuf.push через вкладене поле структури (точкове виправлення для довжини вже внесено; дрейф рівності залишається)"
  - area: "Файли (io.file)"
    summary: "Живе введення-виведення потребує тимчасового каталогу / інфраструктури фікстур"
  - area: "Файлова система (io.fs)"
    summary: "FileType має лише 4 варіанти (проти 8 у POSIX) — блокові/символьні пристрої, fifo та сокети не виведені"
  - area: "Процеси (io.process)"
    summary: "Command.{spawn,output,status} повертають Result<_,Text> замість IoResult<T>; Output.stdout повертає Text, а не байти"
  - area: "Рушій I/O (io.engine)"
    summary: "IoEngine.new/destroy потребує ізольованої тестової інфраструктури; справжнє асинхронне введення-виведення через engine.poll усе ще в планах"
locale: "uk"
canonicalId: "stdlib/io"
canonicalSha256: "c802c2d838714fc3"
slug: "/uk/docs/stdlib/io"
---

# `core.io` — Файли, шляхи, потоки, процеси {#core-io-files-paths-streams-processes}

Файлове введення-виведення, робота зі шляхами, стандартні потоки, процеси та сімейство протоколів `Read`/`Write`/`Seek`/`BufRead`. Доступні як синхронні, так і асинхронні варіанти.

## Стан підмодулів {#submodule-status}

| Модуль | Стан | Набір тестів відповідності |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — понад 60 тестів закріплюють 20-варіантний IoErrorKind, StreamError, SeekFrom, стабільну для POSIX таблицю errno, IoResult. 11 позначено @ignore через диспетчеризацію методів Reader/Writer/Cursor (#io-1). |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — константи (DEFAULT_BUF_CAPACITY=8192, MIN_BUF_CAPACITY=64) + конструювання FdReader, BufferCursor, BufReader, BufWriter. 7 позначено @ignore через поверхню методів (#io-1). |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — понад 40 тестів закріплюють незмінну поверхню Path (parent, file_name, file_stem, extension, starts_with, ends_with, strip_prefix), 5-варіантний Component, конструювання PathBuf. Змінна поверхня PathBuf (push/pop/set_extension) частково обмежена #io-4. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — фабричні функції (stdin/stdout/stderr), конструювання блокувань, print/println/eprint/eprintln (наживо, без паніки). Методи читання/запису обмежені #io-1. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — константи O_* (POSIX-стабільні значення), текучий будівник OpenOptions, фабрика File.options. Файлове введення-виведення обмежене #io-1 + #io-8 (інфраструктура тимчасових каталогів). |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — 4-варіантний FileType + предикати, двостороннє перетворення режиму Permissions. Живі операції ФС обмежені #io-1 + #io-8. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — 3-варіантний Stdio, ExitStatus поверх кодування POSIX waitpid, текучий будівник Command. Живе породження процесів обмежене #io-1 + #io-8. |
| `async_protocols.vr` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — конструювання майбутніх значень читання, запису та скидання буфера. Опитування запису покриває стани очікування, часткового прогресу, завершення та помилок введення-виведення. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — константи місткості + закони прапорців IoEvent Read/Write/ReadWrite. Життєвий цикл рушія обмежений #io-16 (ізольована тестова інфраструктура). |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — перевірено псевдонім IoError = StreamError; досяжність IoErrorKind / SeekFrom / IoResult / функції print через `core.io.*`. |

| Вихідний файл | Що в ньому |
|---|---|
| `protocols.vr` | протоколи `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 варіантів), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Cursor<T>`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `async_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (та блокування); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 варіантів: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 варіанти: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; операції з файловою системою (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (псевдонім `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 варіанти: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; платформний мультиплексор (kqueue / epoll / IOCP) |

---

## Типи помилок {#error-types}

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
    | Other;             // загальний варіант (несе необов'язкове поле message)

type IoResult<T> is Result<T, StreamError>;

// Публічний псевдонім: IoError == StreamError. Обидва імені приймають однакове значення.
type IoError is StreamError;
```

### Конструктори {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // POSIX-стабільні коди зафіксовано
StreamError.from_errno(errno: Int) -> StreamError            // псевдонім для from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // із платформної помилки ОС
```

### Аксесори {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### POSIX-стабільна таблиця errno {#posix-stable-errno-table}

Ці коди дають однаковий `IoErrorKind` на будь-якій платформі:

| errno | код | kind |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Коди поза цією таблицею диспетчеризуються через `io_error_kind_from_os_code`, яка обмежена через `@cfg` для кожної платформи — Linux і macOS перетинаються з числовими конфліктами (наприклад, Linux `EAGAIN=11` збігається з macOS `EDEADLK=11`), тому єдина спільна таблиця непомітно класифікувала б помилки неправильно. Повний платформний диспетчер див. у [`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213).

---

## Протоколи Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // за замовчуванням
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // за замовчуванням; повторює EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // за замовчуванням
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Зчеплений читач володіє обома вхідними читачами. Читання в порожнє призначення повертає нуль без виклику жодного з читачів. Якщо перший читач повертає помилку, наступне непорожнє читання повторює спробу з ним. Щойно цей читач повертає нуль для непорожнього призначення, усі подальші дані надходять із другого читача.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // за замовчуванням; повторює EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // за замовчуванням
}
```

Записувач може оновлювати власний стан під час `write` або `flush`. Запозичення записувача завершується після повернення з методу. Буферизуюча реалізація володіє потрібними їй байтами після виклику.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // за замовчуванням
    fn rewind(&mut self) -> IoResult<()>;                             // за замовчуванням
    fn stream_len(&mut self) -> IoResult<Int>;                        // за замовчуванням
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // за замовчуванням
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` дописує байти до переданого списку та включає перший знайдений роздільник. Метод повертає кількість дописаних байтів. Будь-які байти після роздільника залишаються доступними для наступного читання. Наприкінці вводу, якщо не було дописано жодного байта, метод повертає нуль.

### Асинхронні варіанти {#async-variants}

```verum
// core/async/io_protocols.vr — протоколи засновані на опитуванні (POLL-based).
// Саме їх ви РЕАЛІЗУЄТЕ, і жоден із їхніх методів не є `async fn`.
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

Використовуйте `read_async(reader, input)`, `write_async(writer, bytes)` і `flush_async(writer)` для створення майбутніх значень. Очікування `write_async(writer, bytes)` повертає загальну кількість байтів або помилку введення-виведення записувача.

Кожен виклик `poll_write` передає записувачу список у володінні, який містить незаписані байти. Записувач може залишити цей список собі. Коли він повертає `Poll.Pending`, він повідомляє про нульовий прогрес. Наступне опитування повторює те саме вікно. Коли записувач повідомляє додатну часткову кількість, майбутнє значення пробуджує задачу й надсилає решту суфікса на наступному опитуванні. Порожній ввід завершується нулем. Для непорожнього вводу нульова кількість породжує `WriteZero`. Від’ємна кількість або кількість, більша за запропоноване вікно, породжує `InvalidData`.

:::caution{title="Зручні імена належать ТИПАМ, а не протоколам"}

`read_to_end_async`, `write_all_async`, `shutdown_async`, `read_line_async` і `lines_async` не трапляються ніде в `core/`, а цей блок раніше оголошував усі п’ять як методи протоколу. На його основі було написано ще три сторінки, тож якщо ви скопіювали `reader.read_line_async(&mut line).await` із цього сайту, вона походила саме звідти.

МОЖЛИВОСТІ існують — під іншими іменами, на конкретних типах:

| чого ви хотіли | що викликати | на якому типі |
|---|---|---|
| `read_line_async` | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader` |
| `read_to_end_async` | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| `write_all_async` | `write_all(...)` | `AsyncFile` |
| `read_to_string` | `read_to_string(&mut Text)` | `AsyncFile` |

Зверніть увагу на зміну ФОРМИ в першому рядку: `next_line_async` повертає `Maybe<Text>` — `Maybe.None` означає EOF — тоді як вигаданий `read_line_async` повертав кількість байтів, і `0` означало EOF. Код, перекладений ім’я-в-ім’я, зациклиться назавжди.

`lines_async` і тип `AsyncLines` не мають відповідника: пишіть цикл вручну. А асинхронні методи `AsyncFile` сьогодні працюють синхронно-під-асинхронністю (`next_line_async` буквально викликає `self.next_line()`), що становить те саме застереження, що й абзац нижче.

:::

Поточна реалізація асинхронного введення-виведення виконує синхронне введення-виведення в робочому потоці («sync-under-async») — справжня маршрутизація `io_uring` / `kqueue` / IOCP через `core.io.engine.IoEngine.poll` є в планах (задача #io-15).

---

## Операції з файлами {#file-operations}

### Відкриття {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // лише для читання
File.create(path: &Text) -> IoResult<File>          // обрізання/створення для запису
File.create_new(path: &Text) -> IoResult<File>      // помилка, якщо файл існує

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // помилка, якщо файл існує
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### Методи `File` {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Реалізує Read, Write, Seek, AsyncRead, AsyncWrite
```

### Допоміжні функції зручності (на рівні файлу) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

`core.io.file.read_async(&path).await` повертає повну послідовність байтів, включно з порожнім списком для порожнього файлу. Спроба відкрити відсутній файл дає помилку введення-виведення з різновидом `IoErrorKind.NotFound`.

`AsyncFile` володіє своїм дескриптором. Вихід з області видимості закриває його. `get_ref()` і `get_mut()` запозичують базовий `File`. `into_inner()` споживає обгортку й передає відкритий дескриптор у повернений `File`.

### Константи прапорців відкриття (POSIX-стабільні) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Біти модифікаторів (CREAT/EXCL/TRUNC/APPEND) є по одному встановленому біту й попарно не перетинаються — перевірено в `core-tests/io/file/property_test.vr::law_modifier_flags_pairwise_disjoint`.

---

## Буферизоване введення-виведення {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // типова місткість 8192
BufReader.with_capacity(capacity: Int, R)           // обмежується знизу MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // типова місткість 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // поточна кількість у буфері
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // скидає буфер на '\n'

// Допоміжні функції
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` читає до EOF і завершує кожен запис перед читанням наступного блока. Вона повертає кількість скопійованих байтів. `read_all` повертає байти в порядку джерела. Обидві допоміжні функції повторюють перервані читання, а типова реалізація `write_all` повторює перервані записи. Читач або записувач, який повідомляє від’ємну кількість або більше байтів, ніж розмір переданого зрізу, спричиняє `InvalidData`. Нульовий запис, коли ще залишаються байти, спричиняє `WriteZero`.

Після неповного запису, за яким сталася помилка, `BufWriter` зберігає незаписаний суфікс. Повторний виклик `flush()` продовжує з його першого байта. Якщо `into_inner()` повертає `IntoInnerError`, його метод `into_inner()` повертає буферизований записувач.

`LineWriter.write()` повертає кількість прийнятих вхідних байтів. Якщо скидання буфера зазнає невдачі після прийняття частини рядка, наступний запис, явне скидання або `into_inner()` повідомляють про помилку. Повторюйте спробу з повідомленої кількості байтів.

### Курсор {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` є псевдонімом для `BufferCursor<T>` (див. відкритий дефект §1 — колізія псевдонімів із Cursor у protocols.vr).
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Для Cursor<List<Byte>>: реалізує Read + Write + Seek + BufRead.
```

Для власного списку байтів або запозиченого зрізу байтів читання на межі кінця чи за нею повертає нуль і зберігає позицію курсора та байти призначення. Від’ємна позиція читання повертає `InvalidInput`. Для власного списку `fill_buf()` повертає порожній зріз на EOF, а `consume(n)` просувається щонайбільше на кількість доступних байтів.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // закриває викликач
FdReader.from_owned_fd(fd: Int) -> FdReader         // закриває під час drop
r.raw_fd() -> Int

// Реалізує Read. Звертається до verum_fd_read_chunk середовища виконання,
// який усередині забезпечує повторні спроби за EINTR.
```

### Ідіоматична порядкова обробка (після #io-1) {#idiomatic-line-processing-post-io-1}

> **Відкритий дефект — цей шаблон аварійно завершується під AOT.** Перевірено
> на `docs/by-example/19-file-io`: інтерпретатор виводить кожен рядок, а
> бінарний файл AOT коректно записує й читає файл, після чого дає збій усередині
> `BufReader.read_until` на першій ітерації. Адреса збою САМЕ Є
> даними — файл, що починається з `line one…`, падає на `0x6c` (`'l'`), а файл,
> що починається з `Zebra…` — на `0x5a` (`'Z'`), в обох випадках на тій самій інструкції — тож
> цикл розіменовує ЗНАЧЕННЯ елемента там, де очікує посилання.
> Причина на один рівень нижче: `read_until` проходить
> `available.iter().enumerate()`, а узагальнений адаптер ітератора стирає
> інформацію про те, яку конвенцію посилань використовував його внутрішній постачальник. Доки це не буде усунено,
> порядкове читання працює лише в інтерпретаторі; `read_to_string` і `write` не зачеплені на обох
> рівнях.

```verum
fn process_lines(path: &Path) -> IoResult<Int> {
    let f = File.open(path.as_str())?;
    let mut reader = BufReader.new(f);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;
        if line.starts_with("ERROR") { count = count + 1; }
    }
    Ok(count)
}
```

---

## Стандартні потоки {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Блокування (наразі маркер-заглушка — без фактичного взаємного виключення, див. задачу #io-7):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Функції виводу (вільні, без IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Допоміжні функції читання {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // без кінцевого символу нового рядка
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## `Path` і `PathBuf` {#path-and-pathbuf}

`Path` — незмінне значення Verum, яке зберігає `Text`; `PathBuf` — його змінний відповідник. Обидва містять валідний UTF-8.

### Конструювання {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &str) -> Path                     // сирий рядковий літерал

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &str) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Перевірка та інспектування {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: починається з /  ; Windows: літера диска або UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // псевдонім для is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name без розширення
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // покомпонентно
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // звертається до ФС
p.is_file() -> Bool / is_dir() / is_symlink()
```

### Мутація (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // додає через роздільник
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // повертає false, якщо в корені
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

> **Відкритий дефект** (#io-4): `PathBuf.push` відносного компонента має
> дрейф рівності `Text` після конкатенації роздільника й суфікса. Вміст
> байтів коректний (довжина 15 для `/home/user` + `docs`), але
> пряме `Text.eq` між формою, побудованою через `push`, і формою з літерала
> не проходить — імовірно, через інваріант `Text` (стан вбудованого малого рядка або
> кеш гешу), який не зберігається в ланцюжку `push`/`push_str` через вкладений
> доступ до поля структури. Точкове виправлення для довжини вже внесено (було 28 →
> тепер 15); дрейф рівності зафіксовано в
> [`core-tests/io/path/regression_test.vr §A`](https://github.com/verum-lang/verum/blob/main/core-tests/io/path/regression_test.vr).

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // літера диска Windows (напр., "C:") або UNC
    | RootDir                   // початковий "/" або "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some для Prefix/Normal, None для решти
c.to_text() -> Text             // RootDir → "/", CurDir → ".", тощо
```

`PathBuf.as_path()` повертає `Path` у володінні. Викликач може зберігати його після того, як буфер вийде з області видимості. Зміна буфера залишає текст поверненого шляху недоторканим.

### Канонізація {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // лексичне розв'язання "." / "..", без звернення до ФС
fs.canonicalize(&path) -> IoResult<PathBuf>   // розв'язує символічні посилання (звертається до диска)
```

Лексична нормалізація зберігає байти UTF-8 кожного звичайного компонента шляху. Вона прибирає `.` і скорочує попередній компонент для кожного `..`. Абсолютний шлях зупиняється на своєму корені. Відносний шлях зберігає початкові компоненти `..`, а порожній результат стає `.`. У Unix зворотний слеш є звичайним символом імені файлу. Шляхи Windows використовують префікси диска або UNC та приймають будь-який із роздільників між компонентами.

### Константи {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Операції з файловою системою {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // переходить за символічними посиланнями
fs.symlink_metadata(&path) -> IoResult<Metadata>     // не переходить за символічними посиланнями
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // аналог mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // має бути порожнім
fs.remove_dir_all(&path) -> IoResult<()>            // рекурсивно
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // повертає кількість скопійованих байтів
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // ітератор DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // рекурсивний обхід

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Імпортуйте `read_dir` із `core.io.fs`, `core.io` або `core.io.prelude` на Linux, macOS та Windows. На FreeBSD цей ітератор недоступний. Реалізація для Windows використовує широкі шляхи (wide paths) й відхиляє некоректні імена UTF-16. Обхід каталогів і розв’язання посилань усе ще потребують тестування на Windows.

Бите символічне посилання має власні метадані. Виклик `symlink_metadata` для нього повертає значення зі встановленим `is_symlink()`. Виклик `metadata` повертає помилку під час пошуку відсутньої цілі.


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

| | |
|---|---|
| `ft.is_file() -> Bool` |  |
| `ft.is_dir() -> Bool` |  |
| `ft.is_symlink() -> Bool` |  |


> **Примітка** (#io-10): 4-варіантний `FileType` зводить 8 типів POSIX (блокові / символьні пристрої / fifo / сокети потрапляють до `Unknown`). Споживачам, яким потрібен повний набір, слід інспектувати біти режиму файлу платформи через її низькорівневий інтерфейс `stat`. Тести POSIX `S_IS*` описують класифікацію за бітами; самі по собі вони не вимагають компонування з libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // побітова маска PERM_MASK
p.readonly() -> Bool                     // жоден біт запису не встановлений
p.set_readonly(readonly: Bool)
```

> **Примітка** (#io-11): Еквівалента для Windows поки що немає.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

Рекурсивний обхід каталогів видає `IoResult<DirEntry>`.

---

## Процеси {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // завершився нормально з кодом 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0, якщо завершено не сигналом
es.code() -> Int                 // WEXITSTATUS, має сенс лише коли is_exited()

type Output is { ... };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // текучий будівник
type Child is { ... };
```

### `Command` {#command}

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

> **Відкритий дефект** (#io-13): `Command` повертає `Result<_, Text>`, а не
> `IoResult<_>` — через це втрачається структурована інформація `IoErrorKind`, яку
> несе решта `core.io`. Переведення на `IoResult<T>` заплановано в майбутньому
> релізі.

### `Child` {#child}

```verum
child.id() -> Int
child.wait() -> Result<ExitStatus, Text>
child.write_stdin(data: &[Byte]) -> Result<Int, Text>
child.close_stdin() -> &mut Self
child.signal(sig: Int) -> Result<(), Text>
child.kill() -> Result<(), Text>           // SIGKILL
child.terminate() -> Result<(), Text>      // SIGTERM
```

### Зручний запуск {#run-convenience}

```verum
run(cmd: Text) -> IoResult<Output>
```

---

## Рушій введення-виведення (асинхронний мультиплексор) {#i-o-engine-async-multiplexer}

Платформно-нативне асинхронне введення-виведення через `kqueue` (macOS/BSD), `epoll` (Linux) або IOCP (Windows). Використовується всередині `core.net.*` і як довгостроковий шлях маршрутизації асинхронного введення-виведення.

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine

IoEvent.Read() -> IoEvent           // flags = 1
IoEvent.Write() -> IoEvent          // flags = 2
IoEvent.ReadWrite() -> IoEvent      // flags = 3 = Read | Write

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int
e.is_ready(fd: Int, event: IoEvent) -> Bool
e.take_ready(fd: Int, event: IoEvent) -> Bool
e.destroy()
e.is_valid() -> Bool
```

---

## Допоміжні типи (у `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // завжди 0 байтів
type ByteRepeat is { byte: Byte };   // нескінченно повертає заданий байт
type Sink is ();                     // записувач, що відкидає весь увід
type Cursor<T> is { inner: T, pos: Int };  // Read/Write/Seek у пам'яті

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

> **Відкритий дефект** (#io-2): `Cursor<T>` також визначено в `buffer.vr`
> через псевдонім `Cursor<T> = BufferCursor<T>`. Розв’язання за принципом «хто перший»
> у точці `mount` мовчки обирає одне визначення замість іншого.
> Тактичне обхідне рішення: імпортуйте безпосередньо з одного конкретного шляху.

### Читачі-адаптери {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // спершу повністю T, потім U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Ітератори {#iterators}

```verum
type BytesIter<R: Read>;             // Iterator<IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator<IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator<IoResult<List<Byte>>>
```

---

## Відкриті дефекти {#open-defects}

Наведені нижче класи дефектів відстежуються в `core-tests/io/<sub>/audit.md`:

| Тег | Назва | Масштаб |
|---|---|---|
| #io-1 | `lookup_function` із урахуванням області видимості `mount` для диспетчеризації методів | кодогенерація VBC, 3–5 днів; блокує диспетчеризацію методів Read/Write/Seek/BufRead для типів, визначених у `protocols.vr` |
| #io-2 | Дедуплікація `Cursor<T>` між `protocols.vr` і `buffer.vr` | рефакторинг стандартної бібліотеки, 0.5 дня після #io-1 |
| #io-4 | Дрейф рівності `Text` у `PathBuf.push` через вкладене поле структури | часткове точкове виправлення вже внесено; глибша робота в кодогенерації VBC, 2–3 дні |
| #io-5 | Ризик переплутування символів і байтів для завершального роздільника в `Path.file_name` | стандартна бібліотека, 0.5 дня |
| #io-7 | Справжнє виключне блокування для `Stdin.lock` / `Stdout.lock` / `Stderr.lock` | стандартна бібліотека, 1–2 дні |
| #io-8 | Інфраструктура тимчасових каталогів / фікстур у `core-tests` | інфраструктура, 1 день |
| #io-9 | Відображення прапорців відкриття Windows (`O_BINARY` тощо) | стандартна бібліотека, 0.5 дня |
| #io-10 | Рішення щодо розширення `FileType` до 8 типів POSIX | дизайн API |
| #io-11 | Реалізація `Permissions` для Windows | стандартна бібліотека, 1–2 дні |
| #io-12 | Сирі аксесори `Output.stdout_bytes` / `stderr_bytes` | стандартна бібліотека, 0.5 дня |
| #io-13 | Переведення `Command.{spawn,output,status}` на `IoResult<T>` | стандартна бібліотека, 1 день |
| #io-14 | Повний 32-бітний код виходу Windows у `ExitStatus` | стандартна бібліотека, 0.5 дня |
| #io-15 | Справжнє асинхронне введення-виведення через io_uring / kqueue / IOCP | `core.io.engine`, 1–2 тижні |
| #io-16 | Ізольована тестова інфраструктура для `IoEngine` | інфраструктура, 1 день |

:::danger{title="Файлове введення-виведення на Windows не реалізовано"}

Два наведені вище рядки для Windows (#io-9 відображення прапорців відкриття, #io-11 права доступу) звучать як завершальні штрихи над робочим портом. Це не так. **Файлового рівня для Windows немає взагалі**, і цю кількість легко перевірити: `core/sys/windows/kernel32.vr` оголошує загалом **три** обгортки `public fn safe_*`, з яких рівно одна — `safe_close` — є файловою операцією. `open`, `read`, `write`, `lseek`, `fstat`, `fsync`, `ftruncate` та `dup` не мають обгортки для виклику, і ні `core/io/file.vr`, ні `core/io/fs.vr` не можуть їх прив’язати. Блок `mount` із `@cfg(target_os = "windows")` у `file.vr` прив’язує `safe_close`, `Stat` і константи прапорців — і більше нічого. Відповідний блок у `fs.vr` прив’язує одне ім’я `GetFileAttributesW` — сире `extern`-оголошення без тіла — і потім ніколи його не викликає, тож уся поверхня файлової системи Windows зводиться до одного `mount` однієї функції, до якої ніщо не звертається.

Усе на цій сторінці, що описує файли, каталоги та шляхи, стосується **Linux та macOS**. Розбір шляхів — `Path`, `PathBuf`, `Prefix`, `MAIN_SEPARATOR` — є чистою роботою з текстом і справді працює всюди, саме тому наведені вище написання для Windows є реальними. Відкриття файлу — ні.

Це зазначено тут прямо, а не залишено на здогад із таблиці прогалин, оскільки читач, який випустить код під Windows, покладаючись на оцінку «0.5 дня» для #io-9, дізнається правду вже під час виконання.

:::

---

## Перехресні посилання {#cross-references}

- **[net](/uk/docs/stdlib/net)** — сокети TCP/UDP реалізують `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/uk/docs/stdlib/async)** — виконавець, що керує асинхронним введенням-виведенням.
- **[text](/uk/docs/stdlib/text)** — розбір / форматування тексту, прочитаного з файлів.
- **[sys](/uk/docs/stdlib/sys)** — системні виклики V-LLSI, що лежать в основі `fs.*`.
