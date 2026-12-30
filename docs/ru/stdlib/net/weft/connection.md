---
sidebar_position: 8
title: "Connection — конвейер HTTP/1.1"
description: "Посоединенный цикл keep-alive HTTP/1.1 с декодированием входящего chunked-кодирования, фазовыми дедлайнами, ограничением размера полезной нагрузки, согласованием закрытия соединения при дренировании и отменой на каждом чтении."
status: partial
status_detail: "core-tests/net/weft/connection проходит в интерпретаторе, покрывая значения по умолчанию и клонирование ConnectionConfig, а также варианты ConnError; сквозное обслуживание HTTP/1.1 и паритет нативного AOT требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/ru/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Посоединенный конвейер HTTP/1.1. Одна порождённая задача ведёт одиночный
поток `WeftTransport` (обычный TCP, TCP с обёрткой TLS или пользовательский транспорт)
через цикл keep-alive, пока поступают запросы, и завершает работу, когда
клиент закрывает соединение, слушатель переходит в режим дренирования, истекает
дедлайн или срабатывает токен отмены.

Исходный код: `core/net/weft/connection.vr`.

## Быстрый старт {#quick-start}

Создайте посоединенную конфигурацию HTTP/1.1 со стандартными ограничениями и фазовыми дедлайнами:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## Сводка API {#api-summary}

| Символ | Роль | Ключевое поведение |
|---|---|---|
| `ConnectionConfig` | Посоединенные ограничения и дедлайны | `default()` задаёт макс. размер запроса 1 МиБ, буфер чтения 16 КиБ, включённый keep-alive, дедлайны 5 с на заголовок / 30 с на тело / 60 с на простой; `with_pool` и `with_arena_pool` включают пулы слэбов/арен. |
| `serve_http1<T, S>(...)` | Конвейерный цикл keep-alive HTTP/1.1 | На каждой итерации проверяет `CancellationToken` и флаг `draining` слушателя, контролирует фазовые дедлайны, проставляет `x-weft-submitted-at` и вызывает `Handler`. |
| `ConnError` | Типизированный АТД ошибок соединения | Различает `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), некорректный сетевой синтаксис (`Parse`) и ошибки транспортного ввода-вывода; реализует `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // по умолчанию 1 МиБ
    public read_buffer_capacity: Int,       // по умолчанию 16 КиБ
    public keep_alive: Bool,                // по умолчанию true
    public header_deadline_ms: Int,         // по умолчанию 5_000 (0 отключает)
    public body_deadline_ms: Int,           // по умолчанию 30_000 (0 отключает)
    public idle_deadline_ms: Int,           // по умолчанию 60_000 (0 отключает)
    pool: Maybe<Shared<BufferPool>>,        // приватное; по умолчанию Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // приватное; по умолчанию Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` реализует `Clone`. Переопределения на уровне приложения передаются
через `WeftApp.with_connection_config(cfg)` (поле `ListenerConfig.connection` является
приватным, а метод `ListenerConfig.with_connection_config` имеет видимость `public(in core.net.weft)`).
Подключение `with_pool` арендует один слот `BufferHandle` на сообщение и зеркалирует
входящие чтения в этот блок памяти; подключение `with_arena_pool` арендует по-запросную
`ArenaLease`, чья арена сбрасывается при удалении.

## `serve_http1` — точка входа конвейера {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

Исполнитель владеет обработчиком на всё время жизни соединения. Цикл
HTTP/1.1 заимствует этот обработчик для каждого запроса.

Поведение:

1. **Проверка токена** в начале каждой итерации цикла. Если отменён,
   возвращается `Result.Err(ConnError.Cancelled)`.
2. **Проверка дренирования** — если установлен флаг `draining` на уровне слушателя,
   keep-alive отключается для следующего сообщения, поэтому ответ получает
   заголовок `Connection: close`, и цикл завершается после его записи.
3. **Чтение запроса** — накопление байтов через `read_until` с активным
   фазовым дедлайном (`header_deadline_ms` для первого запроса; `idle_deadline_ms`
   до первого байта последующих запросов в режиме keep-alive с переключением на
   `header_deadline_ms` при получении первого байта) и передача данных в `HttpParser`
   до получения `ParseProgress.Done { consumed, body_len, body_start }` или
   `ParseProgress.Error` (ошибки разбора заголовков напрямую возвращают
   `ConnError.Parse(e)` без записи ответа `400`). Превышение `max_request_size`
   возвращает `413` (`ConnError.TooLarge`); истечение дедлайна возвращает `408`
   (`ConnError.ReadTimeout`).
4. **Метка времени пребывания** — запись `x-weft-submitted-at` (мс), чтобы
   слой допуска CoDel ниже по конвейеру мог вычислить время в очереди.
   Любое значение, присланное клиентом, сохраняется как
   `x-weft-submitted-at-client` для выявления попыток инъекции.
5. **Чтение тела** — content-length или chunked под действием `body_deadline_ms`.
   Жёсткий предел на уровне `max_request_size`. Слишком большие тела возвращают `413`
   (`ConnError.TooLarge`), некорректные фрагменты — `400` (`ConnError.Parse`), а
   таймауты чтения тела — `408` (`ConnError.ReadTimeout`).
6. **Диспетчеризация** в `app.handle(request)` внутри барьера паники `try ... recover`.
   Ошибки обработчика рендерятся через `IntoResponse`; паника обработчика формирует
   общий ответ `500 Internal Server Error` с заголовком `Connection: close`, не
   раскрывая полезную нагрузку паники.
7. **Простановка** `Connection: keep-alive` или `Connection: close` в
   ответе на основе версии HTTP, заголовка запроса `Connection`,
   конфигурации сервера, восстановления после паники и состояния дренирования.
8. **Запись ответа** — сериализация фрейма ответа в `List<Byte>` и отправка
   через `stream.write_frame(out).await`. Ошибки ввода-вывода возвращают
   `Result.Err(ConnError.IoFailed(e))`.
9. **Продолжение или возврат** — внутреннее решение о keep-alive либо продолжает
   цикл к следующему запросу, либо завершает его чисто, возвращая `Result.Ok(())`.

## `ConnError` — типизированные ошибки цикла соединения {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // типизированная ошибка, а не Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // защита от slowloris
    | HandlerError(WeftError);
```

`ConnError` реализует `Display`, `Debug`, `PartialEq` и `Eq`. Эти варианты
никогда не попадают к клиенту в виде байтов на проводе — это внутренние
классификации для журналирования и метрик. Ответ по сети был
уже записан (или не мог быть записан) к моменту всплытия ошибки.

## Простановка меток времени пребывания {#sojourn-time-stamping}

Метка — это миллисекундная временная отметка, зафиксированная в момент, когда
соединение начинает читать запрос. `CoDelLayer` (`core.net.weft.backpressure`)
читает `x-weft-submitted-at` и вычисляет `now - stamp` как время пребывания
запроса. Когда минимальное время пребывания, наблюдаемое в скользящем окне
`interval_ms` (по умолчанию `100` мс), превышает `target_ms` (по умолчанию `5` мс),
CoDel переходит в режим отбрасывания и отклоняет избыточные запросы с
ошибкой `WeftError.Overloaded`.

Эта метка также полезна для трассировки: длительность от accept до
начала работы обработчика показывает глубину очереди без инструментирования
промежуточных слоёв.

## Кодирование Chunked Transfer Encoding {#chunked-transfer-encoding}

Декодирование входящих фрагментов (chunks) проходит через `ChunkedDecoder` из
`core.net.http_parser`. Декодеру подаются срезы накопленного буфера,
и он выдаёт варианты `ChunkProgress`:

- `ChunkOutput { consumed, data_start, data_len }` для полезной нагрузки каждого
  фрагмента (соединение добавляет `data_len` байт в буфер вывода тела);
- `ChunkEnd { consumed }` после фрагмента нулевой длины и терминатора трейлеров.
  Счётчик включает завершающую пустую строку.
- `ChunkNeedMore`, когда требуется больше байт (соединение читает
  дополнительные данные из потока и подаёт заново);
- `ChunkErr(error)` при нарушении протокола — соединение записывает
  ответ 400 и возвращает `ConnError.Parse(error)`.

Жёсткий предел на общий размер декодированного тела равен `max_request_size`.
Злонамеренный или неисправный клиент не может исчерпать память, передавая
фрагменты бесконечно.

Серверные ответы используют фрейминг с фиксированным content-length; потоковая
передача ответов с chunked-кодированием недоступна.

## Решение о keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Правила:

- Если конфигурация сервера отключает keep-alive или слушатель находится
  в состоянии дренирования, вернуть `false`.
- Для HTTP/1.1: keep-alive **если только** клиент не прислал
  `Connection: close`.
- Для HTTP/1.0: keep-alive **только если** клиент прислал
  `Connection: keep-alive`.
- Для остальных версий: без keep-alive (HTTP/2 / HTTP/3 используют собственное
  мультиплексирование; этот путь не должен достигаться).

Сравнение выполняется быстрым ASCII-сравнением `eq_ignore_case` по заимствованному значению —
без выделения нового `Text` на каждый запрос.

## Распространение отмены {#cancellation-propagation}

Каждое чтение заголовков и тела использует `read_until` с `CancellationToken`
соединения и активным фазовым дедлайном. Схема работы:

1. `accept_loop` клонирует токен уровня слушателя в порождённую
   задачу.
2. `serve_http1` проверяет `token.is_cancelled()` в начале каждой итерации цикла.
3. Внутри `read_until` каждый опрос проверяет `token.throw_if_cancelled()` и
   фазовый дедлайн перед вызовом `poll_transport_read`.
4. Точки `await` обработчика также могут наблюдать тот же токен, когда он
   распространяется через `provide CancellationToken = ...`.

При запросе завершения работы каждое простаивающее или читающее соединение
наблюдает отмену на следующем опросе либо в пределах `idle_deadline_ms` /
`header_deadline_ms`, тогда как активный вызов `write_frame` завершает передачу
ответа, если только транспорт не отказывает и не полузакрыт.

## Известные ограничения {#known-limitations}

- Серверные ответы используют фрейминг с фиксированным `Content-Length`; потоковая передача ответов с chunked-кодированием в `serve_http1` не реализована.
- Конвейеризация запросов HTTP/1.1 (одновременная передача нескольких запросов в одном TCP-потоке) не поддерживается.
- Повышение протокола HTTP (например, до WebSocket) обрабатывается отдельно через `WsServer`, а не на месте внутри `serve_http1`.

## Связанная документация {#related-documentation}

- [Слушатель](./listener)
- [Транспорт](./transport)
- [TLS](../tls/)
