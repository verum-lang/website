---
sidebar_position: 8
title: "З'єднання — конвеєр HTTP/1.1"
description: "Поз'єднаннєвий цикл keep-alive для HTTP/1.1 із декодуванням вхідних чанків, дедлайнами фаз, обмеженням розміру корисного навантаження, узгодженням закриття з'єднання з урахуванням дренування та скасуванням на кожному читанні."
status: partial
status_detail: "core-tests/net/weft/connection проходить в інтерпретаторі, охоплюючи типові значення та клонування ConnectionConfig, а також варіанти ConnError; наскрізне обслуговування HTTP/1.1 та паритет нативного AOT потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/uk/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Поз'єднаннєвий конвеєр HTTP/1.1. Одна породжена задача веде окремий
потік `WeftTransport` (звичайний TCP, TCP з обгорткою TLS або користувацький транспорт)
через цикл keep-alive, доки надходять запити, і завершується, коли клієнт
закриває з'єднання, слухач виконує дренування, спливає дедлайн або спрацьовує
токен скасування.

Джерело: `core/net/weft/connection.vr`.

## Швидкий старт {#quick-start}

Створіть конфігурацію HTTP/1.1 для окремого з’єднання зі стандартними обмеженнями та дедлайнами фаз:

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

## Короткий довідник API {#api-summary}

| Символ | Роль | Ключова поведінка |
|---|---|---|
| `ConnectionConfig` | Обмеження та дедлайни з'єднання | `default()` встановлює макс. запит 1 МіБ, буфер читання 16 КіБ, увімкнений keep-alive, дедлайни 5 с на заголовки / 30 с на тіло / 60 с на простій; `with_pool` і `with_arena_pool` вмикають пуловані слаби/арени. |
| `serve_http1<T, S>(...)` | Цикл конвеєра keep-alive HTTP/1.1 | Перевіряє `CancellationToken` і прапорець `draining` слухача на кожній ітерації, забезпечує дедлайни фаз, проставляє `x-weft-submitted-at` і викликає `Handler`. |
| `ConnError` | Типізований АТД помилок з'єднання | Розрізняє `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), некоректний дротовий синтаксис (`Parse`) і транспортні помилки вводу-виведення; реалізує `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // типово 1 МіБ
    public read_buffer_capacity: Int,       // типово 16 КіБ
    public keep_alive: Bool,                // типово true
    public header_deadline_ms: Int,         // типово 5_000 (0 вимикає)
    public body_deadline_ms: Int,           // типово 30_000 (0 вимикає)
    public idle_deadline_ms: Int,           // типово 60_000 (0 вимикає)
    pool: Maybe<Shared<BufferPool>>,        // приватне; типово Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // приватне; типово Maybe.None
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

`ConnectionConfig` реалізує `Clone`. Перевизначення на рівні застосунку
надходять через `WeftApp.with_connection_config(cfg)` (`ListenerConfig.connection`
є приватним, а `ListenerConfig.with_connection_config` має видимість
`public(in core.net.weft)`). Увімкнення `with_pool` орендує один слот
`BufferHandle` на повідомлення та віддзеркалює вхідні читання в цей фрагмент
пам'яті; увімкнення `with_arena_pool` орендує `ArenaLease` на кожен запит,
арена якого скидається при звільненні.

## `serve_http1` — точка входу конвеєра {#servehttp1-the-pipeline-entry-point}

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

Виконавець володіє обробником протягом усього часу життя з'єднання. Цикл
HTTP/1.1 позичає цей обробник на кожен запит.

Поведінка:

1. **Перевірка токена** на початку кожної ітерації циклу. Якщо скасовано,
   повертається `Result.Err(ConnError.Cancelled)`.
2. **Перевірка дренування** — якщо встановлено прапорець `draining` рівня слухача,
   keep-alive вимикається для наступного повідомлення, тож відповідь
   позначається заголовком `Connection: close`, і цикл завершується після її запису.
3. **Читання запиту** — накопичує байти через `read_until` з активним
   дедлайном фази (`header_deadline_ms` на першому запиті; `idle_deadline_ms`
   до першого байта наступних keep-alive-запитів із перемиканням на
   `header_deadline_ms` після першого байта) та передає їх у `HttpParser` для отримання
   `ParseProgress.Done { consumed, body_len, body_start }` або `ParseProgress.Error`
   (помилки розбору заголовків повертають `ConnError.Parse(e)` напряму без запису
   відповіді `400`). Перевищення `max_request_size` повертає `413` (`ConnError.TooLarge`);
   сплив дедлайну повертає `408` (`ConnError.ReadTimeout`).
4. **Штамп часу перебування** — фіксує `x-weft-submitted-at` (мс), щоб
   шар допуску CoDel міг обчислити час у черзі нижче за потоком.
   Будь-яке значення, надане клієнтом, зберігається як
   `x-weft-submitted-at-client` для виявлення спроб ін'єкції.
5. **Читання тіла** — за `Content-Length` або чанками в межах `body_deadline_ms`.
   Жорстка межа на `max_request_size`. Завеликі тіла повертають `413` (`ConnError.TooLarge`),
   некоректні чанки повертають `400` (`ConnError.Parse`), а тайм-аут тіла повертає
   `408` (`ConnError.ReadTimeout`).
6. **Диспетчеризація** до `app.handle(request)` всередині бар'єра панік `try ... recover`.
   Помилки обробника рендеряться через `IntoResponse`; паніка обробника формує
   загальну відповідь `500 Internal Server Error` із `Connection: close` без відтворення
   вмісту паніки.
7. **Проставлення** `Connection: keep-alive` або `Connection: close` у
   відповіді на основі версії HTTP, заголовка `Connection` запиту,
   конфігурації сервера, відновлення після паніки та стану дренування.
8. **Запис відповіді** — серіалізує фрейм відповіді у `List<Byte>` і надсилає
   його через `stream.write_frame(out).await`. Помилки вводу-виведення повертають
   `Result.Err(ConnError.IoFailed(e))`.
9. **Продовження або повернення** — внутрішнє рішення про keep-alive або
   продовжує цикл до наступного запиту, або чисто завершується з `Result.Ok(())`.

## `ConnError` — типізовані помилки циклу з'єднання {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // типізована помилка, а не Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // захист від slowloris
    | HandlerError(WeftError);
```

`ConnError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`. Ці варіанти
ніколи не потрапляють до клієнта у вигляді дротових байтів — це внутрішні
класифікації для журналювання та метрик. Дротову відповідь уже
було записано (або не вдалося записати) на момент, коли помилка
спливає нагору.

## Фіксація часу перебування {#sojourn-time-stamping}

Штамп — це мілісекундна мітка часу, зафіксована в мить, коли з'єднання починає читати запит. `CoDelLayer` (`core.net.weft.backpressure`) зчитує `x-weft-submitted-at` та обчислює `now - stamp` як час перебування запиту в черзі. Коли мінімальний час перебування, зафіксований за ковзне вікно `interval_ms` (типово `100` мс), перевищує `target_ms` (типово `5` мс), CoDel переходить у режим скидання та відхиляє надлишкові запити з `WeftError.Overloaded`.

Цей штамп також корисний для трасування: тривалість від accept до початку роботи обробника дає глибину черги без інструментування проміжних шарів.

## Чанкове кодування передачі {#chunked-transfer-encoding}

Декодування вхідних чанків проходить через `ChunkedDecoder` із
`core.net.http_parser`. Декодеру передаються зрізи накопиченого буфера,
і він видає варіанти `ChunkProgress`:

- `ChunkOutput { consumed, data_start, data_len }` для корисного навантаження кожного чанка
  (з'єднання додає `data_len` байтів до вихідного буфера
  тіла);
- `ChunkEnd { consumed }` після чанка нульової довжини та завершувача трейлерів.
  Підрахунок охоплює фінальний порожній рядок.
- `ChunkNeedMore`, коли потрібно більше байтів (з'єднання зчитує
  більше з потоку та подає знову);
- `ChunkErr(error)` у разі порушення протоколу — з'єднання записує
  відповідь 400 і повертає `ConnError.Parse(error)`.

Жорсткою верхньою межею загального декодованого розміру тіла є `max_request_size`.
Зловмисний або некоректний клієнт не зможе вичерпати пам'ять, безкінечно передаючи чанки.

Серверні відповіді використовують фреймування з фіксованим `Content-Length`; потокове чанкове передавання відповідей недоступне.

## Рішення про keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Правила:

- Якщо конфігурація сервера вимикає keep-alive або слухач перебуває в
  дренуванні, повертається `false`.
- Для HTTP/1.1: keep-alive **завжди, крім** випадку, коли клієнт надіслав
  `Connection: close`.
- Для HTTP/1.0: keep-alive **лише якщо** клієнт надіслав
  `Connection: keep-alive`.
- Для інших версій: без keep-alive (HTTP/2 / HTTP/3 використовують власне
  мультиплексування; цей шлях не повинен досягатися).

Порівняння виконується швидким для ASCII `eq_ignore_case` на позиченому значенні —
без нового виділення `Text` на кожен запит.

## Поширення скасування {#cancellation-propagation}

Кожне читання заголовків і тіла використовує `read_until` із токеном
`CancellationToken` з'єднання та активним дедлайном фази. Потік виконання:

1. `accept_loop` клонує токен рівня слухача в породжену
   задачу.
2. `serve_http1` перевіряє `token.is_cancelled()` на початку кожної ітерації циклу.
3. Усередині `read_until` кожне опитування перевіряє `token.throw_if_cancelled()` і
   дедлайн фази перед викликом `poll_transport_read`.
4. Точки `await` обробника також можуть спостерігати той самий токен, коли його
   поширено через `provide CancellationToken = ...`.

Коли надходить запит на завершення роботи, кожне неактивне з'єднання або з'єднання
в процесі читання фіксує скасування під час наступного опитування або в межах
`idle_deadline_ms` / `header_deadline_ms`, тоді як активний `write_frame` завершує
передавання відповіді, якщо транспорт не зазнає збою й не буде напівзакритий.

## Відомі обмеження {#known-limitations}

- Серверні відповіді використовують фреймування з фіксованим `Content-Length`; потокове передавання відповідей чанками в `serve_http1` не реалізовано.
- Конвеєризація HTTP/1.1-запитів (кілька запитів одночасно в обробці на одному TCP-потоці) не підтримується.
- Оновлення протоколу HTTP (наприклад, до WebSocket) обробляються окремо за допомогою `WsServer`, а не шляхом оновлення з'єднання на місці із `serve_http1`.

## Пов'язана документація {#related-documentation}

- [Слухач](./listener)
- [Транспорт](./transport)
- [TLS](../tls/)
