---
sidebar_position: 22
title: redis
description: "Многоцелевой клиент Redis в Кольце 5 — кодек RESP2/RESP3, пулированный TCP-клиент с текучими строителями RedisConfig, 46 типизированных команд, Streams, публикация Pub/Sub, транзакции MULTI/EXEC и скрипты Lua."
status: partial
status_detail: "Сетевое кодирование и декодирование RESP2/RESP3 для всех 16 вариантов RespValue, а также типы PubSubMessage, StreamEntry и TxResult покрыты в интерпретаторе в core-tests/redis/{protocol,codec,pubsub,stream,transaction}; интеграция с живым TCP-сервером и паритет нативного AOT остаются в работе."
locale: "ru"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/ru/docs/stdlib/redis"
---

# `core.redis` — многоцелевой клиент Redis {#core-redis-multi-purpose-redis-client}

`core.redis` — это многоцелевой клиент Redis в **Кольце 5 (`domain`)**, общающийся по протоколу RESP3 (с автоматическим откатом на RESP2) поверх TCP (`core.net.tcp`). Он объединяет пул соединений, ограниченный семафором, с типизированными обёртками для строк, ключей/TTL, списков, хешей, множеств, сортированных множеств, потоков (Streams), публикации Pub/Sub, конвейерных транзакций `MULTI`/`EXEC` и серверных скриптов на Lua.

## Выбор API Redis {#choosing-a-redis-api}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Независимое от бэкенда кэширование ключ-значение с TTL и счётчиками | [`core.cache`](/ru/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Настройка пула TCP-соединений, `HELLO 3` / откат на RESP2, сырые вызовы `exec` / `exec_bytes` и конвейерные пакеты | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Типизированные строки, ключи/TTL, списки, хеши, множества, сортированные множества и администрирование сервера (46 обёрток) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan` и др. | `core.redis.commands` |
| Журналы событий с добавлением в конец (append-only), группы потребителей и подтверждения доставки | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Атомарные блоки `MULTI`/`EXEC`, публикация Pub/Sub или серверные Lua-скрипты | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Прямое проводное фреймирование и декодирование RESP2/RESP3 без живого сокета | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Быстрый старт {#quick-start}

### Чистая конфигурация клиента и кодировщик RESP3 (выполняется без сервера) {#pure-redis-config-and-resp3}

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

### Асинхронный счётчик и конвейер поверх живого сервера Redis {#async-counter-and-pipeline}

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

    // Отправка нескольких команд за один сетевой цикл на соединении из пула.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Структура модулей {#module-layout}

| Модуль | Содержимое |
| --- | --- |
| `core.redis` | Корневые реэкспорты: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | Сетевой кодек RESP2/RESP3: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Пулированный TCP-клиент, `RedisConfig` + текучие строители, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 типизированных `async`-обёрток команд для строк, ключей/TTL, списков, хешей, множеств, сортированных множеств и администрирования сервера. |
| `core.redis.stream` | `StreamEntry` (с методами доступа `id()` / `fields()`), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | АТД `PubSubMessage` и функция `publish`. |
| `core.redis.transaction` | `TxResult` и `run_simple` (реэкспортируется в корне как `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Конфигурация клиента и пул соединений {#client-configuration-and-connection-pool}

`RedisConfig` хранит все поля приватными и выводит `Clone` и `Debug`. Начинайте с `redis_config_default()` (подключение к `127.0.0.1:6379`, база данных `0`, `pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`, `max_redirects = 6`) и вызывайте цепочку текучих строителей `with_*`:

| Строитель / Метод | Сигнатура | Примечания |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Каноническая конфигурация по умолчанию для одного узла. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Задать конечную точку `"host:port"`. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Опциональное имя пользователя ACL Redis 6+. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Опциональный пароль `AUTH`. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | Логическая БД, выбираемая через `SELECT` после рукопожатия. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Максимум одновременных команд/конвейеров (разрешения семафора). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Таймаут чтения и записи на сокет в миллисекундах. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Бюджет таймаута TCP-подключения в миллисекундах. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | В настоящее время отклоняется с `RedisError.Network` до открытия сокета (транспорт TLS ещё не подключён). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Возвращать ответы `MOVED` / `ASK` как `RedisError.Backend` для обработки вызывающей стороной. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Имя клиента, отправляемое с `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Заимствовать настроенную строку `"host:port"`. |

### Подключение и низкоуровневое выполнение {#connecting-and-low-level-execution}

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Открывает начальное TCP-соединение, согласует `HELLO 3` (с откатом к RESP2 `AUTH`, если `HELLO` неизвестна), выбирает ненулевую БД `db` и инициализирует LIFO-пул. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Разбирает `redis://[user[:pass]@]host:port[/db]` (`db` в `0..=15`). `rediss://` устанавливает `tls = true` и завершается ошибкой `RedisError.Network` до подключения. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Выполнить одну команду с текстовыми аргументами на соединении из пула. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Бинарно-безопасное выполнение одной команды. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Записать все `commands` и прочитать все ответы по порядку на одном соединении из пула. |

Каждый вызов `exec`, `exec_bytes` или `exec_pipeline` получает одно разрешение семафора на весь цикл «запрос-ответ»; при ошибке ввода-вывода сокета или декодирования соединение отбрасывается вместо возврата в пул, а его разрешение освобождается.

### `RedisError` {#rediserror}

`RedisError` реализует `Display`, `Debug`, `Clone`, `PartialEq` и `Eq`: `NotFound(Text)`, `Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`, `TypeMismatch { public expected: Text, public found: Text }`, `RedirectLoop { public hops: Int }` и `Backend(Text)`.

## Типизированные команды (`core.redis.commands`) {#typed-commands-core-redis-commands}

Все 46 функций команд в `core.redis.commands` являются `pub async fn`, принимающими `client: &RedisClient` первым параметром и возвращающими `Result<T, RedisError>`. Бинарно-безопасные мутации принимают `&[Byte]`, `&[List<Byte>]` или `&[(Text, List<Byte>)]` (для `mset`) и маршрутизируются через `exec_bytes`.

### Строки (16 функций) {#strings-16-functions}

| Функция | Параметры (после `client`) | Возвращаемое `T` |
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

### Ключи и TTL (9 функций) {#keys-and-ttl-9-functions}

| Функция | Параметры (после `client`) | Возвращаемое `T` |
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

### Списки (6 функций) {#lists-6-functions}

| Функция | Параметры (после `client`) | Возвращаемое `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Хеши (5 функций) {#hashes-5-functions}

| Функция | Параметры (после `client`) | Возвращаемое `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Множества (4 функции) {#sets-4-functions}

| Функция | Параметры (после `client`) | Возвращаемое `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Сортированные множества (3 функции) {#sorted-sets-3-functions}

| Функция | Параметры (после `client`) | Возвращаемое `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Сервер и администрирование (3 функции) {#server-and-admin-3-functions}

| Функция | Параметры (после `client`) | Возвращаемое `T` |
| --- | --- | --- |
| `ping` | *(нет)* | `()` |
| `flushdb` | *(нет)* | `()` |
| `dbsize` | *(нет)* | `Int` |

## Потоки Redis Streams (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` выводит `Eq`, `Clone` и `Debug`, объявляет публичные поля `id: Text` и `fields: List<(Text, List<Byte>)>`, а также предоставляет методы доступа только для чтения:

- `entry.id(&self) -> &Text` — идентификатор потока, назначенный сервером (например, `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — пары поле/значение в порядке вставки.

| Функция | Точная сигнатура | Описание |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Добавить запись; передавайте `id = &"*"` для автогенерации идентификатора сервером. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Прочитать исторические записи между `start` и `end` (например, от `"-"` до `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Прочитать одну или несколько пар `(stream_name, last_id)`; возвращает пустой список при таймауте или ответе nil. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Создать группу потребителей, при необходимости создавая сам поток (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Потребить записи `(stream_name, id_or_">")` от имени `consumer` в группе `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Подтвердить обработанные идентификаторы записей; возвращает число подтверждённых записей. |

### Пример группы потребителей Streams {#streams-consumer-group-example}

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

`core.redis.pubsub` определяет тип-сумму `PubSubMessage` и функцию `publish`:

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

`publish` отправляет бинарно-безопасную команду `PUBLISH` и возвращает число подписчиков, получивших сообщение.

:::warning{title="Только публикация — цикла подписчика нет"}
`core.redis.pubsub` в настоящее время предоставляет только `publish` и тип `PubSubMessage`. Выделенный цикл `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` на отдельном соединении не реализован, а пулированный `RedisClient` пропускает внеполосные кадры `RespValue.Push(_)` во время обычных чтений запрос-ответ.
:::

## Транзакции (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — реэкспортируемая из `core.redis` как **`transaction_run`** — отправляет опциональный `WATCH`, `MULTI`, все поставленные в очередь команды и `EXEC` одним конвейерным пакетом на одном соединении из пула:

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

`TxResult` реализует `Clone`, `Debug`, `PartialEq` и `Eq`. Поскольку `run_simple` отправляет `WATCH`, `MULTI`, команды и `EXEC` в одном конвейере, она не позволяет читать промежуточные значения между `WATCH` и `MULTI`. Для интерактивных циклов compare-and-swap используйте Lua-скрипты (`eval` / `evalsha`), обеспечивающие атомарность за один сетевой цикл.

## Скрипты Lua (`core.redis.script`) {#lua-scripting-core-redis-script}

Все пять вспомогательных функций являются `async` и реэкспортируются в `core.redis`:

| Функция | Точная сигнатура | Описание |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Загрузить Lua-скрипт в кэш сервера и вернуть его шестнадцатеричный дайджест SHA-1. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Выполнить `source` на стороне сервера с ключами `KEYS` и бинарно-безопасными аргументами `ARGV`. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Выполнить ранее загруженный скрипт по дайджесту SHA-1. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Проверить, закэширован ли `sha` на сервере. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Очистить серверный кэш скриптов. |

## Сетевой кодек RESP2 / RESP3 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` моделирует все 16 форм кадров RESP2/RESP3 в виде `RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`, `Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`, `NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`, `BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`, `VerbatimString { public format: Text, public content: Text }`, `MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`, `Push(List<RespValue>)` и `Nil_`.

`Error_` и `Nil_` имеют завершающее подчёркивание, чтобы избежать конфликтов с прелюдией. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`) и `Nil_` (`_\r\n`) остаются отдельными от пустых `BulkString` / `Array`.

- **Кодирование:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Декодирование:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` выводит `Clone` и `Debug`), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>` и `Cursor.remaining_bytes(&self) -> List<Byte>`. Глубина вложенности ограничена 64 уровнями, а bulk-строки — 512 МиБ.
- **`RespError` (8 вариантов, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) и [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — полные циклы кодирования/декодирования всех 16 вариантов RESP2/RESP3, кодирование команд, конвейерный `Cursor` и `RespError` покрыты в интерпретаторе. |
| `client.vr` | **undocumented** | Транспорт TCP, рукопожатие RESP3/RESP2, ограниченный семафором LIFO-пул соединений и конвейеризация. |
| `commands.vr` | **undocumented** | 46 типизированных обёрток команд для строк, ключей, списков, хешей, множеств, сортированных множеств и администрирования сервера. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — варианты `PubSubMessage` и поверхность `publish` покрыты в интерпретаторе. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` и поверхность конвейерного `run_simple` (`transaction_run`) покрыты в интерпретаторе. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — методы доступа `StreamEntry` и поверхность команд потоков покрыты в интерпретаторе. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` и `script_flush`. |

## См. также {#see-also}

- [`core.cache`](/ru/docs/stdlib/cache) — абстракция `CacheBackend` и `RedisCacheAdapter`.
- [`core.net`](/ru/docs/stdlib/net) — транспорт `TcpStream`, лежащий в основе `RedisClient`.
- [`core.sync`](/ru/docs/stdlib/sync) — примитивы `RwLock` и `Semaphore`, обеспечивающие работу пула соединений.
- [`core.async`](/ru/docs/stdlib/async) — асинхронная модель среды выполнения.
