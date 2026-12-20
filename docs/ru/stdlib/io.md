---
sidebar_position: 1
title: "io — ввод-вывод"
description: "Файлы, пути, стандартные потоки, процессы, протоколы Read/Write и буферизованный ввод-вывод."
status: partial
status_detail: "Проверка соответствия в интерпретаторе охватывает пути, работающие только с данными и конструированием, во всех подмодулях ввода-вывода. Операции чтения, записи и позиционирования у Reader, Writer, Cursor и File по-прежнему ограничены диспетчеризацией методов с учётом области видимости mount. Живой ввод-вывод и запуск процессов требуют отдельного покрытия фикстурами."
status_defects:
  - area: "Протоколы ввода-вывода (io.protocols)"
    summary: "Sink.write / EmptyReader.read / Cursor.read ошибочно диспетчеризуются в sys_read/sys_write (затенение коротким именем)"
  - area: "Протоколы ввода-вывода (io.protocols)"
    summary: "Cursor<T> определён дважды (в protocols.vr и как псевдоним в buffer.vr)"
  - area: "Протоколы ввода-вывода (io.protocols)"
    summary: "Оператор `?` для IoResult<T> теряет StreamError.kind при распространении Err"
  - area: "Пути (io.path)"
    summary: "PathBuf.push имеет расхождение при сравнении Text на равенство через вложенное поле структуры (точечное исправление длины уже внесено; расхождение в eq сохраняется)"
  - area: "Файлы (io.file)"
    summary: "Живой ввод-вывод требует тестовой оснастки с временным каталогом / фикстурами"
  - area: "Файловая система (io.fs)"
    summary: "FileType содержит только 4 варианта (против 8 в POSIX) — блочные/символьные устройства, FIFO и сокеты не представлены"
  - area: "Процессы (io.process)"
    summary: "Command.{spawn,output,status} возвращают Result<_, Text> вместо IoResult<T>; Output.stdout возвращает Text вместо байтов"
  - area: "Движок ввода-вывода (io.engine)"
    summary: "IoEngine.new/destroy требует изолированной тестовой оснастки; полноценный асинхронный ввод-вывод через engine.poll пока в планах"
locale: "ru"
canonicalId: "stdlib/io"
canonicalSha256: "c802c2d838714fc3"
slug: "/ru/docs/stdlib/io"
---

# `core.io` — файлы, пути, потоки, процессы {#core-io-files-paths-streams-processes}

Файловый ввод-вывод, работа с путями, стандартные потоки, процессы и семейство
протоколов `Read`/`Write`/`Seek`/`BufRead`. Предусмотрены как синхронные, так и
асинхронные варианты.

## Статус подмодулей {#submodule-status}

| Модуль | Статус | Набор тестов соответствия |
|---|---|---|
| `protocols.vr` | **partial** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — более 60 тестов закрепляют 20-вариантный `IoErrorKind`, `StreamError`, `SeekFrom`, POSIX-стабильную таблицу `errno` и `IoResult`. 11 помечены `@ignore` из-за диспетчеризации методов `Reader`/`Writer`/`Cursor` (#io-1). |
| `buffer.vr` | **partial** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — константы (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) и конструирование `FdReader`, `BufferCursor`, `BufReader`, `BufWriter`. 7 помечены `@ignore` на уровне методов (#io-1). |
| `path.vr` | **partial** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — более 40 тестов закрепляют неизменяемую поверхность `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), 5-вариантный `Component`, конструирование `PathBuf`. Изменяемая поверхность `PathBuf` (`push`/`pop`/`set_extension`) частично заблокирована дефектом #io-4. |
| `stdio.vr` | **partial** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — фабричные функции (`stdin`/`stdout`/`stderr`), создание блокировок, `print`/`println`/`eprint`/`eprintln` (вживую, без паник). Методы чтения/записи заблокированы дефектом #io-1. |
| `file.vr` | **partial** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — константы `O_*` (POSIX-стабильные значения), текучий построитель `OpenOptions`, фабрика `File.options`. Файловый ввод-вывод заблокирован #io-1 + #io-8 (оснастка временного каталога). |
| `fs.vr` | **partial** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — 4-вариантный `FileType` и предикаты, обратимое преобразование режима `Permissions`. Живые операции ФС заблокированы #io-1 + #io-8. |
| `process.vr` | **partial** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — 3-вариантный `Stdio`, `ExitStatus` поверх POSIX-кодирования `waitpid`, текучий построитель `Command`. Живой запуск процессов заблокирован #io-1 + #io-8. |
| `async_protocols.vr` | **partial** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — конструирование футур чтения, записи и сброса буфера. Опрос записи покрывает состояние ожидания (`Pending`), частичный прогресс, завершение и ошибки ввода-вывода. |
| `engine.vr` | **partial** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — константы ёмкости и законы флагов `IoEvent` `Read`/`Write`/`ReadWrite`. Жизненный цикл движка заблокирован #io-16 (изолированная тестовая оснастка). |
| `mod.vr` | **partial** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — подтверждён псевдоним `IoError = StreamError`; проверена достижимость `IoErrorKind` / `SeekFrom` / `IoResult` / функций `print` через `core.io.*`. |

| Исходный файл | Что в нём находится |
|---|---|
| `protocols.vr` | Протоколы `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 вариантов), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Cursor<T>`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `async_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (и их блокировки); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 вариантов: `Prefix`, `RootDir`, `CurDir`, `ParentDir`, `Normal`); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 варианта: `File`, `Dir`, `Symlink`, `Unknown`), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; операции файловой системы (`metadata`/`exists`/`is_file`/`is_dir`/`is_symlink`/`create_dir`/`remove_dir`/`read_dir`/`rename`/`copy`/`canonicalize`/`temp_dir`/`current_dir`/`walk_dir`) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (псевдоним `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 варианта: `Inherit`, `Piped`, `Null`); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; поплатформенный мультиплексор (`kqueue` / `epoll` / `IOCP`) |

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

:::caution{title="Удобные имена находятся на ТИПАХ, а не в протоколах"}

`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async` и `lines_async` отсутствуют в `core/`, а раньше этот
блок объявлял все пять как методы протокола. Три другие страницы
были написаны по нему, так что если вы скопировали
`reader.read_line_async(&mut line).await` с этого сайта — оно появилось
оттуда.

Сами ВОЗМОЖНОСТИ существуют — под другими именами, на конкретных типах:

| чего вы ожидали | что вызывать | на чём |
|---|---|---|
| `read_line_async` | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader` |
| `read_to_end_async` | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| `write_all_async` | `write_all(...)` | `AsyncFile` |
| `read_to_string` | `read_to_string(&mut Text)` | `AsyncFile` |

Обратите внимание на изменение ФОРМЫ ответа в первой строке: `next_line_async` возвращает
`Maybe<Text>` — `Maybe.None` означает EOF — тогда как вымышленный
`read_line_async` возвращал количество байтов, где `0` означало EOF. Код,
перенесённый имя-в-имя, зациклится навечно.

Для `lines_async` и типа `AsyncLines` аналога нет: пишите
цикл вручную. А асинхронные методы `AsyncFile` сегодня работают по схеме
sync-under-async (`next_line_async` — это буквально `self.next_line()`), о чём
идёт речь в оговорке ниже.

:::

Текущая реализация асинхронного ввода-вывода выполняет синхронный ввод-вывод в рабочем потоке
(«sync-under-async») — настоящая маршрутизация `io_uring` / `kqueue` / `IOCP` через
`core.io.engine.IoEngine.poll` находится в плане работ (задача #io-15).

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

// Реализует Read, Write, Seek, AsyncRead, AsyncWrite
```

### Вспомогательные функции (уровень файла) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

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
попарно не пересекаются — это проверено тестом `core-tests/io/file/property_test.vr::law_modifier_flags_pairwise_disjoint`.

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
bw.buffer_len() -> Int                              // сейчас в буфере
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
// `Cursor<T>` — псевдоним для `BufferCursor<T>` (см. открытый дефект §1 — коллизия псевдонимов с Cursor из protocols.vr).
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

### Идиоматичная построчная обработка (после #io-1) {#idiomatic-line-processing-post-io-1}

> **Открытый дефект — этот шаблон падает в режиме AOT.** Проверено
> на `docs/by-example/19-file-io`: интерпретатор печатает каждую строку, а
> AOT-бинарный файл корректно записывает и читает файл, но затем падает с ошибкой памяти внутри
> `BufReader.read_until` на первой итерации. Адрес сбоя ЯВЛЯЕТСЯ
> данными — файл, начинающийся с `line one…`, падает по адресу `0x6c` (`'l'`), файл,
> начинающийся с `Zebra…`, — по адресу `0x5a` (`'Z'`), в обоих случаях на одной и той же инструкции — так что
> цикл разыменовывает ЗНАЧЕНИЕ элемента там, где ожидает ссылку.
> Причина лежит на один уровень ниже: `read_until` проходит по
> `available.iter().enumerate()`, а обобщённый адаптер итератора стирает информацию о том,
> какое соглашение о ссылках использовал его внутренний источник. Пока это не исправлено,
> построчное чтение работает только в интерпретаторе; `read_to_string` и `write` не затронуты на обоих
> уровнях.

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

## Стандартные потоки {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Блокировка (пока пустая заглушка — без реального взаимного исключения, см. задачу #io-7):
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
Path.from_str(s: &str) -> Path                     // сырой строковый литерал

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &str) -> PathBuf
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
p.is_file() -> Bool / is_dir() / is_symlink()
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

> **Открытый дефект** (#io-4): `PathBuf.push` относительного компонента имеет
> расхождение при сравнении `Text` на равенство после конкатенации разделителя и суффикса.
> Содержимое байтов корректно (длина 15 для `/home/user` + `docs`), однако
> прямое сравнение `Text.eq` между формой, собранной через `push`, и литеральной
> формой не проходит — по всей видимости, через доступ к вложенному полю структуры в цепочке
> `push`/`push_str` не сохраняется инвариант `Text` (состояние встроенной короткой строки или
> кэш хэша). Точечное исправление длины уже внесено (было 28 →
> стало 15); расхождение равенства зафиксировано в
> [`core-tests/io/path/regression_test.vr §A`](https://github.com/verum-lang/verum/blob/main/core-tests/io/path/regression_test.vr).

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
Обход каталогов и разрешение ссылок в Windows ещё требуют тестирования.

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

| | |
|---|---|
| `ft.is_file() -> Bool` |  |
| `ft.is_dir() -> Bool` |  |
| `ft.is_symlink() -> Bool` |  |


> **Примечание** (#io-10): 4-вариантный `FileType` сворачивает 8 типов POSIX
> (блочное / символьное устройство / FIFO / сокет попадают в `Unknown`). Потребители,
> которым нужен полный набор, должны проверять биты режима файла платформы через
> её низкоуровневый интерфейс `stat`. Тесты POSIX `S_IS*` описывают битовые
> классификации; сами по себе они не требуют компоновки с libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // с битовой маской PERM_MASK
p.readonly() -> Bool                     // ни один бит записи не установлен
p.set_readonly(readonly: Bool)
```

> **Примечание** (#io-11): Для Windows эквивалента пока нет.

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

type Output is { ... };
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

> **Открытый дефект** (#io-13): `Command` возвращает `Result<_, Text>`, а не
> `IoResult<_>` — при этом теряется структурированная информация `IoErrorKind`, которую
> несёт остальная часть `core.io`. Переход на `IoResult<T>` запланирован в одном из будущих
> выпусков.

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

### Удобный запуск `run` {#run-convenience}

```verum
run(cmd: Text) -> IoResult<Output>
```

---

## Движок ввода-вывода (асинхронный мультиплексор) {#i-o-engine-async-multiplexer}

Платформенно-нативный асинхронный ввод-вывод через `kqueue` (macOS/BSD), `epoll` (Linux)
или IOCP (Windows). Используется внутренне в `core.net.*` и в долгосрочном пути
маршрутизации асинхронного ввода-вывода.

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

## Вспомогательные типы (в `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // всегда 0 байтов
type ByteRepeat is { byte: Byte };   // бесконечно возвращает заданный байт
type Sink is ();                     // писатель, отбрасывающий весь ввод
type Cursor<T> is { inner: T, pos: Int };  // Read/Write/Seek в памяти

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

> **Открытый дефект** (#io-2): `Cursor<T>` также определён в `buffer.vr`
> через псевдоним `Cursor<T> = BufferCursor<T>`. Разрешение по принципу
> «кто первый» в месте `mount` молча выбирает одно определение вместо другого.
> Тактическое обходное решение: импортируйте напрямую по одному конкретному пути.

### Читатели-адаптеры {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // полностью T, затем U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Итераторы {#iterators}

```verum
type BytesIter<R: Read>;             // Iterator<IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator<IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator<IoResult<List<Byte>>>
```

---

## Открытые дефекты {#open-defects}

Следующие классы дефектов отслеживаются в `core-tests/io/<sub>/audit.md`:

| Тег | Название | Объём |
|---|---|---|
| #io-1 | `lookup_function` с учётом области видимости `mount` для диспетчеризации методов | Кодогенерация VBC 3–5 дней; блокирует диспетчеризацию методов `Read`/`Write`/`Seek`/`BufRead` у типов из `protocols.vr` |
| #io-2 | Устранить дублирование `Cursor<T>` между `protocols.vr` и `buffer.vr` | Рефакторинг stdlib 0.5 дня после #io-1 |
| #io-4 | Расхождение равенства `Text` в `PathBuf.push` через вложенное поле структуры | Внесено частичное точечное исправление; более глубокая работа в кодогенерации VBC 2–3 дня |
| #io-5 | Риск смешения символов и байтов при завершающем разделителе в `Path.file_name` | stdlib 0.5 дня |
| #io-7 | Настоящие исключительные блокировки для `Stdin.lock` / `Stdout.lock` / `Stderr.lock` | stdlib 1–2 дня |
| #io-8 | Оснастка с временным каталогом / фикстурами в `core-tests` | инфраструктура 1 день |
| #io-9 | Отображение флагов открытия Windows (`O_BINARY` и др.) | stdlib 0.5 дня |
| #io-10 | Решение по расширению `FileType` до 8 типов POSIX | Проектирование API |
| #io-11 | Реализация `Permissions` для Windows | stdlib 1–2 дня |
| #io-12 | Сырые методы доступа `Output.stdout_bytes` / `stderr_bytes` | stdlib 0.5 дня |
| #io-13 | Перевести `Command.{spawn,output,status}` на `IoResult<T>` | stdlib 1 день |
| #io-14 | Полный 32-битный код завершения Windows в `ExitStatus` | stdlib 0.5 дня |
| #io-15 | Настоящий асинхронный ввод-вывод через `io_uring` / `kqueue` / `IOCP` | `core.io.engine` 1–2 недели |
| #io-16 | Изолированная тестовая оснастка для `IoEngine` | инфраструктура 1 день |

:::danger{title="Файловый ввод-вывод в Windows не реализован"}

Две строки о Windows выше (#io-9 отображение флагов открытия, #io-11 права доступа)
выглядят как финальные штрихи к работающему порту. Это не так. **Файлового слоя
для Windows нет вовсе**, и это легко проверить по числам:
`core/sys/windows/kernel32.vr` объявляет всего **три** обёртки `public fn safe_*`,
из которых ровно одна — `safe_close` — является файловой
операцией. У `open`, `read`, `write`, `lseek`, `fstat`, `fsync`,
`ftruncate` и `dup` нет обёрток для вызова, и ни `core/io/file.vr`,
ни `core/io/fs.vr` не могут к ним привязаться. Блок `mount` с
`@cfg(target_os = "windows")` в `file.vr` привязывает `safe_close`, `Stat` и
константы флагов — и больше ничего. В `fs.vr` привязано одно имя,
`GetFileAttributesW` — голое внешнее объявление без тела, — которое затем
нигде не вызывается, так что вся поверхность файловой системы Windows сводится к одному импорту
одной функции, до которой ничто не доходит.

Таким образом, всё на этой странице, касающееся файлов, каталогов и путей, относится к
**Linux и macOS**. Разбор путей — `Path`, `PathBuf`,
`Prefix`, `MAIN_SEPARATOR` — это чистая работа с текстом, и она работает
везде, поэтому приведённые выше имена для Windows реальны. А вот открытие
файла — нет.

Это указано здесь явно, вместо того чтобы оставлять читателя догадываться по таблице пробелов,
поскольку тот, кто выпустит продукт под Windows, опираясь на оценку «0.5 дня»
для #io-9, узнает правду только во время выполнения.

:::

---

## Перекрёстные ссылки {#cross-references}

- **[net](/ru/docs/stdlib/net)** — сокеты TCP/UDP реализуют `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/ru/docs/stdlib/async)** — исполнитель, управляющий асинхронным вводом-выводом.
- **[text](/ru/docs/stdlib/text)** — разбор и форматирование текста, прочитанного из файлов.
- **[sys](/ru/docs/stdlib/sys)** — системные вызовы V-LLSI, лежащие в основе `fs.*`.
