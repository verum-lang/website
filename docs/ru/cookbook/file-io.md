---
title: Файловый ввод-вывод
description: Чтение, запись, потоковая обработка, проверка метаданных и обход файлов — синхронно и асинхронно.
locale: "ru"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/ru/docs/cookbook/file-io"
---

# Файловый ввод-вывод {#file-i-o}

Verum разделяет файловые операции между двумя сопутствующими модулями в `core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile` и вспомогательные
  функции, такие как `read`, `read_to_string`, `write`, `write_bytes`,
  `read_async`, `read_to_string_async`, `write_async`,
  `write_bytes_async`) принимает пути как `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`,
  `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`,
  `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`,
  `read_link`, `set_permissions`) принимает пути как `&Path`.

Полный справочник API смотрите в разделе [`stdlib/io`](/ru/docs/stdlib/io).

## Быстрый старт {#quick-start}

Запишите текст UTF-8 с помощью `core.io.file.write`, прочитайте его обратно
через `read_to_string`, проверьте содержимое и удалите временный файл с
помощью `core.io.fs.remove_file`:

```verum
mount core.io.file.{read_to_string, write};
mount core.io.fs.{remove_file};
mount core.io.path.{Path};

fn main() {
    let path = "/tmp/verum_cookbook_file_io_demo.txt";
    let payload = "alpha\nbeta\ngamma\n";
    write(&path, &payload).unwrap();

    let loaded = read_to_string(&path).unwrap();
    assert_eq(loaded, payload);
    assert(loaded.contains(&"beta"));

    let _ = remove_file(&Path.from_str(&path));
    print("file-io ok");
}
```

## Построчное чтение файла {#read-a-file-line-by-line}

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn count_errors(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;                                 // IoResult<Text>
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::caution{title="Известное ограничение — BufReader.lines() при AOT"}
Интерпретатор читает каждую строку, тогда как AOT-бинарник даёт сбой
внутри `BufReader.read_until` на первой же итерации при обходе
`reader.lines()`. Построчная итерация через `BufReader.lines()` в
настоящее время работает только в интерпретаторе. Вызов
`fs.read_to_string` с последующим `Text.lines()` работает на обоих
уровнях, а `reader.next_line()` обходит путь итерации по срезу в
`BufRead.read_until`.
:::

`BufReader.new(file)` оборачивает читатель в буфер размером 8 КиБ по
умолчанию; для больших последовательных нагрузок выделите буфер большего
размера:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Чтение всего файла целиком {#read-the-whole-file-at-once}

Когда файл свободно помещается в памяти, используйте однократные
вспомогательные функции в `core.io.fs` (принимающие `&Path`) или
`core.io.file` (принимающие `&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Байты:
    let _bytes: List<Byte> = fs.read(path)?;

    // Текст (проверяет UTF-8 — возвращает InvalidData при некорректных данных):
    let text: Text = fs.read_to_string(path)?;

    // Строки — материализуются сразу:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Для файлов, превышающих объём доступной памяти, считывайте фрагменты
потоково через `BufReader`, вместо того чтобы загружать весь файл в
память.

## Запись в файл {#write-a-file}

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_lines(path: &Text, records: &List<Text>) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    for record in records {
        w.write_all(record.as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // сбросить буфер явно
    Result.Ok(())
}
```

### Атомарная запись {#atomic-writes}

Сбой между `File.create` и `flush` оставляет неполный файл. Для
критически важных данных записывайте в соседний файл, сбрасывайте и
синхронизируйте его с диском и переименовывайте на целевое место —
POSIX гарантирует атомарность переименования в пределах одной файловой
системы:

```verum
mount core.io.fs;
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.path.Path;
mount core.io.IoResult;

fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()> {
    let tmp = path.with_extension(&"tmp");
    let tmp_text = tmp.to_text();
    {
        let mut w = BufWriter.new(File.create(&tmp_text)?);
        w.write_all(contents)?;
        w.flush()?;                                     // буфер -> File
        w.get_ref().sync_data()?;                       // File -> диск
    }
    fs.rename(&tmp.as_path(), path)?;                   // атомарно
    Result.Ok(())
}
```

`sync_data` запрашивает у ОС сброс данных файла на энергонезависимый
носитель; без этого вызова байты после возврата из `flush` могут
оставаться только в страничном кэше ОС.

## Добавление в конец файла {#append-to-a-file}

```verum
mount core.io.file.File;
mount core.io.IoResult;

fn append_line(path: &Text, line: &Text) -> IoResult<()> {
    let mut f = File.options()
        .append(true)
        .create(true)
        .open(path)?;
    f.write_all(line.as_bytes())
}
```

## Частая ошибка — забытый сброс буфера (flush) {#pitfall-forgetting-to-flush}

Реализация `Drop` для `BufWriter` выполняет сброс буфера по принципу
«наилучших усилий», отбрасывая любые ошибки ввода-вывода
(`let _ = self.flush_buf()`). Для критически важных записей всегда
вызывайте `.flush()?` до выхода писателя из области видимости, чтобы
ошибки распространялись:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // распространяет ошибки
    Result.Ok(())
}
```

## Копирование, переименование, удаление {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // атомарно в пределах ФС
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // завершается ошибкой, если каталог не пуст
    fs.remove_dir_all(dir)?;                            // рекурсивно
    Result.Ok(())
}
```

## Просмотр содержимого каталога {#list-a-directory}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn list_dir(path: &Path) -> IoResult<()> {
    for entry in fs.read_dir(path)? {
        let entry = entry?;                             // IoResult<DirEntry>
        print(f"{entry.path()}  {entry.metadata()?.len()}B");
    }
    Result.Ok(())
}
```

`read_dir` возвращает потоковый итератор `ReadDir`, не материализуя
`List`. Вызывайте `entry.path()` для получения `Path`,
`entry.file_name()` для `&Text`, `entry.file_type()` для `FileType` и
`entry.metadata()?` для `Metadata`.

### Рекурсивный обход {#recursive-walk}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn count_regular_files(path: &Path) -> IoResult<Int> {
    let mut count = 0;
    for entry in fs.walk_dir(path)? {
        let entry = entry?;
        if entry.file_type().is_file() {
            count += 1;
        }
    }
    Result.Ok(count)
}
```

`DirEntry.file_type()` возвращает `FileType` напрямую (не `IoResult`).

## Метаданные файла {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` возвращают Unix-секунды как `Int`.
    // `permissions()` возвращает `Permissions`; вызовите `.mode()` для числовых битов прав.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Символические ссылки {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // создать символическую ссылку
    let _meta = fs.symlink_metadata(link_path)?;        // не переходит по ссылке
    fs.read_link(link_path)                             // возвращает IoResult<PathBuf>
}
```

## Права доступа {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Создать `Permissions` через `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Прочитать текущий режим, установить биты исполнения и записать обратно:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Файлы, отображённые в память (memory-mapped) {#memory-mapped-files}

:::caution{title="Недоступно"}
`core.io` не включает модуль отображения файлов в память
(`core.io.mmap`, `Mmap` и `MmapMut` не существуют). Чтобы сканировать
большие файлы без загрузки их целиком, читайте фрагменты фиксированного
размера через `BufReader`:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn scan_chunks(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    let mut total = 0;
    loop {
        // Передавайте в `read` байтовый подсрез `&mut chunk[..]`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## Асинхронный ввод-вывод {#async-i-o}

`core.io.file` предоставляет `AsyncFile` в качестве выделенного типа
дескриптора наряду с четырьмя однократными асинхронными свободными
функциями (`read_to_string_async`, `read_async`, `write_async`,
`write_bytes_async`), каждая из которых принимает `&Text`:

```verum
mount core.io.file.{AsyncFile, File};
mount core.io.buffer.BufReader;
mount core.io.IoResult;

async fn read_whole_async(path: &Text) -> IoResult<Text> {
    let mut file = AsyncFile.open(path).await?;
    let mut content = Text.new();
    file.read_to_string(&mut content).await?;
    Result.Ok(content)
}

async fn count_errors_async(path: &Text) -> IoResult<Int> {
    // `BufReader<R: Read>` оборачивает дескриптор `Read`, такой как `File`,
    // и предоставляет `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Модель исполнения для AsyncFile и next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`,
`read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`,
`seek`) и `BufReader.next_line_async` оборачивают синхронные операции
`File` и выполняются на опрашивающем потоке. `AsyncFile` не реализует
`Read`, поэтому передавайте в `BufReader.new` значение `File` (или
`FdReader`). Для платформенного неблокирующего опроса ввода-вывода
(`io_uring` на Linux, `kqueue` на macOS, `IOCP` на Windows) используйте
`core.io.engine` напрямую.
:::

Однократные асинхронные свободные функции в `core.io.file`:

```verum
mount core.io.file.{
    read_to_string_async,
    read_async,
    write_async,
    write_bytes_async,
};
```

- `read_to_string_async(path: &Text) -> IoResult<Text>`
- `read_async(path: &Text) -> IoResult<List<Byte>>`
- `write_async(path: &Text, contents: &Text) -> IoResult<()>`
- `write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>`

## Обработка ошибок {#error-handling}

`IoError` — это псевдоним типа для
`StreamError { kind: IoErrorKind, message: Maybe<Text> }`. Проверяйте
`e.kind()` по значениям `core.io.IoErrorKind`:

| Вариант `IoErrorKind` | Типичная причина при файловом вводе-выводе |
|---|---|
| `NotFound` | Путь не существует (`ENOENT`). |
| `PermissionDenied` | Отсутствуют права на чтение, запись или исполнение (`EACCES`). |
| `AlreadyExists` | `create_new(true)` для существующего пути (`EEXIST`). |
| `InvalidInput` | Недопустимый путь, флаг или аргумент (`EINVAL`). |
| `InvalidData` | Обнаружен некорректный UTF-8 в `read_to_string` или `next_line`. |
| `Interrupted` | Сигнал прервал системный вызов (`EINTR`). |
| `UnexpectedEof` | Достигнут конец файла до завершения чтения. |
| `WriteZero` | Вызов записи завершился с нулём записанных байтов. |
| `OutOfMemory` | Исчерпание памяти при выделении или в ядре (`ENOMEM`). |
| `Unsupported` | Операция не поддерживается на текущей целевой платформе. |
| `Other` | Неклассифицированная ошибка ОС или ввода-вывода (проверьте `e.message()`). |

`IoError` реализует протокол `Display`, поэтому `f"{e}"` формирует
читаемую диагностику. Паттерны распространения ошибок смотрите в
[language/error-handling](/ru/docs/language/error-handling).

## Тестирование с виртуальной файловой системой {#testing-with-a-virtual-filesystem}

`core.io.fs` и `core.io.file` вызывают системные вызовы файловой системы
ОС напрямую. Когда нужно изолировать доступ к файловой системе в
модульных тестах, не касаясь диска, программируйте против стандартного
контекста `FileSystem` из `core.context.standard` (`read_text`,
`read_bytes`, `write_text`, `write_bytes`, `exists`, `remove`,
`list_dir`, `create_dir`). Стандартная библиотека не поставляет
встроенного провайдера в памяти, поэтому тесты предоставляют собственную
легковесную реализацию на основе `Map`:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Привяжите свою тестовую реализацию через
`provide FileSystem = ... in { ... }`, чтобы вызывающий код с
`using [FileSystem]` читал из памяти, а не из файловой системы хоста.

## Смотрите также {#see-also}

- **[`stdlib/io`](/ru/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  `BufReader`, `BufWriter` и `AsyncFile`.
- **[`stdlib/text`](/ru/docs/stdlib/text)** — `Text.from_utf8`, построчная
  итерация и вспомогательные функции кодирования.
- **[`stdlib/sys`](/ru/docs/stdlib/sys)** — пути, окружение и файловые
  дескрипторы.
- **[Руководство по CLI-утилите](/ru/docs/tutorials/cli-tool)** — проект,
  объединяющий файловый ввод-вывод с конфигурацией и отчётностью.
