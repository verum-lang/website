---
sidebar_position: 5
title: archive
description: "Створення tar-архівів, інспектування запозичених представлень записів і валідація повних обмежених архівних потоків."
status: regression-only
locale: "uk"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/uk/docs/stdlib/archive"
---

# `core.archive` — пакування файлових архівів {#core-archive-file-archive-packaging}

Архів групує іменовані записи в єдиний потік байтів. Стиснення відокремлене:
`core.archive.tar` читає та записує байти tar; `core.compress.mod_gzip.Gzip`
декодує байти gzip, перш ніж вони потраплять до читача tar.

Використовуйте `read_archive_strict` для повної валідації вхідних даних. Вона
перевіряє кадрування та обмеження ресурсів перед поверненням записів. Сторона
виклику все одно повинна валідувати шляхи, види записів і метадані застосунку
перед використанням недовіреного архіву.

## Створення й інспектування tar-архіву {#create-and-inspect-a-tar-archive}

Ця повна програма записує бінарний файловий запис і читає його назад із явними
обмеженнями. Запустіть її командою `verum run --tier interpret` у проєкті.

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

Цей приклад перевіряє виконання в інтерпретаторі. Він не встановлює нативної
підтримки AOT для кожної операції з архівами.

## Запозичені представлення записів {#borrowed-entry-views}

`TarEntry` зберігає свої поля приватно. Методи доступу запозичують збережені
значення; читання шляху, виду або вмісту не потребує копіювання всього запису.

| Метод | Тип повернення | Значення |
|---|---|---|
| `path()` | `&Text` | Архівний шлях із роздільниками `/`. |
| `entry_type()` | `&EntryType` | Звичайний файл, каталог, посилання або інший вид tar. |
| `content()` | `&List<Byte>` | Точний двійковий вміст. |
| `mode()` | `Int` | Біти режиму POSIX. |
| `mtime()` | `Int` | Час модифікації в секундах Unix. |

Утримуйте запозичене представлення в межах часу життя його запису. Зробіть явну
копію, коли значення має пережити свого власника. Перевіряйте `EntryType.Symlink(target)`
і `EntryType.Hardlink(target)`, щоб прочитати ціль посилання; посилання не є звичайним файлом.

## Конструктори та запис {#constructors-and-writing}

Перелічені нижче функції містяться в `core.archive.tar` і повертають `TarEntry`:

| Конструктор | Аргументи |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; усталений режим `0o777`. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` повертає `Result<List<Byte>, TarError>`, що містить
нестиснені байти tar. Вона не записує файли, не стискає результат і не надає
дозволу на розпакування записів. Щоб обгорнути байти tar у gzip, передайте їх
разом із рівнем стиснення та вихідним буфером до
[`Gzip.encode`](/uk/docs/stdlib/compress).

## Суворе читання повного потоку {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` повертає
`Result<List<TarEntry>, TarReadError>`. Підтримуваний профіль охоплює:

- Точні заголовки USTAR і GNU, включно з перевіреними невід'ємними вісімковими та двійковими числами GNU.
- Звичайні файли, каталоги, символічні посилання та жорсткі посилання.
- Розширення GNU для довгих шляхів (`long-path`) і довгих посилань (`long-link`).
- Один локальний заголовок PAX на запис із полями `path`, `linkpath`, `size`, `uid`, `gid`,
  `uname`, `gname` та цілочисельним `mtime`. Поле PAX `size` керує фізичним
  вмістом і вирівнюванням наступного запису.

Шляхи та текстові метадані повинні бути у UTF-8. Читач відхиляє вбудовані NUL
у значеннях розширень, дубльовані або конкуруючі розширення, сирітські розширення,
глобальні PAX, розріджені файли, пристрої, FIFO, невідомі ключі PAX та непідтримувані
прапорці типів. Від'ємні або дробові числові метадані відхиляються. Неоднозначні
двійкові числа GNU зі встановленим бітом знака відхиляються.

Кожен вміст потребує повного нульового вирівнювання (padding). Архів повинен
завершуватися двома нульовими блоками; будь-які залишкові вхідні дані мають
складатися виключно з обмеженої кількості цілих нульових блоків. Частковий
список записів не повертається, якщо пізніший запис або кінцевий байт не проходить перевірку.

### Обмеження ресурсів {#resource-limits}

Кожне поле `TarReadLimits` є публічним і обов'язковим. Усі обмеження є
невід'ємними; нуль забороняє відповідний ресурс. Коректний порожній архів все одно
потребує щонайменше 1024 вхідних байти для двох завершальних блоків.

| Поле | Бюджет |
|---|---|
| `max_input_bytes` | Загальний нестиснений вхід tar. |
| `max_entries` | Повернуті записи, за винятком заголовків розширень. |
| `max_entry_bytes` | Байти вмісту одного повернутого запису. |
| `max_total_content_bytes` | Сукупні байти вмісту повернутих записів. |
| `max_extensions` | Кількість заголовків розширень. |
| `max_extension_bytes` | Сукупні байти вмісту розширень. |
| `max_text_bytes` | Довжина декодованого текстового поля. |
| `max_trailing_padding_bytes` | Нульове вирівнювання після обов'язкових кінцевих блоків. |

Збої через перевищення лімітів повертають `TarReadError.LimitExceeded(TarReadLimit)`
із зазначенням відповідного бюджету. Інші помилки розрізняють некоректні заголовки,
вирівнювання, термінатори, хвостові дані та записи розширень. `TarReadError.Format(TarError)`
зберігає базову помилку заголовка або числа; `TarReadError.InvalidLimits` відхиляє від'ємний бюджет.

### Допуск на рівні застосунку {#application-admission}

Сувора валідація формату не робить шляхи в архіві безпечними для розпакування.
Застосунки повинні незалежно відхиляти абсолютні шляхи, обхід каталогів (traversal),
дубльовані імена та конфліктні шляхи файлів/каталогів, а також визначати, чи дозволені
посилання. Стиснені вхідні дані потребують окремого ліміту розширення перед розбором.
Публікація cog-пакетів також вимагає узгодження контрольної суми та маніфесту; див.
[архіви вихідного коду](/uk/docs/tooling/cog-packages#source-archive).

### Дозволяючий читач {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` зберігає свою
успадковану дозволяючу поведінку. Вона не є валідатором допуску: не вимагає
суворого кадрування всього входу та не реалізує суворий профіль GNU.
`TarFormat.unpack` використовує цього читача; викликайте `read_archive_strict`
безпосередньо, коли потрібен суворий контракт.

## Універсальний архівний протокол {#universal-archive-protocol}

`core.archive.Archive` визначає `algorithm()`, `pack(&List<ArchiveEntry>)` та
`unpack(&[Byte])`. Пакування повертає байти архіву; розпакування повертає записи;
обидві операції повертають `Result<…, ArchiveError>`.

`ArchiveEntry` приватно зберігає шлях, режим POSIX, час модифікації, вид і
двійковий вміст. `ArchiveEntryKind` представляє звичайні файли, каталоги,
символічні посилання та жорсткі посилання. Функції батьківського модуля
`entry_for_file`, `entry_for_directory` та `entry_for_symlink` створюють
універсальні записи. Їхні відповідники в `core.archive.tar` створюють записи
конкретного формату; батьківський модуль також реекспортує ці конструктори
з префіксом `tar_`.

### Адаптери `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-adapters}

| Функція | Результат |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

Перетворення використовують публічні запозичені представлення та конструктори.
Вони зберігають шлях, режим, час модифікації, двійковий вміст і підтримувані цілі
посилань. Непідтримувані види tar повертають `ArchiveError.InvalidEntry`; вони ніколи
не перемарковуються як звичайні файли. `TarFormat.unpack` поширює цей збій без
повернення часткового списку універсальних записів.

Універсальна модель не має полів UID, GID або імені власника. Ці поля втрачаються
під час перетворення; зворотне перетворення використовує усталені значення власника
конструкторів tar. Використовуйте `TarEntry` безпосередньо, коли мають значення
форматно-специфічні метадані власності.

### Диспетчеризація алгоритмів {#algorithm-dispatch}

`tar_format() -> TarFormat` конструює конкретний адаптер tar. Оголошена функція
`adapter_for(ArchiveAlgorithm)` повертає `Result<Heap<dyn Archive>, ArchiveError>`;
її узагальнене приведення з купи до протоколу не підтверджене прикладами з конкретним
адаптером і може не пройти сувору перевірку вихідного коду. Використовуйте конкретний
адаптер, коли ця фабрика відхиляється.

| Алгоритм | Тег | Розширення | Адаптер |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Не реалізовано. |
| `Ar` | `ar` | `a`, `ar` | Не реалізовано. |
| `Cpio` | `cpio` | `cpio` | Не реалізовано. |

`archive_algorithm_tag` та `archive_algorithm_extensions` приймають
`&ArchiveAlgorithm`; вони ідентифікують вибраний формат без інспектування байтів.
Недоступні адаптери повертають `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`. Помилки формату
використовують `ArchiveError.Format(Text)`; непідтримувані записи використовують `ArchiveError.InvalidEntry(Text)`.

## Посилання на реалізацію {#implementation-references}

- [Вихідний код tar і публічний API](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Універсальні архівні адаптери](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Виконувані контролі архівів](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
