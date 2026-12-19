---
title: Файлове введення-виведення
description: Читання, запис, потокова обробка та відображення файлів у пам'ять — синхронно й асинхронно.
locale: "uk"
canonicalId: "cookbook/file-io"
canonicalSha256: "fcc023fcd1b01cbf"
slug: "/uk/docs/cookbook/file-io"
---

# Файлове введення-виведення {#file-i-o}

Кожен наведений нижче рецепт використовує `core.io.fs` і передбачає, що функція
перебуває в області дії `using [FileSystem, IO]`. Повний API дивіться в
[`stdlib/io`](/uk/docs/stdlib/io).

## Читання файлу рядок за рядком {#read-a-file-line-by-line}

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

> **Відоме обмеження — цей цикл аварійно завершується під AOT.** Інтерпретатор виводить кожен рядок; AOT-бінарник читає
> файл коректно, а потім зазнає збою всередині `BufReader.read_until` на
> першій ітерації, розіменовуючи ЗНАЧЕННЯ елемента там, де очікується
> посилання. Потокове порядкове читання працює лише в інтерпретаторі, доки це
> не буде виправлено. Наведений нижче `read_to_string` працює без проблем на обох рівнях, так само як і
> `Text.lines()` для вже прочитаного рядка — дефект полягає в
> ітерації `BufReader`, а не в розбитті на рядки.

`BufReader.new(file)` за замовчуванням обгортає файл буфером розміром 8 КіБ;
для послідовного навантаження, коли ви знаєте, що файл великий, виділіть буфер заздалегідь:

```verum
let reader = BufReader.with_capacity(64 * 1024, file);
```

## Читання всього файлу одразу {#read-the-whole-file-at-once}

Коли файл вільно вміщується в пам'яті (скажімо, менше 10 МіБ) і вам
потрібен весь його вміст, віддавайте перевагу одноразовим API:

```verum
// Байти:
let bytes: List<Byte> = fs.read(path)?;

// Текст (перевіряє UTF-8 — повертає помилку, якщо кодування недійсне):
let text: Text = fs.read_to_string(path)?;

// Рядки — матеріалізуються одразу:
let lines: List<Text> = fs.read_to_string(path)?
    .lines()
    .collect();
```

Для файлів, більших за доступну пам'ять, **ніколи** не використовуйте `read_to_string` —
користуйтеся потоковим читанням через `BufReader`, як показано вище.

## Запис файлу {#write-a-file}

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

### Атомарний запис {#atomic-writes}

Аварія між `File.create` і `flush` залишає неповний файл. Для
критичних даних записуйте в сусідній файл і **перейменовуйте** його на місце цільового —
POSIX гарантує атомарність перейменування в межах однієї файлової системи:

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

`sync_data` примушує ОС скинути дані на енергонезалежний носій; без
нього дані можуть деякий час залишатися лише в кеші сторінок після
повернення з `flush`.

## Дописування у файл {#append-to-a-file}

```verum
let mut f = File.options()
    .append(true)
    .create(true)
    .open(path)?;
f.write_all(line.as_bytes())?;
```

## Підводний камінь — забутий flush {#pitfall-forgetting-to-flush}

Під час знищення (`drop`) `BufWriter` *виконує* `flush`, але **поглинає помилку**. Для критичного
запису викликайте `.flush()?` явно, щоб помилка поширилася:

```verum
{
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // поширює помилки
}  // тут drop: мовчазна повторна спроба flush, будь-яка помилка втрачається
```

## Копіювання, перейменування, видалення {#copy-rename-remove}

```verum
fs.copy(src, dst)?;                                   // повертає кількість скопійованих байтів
fs.rename(old_path, new_path)?;                       // атомарно в межах ФС
fs.remove_file(path)?;
fs.remove_dir(path)?;                                 // помилка, якщо не порожній
fs.remove_dir_all(path)?;                             // рекурсивно
```

## Перелік вмісту каталогу {#list-a-directory}

```verum
for entry in fs.read_dir(path)? {
    let entry = entry?;                                 // IoResult<DirEntry>
    print(f"{entry.path}  {entry.metadata()?.len()}B");
}
```

`read_dir` повертає потоковий ітератор; він не матеріалізує
список. Для масових переліків обгорніть у `.collect<List<_>>()`.

### Рекурсивний обхід {#recursive-walk}

```verum
for entry in fs.walk_dir(path)? {
    let entry = entry?;
    if entry.file_type()?.is_file() {
        process_file(&entry.path).await?;
    }
}
```

## Метадані файлу {#file-metadata}

:::note{title="`md.len()` раніше потребував `Metadata` в області видимості — більше ні"}

Це виправлено, а примітка залишається, оскільки описаний у ній обхідний шлях
був на цій сторінці і читачі все ще можуть ним користуватися.

Маючи лише `mount core.io.fs;` — імпорт, з якого починається ця сторінка —
`md.len()` не доходив до `Metadata.len`. Тип отримувача не вдавалося
розв'язати в точці виклику, тому виклик компілювався у вбудований
опкод довжини контейнера: він відповідав **1**, кількістю полів у
`Metadata` (`{ raw: FsMetadataRaw }`), без жодної помилки.

Перевірено на перезібраному компіляторі, обидва варіанти запису, на
тому самому файлі:

```
verum run bare.vr     # mount core.io.fs;                    -> size=10
verum run named.vr    # mount core.io.fs.{metadata, Metadata} -> size=10
```

а після перезапису тестового файлу трьома байтами обидва дають `size=3`,
тож число відповідає розміру файлу, а не формі запису.

Регресія зафіксована тестом
`vcs/specs/L2-standard/stdlib/io/metadata/metadata_len_without_naming_the_type.vr`,
який перевіряє обидва варіанти запису на десятибайтовому файлі. Десять обрано
навмисно: однобайтовий тестовий файл зробив би правильну відповідь і
стару хибну однаковими, і тест проходив би в обох випадках.

Ви все ще можете вказувати назву типу в `mount` — це документує, що
саме використовує файл — але від цього вже нічого не залежить.

:::

```verum
let md = fs.metadata(path)?;
// `modified_secs` / `accessed_secs` / `created_secs` повертають секунди як
// `Int` — методу `modified()` немає. `permissions()` повертає
// `Permissions`, а не число, тому спершу візьміть `mode()`, перш ніж
// форматувати у вісімковому вигляді.
print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

let t = md.file_type();
if t.is_file()    { ... }
if t.is_dir()     { ... }
if t.is_symlink() { ... }
```

## Символьні посилання {#symbolic-links}

```verum
fs.symlink(target, link_path)?;                       // створити

let metadata = fs.symlink_metadata(path)?;           // не переходить за посиланням
let target   = fs.read_link(path)?;                  // → Path
```

## Права доступу {#permissions}

```verum
// `Permissions` створюється З режиму (`mode`), а не змінюється на місці: його API
// складається з `from_mode`, `mode`, `readonly`, `set_readonly`. Методу
// `set_mode` на ньому немає, як немає і допоміжної функції `fs.set_mode`.
fs.set_permissions(path, Permissions.from_mode(0o644))?;

// Прочитати поточний режим, встановити біт, записати назад:
let mode = fs.metadata(path)?.permissions().mode();
fs.set_permissions(path, Permissions.from_mode(mode | 0o111))?;   // +x
```

## Файли, відображені в пам'ять {#memory-mapped-files}

:::caution{title="Недоступно"}
Модуля `core.io.mmap` не існує. `core/io/` містить `buffer`, `engine`, `file`,
`fs`, `mod`, `path`, `process`, `protocols` і `stdio` — модуль,
який раніше радив підключати цей розділ, ніколи не існував, так само як і
`Mmap` та `MmapMut`. Єдиний код відображення в дереві — це
`MmapPolicy` у SQLite VFS, який визначає розмір і нічого не відображає.

Доки не з'явиться API відображення, читайте великі файли через `BufReader` і
цикл по блоках. Це коштує викликів `read`, які відображення могло б заощадити,
але працює вже сьогодні:

```verum
fn scan_chunks(path: &Path) -> IoResult<()> using [FileSystem] {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    loop {
        // `&mut chunk[..]`, а не `&mut chunk` — `read` приймає саме зріз,
        // а голий масив приводиться до порожнього зрізу.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        process(&chunk[..n]);
    }
    Result.Ok(())
}
```
:::

## Асинхронне введення-виведення {#async-i-o}

Для високопродуктивних серверів використовуйте варіанти `_async`:

Асинхронний інтерфейс — це ОКРЕМИЙ ТИП — `AsyncFile` — а не методи `_async`,
прикріплені до `File`:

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

`AsyncFile.open` / `.create` / `.open_with_options` планують системний виклик
у пулі вводу-виводу; методи екземпляра `.read`, `.write`, `.read_to_end`,
`.read_to_string`, `.write_all`, `.flush`, `.sync_all` і `.seek` є
асинхронними (`async`) і передають керування, коли дані не готові. Для читання чи запису всього файлу за один
виклик існують чотири вільні функції, які взагалі обходяться без дескриптора:

```verum
public async fn read_to_string_async(path: &Text) -> IoResult<Text>;
public async fn read_async(path: &Text)           -> IoResult<List<Byte>>;
public async fn write_async(path: &Text, contents: &Text)      -> IoResult<()>;
public async fn write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>;
```

Методу `File.open_async` не існує — синхронний
`File` має `open` / `create` / `create_new` / `options` і
нічого асинхронного — а асинхронне відкриття приймає `&Text`, а не `&Path`.

## Обробка помилок {#error-handling}

Поширені варіанти `IoError` для файлового введення-виведення:

| Варіант                 | Причина                                                      |
|-------------------------|--------------------------------------------------------------|
| `NotFound`              | Шлях не існує.                                               |
| `PermissionDenied`      | Бракує права читання/запису/виконання.                       |
| `AlreadyExists`         | `File.create` з `create_new(true)` для наявного шляху.       |
| `InvalidData`           | Перевірка UTF-8 не пройшла в `read_to_string`.               |
| `IsADirectory`          | `File.open` викликано для каталогу.                          |
| `NotADirectory`         | Системний виклик каталогу застосовано до файлу.              |
| `StorageFull`           | На пристрої не залишилося вільного місця.                    |
| `QuotaExceeded`         | Перевищено квоту користувача.                                |
| `InvalidFilename`       | Неприпустима послідовність байтів у шляху.                   |
| `Interrupted`           | Сигнал перервав системний виклик.                            |

`IoError` реалізує `Display`, тому `f"{e}"` дає зрозуміле повідомлення.
Повну ієрархію дивіться в [language/error-handling](/uk/docs/language/error-handling).

## Тестування з віртуальною файловою системою {#testing-with-a-virtual-filesystem}

Імітація `MemoryFs` замінює справжній контекст `FileSystem` у тестах:

```verum
let fs = MemoryFs.new()
    .with_file("/etc/config.toml", b"key = 1")
    .with_dir("/var/log");

provide FileSystem = fs in {
    let text = fs.read_to_string(path#"/etc/config.toml")?;
    assert_eq(text, "key = 1");
}
```

## Див. також {#see-also}

- **[`stdlib/io`](/uk/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  асинхронні файлові дескриптори, mmap.
- **[`stdlib/text`](/uk/docs/stdlib/text)** — `Text.from_utf8`, ітерація по
  рядках, допоміжні засоби кодування.
- **[`stdlib/sys`](/uk/docs/stdlib/sys)** — шляхи, середовище, файлові
  дескриптори.
- **[Посібник зі створення CLI-інструменту](/uk/docs/tutorials/cli-tool)** — проєкт, що
  поєднує файлове введення-виведення з конфігурацією та звітністю.
