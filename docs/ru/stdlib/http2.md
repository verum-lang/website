---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Проводной протокол HTTP/2 на чистом Verum (уровень фреймов, SETTINGS, конечный автомат потоков) и сжатие заголовков HPACK (статическая/динамическая таблицы, код Хаффмана, литеральные формы). Основа для любого клиента, сервера или прокси HTTP/2."
status: partial
status_detail: "Тесты соответствия в интерпретаторе проходят по всем 8 подмодулям в core-tests/net/http2: error, hpack, static_table и stream стабильны, а зонтичный набор, frame, settings и huffman имеют частичное покрытие; паритет с нативным AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/ru/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Реализация HTTP/2 (RFC 7540 / RFC 9113) и родственного формата сжатия
заголовков HPACK (RFC 7541) на чистом Verum, расположенная в **Кольце 5 —
domain** в `core/rings.toml`. `core.net.http2` предоставляет примитивы
проводного уровня — кодирование/декодирование фреймов, кодер/декодер HPACK,
валидацию `SETTINGS` и поканальный конечный автомат потока — из которых
собирается HTTP/2-клиент, сервер или прозрачный прокси.

## Выбор компонента HTTP/2 {#choosing-an-http2-component}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Разбирать или сериализовать 9-байтовые заголовки и типизированные фреймы (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Согласовывать ограничения соединения и проверять границы RFC §6.5.2 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Сжимать и распаковывать блоки заголовков со статической и динамической таблицами | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Отслеживать переходы жизненного цикла потока по RFC §5.1 и распределять идентификаторы потоков | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Общий кодек Хаффмана или статическая таблица заголовков из 61 записи (также переиспользуется в QPACK) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Более высокоуровневая работа с сетью, транспорт QUIC/HTTP/3 или плоскости управления service mesh | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) или [`core.mesh`](./mesh) | Смежные сетевые модули / модули mesh |

## Соответствие спецификациям {#spec-alignment}

| Спецификация | Название | Покрытие |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Уровень фреймов, SETTINGS, конечный автомат потоков, GOAWAY, коды ошибок |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Статическая таблица (§A), динамическая таблица, код Хаффмана (§B), целочисленный кодек (§5.1), литеральные формы (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (заменяет 7540) | Учтены уточнения; устаревшее дерево приоритетов потоков не реализовано |

## Структура модуля {#module-layout}

| Подмодуль | Назначение |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (24-байтовая магическая последовательность) и реэкспорты основных типов фрейминга, SETTINGS, кодера/декодера HPACK, конечного автомата потоков и ошибок (для `StreamEvent`, `PriorityData`, констант настроек, `Http2DynamicTable`, `huffman` и `static_table` монтируйте подмодули напрямую) |
| `core.net.http2.error` | `Http2Error` с тегами области действия, `ErrorCode` со всеми 14 константами RFC §7, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, типизированный АТД `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, значения по умолчанию по RFC §6.5.2, проверяющий границы `apply` |
| `core.net.http2.huffman` | Кодирование Хаффмана по Приложению B RFC 7541 и ограниченное декодирование, разделяемое между HPACK и QPACK |
| `core.net.http2.static_table` | Статическая таблица HPACK из 61 записи (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, распределители идентификаторов потоков |

## Быстрый старт {#quick-start}

Закодируйте и декодируйте блок заголовков HTTP/2 HPACK и переведите конечный автомат клиентского потока из состояния `Idle` в `Closed`:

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

## Преамбула соединения {#connection-preface}

Каждое соединение HTTP/2 открывается передачей клиентом ровно этих 24 байт
(RFC 9113 §3.4) сразу после завершения согласования TLS с ALPN (`h2`):

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// Для TcpStream используйте write_all_bytes(&PREFACE).await (TlsStream предоставляет async write_all).
// Вспомогательная функция read_exact_24 читает 24 байта из транспорта и преобразует ошибки ввода-вывода в Http2Error.IoFailure.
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

После преамбулы каждый узел отправляет фрейм `SETTINGS`; фреймы `SETTINGS`
обязательны и предшествуют любым другим типам фреймов.

## Конвейер обработки фреймов {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

Минимальный цикл обработки фреймов (где `read_exact_9`, `read_exact_owned` и `send_settings_ack` — вспомогательные функции транспорта, преобразующие ошибки ввода-вывода в `Http2Error.IoFailure`):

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
                // Декодирование HPACK + шаг StreamFsm + диспетчеризация в приложение.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Учёт управления потоком + сборка тела.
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

## Типы фреймов (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| Вариант `Http2Frame` | Проводной байт `FrameType` | Назначение | Допустимый ID потока |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Данные приложения; контролируются управлением потоком | stream ≠ 0 |
| `HeadersFrame` | `0x1` | Фрагмент блока заголовков запроса / ответа | stream ≠ 0 |
| `PriorityFrame` | `0x2` | Рекомендательный приоритет (устарел в RFC 9113) | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | Аварийное завершение одного потока | stream ≠ 0 |
| `SettingsFrame` | `0x4` | Параметры соединения или ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | Резервирование server-push | stream ≠ 0 |
| `PingFrame` | `0x6` | Keepalive / измерение RTT (8 непрозрачных байт) | stream = 0 |
| `GoAwayFrame` | `0x7` | Корректное завершение соединения | stream = 0 |
| `WindowUpdateFrame` | `0x8` | Увеличение кредита управления потоком | 0 или ID потока |
| `ContinuationFrame` | `0x9` | Фрагмент продолжения `HEADERS` / `PUSH_PROMISE` | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | Нераспознанный фрейм расширения, сохранённый в сыром виде | любой допустимый 31-битный ID |

Фрейм, поступивший с неверным ID потока, проявляется как
`Http2Error.ConnectionError` с кодом `ErrorCode.PROTOCOL_ERROR` — согласно
RFC 9113 §5.1, `stream 0` зарезервирован для фреймов уровня соединения и не
может переносить данные запроса или ответа. `Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>`
проверяет ID потоков, границы полезной нагрузки и зависимости приоритета перед
добавлением каких-либо байт в `out`.

## `SettingId` и `Settings` {#settingid-and-settings}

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

### Значения по умолчанию и границы {#default-values-and-bounds}

| Параметр | Значение RFC по умолчанию | Границы, проверяемые `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | Беззнаковое 32-битное, без жёсткой верхней границы |
| `ENABLE_PUSH` | `1` (`true`) | `0` или `1` — любое другое значение возвращает `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (без ограничения) | `0` отключает новые потоки (допустимо) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); переполнение возвращает `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | От `16384` (`2¹⁴`) до `16777215` (`2²⁴ − 1`); выход за пределы возвращает `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (без ограничения) | Рекомендательное — пиры всё равно могут отправлять более крупные списки |

`Settings.apply(id, value)` выполняет эти проверки границ и возвращает
`Http2Error.ConnectionError` при нарушении, чтобы некорректный пир не мог
незаметно испортить состояние соединения. Неизвестные значения `SettingId`
игнорируются согласно RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK кодирует последовательность полей заголовков в проводные представления:

| Форма | Префикс | Раздел RFC 7541 | Назначение |
| --- | --- | --- | --- |
| Индексированное поле заголовка | `0b1xxxxxxx` | §6.1 | Ссылка на запись статической или динамической таблицы |
| Литерал с инкрементальным индексированием | `0b01xxxxxx` | §6.2.1 | Передать и вставить в динамическую таблицу |
| Литерал без индексирования | `0b0000xxxx` | §6.2.2 | Передать без вставки |
| Литерал, никогда не индексируемый | `0b0001xxxx` | §6.2.3 | Передать; прокси обязаны сохранять кодировку без индексирования (для секретов) |
| Обновление размера динамической таблицы | `0b001xxxxx` | §6.3 | Уменьшить или увеличить динамическую таблицу декодера |

### Пара кодера и декодера {#encoder-decoder-pair}

Храните по одному `HpackEncoder` и одному `HpackDecoder` на каждое направление
соединения. В примере ниже первый заголовок попадает в динамическую таблицу, а
второй использует неиндексируемое представление:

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

Декодер возвращает поля в порядке следования в потоке. Методы `name()` и
`value()` каждого поля заимствуют его текст. Недопустимые индексы дают
`HpackError.InvalidIndex`.

### Размер динамической таблицы {#dynamic-table-sizing}

Динамическая таблица начинает с `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` байт. Вызов `decoder.set_max_table_size(size)` обновляет допустимый предел и немедленно сжимает таблицу, если `size` меньше текущего лимита таблицы; увеличение активного размера таблицы происходит, когда пир передаёт инструкцию обновления размера динамической таблицы по §6.3 в блоке заголовков. Кодер планирует изменение размера через `schedule_resize(new_max)`, добавляя обновление размера по §6.3 перед следующим закодированным блоком заголовков.

Каждая запись занимает `name.len() + value.len() + 32` байт. Вставка записи,
превышающей текущий максимальный размер, очищает динамическую таблицу, при этом
декодированное поле заголовка всё равно выдаётся.

### Кодек Хаффмана (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` предоставляет кодирование строк по Хаффману и ограниченное декодирование в соответствии с RFC 7541 §5.2 / Приложением B (разделяется с QPACK в `core.net.h3`):

| Функция / Тип | Сигнатура / Варианты | Семантика |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Добавляет в `out` одну строку в кодировке Хаффмана с дополнением битами EOS |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Точная длина закодированных данных в байтах с учётом завершающего дополнения префиксом EOS |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Добавляет до `max_output` декодированных октетов и возвращает число добавленных байтов; при ошибке оставляет `out` без изменений |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Отклоняет не-EOS-дополнение или дополнение длиной `> 7` бит, явные символы EOS и вывод, превышающий `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Статическая таблица (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` возвращает `Maybe<HpackStaticEntry>`.
Индексы с `1` по `61` выбирают записи Приложения A RFC 7541 от `:authority` до
`www-authenticate`; любой другой индекс возвращает `Maybe.None`. Оба метода
`name()` и `value()` заимствуют статический текст. При объединённом поиске с
`Http2DynamicTable.lookup` индекс `62` выбирает самую новую динамическую запись.

## Конечный автомат потока (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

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
    let mut fsm = StreamFsm.new(3);  // клиентские потоки нечётные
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

Недопустимые переходы проявляются как
`StreamTransitionError.InvalidTransition { state, event }`; драйвер соединения
транслирует их либо в потоковый `RST_STREAM` с `PROTOCOL_ERROR`, либо в
соединительный `GOAWAY` в зависимости от серьёзности (RFC 9113 §5.4).

### Выделение идентификаторов потоков {#stream-id-allocation}

| Роль | Чётность | Вспомогательная функция |
| --- | --- | --- |
| Инициированный клиентом | Нечётный | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Серверный push | Чётный | `next_server_stream_id(current) -> Maybe<UInt32>` |

Обе функции возвращают `Maybe.None`, как только 31-битное пространство
идентификаторов (`0x7FFFFFFF`) исчерпано — драйвер ДОЛЖЕН затем отправить
`GOAWAY` и закрыть соединение (RFC 9113 §5.1.1).

## Модель ошибок (`core.net.http2.error`) {#error-model-core-net-http2-error}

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

### Константы `ErrorCode` (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Константа | Значение |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Штатное завершение |
| `0x01` | `PROTOCOL_ERROR` | Общее нарушение протокола |
| `0x02` | `INTERNAL_ERROR` | Внутренняя ошибка пира |
| `0x03` | `FLOW_CONTROL_ERROR` | Несогласованный учёт окна |
| `0x04` | `SETTINGS_TIMEOUT` | Слишком долгое ожидание `SETTINGS` ACK |
| `0x05` | `STREAM_CLOSED` | Фрейм получен на закрытом потоке |
| `0x06` | `FRAME_SIZE_ERROR` | Фрейм превысил `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | Сервер отказался обрабатывать поток — безопасно повторить |
| `0x08` | `CANCEL` | Запрос больше не нужен |
| `0x09` | `COMPRESSION_ERROR` | Состояние HPACK повреждено — фатально для соединения |
| `0x0A` | `CONNECT_ERROR` | Сбой туннеля `CONNECT` |
| `0x0B` | `ENHANCE_YOUR_CALM` | Контроль допуска — снизьте нагрузку (также в паре с `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | Параметры TLS слишком слабые |
| `0x0D` | `HTTP_1_1_REQUIRED` | Пир не может говорить по HTTP/2 для этого запроса |

`connection_error(code, reason)` и `stream_error(stream_id, code, reason)`
конструируют значения `ConnectionError` и `StreamError`, оборачивая сырой код
`UInt32` в `ErrorCode.new` и клонируя `reason`.

## Управление потоком {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) ограничивает объём данных `DATA`,
который каждый пир может передать до получения `WINDOW_UPDATE`. Каждый фрейм
`DATA` уменьшает как потоковое окно, так и окно уровня соединения;
отрицательное окно является ошибкой `FLOW_CONTROL_ERROR`. Проводной уровень
отслеживает и проверяет примитивы фреймов; автонастройка окна по BDP и
планирование потоков относятся к уровню драйвера соединения (например,
`core.net.weft.http2`).

## Известные ограничения {#known-limitations}

- Дерево зависимостей приоритетов RFC 7540 §5.3 не реализовано (в RFC 9113 оно объявлено устаревшим в пользу расширяемых приоритетов).
- Автоматическая настройка окна BDP и полное мультиплексирование соединений располагаются выше этого модуля проводного уровня.
- Согласование ALPN (`h2`) выполняется в `core.net.tls` и передаётся в драйвер HTTP/2.

## Статус {#status}

| Подмодуль | Статус | Набор соответствия |
| --- | --- | --- |
| `core.net.http2` (зонтичный) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## См. также {#see-also}

- [`core.net.http3` / `core.net.h3`](/ru/docs/stdlib/net/http3/) — HTTP/3 + QPACK, разделяющий таблицу Хаффмана и модель статической таблицы.
- [`core.net.tls13`](/ru/docs/stdlib/net/tls/) — рукопожатие TLS 1.3, согласующее идентификатор ALPN `h2`.
- [`core.net.weft`](/ru/docs/stdlib/net/weft/overview) — фреймворк HTTP-сервера, интегрирующий соединения HTTP/2.
- [`core.compress`](/ru/docs/stdlib/compress) — сжатие полезной нагрузки располагается над фреймингом HTTP/2, а не внутри HPACK.
