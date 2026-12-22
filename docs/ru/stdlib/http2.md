---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "Протокол передачи данных HTTP/2 на чистом Verum (уровень фреймов, SETTINGS, конечный автомат потоков) и сжатие заголовков HPACK (статическая/динамическая таблицы, код Хаффмана, литеральные формы). Основа для любого клиента, сервера или прокси HTTP/2."
status: partial
locale: "ru"
canonicalId: "stdlib/http2"
canonicalSha256: "b6fd890d41203a47"
slug: "/ru/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Реализация HTTP/2 (RFC 7540) и родственного формата сжатия заголовков
HPACK (RFC 7541) на чистом Verum. `core.net.http2` предоставляет
примитивы канального уровня — кодирование/декодирование фреймов, кодер/декодер
HPACK, конечный автомат потоков, — из которых собирается клиент, сервер или
прозрачный прокси.

## Соответствие спецификациям {#spec-alignment}

| Спецификация | Название | Покрытие |
|--------------|----------|----------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Уровень фреймов, SETTINGS, конечный автомат потоков (FSM), GOAWAY, коды ошибок |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Статическая таблица (§A), динамическая таблица, кодирование Хаффмана (§B), целочисленный кодек (§5.1), литеральные формы (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (заменяет 7540) | Учтены все уточнения; дерево приоритетов потоков объявлено устаревшим и не реализовано |

## Структура модуля {#module-layout}

| Подмодуль | Назначение |
|-----------|------------|
| `core.net.http2` (mod) | `PREFACE` (24-байтовая сигнатура), плоские реэкспорты публичного API ниже |
| `core.net.http2.error` | Тегированный областью видимости вариант `Http2Error`, `ErrorCode` со всеми 14 константами из RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, типизированный АТД `Frame`, `FrameType`, `FrameFlags`, кодирование / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, значения по умолчанию из RFC §6.5.2, проверяющий границы метод `apply` |
| `core.net.http2.huffman` | Кодирование Хаффмана по RFC 7541 Appendix B и ограниченное декодирование с таблицей, общей для HPACK и QPACK |
| `core.net.http2.static_table` | Статическая таблица HPACK из 61 записи (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Преамбула соединения {#connection-preface}

Каждое соединение HTTP/2 начинается с того, что клиент отправляет ровно
эти 24 байта (RFC 7540 §3.5) сразу после завершения TLS-рукопожатия
с согласованием ALPN:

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

После преамбулы каждая сторона отправляет фрейм `SETTINGS`; `SETTINGS` не
являются необязательными и идут перед любым другим типом фрейма.

## Конвейер обработки фреймов {#frame-pipeline}

```mermaid
flowchart LR
    R["Чтение 9-байтового заголовка"] --> D["FrameHeader.decode"]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|нет| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|да| P["Чтение полезной нагрузки"]
    P --> F["Frame.decode_payload"]
    F --> M["Диспетчеризация по варианту"]
```

Минимальный цикл обработки:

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
                // Декодирование HPACK + шаг FSM потока + передача приложению.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Учёт управления потоком + сборка тела.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM обрабатываются драйвером соединения */ }
        }
    }
}
```

## Типы фреймов (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Тип | Hex | Назначение | Допустимый id потока |
|-----|-----|------------|----------------------|
| `DataFrame` | 0x0 | Данные приложения; под управлением потоком (flow-controlled) | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Блок заголовков запроса / ответа | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Рекомендательный приоритет (устарел в 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Прерывание одного потока | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Параметры соединения / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Резервирование server-push | stream ≠ 0 |
| `PingFrame` | 0x6 | Проверка активности (keepalive) / измерение RTT | stream = 0 |
| `GoAwayFrame` | 0x7 | Корректное завершение соединения | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Кредит управления потоком | 0 или id потока |
| `ContinuationFrame` | 0x9 | Продолжение HEADERS / PUSH_PROMISE | stream ≠ 0 |

Фрейм с неверным идентификатором потока приводит к ошибке `Http2Error.ConnectionError`
с кодом `ErrorCode.PROTOCOL_ERROR` — поток `stream 0` зарезервирован
для фреймов уровня соединения и не может переносить данные запросов или ответов.

## `SettingId` и `Settings` {#settingid-and-settings}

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

### Значения по умолчанию и границы {#default-values-and-bounds}

| Параметр | По умолчанию в RFC | Границы |
|----------|--------------------|---------|
| HEADER_TABLE_SIZE | 4096 | беззнаковое 32-битное, без жёсткой верхней границы |
| ENABLE_PUSH | 1 (true) | 0 или 1 — любое другое значение даёт `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | без ограничений | 0 запрещает новые потоки (допустимо) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; переполнение даёт `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; выход за диапазон даёт `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | без ограничений | рекомендательное значение — узлы всё равно могут его превысить |

`Settings.apply(id, value)` выполняет эти проверки границ и возвращает
`Http2Error.ConnectionError` при нарушении, поэтому некорректно работающий узел
не может незаметно испортить состояние соединения. Неизвестные `SettingId`
игнорируются (§6.5.2, MUST).

## HPACK {#hpack}

HPACK кодирует последовательность полей заголовка в виде *представлений*:

| Форма | Префикс | § | Назначение |
|-------|---------|---|------------|
| Индексированное поле заголовка | `0b1xxxxxxx` | 6.1 | Ссылка на запись статической/динамической таблицы |
| Литерал с инкрементальным индексированием | `0b01xxxxxx` | 6.2.1 | Выдать поле + вставить в динамическую таблицу |
| Литерал без индексирования | `0b0000xxxx` | 6.2.2 | Выдать поле без вставки |
| Литерал, никогда не индексируемый | `0b0001xxxx` | 6.2.3 | Выдать поле; прокси обязаны пересылать в неиндексируемом виде |
| Обновление размера динамической таблицы | `0b001xxxxx` | 6.3 | Уменьшить / увеличить динамическую таблицу декодера |

### Пара кодера и декодера {#encoder-decoder-pair}

Храните отдельные кодер и декодер для каждого направления соединения. В примере ниже первый литерал попадает в динамическую таблицу. Второй использует представление без индексирования (never-indexed).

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

Декодер возвращает поля в порядке следования в потоке данных. Методы `name()` и `value()` каждого поля заимствуют его текст. Недопустимые индексы порождают `HpackError.InvalidIndex`.

### Размер динамической таблицы {#dynamic-table-sizing}

Динамическая таблица стартует с размером `DEFAULT_HEADER_TABLE_SIZE = 4096` байт.
Когда `SETTINGS` собеседника объявляют другое значение `HEADER_TABLE_SIZE`,
декодер немедленно изменяет размер (§6.3). Кодер может запланировать изменение размера
через `schedule_resize(new_max)` — следующий вызов `encode` выдаст представление
обновления по §6.3 перед блоком заголовков.

Каждая запись занимает сумму байтовых длин имени и значения плюс 32 байта.
Вставка записи, превышающей максимум, очищает динамическую таблицу. Тем не менее
слишком большое поле всё равно появляется в декодированном списке заголовков.

## Статическая таблица (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` возвращает `Maybe<HpackStaticEntry>`.
Индексы с 1 по 61 выбирают записи от `:authority` до
`www-authenticate`. Любой другой индекс даёт `Maybe.None`. И `name()`, и
`value()` заимствуют статический текст. При объединённом поиске с `Http2DynamicTable.lookup`
индекс 62 выбирает самую новую динамическую запись.

## Конечный автомат потока (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: Отправка PUSH_PROMISE
    Idle --> ReservedRemote: Получение PUSH_PROMISE
    Idle --> Open: Отправка или получение HEADERS без END_STREAM
    Idle --> HalfClosedLocal: Отправка HEADERS + END_STREAM
    Idle --> HalfClosedRemote: Получение HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: Отправка HEADERS
    ReservedRemote --> HalfClosedLocal: Получение HEADERS
    Open --> HalfClosedLocal: Отправка END_STREAM
    Open --> HalfClosedRemote: Получение END_STREAM
    HalfClosedLocal --> Closed: Получение END_STREAM или RST_STREAM
    HalfClosedRemote --> Closed: Отправка END_STREAM или RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // клиентские потоки нечётные
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Недопустимые переходы возвращаются в виде `StreamTransitionError.InvalidTransition
{ state, event }`; драйвер соединения преобразует их либо в `RST_STREAM`
уровня потока с кодом `PROTOCOL_ERROR`, либо в `GOAWAY` уровня соединения
в зависимости от серьёзности нарушения (§5.4.1 и §5.4.2).

### Выделение идентификаторов потоков {#stream-id-allocation}

| Роль | Чётность | Вспомогательная функция |
|------|----------|-------------------------|
| Инициированный клиентом | Нечётный | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Серверный push | Чётный | `next_server_stream_id(current) -> Maybe<UInt32>` |

Обе функции возвращают `None`, как только 31-битное пространство идентификаторов (`0x7FFFFFFF`)
исчерпано — драйвер ДОЛЖЕН затем отправить `GOAWAY` и закрыть
соединение (RFC 7540 §5.1.1).

## Модель ошибок {#error-model}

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

### Константы `ErrorCode` (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Имя | Значение |
|-----|-----|----------|
| 0x00 | `NO_ERROR` | Штатное закрытие |
| 0x01 | `PROTOCOL_ERROR` | Общее нарушение спецификации |
| 0x02 | `INTERNAL_ERROR` | Внутренняя ошибка узла |
| 0x03 | `FLOW_CONTROL_ERROR` | Нарушен учёт окна управления потоком |
| 0x04 | `SETTINGS_TIMEOUT` | Слишком долгое ожидание SETTINGS ACK |
| 0x05 | `STREAM_CLOSED` | Получены фреймы для закрытого потока |
| 0x06 | `FRAME_SIZE_ERROR` | Фрейм превысил MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | Сервер отказался обрабатывать поток — можно безопасно повторить |
| 0x08 | `CANCEL` | Запрос больше не нужен |
| 0x09 | `COMPRESSION_ERROR` | Состояние HPACK повреждено — фатально для соединения |
| 0x0A | `CONNECT_ERROR` | Туннель метода CONNECT завершился ошибкой |
| 0x0B | `ENHANCE_YOUR_CALM` | Ограничение нагрузки — снизьте темп |
| 0x0C | `INADEQUATE_SECURITY` | Параметры TLS слишком слабые |
| 0x0D | `HTTP_1_1_REQUIRED` | Собеседник не может говорить по HTTP/2 для этого запроса |

`connection_error(code, reason)` и `stream_error(stream_id, code, reason)` —
канонические конструкторы; они оборачивают сырой код `u32` в `ErrorCode.new`
и клонируют текст причины.

## Управление потоком {#flow-control}

`INITIAL_WINDOW_SIZE` (по умолчанию 65535) ограничивает объём DATA, который каждая сторона
может передать до получения `WINDOW_UPDATE`. Каждый фрейм DATA
уменьшает как окно уровня потока, так и окно уровня соединения; окно,
уходящее в минус, даёт ошибку `FLOW_CONTROL_ERROR`. Уровень фреймов
отслеживает сырые целочисленные кредиты; более высокоуровневая оркестрация
(автонастройка окна на основе BDP, приоритезация потоков) располагается над этим
модулем и обычно реализуется в слое промежуточного ПО weft.

## Отложено {#deferred}

- Полное дерево приоритетов по RFC 7540 §5.3 (объявлено устаревшим в RFC 9113 в пользу
  расширяемой схемы приоритетов, используемой в HTTP/3).
- Автоматическая автонастройка окна на основе BDP (относится к драйверу
  соединения, а не к канальному уровню).
- Связка для согласования ALPN — `core.net.tls` предоставляет выбранный идентификатор ALPN.

## См. также {#see-also}

- [`stdlib/net/http3`](/ru/docs/stdlib/net/http3/) — HTTP/3 + QPACK; разделяет
  подход к устройству статической таблицы.
- [`stdlib/net/tls`](/ru/docs/stdlib/net/tls/) — рукопожатие TLS 1.3, которое
  переносит идентификатор ALPN `h2`.
- [`stdlib/compress`](/ru/docs/stdlib/compress) — опциональные тела в стиле
  `permessage-deflate` находятся поверх HPACK, а не внутри него.
