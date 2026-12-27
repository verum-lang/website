---
title: "Файлове введення-виведення"
description: "Читання, запис, потокова обробка, перевірка метаданих та обхід файлів — синхронно й асинхронно."
locale: "uk"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/uk/docs/cookbook/file-io"
---

# Файлове введення-виведення {#file-i-o}

Verum розділяє файлові операції між двома супутніми модулями у `core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile` і допоміжні
  функції, як-от `read`, `read_to_string`, `write`, `write_bytes`,
  `read_async`, `read_to_string_async`, `write_async`,
  `write_bytes_async`) приймає шляхи як `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`,
  `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`,
  `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`,
  `read_link`, `set_permissions`) приймає шляхи як `&Path`.

Повний довідник API дивіться у [`stdlib/io`](/uk/docs/stdlib/io).

## Швидкий старт {#quick-start}

Запишіть текст UTF-8 за допомогою `core.io.file.write`, прочитайте його назад
через `read_to_string`, перевірте вміст і видаліть тимчасовий файл за
допомогою `core.io.fs.remove_file`:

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

## Читання файлу рядок за рядком {#read-a-file-line-by-line}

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

:::caution{title="Відоме обмеження — BufReader.lines() під AOT"}
Інтерпретатор читає кожен рядок, тоді як AOT-бінарник зазнає збою всередині
`BufReader.read_until` на першій ітерації під час обходу
`reader.lines()`. Порядкова ітерація `BufReader.lines()` наразі
працює лише в інтерпретаторі. `fs.read_to_string` із подальшим викликом
`Text.lines()` працює на обох рівнях, а `reader.next_line()` обходить
шлях ітерації зрізів у `BufRead.read_until`.
:::

`BufReader.new(file)` за замовчуванням обгортає читач буфером розміром 8 КіБ;
для великих послідовних навантажень виділіть більший буфер:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Читання всього файлу одразу {#read-the-whole-file-at-once}

Коли файл вільно вміщується в пам'яті, використовуйте одноразові допоміжні функції у
`core.io.fs` (приймають `&Path`) або `core.io.file` (приймають `&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Байти:
    let _bytes: List<Byte> = fs.read(path)?;

    // Текст (перевіряє UTF-8 — повертає InvalidData, якщо кодування недійсне):
    let text: Text = fs.read_to_string(path)?;

    // Рядки — матеріалізуються одразу:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Для файлів, більших за доступну пам'ять, читайте потоково блоками через `BufReader`
замість завантаження всього файлу в пам'ять.

## Запис файлу {#write-a-file}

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
    w.flush()?;                                         // явне скидання буфера
    Result.Ok(())
}
```

### Атомарний запис {#atomic-writes}

Аварія між `File.create` і `flush` залишає неповний файл. Для
критичних даних записуйте в сусідній файл, скидайте буфер і синхронізуйте його з диском, а потім
перейменовуйте на місце цільового — POSIX гарантує атомарність перейменування в межах однієї
файлової системи:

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

`sync_data` запитує в ОС скидання даних файлу на енергонезалежний носій; без
нього байти після повернення `flush` можуть залишатися лише в кеші сторінок ОС.

## Дописування у файл {#append-to-a-file}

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

## Підводний камінь — забутий flush {#pitfall-forgetting-to-flush}

Реалізація `Drop` для `BufWriter` виконує спробу скидання буфера за принципом
best-effort, відкидаючи будь-яку помилку введення-виведення (`let _ = self.flush_buf()`). Для критичного
запису завжди викликайте `.flush()?` перед виходом записувача з області видимості, щоб
помилки поширювалися:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // поширює помилки
    Result.Ok(())
}
```

## Копіювання, перейменування, видалення {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // атомарно в межах ФС
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // помилка, якщо не порожній
    fs.remove_dir_all(dir)?;                            // рекурсивно
    Result.Ok(())
}
```

## Перелік вмісту каталогу {#list-a-directory}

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

`read_dir` повертає потоковий ітератор `ReadDir`, а не
матеріалізує `List`. Викликайте `entry.path()`, щоб отримати його `Path`,
`entry.file_name()` для `&Text`, `entry.file_type()` для `FileType` і
`entry.metadata()?` для `Metadata`.

### Рекурсивний обхід {#recursive-walk}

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

`DirEntry.file_type()` повертає `FileType` напряму (а не `IoResult`).

## Метадані файлу {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` повертають секунди Unix як `Int`.
    // `permissions()` повертає `Permissions`; викликайте `.mode()` для числових бітів режиму.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Символьні посилання {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // створити символьне посилання
    let _meta = fs.symlink_metadata(link_path)?;        // не переходить за посиланням
    fs.read_link(link_path)                             // повертає IoResult<PathBuf>
}
```

## Права доступу {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Сконструювати `Permissions` через `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Прочитати поточний режим, встановити біти виконання та записати назад:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Файли, відображені в пам'ять {#memory-mapped-files}

:::caution{title="Недоступно"}
`core.io` не містить модуля відображення файлів у пам'ять (`core.io.mmap`,
`Mmap` та `MmapMut` не існують). Щоб сканувати великі файли без завантаження
їх цілком одразу, читайте блоки фіксованого розміру через `BufReader`:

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
        // Передавайте до `read` байтовий підзріз `&mut chunk[..]`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## Асинхронне введення-виведення {#async-i-o}

`core.io.file` надає `AsyncFile` як окремий тип дескриптора разом із
чотирма одноразовими асинхронними вільними функціями (`read_to_string_async`,
`read_async`, `write_async`, `write_bytes_async`), кожна з яких приймає `&Text`:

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
    // `BufReader<R: Read>` обгортає дескриптор `Read`, як-от `File`, і
    // надає `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Модель виконання для AsyncFile і next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`,
`read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`,
`seek`) та `BufReader.next_line_async` обгортають синхронні операції `File`
і виконуються в потоці опитування (polling thread). `AsyncFile` не
реалізує `Read`, тому передавайте `File` (або `FdReader`) до `BufReader.new`. Для
платформного неблокувального опитування вводу-виводу (`io_uring` на Linux, `kqueue` на
macOS, `IOCP` на Windows) використовуйте `core.io.engine` напряму.
:::

Одноразові асинхронні вільні функції у `core.io.file`:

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

## Обробка помилок {#error-handling}

`IoError` — це псевдонім типу для `StreamError { kind: IoErrorKind, message: Maybe<Text> }`.
Перевіряйте `e.kind()` за варіантами `core.io.IoErrorKind`:

| Варіант `IoErrorKind` | Типова причина у файловому введенні-виведенні |
|---|---|
| `NotFound` | Шлях не існує (`ENOENT`). |
| `PermissionDenied` | Бракує права читання, запису або виконання (`EACCES`). |
| `AlreadyExists` | `create_new(true)` для наявного шляху (`EEXIST`). |
| `InvalidInput` | Недійсний шлях, прапорець або аргумент (`EINVAL`). |
| `InvalidData` | Виявлено недійсний UTF-8 у `read_to_string` або `next_line`. |
| `Interrupted` | Сигнал перервав системний виклик (`EINTR`). |
| `UnexpectedEof` | Досягнуто кінця файлу до завершення читання. |
| `WriteZero` | Виклик запису завершився із нулем записаних байтів. |
| `OutOfMemory` | Вичерпання пам'яті алокатора або ядра (`ENOMEM`). |
| `Unsupported` | Операція не підтримується на поточній цільовій платформі. |
| `Other` | Некласифікована помилка ОС або вводу-виводу (перевірте `e.message()`). |

`IoError` реалізує `Display`, тому `f"{e}"` формує зрозумілу
діагностику. Патерни поширення помилок дивіться в
[language/error-handling](/uk/docs/language/error-handling).

## Тестування з віртуальною файловою системою {#testing-with-a-virtual-filesystem}

`core.io.fs` і `core.io.file` викликають системні виклики файлової системи ОС напряму.
Коли потрібно ізолювати доступ до файлової системи в модульних тестах без звернення до
диска, програмуйте відносно стандартного контексту `FileSystem` із
`core.context.standard` (`read_text`, `read_bytes`, `write_text`,
`write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`). Стандартна
бібліотека не постачає вбудованого провайдера в пам'яті, тому тести
надають власну легковажну реалізацію на основі мапи:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Прив'язуйте свою тестову реалізацію через `provide FileSystem = ... in { ... }`,
щоб викликачі, типізовані з `using [FileSystem]`, читали з пам'яті замість
файлової системи хоста.

## Див. також {#see-also}

- **[`stdlib/io`](/uk/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  `BufReader`, `BufWriter` та `AsyncFile`.
- **[`stdlib/text`](/uk/docs/stdlib/text)** — `Text.from_utf8`, ітерація по
  рядках і допоміжні засоби кодування.
- **[`stdlib/sys`](/uk/docs/stdlib/sys)** — шляхи, середовище та файлові
  дескриптори.
- **[Посібник зі створення CLI-інструменту](/uk/docs/tutorials/cli-tool)** — проєкт, що
  поєднує файлове введення-виведення з конфігурацією та звітністю.
