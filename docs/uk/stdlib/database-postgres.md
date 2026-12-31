---
sidebar_position: 42
title: "core.database.postgres — драйвер PostgreSQL на чистому Verum"
description: "Реалізація протоколу обміну PostgreSQL v3 на чистому Verum — без libpq і FFI-прошарків. Афінні транзакції, скасування запитів, LISTEN/NOTIFY, потоковий COPY, автентифікація SCRAM-SHA-256, розширений протокол із кешем підготовлених запитів."
status: partial
status_detail: "Кільце 5 (domain). Покриття в інтерпретаторі в core-tests/database/postgres охоплює auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* та async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; живий мережевий ввід-вивід і паритет нативного AOT потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/uk/docs/stdlib/database-postgres"
---

# `core.database.postgres` — драйвер PostgreSQL на чистому Verum {#core-database-postgres-pure-verum-postgresql-driver}

**Кільце 5 (`domain`) — Драйвер мережевого протоколу PostgreSQL v3 на чистому Verum**

`core.database.postgres` — кодова назва **spindle (бекенд postgres)** —
це реалізація мережевого протоколу PostgreSQL v3 на чистому Verum.
Кодувальник і декодувальник протоколу написані на Verum, без FFI-прошарку
`libpq`. Це не усуває залежності базового
[мережевого середовища виконання](./net.md).

Адаптер реалізує міжвендорні протоколи, визначені в
`core.database.common.protocol` (`Adapter`, `Connection`, афінний
`Transaction`, `Pool`, `Row`, `Params`), тож код обробників переноситься
між бекендами SQLite / Postgres / MySQL — див.
[таблицю міжвендорних можливостей](./database#postgres-mysql-parity-surface).

## Вибір поверхні драйвера PostgreSQL {#choosing-a-postgres-driver-surface}

| Потреба | Використовуйте | Основна поверхня |
| --- | --- | --- |
| Синхронні запити в одному з'єднанні, автентифікація SCRAM і явний пулінг | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Неблокувальні асинхронні запити, пули з'єднань і типізовані дескриптори БД | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Явні або обмежені зворотним викликом ACID-транзакції та точки збереження | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Високопродуктивні підготовлені запити, клієнтська конвеєризація та масовий `COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Pub/sub-сповіщення в реальному часі (`LISTEN`/`NOTIFY`), базові резервні копії та логічний CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Вендорно-незалежний код, переносимий між SQLite, PostgreSQL і MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Швидкий старт {#quick-start}

### Чистий конструктор конфігурації (виконується без сервера баз даних) {#pure-pg-config}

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

### Підключення та виконання запиту {#connecting-and-querying}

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

## Архітектурні шари {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  ПУБЛІЧНИЙ API        PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  СЕСІЯ                cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  РОЗШИРЕНИЙ ПРОТОКОЛ  Parse / Bind / Execute / Sync;     │
│                          кеш підготовлених запитів          │
├─────────────────────────────────────────────────────────────┤
│ L4  АВТЕНТИФІКАЦІЯ       SCRAM-SHA-256-PLUS, channel bind   │
├─────────────────────────────────────────────────────────────┤
│ L3  КАДРИ ПРОТОКОЛУ      типи повідомлень frontend/backend  │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  через core.net.tls                 │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  через core.net.tcp.TcpStream       │
└─────────────────────────────────────────────────────────────┘
```

## Відкриття з'єднання {#opening-a-connection}

Нешифровані з'єднання в інтерпретаторі підтримують автентифікацію SCRAM,
підготовлені запити, двійкові й текстові параметри, відновлення після SQL-помилок
і явне закриття. Відхилена автентифікація та відмова у TLS також звільняють
відповідні TCP-сокети.

Перевірка в інтерпретаторі охоплює шлях збереження реєстру в PostgreSQL:
запис і читання між новими процесами, точність збережених байтів, ідентичні
повторні спроби, конфліктні записи та конкурентних записувачів під обмеженою
роллю видавця. Це підтверджує перевірену поведінку сховища; повноцінна
HTTP-публікація, аварійне відновлення та тривале повторне використання
сесій у пулі все ще потребують валідації на рівні застосунку.
Публікація в реєстр на базі PostgreSQL не готова до продакшну.
Нативна компіляція досі відхиляє читання упакованих масивів крізь потік керування.
TLS-з'єднання потребують окремої наскрізної валідації.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` приймає п'ять полів з'єднання позиційно.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Або для тимчасового локального екземпляра:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Власний `PgConfig` реалізує `Send` і може бути переміщений у потік, що відкриває з'єднання.

`AsyncPgPool.launch` приймає додатний максимум і мінімум у діапазоні від
нуля до цього максимуму. Нульовий мінімум запускає порожній пул і відкладає
перше з'єднання до моменту отримання з пулу. Некоректний розмір повертає
помилку адаптера `ASYNC_POOL` ще до відкриття з'єднання.

Синхронні видачі з `PgPool` вимагають явного повернення як здорового
з'єднання або скидання. Асинхронні охоронці мають окремі канальні шляхи
повернення; автоматичне очищення не гарантується їхнім афінним оголошенням.
Див. [пули з'єднань та звільнення](./database#connection-pools-and-release).

`async_database_from_pool(pool)` повертає `Database<AsyncPgPool, DbReadWriteTx>`.
Імпортуйте `AsyncPgTransactions` з `core.database.postgres`, щоб викликати
`begin().await` або `begin_with_opts(&opts).await`. Обидва методи повертають
`AsyncPgTxScope`. Виконуйте інструкції через `tx.conn_ref()` і завершуйте
область за допомогою `tx.commit().await` або `tx.rollback().await`.

Імпортуйте `AsyncPgReadDatabase` для `query_simple` і `AsyncPgWriteDatabase` для
`execute_simple`. Дескриптор `DbRead` може виконувати запити рядків. Запуск
транзакції вимагає `CanTx`, а виконання запису — `CanWrite`.

## Афінний `PgTransaction` {#affine-pgtransaction}

`PgTransaction` дотримується тієї самої оголошеної афінної дисципліни, що й
дескриптор SQLite: щонайбільше одне споживче використання без вимоги
`@must_consume`. Викликувачі повинні завершувати ручні транзакції через
`commit_tx` або `rollback_tx` і обробляти помилки; невикористаний дескриптор
не відхиляється лише через те, що він афінний. Див.
[володіння транзакцією та обмеження очищення](./database#affine-transaction).

`with_transaction` намагається виконати фіксацію після того, як функція
зворотного виклику повертає `Ok`, або робить спробу відкоту після `Err`.
Помилка відкоту не замінює початкову помилку тіла. Очищення при паніці
та скасуванні не забезпечується ні цим допоміжним методом, ні афінним оголошенням.

Асинхронний API транзакцій повертає `AsyncPgTransaction` після того, як актор
з'єднання підтвердить `BEGIN`. Фіксація та відкат споживають цей токен.
Допоміжні функції транзакцій і точок збереження повертають помилку адаптера
з кодом `ACTOR_CLOSED`, якщо поштова скринька відхиляє запит або канал
відповіді закривається. Якщо відповідь втрачена після надсилання, викликувач
не може вивести результат у базі даних із цієї помилки.

`core.database.postgres.async_connection.connect(&cfg, capacity).await` повертає дескриптор після того, як сервер досягне `ReadyForQuery`. Клони надсилають запити до тієї самої основної сесії. `execute(&sql).await` повертає командний тег сервера. `cancel_running_query().await` відкриває окремий сокет і надсилає ідентифікатор процесу та секрет із `BackendKeyData`. Якщо сервер не надав ключ, скасування повертає `CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Рекомендовано — комбінатор зі зворотним викликом.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` зберігає свої поля приватними та формує параметри транзакції через `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` і `.with_deferrable(...)`:

| Параметр | Значення |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (за замовчуванням), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (за замовчуванням), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (за замовчуванням), `PgDfDeferrable`, `PgDfNotDeferrable` |

Ешелонований захист: `commit_tx` перевіряє `conn.tx_status()` (оновлюється
кожним серверним кадром `ReadyForQuery`) і відмовляється виконуватись, якщо
з'єднання перебуває в `TxFailedTransaction` (Postgres вимагає ROLLBACK після
помилки) або `TxIdle` (транзакція не триває) — повертаючи `DbMisuse(...)`
замість тихого попередження NOTICE.

`rollback_tx` повертає `Ok` негайно для `TxIdle`, де сервер уже завершив
транзакцію. Інакше він надсилає `ROLLBACK`, який може завершитися помилкою.
Обидві термінальні функції споживають дескриптор навіть у разі повернення
помилки; відновіть або відкиньте з'єднання перед повторним використанням
замість спроби повторно використати цей токен. У ручному коді обробляйте
помилки запитів до повернення, щоб ранній `?` не пропустив спробу відкоту.

## Скасування запитів {#query-cancellation}

Протокол Postgres §6.1.7: скасування має передаватися через *окреме*
TCP-з'єднання (початковий сокет зайнятий активним запитом). Драйвер
перехоплює `(process_id, secret_key)` зі стартового кадру `BackendKeyData`
і надає дві точки входу:

```verum
// Зручний спосіб — використовує збережений backend_key з'єднання.
conn.cancel_running_query(&"localhost", 5432)?;

// Автономний спосіб — для викликувачів, що зберігають кортеж поза PgConnection
// (резервування в пулі, сторожові таймери супервізора, відтворення журналу аудиту).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Передайте `Maybe.Some(local_addr)`, щоб прив'язати сокет скасування до локальної
кінцевої точки. З `Maybe.None` операційна система обирає вихідну адресу.
Обидві форми розв'язують ім'я хоста та порт разом, включно з літералами IPv6.
Успішне повернення означає, що драйвер записав повний запит. PostgreSQL не
надсилає відповіді й може вже мати запит завершеним.

`PgConnection.cancel_running_query` використовує локальну IP-адресу основного
з'єднання та область інтерфейсу IPv6, коли вони доступні. Операційна система
виділяє окремий локальний порт для сокета скасування, щоб основна сесія могла
залишатися підключеною.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Підписка.
conn.listen(&"orders_channel")?;

// Публікація (екранує одинарні лапки в навантаженні за стандартом SQL).
conn.notify(&"orders_channel", &"order_id=42")?;

// Отримати всі очікувані записи NotificationResponse мережевого рівня.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Блокуватися, доки на з'єднанні не надійде принаймні одне сповіщення.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` — це внутрішній мережевий кадр (його поля приватні, а методи доступу обмежені модулем `core.database.postgres`). Для pub/sub рівня застосунку з публічними полями `channel`, `payload` і `sender_pid` у `Notification` використовуйте `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (синхронно) або `connect_listener_async` / `AsyncPgListener` (асинхронно, див. [Асинхронні слухачі та базові резервні копії](#asynchronous-listeners-and-base-backups)).

Реалізація: `read_message` автоматично демультиплексує кадри
`BmNotification(...)` у `conn.notifications` щоразу, коли сервер надсилає
такий кадр між раундами запитів. Викликувачі вищого рівня бачать лише синхронні
потоки відповідей; сповіщення накопичуються прозоро.

## COPY FROM / TO — потоковий обмін даними {#copy-from-to-bulk-streaming}

У 5–10× швидше навіть за конвеєризований `INSERT` для масового завантаження,
оскільки сервер пропускає по-рядкові цикли Parse+Bind:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Масове завантаження — один рядок на елемент List<Text>, розділений табуляцією.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Масовий експорт.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Методи драйвера на `PgConnection` (низькорівневі):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — автоматично додає переведення рядка
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — перервати посеред потоку
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## Автентифікація SCRAM-SHA-256-PLUS {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` реалізує SCRAM-SHA-256 і перевіряє
підпис сервера перед успішним завершенням автентифікації. Коли активний TLS
і сервер пропонує `SCRAM-SHA-256-PLUS`, драйвер використовує геш сертифіката
сервера для прив'язки до каналу; відсутність гешу сертифіката спричиняє
помилку автентифікації.

Клієнт вимагає впорядкованих атрибутів nonce, солі та кількості ітерацій,
відхиляє непідтримувані обов'язкові розширення й дубльовані атрибути
автентифікації, а також вимагає, щоб серверний nonce розширював клієнтський
nonce. Некоректні запити-виклики переводять клієнта у стан помилки. Незалежні
криптографічні вектори покривають прості та прив'язані до каналу доведення
й серверну верифікацію.

Запити відкритого пароля та MD5 відхиляються під час виконання. Сервер із
налаштуванням `trust` може надіслати успіх автентифікації без запиту пароля;
налаштуйте сервер на вимогу SCRAM. Прапорця `@allow_legacy_auth` не існує.

`PgConfig.with_connect_timeout_ms(ms)` задає граничний час TCP-з'єднання
для всіх розв'язаних адрес. Нуль обирає блокуючі спроби TCP-з'єднання.
Узгодження TLS та автентифікація SCRAM використовують блокуючі читання
й записи підключеного потоку.

`PtmDisable` використовує відкритий текст. Інші режими спочатку надсилають
`SSLRequest` через TCP-з'єднання. `PtmAllow` приймає відмову сервера й
перехід на відкритий текст. Решта режимів повідомляють `TLS_REJECTED_BY_SERVER`,
коли сервер відхиляє TLS. Якщо сервер приймає TLS, а провайдер TLS зазнає
невдачі, драйвер повідомляє `TLS_HANDSHAKE_FAILED`. Обидва режими —
`PtmVerifyCa` та `PtmVerifyFull` — запитують повну перевірку сертифіката,
включно з іменем хоста.

## Розширений протокол {#extended-protocol}

`core.database.postgres.extended` охоплює Parse / Bind / Describe /
Execute / Sync. По-з'єднаннєвий LRU у `core.database.postgres.pg_stmt_cache`
містить 128 підготовлених запитів за замовчуванням. Влучання в кеш пропускає Parse.

`PgStmtCache.lookup(&sql)` та `invalidate(&sql)` порівнюють початковий текст SQL.
Пробіли всередині рядкового літералу є значущими. `insert(statement)` використовує
SQL, записаний підготовленим запитом, і повертає будь-який витіснений серверний
дескриптор для закриття викликувачем.

Використовуйте `AsyncPgPreparedSession` з одним фізичним з'єднанням, включно з
клонами його асинхронного дескриптора. Якщо виконання повідомляє SQLSTATE `26000`
(`invalid_sql_statement_name`), `query_cached` повторно готує SQL і виконує
його один раз із початковими типізованими параметрами. Повторна `26000` або
будь-яка інша помилка виконання передається викликувачу.

### Конвеєрні пакети {#pipeline-batches}

`PgPipeline.submit` приймає закодований запит і повертає афінний `PipelineHandle`. Драйвер з'єднання записує пакет з одним завершальним Sync і маршрутизує відповіді до їхніх дескрипторів у порядку подання. Після прокачування з'єднання викличте `handle.wait()` один раз, щоб забрати результат. Дескриптори можна збирати в іншому порядку, ніж порядок подання.

На рівні протоколу `flush_into` повертає нуль, доки триває раунд Sync. `ErrorResponse` доходить до інструкції, яка зазнала збою. При `ReadyForQuery` наступні інструкції, надіслані в тому самому пакеті, отримують `PIPELINE_ABORTED`. Інструкції, поставлені в чергу після скидання буфера, залишаються доступними для наступного пакета. Ранній `ReadyForQuery` із відсутньою термінальною відповіддю формує `PIPELINE_INCOMPLETE` для зачеплених інструкцій. Закриття або знищення конвеєра пробуджує очікуючі дескриптори.

## Поверхня мережевого протоколу {#wire-protocol-surface}

Будівельники та парсери кадрів містяться у `core.database.postgres.wire`:

| Модуль | Інтерфейс |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` читає кадр із префіксом довжини. `into_frame()` повертає декодований `PgFrame`. `into_parts()` повертає кадр і кількість спожитих вхідних байтів, включно з тегом і полем довжини. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, допоміжні функції SCRAM |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / тощо. |
| `wire.types` | байтові константи `BE_*` / `FE_*`, статусні байти `TX_*`, підкоди SASL `AUTH_*` |

У `DataRow` довжина стовпця `-1` позначає SQL NULL, а довжина нуль позначає наявне порожнє значення. Обидва декодувальники рядків відхиляють обрізані стовпці, інші від'ємні довжини та зайві байти після оголошених стовпців. `parse_data_row_arena(payload, formats, arena)` декодує кожен не-NULL стовпець у `SpindleArena` з'єднання як `ArenaSlice`, обгорнутий в `ArenaWireRow`, виконуючись усередині по-рядкового `ArenaScope`, щоб невдалий рядок відкочував свої часткові алокації.

Читайте рядки на арені тією самою `SpindleArena`, яка їх створила. Оскільки `SpindleArena` делегує до чанкового зростання із закріпленням (`GenerationalArena`), розширення арени виділяє новий чанк і закріплює попередні чанки на місці замість переміщення або звільнення попередньої пам'яті; тому декодовані значення `ArenaSlice` та результати `ArenaWireRow` залишаються живими за своїми базовими адресами як при зростанні арени всередині рядка, так і між кількома рядками. Відкидання області запиту (`ArenaScope.discard` / `with_query_scope`) відкочує знімок крізь усі чанки, додані всередині цієї області, і завершує дію виділень, зроблених у ній (включно з наявними порожніми полями), залишаючи виділення попередніх областей придатними для читання. Скидання (`SpindleArena.reset()`, яке виконується при поверненні здорового з'єднання в пул) звільняє виведені з обігу чанки, повторно використовує активний буфер і просуває спільне покоління, тож кожен `ArenaSlice` та `ArenaWireRow`, створений до скидання, стає застарілим; `destroy()` звільняє всі чанки та інвалідує всі зрізи. Щоб зберегти байти стовпця після відкату області або скидання арени, викличте `slice.to_owned(&arena)`, доки зріз ще живий.

## Двійкові кодеки типів {#binary-type-codecs}

`core.database.postgres.wire.codec` містить мережевий двійковий кодек для
вбудованих скалярів, масивів, діапазонів і складених типів PostgreSQL. Кодек
розділяє шляхи кодування й декодування, щоб
прив'язка параметрів (значення Verum → байти PG) і декодування рядків
(байти PG → значення Verum) могли розвиватися незалежно для кожного типу.

Таблиця диспетчеризації `supports_binary` повертає `true` для кожного типу,
який може передавати двійковий шлях; типи, відсутні в таблиці, повертаються
до текстового подання `FmtText`, щоб з'єднання ніколи не застрягало на
екзотичному OID.

### Матриця покриття {#coverage-matrix}

| Тип PG             | Декодування | Кодування | Примітки |
|--------------------|-------------|-----------|----------|
| `BOOL` / `BYTEA`   | ✓           | ✓         | Наскрізне передавання. |
| `INT2` / `INT4` / `INT8` | ✓     | ✓         | Мережевий порядок байтів. |
| `FLOAT4` / `FLOAT8`| ✓           | ✓         | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓           | ✓         | UTF-8. |
| `UUID`             | ✓           | ✓         | 16 байтів. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓    | Епоха Postgres із мікросекундною точністю. |
| `INTERVAL`         | ✓           | ✓         | Трійка (місяці, дні, мкс). |
| `JSON` / `JSONB`   | ✓           | ✓         | Байт версії JSONB зберігається. |
| `INET` / `CIDR`    | ✓           | ✓         | Байт сімейства + префікс. |
| **`NUMERIC`**      | ✓           | ✓         | Швидкий шлях для цілих чисел плюс двійкові кодувальники для `Decimal`, `BigDecimal` і тексту. |
| **`tsvector`**     | ✓           | —         | Двійкове декодування; кодування на боці сервера через `to_tsvector`. |
| **`composite` / `record`** | ✓   | ✓         | `(type_oid, ArenaSlice)` на поле через `decode_composite` / `encode_composite`. |
| **`array<T>`** для кожного `T` вище | ✓ | ✓    | Заголовок + поелементна диспетчеризація. |
| `range<T>`         | ✓           | ✓         | `(lower, upper, flags)`. |

Мережеві кодеки охоплюють вбудовані скалярні, масивні та складені типи
PostgreSQL, включно з `NUMERIC` і `tsvector`. Прив'язка параметрів
використовує ці кодеки без переходу на `FmtText` для вбудованих типів.

### Числові параметри {#numeric-parameters}

Використовуйте `encode_numeric_from_int` для цілих чисел. Десятковий і текстовий кодувальники приймають той самий вихідний буфер і змінну арену з'єднання. Кожен повертає булеве значення, що вказує, чи був записаний параметр. Двійковий декодувальник приймає вхідний зріз і його арену.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Читання вектора текстового пошуку {#reading-a-text-search-vector}

Викличте `decode_tsvector(&slice, &arena)` і використовуйте `lexemes()` на повернутому векторі. Кожна лексема надає свій текст як зріз арени, а свої позиції — як запозичену послідовність. Очищена лексема має порожню послідовність. Позиції PostgreSQL рахують слова з одиниці. Ваги D, C, B та A мають значення 0, 1, 2 та 3 відповідно.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Складені поля {#composite-fields}

Викличте `decode_composite(&slice, &arena)`, щоб прочитати двійковий запис. Декодоване значення надає `field_count()` та `into_fields()`. Кожне поле надає свій OID типу PostgreSQL через `type_oid()`. Його споживчий метод `into_parts()` повертає OID та опційний зріз арени. Відсутній зріз означає SQL NULL. Використовуйте ту саму арену під час читання наявного поля.

`encode_composite(buf, arena, fields)` записує послідовність полів у `ArenaWireBuf` через змінну `SpindleArena`.

Для типізованого доступу `decode_composite_at` повертає `Result<TypedValue, DbError>`, що обгортає `TypedValue.TvComposite(TypedComposite)`. Методи `arity()` та `field_at(index)` внутрішнього `TypedComposite` надають поля в порядку оголошення в PostgreSQL. Кожне поле зберігає свій мережевий OID типу, навіть коли його значення — SQL NULL.

Використовуйте `populate_from_pg_type` зі з'єднанням та `CompositeRegistry`, щоб шукати поля за іменем. Асинхронне з'єднання використовує `populate_from_pg_type_async`. Некваліфіковане ім'я типу дотримується шляху пошуку (search path) з'єднання. Кваліфіковані схемою та взяті в лапки ідентифікатори дотримуються синтаксису імен типів PostgreSQL. Єдиний запит до каталогу зчитує видимий тип і його впорядковані поля, включно з порожньою структурою складеного типу з нулем атрибутів. Драйвер реєструє знімок після декодування кожного рядка.

`field_by_name` запозичує вибране поле, коли ім'я існує, арності збігаються, а OID цього поля відповідає схемі. Наявний SQL NULL має поле, у якого `value()` дорівнює `Maybe.None`. Відсутнє ім'я, застаріла арність або невідповідний OID змушують сам пошук повернути `Maybe.None`.

## Модель помилок {#error-model}

Декодувальники корисного навантаження бекенду повертають `BackendDecodeError` для некоректних відповідей. Драйвер перетворює серверні повідомлення `ErrorResponse` через `dberr_from_pg`. Клас SQLSTATE `08` дає `DbError.ConnectionFailed`, а клас `28` дає `DbError.AuthFailed`. Інші класи дають `DbError.QueryFailed` із SQLSTATE, повідомленням сервера та опційною числовою позицією в інструкції. Відсутній або некоректний SQLSTATE використовує `XX000`.

Виконавець міграцій повертає початкову `DbError`, коли крок зазнає невдачі, а очищення проходить успішно. Якщо запис про помилку, відкат попереднього кроку або зняття блокування також зазнають невдачі, виконавець повертає помилку адаптера з кодом `migration_cleanup_failed`. Її повідомлення зберігає обидві причини та називає етап очищення. Комбінована помилка повертає `false` із `is_retryable()`.

## Декодування типізованих мережевих рядків {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` читає спільний зріз
`TypedValue` та опційний опис рядка. Щоб декодувати один стовпець, викличте
`decode_field<T>(cells, index, desc)`. Індекси починаються з нуля. Декодувальник
отримує одностовпцеве подання початкового рядка та наданий опис.
Індекс, менший за нуль або більший за останній стовпець, повертає `DbError.Adapter`
із кодом `TYPED_ROW_DECODE`.

## Типізований фасад рядків — `PgRow` (повторно експортований як `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (визначений у `core.database.postgres.row` і повторно експортований із
парасолькового модуля як `core.database.postgres.Row`) — це подання з доступом за
іменами стовпців поверх пари мережевого рівня `(RowDescription, List<WireValue>)`,
яку повертають `PgConnection.simple_query` та `execute_prepared_typed`. Одинадцять
типізованих геттерів покривають зареєстровані сімейства скалярів і текстових масивів
PostgreSQL із перевіркою OID для кожного поля, суворою дисципліною NULL і покриттям
мережевих форматів TEXT + BINARY на кожному шляху.

```verum
mount core.database.postgres.{Row};
// Еквівалентний шлях визначення: mount core.database.postgres.row.PgRow;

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
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // BOOL, що допускає NULL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // TEXT, що допускає NULL
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // BYTEA, що допускає NULL
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Усі одинадцять типізованих геттерів:

| Метод | Тип повернення | Сімейство OID | Мережеві формати | Обробка NULL |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY збігаються) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY збігаються) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) або `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) або `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Десятковий текст (TEXT) або big-endian із розширенням знака (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Десятковий текст (TEXT) або big-endian із розширенням знака (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` за `bytea_output=hex` (TEXT) або сирі байти (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` за `bytea_output=hex` (TEXT) або сирі байти (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Нормалізований текст PostgreSQL або int64 мкс від епохи PG (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Нормалізований текст PostgreSQL або int64 мкс від епохи PG (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | Літерал `{a,b,"c"}` (TEXT) або 1-вимірний двійковий масив (порожній масив може мати 0 вимірів) | `DbError.DecodeFailed` для NULL стовпця; елементи NULL згортаються до `""`, тоді як узятий у лапки `"NULL"` зберігає свій текст |

Плюс інтроспекція: `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` для підключення
адаптера (`PgRow` виводить `Clone` і `Debug`). Помилки через `DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` для
невідповідностей сімейства типів, та `DbError.Adapter(AdapterSpecific)` із кодом адаптера
`PG_ROW_COL_NOT_FOUND` для невідомих імен стовпців.

**Дисципліна NULL.** `get_X` повертає помилку, коли стовпець містить SQL-NULL;
`get_X_opt` повертає `Result.Ok(Maybe.None)`. Викликувачі, які запитують стовпці з NULL,
ПОВИННІ використовувати форму `_opt` — виклик `get_text` для стовпця з NULL є
помилкою програміста.

## Параметризований API запитів — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Чотири методи на `AsyncPgPoolGuard` готують та виконують інструкцію, а потім
намагаються викликати `close_prepared` після результату виконання або помилки
виконання. Кожен `PgRow` зберігає двійкові значення своїх стовпців і SQL NULL.
Геттер міток часу повертає наносекунди для мікросекунд до та після епохи
PostgreSQL і повідомляє помилку декодування для нескінченних міток часу.
Утримуйте охоронець, доки операція не завершиться, збережіть її результат,
а потім явно спробуйте звільнити перед поширенням звичайної помилки запиту.
`release().await` не повертає підтвердження доставки чи вердикту щодо стану;
очищення при паніці та скасуванні залишається підпорядкованим
[обмеженням пулу](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Збережіть результат, щоб звичайна помилка запиту не пропустила звільнення.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Метод | Успішний результат |
|---|---|
| `query` | Усі рядки як `List<PgRow>`. |
| `query_one` | Перший `PgRow`; повідомляє SQLSTATE `02000`, якщо жоден рядок не доступний. |
| `query_one_opt` | Перший рядок як `Maybe<PgRow>`, із `Maybe.None` для порожнього результату. Рядки, надані без опису, спричиняють помилку адаптера. |
| `execute_with_params` | Командний тег як `Text`, наприклад `UPDATE 3`. |

Плюс чотири безпараметрові делегування, що переадресовують до внутрішнього
`AsyncPgConnection`: `execute(sql)`, `simple_query(sql)`, `ping()`,
`prepare(sql)`.

**Кодування параметрів.** Викликувач передає `List<Maybe<TypedValue>>` —
зазвичай сконструйований через конструктори `Tv*` із
`core.database.postgres.wire.typed`. `Maybe.None` кодується як SQL NULL;
`Maybe.Some(value)` проходить через по-OID двійковий кодувальник і потрапляє
до секції параметрів кадру Bind.

**Проєкція результатів.** Кожна комірка з `List<List<TypedValue>>` методу
`execute_prepared_typed` кодується в `WireValue` бінарного формату
(`WireFormat.FmtBinary`) через `core.database.postgres.wire.typed.encode_result_cells`,
зберігаючи SQL NULL, тож `PgRow` обробляє як TEXT-результати простих запитів,
так і бінарні результати підготовлених інструкцій через свої уніфіковані геттери
з перевіркою OID.

## Асинхронні слухачі та базові резервні копії {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` повертає дескриптор після того, як робітник пройде автентифікацію та налаштує сокет. Викличте `subscribe(channel, capacity).await`, щоб створити локального отримувача, а потім `listen(channel).await`, щоб зареєструвати канал у PostgreSQL. Зчитуйте `channel`, `payload` та `sender_pid` із кожного сповіщення.

`AsyncPgListener` доставляє сповіщення, отримані під час підтвердження команди `LISTEN` або `UNLISTEN`, ще до читання наступного кадру. Кожен відповідний підписник, у черзі якого є місце, отримує копію. Переповнена черга відкидає копію для цього підписника. Коли всі відправники команд відключаються, слухач надсилає PostgreSQL повідомлення `Terminate` і закриває сокет.

Кожен запис табличного простору повідомляє свій OID у PostgreSQL (`oid`), вихідний шлях (`location`) та оцінений розмір у 1024-байтних блоках (`size_kb`). Фрагмент табличного простору несе свій індекс від нуля та байти у `BseTsChunk { ts_idx, bytes }`.

Клоновані дескриптори `AsyncBaseBackupSession` споживають один потік подій. Виклик `close().await` спустошує непрочитані події та повертає термінальний результат робітника. Кожен дескриптор може отримати початкову помилку бази даних навіть після того, як один читач спожив `BseFailed`. Знищення останнього дескриптора перериває поточне читання з сокета.

В інтерпретаторі слухач поступається керуванням між читаннями сокета, тож викликувачі можуть підписуватися, надсилати команди та отримувати сповіщення на одному з'єднанні. Коли черга подій резервного копіювання заповнена, робітник поступається керуванням, доки читач не звільнить місце. Фрагменти табличних просторів, фрагменти маніфесту та фінальна подія зберігають порядок протоколу. В інтерпретаторі поточне читання із сокета резервної копії все ще може займати потік, що його ініціював.

## Потокова реплікація {#streaming-replication}

З'єднання реплікації переходить у потоковий режим, коли PostgreSQL надсилає
`CopyBothResponse`. Перший кадр WAL залишається доступним читачу.
Клони асинхронного з'єднання спільно використовують сокет. Читання витягують
кадри на вимогу. Рукостискання та команди використовують синхронний транспорт,
а читання в режимі простою звільняють блокування сесії між спробами з таймаутом.

`AsyncPgReplicationConnection.attach_cancellation_token` та
`LsnTracker.attach_cancellation_token` приймають `&CancellationToken`.
Викликувач може передати `source.token()` і зберігати керування через
`source.cancel()`. З'єднання приймає вже скасований токен. Закриття
з'єднання відкликає його поточні реєстрації.

Закриття активної сесії реплікації надсилає один кадр `Terminate` до PostgreSQL
і звільняє сокет. Якщо запис кадру зазнає невдачі, `close().await` повертає
транспортну помилку. Наступне читання повідомляє термінальну помилку один раз,
а потім повертає `Maybe.None`. Повторне закриття на спільному з'єднанні
завершується успішно.

Для логічної реплікації з `pgoutput` кожна зміна рядка несе опис відношення,
що діяв на момент декодування зміни. `PgoRelationCache.record` зберігає
дескриптор за ідентифікатором відношення та повертає `Shared<RelationMessage>`.
Пошук спільно використовує той самий дескриптор. Пізніше оголошення схеми
замінює запис у кеші. Уже доставлені події зберігають свої попередні імена
стовпців та OID типів навіть після звільнення кешу.

`decode_pgoutput` читає по одному корисному навантаженню за раз. Початок потоку
розрізняє перший сегмент і продовження. Переривання потоку несе ідентифікатор
транзакції верхнього рівня та ідентифікатор перерваної підтранзакції. Його
опційне поле `position` містить як позицію WAL, так і мітку часу переривання.
PostgreSQL надсилає цю пару, коли увімкнено паралельну потокову передачу,
починаючи з протоколу версії 4. Декодувальник відхиляє некоректні прапорці,
неповні пари та зайві байти у розпізнаних повідомленнях. Він зберігає корисне
навантаження невідомих тегів повідомлень.
[Формати повідомлень логічної реплікації PostgreSQL](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Викликайте `update_received`, коли споживач отримує WAL, `confirm_flush` після
надійного збереження та `confirm_apply` після застосування на стороні отримувача.
Трекер повідомляє застосований префікс до підтвердженої позиції скидання (flush).
Його зупинка очікує завершення періодичного зворотного зв'язку та повертається,
коли фінальний кадр стану записано в сокет. PostgreSQL відображає повідомлені
позиції як `write_lsn`, `flush_lsn` та `replay_lsn` у `pg_stat_replication`.

## Поточні обмеження {#whats-not-in-this-module-yet}

* Патерни відмовостійкості пулу з'єднань (автоперепідключення + повторні спроби).
* Типізований кодек `pgvector`.

Див. також: [stdlib → database](./database.md) для опису міжвендорного
інтерфейсу та [stdlib → database (mysql)](./database-mysql.md) для
спорідненої реалізації.
