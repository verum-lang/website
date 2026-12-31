---
sidebar_position: 5
title: archive
description: "Створення та валідація tar-архівів USTAR/GNU/PAX (core.archive.tar), інспектування представлень ArchiveEntry і TarEntry, примусове обмежене суворе читання та композиція з core.compress."
status: partial
status_detail: "Запис tar-архівів USTAR/GNU/PAX, суворе обмежене читання, повні цикли універсальних Archive/TarFormat та композиція конвеєра gzip покриті в інтерпретаторі у core-tests/archive/{tar,mod}; паритет нативного AOT та формати zip/ar/cpio залишаються у відстеженні."
locale: "uk"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/uk/docs/stdlib/archive"
---

# `core.archive` — пакування файлових архівів {#core-archive-file-archive-packaging}

`core.archive` забезпечує багатофайлове архівування на **Рівні 4 (language-services)**. Він відокремлює пакування (`List<Entry> -> List<Byte>`) від стиснення потоку байтів ([`core.compress`](/uk/docs/stdlib/compress)): `core.archive.tar` читає й записує нестиснуті потоки tar, а викликачі явно обгортають або розгортають шари gzip чи zstd.

Використовуйте `core.archive.tar.read_archive_strict` із явним `TarReadLimits` щоразу, коли читаєте недовірені архіви. Ця функція валідує повне кадрування, числові межі, розширення та нульове доповнення перед поверненням будь-яких записів.

## Структура модулів {#module-layout}

| Модуль | Експорти |
| --- | --- |
| `core.archive` | `public module tar`, протокол `Archive`, `ArchiveEntry` (та геттери), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, універсальні конструктори (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), реекспорти без префікса `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` та реекспорти функцій із префіксом `tar_` (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` і конструктори записів) із `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (та геттери), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Вибір API архівів {#choosing-an-archive-api}

| Потреба | API | Нотатки щодо безпеки та меж |
| --- | --- | --- |
| Читання недовірених або зовнішньо отриманих tar-архівів | `read_archive_strict(bytes, &limits)` | Застосовує явні обмеження `TarReadLimits` (вхідні байти, записи, вміст, розширення PAX, кінцеве доповнення) перед поверненням будь-яких записів |
| Читання довірених внутрішніх буферів tar | `read_archive(bytes)` | Зручний декодер без індивідуального налаштування ресурсних бюджетів |
| Запис портативних tar-архівів (включно з довгими шляхами) | `write_archive(&entries)` | Формує заголовки USTAR із двома завершальними нульовими блоками; автоматично додає заголовки PAX, коли шляхи перевищують 155 + 100 байтів |
| Створення або розпакування пакетів `.tar.gz` / `.tar.zst` | `core.archive.tar` + [`core.compress`](/uk/docs/stdlib/compress) (`Gzip` / `Zstd`) | Завжди спочатку обмежуйте обсяг розпакованого виводу (`Gzip.decode_single` / `Zstd.decode`), а потім передавайте розтиснуті байти до `read_archive_strict` |
| Побудова незалежних від формату конвеєрів архівування | Протокол `Archive` + `TarFormat` / `adapter_for` | Використовує універсальні абстракції `ArchiveEntry`, `ArchiveEntryKind` та `ArchiveAlgorithm` |

## Швидкий старт: створення та сувора перевірка tar-архіву {#quick-start}

Ця повна програма будує tar-архів з одним бінарним записом і валідує його з явним `TarReadLimits` (запускайте через `verum run --tier interpret`):

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## Композиція `core.archive` із `core.compress` (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` навмисно зберігає стиснення ортогональним. Щоб створити й безпечно розпакувати пакет `.tar.gz`, закодуйте байти tar за допомогою `core.compress.mod_gzip.Gzip.encode` під час запису, а під час читання декодуйте обмеженим `Gzip.decode_single` перед переданням розтиснутих байтів до `read_archive_strict`:

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

Замініть `Gzip.encode` / `Gzip.decode_single` на `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode`, щоб створювати й перевіряти пакети `.tar.zst` із тією самою двоетапною дисципліною обмежень.

## `core.archive.tar` — Записи tar, типи та запис {#core-archive-tar-tar-entries-types-and-writing}

### Поля та запозичені представлення `TarEntry` {#tarentry-borrowed-views}

Усі десять полів `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) є `public`, а також `TarEntry` надає методи запозиченого представлення, щоб викликачі могли інспектувати шляхи, види та бінарне корисне навантаження за посиланням без копіювання:

| Метод | Тип повернення | Значення |
| --- | --- | --- |
| `path()` | `&Text` | Шлях в архіві з роздільниками `/` (невалідований; викликачі повинні нормалізувати/фільтрувати його перед розпакуванням на диск). |
| `entry_type()` | `&EntryType` | Звичайний файл, каталог, символічне/жорстке посилання (несе цільовий `&Text`) або спеціальний тип tar. |
| `content()` | `&List<Byte>` | Точне бінарне корисне навантаження (непорожнє лише для звичайних файлів). |
| `mode()` | `Int` | Біти прав POSIX (наприклад, `0o644` або `0o755`). |
| `mtime()` | `Int` | Час модифікації в секундах Unix. |

### `EntryType` і конструктори {#entrytype-and-constructors}

`EntryType` має дев’ять варіантів (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`), що відображаються на канонічні ASCII-байти прапорців типу USTAR (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) через `entry_type_byte(&EntryType) -> Byte`.

| Конструктор (`core.archive.tar`) | Сигнатура | Примітки |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Звичайний файл; встановлює `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Запис каталогу з порожнім вмістом. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Символічне посилання зі звичайним режимом `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Символічне посилання зі збереженням явного режиму POSIX. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Жорстке посилання, що зберігає `target` без звернення до файлової системи. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` генерує заголовки USTAR із двома завершальними 512-байтними нульовими блоками. Шляхи, які неможливо розділити на межі `/` на 155-байтний префікс і 100-байтне ім’я, автоматично отримують попередній локальний розширений заголовок PAX із полем `path`.

`TarError` (9 варіантів, реалізує `Display`, `Debug`, `Clone`, `PartialEq` та `Eq`): `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Суворе читання повного потоку {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` валідує увесь нестиснутий буфер tar за явним профілем і бюджетом ресурсів перед поверненням будь-яких записів.

**Прийнятний профіль:**

- Точні 512-байтні заголовки USTAR (`"ustar\000"`) та GNU (`"ustar  \0"`) із перевіреними контрольними сумами й невід’ємними вісімковими або двійковими числовими полями GNU.
- Звичайні файли (`'0'` / NUL), каталоги (`'5'`), жорсткі посилання (`'1'`) та символічні посилання (`'2'`).
- Розширення GNU для довгих шляхів (`'L'`) і довгих посилань (`'K'`) (повинні закінчуватися єдиним NUL і не містити вбудованих NUL).
- Щонайбільше один локальний заголовок PAX (`'x'`) на запис, обмежений ключами `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` і цілочисельним `mtime`. PAX `size` керує корисним навантаженням і доповненням запису, але ніколи — тілом самого заголовка розширення.

**Відхилені входи:**

- Глобальний PAX (`'g'`), розріджені файли, символьні/блочні пристрої, FIFO, невідомі прапорці типу та невідомі ключі PAX.
- Текст поза UTF-8, вбудовані NUL у розширеннях, дубльовані або конкуруючі перевизначення GNU/PAX, осиротілі розширення, нефайлові записи з ненульовим корисним навантаженням, від’ємні або дробові числа та двійкові поля GNU зі встановленим бітом знака.
- Ненульове доповнення корисного навантаження, відсутні або ізольовані нульові блоки завершення та ненульові чи не вирівняні за блоками хвостові дані.

### `TarReadLimits`, `TarReadLimit` і `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Кожне поле `TarReadLimits` є публічним і повинно бути невід’ємним (`0` забороняє відповідний ресурс; навіть порожній коректний архів вимагає `max_input_bytes >= 1024` для двох нульових блоків завершення). `TarReadLimits` реалізує `Default` (64 МіБ вхідного буфера / сумарного вмісту, 10 000 записів / розширень, 16 МіБ на запис, 1 МіБ байтів розширень, 4 КіБ тексту, 10 КіБ хвостового доповнення), `Clone`, `PartialEq`, `Eq` та `Debug`:

| Поле `TarReadLimits` | Відповідний варіант `TarReadLimit` | Контрольований бюджет |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Загальна довжина нестиснутого вхідного буфера. |
| `max_entries` | `EntryCount` | Кількість повернутих записів (без заголовків розширень). |
| `max_entry_bytes` | `EntryBytes` | Розмір корисного навантаження будь-якого окремого повернутого запису. |
| `max_total_content_bytes` | `TotalContentBytes` | Сумарні байти корисного навантаження для всіх повернутих записів. |
| `max_extensions` | `ExtensionCount` | Кількість заголовків розширень PAX / GNU. |
| `max_extension_bytes` | `ExtensionBytes` | Сумарні байти корисного навантаження для всіх заголовків розширень. |
| `max_text_bytes` | `TextBytes` | Байтова довжина будь-якого декодованого шляху, цілі посилання чи рядка власника. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Цілі нульові блоки, дозволені після двох обов’язкових завершальних блоків. |

`TarReadLimit` реалізує `Clone`, `PartialEq` та `Eq`. `TarReadError` (11 варіантів, реалізує `Display`, `Debug`, `Clone`, `PartialEq` та `Eq`): `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Допуск у застосунку та поблажливий читач {#application-admission-and-the-permissive-reader}

:::caution{title="Сувора валідація формату не дорівнює безпечному розпакуванню"}
`read_archive_strict` валідує лише мережеве кадрування та обмеження ресурсів. Перш ніж розпаковувати недовірений архів на диск, застосунки повинні незалежно відхиляти абсолютні шляхи, компоненти обходу `..`, дубльовані або колізійні шляхи файлів/каталогів і небажані символічні чи жорсткі посилання, а також обмежувати розпакування стиснення перед парсингом tar. Див. [вихідні архіви](/uk/docs/tooling/cog-packages#source-archive) щодо перевірок публікації Cog.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` зберігає застарілу поблажливу поведінку кадрування (допускаючи відсутні завершальні блоки та глобальні заголовки PAX без обмежень ресурсів). `TarFormat.unpack` делегує до `read_archive`; викликайте `read_archive_strict` безпосередньо щоразу, коли потрібна сувора валідація допуску.

## Універсальний протокол `Archive` і `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` визначає нейтральний до формату шар поверх `ArchiveEntry` і протоколу `Archive`:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Отримувачі та конструктори `ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` зберігає свої поля приватно та відкриває п’ять отримувачів лише для читання:

| Метод | Тип повернення | Значення |
| --- | --- | --- |
| `path()` | `&Text` | Шлях запису всередині архіву. |
| `mode()` | `Int` | Біти прав POSIX (наприклад, `0o644`). |
| `mtime()` | `Int` | Час модифікації в секундах Unix (`0`, якщо не задано). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` або `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Байти корисного навантаження файла (непорожні для звичайних файлів). |

Конструюйте універсальні записи за допомогою `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (корінь також реекспортує специфічні для tar конструктори як `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive` і `tar_write_archive`).

### Опрацьований приклад універсального `Archive` {#universal-archive-worked-example}

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### Перетворення `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Функція | Сигнатура | Примітки |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Зберігає шлях, режим, `mtime`, вміст і підтримувані цілі посилань. Відхиляє пристрої, FIFO та види PAX із `ArchiveError.InvalidEntry`. Відкидає `uid`, `gid`, `uname` і `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Реконструює `TarEntry` зі стандартними метаданими власника (`uid/gid = Some(0)`, порожні `uname`/`gname`). |

### Диспетчеризація алгоритмів {#algorithm-dispatch}

`tar_format() -> TarFormat` конструює конкретний адаптер tar, що реалізує `Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` повертає `ArchiveError.UnsupportedAlgorithm` для нереалізованих форматів; зауважте, що динамічне зведення `Heap<dyn Archive>` може не пройти сувору перевірку вихідного коду, тому віддавайте перевагу безпосередньому виклику `tar_format()`.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Конкретний адаптер |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Нереалізовано (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Нереалізовано (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Нереалізовано (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm` та `ArchiveError` реалізують `Clone`, `PartialEq` та `Eq`; `TarFormat` реалізує `Default`, `Clone` та `Debug`. `ArchiveError` також реалізує `Display` та `Debug`: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Статус {#status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — універсальний протокол `Archive`, `TarFormat`, `ArchiveEntry`, перетворення, `TarReadLimits.default()` та композиція `.tar.gz` покриті в інтерпретаторі. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — записувач USTAR/GNU/PAX, суворий обмежений читач, представлення записів та таксономія помилок покриті в інтерпретаторі. |

## Див. також {#see-also}

- [`core.compress`](/uk/docs/stdlib/compress) — кодеки gzip, Brotli, Zstd і LZ4, що компонуються навколо архівних потоків.
- [`core.encoding`](/uk/docs/stdlib/encoding) — формати серіалізації структурованих даних.
- [`core.io`](/uk/docs/stdlib/io) — примітиви байтового вводу-виводу.
- [Вихідні архіви Cog](/uk/docs/tooling/cog-packages#source-archive) — структура архіву пакета та перевірки маніфесту.
