---
sidebar_position: 1
title: "io — ввод-вывод"
description: "Файлы, пути, стандартные потоки, процессы, протоколы Read/Write и буферизованный ввод-вывод."
status: partial
status_detail: "Проверка соответствия в интерпретаторе охватывает пути, работающие только с данными и конструированием, во всех подмодулях ввода-вывода. Операции чтения, записи и позиционирования у Reader, Writer, Cursor и File по-прежнему ограничены диспетчеризацией методов с учётом области видимости mount. Живой ввод-вывод и запуск процессов требуют отдельного покрытия фикстурами."
status_defects:
  - area: "Протоколы ввода-вывода (io.protocols)"
    summary: "Диспетчеризация адаптеров Read/Write по умолчанию и регрессии псевдонимов Cursor проходят в интерпретаторе; нативный паритет Уровня 1 ожидает полной проверки"
  - area: "Файлы (io.file)"
    summary: "Системные вызовы File для Windows привязывают обёртки kernel32/common на уровне исходного кода; нативное выполнение во время выполнения на раннерах Windows остаётся непроверенным"
  - area: "Файловая система (io.fs)"
    summary: "FileType предоставляет 4 варианта (File, Dir, Symlink, Unknown), а не все специальные типы файлов POSIX"
  - area: "Процессы (io.process)"
    summary: "Command.{spawn,output,status} возвращают Result<_, Text> вместо IoResult<T>; Output.stdout возвращает Text вместо сырых байтов"
  - area: "Движок ввода-вывода (io.engine)"
    summary: "Асинхронный опрос ввода-вывода через IoEngine.poll остаётся частичным на разных платформах"
locale: "ru"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/ru/docs/stdlib/io"
---

# `core.io` — файлы, пути, потоки, процессы {#core-io-files-paths-streams-processes}

Файловый ввод-вывод, работа с путями, стандартные потоки, дочерние процессы,
буферизованные потоки и семейство протоколов `Read`/`Write`/`Seek`/`BufRead`.
Модуль `core.io` располагается в **Ring 2 (`data`)**; асинхронные протоколы
ввода-вывода (`AsyncRead`, `AsyncWrite`, `AsyncBufRead`) находятся в
[`core.async.io_protocols`](/ru/docs/stdlib/async) (Ring 3).

### Прелюдия (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` реэкспортирует:

- **Ошибки:** `IoError`, `IoResult`
- **Синхронные протоколы:** `Read`, `Write`, `BufRead` (`AsyncRead` и `AsyncWrite` находятся в `core.async.io_protocols`, а не в `core.io.prelude`)
- **Типы:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Функции:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir`, а также (в Linux, macOS и Windows) `read_dir`

На верхнем уровне зонтичного модуля `core.io` функция `core.io.copy` — это
вспомогательная функция потокового копирования из `core.io.buffer` (для
копирования файла в файл используйте `core.io.fs.copy`), а `Cursor<T>`
подключается из `core.io.buffer`.

## Выбор абстракции ввода-вывода {#choosing-an-io-abstraction}

| Задача | Что использовать | Основная поверхность |
| --- | --- | --- |
| Обобщённые потоки байтов или строк и структурированная классификация ошибок ввода-вывода | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Открытие, создание, чтение или запись файлов ОС с явными флагами | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Снижение числа системных вызовов или позиционирование в байтовых буферах в памяти | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Работа с путями, обход каталогов и проверка прав доступа и метаданных | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Стандартные консольные потоки или запуск внешних дочерних процессов ОС | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Неблокирующие асинхронные потоки или платформенное мультиплексирование событий (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/ru/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Быстрый старт {#quick-start}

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

## Частые рецепты ввода-вывода {#common-io-recipes}

| Задача | API | Модуль |
|---|---|---|
| Прочитать или записать файл целиком | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Буферизовать повторяющиеся мелкие чтения/записи | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Байтовый буфер в памяти с позиционированием | `BufferCursor<T>` (псевдоним `Cursor<T>`) | `core.io.buffer` |
| Конструировать и разбирать пути файловой системы | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Обходить каталоги и проверять метаданные | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Запустить дочерний процесс | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| Неблокирующий асинхронный потоковый ввод-вывод | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Статус подмодулей {#submodule-status}

| Модуль | Статус | Набор тестов соответствия |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — покрыты `IoErrorKind` (20 вариантов), `StreamError`, `SeekFrom`, соответствие POSIX `errno` и `IoResult`; часть вызовов методов протоколов остаётся ограниченной затенением короткими именами. |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — константы ёмкости буфера (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) и конструирование `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter`. |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — неизменяемая поверхность `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), варианты `Component`, а также конструирование `PathBuf` и мутация `push`. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — фабричные функции (`stdin`/`stdout`/`stderr`), обёртки блокировок и `print`/`println`/`eprint`/`eprintln`; обёртки блокировок выступают маркерными дескрипторами без взаимного исключения. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — константы `O_*`, текучий построитель `OpenOptions`, фабрика `File.options` и кроссплатформенные привязки системных вызовов для Linux/macOS/Windows (тесты времени выполнения в настоящее время выполняются на узлах POSIX). |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 варианта), обратимое преобразование режима `Permissions`, а также операции каталогов, метаданных и `ReadDir` для POSIX и Windows. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 варианта), `ExitStatus` поверх POSIX-кодирования `waitpid` и текучий построитель `Command`. |
| `core.async.io_protocols` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — конструирование футур чтения, записи и сброса буфера, а также опрос владеющей `WriteFuture<W>.await` для ожидания (`Pending`), частичного прогресса, пустых буферов, `WriteZero` и ошибок ввода-вывода. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — константы ёмкости и законы флагов `IoEvent` `Read`/`Write`/`ReadWrite`. |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — псевдоним `IoError` для `StreamError` и достижимость `IoErrorKind` / `SeekFrom` / `IoResult` / `print` через `core.io.*`. |

| Исходный файл | Что в нём находится |
|---|---|
| `protocols.vr` | Протоколы `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 вариантов), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (и их блокировки); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 вариантов: `Prefix`, `RootDir`, `CurDir`, `ParentDir`, `Normal`); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 варианта: `File`, `Dir`, `Symlink`, `Unknown`), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; операции файловой системы (`metadata`/`exists`/`is_file`/`is_dir`/`is_symlink`/`create_dir`/`remove_dir`/`read_dir`/`rename`/`copy`/`canonicalize`/`temp_dir`/`current_dir`/`walk_dir`) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (псевдоним `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 варианта: `Inherit`, `Piped`, `Null`); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; поплатформенный мультиплексор (`kqueue` / `epoll` / `IOCP`) |

---

## Типы ошибок {#error-types}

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
    | Other;             // универсальный вариант (несёт необязательное поле message)

type IoResult<T> is Result<T, StreamError>;

// Публичный псевдоним: IoError == StreamError. Оба имени принимают одно и то же значение.
type IoError is StreamError;
```

### Конструкторы {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // зафиксированы POSIX-стабильные коды
StreamError.from_errno(errno: Int) -> StreamError            // псевдоним для from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // из платформенной ошибки ОС
```

### Методы доступа {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### Таблица POSIX-стабильных errno {#posix-stable-errno-table}

Эти коды дают одинаковый `IoErrorKind` на любой платформе:

| errno | код | вариант |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Коды вне этой таблицы диспетчеризуются через `io_error_kind_from_os_code`,
который ограничен `@cfg` для каждой платформы — значения Linux и macOS пересекаются
с числовыми конфликтами (например, в Linux `EAGAIN=11` сталкивается с `EDEADLK=11` в macOS),
поэтому единая общая таблица незаметно классифицировала бы ошибки неверно. Полный поплатформенный
диспетчер см. в [`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213).

---

## Протоколы Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // по умолчанию
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // по умолчанию; повторяет при EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // по умолчанию
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Сцепленный читатель (`Chain`) владеет обоими входными читателями. Чтение в пустой
приёмник возвращает ноль без вызова ни одного из читателей. Если первый читатель возвращает
ошибку, следующее непустое чтение повторяет обращение к нему. Как только этот читатель
вернёт ноль для непустого приёмника, все последующие данные поступают от второго читателя.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // по умолчанию; повторяет при EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // по умолчанию
}
```

Писатель может обновлять собственное состояние во время `write` или `flush`. Заимствование
писателя завершается при возврате из метода. Буферизующая реализация сохраняет
необходимые ей байты после завершения вызова.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // по умолчанию
    fn rewind(&mut self) -> IoResult<()>;                             // по умолчанию
    fn stream_len(&mut self) -> IoResult<Int>;                        // по умолчанию
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // по умолчанию
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` добавляет байты в переданный список и включает первый
совпавший разделитель. Метод возвращает количество добавленных байтов. Любые байты
после разделителя остаются доступными для следующего чтения. В конце ввода
метод возвращает ноль, если не было добавлено ни одного байта.

### Асинхронные варианты {#async-variants}

```verum
// core/async/io_protocols.vr — эти протоколы основаны на опросе (POLL).
// Именно их вы РЕАЛИЗУЕТЕ, и ни один из их методов не является `async fn`.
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

Используйте `read_async(reader, input)`, `write_async(writer, bytes)` и
`flush_async(writer)` для создания футур. Ожидание `write_async(writer, bytes)`
возвращает общее количество байтов или ошибку ввода-вывода от писателя.

Каждый вызов `poll_write` передаёт писателю владение списком, содержащим
незаписанные байты. Писатель может удержать этот список. Возвращая
`Poll.Pending`, он сообщает о нулевом прогрессе. Следующий опрос повторяет то же окно.
Когда писатель сообщает положительное частичное число, футура пробуждает задачу
и при следующем опросе отправляет оставшийся суффикс. Пустой вход завершается
нулём. Для непустого входа нулевое количество порождает `WriteZero`. Отрицательное
количество или количество, превышающее предложенное окно, порождает `InvalidData`.

Ожидание владеющей `WriteFuture<W>` — например `WriteFuture<TcpStream>.await` —
напрямую разрешает её выходной тип `IoResult<Int>` через обобщённые и переименованные
псевдонимы типов при компиляции со встроенным архивом стандартной библиотеки. Футуры,
которые заимствуют локальный поток или буфер вместо владения писателем и буфером,
отклоняются проверкой заимствований (`E312`).

:::caution{title="Удобные имена находятся на конкретных типах, а не в протоколах"}

`AsyncRead`, `AsyncWrite` и `AsyncBufRead` — протоколы, основанные на опросе;
методов `read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async` и типа `AsyncLines` в этих протоколах нет.
Асинхронные вспомогательные методы определены на конкретных типах:

| Операция | Метод | Тип |
|---|---|---|
| Асинхронно прочитать следующую строку | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Асинхронно прочитать оставшиеся байты | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Асинхронно записать все байты | `write_all(&[Byte])` | `AsyncFile` |
| Асинхронно прочитать оставшийся текст UTF-8 | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` возвращает `Maybe<Text>`, где `Maybe.None` сигнализирует
о конце файла (EOF), а не количество байтов с `0` в качестве признака EOF.
Для асинхронного перебора строк используйте явный цикл.

`AsyncFile` и `BufReader<FdReader>.next_line_async` выполняют синхронный
файловый ввод-вывод в опрашивающем потоке («sync-under-async»).

:::

`AsyncFile` оборачивает синхронные операции `File` в опрашивающем потоке;
прямая маршрутизация событий готовности `io_uring` / `kqueue` / `IOCP` через
`core.io.engine.IoEngine.poll` остаётся частичной.

---

## Файловые операции {#file-operations}

### Открытие {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // только для чтения
File.create(path: &Text) -> IoResult<File>          // усечение/создание для записи
File.create_new(path: &Text) -> IoResult<File>      // ошибка, если уже существует

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // ошибка, если уже существует
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### Методы `File` {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Реализует Read, Write, Seek, Drop, Clone
```

### Вспомогательные функции (уровень файла) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

Зонтичный модуль верхнего уровня `core.io` реэкспортирует `file.read` под
именем `read_file` и `file.write` под именем `write_file`, чтобы короткие
имена свободных функций не затеняли методы протоколов `Read.read` и
`Write.write`.

`core.io.file.read_async(&path).await` возвращает полную последовательность байтов,
включая пустой список для пустого файла. Открытие отсутствующего файла возвращает ошибку
ввода-вывода с видом `IoErrorKind.NotFound`.

`AsyncFile` владеет своим дескриптором. Выход из области видимости закрывает его. `get_ref()` и
`get_mut()` заимствуют базовый `File`. `into_inner()` поглощает обёртку
и передаёт открытый дескриптор в возвращаемый `File`.

### Константы флагов открытия (POSIX-стабильные) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Модифицирующие биты (CREAT/EXCL/TRUNC/APPEND) заданы каждый одним битом и
попарно не пересекаются — это проверено тестом `law_modifier_flags_pairwise_disjoint` в `core-tests/io/file/property_test.vr`.

---

## Буферизованный ввод-вывод {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // ёмкость по умолчанию 8192
BufReader.with_capacity(capacity: Int, R)           // ограничена снизу MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // ёмкость по умолчанию 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // число байтов в буфере
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // сбрасывает буфер на '\n'

// Вспомогательные функции
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` читает до конца файла (EOF) и полностью завершает каждую запись перед чтением следующего блока.
Функция возвращает количество скопированных байтов. `read_all` возвращает байты в исходном
порядке. Обе вспомогательные функции повторяют прерванное чтение, а стандартная реализация `write_all`
повторяет прерванную запись. Читатель или писатель, сообщивший отрицательное число
или больше байтов, чем в переданном срезе, вызывает `InvalidData`. Нулевая запись
при оставшихся байтах вызывает `WriteZero`.

После короткой записи, за которой последовала ошибка, `BufWriter` сохраняет незаписанный
суффикс. Повторный вызов `flush()` продолжает с его первого байта. Если `into_inner()`
возвращает `IntoInnerError`, его метод `into_inner()` восстанавливает буферизованный писатель.

`LineWriter.write()` возвращает количество принятых входных байтов. Если сброс
буфера завершается ошибкой после того, как принята часть строки, следующая запись, явный сброс
или `into_inner()` сообщают об этой ошибке. Повторите попытку, начиная с возвращённого числа байтов.

### Курсор {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` — канонический псевдоним для `BufferCursor<T>` в `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Для Cursor<List<Byte>>: реализует Read + Write + Seek + BufRead.
```

Для владеемого списка байтов или заимствованного среза байтов чтение в позиции конца или за ней возвращает ноль и сохраняет позицию курсора и байты приёмника. Отрицательная позиция чтения возвращает `InvalidInput`. Для владеемого списка `fill_buf()` возвращает пустой срез при EOF, а `consume(n)` продвигает позицию не более чем на число доступных байтов.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // закрывает вызывающий код
FdReader.from_owned_fd(fd: Int) -> FdReader         // закрывает при удалении (drop)
r.raw_fd() -> Int

// Реализует Read. Обращается к функции среды выполнения verum_fd_read_chunk,
// которая сама обрабатывает повторы при EINTR.
```

### Идиоматичная построчная обработка {#idiomatic-line-processing-post-io-1}

> **Известное ограничение — только интерпретатор:** при AOT-компиляции
> `BufReader.read_until` завершается сбоем на первой строке, поскольку его
> внутренний цикл `available.iter().enumerate()` теряет соглашение о ссылках
> внутреннего итератора через обобщённый адаптер. Поэтому построчное чтение
> через `BufReader.lines()` работает только в интерпретаторе; `read_to_string`
> и `write` работают на обоих уровнях.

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

## Стандартные потоки {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Блокировка (маркерные обёртки — не обеспечивают взаимного исключения):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Функции печати (свободные, без IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Вспомогательные функции чтения {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // без завершающего перевода строки
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path и PathBuf {#path-and-pathbuf}

`Path` — это неизменяемое значение Verum, хранящее `Text`; `PathBuf` — его
изменяемый аналог. Оба содержат корректный UTF-8.

### Конструирование {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Инспекция {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: начинается с /  ; Windows: буква диска или UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // псевдоним для is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name без расширения
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // покомпонентно
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // обращается к ФС
p.is_file() -> Bool / p.is_dir() -> Bool           // для символических ссылок используйте fs.is_symlink(&p)
```

### Изменение (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // добавляет с разделителем
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // возвращает false, если в корне
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Буква диска Windows (например, "C:") или UNC
    | RootDir                   // ведущий "/" или "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some для Prefix/Normal, None для остальных
c.to_text() -> Text             // RootDir → "/", CurDir → "." и т. д.
```

`PathBuf.as_path()` возвращает владеемый `Path`. Вызывающий код может сохранять его после
выхода буфера из области видимости. Изменение буфера не затрагивает текст возвращённого
пути.

### Канонизация {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // лексическое разрешение "." / "..", без обращения к ФС
fs.canonicalize(&path) -> IoResult<PathBuf>   // разрешает символические ссылки (обращается к диску)
```

Лексическая нормализация сохраняет байты UTF-8 каждого обычного компонента пути. Она удаляет `.` и отменяет предшествующий компонент для каждого `..`. Абсолютный путь останавливается на своём корне. Относительный путь сохраняет ведущие компоненты `..`, а пустой результат становится `.`. В Unix обратная косая черта является обычным символом имени файла. Пути Windows используют префиксы диска или UNC и принимают любой из разделителей между компонентами.

### Константы {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Операции файловой системы {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // следует по символическим ссылкам
fs.symlink_metadata(&path) -> IoResult<Metadata>     // не следует по символическим ссылкам
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // аналог mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // должен быть пустым
fs.remove_dir_all(&path) -> IoResult<()>            // рекурсивно
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // возвращает число скопированных байтов
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // итератор по DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // рекурсивный

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Импортируйте `read_dir` из `core.io.fs`, `core.io` или `core.io.prelude` в Linux,
macOS и Windows. В FreeBSD итератор недоступен. Реализация для Windows
использует широкие пути и отклоняет некорректные имена UTF-16.
Обход каталогов и разрешение ссылок в Windows не имеют сквозной валидации.

Висячая символическая ссылка имеет собственные метаданные. Вызов `symlink_metadata` на ней
возвращает значение с установленным `is_symlink()`. Вызов `metadata` возвращает ошибку
поиска отсутствующей цели.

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

| Метод | Возвращает |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Примечание:** 4-вариантный `FileType` сворачивает 8 типов POSIX
> (блочное / символьное устройство / FIFO / сокет попадают в `Unknown`). Потребители,
> которым нужен полный набор, должны проверять биты режима файла платформы через
> её низкоуровневый интерфейс `stat`. Тесты POSIX `S_IS*` описывают битовые
> классификации; сами по себе они не требуют компоновки с libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // с битовой маской PERM_MASK (0o7777)
p.readonly() -> Bool                     // бит записи владельца (S_IWUSR) сброшен
p.set_readonly(readonly: Bool)
```

> **Примечание:** определено под `@cfg(unix)`; эквивалент для Windows не предоставляется.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

Рекурсивный обход каталогов выдаёт `IoResult<DirEntry>`.

---

## Процессы {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // завершился штатно с кодом 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0, если не завершён сигналом
es.code() -> Int                 // WEXITSTATUS, имеет смысл только при is_exited()

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // текучий построитель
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

> **Известное ограничение:** методы `Command` и функция `run` возвращают
> `Result<_, Text>` вместо `IoResult<_>`, из-за чего теряются структурированные
> значения `IoErrorKind`, которые несёт остальная часть `core.io`.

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

### Удобный запуск `run` {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## Движок ввода-вывода (`core.io.engine`) {#i-o-engine-core-io-engine}

Платформенно-нативное асинхронное мультиплексирование ввода-вывода через `kqueue`
(macOS/BSD), `epoll` (Linux) или IOCP (Windows) в паре с низкоуровневой
настройкой сокетов (`Socket`) и асинхронными сокетными операциями поверх движка
(`AsyncSocket`). Используется внутренне в `core.net.*` и в пути маршрутизации
неблокирующего ввода-вывода.

### `IoEngine` и `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // ограничено [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 блокирует, 0 не блокирует
e.is_ready(fd: Int, event: IoEvent) -> Bool         // неразрушающая проверка готовности
e.take_ready(fd: Int, event: IoEvent) -> Bool       // проверка готовности с потреблением
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — вспомогательные функции параметров сокета {#socket-socket-option-helpers}

Статические методы единичного пространства имён, оборачивающие низкоуровневые
интринсики параметров сокета над файловым дескриптором:

| Метод | Сигнатура | Поведение |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Включает неблокирующий режим для `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Восстанавливает блокирующий режим для `fd`. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Включает `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Включает `TCP_NODELAY` (отключает алгоритм Нейгла). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Включает `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Считывает отложенную ошибку сокета (`SO_ERROR`). |

### `AsyncSocket` — сокетные операции поверх движка {#asyncsocket-engine-backed-socket-operations}

Оборачивает разделяемый дескриптор `IoEngine` для выполнения операций accept,
read и write по готовности с таймаутами в наносекундах (`-1` — ожидание без
ограничения по времени, `0` — неблокирующий вызов; недопустимые дескрипторы,
описатели, буферы или отрицательные таймауты возвращают `-1`, а чтение или
запись нулевой длины возвращают `0`):

| Метод | Сигнатура | Поведение |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Привязывает сокетные операции к `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Ожидает входящее соединение на `listen_fd`; возвращает принятый fd или `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Ожидает готовности к чтению и читает до `len` байтов по сырому адресу буфера `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Ожидает готовности к записи и записывает до `len` байтов из сырого адреса буфера `buf`. |

---

## Вспомогательные типы (в `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // всегда 0 байтов; реализует Read и AsyncRead
type ByteRepeat is { byte: Byte };   // бесконечно возвращает заданный байт; реализует Read, AsyncRead и byte(&self) -> Byte
type Sink is ();                     // писатель, отбрасывающий весь ввод; реализует Write и AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` и `ByteRepeat` реализуют `AsyncRead` (а `Sink` реализует `AsyncWrite`) в `core.async.io_protocols`, поэтому их можно передавать напрямую в `read_async`, `write_async` и `flush_async`. `ByteRepeat.byte(&self) -> Byte` считывает настроенный байт, не раскрывая приватное поле.

Курсор в памяти `Cursor<T>` канонически определён в `core.io.buffer` как
`public type Cursor<T> is BufferCursor<T>;` (подключайте из `core.io.buffer`).

### Читатели-адаптеры {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // полностью T, затем U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Итераторы {#iterators}

Каждый итератор ввода-вывода в `core.io` — `BytesIter<R>`, `LinesIter<R>`,
`SplitIter<R>`, `StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components` и
`PathIter` — реализует как `Iterator`, так и `IntoIterator`, поэтому любой из них
можно использовать напрямую в цикле `for` (`for anc in path.ancestors() { ... }`,
`for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Известные ограничения {#open-defects}

Для `core.io` действуют следующие ограничения:

| Область | Ограничение |
|---|---|
| Диспетчеризация методов протоколов | Затенение короткими именами может вызывать ошибочную диспетчеризацию методов `Read`/`Write`/`Seek`/`BufRead` у адаптеров из `protocols.vr` (`EmptyReader`, `Sink`). |
| `Path.file_name` | Завершающие разделители пути требуют аккуратной обработки на границах символов и байтов. |
| Блокировки стандартных потоков | `Stdin.lock`, `Stdout.lock` и `Stderr.lock` выступают маркерными обёртками без взаимного исключения. |
| `FileType` | Предоставляет четыре варианта (`File`, `Dir`, `Symlink`, `Unknown`), без специальных типов файлов POSIX (устройства, FIFO, сокеты). |
| `Command` / `Output` | `Command.{spawn, output, status}` и `run` возвращают `Result<_, Text>` вместо `IoResult<T>`, а `Output.stdout`/`stderr` возвращают `Text` вместо сырых байтов (сырые байты хранятся в полях `stdout_bytes`/`stderr_bytes`). |
| `ExitStatus` (Windows) | Хранит сырой код завершения процесса Windows напрямую (`is_exited()` всегда равно `true`; `is_signaled()` всегда равно `false`, `signal()` возвращает `0`). |
| `IoEngine` | Кроссплатформенное асинхронное мультиплексирование ввода-вывода (`io_uring` / `kqueue` / IOCP) остаётся частичным. |

:::caution{title="Покрытие файлового ввода-вывода File во время выполнения на Windows"}

`core/io/file.vr` привязывает файловые операции Windows (`windows_open_file`,
`windows_close_file`, `read_descriptor`, `write_descriptor`,
`windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync` и
`truncate`) через `core.sys.windows.kernel32` и `core.sys.common`, а
`core/io/fs.vr` привязывает операции каталогов, метаданных, удаления,
переименования, жёстких ссылок, канонизации, текущего каталога и `ReadDir` в
Windows. Однако сквозное соответствие во время выполнения для `File` и `fs` в
настоящее время проверяется на **Linux и macOS**; выполнение во время
выполнения на Windows в CI-раннерах остаётся непроверенным.

:::

---

## Перекрёстные ссылки {#cross-references}

- **[net](/ru/docs/stdlib/net)** — сокеты TCP/UDP реализуют `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/ru/docs/stdlib/async)** — исполнитель, управляющий асинхронным вводом-выводом.
- **[text](/ru/docs/stdlib/text)** — разбор и форматирование текста, прочитанного из файлов.
- **[sys](/ru/docs/stdlib/sys)** — системные вызовы V-LLSI, лежащие в основе `fs.*`.
