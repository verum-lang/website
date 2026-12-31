---
sidebar_position: 1
title: io
description: Файли, шляхи, stdio, процеси, протоколи Read/Write, буферизоване введення-виведення.
status: partial
status_detail: "Відповідність в інтерпретаторі покриває шляхи, пов’язані лише з даними та конструюванням, у підмодулях введення-виведення. Операції read/write/seek для Reader, Writer, Cursor та File залишаються обмеженими диспетчеризацією методів з урахуванням області видимості mount. Живе введення-виведення та виконання процесів потребують окремого тестового покриття з фікстурами."
status_defects:
  - area: "Протоколи (io.protocols)"
    summary: "Диспетчеризація типових адаптерів Read/Write та регресії псевдоніма Cursor проходять в інтерпретаторі; нативний паритет Tier-1 очікує повної верифікації"
  - area: "Файли (io.file)"
    summary: "Системні виклики File для Windows прив'язують обгортки kernel32/common на рівні вихідного коду; нативне виконання на раннерах Windows залишається неверифікованим"
  - area: "Файлова система (io.fs)"
    summary: "FileType надає 4 варіанти (File, Dir, Symlink, Unknown), а не всі спеціальні типи файлів POSIX"
  - area: "Процеси (io.process)"
    summary: "Command.{spawn,output,status} повертають Result<_, Text> замість IoResult<T>; Output.stdout повертає Text, а не сирі байти"
  - area: "Рушій I/O (io.engine)"
    summary: "Асинхронне опитування введення-виведення через IoEngine.poll залишається частковим на різних платформах"
locale: "uk"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/uk/docs/stdlib/io"
---

# `core.io` — Файли, шляхи, потоки, процеси {#core-io-files-paths-streams-processes}

Файлове введення-виведення, робота зі шляхами, стандартні потоки, дочірні процеси, буферизовані потоки та сімейство протоколів `Read`/`Write`/`Seek`/`BufRead`. `core.io` належить до **Кільця 2 (`data`)**; протоколи асинхронного введення-виведення (`AsyncRead`, `AsyncWrite`, `AsyncBufRead`) містяться в [`core.async.io_protocols`](/uk/docs/stdlib/async) (Кільце 3).

### Прелюдія (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` реекспортує:

- **Помилки:** `IoError`, `IoResult`
- **Синхронні протоколи:** `Read`, `Write`, `BufRead` (`AsyncRead` і `AsyncWrite` містяться в `core.async.io_protocols`, а не в `core.io.prelude`)
- **Типи:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Функції:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir` та (на Linux, macOS і Windows) `read_dir`

На парасольковому рівні `core.io` функція `core.io.copy` є допоміжною функцією копіювання потоків із `core.io.buffer` (використовуйте `core.io.fs.copy` для копіювання файлів), а `Cursor<T>` підключається з `core.io.buffer`.

## Вибір абстракції введення-виведення {#choosing-an-io-abstraction}

| Потреба | Використовуйте | Основна поверхня |
| --- | --- | --- |
| Узагальнені потоки байтів або рядків і структурована класифікація помилок введення-виведення | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Відкриття, створення, читання або запис файлів ОС із явними прапорцями | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Зменшення кількості системних викликів або позиціювання в байтових буферах у пам'яті | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Робота зі шляхами, обхід каталогів і перевірка прав доступу та метаданих | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Стандартні консольні потоки або запуск зовнішніх дочірніх процесів ОС | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Неблокувальні асинхронні потоки або платформне мультиплексування подій (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/uk/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Швидкий старт {#quick-start}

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

## Поширені рецепти введення-виведення {#common-io-recipes}

| Задача | API | Модуль |
|---|---|---|
| Прочитати або записати весь файл | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Буферизувати повторювані дрібні читання/записи | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Буфер байтів у пам’яті з позиціюванням (`seek`) | `BufferCursor<T>` (псевдонім `Cursor<T>`) | `core.io.buffer` |
| Побудова та інспекція шляхів файлової системи | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Обхід каталогів і перегляд метаданих | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Запуск дочірнього процесу | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| Неблокувальне асинхронне потокове I/O | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Стан підмодулів {#submodule-status}

| Модуль | Стан | Набір тестів відповідності |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — покрито `IoErrorKind` (20 варіантів), `StreamError`, `SeekFrom`, відповідність POSIX `errno` та `IoResult`; частина викликів методів протоколів залишається обмеженою перекриттям простими іменами. |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — константи місткості буфера (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) і конструювання `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter`. |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — незмінна поверхня `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), варіанти `Component`, а також конструювання `PathBuf` і мутація `push`. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — фабричні функції (`stdin`/`stdout`/`stderr`), обгортки блокувань і `print`/`println`/`eprint`/`eprintln`; обгортки блокувань працюють як маркерні дескриптори без взаємного виключення. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — константи `O_*`, текучий будівник `OpenOptions`, фабрика `File.options` і кросплатформні прив’язки системних викликів для Linux/macOS/Windows (тести часу виконання наразі виконуються на хостах POSIX). |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 варіанти), двостороннє перетворення режиму `Permissions`, а також операції каталогів, метаданих і `ReadDir` для POSIX і Windows. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 варіанти), `ExitStatus` поверх кодування POSIX `waitpid` і текучий будівник `Command`. |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — конструювання майбутніх значень читання, запису та скидання буфера, а також опитування `WriteFuture<W>.await` у володінні для станів очікування, часткового прогресу, порожніх буферів, `WriteZero` і помилок введення-виведення. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — константи місткості та закони прапорців `IoEvent` `Read`/`Write`/`ReadWrite`. |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — псевдонім `IoError` для `StreamError` і досяжність `IoErrorKind` / `SeekFrom` / `IoResult` / `print` через `core.io.*`. |

| Вихідний файл | Що в ньому |
|---|---|
| `protocols.vr` | протоколи `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 варіантів), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (та блокування); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 варіантів: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 варіанти: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; операції з файловою системою (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (псевдонім `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 варіанти: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; платформний мультиплексор (kqueue / epoll / IOCP) |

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

Очікування `WriteFuture<W>` у володінні — зокрема `WriteFuture<TcpStream>.await` — безпосередньо розв’язує її вихідний тип `IoResult<Int>` крізь узагальнені та перейменовані псевдоніми типів під час компіляції із вбудованим архівом стандартної бібліотеки. Майбутні значення, які запозичують локальний потік або буфер замість володіння записувачем і буфером, відхиляються перевіркою позик (`E312`).

:::caution{title="Зручні імена належать конкретним типам, а не протоколам"}

`AsyncRead`, `AsyncWrite` і `AsyncBufRead` — це протоколи на основі опитування;
`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async` і `AsyncLines` у цих протоколах відсутні.
Зручні асинхронні методи визначені на конкретних типах:

| Операція | Метод | Тип |
|---|---|---|
| Асинхронне читання наступного рядка | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Асинхронне читання решти байтів | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Асинхронний запис усіх байтів | `write_all(&[Byte])` | `AsyncFile` |
| Асинхронне читання решти тексту UTF-8 | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` повертає `Maybe<Text>`, де `Maybe.None` позначає EOF,
а не кількість байтів, де `0` позначає EOF. Для асинхронної ітерації по
рядках пишіть явний цикл.

`AsyncFile` і `BufReader<FdReader>.next_line_async` виконують синхронне
файлове введення-виведення в потоці опитування («sync-under-async»).

:::

`AsyncFile` обгортає синхронні операції `File` у потоці опитування; пряма
маршрутизація готовності `io_uring` / `kqueue` / IOCP через
`core.io.engine.IoEngine.poll` залишається частковою.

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

// Реалізує Read, Write, Seek, Drop, Clone
```

### Допоміжні функції зручності (на рівні файлу) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

Парасольковий модуль верхнього рівня `core.io` реекспортує `file.read` як `read_file`, а `file.write` — як `write_file`, щоб прості імена функцій не перекривали методи протоколів `Read.read` і `Write.write`.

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

Біти модифікаторів (CREAT/EXCL/TRUNC/APPEND) є по одному встановленому біту й попарно не перетинаються — перевірено `law_modifier_flags_pairwise_disjoint` у `core-tests/io/file/property_test.vr`.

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
bw.buffer_len() -> Int                              // кількість байтів у буфері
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
// `Cursor<T>` є канонічним псевдонімом для `BufferCursor<T>` у `core.io.buffer`.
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

### Ідіоматична порядкова обробка {#idiomatic-line-processing-post-io-1}

> **Відоме обмеження — лише в інтерпретаторі:** За компіляції AOT
> `BufReader.read_until` дає збій на першому рядку, оскільки його внутрішній
> цикл `available.iter().enumerate()` втрачає конвенцію посилань внутрішнього
> ітератора крізь узагальнений адаптер. Тому порядкове читання через
> `BufReader.lines()` працює лише в інтерпретаторі; `read_to_string` і
> `write` працюють на обох рівнях.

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

## Стандартні потоки {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Блокування (маркерні обгортки — не забезпечують взаємного виключення):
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
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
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
p.is_file() -> Bool / p.is_dir() -> Bool           // для символічних посилань використовуйте fs.is_symlink(&p)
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

Імпортуйте `read_dir` із `core.io.fs`, `core.io` або `core.io.prelude` на Linux, macOS та Windows. На FreeBSD цей ітератор недоступний. Реалізація для Windows використовує широкі шляхи (wide paths) й відхиляє некоректні імена UTF-16. Обхід каталогів і розв’язання посилань на Windows не мають наскрізної валідації.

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

| Метод | Повертає |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Примітка:** 4-варіантний `FileType` зводить 8 типів POSIX (блокові / символьні пристрої / fifo / сокети потрапляють до `Unknown`). Споживачам, яким потрібен повний набір, слід інспектувати біти режиму файлу платформи через її низькорівневий інтерфейс `stat`. Тести POSIX `S_IS*` описують класифікацію за бітами; самі по собі вони не вимагають компонування з libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // побітова маска PERM_MASK (0o7777)
p.readonly() -> Bool                     // біт запису власника (S_IWUSR) скинутий
p.set_readonly(readonly: Bool)
```

> **Примітка:** Визначено під `@cfg(unix)`; еквівалент для Windows не надається.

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

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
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

> **Відоме обмеження:** Методи `Command` і `run` повертають `Result<_, Text>`
> замість `IoResult<_>`, через що втрачаються структуровані значення
> `IoErrorKind`, які несе решта `core.io`.

### `Child` {#child}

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

### Зручний запуск {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## Рушій введення-виведення (`core.io.engine`) {#i-o-engine-core-io-engine}

Платформно-нативне асинхронне мультиплексування введення-виведення через `kqueue` (macOS/BSD), `epoll` (Linux) або IOCP (Windows) у поєднанні з низькорівневим налаштуванням сокетів (`Socket`) та асинхронними операціями сокетів на базі рушія (`AsyncSocket`). Використовується всередині `core.net.*` і в шляху маршрутизації неблокувального введення-виведення.

### `IoEngine` та `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // обмежується діапазоном [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 блокує, 0 неблокувальний
e.is_ready(fd: Int, event: IoEvent) -> Bool         // неспоживна перевірка готовності
e.take_ready(fd: Int, event: IoEvent) -> Bool       // споживна перевірка готовності
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — допоміжні функції параметрів сокетів {#socket-socket-option-helpers}

Статичні методи простору імен unit, що обгортають сирі інтринсики параметрів сокетів на файловому дескрипторі:

| Метод | Сигнатура | Поведінка |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Вмикає неблокувальний режим на `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Відновлює блокувальний режим на `fd`. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Вмикає `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Вмикає `TCP_NODELAY` (вимикає алгоритм Нагла). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Вмикає `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Зчитує відкладену помилку сокета (`SO_ERROR`). |

### `AsyncSocket` — операції сокетів на базі рушія {#asyncsocket-engine-backed-socket-operations}

Обгортає спільний дескриптор `IoEngine` для виконання керованих готовністю операцій accept, read та write із наносекундними тайм-аутами (`-1` блокує безстроково, `0` не блокує; некоректні дескриптори, буфери або від’ємні тайм-аути повертають `-1`, тоді як читання чи запис нульової довжини повертають `0`):

| Метод | Сигнатура | Поведінка |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Прив’язує операції сокетів до `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Очікує вхідне з’єднання на `listen_fd`; повертає прийнятий fd або `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Очікує готовності до читання й зчитує до `len` байтів за сирою адресою буфера `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Очікує готовності до запису й записує до `len` байтів із сирої адреси буфера `buf`. |

---

## Допоміжні типи (у `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // завжди 0 байтів; реалізує Read та AsyncRead
type ByteRepeat is { byte: Byte };   // нескінченно повертає заданий байт; реалізує Read, AsyncRead і byte(&self) -> Byte
type Sink is ();                     // записувач, що відкидає весь увід; реалізує Write та AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` і `ByteRepeat` реалізують `AsyncRead` (а `Sink` реалізує `AsyncWrite`) у `core.async.io_protocols`, тому їх можна передавати безпосередньо до `read_async`, `write_async` та `flush_async`. `ByteRepeat.byte(&self) -> Byte` зчитує налаштований байт без розкриття приватного поля.

Курсор у пам’яті `Cursor<T>` канонічно визначено в `core.io.buffer` як
`public type Cursor<T> is BufferCursor<T>;` (підключайте з `core.io.buffer`).

### Читачі-адаптери {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // спершу повністю T, потім U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Ітератори {#iterators}

Кожен ітератор вводу-виводу в `core.io` — `BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components` і `PathIter` —
реалізує одночасно `Iterator` та `IntoIterator`, тож кожен із них можна напряму
використовувати в циклі `for` (`for anc in path.ancestors() { ... }`, `for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Відомі обмеження {#open-defects}

Для `core.io` діють такі обмеження:

| Область | Обмеження |
|---|---|
| Диспетчеризація методів протоколів | Перекриття простими іменами може призводити до помилкової диспетчеризації методів `Read`/`Write`/`Seek`/`BufRead` на адаптерах із `protocols.vr` (`EmptyReader`, `Sink`). |
| `Path.file_name` | Завершальні роздільники шляху потребують обережної обробки на межах символів і байтів. |
| Блокування стандартних потоків | `Stdin.lock`, `Stdout.lock` і `Stderr.lock` працюють як маркерні обгортки без взаємного виключення. |
| `FileType` | Надає чотири варіанти (`File`, `Dir`, `Symlink`, `Unknown`), без спеціальних типів файлів POSIX (пристрої, FIFO, сокети). |
| `Command` / `Output` | `Command.{spawn, output, status}` і `run` повертають `Result<_, Text>` замість `IoResult<T>`, а `Output.stdout`/`stderr` повертають `Text` замість сирих байтів (поля `stdout_bytes`/`stderr_bytes` зберігають сирі байти). |
| `ExitStatus` (Windows) | Зберігає сирий код завершення процесу Windows напряму (`is_exited()` завжди `true`; `is_signaled()` завжди `false`, `signal()` дорівнює `0`). |
| `IoEngine` | Кросплатформне асинхронне мультиплексування введення-виведення (`io_uring` / `kqueue` / IOCP) залишається частковим. |

:::caution{title="Покриття часу виконання для файлового введення-виведення File у Windows"}

`core/io/file.vr` прив’язує файлові операції Windows (`windows_open_file`,
`windows_close_file`, `read_descriptor`, `write_descriptor`,
`windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync`
і `truncate`) через `core.sys.windows.kernel32` та `core.sys.common`,
а `core/io/fs.vr` прив’язує операції каталогів, метаданих, видалення,
перейменування, жорстких посилань, канонізації, поточного каталогу й
`ReadDir` для Windows. Проте наскрізна відповідність під час виконання
для `File` і `fs` наразі виконується на **Linux і macOS**; виконання під
час роботи на Windows залишається неверифікованим на раннерах CI.

:::

---

## Перехресні посилання {#cross-references}

- **[net](/uk/docs/stdlib/net)** — сокети TCP/UDP реалізують `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/uk/docs/stdlib/async)** — виконавець, що керує асинхронним введенням-виведенням.
- **[text](/uk/docs/stdlib/text)** — розбір / форматування тексту, прочитаного з файлів.
- **[sys](/uk/docs/stdlib/sys)** — системні виклики V-LLSI, що лежать в основі `fs.*`.
