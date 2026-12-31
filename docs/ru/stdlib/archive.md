---
sidebar_position: 5
title: "Архивы (archive)"
description: "Создание и валидация tar-архивов USTAR/GNU/PAX (core.archive.tar), инспекция представлений ArchiveEntry и TarEntry, строгое ограниченное чтение и композиция с core.compress."
status: partial
status_detail: "Запись tar-архивов USTAR/GNU/PAX, строгое ограниченное чтение, полные циклы универсальных Archive/TarFormat и композиция конвейера gzip покрыты в интерпретаторе в core-tests/archive/{tar,mod}; паритет нативного AOT и форматы zip/ar/cpio остаются в работе."
locale: "ru"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/ru/docs/stdlib/archive"
---

# `core.archive` — упаковка файловых архивов {#core-archive-file-archive-packaging}

`core.archive` обеспечивает упаковку многофайловых архивов на уровне **Ring 4 (language-services)**. Модуль отделяет упаковку (`List<Entry> -> List<Byte>`) от сжатия потока байтов ([`core.compress`](/ru/docs/stdlib/compress)): `core.archive.tar` читает и записывает несжатые потоки tar, а вызывающий код явно оборачивает или разворачивает слои gzip или zstd.

Используйте `core.archive.tar.read_archive_strict` с явным `TarReadLimits` при каждом чтении недоверенных архивов. Эта функция проверяет целостность кадрирования, числовые границы, расширения и нулевое выравнивание до возврата каких-либо записей.

## Структура модулей {#module-layout}

| Модуль | Экспорты |
| --- | --- |
| `core.archive` | `public module tar`, протокол `Archive`, `ArchiveEntry` (и геттеры), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, универсальные конструкторы (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), реэкспорты без префикса `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` и реэкспорты функций с префиксом `tar_` (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` и конструкторы записей) из `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (и геттеры), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Выбор API архивов {#choosing-an-archive-api}

| Задача | API | Замечания по безопасности и границам |
| --- | --- | --- |
| Чтение недоверенных или поступающих извне tar-архивов | `read_archive_strict(bytes, &limits)` | Применяет явные ограничения `TarReadLimits` (входные байты, записи, содержимое, расширения PAX, завершающее выравнивание) до возврата каких-либо записей |
| Чтение доверенных внутренних буферов tar | `read_archive(bytes)` | Удобный декодер без индивидуальной настройки ресурсных бюджетов |
| Запись переносимых tar-архивов (включая длинные пути) | `write_archive(&entries)` | Формирует заголовки USTAR с двумя завершающими нулевыми блоками; автоматически добавляет заголовки PAX, если путь превышает 155 + 100 байт |
| Создание или распаковка пакетов `.tar.gz` / `.tar.zst` | `core.archive.tar` + [`core.compress`](/ru/docs/stdlib/compress) (`Gzip` / `Zstd`) | Всегда сначала ограничивайте объём распакованного вывода (`Gzip.decode_single` / `Zstd.decode`), а затем передавайте распакованные байты в `read_archive_strict` |
| Построение независимых от формата конвейеров архивации | Протокол `Archive` + `TarFormat` / `adapter_for` | Использует универсальные абстракции `ArchiveEntry`, `ArchiveEntryKind` и `ArchiveAlgorithm` |

## Быстрый старт: создание и строгая проверка tar-архива {#quick-start}

Эта законченная программа собирает tar-архив с одной бинарной записью и проверяет его с явными ограничениями `TarReadLimits` (запуск через `verum run --tier interpret`):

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

## Композиция `core.archive` и `core.compress` (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` намеренно сохраняет сжатие ортогональным. Чтобы создать и безопасно распаковать пакет `.tar.gz`, при записи закодируйте байты tar с помощью `core.compress.mod_gzip.Gzip.encode`, а при чтении декодируйте их ограниченным вызовом `Gzip.decode_single` до передачи распакованных байтов в `read_archive_strict`:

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

Замените `Gzip.encode` / `Gzip.decode_single` на `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode`, чтобы создавать и проверять пакеты `.tar.zst` с той же двухэтапной дисциплиной ограничений.

## `core.archive.tar` — записи tar, типы и запись {#core-archive-tar-tar-entries-types-and-writing}

### Поля и заимствованные представления `TarEntry` {#tarentry-borrowed-views}

Все десять полей `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) объявлены как `public`, а кроме того `TarEntry` предоставляет методы заимствованных представлений, позволяющие вызывающему коду инспектировать пути, типы и бинарные полезные нагрузки по ссылке без копирования:

| Метод | Тип возврата | Значение |
| --- | --- | --- |
| `path()` | `&Text` | Путь в архиве с разделителями `/` (непроверенный; вызывающий код должен нормализовать/фильтровать его перед извлечением на диск). |
| `entry_type()` | `&EntryType` | Обычный файл, каталог, символическая/жёсткая ссылка (с целевым `&Text`) или специальный тип tar. |
| `content()` | `&List<Byte>` | Точная бинарная полезная нагрузка (непуста только для обычных файлов). |
| `mode()` | `Int` | Биты прав доступа POSIX (например, `0o644` или `0o755`). |
| `mtime()` | `Int` | Время модификации в секундах Unix. |

### `EntryType` и конструкторы {#entrytype-and-constructors}

`EntryType` имеет девять вариантов (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`), отображаемых в канонические ASCII-байты флага типа USTAR (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) функцией `entry_type_byte(&EntryType) -> Byte`.

| Конструктор (`core.archive.tar`) | Сигнатура | Примечания |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Обычный файл; задаёт `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Запись каталога с пустым содержимым. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Символическая ссылка со стандартным режимом `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Символическая ссылка, сохраняющая явный режим POSIX. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Жёсткая ссылка, хранящая `target` без обращения к файловой системе. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` формирует заголовки USTAR с двумя завершающими нулевыми блоками по 512 байт. Пути, которые нельзя разбить по границе `/` на 155-байтный префикс и 100-байтное имя, автоматически получают предшествующий локальный расширенный заголовок PAX с ключом `path`.

`TarError` (9 вариантов, реализует `Display`, `Debug`, `Clone`, `PartialEq` и `Eq`): `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Строгое чтение полного потока {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` проверяет весь несжатый буфер tar по явному профилю и бюджету ресурсов до возврата каких-либо записей.

**Принимаемый профиль:**

- Точные 512-байтные заголовки USTAR (`"ustar\000"`) и GNU (`"ustar  \0"`) с проверенными контрольными суммами и неотрицательными восьмеричными или двоичными числовыми полями GNU.
- Обычные файлы (`'0'` / NUL), каталоги (`'5'`), жёсткие ссылки (`'1'`) и символические ссылки (`'2'`).
- Расширения GNU для длинного пути (`'L'`) и длинной ссылки (`'K'`) (должны оканчиваться одним NUL и не содержать встроенных NUL).
- Не более одного локального заголовка PAX (`'x'`) на запись, ограниченного ключами `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` и целочисленным `mtime`. Ключ PAX `size` управляет полезной нагрузкой и выравниванием самой записи, но никогда — телом самого заголовка расширения.

**Отклоняемые входные данные:**

- Глобальные заголовки PAX (`'g'`), разрежённые файлы, символьные/блочные устройства, FIFO, неизвестные флаги типов и неизвестные ключи PAX.
- Некорректный UTF-8, встроенный NUL в расширениях, дублирующиеся или конфликтующие переопределения GNU/PAX, висячие расширения, нефайловые записи с ненулевой полезной нагрузкой, отрицательные или дробные числа, а также двоичные поля GNU с установленным знаковым битом.
- Ненулевое выравнивание полезной нагрузки, отсутствующие или одиночные завершающие нулевые блоки, а также ненулевой или не выровненный по блоку хвостовой остаток данных.

### `TarReadLimits`, `TarReadLimit` и `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Каждое поле `TarReadLimits` публично и должно быть неотрицательным (`0` запрещает соответствующий ресурс; даже пустой корректный архив требует `max_input_bytes >= 1024` для двух завершающих нулевых блоков). `TarReadLimits` реализует `Default` (64 МиБ входного буфера / суммарного содержимого, 10 000 записей / расширений, 16 МиБ на запись, 1 МиБ байтов расширений, 4 КиБ текста, 10 КиБ хвостового выравнивания), `Clone`, `PartialEq`, `Eq` и `Debug`:

| Поле `TarReadLimits` | Соответствующий вариант `TarReadLimit` | Контролируемый бюджет |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Общая длина входного несжатого буфера. |
| `max_entries` | `EntryCount` | Возвращаемые записи (без учёта заголовков расширений). |
| `max_entry_bytes` | `EntryBytes` | Размер полезной нагрузки любой отдельной возвращаемой записи. |
| `max_total_content_bytes` | `TotalContentBytes` | Суммарный объём полезных нагрузок всех возвращаемых записей. |
| `max_extensions` | `ExtensionCount` | Количество заголовков расширений PAX / GNU. |
| `max_extension_bytes` | `ExtensionBytes` | Суммарный объём полезных нагрузок всех заголовков расширений. |
| `max_text_bytes` | `TextBytes` | Длина в байтах любого декодированного пути, цели ссылки или имени владельца. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Целые нулевые блоки, допускаемые после двух обязательных конечных блоков. |

`TarReadLimit` реализует `Clone`, `PartialEq` и `Eq`. `TarReadError` (11 вариантов, реализует `Display`, `Debug`, `Clone`, `PartialEq` и `Eq`): `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Допуск в приложении и мягкий читатель {#application-admission-and-the-permissive-reader}

:::caution{title="Строгая валидация формата не гарантирует безопасность извлечения"}
`read_archive_strict` проверяет только сетевое кадрирование и ресурсные лимиты. Перед извлечением недоверенного архива на диск приложения обязаны самостоятельно отклонять абсолютные пути, компоненты обхода `..`, дублирующиеся или конфликтующие пути файлов/каталогов и нежелательные символические или жёсткие ссылки, а также ограничивать распаковку сжатого потока до разбора tar. Проверки публикации Cog см. в разделе [архивы исходного кода](/ru/docs/tooling/cog-packages#source-archive).
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` сохраняет прежнее мягкое поведение кадрирования (допуская отсутствие завершающих блоков и глобальные заголовки PAX без ресурсных ограничений). `TarFormat.unpack` делегирует в `read_archive`; вызывайте `read_archive_strict` напрямую всегда, когда требуется строгая входная валидация.

## Универсальный протокол `Archive` и `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` определяет нейтральный к формату слой поверх `ArchiveEntry` и протокола `Archive`:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Методы доступа и конструкторы `ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` хранит поля приватно и предоставляет пять методов доступа только для чтения:

| Метод | Тип возврата | Значение |
| --- | --- | --- |
| `path()` | `&Text` | Путь записи внутри архива. |
| `mode()` | `Int` | Биты прав доступа POSIX (например, `0o644`). |
| `mtime()` | `Int` | Время модификации в секундах Unix (`0`, если не задано). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` или `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Байты полезной нагрузки файла (непусты для обычных файлов). |

Конструируйте универсальные записи с помощью `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (корень также реэкспортирует специфичные для tar конструкторы как `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive` и `tar_write_archive`).

### Практический пример с универсальным `Archive` {#universal-archive-worked-example}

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

### Преобразование `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Функция | Сигнатура | Примечания |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Сохраняет путь, режим, `mtime`, содержимое и поддерживаемые цели ссылок. Отклоняет устройства, FIFO и типы PAX с `ArchiveError.InvalidEntry`. Отбрасывает `uid`, `gid`, `uname` и `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Восстанавливает `TarEntry` с метаданными владельца по умолчанию (`uid/gid = Some(0)`, пустые `uname`/`gname`). |

### Диспетчеризация алгоритмов {#algorithm-dispatch}

`tar_format() -> TarFormat` конструирует конкретный адаптер tar, реализующий `Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` возвращает `ArchiveError.UnsupportedAlgorithm` для нереализованных форматов; учтите, что динамическое приведение `Heap<dyn Archive>` может не пройти строгую проверку исходного кода, поэтому предпочитайте прямой вызов `tar_format()`.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Конкретный адаптер |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Не реализован (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Не реализован (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Не реализован (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm` и `ArchiveError` реализуют `Clone`, `PartialEq` и `Eq`; `TarFormat` реализует `Default`, `Clone` и `Debug`. `ArchiveError` также реализует `Display` и `Debug`: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — универсальный протокол `Archive`, `TarFormat`, `ArchiveEntry`, преобразования, `TarReadLimits.default()` и композиция `.tar.gz` покрыты в интерпретаторе. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — запись USTAR/GNU/PAX, строгое ограниченное чтение, представления записей и таксономия ошибок покрыты в интерпретаторе. |

## См. также {#see-also}

- [`core.compress`](/ru/docs/stdlib/compress) — кодеки gzip, Brotli, Zstd и LZ4, применяемые поверх потоков архивов.
- [`core.encoding`](/ru/docs/stdlib/encoding) — форматы сериализации структурированных данных.
- [`core.io`](/ru/docs/stdlib/io) — примитивы побайтового ввода-вывода.
- [Архивы исходного кода Cog](/ru/docs/tooling/cog-packages#source-archive) — структура архивов пакетов и проверки манифестов.
