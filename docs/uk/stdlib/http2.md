---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Реалізація дротового протоколу HTTP/2 (рівень кадрів, SETTINGS, скінченний автомат потоків) і стиснення заголовків HPACK (статична й динамічна таблиці, код Гаффмана, літеральні форми) чистою мовою Verum. Основа для будь-якого клієнта, сервера чи проксі HTTP/2."
status: partial
status_detail: "Тести відповідності в інтерпретаторі проходять для всіх 8 підмодулів у core-tests/net/http2: error, hpack, static_table і stream стабільні (stable), тоді як парасольковий набір, frame, settings і huffman мають часткове покриття (partial); паритет із нативним AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/uk/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Реалізація HTTP/2 (RFC 7540 / RFC 9113) та спорідненого формату стиснення
заголовків HPACK (RFC 7541) чистою мовою Verum, розміщена в **Кільці 5 — domain**
у `core/rings.toml`. `core.net.http2` надає примітиви дротового рівня — кодування/декодування
кадрів, кодер/декодер HPACK, валідацію `SETTINGS` і скінченний автомат окремого потоку —
з яких збирається клієнт, сервер або прозорий проксі HTTP/2.

## Вибір компонента HTTP/2 {#choosing-an-http2-component}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Розбирати або серіалізувати 9-байтові заголовки й типізовані кадри (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Узгоджувати обмеження з'єднання та перевіряти межі RFC §6.5.2 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Стискати й розпаковувати блоки заголовків зі статичною та динамічною таблицями | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Відстежувати переходи життєвого циклу потоку за RFC §5.1 і виділяти ідентифікатори потоків | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Спільний кодек Гаффмана або статична таблиця заголовків із 61 запису (також повторно використовується в QPACK) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Високорівнева мережева взаємодія, транспорт QUIC/HTTP/3 або площини керування service mesh | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) або [`core.mesh`](./mesh) | Споріднені мережеві модулі / модулі mesh |

## Відповідність специфікаціям {#spec-alignment}

| Специфікація | Назва | Покриття |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Рівень кадрів, SETTINGS, скінченний автомат потоків, GOAWAY, коди помилок |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Статична таблиця (§A), динамічна таблиця, код Гаффмана (§B), цілочисловий кодек (§5.1), літеральні форми (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (замінює 7540) | Усі уточнення перенесено; застаріле дерево пріоритетів потоків не реалізовано |

## Структура модуля {#module-layout}

| Підмодуль | Призначення |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (24-байтова магічна послідовність) та реекспорти базового рівня кадрів, SETTINGS, кодера/декодера HPACK, скінченного автомата потоків і типів помилок (монтуйте підмодулі безпосередньо для `StreamEvent`, `PriorityData`, констант налаштувань, `Http2DynamicTable`, `huffman` та `static_table`) |
| `core.net.http2.error` | Тегований за областю варіант `Http2Error`, `ErrorCode` з усіма 14 константами RFC §7, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, типізований ADT `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, типові значення RFC §6.5.2, метод `apply` із перевіркою меж |
| `core.net.http2.huffman` | Кодування Гаффмана за Додатком B RFC 7541 та обмежене декодування, спільне для HPACK і QPACK |
| `core.net.http2.static_table` | 61-записна статична таблиця HPACK (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, алокатори ідентифікаторів потоків |

## Швидкий старт {#quick-start}

Закодуйте та декодуйте блок заголовків HTTP/2 HPACK і переведіть скінченний автомат клієнтського потоку зі стану `Idle` у `Closed`:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Преамбула з'єднання {#connection-preface}

Кожне з'єднання HTTP/2 починається з того, що клієнт надсилає рівно ці 24 байти (RFC 9113 §3.4) одразу після завершення TLS з узгодженим через ALPN протоколом (`h2`):

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// Для TcpStream використовуйте write_all_bytes(&PREFACE).await (TlsStream надає async write_all).
// Допоміжна функція read_exact_24 зчитує 24 байти з транспорту й перетворює помилки введення-виведення на Http2Error.IoFailure.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

Після преамбули кожен учасник надсилає кадр `SETTINGS`; кадри `SETTINGS` є обов'язковими й з'являються перед будь-яким іншим типом кадру.

## Конвеєр кадрів {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

Мінімальний цикл обробки кадрів (де `read_exact_9`, `read_exact_owned` та `send_settings_ack` — допоміжні транспортні функції, що перетворюють помилки введення-виведення на `Http2Error.IoFailure`):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Декодування HPACK + крок StreamFsm + диспетчеризація в застосунок.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Облік керування потоком + складання тіла.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Типи кадрів (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| Варіант `Http2Frame` | Дротовий байт `FrameType` | Призначення | Припустимий ID потоку |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Корисне навантаження застосунку; підпадає під керування потоком | потік ≠ 0 |
| `HeadersFrame` | `0x1` | Фрагмент блока заголовків запиту / відповіді | потік ≠ 0 |
| `PriorityFrame` | `0x2` | Рекомендаційний пріоритет (застарілий в RFC 9113) | потік ≠ 0 |
| `RstStreamFrame` | `0x3` | Завершення окремого потоку | потік ≠ 0 |
| `SettingsFrame` | `0x4` | Параметри з'єднання або ACK | потік = 0 |
| `PushPromiseFrame` | `0x5` | Резервування серверного push | потік ≠ 0 |
| `PingFrame` | `0x6` | Keepalive / вимірювання RTT (8 непрозорих байтів) | потік = 0 |
| `GoAwayFrame` | `0x7` | Плавне завершення з'єднання | потік = 0 |
| `WindowUpdateFrame` | `0x8` | Збільшення кредиту керування потоком | 0 або ID потоку |
| `ContinuationFrame` | `0x9` | Фрагмент продовження `HEADERS` / `PUSH_PROMISE` | потік ≠ 0 |
| `UnknownFrame` | `> 0x9` | Нерозпізнаний кадр розширення, збережений у сирому вигляді | будь-який коректний 31-бітний ID |

Кадр, що надходить із неправильним ідентифікатором потоку, проявляється як `Http2Error.ConnectionError` із кодом `ErrorCode.PROTOCOL_ERROR` — згідно з RFC 9113 §5.1, `потік 0` зарезервований для кадрів рівня з'єднання і не може переносити дані запитів чи відповідей. `Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` перевіряє ідентифікатори потоків, межі корисного навантаження та залежності пріоритетів перед тим, як додати байти до `out`.

## `SettingId` і `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Типові значення та межі {#default-values-and-bounds}

| Параметр | Типово за RFC | Межі, що перевіряє `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | Беззнакове 32-бітне, без жорсткої верхньої межі |
| `ENABLE_PUSH` | `1` (`true`) | `0` або `1` — будь-яке інше значення повертає `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (необмежено) | `0` забороняє нові потоки (допустимо) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); переповнення повертає `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) до `16777215` (`2²⁴ − 1`); вихід за межі повертає `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (необмежено) | Рекомендаційний — партнери все одно можуть надсилати більші списки |

`Settings.apply(id, value)` виконує ці перевірки меж і повертає `Http2Error.ConnectionError` у разі порушення, щоб некоректний вузол-партнер не міг тихо пошкодити стан з'єднання. Невідомі значення `SettingId` ігноруються згідно з RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK кодує послідовність полів заголовків у вигляді дротових представлень:

| Форма | Префікс | Розділ RFC 7541 | Застосування |
| --- | --- | --- | --- |
| Індексоване поле заголовка | `0b1xxxxxxx` | §6.1 | Посилання на запис статичної або динамічної таблиці |
| Літерал із інкрементальним індексуванням | `0b01xxxxxx` | §6.2.1 | Видати та вставити в динамічну таблицю |
| Літерал без індексування | `0b0000xxxx` | §6.2.2 | Видати без вставлення |
| Літерал, що ніколи не індексується | `0b0001xxxx` | §6.2.3 | Видати; проксі повинні зберігати кодування без індексування (для секретів) |
| Оновлення розміру динамічної таблиці | `0b001xxxxx` | §6.3 | Зменшити або збільшити динамічну таблицю декодера |

### Пара кодер / декодер {#encoder-decoder-pair}

Тримайте по одному `HpackEncoder` та `HpackDecoder` для кожного напрямку з'єднання. У наведеному нижче прикладі перший заголовок потрапляє в динамічну таблицю, а другий використовує представлення, що ніколи не індексується:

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

Декодер повертає поля у дротовому порядку. Методи `name()` і `value()` кожного поля позичають його текст. Некоректні індекси породжують `HpackError.InvalidIndex`.

### Зміна розміру динамічної таблиці {#dynamic-table-sizing}

Динамічна таблиця починається з розміру `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` байтів. Виклик `decoder.set_max_table_size(size)` оновлює допустиму верхню межу й негайно стискає таблицю, якщо `size` менший за поточний ліміт таблиці; збільшення активного розміру таблиці відбувається тоді, коли партнер надсилає інструкцію оновлення розміру динамічної таблиці за §6.3 у блоці заголовків. Кодер планує зміну розміру через `schedule_resize(new_max)`, випускаючи оновлення розміру за §6.3 перед наступним закодованим блоком заголовків.

Кожен запис займає `name.len() + value.len() + 32` байти. Вставка запису, більшого за поточний максимальний розмір, очищає динамічну таблицю, але все одно видає декодоване поле заголовка.

### Кодек Гаффмана (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` надає кодування рядків за Гаффманом та обмежене декодування згідно з RFC 7541 §5.2 / Додатком B (спільний із QPACK у `core.net.h3`):

| Функція / Тип | Сигнатура / Варіанти | Семантика |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Додає до `out` один рядок у кодуванні Гаффмана з доповненням бітами EOS |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Точна закодована довжина в байтах із урахуванням кінцевого доповнення префіксом EOS |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Додає до `max_output` декодованих октетів і повертає кількість доданих байтів; у разі помилки залишає `out` без змін |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Відхиляє не-EOS-доповнення або доповнення довжиною `> 7` бітів, явні символи EOS і вивід, що перевищує `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Статична таблиця (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` повертає `Maybe<HpackStaticEntry>`. Індекси від `1` до `61` вибирають записи Додатка A RFC 7541 від `:authority` до `www-authenticate`; будь-який інший індекс дає `Maybe.None`. Обидва методи `name()` і `value()` позичають статичний текст. У комбінованому пошуку з `Http2DynamicTable.lookup` індекс `62` вибирає найновіший динамічний запис.

## Скінченний автомат потоків (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // клієнтські потоки є непарними
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Неприпустимі переходи повертаються як `StreamTransitionError.InvalidTransition { state, event }`; драйвер з'єднання перетворює їх або на `RST_STREAM` рівня потоку з кодом `PROTOCOL_ERROR`, або на `GOAWAY` рівня з'єднання залежно від серйозності (RFC 9113 §5.4).

### Виділення ідентифікаторів потоків {#stream-id-allocation}

| Роль | Парність | Помічник |
| --- | --- | --- |
| Ініційовані клієнтом | Непарні | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Серверний push | Парні | `next_server_stream_id(current) -> Maybe<UInt32>` |

Обидві функції повертають `Maybe.None`, щойно 31-бітний простір ID (`0x7FFFFFFF`) вичерпано — тоді драйвер ПОВИНЕН надіслати `GOAWAY` і закрити з'єднання (RFC 9113 §5.1.1).

## Модель помилок (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### Константи `ErrorCode` (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Константа | Значення |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Чисте завершення |
| `0x01` | `PROTOCOL_ERROR` | Загальне порушення протоколу |
| `0x02` | `INTERNAL_ERROR` | Внутрішня помилка партнера |
| `0x03` | `FLOW_CONTROL_ERROR` | Неузгодженість обліку вікна |
| `0x04` | `SETTINGS_TIMEOUT` | Очікування ACK для `SETTINGS` тривало надто довго |
| `0x05` | `STREAM_CLOSED` | Отримано кадр на закритому потоці |
| `0x06` | `FRAME_SIZE_ERROR` | Кадр перевищив `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Сервер відмовився обробляти потік — безпечно повторити |
| `0x08` | `CANCEL` | Запит більше не потрібен |
| `0x09` | `COMPRESSION_ERROR` | Стан HPACK пошкоджено — фатально для з'єднання |
| `0x0A` | `CONNECT_ERROR` | Збій тунелю `CONNECT` |
| `0x0B` | `ENHANCE_YOUR_CALM` | Контроль допуску — знизьте навантаження (також у парі з `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | Параметри TLS надто слабкі |
| `0x0D` | `HTTP_1_1_REQUIRED` | Партнер не може працювати за HTTP/2 для цього запиту |

`connection_error(code, reason)` та `stream_error(stream_id, code, reason)` конструюють значення `ConnectionError` і `StreamError`, обгортаючи сирий код `UInt32` через `ErrorCode.new` і клонуючи `reason`.

## Керування потоком {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) обмежує обсяг `DATA`, який кожен партнер може передати до отримання `WINDOW_UPDATE`. Кожен кадр `DATA` зменшує вікно як рівня потоку, так і рівня з'єднання; від'ємне вікно є помилкою `FLOW_CONTROL_ERROR`. Дротовий шар відстежує й перевіряє примітиви кадрів; автоналаштування вікна за BDP і планування між потоками належать до рівня драйвера з'єднання (як-от `core.net.weft.http2`).

## Відомі обмеження {#known-limitations}

- Дерево залежностей пріоритетів RFC 7540 §5.3 не реалізовано (визнане застарілим в RFC 9113 на користь розширюваних пріоритетів).
- Автоматичне налаштування вікна за BDP і повноцінне мультиплексування з'єднань розміщуються вище за цей модуль дротового шару.
- Узгодження ALPN (`h2`) обробляється модулем `core.net.tls` і передається до драйвера HTTP/2.

## Статус {#status}

| Підмодуль | Статус | Набір тестів відповідності |
| --- | --- | --- |
| `core.net.http2` (парасолька) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Див. також {#see-also}

- [`core.net.http3` / `core.net.h3`](/uk/docs/stdlib/net/http3/) — HTTP/3 + QPACK, що спільно використовують таблицю Гаффмана та модель статичної таблиці.
- [`core.net.tls13`](/uk/docs/stdlib/net/tls/) — рукостискання TLS 1.3, яке узгоджує ідентифікатор ALPN `h2`.
- [`core.net.weft`](/uk/docs/stdlib/net/weft/overview) — фреймворк HTTP-сервера, що інтегрує з'єднання HTTP/2.
- [`core.compress`](/uk/docs/stdlib/compress) — стиснення корисного навантаження розташоване поверх фреймінгу HTTP/2, а не всередині HPACK.
