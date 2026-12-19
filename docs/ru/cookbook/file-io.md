---
title: Файловый ввод-вывод
description: Чтение, запись, потоковая обработка и отображение файлов в память — синхронно и асинхронно.
locale: "ru"
canonicalId: "cookbook/file-io"
canonicalSha256: "fcc023fcd1b01cbf"
slug: "/ru/docs/cookbook/file-io"
---

# Файловый ввод-вывод {#file-i-o}

Каждый рецепт ниже использует `core.io.fs` и предполагает, что функция
находится в области видимости с `using [FileSystem, IO]`. Полный API
смотрите в разделе [`stdlib/io`](/ru/docs/stdlib/io).

## Построчное чтение файла {#read-a-file-line-by-line}

```verum
mount core.io.fs;
mount core.io.{BufReader};

fn count_errors(path: &Path) -> IoResult<Int>
    using [FileSystem]
{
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

> **Известное ограничение — этот цикл аварийно завершается при AOT.** Интерпретатор выводит каждую строку; AOT-бинарник корректно читает
> файл, а затем даёт сбой внутри `BufReader.read_until` на первой же
> итерации, разыменовывая ЗНАЧЕНИЕ элемента там, где ожидается
> ссылка. Построчное чтение работает только в интерпретаторе, пока эта
> проблема не будет устранена. Функция `read_to_string` ниже не затронута
> на обоих уровнях, как и `Text.lines()` для уже прочитанной строки —
> дефект связан с итерацией `BufReader`, а не с разбиением на строки.

`BufReader.new(file)` оборачивает файл в буфер размером 8 КиБ по умолчанию;
для последовательных нагрузок, когда заранее известно, что файл большой,
выделите буфер заранее:

```verum
let reader = BufReader.with_capacity(64 * 1024, file);
```

## Чтение всего файла целиком {#read-the-whole-file-at-once}

Когда файл свободно помещается в памяти (скажем, менее 10 МиБ) и вам
нужно всё его содержимое, отдавайте предпочтение однократным API:

```verum
// Байты:
let bytes: List<Byte> = fs.read(path)?;

// Текст (проверяет UTF-8 — возвращает ошибку при некорректных данных):
let text: Text = fs.read_to_string(path)?;

// Строки — материализуются сразу:
let lines: List<Text> = fs.read_to_string(path)?
    .lines()
    .collect();
```

Для файлов, превышающих объём доступной памяти, **никогда** не используйте `read_to_string` —
применяйте потоковое чтение через `BufReader`, как показано выше.

## Запись в файл {#write-a-file}

```verum
fn write_summary(path: &Path, summary: &Summary) -> IoResult<()>
    using [FileSystem]
{
    let mut w = BufWriter.new(File.create(path)?);
    for record in &summary.records {
        w.write_all(record.to_text().as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // не забудьте!
    Result.Ok(())
}
```

### Атомарная запись {#atomic-writes}

Сбой между `File.create` и `flush` оставляет неполный файл. Для
критически важных данных записывайте в соседний временный файл и **переименовывайте**
его на место целевого — POSIX гарантирует атомарность переименования в пределах одной файловой системы:

```verum
fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()>
    using [FileSystem]
{
    let tmp = path.with_extension("tmp");
    {
        let mut w = BufWriter.new(File.create(&tmp)?);
        w.write_all(contents)?;
        w.flush()?;                                     // буфер -> File
        w.get_ref().sync_data()?;                       // File -> диск
    }
    fs.rename(&tmp, path)?;                            // атомарно
    Result.Ok(())
}
```

`sync_data` принудительно заставляет ОС сбросить данные на энергонезависимый носитель; без
этого вызова данные могут ещё некоторое время оставаться только в страничном кэше после
возврата из `flush`.

## Добавление в конец файла {#append-to-a-file}

```verum
let mut f = File.options()
    .append(true)
    .create(true)
    .open(path)?;
f.write_all(line.as_bytes())?;
```

## Частая ошибка — забытый сброс буфера (flush) {#pitfall-forgetting-to-flush}

При удалении (drop) `BufWriter` сброс буфера *происходит*, но **ошибка при этом подавляется**. Для критически важных
записей вызывайте `.flush()?` явно, чтобы распространить возможный сбой:

```verum
{
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // распространяет ошибки
}  // здесь drop: тихая повторная попытка flush, любая ошибка теряется
```

## Копирование, переименование, удаление {#copy-rename-remove}

```verum
fs.copy(src, dst)?;                                   // возвращает число скопированных байтов
fs.rename(old_path, new_path)?;                       // атомарно в пределах ФС
fs.remove_file(path)?;
fs.remove_dir(path)?;                                 // завершается ошибкой, если каталог не пуст
fs.remove_dir_all(path)?;                             // рекурсивно
```

## Просмотр содержимого каталога {#list-a-directory}

```verum
for entry in fs.read_dir(path)? {
    let entry = entry?;                                 // IoResult<DirEntry>
    print(f"{entry.path}  {entry.metadata()?.len()}B");
}
```

`read_dir` возвращает потоковый итератор; он не материализует список в памяти.
Для получения полного списка целиком оберните результат в `.collect<List<_>>()`.

### Рекурсивный обход {#recursive-walk}

```verum
for entry in fs.walk_dir(path)? {
    let entry = entry?;
    if entry.file_type()?.is_file() {
        process_file(&entry.path).await?;
    }
}
```

## Метаданные файла {#file-metadata}

:::note{title="Раньше для `md.len()` требовался `Metadata` в области видимости — больше нет"}

Эта ошибка исправлена, но примечание оставлено, поскольку описанный в нём
обходной путь присутствовал на этой странице, и читатели всё ещё могут им пользоваться.

Если импортировать только `mount core.io.fs;` — как в начале этой страницы —
`md.len()` не доходил до `Metadata.len`. Тип получателя не
разрешался в точке вызова, поэтому вызов компилировался во встроенный
опкод длины контейнера: он возвращал **1** — количество полей в
`Metadata` (`{ raw: FsMetadataRaw }`) — без какой-либо ошибки.

Проверено на пересобранном компиляторе, оба варианта написания, на одном и
том же файле:

```
verum run bare.vr     # mount core.io.fs;                    -> size=10
verum run named.vr    # mount core.io.fs.{metadata, Metadata} -> size=10
```

а при перезаписи тестового файла тремя байтами оба варианта выдают `size=3`,
то есть число соответствует размеру файла, а не структуре записи.

Отсутствие регрессии зафиксировано тестом
`vcs/specs/L2-standard/stdlib/io/metadata/metadata_len_without_naming_the_type.vr`,
который проверяет оба варианта написания на десятибайтовом файле. Десять байтов выбрано
намеренно: при однобайтовом файле правильный ответ и старый
ошибочный совпали бы, и тест проходил бы в обоих случаях.

Вы всё так же можете явно указывать тип в `mount` — это документирует, что
использует файл — но больше ничего от этого не зависит.

:::

```verum
let md = fs.metadata(path)?;
// `modified_secs` / `accessed_secs` / `created_secs` возвращают секунды как
// `Int` — метода `modified()` нет. `permissions()` возвращает
// `Permissions`, а не число, поэтому перед восьмеричным форматированием запросите `mode()`.
print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

let t = md.file_type();
if t.is_file()    { ... }
if t.is_dir()     { ... }
if t.is_symlink() { ... }
```

## Символические ссылки {#symbolic-links}

```verum
fs.symlink(target, link_path)?;                       // создать

let metadata = fs.symlink_metadata(path)?;           // не переходит по ссылке
let target   = fs.read_link(path)?;                  // -> Path
```

## Права доступа {#permissions}

```verum
// `Permissions` строится ИЗ режима доступа, а не изменяется в него: его поверхность —
// `from_mode`, `mode`, `readonly`, `set_readonly`. Метода
// `set_mode` у него нет, как и вспомогательной функции `fs.set_mode`.
fs.set_permissions(path, Permissions.from_mode(0o644))?;

// Прочитать текущий режим, изменить бит, записать обратно:
let mode = fs.metadata(path)?.permissions().mode();
fs.set_permissions(path, Permissions.from_mode(mode | 0o111))?;   // +x
```

## Файлы, отображённые в память (memory-mapped) {#memory-mapped-files}

:::caution{title="Недоступно"}
Модуля `core.io.mmap` не существует. `core/io/` включает `buffer`, `engine`, `file`,
`fs`, `mod`, `path`, `process`, `protocols` и `stdio` — модуль, который
раньше предлагалось импортировать в этом разделе, никогда не существовал, как и типы
`Mmap` и `MmapMut`. Единственный код, связанный с отображением, в дереве исходников — это
`MmapPolicy` в SQLite VFS, который лишь выбирает размер и ничего не отображает в память.

Пока API отображения в память не реализован, читайте большие файлы через `BufReader` в
цикле по фрагментам. Это добавляет системные вызовы `read`, от которых избавило бы отображение,
зато работает уже сегодня:

```verum
fn scan_chunks(path: &Path) -> IoResult<()> using [FileSystem] {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    loop {
        // `&mut chunk[..]`, а не `&mut chunk` — `read` принимает срез,
        // а голый массив приводится к пустому срезу.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        process(&chunk[..n]);
    }
    Result.Ok(())
}
```
:::

## Асинхронный ввод-вывод {#async-i-o}

Для высоконагруженных серверов используйте асинхронные варианты:

Асинхронный интерфейс — это ОТДЕЛЬНЫЙ ТИП `AsyncFile`, а не методы с суффиксом `_async`,
добавленные к `File`:

```verum
mount core.io.file.{AsyncFile};
mount core.io.buffer.{BufReader};

async fn count_errors_async(path: &Text) -> IoResult<Int>
    using [FileSystem]
{
    let file = AsyncFile.open(path).await?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

`AsyncFile.open` / `.create` / `.open_with_options` планируют системный вызов
в пуле ввода-вывода; методы экземпляра `.read`, `.write`, `.read_to_end`,
`.read_to_string`, `.write_all`, `.flush`, `.sync_all` и `.seek`
являются `async` и приостанавливают задачу, когда данные не готовы. Для чтения или записи целого файла одним
вызовом есть четыре свободные функции, которые вообще не требуют работы с дескриптором:

```verum
public async fn read_to_string_async(path: &Text) -> IoResult<Text>;
public async fn read_async(path: &Text)           -> IoResult<List<Byte>>;
public async fn write_async(path: &Text, contents: &Text)      -> IoResult<()>;
public async fn write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>;
```

Метода `File.open_async` не существует — у синхронного
`File` есть `open` / `create` / `create_new` / `options` и
ничего асинхронного — а асинхронное открытие принимает `&Text`, а не `&Path`.

## Обработка ошибок {#error-handling}

Частые варианты `IoError` при файловом вводе-выводе:

| Вариант                 | Причина                                                |
|-------------------------|--------------------------------------------------------|
| `NotFound`              | Путь не существует.                                    |
| `PermissionDenied`      | Отсутствует бит чтения/записи/исполнения.              |
| `AlreadyExists`         | `File.create` с `create_new(true)` для существующего пути.|
| `InvalidData`           | Проверка UTF-8 завершилась ошибкой в `read_to_string`. |
| `IsADirectory`          | Вызов `File.open` для каталога.                        |
| `NotADirectory`         | Системный вызов для каталога применён к файлу.         |
| `StorageFull`           | На устройстве закончилось место.                       |
| `QuotaExceeded`         | Превышена квота пользователя.                          |
| `InvalidFilename`       | Недопустимая последовательность байтов в пути.         |
| `Interrupted`           | Сигнал прервал системный вызов.                        |

`IoError` реализует протокол `Display`, поэтому `f"{e}"` даёт читаемое сообщение.
Полную иерархию смотрите в [language/error-handling](/ru/docs/language/error-handling).

## Тестирование с виртуальной файловой системой {#testing-with-a-virtual-filesystem}

Имитация `MemoryFs` подменяет реальный контекст `FileSystem` в тестах:

```verum
let fs = MemoryFs.new()
    .with_file("/etc/config.toml", b"key = 1")
    .with_dir("/var/log");

provide FileSystem = fs in {
    let text = fs.read_to_string(path#"/etc/config.toml")?;
    assert_eq(text, "key = 1");
}
```

## Смотрите также {#see-also}

- **[`stdlib/io`](/ru/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  асинхронные файловые дескрипторы, mmap.
- **[`stdlib/text`](/ru/docs/stdlib/text)** — `Text.from_utf8`, построчная
  итерация, вспомогательные функции кодирования.
- **[`stdlib/sys`](/ru/docs/stdlib/sys)** — пути, окружение, файловые
  дескрипторы.
- **[Руководство по CLI-утилите](/ru/docs/tutorials/cli-tool)** — проект,
  объединяющий файловый ввод-вывод с конфигурацией и отчётностью.
