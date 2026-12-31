---
sidebar_position: 42
title: "core.database.postgres — драйвер PostgreSQL на чистом Verum"
description: "Реализация сетевого протокола PostgreSQL v3 на чистом Verum — без libpq и без FFI-прослоек. Аффинные транзакции, отмена запросов, LISTEN/NOTIFY, потоковый COPY, аутентификация SCRAM-SHA-256, расширенный протокол с кэшем подготовленных запросов."
status: partial
status_detail: "Кольцо 5 (domain). Покрытие в интерпретаторе в core-tests/database/postgres включает auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* и async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; живой сетевой ввод-вывод и паритет нативного AOT требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/ru/docs/stdlib/database-postgres"
---

# `core.database.postgres` — драйвер PostgreSQL на чистом Verum {#core-database-postgres-pure-verum-postgresql-driver}

**Кольцо 5 (`domain`) — драйвер сетевого протокола PostgreSQL v3 на чистом Verum**

`core.database.postgres` — кодовое имя **spindle (postgres backend)** —
представляет собой реализацию сетевого протокола PostgreSQL v3 на чистом
Verum. Кодировщик и декодер протокола написаны на Verum без FFI-прослойки
к `libpq`. Это не снимает зависимостей нижележащей
[сетевой среды выполнения](./net.md).

Адаптер реализует кросс-вендорные протоколы, определённые в
`core.database.common.protocol` (`Adapter`, `Connection`, аффинный
`Transaction`, `Pool`, `Row`, `Params`), поэтому код обработчиков
переносим между бэкендами SQLite / Postgres / MySQL — см.
[таблицу совместимости возможностей между СУБД](./database#postgres-mysql-parity-surface).

## Выбор поверхности драйвера PostgreSQL {#choosing-a-postgres-driver-surface}

| Задача | Что использовать | Основная поверхность |
| --- | --- | --- |
| Синхронные запросы по одному соединению, аутентификация SCRAM и явный пулинг | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Неблокирующие асинхронные запросы, пулы соединений и типизированные дескрипторы БД | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Явные или ограниченные обратным вызовом ACID-транзакции и точки сохранения | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Высокопроизводительные подготовленные запросы, клиентский конвейеринг и массовый `COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Pub/sub-уведомления в реальном времени (`LISTEN`/`NOTIFY`), базовые резервные копии и логический CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Вендоронезависимый код, переносимый между SQLite, PostgreSQL и MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Быстрый старт {#quick-start}

### Чистый построитель конфигурации (запускается без сервера БД) {#pure-pg-config}

```verum
mount core.database.postgres.{PgConfig};

fn main() {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let dev = PgConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"pg config ok: {label}\n");
}
```

### Подключение и выполнение запроса {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.postgres.{PgConfig, connect};

fn ping_postgres() -> Result<(), DbError> {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Архитектурные слои {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  ПУБЛИЧНЫЙ API        PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  СЕССИЯ               cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  РАСШИР. ПРОТОКОЛ     Parse / Bind / Execute / Sync;     │
│                          кэш подготовленных запросов        │
├─────────────────────────────────────────────────────────────┤
│ L4  АУТЕНТИФИКАЦИЯ       SCRAM-SHA-256-PLUS, channel bind   │
├─────────────────────────────────────────────────────────────┤
│ L3  СЕТЕВЫЕ ФРЕЙМЫ       типы frontend / backend / message  │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  через core.net.tls                 │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  через core.net.tcp.TcpStream       │
└─────────────────────────────────────────────────────────────┘
```

## Открытие соединения {#opening-a-connection}

Открытые (plaintext) соединения в интерпретаторе поддерживают
аутентификацию SCRAM, подготовленные запросы, двоичные и текстовые
параметры, восстановление после ошибок SQL и явное закрытие. Отклонённая
аутентификация и отказ TLS также освобождают соответствующие сокеты TCP.

Валидация в интерпретаторе охватывает путь хранения реестра в PostgreSQL:
записи и чтения в разных свежих процессах, точные сохранённые байты,
идентичные повторы, конфликтующие записи и конкурирующие писатели под
ограниченной ролью издателя. Это подтверждает протестированное поведение
хранилища; полноценная HTTP-публикация, восстановление после сбоев и
длительное переиспользование сессий из пула всё ещё требуют валидации на
уровне приложения. Публикация в реестр на базе PostgreSQL не готова к
промышленной эксплуатации. Нативная компиляция по-прежнему отклоняет
чтения из упакованных массивов через границы потока управления.
TLS-соединения требуют отдельной сквозной валидации.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` принимает пять полей подключения позиционно.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Или для временного локального экземпляра:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Владеющий экземпляр `PgConfig` реализует `Send` и может быть передан в
поток, который открывает соединение.

`AsyncPgPool.launch` принимает положительный максимум и минимум в
пределах от нуля до этого максимума. Нулевой минимум запускает пустой
пул и откладывает открытие первого соединения до первой выдачи.
Некорректный размер возвращает ошибку адаптера `ASYNC_POOL` ещё до
открытия соединения.

Выдачи из синхронного `PgPool` требуют явного возврата с пометкой
исправности или отбраковки. Асинхронные гарды используют отдельные пути
возврата на основе каналов; автоматическая очистка не гарантируется их
аффинным объявлением. См.
[пулы соединений и освобождение](./database#connection-pools-and-release).

`async_database_from_pool(pool)` возвращает
`Database<AsyncPgPool, DbReadWriteTx>`. Импортируйте `AsyncPgTransactions`
из `core.database.postgres`, чтобы вызывать `begin().await` или
`begin_with_opts(&opts).await`. Оба метода возвращают `AsyncPgTxScope`.
Выполняйте операторы на `tx.conn_ref()` и завершайте область видимости
вызовом `tx.commit().await` или `tx.rollback().await`.

Импортируйте `AsyncPgReadDatabase` для `query_simple` и
`AsyncPgWriteDatabase` для `execute_simple`. Дескриптор `DbRead` может
выполнять запросы строк. Начало транзакции требует `CanTx`, а выполнение
записи требует `CanWrite`.

## Аффинная `PgTransaction` {#affine-pgtransaction}

`PgTransaction` следует той же объявленной аффинной дисциплине, что и
дескриптор SQLite: не более одного потребляющего использования, без
требования `@must_consume`. Вызывающий код должен завершать ручные
транзакции через `commit_tx` или `rollback_tx` и обрабатывать ошибки;
неиспользованный дескриптор не отвергается только из-за своей
аффинности. См. [владение транзакциями и ограничения очистки](./database#affine-transaction).

`with_transaction` пытается выполнить фиксацию после возврата `Ok` из
функции обратного вызова или откат по возможности после `Err`. Ошибка
отката не заменяет исходную ошибку тела. Очистка при панике и отмене не
обеспечивается ни этим вспомогательным методом, ни аффинным объявлением.

Асинхронный API транзакций возвращает `AsyncPgTransaction` после того,
как актор соединения подтверждает `BEGIN`. Фиксация и откат потребляют
этот токен. Вспомогательные функции транзакций и точек сохранения
возвращают ошибку адаптера с кодом `ACTOR_CLOSED`, если почтовый ящик
отклоняет запрос или закрывается канал ответа. Если ответ потерян после
отправки, вызывающий код не может по этой ошибке определить исход в базе
данных.

`core.database.postgres.async_connection.connect(&cfg, capacity).await`
возвращает дескриптор после перехода сервера в состояние `ReadyForQuery`.
Клоны отправляют запросы в ту же основную сессию. `execute(&sql).await`
возвращает командный тег сервера. `cancel_running_query().await` открывает
отдельный сокет и отправляет идентификатор процесса и секрет из
`BackendKeyData`. Если сервер не передал ключ, отмена возвращает
`CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Рекомендуемый способ — комбинатор с замыканием.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` держит свои поля приватными и задаёт параметры транзакции через `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` и `.with_deferrable(...)`:

| Параметр | Значения |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (по умолчанию), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (по умолчанию), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (по умолчанию), `PgDfDeferrable`, `PgDfNotDeferrable` |

Эшелонированная защита: `commit_tx` проверяет `conn.tx_status()`
(обновляемый каждым серверным `ReadyForQuery`) и отказывается выполнять
фиксацию, если соединение находится в состоянии `TxFailedTransaction`
(после ошибки Postgres требует `ROLLBACK`) или `TxIdle` (транзакция не
открыта) — возвращается `DbMisuse(...)` вместо порождения тихого
предупреждения `NOTICE`.

`rollback_tx` немедленно возвращает `Ok` для `TxIdle`, где сервер уже
завершил транзакцию. В противном случае отправляется `ROLLBACK`, который
может завершиться ошибкой. Обе завершающие функции потребляют дескриптор
даже при возврате ошибки; восстановите или отбракуйте соединение перед
повторным использованием, а не пытайтесь использовать тот же токен заново.
В ручном коде обрабатывайте ошибки запросов перед возвратом, чтобы
ранний `?` не пропустил попытку отката.

## Отмена запроса {#query-cancellation}

Протокол Postgres §6.1.7: отмена должна передаваться по *отдельному*
TCP-соединению (исходный сокет занят выполняющимся запросом). Драйвер
сохраняет `(process_id, secret_key)` из стартового фрейма `BackendKeyData`
и предоставляет две точки входа:

```verum
// Удобный вариант — использует сохранённый backend_key соединения.
conn.cancel_running_query(&"localhost", 5432)?;

// Автономный вариант — для кода, хранящего кортеж вне PgConnection
// (резервирования пула, супервизоры-сторожа, воспроизведение журнала аудита).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Передайте `Maybe.Some(local_addr)`, чтобы привязать сокет отмены к
локальной конечной точке. При `Maybe.None` операционная система выбирает
адрес источника сама. Обе формы разрешают имя хоста и порт совместно,
включая литералы IPv6. Успешный возврат означает, что драйвер записал
запрос целиком. PostgreSQL не отправляет ответа и мог уже завершить
выполнение запроса.

`PgConnection.cancel_running_query` по возможности использует локальный
IP-адрес основного соединения и область видимости интерфейса IPv6.
Операционная система выделяет отдельный локальный порт для сокета отмены,
чтобы основная сессия могла оставаться подключённой.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Подписка.
conn.listen(&"orders_channel")?;

// Публикация (экранирует одинарные кавычки в нагрузке по стандарту SQL).
conn.notify(&"orders_channel", &"order_id=42")?;

// Извлечь все накопившиеся записи NotificationResponse сетевого уровня.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Блокироваться до получения хотя бы одного уведомления в соединении.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` — внутренний фрейм сетевого уровня (его поля приватны, а методы доступа ограничены `core.database.postgres`). Для прикладного pub/sub с публичными полями `channel`, `payload` и `sender_pid` в `Notification` используйте `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (синхронный режим) или `connect_listener_async` / `AsyncPgListener` (асинхронный режим, см. [Асинхронные слушатели и базовые резервные копии](#asynchronous-listeners-and-base-backups)).

Реализация: `read_message` автоматически демультиплексирует фреймы
`BmNotification(...)` в `conn.notifications`, когда сервер присылает их
между циклами запросов. Вышестоящий вызывающий код видит только
синхронные потоки ответов; уведомления накапливаются прозрачно.

## COPY FROM / TO — потоковая загрузка и выгрузка {#copy-from-to-bulk-streaming}

В 5–10 раз быстрее даже конвейерного `INSERT` для массовой загрузки,
поскольку сервер пропускает циклы Parse+Bind для каждой строки:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Массовая загрузка — одна строка на элемент List<Text>, разделитель табуляция.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Массовая выгрузка.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Методы драйвера на `PgConnection` (нижнеуровневые):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — автоматически завершает строки символом новой строки
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — прерывание посреди потока
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## Аутентификация SCRAM-SHA-256-PLUS {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` реализует SCRAM-SHA-256 и проверяет
подпись сервера перед тем, как аутентификация считается успешной. Когда
активен TLS и сервер предлагает `SCRAM-SHA-256-PLUS`, драйвер использует
хеш сертификата сервера для привязки канала (channel binding); отсутствие
хеша сертификата приводит к ошибке аутентификации.

Клиент требует упорядоченных атрибутов nonce, salt и iteration, отклоняет
неподдерживаемые обязательные расширения и дублирующиеся атрибуты
аутентификации, а также требует, чтобы nonce сервера расширял nonce
клиента. Некорректные запросы (challenges) оставляют клиента в состоянии
ошибки. Независимые криптографические векторы покрывают обычные и
привязанные к каналу доказательства и проверку сервера.

Запросы открытого пароля и MD5 отклоняются во время выполнения. Сервер,
использующий `trust`, может отправить подтверждение аутентификации без
запроса пароля; настройте сервер так, чтобы он требовал SCRAM. Опция
`@allow_legacy_auth` отсутствует.

`PgConfig.with_connect_timeout_ms(ms)` задаёт крайний срок установки
TCP-соединения по всем разрешённым адресам. Ноль выбирает блокирующие
попытки TCP-подключения. Согласование TLS и аутентификация SCRAM
используют блокирующие чтения и записи установленного потока.

`PtmDisable` использует открытое соединение. Прочие режимы сначала
отправляют `SSLRequest` по TCP-соединению. `PtmAllow` допускает отказ
сервера в виде открытого ответа. Остальные режимы сообщают
`TLS_REJECTED_BY_SERVER`, если сервер отклоняет TLS. Если сервер
соглашается, но провайдер TLS завершается ошибкой, драйвер сообщает
`TLS_HANDSHAKE_FAILED`. И `PtmVerifyCa`, и `PtmVerifyFull` запрашивают
полную проверку сертификата, включая имя хоста.

## Расширенный протокол {#extended-protocol}

`core.database.postgres.extended` охватывает Parse / Bind / Describe /
Execute / Sync. Посоединенный LRU-кэш в `core.database.postgres.pg_stmt_cache`
по умолчанию хранит 128 подготовленных операторов. Попадание в кэш
позволяет пропустить Parse.

`PgStmtCache.lookup(&sql)` и `invalidate(&sql)` сравнивают исходный
текст SQL. Пробельные символы внутри строкового литерала в кавычках
значимы. `insert(statement)` использует SQL, сохранённый подготовленным
оператором, и возвращает вытесненный серверный дескриптор для закрытия
вызывающим кодом.

Используйте `AsyncPgPreparedSession` с одним физическим соединением,
включая клоны его асинхронного дескриптора. Если выполнение возвращает
SQLSTATE `26000` (`invalid_sql_statement_name`), `query_cached` повторно
подготавливает SQL и выполняет его один раз с исходными типизированными
параметрами. Повторный код `26000` или любая другая ошибка выполнения
передаётся вызывающему коду.

### Пакеты конвейера (pipeline) {#pipeline-batches}

`PgPipeline.submit` принимает закодированный запрос и возвращает
аффинный `PipelineHandle`. Драйвер соединения записывает пакет с одним
завершающим `Sync` и маршрутизирует ответы к соответствующим дескрипторам
в порядке отправки. После прокачки соединения вызовите `handle.wait()`
один раз, чтобы получить результат. Дескрипторы можно собирать в
порядке, отличном от порядка отправки.

На сетевом уровне `flush_into` возвращает ноль, пока ожидает ответ на
`Sync`. `ErrorResponse` доставляется оператору, который завершился
ошибкой. При `ReadyForQuery` последующие операторы, отправленные в том
же пакете, получают `PIPELINE_ABORTED`. Операторы, поставленные в очередь
после сброса буфера, остаются доступными для следующего пакета. Ранний
`ReadyForQuery` при отсутствии завершающего ответа порождает
`PIPELINE_INCOMPLETE` для затронутых операторов. Закрытие или удаление
конвейера пробуждает ожидающие дескрипторы.

## Интерфейс сетевого протокола {#wire-protocol-surface}

Построители и парсеры фреймов находятся в `core.database.postgres.wire`:

| Модуль | Интерфейс |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` читает фрейм с префиксом длины. `into_frame()` возвращает декодированный `PgFrame`. `into_parts()` возвращает фрейм и число потреблённых входных байтов, включая тег и поле длины. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, вспомогательные функции SCRAM |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / и др. |
| `wire.types` | байтовые константы `BE_*` / `FE_*`, байты состояния `TX_*`, подкоды SASL `AUTH_*` |

В `DataRow` длина столбца `-1` обозначает SQL `NULL`, а длина `0` —
присутствующее пустое значение. Оба декодера строк отклоняют усечённые
столбцы, прочие отрицательные длины и лишние байты после объявленных
столбцов. `parse_data_row_arena(payload, formats, arena)` декодирует
каждый столбец без `NULL` в `SpindleArena` соединения в виде `ArenaSlice`,
обёрнутого в `ArenaWireRow`, и выполняется внутри построчной области
`ArenaScope`, чтобы строка, завершившаяся ошибкой, откатывала свои
частичные аллокации.

Читайте строки на базе арены с помощью той же `SpindleArena`, которая их
создала. Поскольку `SpindleArena` опирается на поблочный рост с фиксацией
блоков в `GenerationalArena`, при росте арены выделяется новый блок, а
предыдущие блоки фиксируются на месте вместо перемещения или освобождения
ранее выделенной памяти; декодированные значения `ArenaSlice` и результаты
`ArenaWireRow` остаются действительными по своим исходным адресам как при
росте арены внутри одной строки, так и между несколькими строками. Сброс
области видимости запроса (`ArenaScope.discard` / `with_query_scope`)
откатывает снимок через все блоки, добавленные внутри этой области, и
делает недействительными аллокации, выполненные в ней (включая
присутствующие пустые поля), сохраняя читаемость аллокаций из предыдущих
областей. Сброс (`SpindleArena.reset()`, выполняемый при возврате
исправного соединения в пул) освобождает выведенные из оборота блоки,
повторно использует активный буфер и увеличивает общее поколение, поэтому
все выданные до сброса `ArenaSlice` и `ArenaWireRow` становятся
устаревшими; `destroy()` освобождает все блоки и инвалидирует все срезы.
Чтобы сохранить байты столбца после отката области видимости или сброса
арены, вызовите `slice.to_owned(&arena)`, пока срез ещё действителен.

## Двоичные кодеки типов {#binary-type-codecs}

`core.database.postgres.wire.codec` содержит сетевые двоичные кодеки для
встроенных скалярных типов, массивов, диапазонов и составных типов
PostgreSQL. Кодек разделяет пути кодирования и декодирования, чтобы
привязка параметров (значение Verum → байты PG) и декодирование строк
(байты PG → значение Verum) могли развиваться независимо для каждого типа.

Таблица диспетчеризации `supports_binary` возвращает `true` для каждого
типа, поддерживаемого двоичным путём; типы, отсутствующие в таблице,
откатываются к текстовому представлению `FmtText`, чтобы соединение
никогда не застревало на экзотическом OID.

### Матрица покрытия {#coverage-matrix}

| Тип PG | Декодирование | Кодирование | Примечания |
|---|---|---|---|
| `BOOL` / `BYTEA` | ✓ | ✓ | Прямая передача. |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | Сетевой порядок байтов. |
| `FLOAT4` / `FLOAT8` | ✓ | ✓ | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓ | ✓ | UTF-8. |
| `UUID` | ✓ | ✓ | 16 байт. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | Эпоха Postgres с мкс-точностью. |
| `INTERVAL` | ✓ | ✓ | Тройка `(months, days, µs)`. |
| `JSON` / `JSONB` | ✓ | ✓ | Байт версии JSONB сохраняется. |
| `INET` / `CIDR` | ✓ | ✓ | Байт семейства + префикс. |
| **`NUMERIC`** | ✓ | ✓ | Быстрый путь для целых плюс двоичные кодировщики `Decimal` / `BigDecimal` / текста. |
| **`tsvector`** | ✓ | — | Двоичное декодирование; кодирование на стороне сервера через `to_tsvector`. |
| **`composite` / `record`** | ✓ | ✓ | `(type_oid, ArenaSlice)` на поле через `decode_composite` / `encode_composite`. |
| **`array<T>`** для каждого `T` выше | ✓ | ✓ | Заголовок + поэлементная диспетчеризация. |
| `range<T>` | ✓ | ✓ | `(lower, upper, flags)`. |

Сетевые кодеки покрывают встроенные скалярные, массивные и составные
типы PostgreSQL, включая `NUMERIC` и `tsvector`. Привязка параметров
использует эти кодеки без отката к `FmtText` для встроенных типов.

### Параметры Numeric {#numeric-parameters}

Используйте `encode_numeric_from_int` для целых чисел. Десятичный и
текстовый кодировщики принимают один и тот же выходной буфер и
изменяемую арену соединения. Каждый из них возвращает логическое значение,
показывающее, был ли записан параметр. Двоичный декодер принимает входной
срез и его арену.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Чтение вектора полнотекстового поиска {#reading-a-text-search-vector}

Вызовите `decode_tsvector(&slice, &arena)` и используйте `lexemes()` на
возвращённом векторе. Каждая лексема предоставляет свой текст в виде среза
арены и свои позиции в виде заимствованной последовательности. У усечённой
(stripped) лексемы последовательность пуста. Позиции в PostgreSQL
нумеруют слова начиная с единицы. Веса D, C, B и A имеют значения 0, 1,
2 и 3 соответственно.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Поля составных типов {#composite-fields}

Вызовите `decode_composite(&slice, &arena)`, чтобы прочитать двоичную
запись. Декодированное значение предоставляет `field_count()` и
`into_fields()`. Каждое поле возвращает свой PostgreSQL type OID через
`type_oid()`. Потребляющий метод `into_parts()` возвращает OID и
опциональный срез арены. Отсутствующий срез означает SQL `NULL`. При
чтении присутствующего поля используйте ту же арену.

`encode_composite(buf, arena, fields)` записывает последовательность
полей в `ArenaWireBuf` через изменяемую `SpindleArena`.

Для типизированного доступа `decode_composite_at` возвращает
`Result<TypedValue, DbError>`, оборачивающий
`TypedValue.TvComposite(TypedComposite)`. Методы `arity()` и
`field_at(index)` внутреннего `TypedComposite` предоставляют поля в порядке
объявления в PostgreSQL. Каждое поле сохраняет свой сетевой OID типа,
даже когда его значение равно SQL `NULL`.

Используйте `populate_from_pg_type` с соединением и `CompositeRegistry`
для поиска полей по имени. Асинхронное соединение использует
`populate_from_pg_type_async`. Неквалифицированное имя типа следует пути
поиска (`search_path`) соединения. Идентификаторы с квалификацией схемы и
в кавычках следуют синтаксису имён типов PostgreSQL. Один запрос к
каталогу считывает видимый тип и его упорядоченные поля, включая пустую
структуру составного типа с нулём атрибутов. Драйвер регистрирует снимок
после декодирования каждой строки.

`field_by_name` заимствует выбранное поле, когда имя существует, арности
совпадают, а OID этого поля соответствует схеме. Присутствующий SQL
`NULL` имеет поле, у которого `value()` равно `Maybe.None`. Отсутствующее
имя, устаревшая арность или несовпадающий OID приводят к тому, что сам
поиск возвращает `Maybe.None`.

## Модель ошибок {#error-model}

Декодеры полезной нагрузки бэкенда возвращают `BackendDecodeError` при
некорректных ответах. Драйвер транслирует серверные сообщения
`ErrorResponse` через `dberr_from_pg`. Класс SQLSTATE `08` порождает
`DbError.ConnectionFailed`, а класс `28` — `DbError.AuthFailed`. Прочие
классы порождают `DbError.QueryFailed` с кодом SQLSTATE, сообщением
сервера и опциональной числовой позицией в операторе. Отсутствующий или
некорректный SQLSTATE использует `XX000`.

Исполнитель миграций возвращает исходную `DbError`, когда шаг завершается
ошибкой, а очистка проходит успешно. Если запись сбоя, откат предыдущего
шага или снятие блокировки также завершаются ошибкой, исполнитель
возвращает ошибку адаптера с кодом `migration_cleanup_failed`. Его
сообщение сохраняет обе причины и называет фазу очистки. Объединённая
ошибка возвращает `false` из `is_retryable()`.

## Декодирование типизированных сетевых строк {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` читает разделяемый срез
`TypedValue` и опциональное описание строки. Чтобы декодировать один
столбец, вызовите `decode_field<T>(cells, index, desc)`. Индексы
начинаются с нуля. Декодер получает одностолбцовое представление исходной
строки и переданное описание. Индекс меньше нуля или за пределами
последнего столбца возвращает `DbError.Adapter` с кодом `TYPED_ROW_DECODE`.

## Фасад типизированной строки — `PgRow` (реэкспортируется как `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (определённый в `core.database.postgres.row` и реэкспортируемый из
зонтичного модуля как `core.database.postgres.Row`) — это представление с
индексацией по имени столбца поверх пары сетевого уровня
`(RowDescription, List<WireValue>)`, возвращаемой методами
`PgConnection.simple_query` и `execute_prepared_typed`. Одиннадцать
типизированных геттеров покрывают зарегистрированные семейства скалярных
типов и текстовых массивов PostgreSQL с проверкой OID, строгой дисциплиной
`NULL` и поддержкой сетевых форматов TEXT + BINARY на каждом пути.

```verum
mount core.database.postgres.{Row};
// Эквивалентный путь определения: mount core.database.postgres.row.PgRow;

let guard = pool.acquire().await?;
let row_result = guard.query_one(
    &"SELECT id, name, active, verified, payload, created_at FROM users WHERE id = $1",
    [Maybe.Some(TvInt4(42))],
).await;
guard.release().await;
let row: Row = row_result?;

let id:         Int               = row.get_int("id")?;
let name:       Text              = row.get_text("name")?;
let active:     Bool              = row.get_bool("active")?;
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // допускающий NULL BOOL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // допускающий NULL TEXT
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // допускающий NULL BYTEA
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Все одиннадцать типизированных геттеров:

| Метод | Возвращаемый тип | Семейство OID | Сетевые форматы | Обработка NULL |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY сходятся) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY сходятся) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) или `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) или `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Десятичный текст (TEXT) или знакорасширяющий big-endian (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Десятичный текст (TEXT) или знакорасширяющий big-endian (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` согласно `bytea_output=hex` (TEXT) или сырые байты (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` согласно `bytea_output=hex` (TEXT) или сырые байты (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Нормализованный текст PostgreSQL или int64 мкс с эпохи PG (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Нормализованный текст PostgreSQL или int64 мкс с эпохи PG (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | литерал `{a,b,"c"}` (TEXT) или одномерный двоичный массив (пустой массив может иметь 0 измерений) | `DbError.DecodeFailed` при NULL столбца; элементы NULL сворачиваются в `""`, а `"NULL"` в кавычках сохраняет свой текст |

Кроме того, интроспекция: `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` для подключения
адаптера (`PgRow` выводит `Clone` и `Debug`). Ошибки передаются через
`DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` при
несоответствии семейства типов и `DbError.Adapter(AdapterSpecific)` с кодом
адаптера `PG_ROW_COL_NOT_FOUND` для неизвестных имён столбцов.

**Дисциплина NULL.** `get_X` завершается ошибкой, если столбец равен
SQL-NULL; `get_X_opt` возвращает `Result.Ok(Maybe.None)`. Вызывающий код, запрашивающий
допускающие NULL столбцы, ОБЯЗАН использовать форму `_opt` — вызов
`get_text` для столбца с `NULL` является ошибкой программиста.

## API параметризованных запросов — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Четыре метода на `AsyncPgPoolGuard` подготавливают и выполняют оператор, а
затем пытаются вызвать `close_prepared` как после результата выполнения,
так и после ошибки выполнения. Каждый `PgRow` сохраняет двоичные значения
своих столбцов и SQL-NULL. Геттер меток времени возвращает наносекунды для
микросекунд до и после эпохи PostgreSQL и сообщает об ошибке декодирования
для бесконечных меток времени. Удерживайте гард до завершения операции,
сохраняйте её результат и затем явно пытайтесь освободить гард перед
пробросом обычной ошибки запроса. `release().await` не возвращает
подтверждения доставки или оценки исправности; очистка при панике и
отмене остаётся подверженной [ограничениям пула](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Сохраняем результат, чтобы обычная ошибка запроса не пропустила освобождение.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Метод | Успешный результат |
|---|---|
| `query` | Все строки в виде `List<PgRow>`. |
| `query_one` | Первая `PgRow`; сообщает SQLSTATE `02000`, когда строка отсутствует. |
| `query_one_opt` | Первая строка в виде `Maybe<PgRow>` с `Maybe.None` для пустого результата. Строки, переданные без описания, порождают ошибку адаптера. |
| `execute_with_params` | Командный тег в виде `Text`, например `UPDATE 3`. |

Плюс четыре делегата без параметров, перенаправляющие вызовы внутреннему
`AsyncPgConnection`: `execute(sql)`, `simple_query(sql)`, `ping()`,
`prepare(sql)`.

**Кодирование параметров.** Вызывающий код передаёт `List<Maybe<TypedValue>>` —
обычно конструируемый через конструкторы `Tv*` из
`core.database.postgres.wire.typed`. `Maybe.None` кодируется как SQL `NULL`;
`Maybe.Some(value)` проходит через двоичный кодировщик по OID и попадает в
секцию параметров фрейма Bind.

**Проекция результата.** Каждая ячейка из `List<List<TypedValue>>`,
возвращаемого `execute_prepared_typed`, кодируется в `WireValue`
бинарного формата (`WireFormat.FmtBinary`) через
`core.database.postgres.wire.typed.encode_result_cells` с сохранением
SQL `NULL`, благодаря чему `PgRow` обрабатывает и текстовые результаты простых
запросов, и бинарные результаты подготовленных операторов через свои
единые геттеры с проверкой OID.

## Асинхронные слушатели и базовые резервные копии {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` возвращает дескриптор после того,
как воркер пройдёт аутентификацию и настроит сокет. Вызовите
`subscribe(channel, capacity).await`, чтобы создать локальный приёмник,
а затем `listen(channel).await`, чтобы зарегистрировать канал в PostgreSQL.
Из каждого уведомления читайте `channel`, `payload` и `sender_pid`.

`AsyncPgListener` доставляет уведомления, полученные во время
подтверждения команды `LISTEN` или `UNLISTEN`, до чтения следующего
фрейма. Каждый подходящий подписчик с местом в своей очереди получает
копию. Переполненная очередь отбрасывает копию для этого подписчика.
Когда все отправители команд отключаются, слушатель отправляет PostgreSQL
сообщение `Terminate` и закрывает сокет.

Каждая запись табличного пространства сообщает свой PostgreSQL OID (`oid`),
исходный путь (`location`) и оценённый размер в блоках по 1024 байта
(`size_kb`). Фрагмент табличного пространства несёт свой индекс с нуля и
байты в `BseTsChunk { ts_idx, bytes }`.

Клонированные дескрипторы `AsyncBaseBackupSession` потребляют один поток
событий. Вызов `close().await` дочитывает непрочитанные события и
возвращает итоговый результат воркера. Каждый дескриптор может получить
исходную ошибку базы данных даже после того, как один читатель уже
потребил `BseFailed`. Удаление последнего дескриптора прерывает
незавершённое чтение из сокета.

В интерпретаторе слушатель уступает управление между чтениями из сокета,
поэтому вызывающий код может подписываться, отправлять команды и получать
уведомления на одном и том же соединении. Когда очередь событий
резервного копирования заполнена, воркер ждёт, пока читатель освободит
место. Фрагменты табличных пространств, фрагменты манифеста и финальное
событие сохраняют порядок протокола. В интерпретаторе незавершённое
чтение из сокета резервного копирования всё ещё может занимать
отправляющий поток.

## Потоковая репликация {#streaming-replication}

Соединение репликации переходит в потоковый режим, когда PostgreSQL
отправляет `CopyBothResponse`. Первый фрейм WAL остаётся доступным
читателю. Клоны асинхронного соединения разделяют сокет. Чтения вытягивают
фреймы по требованию. Рукопожатие и команды используют синхронный
транспорт, а простаивающие потоковые чтения освобождают блокировку сессии
между попытками по таймеру.

`AsyncPgReplicationConnection.attach_cancellation_token` и
`LsnTracker.attach_cancellation_token` принимают `&CancellationToken`.
Вызывающий код может передать `source.token()` и сохранять управление
через `source.cancel()`. Соединение принимает уже отменённый токен.
Закрытие соединения снимает его активные регистрации.

Закрытие живой сессии репликации отправляет один фрейм PostgreSQL
`Terminate` и освобождает сокет. Если запись фрейма завершается ошибкой,
`close().await` возвращает транспортную ошибку. Последующее чтение
сообщает терминальную ошибку один раз, а затем возвращает `Maybe.None`.
Повторное закрытие на разделяемой сессии завершается успешно.

При логической репликации с `pgoutput` каждое изменение строки несёт
описание отношения, действовавшее на момент декодирования изменения.
`PgoRelationCache.record` сохраняет дескриптор по идентификатору
отношения и возвращает `Shared<RelationMessage>`. Поиск разделяет тот же
самый дескриптор. Более позднее объявление схемы заменяет запись в кэше.
Уже доставленные события сохраняют прежние имена столбцов и OID типов,
даже после освобождения кэша.

`decode_pgoutput` читает по одной полезной нагрузке за раз. Начало
потока различает первый сегмент и продолжение. Прерывание потока несёт
идентификатор транзакции верхнего уровня и идентификатор прерванной
подтранзакции. Его опциональное поле `position` содержит как позицию WAL,
так и метку времени прерывания. PostgreSQL отправляет эту пару, когда
включена параллельная потоковая передача начиная с версии протокола 4.
Декодер отклоняет некорректные флаги, неполные пары и лишние байты в
распознанных сообщениях. Полезную нагрузку неизвестных тегов сообщений
он сохраняет.
[Форматы сообщений логической репликации PostgreSQL](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Вызывайте `update_received`, когда потребитель получает WAL,
`confirm_flush` после надёжного сохранения на диск и `confirm_apply`
после применения на стороне получателя. Трекер сообщает применённый
префикс вплоть до подтверждённой позиции сброса (`flush`). Его остановка
ожидает прекращения периодической обратной связи и завершается, когда
последний фрейм состояния записан в сокет. PostgreSQL отображает
переданные позиции как `write_lsn`, `flush_lsn` и `replay_lsn` в
`pg_stat_replication`.

## Текущие ограничения {#whats-not-in-this-module-yet}

* Паттерны отказоустойчивости пула соединений (автоматическое переподключение + повторные попытки).
* Типизированный кодек `pgvector`.

См. также: [stdlib → database](./database.md) для кросс-вендорного
интерфейса и [stdlib → database (mysql)](./database-mysql.md) для
родственной реализации.
