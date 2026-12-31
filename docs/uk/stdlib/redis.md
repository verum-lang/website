---
sidebar_position: 22
title: redis
description: "Багатоцільовий клієнт Redis на Кільці 5 — кодек RESP2/RESP3, пулований TCP-клієнт із плинними будівельниками RedisConfig, 46 типізованих команд, Streams, публікація Pub/Sub, транзакції MULTI/EXEC та Lua-скриптинг."
status: partial
status_detail: "Дротове кодування та декодування RESP2/RESP3 для всіх 16 варіантів RespValue, а також типи PubSubMessage, StreamEntry і TxResult покриті в інтерпретаторі у core-tests/redis/{protocol,codec,pubsub,stream,transaction}; інтеграція з живим TCP-сервером і паритет нативного AOT залишаються у відстеженні."
locale: "uk"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/uk/docs/stdlib/redis"
---

# `core.redis` — Багатоцільовий клієнт Redis {#core-redis-multi-purpose-redis-client}

`core.redis` — це багатоцільовий клієнт Redis на **Кільці 5 (`domain`)**, що
спілкується за протоколом RESP3 (з автоматичним відкотом до RESP2) поверх
TCP (`core.net.tcp`). Він поєднує обмежений семафором пул з'єднань із
типізованими обгортками для рядків, ключів/TTL, списків, хешів, множин,
упорядкованих множин, потоків (Streams), публікації Pub/Sub, конвеєрних
транзакцій `MULTI`/`EXEC` та серверного Lua-скриптингу.

## Вибір API Redis {#choosing-a-redis-api}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Незалежне від бекенда кешування ключ/значення з TTL і лічильниками | [`core.cache`](/uk/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Налаштування пулованого TCP, `HELLO 3` / відкіт до RESP2, сирі виклики `exec` / `exec_bytes` і конвеєрні пакети | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Типізовані рядки, ключі/TTL, списки, хеші, множини, упорядковані множини й адміністрування сервера (46 обгорток) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan` тощо | `core.redis.commands` |
| Журнали подій лише з додаванням (append-only), групи споживачів і підтвердження | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Атомарні блоки `MULTI`/`EXEC`, публікація Pub/Sub або серверні Lua-скрипти | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Пряме дротове кадрування й декодування RESP2/RESP3 без живого сокета | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Швидкий старт {#quick-start}

### Чиста конфігурація клієнта та кодувальник RESP3 (виконується без сервера) {#pure-redis-config-and-resp3}

```verum
mount core.redis.{redis_config_default};
mount core.redis.protocol.{RespValue, encode};

fn main() {
    let cfg = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(2)
        .with_pool_size(16)
        .with_client_name("orders-worker");
    assert_eq(*cfg.address(), "127.0.0.1:6379");

    let wire = encode(&RespValue.SimpleString("PONG"));
    assert_eq(wire.len(), 7);
    print(f"redis ok: addr={cfg.address()}, pong={wire.len()}B\n");
}
```

### Асинхронний лічильник і конвеєр через живий сервер Redis {#async-counter-and-pipeline}

```verum
mount core.redis.{
    RedisConfig, RedisError, connect, exec_pipeline, redis_config_default,
};
mount core.redis.commands as cmd;

async fn counter_and_pipeline() -> Result<Int, RedisError> {
    let cfg: RedisConfig = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(0)
        .with_pool_size(16)
        .with_client_name("orders-worker");

    let client = connect(cfg).await?;
    cmd.ping(&client).await?;

    cmd.set_ex(&client, &"session:1", "ready".as_bytes(), 60).await?;
    let val = cmd.get_text(&client, &"session:1").await?;
    assert_eq(val, Maybe.Some("ready"));

    // Надсилаємо кілька команд за один оберт мережею на з'єднанні з пулу.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Структура модулів {#module-layout}

| Модуль | Вміст |
| --- | --- |
| `core.redis` | Кореневі реекспорти: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | Дротовий кодек RESP2/RESP3: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Пулований TCP-клієнт, `RedisConfig` + плинні будівельники, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 типізованих `async`-обгорток команд для рядків, ключів/TTL, списків, хешів, множин, упорядкованих множин та адміністрування сервера. |
| `core.redis.stream` | `StreamEntry` (з аксесорами `id()` / `fields()`), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | АТД `PubSubMessage` і `publish`. |
| `core.redis.transaction` | `TxResult` та `run_simple` (повторно експортована в корені як `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Конфігурація клієнта та пул з'єднань {#client-configuration-and-connection-pool}

`RedisConfig` зберігає всі поля приватними й виводить `Clone` та `Debug`. Починайте з
`redis_config_default()` (підключення до `127.0.0.1:6379`, база даних `0`,
`pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`,
`tls = false`, `cluster_mode = false`, `max_redirects = 6`) та ланцюжково викликайте
плинні будівельники `with_*`:

| Будівельник / Метод | Сигнатура | Примітки |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Канонічна типова конфігурація для одного вузла. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Задає кінцеву точку `"host:port"`. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Необов'язкове ім'я користувача ACL Redis 6+. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Необов'язковий пароль `AUTH`. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | Логічна БД, що обирається через `SELECT` після рукостискання. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Максимальна кількість одночасних команд/конвеєрів (дозволи семафора). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Таймаут читання і запису на сокет у мілісекундах. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Бюджет таймауту встановлення TCP-з'єднання в мілісекундах. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Наразі відхиляється з `RedisError.Network` ще до відкриття сокета (транспорт TLS іще не підключено). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Виводить відповіді `MOVED` / `ASK` назовні як `RedisError.Backend` для обробки викликачем. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Ім'я клієнта, що надсилається з `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Позичає налаштований рядок `"host:port"`. |

### Підключення та низькорівневе виконання {#connecting-and-low-level-execution}

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Відкриває початкове TCP-з'єднання, узгоджує `HELLO 3` (із відкотом до `AUTH` RESP2, якщо `HELLO` невідома), обирає ненульову `db` та ініціалізує LIFO-пул. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Розбирає `redis://[user[:pass]@]host:port[/db]` (`db` в `0..=15`). `rediss://` встановлює `tls = true` і завершується з `RedisError.Network` до підключення. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Виконує одну команду з текстовими аргументами на з'єднанні з пулу. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Виконує одну бінарно-безпечну команду. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Записує всі `commands` і зчитує всі відповіді по порядку на одному з'єднанні з пулу. |

Кожен виклик `exec`, `exec_bytes` або `exec_pipeline` отримує один дозвіл семафора
на весь цикл запит–відповідь; у разі збою сокетного введення-виведення або
декодування з'єднання відкидається замість повернення до пулу, а його дозвіл звільняється.

### `RedisError` {#rediserror}

`RedisError` реалізує `Display`, `Debug`, `Clone`, `PartialEq` і `Eq`: `NotFound(Text)`, `Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`, `TypeMismatch { public expected: Text, public found: Text }`, `RedirectLoop { public hops: Int }` і `Backend(Text)`.

## Типізовані команди (`core.redis.commands`) {#typed-commands-core-redis-commands}

Усі 46 функцій команд у `core.redis.commands` є `pub async fn`, приймають `client: &RedisClient` як перший параметр і повертають `Result<T, RedisError>`. Бінарно-безпечні мутації приймають `&[Byte]`, `&[List<Byte>]` або `&[(Text, List<Byte>)]` (для `mset`) і маршрутизуються через `exec_bytes`.

### Рядки (16 функцій) {#strings-16-functions}

| Функція | Параметри (після `client`) | Тип повернення `T` |
| --- | --- | --- |
| `get` | `key: &Text` | `Maybe<List<Byte>>` |
| `get_text` | `key: &Text` | `Maybe<Text>` |
| `set` | `key: &Text, value: &[Byte]` | `()` |
| `set_ex` | `key: &Text, value: &[Byte], ttl_seconds: Int` | `()` |
| `set_px` | `key: &Text, value: &[Byte], ttl_ms: Int` | `()` |
| `set_nx` | `key: &Text, value: &[Byte]` | `Bool` |
| `del` | `keys: &[Text]` | `Int` |
| `exists` | `keys: &[Text]` | `Int` |
| `incr` | `key: &Text` | `Int` |
| `incr_by` | `key: &Text, delta: Int` | `Int` |
| `decr` | `key: &Text` | `Int` |
| `append` | `key: &Text, value: &[Byte]` | `Int` |
| `strlen` | `key: &Text` | `Int` |
| `mget` | `keys: &[Text]` | `List<Maybe<List<Byte>>>` |
| `mset` | `pairs: &[(Text, List<Byte>)]` | `()` |
| `getdel` | `key: &Text` | `Maybe<List<Byte>>` |

### Ключі та TTL (9 функцій) {#keys-and-ttl-9-functions}

| Функція | Параметри (після `client`) | Тип повернення `T` |
| --- | --- | --- |
| `expire` | `key: &Text, seconds: Int` | `Bool` |
| `pexpire` | `key: &Text, millis: Int` | `Bool` |
| `persist` | `key: &Text` | `Bool` |
| `ttl` | `key: &Text` | `Int` |
| `pttl` | `key: &Text` | `Int` |
| `type_of` | `key: &Text` | `Text` |
| `rename` | `src: &Text, dst: &Text` | `()` |
| `unlink` | `keys: &[Text]` | `Int` |
| `scan` | `cursor: Int, match_pattern: Maybe<&Text>, count: Maybe<Int>` | `(Int, List<Text>)` |

### Списки (6 функцій) {#lists-6-functions}

| Функція | Параметри (після `client`) | Тип повернення `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Хеші (5 функцій) {#hashes-5-functions}

| Функція | Параметри (після `client`) | Тип повернення `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Множини (4 функції) {#sets-4-functions}

| Функція | Параметри (після `client`) | Тип повернення `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Упорядковані множини (3 функції) {#sorted-sets-3-functions}

| Функція | Параметри (після `client`) | Тип повернення `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Сервер та адміністрування (3 функції) {#server-and-admin-3-functions}

| Функція | Параметри (після `client`) | Тип повернення `T` |
| --- | --- | --- |
| `ping` | *(немає)* | `()` |
| `flushdb` | *(немає)* | `()` |
| `dbsize` | *(немає)* | `Int` |

## Redis Streams (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` виводить `Eq`, `Clone` і `Debug`, оголошує публічні поля `id: Text` і `fields: List<(Text, List<Byte>)>`, а також надає аксесори лише для читання:

- `entry.id(&self) -> &Text` — призначений сервером ідентифікатор потоку (наприклад, `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — пари поле/значення в порядку вставлення.

| Функція | Точна сигнатура | Опис |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Додає запис; передайте `id = &"*"`, щоб ідентифікатор призначив сервер. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Зчитує історичні записи між `start` і `end` (наприклад, від `"-"` до `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Читає одну або кілька пар `(stream_name, last_id)`; повертає порожній список при таймауті або відповіді nil. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Створює групу споживачів, за потреби створюючи й потік (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Споживає записи `(stream_name, id_or_">")` як `consumer` у групі `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Підтверджує опрацьовані ідентифікатори записів; повертає кількість підтверджених. |

### Приклад групи споживачів Streams {#streams-consumer-group-example}

```verum
mount core.redis.{
    RedisClient, RedisError, xack, xadd, xgroup_create, xreadgroup,
};

async fn process_one_event(client: &RedisClient) -> Result<(), RedisError> {
    xgroup_create(client, &"events", &"workers", &"0", true).await?;

    let fields: List<(Text, List<Byte>)> = [
        ("kind", "order.created".as_bytes().to_list()),
        ("order_id", "42".as_bytes().to_list()),
    ];
    let _msg_id = xadd(client, &"events", &"*", fields.as_slice()).await?;

    let streams: List<(Text, Text)> = [("events", ">")];
    let batches = xreadgroup(
        client, &"workers", &"worker-1", streams.as_slice(),
        Maybe.Some(10), Maybe.Some(1000),
    ).await?;

    let mut ack_ids: List<Text> = List.new();
    for (_stream, entries) in batches.iter() {
        for entry in entries.iter() {
            assert(!entry.fields().is_empty());
            ack_ids.push(entry.id().clone());
        }
    }
    let _ = xack(client, &"events", &"workers", ack_ids.as_slice()).await?;
    Result.Ok(())
}
```

## Pub/Sub (`core.redis.pubsub`) {#pub-sub-core-redis-pubsub}

`core.redis.pubsub` визначає суму типів `PubSubMessage` і функцію `publish`:

```verum
@derive(Eq, Clone, Debug)
public type PubSubMessage is
    | Message { public channel: Text, public payload: List<Byte> }
    | PMessage { public pattern: Text, public channel: Text, public payload: List<Byte> }
    | Subscribed { public channel: Text, public total_subscriptions: Int }
    | Unsubscribed { public channel: Text, public total_subscriptions: Int }
    | PSubscribed { public pattern: Text, public total_subscriptions: Int }
    | PUnsubscribed { public pattern: Text, public total_subscriptions: Int };

pub async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

`publish` надсилає бінарно-безпечну команду `PUBLISH` і повертає кількість підписників, які отримали повідомлення.

:::warning{title="Лише публікація — циклу підписника немає"}
`core.redis.pubsub` наразі відкриває лише `publish` і тип `PubSubMessage`. Цикл `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` на виділеному з'єднанні не реалізовано, а пулований `RedisClient` пропускає позасмугові кадри `RespValue.Push(_)` під час звичайних читань запит/відповідь.
:::

## Транзакції (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — повторно експортована з `core.redis` як **`transaction_run`** — надсилає необов'язковий `WATCH`, `MULTI`, усі поставлені в чергу команди та `EXEC` як один конвеєрний пакет на одному з'єднанні з пулу:

```verum
@derive(Clone, Debug)
public type TxResult is
    | Committed(List<RespValue>)
    | Aborted;

pub async fn run_simple(
    client:      &RedisClient,
    watch_keys:  &[Text],
    queued_cmds: &List<List<Text>>,
) -> Result<TxResult, RedisError>;
```

`TxResult` реалізує `Clone`, `Debug`, `PartialEq` і `Eq`. Оскільки `run_simple` об'єднує `WATCH`, `MULTI`, команди та `EXEC` в один конвеєр, вона не дає змоги читати проміжні значення між `WATCH` і `MULTI`. Для інтерактивних циклів порівняння-й-обміну (CAS) використовуйте Lua-скриптинг (`eval` / `evalsha`), щоб забезпечити атомарність за один оберт мережею.

## Lua-скриптинг (`core.redis.script`) {#lua-scripting-core-redis-script}

Усі п'ять допоміжних функцій є `async` і повторно експортуються в `core.redis`:

| Функція | Точна сигнатура | Опис |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Завантажує Lua-скрипт у кеш сервера та повертає його шістнадцятковий дайджест SHA-1. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Виконує `source` на боці сервера з `KEYS` і бінарно-безпечними `ARGV`. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Виконує раніше завантажений скрипт за дайджестом SHA-1. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Перевіряє, чи кешовано `sha` на сервері. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Очищує серверний кеш скриптів. |

## Дротовий кодек RESP2 / RESP3 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` моделює всі 16 форм кадрів RESP2/RESP3 як `RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`, `Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`, `NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`, `BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`, `VerbatimString { public format: Text, public content: Text }`, `MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`, `Push(List<RespValue>)` і `Nil_`.

`Error_` та `Nil_` мають кінцеве підкреслення, щоб уникнути конфліктів із прелюдією. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`) та `Nil_` (`_\r\n`) залишаються відмінними від порожніх `BulkString` / `Array`.

- **Кодування:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Декодування:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` виводить `Clone` і `Debug`), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>` і `Cursor.remaining_bytes(&self) -> List<Byte>`. Обмежує глибину вкладення значенням 64, а bulk-рядки — 512 МіБ.
- **`RespError` (8 варіантів, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Статус {#status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) та [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — повні цикли кодування/декодування всіх 16 варіантів RESP2/RESP3, кодування команд, конвеєрний `Cursor` та `RespError` покриті в інтерпретаторі. |
| `client.vr` | **undocumented** | TCP-транспорт, рукостискання RESP3/RESP2, обмежений семафором LIFO-пул з'єднань та конвеєризація. |
| `commands.vr` | **undocumented** | 46 типізованих обгорток команд для рядків, ключів, списків, хешів, множин, упорядкованих множин та адміністрування сервера. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — варіанти `PubSubMessage` та поверхня `publish` покриті в інтерпретаторі. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` та поверхня конвеєрної `run_simple` (`transaction_run`) покриті в інтерпретаторі. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — аксесори `StreamEntry` та поверхня команд потоків покриті в інтерпретаторі. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` та `script_flush`. |

## Див. також {#see-also}

- [`core.cache`](/uk/docs/stdlib/cache) — абстракція `CacheBackend` та `RedisCacheAdapter`.
- [`core.net`](/uk/docs/stdlib/net) — транспорт `TcpStream`, що лежить в основі `RedisClient`.
- [`core.sync`](/uk/docs/stdlib/sync) — примітиви `RwLock` і `Semaphore`, що забезпечують пул з'єднань.
- [`core.async`](/uk/docs/stdlib/async) — асинхронна модель середовища виконання.
