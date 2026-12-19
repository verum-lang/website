---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Реалізація протоколу передавання даних HTTP/2 (рівень кадрів, SETTINGS, скінченний автомат потоків) і стиснення заголовків HPACK (статична й динамічна таблиці, код Гаффмана, літеральні форми) чистим Verum. Основа для будь-якого клієнта, сервера чи проксі HTTP/2."
status: undocumented
locale: "uk"
canonicalId: "stdlib/http2"
canonicalSha256: "b1d3c713bcadc0cb"
slug: "/uk/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Реалізація HTTP/2 (RFC 7540) та спорідненого формату стиснення заголовків HPACK (RFC 7541) чистим Verum. Модуль `core.net.http2` надає примітиви дротового рівня — кодування/декодування кадрів, кодер/декодер HPACK, скінченний автомат потоків — з яких складається клієнт, сервер або прозорий проксі.

## Відповідність специфікаціям {#spec-alignment}

| Специфікація | Назва | Покриття |
|---|---|---|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Рівень кадрів, SETTINGS, скінченний автомат потоків, GOAWAY, коди помилок |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Статична таблиця (§A), динамічна таблиця, код Гаффмана (§B), цілочисловий кодек (§5.1), літеральні форми (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (замінює 7540) | Усі уточнення перенесено; дерево пріоритетів потоків визнано застарілим і не реалізовано |

## Структура модуля {#module-layout}

| Підмодуль | Призначення |
|---|---|
| `core.net.http2` (mod) | `PREFACE` (24-байтова магічна послідовність), плоский реекспорт наведеної нижче публічної поверхні |
| `core.net.http2.error` | Варіант `Http2Error` із тегом області дії, `ErrorCode` з усіма 14 константами RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, типізований ADT `Frame`, `FrameType`, `FrameFlags`, кодування / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, значення за замовчуванням RFC §6.5.2, `apply` із перевіркою меж |
| `core.net.http2.huffman` | Кодування Гаффмана згідно з RFC 7541 Appendix B та обмежене декодування з таблицею, спільною для HPACK і QPACK |
| `core.net.http2.static_table` | 61-записна статична таблиця HPACK (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Преамбула з’єднання {#connection-preface}

Кожне з’єднання HTTP/2 починається з того, що клієнт передає рівно ці 24 байти (RFC 7540 §3.5) одразу після завершення узгодження TLS через ALPN:

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

Після преамбули кожна сторона надсилає кадр `SETTINGS`; `SETTINGS` не є необов’язковим і з’являється перед будь-яким іншим типом кадру.

## Конвеєр кадрів {#frame-pipeline}

```mermaid
flowchart LR
    R["Прочитати 9-байтовий заголовок"] --> D["FrameHeader.decode"]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|ні| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|так| P["Прочитати корисне навантаження"]
    P --> F["Frame.decode_payload"]
    F --> M["диспетчеризація за варіантом"]
```

Мінімальний цикл:

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Декодування HPACK + крок автомата потоку + диспетчеризація в застосунок.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Облік керування потоком + складання тіла.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM обробляються драйвером з'єднання */ }
        }
    }
}
```

## Типи кадрів (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Тип | Hex | Призначення | Допустимий `stream id` |
|---|---|---|---|
| `DataFrame` | 0x0 | Дані застосунку; з керуванням потоком | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Блок заголовків запиту / відповіді | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Дорадчий пріоритет (застарілий у 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Завершення окремого потоку | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Параметри з’єднання / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Резервування server-push | stream ≠ 0 |
| `PingFrame` | 0x6 | Keepalive / вимірювання RTT | stream = 0 |
| `GoAwayFrame` | 0x7 | Коректне завершення з’єднання | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Кредит керування потоком | 0 або ідентифікатор потоку |
| `ContinuationFrame` | 0x9 | Продовження HEADERS / PUSH_PROMISE | stream ≠ 0 |

Кадр із неправильним `stream id` повертається як `Http2Error.ConnectionError` із кодом `ErrorCode.PROTOCOL_ERROR` — .1, `stream 0` зарезервовано для кадрів рівня з’єднання й не може переносити дані запиту чи відповіді.

## `SettingId` і `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Значення за замовчуванням і межі {#default-values-and-bounds}

| Параметр | Значення за RFC | Межі |
|---|---|---|
| HEADER_TABLE_SIZE | 4096 | беззнакове 32-бітне, без жорсткої верхньої межі |
| ENABLE_PUSH | 1 (true) | 0 або 1 — будь-яке інше значення є `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | необмежено | 0 забороняє нові потоки (допустимо) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; переповнення є `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; вихід за межі є `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | необмежено | дорадче обмеження — вузли все одно можуть перевищувати |

`Settings.apply(id, value)` виконує ці перевірки меж і повертає `Http2Error.ConnectionError` у разі порушення, тож некоректний вузол не зможе непомітно зіпсувати стан з’єднання. Невідомі `SettingId` ігноруються (§6.5.2, MUST).

## HPACK {#hpack}

HPACK кодує послідовність полів заголовків у вигляді *подань* (*representations*):

| Форма | Префікс | § | Призначення |
|---|---|---|---|
| Індексоване поле заголовка | `0b1xxxxxxx` | 6.1 | Посилання на запис статичної або динамічної таблиці |
| Літеральне з інкрементним індексуванням | `0b01xxxxxx` | 6.2.1 | Вивести + додати до динамічної таблиці |
| Літеральне без індексування | `0b0000xxxx` | 6.2.2 | Вивести без додавання |
| Літеральне, що ніколи не індексується | `0b0001xxxx` | 6.2.3 | Вивести; проксі мають пересилати без індексування |
| Оновлення розміру динамічної таблиці | `0b001xxxxx` | 6.3 | Зменшити / збільшити динамічну таблицю декодера |

### Пара кодер / декодер {#encoder-decoder-pair}

Тримайте окремі кодер і декодер для кожного напрямку з’єднання. Тут перший літерал потрапляє до динамічної таблиці. Другий використовує подання «ніколи не індексувати».

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

Декодер повертає поля в дротовому порядку. Методи `name()` і `value()` кожного поля запозичують його текст. Некоректні індекси спричиняють `HpackError.InvalidIndex`.

### Розмір динамічної таблиці {#dynamic-table-sizing}

Динамічна таблиця починається з розміру `DEFAULT_HEADER_TABLE_SIZE = 4096` байтів. Коли `SETTINGS` іншої сторони оголошує інше значення `HEADER_TABLE_SIZE`, декодер негайно змінює розмір (§6.3). Кодер може запланувати зміну розміру через `schedule_resize(new_max)` — наступний виклик `encode` видасть подання оновлення за §6.3 перед блоком заголовків.

Кожен запис коштує суму довжин у байтах його імені та значення плюс 32 байти. Вставка, більша за максимум, очищує динамічну таблицю. Надмірно велике поле все одно потрапляє до декодованого списку заголовків.

## Статична таблиця (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` повертає `Maybe<HpackStaticEntry>`. Індекси від 1 до 61 вибирають записи від `:authority` до `www-authenticate`. Будь-який інший індекс повертає `Maybe.None`. І `name()`, і `value()` запозичують статичний текст. У комбінованому пошуку з `Http2DynamicTable.lookup` індекс 62 вибирає найновіший динамічний запис.

## Скінченний автомат потоку (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: надсилання PUSH_PROMISE
    Idle --> ReservedRemote: отримання PUSH_PROMISE
    Idle --> Open: надсилання/отримання HEADERS (без END_STREAM)
    Idle --> HalfClosedLocal: надсилання HEADERS + END_STREAM
    Idle --> HalfClosedRemote: отримання HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: надсилання HEADERS
    ReservedRemote --> HalfClosedLocal: отримання HEADERS
    Open --> HalfClosedLocal: надсилання END_STREAM
    Open --> HalfClosedRemote: отримання END_STREAM
    HalfClosedLocal --> Closed: отримання END_STREAM або RST_STREAM
    HalfClosedRemote --> Closed: надсилання END_STREAM або RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // клієнтські потоки є непарними
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Некоректні переходи повертаються як `StreamTransitionError.InvalidTransition { state, event }`; драйвер з’єднання транслює їх або в потоковий `RST_STREAM` із `PROTOCOL_ERROR`, або в з’єднаннєвий `GOAWAY` залежно від серйозності (§5.4.1 проти §5.4.2).

### Виділення ідентифікаторів потоків {#stream-id-allocation}

| Роль | Парність | Допоміжна функція |
|---|---|---|
| Ініційований клієнтом | Непарний | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Серверний push | Парний | `next_server_stream_id(current) -> Maybe<UInt32>` |

Обидві функції повертають `None`, щойно 31-бітний простір ідентифікаторів (`0x7FFFFFFF`) вичерпано — драйвер ПОВИНЕН тоді надіслати `GOAWAY` і закрити з’єднання (RFC 7540 §5.1.1).

## Модель помилок {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### Константи `ErrorCode` (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Назва | Значення |
|---|---|---|
| 0x00 | `NO_ERROR` | Чисте завершення |
| 0x01 | `PROTOCOL_ERROR` | Загальне порушення специфікації |
| 0x02 | `INTERNAL_ERROR` | Внутрішня помилка вузла |
| 0x03 | `FLOW_CONTROL_ERROR` | Неузгодженість обліку вікна |
| 0x04 | `SETTINGS_TIMEOUT` | Занадто довге очікування SETTINGS ACK |
| 0x05 | `STREAM_CLOSED` | Отримано кадри в закритому потоці |
| 0x06 | `FRAME_SIZE_ERROR` | Кадр перевищив MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | Сервер відмовився обробляти потік — безпечно повторити |
| 0x08 | `CANCEL` | Запит більше не потрібен |
| 0x09 | `COMPRESSION_ERROR` | Стан HPACK пошкоджено — фатальна помилка з’єднання |
| 0x0A | `CONNECT_ERROR` | Тунель методу CONNECT зазнав невдачі |
| 0x0B | `ENHANCE_YOUR_CALM` | Обмеження навантаження — зменште темп |
| 0x0C | `INADEQUATE_SECURITY` | Параметри TLS занадто слабкі |
| 0x0D | `HTTP_1_1_REQUIRED` | Вузол не може працювати через HTTP/2 для цього запиту |

`connection_error(code, reason)` і `stream_error(stream_id, code, reason)` — канонічні конструктори; вони обгортають сирий код `u32` у `ErrorCode.new` і клонують текст причини.

## Керування потоком {#flow-control}

`INITIAL_WINDOW_SIZE` (за замовчуванням 65535) обмежує обсяг DATA, який кожен вузол може передати до отримання `WINDOW_UPDATE`. Кожен кадр DATA зменшує як вікно рівня потоку, так і вікно рівня з’єднання; вікно, яке мало б стати від’ємним, спричиняє `FLOW_CONTROL_ERROR`. Рівень кадрів відстежує сирі цілочислові кредити; вищорівнева оркестрація (автоматичне підлаштування на основі BDP, пріоритезація між потоками) розташована над цим модулем і зазвичай реалізується на рівні проміжного ПЗ weft.

## Відкладено {#deferred}

- Повне дерево пріоритетів RFC 7540 §5.3 (визнане застарілим в RFC 9113 на користь схеми розширюваних пріоритетів, що використовується в HTTP/3).
- Автоматичне підлаштування вікна на основі BDP (живе в драйвері з’єднання, а не на дротовому рівні).
- Зв’язка для узгодження ALPN — `core.net.tls` надає вибраний ALPN.

## Див. також {#see-also}

- [`stdlib/net/http3`](/uk/docs/stdlib/net/http3/) — HTTP/3 + QPACK; поділяє філософію організації статичної таблиці.
- [`stdlib/net/tls`](/uk/docs/stdlib/net/tls/) — рукостискання TLS 1.3, що переносить ідентифікатор ALPN `h2`.
- [`stdlib/compress`](/uk/docs/stdlib/compress) — необов’язкові тіла на кшталт `permessage-deflate` розташовуються поверх HPACK, а не всередині нього.
