---
sidebar_position: 22
title: redis
description: "Многоцелевая подсистема Redis — клиент RESP3 + команды + pub/sub + потоки + транзакции + скрипты."
status: regression-only
locale: "ru"
canonicalId: "stdlib/redis"
canonicalSha256: "e24d01a0244f8c76"
slug: "/ru/docs/stdlib/redis"
---

# `core.redis` — Многоцелевая подсистема Redis {#core-redis-multi-purpose-redis-subsystem}

Клиент Redis отправляет команды RESP2 и RESP3 поверх TCP. Стандартная
библиотека предоставляет вспомогательные функции команд для кэшей, pub/sub, потоков, транзакций
и скриптов.

## Архитектурная композиция {#architectural-composition}

Протокольный модуль кодирует команды и декодирует ответы. Клиент использует
семафор для ограничения одновременных запросов и пул неактивных TCP-соединений.
Каждая команда или конвейер (pipeline) удерживает одно разрешение вплоть до финального ответа. Ошибка
чтения, записи в сокет или декодирования отбрасывает соединение и освобождает его разрешение.
Следующий запрос может открыть новое соединение.

**Компонуется поверх** нижележащих подсистем stdlib:

| Зависимость | Что предоставляет |
|---|---|
| `core.net.tcp` | Транспорт |
| `core.async` | Конкурентность |
| `core.sync.{rwlock, semaphore}` | Примитивы пула |

Ноль новых низкоуровневых примитивов — каждый протокольный аспект делегируется
канонической подсистеме.

## Структура {#layout}

| Файл | Содержимое |
|---|---|
| `protocol.vr` | Фрейминг RESP2 / RESP3 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Типизированные обёртки над основным набором команд |
| `pubsub.vr` | `PubSubMessage`, `publish` + циклы подписчика |
| `transaction.vr` | `TxResult`, транзакционные скрипты MULTI/EXEC |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## Модель протокола RESP {#resp-protocol-model}

```verum
// RESP3, а не RESP2: шестнадцать ветвей, и пустое значение (null) — это отдельный вариант,
// а не `Maybe` внутри полезной нагрузки.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (завершающий _)
    | Integer(Int)                        // ":42"
    | BulkString(List<Byte>)              // "$N\r\n..."
    | NullBulk                            // "$-1"
    | NullArray                           // "*-1"
    | Array(List<RespValue>)              // "*N\r\n..."
    | Boolean(Bool)                       // "#t" / "#f"
    | Double(Float)                       // ","
    | BigNumber(Text)                     // "("
    | BulkError { code: Text, message: Text }
    | VerbatimString { format: Text, content: Text }
    | MapValue(List<(RespValue, RespValue)>)
    | SetValue(List<RespValue>)
    | Push(List<RespValue>)               // внеполосный, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // несёт ошибочный байт
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` реализует `PartialEq`. Два ответа считаются равными, когда совпадают их варианты и равны их полезные нагрузки. Массивы, множества и отображения сравнивают хранимые элементы по порядку. `Double` со значением NaN не равен сам себе, включая вложенные ответы.

Два имени имеют завершающее подчёркивание — `Error_` и `Nil_` — потому что
голые формы конфликтуют с прелюдией.

Пустое значение представлено вариантом, а не `Maybe` внутри нагрузки: `NullBulk` и
`NullArray` отличаются от пустых `BulkString` или `Array` — это
различие, которое делает сам Redis и которое `Maybe<List<Byte>>` сплющил бы.

Каждая ошибка разбора называет то, что увидела. `InvalidPrefix` несёт байт,
`TooDeep` и `TooLarge` несут как значение, так и предел — поэтому
вызывающая сторона сообщает о сбое без повторного чтения фрейма. Здесь нет
общей заглушки `InvalidFrame` и нет `IntegerOverflow`.

Декодер безопасен для двоичных данных: `BulkString` хранит `List<Byte>` и
побайтово сохраняет не-UTF8 нагрузки. Преобразование в UTF-8 происходит на
границе команд верхнего уровня.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", одно поле
    username:           Maybe<Text>,
    password:           Maybe<Text>,
    db:                 Int { >= 0, <= 15 },
    pool_size:          Int { >= 1, <= 1024 },
    command_timeout_ms: Int { >= 1 },
    connect_timeout_ms: Int { >= 1 },
    tls:                Bool,
    cluster_mode:       Bool,
    max_redirects:      Int { >= 1, <= 32 },
    client_name:        Maybe<Text>,
};

public async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError> using [Logger];
public async fn connect_url(url: &Text) -> Result<RedisClient, RedisError> using [Logger];
public fn redis_config_default() -> RedisConfig;
```

`connect_timeout_ms` задаёт единый бюджет времени на подключение ко всем разрешённым
конечным точкам. `command_timeout_ms` задаёт таймауты чтения и записи блокирующего сокета
по отдельности. Конвейер (pipeline) может охватывать несколько операций чтения.

Используйте `redis://` для TCP-транспорта. URL вида `rediss://` или `tls = true`
возвращают сетевую ошибку ещё до того, как клиент откроет сокет или передаст
учётные данные. Клиент согласовывает RESP3 с помощью `HELLO 3`. Если сервер сообщает,
что `HELLO` — неизвестная команда, выполняется переход к аутентификации RESP2. Отказ
в аутентификации возвращается вызывающей стороне.

При включённом `cluster_mode` функция `exec` сообщает об ответе сервера `MOVED` или `ASK`
как `RedisError.Backend`. Вызывающая сторона сама решает, следовать ли перенаправлению.
`RedisError.RedirectLoop` содержит публичный счётчик `hops`.
`RedisError.TypeMismatch` содержит публичные имена типов `expected` и `found`.
Конфигурация по умолчанию подключается к `127.0.0.1:6379`, выбирает базу данных
0 и разрешает 16 одновременных команд. Оба параметра таймаута по умолчанию равны
5000 миллисекунд.

## Поверхность выполнения команд {#command-execution-surface}

| Функция | Назначение |
|---|---|
| `exec(client, args)` | Текстовые аргументы и декодированный ответ `RespValue` |
| `exec_bytes(client, args)` | Двоичные аргументы `List<List<Byte>>` и декодированный ответ `RespValue` |
| `exec_pipeline(client, batches)` | Упорядоченные ответы `List<RespValue>` на одном соединении из пула |

Типизированные обёртки в `commands.vr` — рекомендуемая точка
входа: они инкапсулируют форматирование аргументов и разбор ответов для
основного набора команд (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD` и
т. д.). Опускайтесь до сырого `exec` только тогда, когда нужна ещё не обёрнутая
команда или нестандартная форма ответа.

## Потоки (очередь событий) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| функция | параметры | возвращает |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


Семантика потоков соответствует Redis 5+: журнал только с добавлением в конец по ключу потока,
подтверждение группы потребителей, опциональный `MKSTREAM` при первом
создании группы. Типизированные `xread` / `xreadgroup` блокируются на
нижележащем сокете до получения ответа или таймаута сокета. Вызывающие стороны ожидают результат через await.

## Pub/Sub {#pub-sub}

```verum
// Сумма типов, а не запись: поток передаёт подтверждения подписки/отписки
// наряду с полезными нагрузками, и потребитель должен сопоставлять по шаблону,
// что именно он получил.
public type PubSubMessage is
    | Message  { channel: Text, payload: List<Byte> }
    | PMessage { pattern: Text, channel: Text, payload: List<Byte> }
    | Subscribed    { channel: Text, total_subscriptions: Int }
    | Unsubscribed  { channel: Text, total_subscriptions: Int }
    | PSubscribed   { pattern: Text, total_subscriptions: Int }
    | PUnsubscribed { pattern: Text, total_subscriptions: Int };

public async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

Подписка читает данные из `RedisClient` через выделенное соединение
(отдельное от пула команд — семантика pub/sub в Redis требует, чтобы
соединение оставалось в режиме подписки до UNSUBSCRIBE).

## Транзакции {#transactions}

`MULTI` / `EXEC` через `transaction.run_simple`, реэкспортируемый из
`core.redis` под именем **`transaction_run`** — именно этот псевдоним видит
`mount core.redis.{...}`. Он возвращает `TxResult`. Для оптимистичной
конкурентности (CAS на базе WATCH) опуститесь до сырого `exec` и организуйте
логику вручную — типизированной обёртки не существует.

## Скрипты (Lua) {#scripting-lua}

```verum
// Все пять — `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Стандартный цикл SCRIPT LOAD / EVALSHA; SHA скрипта
возвращается из `script_load` и передаётся в `evalsha` для
оптимизированного быстрого пути.

## Статус {#status}

| Файл | Статус |
|---|---|
| `protocol.vr` | **regression-only** — фрейминг RESP2 + RESP3 завершён — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | TCP-транспорт, пулированные команды и конвейеры |
| `commands.vr` | **undocumented** — общие команды обёрнуты; длинный хвост TBD — набора тестов соответствия пока нет |
| `pubsub.vr` | **unverified** — публикация + циклы подписчика — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC обёрнуты; CAS на базе WATCH TBD — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — полная поверхность XADD/XREAD/XREADGROUP/XACK — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — полная поверхность SCRIPT LOAD/EVAL/EVALSHA — набора тестов соответствия пока нет |

## Интеграция с `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` — это адаптер абстрактного кэша, который
переэкспонирует подмножество `core.redis` через протокол `CacheBackend`.
Та же дисциплина композиции, что и для любого другого адаптера —
делегирует `core.redis` аспекты протокольного уровня и выставляет наружу
только методы формы `CacheBackend`.
