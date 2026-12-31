---
sidebar_position: 35
title: "core.compress — кодеки стиснення"
description: "Кодеки Gzip, сирий DEFLATE, zlib, Brotli, Zstd (зі словниками) та LZ4 чистою мовою Verum із обмеженим декодуванням, захистом від бомб розпакування та диспетчеризацією алгоритмів під час виконання."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для mod_gzip, mod_lz4, mod_brotli та mod_zstd (stable) і охоплюють інтерфейс диспетчеризації верхнього рівня Algorithm і CompressError у core-tests/compress/mod (partial); повний паритет із нативним AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/uk/docs/stdlib/compress"
---

# `core.compress` — кодеки стиснення {#core-compress-compression-codecs}

`core.compress` надає одноразові кодувальники та обмежені декодувальники чистою мовою Verum на рівні **Кільця 5 (`domain`)**, що охоплюють **Gzip** (RFC 1952), **сирий DEFLATE** (RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932), **Zstandard** (RFC 8878, включно із сирими та тренованими словниками), **LZ4** (обрамлені й сирі блоки) та **Identity** (пропуск без перетворення).

Кожен декодувальник примусово перевіряє явну додатну верхню межу `max_output_bytes`, щоб зупиняти бомби розпакування, і буферизує декодовані байти транзакційно, тож будь-яка помилка залишає буфер призначення викликача недоторканим.

## Вибір кодека стиснення {#choosing-a-compression-codec}

| Кодек / API | Модуль | Найкраще підходить для | Примітки |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Сховищ загального призначення, RPC та невеликих повторюваних корисних навантажень | Високий коефіцієнт стиснення та швидкість; підтримує сирі й треновані словники (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Надшвидких кешів, кадрів WAL і конвеєрів реального часу | Обрамлений режим (`encode`/`decode` із XXH32) або сирі блоки (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Статичних HTTP/веб-ресурсів (`Content-Encoding: br`) | Найвищий коефіцієнт стиснення тексту/HTML/JS |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | Класичного HTTP (`gzip`), архівів `.tar.gz` та універсальної сумісності | Gzip RFC 1952 (`Gzip`), zlib RFC 1950 і сирий DEFLATE RFC 1951 |
| **Динамічна диспетчеризація** | `core.compress.Algorithm` | Узгодження заголовків `Content-Encoding` під час виконання | `Algorithm.from_content_encoding` + функції верхнього рівня `encode`/`decode` (включно з `Identity`) |

## Швидкий старт {#quick-start}

### Декодування одного елемента gzip {#decode-a-gzip-member}

Ця повна програма декодує фіксований елемент gzip і перевіряє вивід (запустіть командою `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Один повний елемент gzip, що містить байти UTF-8 рядка "hello\n".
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

### Диспетчеризація `Content-Encoding` часу виконання та словники Zstd {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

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

### Кадри LZ4 проти сирих блоків {#lz4-frames-vs-raw-blocks}

Використовуйте `Lz4.encode` / `Lz4.decode` для самоописових обрамлених потоків із контрольними сумами блоків і вмісту XXH32, або `Lz4.encode_raw` / `Lz4.decode_raw`, коли зовнішній контейнер уже забезпечує обрамлення та перевірки цілісності:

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

## Вибір кодека {#choosing-a-codec}

| Кодек | Перевірка цілісності | Словники | Типові сценарії використання |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (плюс опційний CRC-16 заголовка) | Ні | HTTP `Content-Encoding: gzip`, архіви `.tar.gz`, сумісність із переносимими інструментами. |
| `Deflate` | Немає | Ні | Сирі потоки RFC 1951 усередині контейнерів вищого рівня (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Відхиляються (`DictionaryMismatch`) | Потоки `IDAT` у PNG та обрамлені корисні навантаження RFC 1950. |
| `Brotli` | Валідація бітового потоку | Вбудований статичний словник RFC 7932 | HTTP `Content-Encoding: br` для ресурсів HTML, CSS, JavaScript та JSON. |
| `Zstd` | Опційна XXH64 (перевіряється при декодуванні) | Сирий префікс історії або тренований словник RFC 8878 | Пакунки `.tar.zst`, корисні навантаження RPC, сторінки баз даних, словники для малих повідомлень. |
| `Lz4` | XXH32 (обрамлений режим) / Немає (сирий режим) | Відхиляються (`DictionaryMismatch`) | Конвеєри, чутливі до затримок, буфери IPC/RDMA, блоки журналів. |
| `Identity` | Немає | Ні | Запасний варіант наскрізного узгодження з тим самим запобіжником `max_output_bytes`. |

## Структура модулів {#module-layout}

| Модуль | Експорти | Контрольна сума / обрамлення |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, протокол `Codec`, вільні функції `encode` і `decode`. | Диспетчер часу виконання для всіх кодеків + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Спільний кодек DEFLATE; CRC-32 + ISIZE для gzip, Adler-32 для zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | Бітовий потік RFC 7932 + вбудований статичний словник. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | Кадри RFC 8878, перевірка контрольної суми вмісту XXH64, сирі й треновані словники. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | Стандартні/пропускні кадри LZ4 (контрольні суми блоків і вмісту XXH32) + сирі блоки. |

## `Algorithm` і узгодження HTTP {#algorithm-and-http-negotiation}

`Algorithm` має сім варіантів і реалізує `Display`, `Debug`, `PartialEq` та `Eq`:

| Варіант | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Примітки |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Зіставляє `"gzip"` (без урахування регістру ASCII) | Контейнер RFC 1952 навколо DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Зіставляє `"deflate"` | Сирий DEFLATE RFC 1951 (без обгортки). |
| `Algorithm.Zlib` | `"deflate"` | *(обирайте `Algorithm.Zlib` явно)* | Контейнер zlib RFC 1950; поділяє HTTP-токен із `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Зіставляє `"br"` | Щільний оптимізований для тексту кодек RFC 7932. |
| `Algorithm.Zstd` | `"zstd"` | Зіставляє `"zstd"` | Кодек RFC 8878 із налаштовуваним співвідношенням швидкість/стиснення. |
| `Algorithm.Lz4` | `"lz4"` | Зіставляє `"lz4"` | Високошвидкісний кадровий/блоковий кодек. |
| `Algorithm.Identity` | `"identity"` | Зіставляє `"identity"` | Наскрізна передача без змін. |

Невідомі токени повертають `Maybe.None`. Оскільки HTTP-токен `"deflate"` неоднозначний, `from_content_encoding` зіставляє його із сирим `Algorithm.Deflate`; обирайте `Algorithm.Zlib` явно, коли вузол використовує обрамлення zlib.

## Протокол `Codec` проти одиничних структур кодеків {#codec-protocol-vs-unit-codec-structs}

`core.compress` визначає одноразовий протокол `Codec` поряд із вільними функціями диспетчеризації часу виконання:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Власні методи вбудованих одиничних структур кодеків"}
Вбудовані одиничні типи кодеків (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) надають `ALGORITHM`, `encode`, `decode` та специфічні розширення кодека як власні елементи, а не блоки `implement Codec for ...`. Викликайте їх безпосередньо (наприклад, `Gzip.encode(...)`), коли алгоритм відомий статично, або використовуйте `core.compress.encode(algo, ...)` і `core.compress.decode(algo, ...)` для диспетчеризації під час виконання.
:::

## Методи кодеків і рівні стиснення {#codec-methods-and-compression-levels}

Усі кодувальники повертають `Result<Int, CompressError>` із кількістю байтів, доданих до `out`. Усі декодувальники приймають `input: &[Byte]`, додатне `max_output_bytes: Int` та `out: &mut List<Byte>`, повертаючи кількість доданих декодованих байтів.

| Кодек | Методи | Рівні (типовий / запасний поза діапазоном) | Поведінка декодування |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` без стиснення, `1..=9` глибина пошуку (типовий і запасний `6`). | `decode` читає 1+ послідовних повних елементів gzip; `decode_single` приймає рівно один елемент. Перевіряє CRC16 заголовка (за наявності), CRC-32 корисного навантаження та ISIZE. Відхиляє зайві байти наприкінці, включно з нульовим доповненням. |
| `Deflate` | `encode`, `decode` | `0` без стиснення, `1..=9` глибина пошуку (типовий і запасний `6`). | Декодує один повний сирий потік DEFLATE (блоки без стиснення, із фіксованим Гаффманом і динамічним Гаффманом); відхиляє зайві байти наприкінці. |
| `Zlib` | `encode`, `decode` | `0` без стиснення, `1..=9` глибина пошуку (типовий і запасний `6`). | Декодує один потік zlib, перевіряючи контрольні біти CMF/FLG і суму Adler-32 у хвості. Потоки з попередньо заданим словником завершуються з `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (типовий і запасний `4`); `window_bits` `10..=24` (типовий і запасний `22`). | Декодує один повний потік RFC 7932 із використанням вбудованого статичного словника; відхиляє ненульові кінцеві біти доповнення та зайві байти наприкінці. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` та від’ємні швидкі рівні `-131072..=-1` (типовий, `0` і запасний `3`). | Декодує об’єднані стандартні й пропускні кадри, перевіряючи заявлений розмір вмісту та контрольну суму XXH64 за наявності. Кодувальник записує щонайбільше один збіг на стиснений блок і опускає опційну контрольну суму. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (типовий і запасний `1`). | `encode` записує незалежні блоки по 64 KiB із контрольними сумами блоків і вмісту XXH32. `decode` читає стандартні й пропускні кадри (включно із залежними блоками); ідентифікатори попередньо заданих словників завершуються з `DictionaryMismatch`. `encode_raw`/`decode_raw` працюють з одним необрамленим блоком. |

### Словники Zstandard {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` і `Zstd.decode_with_dict(input, dict, max_output_bytes, out)` приймають або тренований [словник RFC 8878](https://www.rfc-editor.org/rfc/rfc8878.html#section-5) (що містить магічне число `0xec30a437`, ненульовий ідентифікатор словника, ентропійні таблиці та повторювані зсуви), або сирий префікс історії:

- Треновані словники вбудовують свій ідентифікатор у заголовок кадру; відсутній або невідповідний ідентифікатор дає `CompressError.DictionaryMismatch`.
- Сирі префікси не несуть ідентифікатора; викликачі повинні передавати точно такий самий зріз байтів як під час кодування, так і під час декодування.

## Захист від бомб розпакування та транзакційна семантика {#decompression-bomb-protection-and-transactional-semantics}

Кожен декодувальник забезпечує три інваріанти безпеки:

1. **Обов’язкова додатна межа:** `max_output_bytes <= 0` негайно завершується помилкою `CompressError.OutputTooLarge { limit: max_output_bytes }`. Межа обмежує загальну кількість байтів, доданих за всіма об’єднаними елементами або кадрами.
2. **Транзакційний вивід:** Декодувальники буферизують декодовані байти у внутрішньому буфері та додають їх до `out` лише після успіху всіх перевірок обрамлення, контрольних сум і зайвих байтів наприкінці. Будь-який збій — навіть на другому елементі після успішного першого — залишає наявні байти в `out` недоторканими.
3. **Ізольована історія:** Байти, уже присутні в `out` до виклику, ніколи не видимі для зворотних посилань LZ77.

:::caution{title="Бюджетування пам’яті та багаторівневі обмеження"}
Оскільки декодувальники буферизують декодований вивід перед додаванням до `out`, пікове споживання пам’яті під час декодування сягає подвоєного розміру декодованого корисного навантаження. Завжди обмежуйте розмір стисненого вводу перед декодуванням, обирайте реалістичний `max_output_bytes`, а для стиснених архівів на кшталт `.tar.gz` поєднуйте розпакування зі [суворим зчитувачем tar](/uk/docs/stdlib/archive#strict-complete-stream-reading) і його власним `TarReadLimits`. Контрольні суми (CRC-32, Adler-32, XXH32, XXH64) виявляють лише пошкодження; вони не автентифікують недовіреного відправника.
:::

## Таксономія помилок {#error-taxonomy}

`CompressError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`:

| Варіант | Публічні поля / корисне навантаження | Коли повертається |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Неправильне магічне число, некоректний заголовок/дерево/зворотне посилання, обрізання, невідповідність контрольної суми, ненульове доповнення або зайві байти наприкінці. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, розширення понад `max_output_bytes` або переповнення розміру вихідного списку. |
| `DictionaryMismatch` | *(немає)* | Відсутній/невідповідний ідентифікатор словника Zstd або встановлений прапорець попередньо заданого словника в потоці zlib чи LZ4. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Оголошена помилка для недоступного алгоритму. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Оголошена помилка для недостатнього фіксованого вихідного буфера. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Оголошена помилка для некоректного рівня кодувальника. |
| `IoFailure` | `(Text)` | Помилка вводу/виводу або переповнення межі розміру (наприклад, перевірки розміру `Zstd.encode`). |

## Поточні обмеження {#current-limitations}

- **Діагностика нативного AOT-збирання Brotli:** Під інтерпретатором `Brotli` коректно кодує й декодує еталонні потоки. Компіляція `br_compressed` у `core/compress/mod_brotli.vr` через бекенд LLVM може повідомляти `Unproven native array storage`; запускайте відповідні проєкти за допомогою `verum run --tier interpret`.
- **Одноразовий буферизований API:** Потокові адаптери-обгортки `Read`/`Write` ще не надаються; кодеки працюють із повними зрізами в пам’яті та буферами `List<Byte>`.

## Статус {#status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — токени `Algorithm`, розбір без урахування регістру та покриття `CompressError`. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — сирий DEFLATE, багатоелементний gzip, збої CRC/ISIZE та zlib під інтерпретатором. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — сирі блоки, обрамлені потоки, ліміти, пошкоджені зсуви та контрольні суми XXH32 під інтерпретатором. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — перетворення статичного словника, контексти блоків, ліміти декодування та пошкоджені потоки під інтерпретатором. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — контрольні суми, сирі/треновані словники, об’єднані кадри, декодування Гаффмана/FSE та ліміти під інтерпретатором. |

## Див. також {#see-also}

- [`core.archive`](/uk/docs/stdlib/archive) — пакування tar, побудоване поверх `core.compress`.
- [`core.encoding`](/uk/docs/stdlib/encoding) — кодеки JSON, Base64, hex і varint.
- [`core.net`](/uk/docs/stdlib/net) — транспортна інтеграція HTTP `Content-Encoding`.
