---
sidebar_position: 35
title: "core.compress — кодеки сжатия"
description: "Кодеки Gzip, чистый DEFLATE, zlib, Brotli, Zstd (со словарями) и LZ4 на чистом Verum с ограниченным декодированием, защитой от декомпрессионных бомб и диспетчеризацией алгоритмов во время выполнения."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят для mod_gzip, mod_lz4, mod_brotli и mod_zstd (stable) и покрывают интерфейс диспетчеризации верхнего уровня Algorithm и CompressError в core-tests/compress/mod (partial); полный паритет нативного AOT продолжает отслеживаться."
locale: "ru"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/ru/docs/stdlib/compress"
---

# `core.compress` — кодеки сжатия {#core-compress-compression-codecs}

`core.compress` предоставляет однократные (one-shot) кодеры и ограниченные
декодеры на чистом Verum на уровне **Кольца 5 (`domain`)**, охватывающие
**Gzip** (RFC 1952), **чистый DEFLATE** (RFC 1951), **zlib** (RFC 1950),
**Brotli** (RFC 7932), **Zstandard** (RFC 8878, включая сырые и обученные
словари), **LZ4** (фреймовые и сырые блоки) и **Identity** (пропуск без
изменений).

Каждый декодер принудительно контролирует явный положительный предел
`max_output_bytes` для остановки декомпрессионных бомб и подготавливает
декодированные байты транзакционно, чтобы любая ошибка оставляла буфер
назначения вызывающей стороны нетронутым.

## Выбор кодека сжатия {#choosing-a-compression-codec}

| Кодек / API | Модуль | Лучше всего подходит для | Примечания |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Хранилища общего назначения, RPC и небольших повторяющихся полезных нагрузок | Высокая степень сжатия и скорость; поддерживает сырые и обученные словари (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Сверхбыстрых кэшей, кадров WAL и конвейеров реального времени | Фреймовый режим (`encode`/`decode` с XXH32) или сырые блоки (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Статических HTTP/веб-ресурсов (`Content-Encoding: br`) | Максимальная степень сжатия текста/HTML/JS |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | Классического HTTP (`gzip`), архивов `.tar.gz` и универсальной совместимости | Gzip RFC 1952 (`Gzip`), zlib RFC 1950 и чистый DEFLATE RFC 1951 |
| **Динамическая диспетчеризация** | `core.compress.Algorithm` | Согласования заголовков `Content-Encoding` во время выполнения | `Algorithm.from_content_encoding` + функции верхнего уровня `encode`/`decode` (включая `Identity`) |

## Быстрый старт {#quick-start}

### Декодирование одного элемента gzip {#decode-a-gzip-member}

Эта законченная программа декодирует фиксированный элемент gzip и проверяет
результат (запускайте командой `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Один полный элемент gzip, содержащий байты UTF-8 строки "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Диспетчеризация `Content-Encoding` во время выполнения и словари Zstd {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### Фреймы LZ4 и сырые блоки {#lz4-frames-vs-raw-blocks}

Используйте `Lz4.encode` / `Lz4.decode` для самоописываемых фреймовых потоков
с контрольными суммами блоков и содержимого XXH32 или `Lz4.encode_raw` /
`Lz4.decode_raw`, когда внешний контейнер уже обеспечивает кадрирование и
проверки целостности:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Выбор кодека {#choosing-a-codec}

| Кодек | Проверка целостности | Словари | Типичные сценарии применения |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (плюс опциональный CRC-16 заголовка) | Нет | HTTP `Content-Encoding: gzip`, архивы `.tar.gz`, переносимое взаимодействие с инструментарием. |
| `Deflate` | Нет | Нет | Сырые потоки RFC 1951 внутри контейнеров более высокого уровня (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Отклоняются (`DictionaryMismatch`) | Потоки PNG `IDAT` и фреймированные нагрузки RFC 1950. |
| `Brotli` | Валидация битового потока | Встроенный статический словарь RFC 7932 | HTTP `Content-Encoding: br` для ресурсов HTML, CSS, JavaScript и JSON. |
| `Zstd` | Опциональный XXH64 (проверяется при декодировании) | Сырой префикс истории или обученный словарь RFC 8878 | Пакеты `.tar.zst`, нагрузки RPC, страницы баз данных, словари для небольших сообщений. |
| `Lz4` | XXH32 (фреймовый режим) / Нет (сырой режим) | Отклоняются (`DictionaryMismatch`) | Конвейеры, чувствительные к задержке, буферы IPC/RDMA, блоки журналов. |
| `Identity` | Нет | Нет | Запасной вариант согласования с прямым пропуском и тем же защитным пределом `max_output_bytes`. |

## Структура модуля {#module-layout}

| Модуль | Экспорты | Контрольная сумма / кадрирование |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, протокол `Codec`, свободные функции `encode` и `decode`. | Диспетчер времени выполнения по всем кодекам + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Общий кодек DEFLATE; CRC-32 + ISIZE для gzip, Adler-32 для zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | Битовый поток RFC 7932 + встроенный статический словарь. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | Фреймы RFC 8878, проверка контрольной суммы содержимого XXH64, сырые и обученные словари. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | Стандартные и пропускаемые (skippable) фреймы LZ4 (контрольные суммы блоков и содержимого XXH32) + сырые блоки. |

## `Algorithm` и согласование в HTTP {#algorithm-and-http-negotiation}

`Algorithm` имеет семь вариантов и реализует `Display`, `Debug`, `PartialEq` и
`Eq`:

| Вариант | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Примечания |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Совпадает с `"gzip"` (без учёта регистра ASCII) | Контейнер RFC 1952 вокруг DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Совпадает с `"deflate"` | Чистый DEFLATE RFC 1951 (без обёртки). |
| `Algorithm.Zlib` | `"deflate"` | *(выбирайте `Algorithm.Zlib` явно)* | Контейнер zlib RFC 1950; делит HTTP-токен с `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Совпадает с `"br"` | Кодек RFC 7932, оптимизированный для плотного текста. |
| `Algorithm.Zstd` | `"zstd"` | Совпадает с `"zstd"` | Настраиваемый по скорости/степени сжатия кодек RFC 8878. |
| `Algorithm.Lz4` | `"lz4"` | Совпадает с `"lz4"` | Высокоскоростной фреймовый/блочный кодек. |
| `Algorithm.Identity` | `"identity"` | Совпадает с `"identity"` | Пропуск без преобразования. |

Неизвестные токены возвращают `Maybe.None`. Поскольку токен `"deflate"` в HTTP
неоднозначен, `from_content_encoding` отображает его в чистый
`Algorithm.Deflate`; выбирайте `Algorithm.Zlib` явно, когда удалённая сторона
использует кадрирование zlib.

## Протокол `Codec` и единичные структуры кодеков {#codec-protocol-vs-unit-codec-structs}

`core.compress` определяет однократный протокол `Codec` наряду со свободными
функциями диспетчеризации во время выполнения:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Собственные методы встроенных единичных типов кодеков"}
Встроенные единичные типы кодеков (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`,
`Lz4`) предоставляют `ALGORITHM`, `encode`, `decode` и специфичные для кодека
расширения как собственные элементы, а не как блоки `implement Codec for ...`.
Вызывайте их напрямую (например, `Gzip.encode(...)`), когда алгоритм известен
статически, либо используйте `core.compress.encode(algo, ...)` и
`core.compress.decode(algo, ...)` для диспетчеризации во время выполнения.
:::

## Методы кодеков и уровни сжатия {#codec-methods-and-compression-levels}

Все кодеры возвращают `Result<Int, CompressError>` с количеством байтов,
добавленных в `out`. Все декодеры принимают `input: &[Byte]`, положительный
`max_output_bytes: Int` и `out: &mut List<Byte>`, возвращая количество
добавленных декодированных байтов.

| Кодек | Методы | Уровни (по умолчанию / откат при выходе за диапазон) | Поведение при декодировании |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` без сжатия (stored), `1..=9` глубина поиска (по умолчанию и откат `6`). | `decode` читает 1 и более подряд идущих полных элементов gzip; `decode_single` принимает ровно один элемент. Проверяет CRC16 заголовка (при наличии), CRC-32 полезной нагрузки и ISIZE. Отклоняет лишние завершающие байты, включая нулевое дополнение. |
| `Deflate` | `encode`, `decode` | `0` без сжатия, `1..=9` глубина поиска (по умолчанию и откат `6`). | Декодирует один полный чистый поток DEFLATE (блоки stored, fixed-Huffman и dynamic-Huffman); отклоняет завершающие байты. |
| `Zlib` | `encode`, `decode` | `0` без сжатия, `1..=9` глубина поиска (по умолчанию и откат `6`). | Декодирует один поток zlib, проверяя контрольные биты CMF/FLG и завершающий Adler-32. Потоки с предустановленным словарём завершаются ошибкой `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (по умолчанию и откат `4`); `window_bits` `10..=24` (по умолчанию и откат `22`). | Декодирует один полный поток RFC 7932 с использованием встроенного статического словаря; отклоняет ненулевые завершающие биты выравнивания и лишние байты. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` и отрицательные быстрые уровни `-131072..=-1` (по умолчанию, `0` и откат `3`). | Декодирует сцепленные стандартные и пропускаемые фреймы, проверяя заявленный размер содержимого и контрольную сумму XXH64 при её наличии. Кодер записывает не более одного совпадения на сжатый блок и опускает опциональную контрольную сумму. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (по умолчанию и откат `1`). | `encode` записывает независимые блоки по 64 КиБ с контрольными суммами блоков и содержимого XXH32. `decode` читает стандартные и пропускаемые фреймы (включая зависимые блоки); идентификаторы предустановленных словарей дают `DictionaryMismatch`. `encode_raw`/`decode_raw` работают с одним некадрированным блоком. |

### Словари Zstandard {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` и
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)` принимают либо
обученный [словарь RFC 8878](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
(несущий магическое число `0xec30a437`, ненулевой идентификатор словаря,
энтропийные таблицы и смещения повторов), либо сырой префикс истории:

- Обученные словари встраивают свой ID в заголовок фрейма; отсутствующий или
  несовпадающий ID порождает `CompressError.DictionaryMismatch`.
- Сырые префиксы не несут ID; вызывающий код должен передать точно такой же
  байтовый срез как при кодировании, так и при декодировании.

## Защита от декомпрессионных бомб и транзакционная семантика {#decompression-bomb-protection-and-transactional-semantics}

Каждый декодер соблюдает три инварианта безопасности:

1. **Обязательная положительная граница:** `max_output_bytes <= 0` немедленно
   завершается с ошибкой `CompressError.OutputTooLarge { limit: max_output_bytes }`.
   Граница ограничивает общее количество байтов, добавляемых по всем
   сцепленным элементам или фреймам.
2. **Транзакционный вывод:** декодеры подготавливают декодированные байты во
   внутреннем буфере и дописывают их в `out` только после успешного прохождения
   всех проверок кадрирования, контрольных сумм и завершающих байтов. Любой
   сбой — даже на втором элементе после успеха предыдущего — оставляет уже
   существующие байты `out` нетронутыми.
3. **Изолированная история:** байты, уже присутствующие в `out` до вызова,
   никогда не видимы для обратных ссылок LZ77.

:::caution{title="Бюджетирование памяти и многоуровневые ограничения"}
Поскольку декодеры буферизуют декодированный вывод перед добавлением в `out`,
пиковое потребление памяти при декодировании может достигать удвоенного
размера распакованной полезной нагрузки. Всегда ограничивайте размер сжатых
входных данных до декодирования, выбирайте реалистичный `max_output_bytes`, а
для сжатых архивов вроде `.tar.gz` передавайте результат в
[строгий читатель tar](/ru/docs/stdlib/archive#strict-complete-stream-reading)
с его собственными `TarReadLimits`. Контрольные суммы (CRC-32, Adler-32, XXH32,
XXH64) обнаруживают лишь искажение данных; они не аутентифицируют
недоверенного отправителя.
:::

## Таксономия ошибок {#error-taxonomy}

`CompressError` реализует `Display`, `Debug`, `PartialEq` и `Eq`:

| Вариант | Публичные поля / нагрузка | Когда возвращается |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Неверное магическое число, некорректный заголовок/дерево/обратная ссылка, обрыв данных, несовпадение контрольной суммы, ненулевое дополнение или лишние завершающие байты. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, распаковка превышает `max_output_bytes` или переполнение размера выходного списка. |
| `DictionaryMismatch` | *(нет)* | Отсутствующий или несовпадающий ID словаря Zstd либо установленный флаг предустановленного словаря в потоке zlib или LZ4. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Объявленная ошибка для недоступного алгоритма. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Объявленная ошибка при недостаточном фиксированном буфере вывода. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Объявленная ошибка при некорректном уровне кодера. |
| `IoFailure` | `(Text)` | Ошибка ввода-вывода или переполнение проверки размера (например, проверки размера в `Zstd.encode`). |

## Текущие ограничения {#current-limitations}

- **Диагностика нативной сборки AOT для Brotli:** в интерпретаторе `Brotli`
  корректно кодирует и декодирует эталонные потоки. Компиляция `br_compressed`
  в `core/compress/mod_brotli.vr` через бэкенд LLVM может сообщать
  `Unproven native array storage`; запускайте затронутые проекты командой
  `verum run --tier interpret`.
- **Однократный буферизованный API:** потоковые обёртки-адаптеры
  `Read`/`Write` пока не предоставляются; кодеки работают над целыми срезами и
  буферами `List<Byte>` в памяти.

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — покрытие токенов `Algorithm`, разбора без учёта регистра и `CompressError`. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — чистый DEFLATE, многочленный gzip, отказы CRC/ISIZE и zlib под интерпретатором. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — сырые блоки, фреймированные потоки, лимиты, искажённые смещения и контрольные суммы XXH32 под интерпретатором. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — преобразования статического словаря, контексты блоков, лимиты декодирования и искажённые потоки под интерпретатором. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — контрольные суммы, сырые/обученные словари, сцепленные фреймы, декодирование Хаффмана/FSE и лимиты под интерпретатором. |

## См. также {#see-also}

- [`core.archive`](/ru/docs/stdlib/archive) — упаковка в tar поверх `core.compress`.
- [`core.encoding`](/ru/docs/stdlib/encoding) — кодеки JSON, Base64, hex и varint.
- [`core.net`](/ru/docs/stdlib/net) — транспортная интеграция HTTP `Content-Encoding`.
