---
sidebar_position: 22
title: redis
description: Багатоцільова підсистема Redis — клієнт RESP3 + команди + pub/sub + потоки + транзакції + скриптинг.
status: regression-only
locale: "uk"
canonicalId: "stdlib/redis"
canonicalSha256: "e24d01a0244f8c76"
slug: "/uk/docs/stdlib/redis"
---

# `core.redis` — Багатоцільова підсистема Redis {#core-redis-multi-purpose-redis-subsystem}

Клієнт Redis надсилає команди RESP2 та RESP3 поверх TCP. Стандартна
бібліотека надає допоміжні функції команд для кешів, pub/sub, потоків,
транзакцій і скриптингу.

## Архітектурна композиція {#architectural-composition}

Модуль протоколу кодує команди та декодує відповіді. Клієнт використовує
семафор для обмеження одночасних запитів і пул неактивних TCP-з'єднань. Кожна
команда або конвеєр утримує один дозвіл (permit) до отримання фінальної
відповіді. Помилка читання із сокета, запису або декодування відкидає з'єднання
та звільняє його дозвіл. Наступний запит може відкрити нове з'єднання.

**Компонується на основі** нижчих підсистем стандартної бібліотеки:

| Залежність | Що надає |
|---|---|
| `core.net.tcp` | Транспорт |
| `core.async` | Конкурентність |
| `core.sync.{rwlock, semaphore}` | Примітиви пулу |

Жодних нових низькорівневих примітивів — кожен аспект протоколу делегується
канонічній підсистемі.

## Структура {#layout}

| Файл | Що в ньому |
|---|---|
| `protocol.vr` | Фреймінг RESP2 / RESP3 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Типізовані обгортки над типовим набором команд |
| `pubsub.vr` | `PubSubMessage`, `publish` + цикли підписника |
| `transaction.vr` | `TxResult`, скриптинг MULTI/EXEC |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## Модель протоколу RESP {#resp-protocol-model}

```verum
// RESP3, не RESP2: шістнадцять гілок, і nullity є окремим варіантом,
// а не `Maybe` усередині корисного навантаження.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (кінцеве _)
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
    | Push(List<RespValue>)               // позасмуговий (out-of-band), pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // несе помилковий байт
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` реалізує `PartialEq`. Дві відповіді вважаються рівними, коли
збігаються їхні варіанти й рівні їхні корисні навантаження. Масиви, множини та
мапи порівнюють збережені записи по порядку. Значення `Double` із корисним
навантаженням NaN не дорівнює саме собі, включно з вкладеними відповідями.

Дві назви мають кінцеве підкреслення — `Error_` та `Nil_` — оскільки голі
форми конфліктують із прелюдією.

Null-значення є окремим варіантом, а не `Maybe` у корисному навантаженні:
`NullBulk` і `NullArray` відрізняються від порожнього `BulkString` чи `Array`, —
це розрізнення, яке робить Redis і яке `Maybe<List<Byte>>` згладив би.

Кожна помилка парсингу називає те, що побачила. `InvalidPrefix` несе байт,
`TooDeep` і `TooLarge` несуть і значення, і ліміт — тому викликач повідомляє
про збій без повторного читання фрейму. Немає універсальної заглушки
`InvalidFrame` і немає `IntegerOverflow`.

Декодер є бінарно-безпечним: `BulkString` містить `List<Byte>` і побайтно
зберігає не-UTF8 дані. Конвертація в UTF-8 відбувається на межі команд вищого
рівня.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", одне поле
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

`connect_timeout_ms` задає єдиний бюджет часу підключення для всіх розв'язаних
кінцевих точок. `command_timeout_ms` окремо встановлює таймаути читання та запису
блокувального сокета. Конвеєр може охоплювати кілька операцій читання.

Використовуйте `redis://` для TCP-транспорту. URL із `rediss://` або
`tls = true` повертає мережеву помилку ще до того, як клієнт відкриє сокет або
передасть облікові дані. Клієнт узгоджує RESP3 за допомогою `HELLO 3`. Якщо
сервер повідомляє, що `HELLO` є невідомою командою, запускається автентифікація
RESP2. Відмова в автентифікації повертається викликачеві.

Коли увімкнено `cluster_mode`, `exec` повідомляє про відповідь сервера `MOVED`
або `ASK` як `RedisError.Backend`. Викликач вирішує, чи слідувати за нею.
`RedisError.RedirectLoop` містить публічний лічильник `hops`.
`RedisError.TypeMismatch` містить публічні назви типів `expected` та `found`.
Усталена конфігурація підключається до `127.0.0.1:6379`, обирає базу даних 0
та дозволяє 16 одночасних команд. Обидва налаштування таймаутів усталено
дорівнюють 5000 мілісекунд.

## Поверхня виконання команд {#command-execution-surface}

| Функція | Призначення |
|---|---|
| `exec(client, args)` | Текстові аргументи та декодована відповідь `RespValue` |
| `exec_bytes(client, args)` | Бінарні аргументи у вигляді `List<List<Byte>>` та декодована відповідь `RespValue` |
| `exec_pipeline(client, batches)` | Упорядковані відповіді `List<RespValue>` на одному з'єднанні з пулу |

Рекомендованою точкою входу є типізовані обгортки в `commands.vr` — вони
інкапсулюють форматування аргументів і парсинг відповідей для типового набору
команд (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD` тощо). Опускайтеся до сирого
`exec` лише тоді, коли вам потрібна команда, ще не загорнута в обгортку, або
нестандартна форма відповіді.

## Потоки (черга подій) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| функція | параметри | повертає |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


Семантика потоків відповідає Redis 5+: журнал із додаванням лише в кінець із
ключем для кожного потоку, підтвердження груп споживачів, опційний `MKSTREAM` при
першому створенні групи. Типізовані `xread` / `xreadgroup` блокуються на
базовому сокеті до отримання відповіді або настання таймаута сокета. Викликачі
очікують результат через `await`.

## Pub/Sub {#pub-sub}

```verum
// Сума, а не запис: потік несе підтвердження підписки/відписки
// разом із корисними навантаженнями, і споживач має зіставляти
// зразком те, що отримав.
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

Підписка споживає повідомлення з `RedisClient` через виділене з'єднання (окреме
від пулу команд — семантика pub/sub у Redis вимагає, щоб з'єднання залишалося в
режимі підписки до виклику UNSUBSCRIBE).

## Транзакції {#transactions}

`MULTI` / `EXEC` через `transaction.run_simple`, реекспортовану з `core.redis`
під іменем **`transaction_run`** — саме цей псевдонім бачить
`mount core.redis.{...}`. Вона повертає `TxResult`. Для оптимістичної
конкурентності (CAS на базі WATCH) перейдіть до сирого `exec` і керуйте нею
вручну — типізованої обгортки немає.

## Скриптинг (Lua) {#scripting-lua}

```verum
// Усі п'ять функцій є `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Стандартний цикл обміну SCRIPT LOAD / EVALSHA; SHA скрипту повертається функцією
`script_load` і споживається функцією `evalsha` для оптимізованого швидкого
шляху.

## Статус {#status}

| Файл | Статус |
|---|---|
| `protocol.vr` | **regression-only** — фреймінг RESP2 + RESP3 завершено — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | TCP-транспорт, пуловані команди та конвеєри |
| `commands.vr` | **undocumented** — типові команди загорнуто; довгий хвіст у планах — набору тестів відповідності ще немає |
| `pubsub.vr` | **unverified** — публікація + цикли підписника — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC загорнуто; CAS на базі WATCH у планах — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — повна поверхня XADD/XREAD/XREADGROUP/XACK — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — повна поверхня SCRIPT LOAD/EVAL/EVALSHA — набору тестів відповідності ще немає |

## Інтеграція з `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` — це адаптер абстрактного кешу, який повторно
відкриває підмножину `core.redis` через протокол `CacheBackend`. Та сама
дисципліна композиції, що й у кожного іншого адаптера — делегує `core.redis`
питання рівня протоколу, а назовні надає лише методи у формі `CacheBackend`.
