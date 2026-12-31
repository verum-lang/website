---
sidebar_position: 43
title: "core.database.mysql — драйвер MySQL 8 на чистому Verum"
description: "Реалізація бінарного протоколу MySQL 8 на чистому Verum — без libmysqlclient і без прошарку FFI. Афінні транзакції, підготовлені запити COM_STMT_PREPARE/EXECUTE, автентифікація caching_sha2_password, алгебра множин GTID і потокове CDC binlog."
status: partial
status_detail: "Рівень 5 (доменний). Покриття в інтерпретаторі в core-tests/database/mysql охоплює auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder та wire/{backend, frame, frontend, types}; жива асинхронна потокова передача binlog і мережеві шляхи потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/uk/docs/stdlib/database-mysql"
---

# `core.database.mysql` — драйвер MySQL 8 на чистому Verum {#core-database-mysql-pure-verum-mysql-8-driver}

**Рівень 5 (`domain`) — драйвер бінарного протоколу MySQL 8.0 на чистому Verum**

`core.database.mysql` — кодова назва **spindle (бекенд mysql)** — це реалізація бінарного протоколу MySQL 8.0 на чистому Verum. Його кодер і декодер не використовують прошарок FFI `libmysqlclient`. Це не усуває залежностей базового [мережевого середовища виконання](./net.md).

Адаптер реалізує крос-вендорні протоколи, визначені в `core.database.common.protocol` (`Adapter`, `Connection`, афінна `Transaction`, `Pool`, `Row`, `Params`), тож код обробників є переносимим між бекендами SQLite / Postgres / MySQL — див. [таблицю крос-вендорних можливостей](./database#postgres-mysql-parity-surface).

## Вибір поверхні драйвера MySQL {#choosing-a-mysql-driver-surface}

| Потреба | Використовуйте | Основна поверхня |
| --- | --- | --- |
| Синхронні запити, автентифікація `caching_sha2_password` і явний пулінг | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Неблокувальні асинхронні з'єднання, пули, кешовані підготовлені сесії та типізовані дескриптори | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Явні або обмежені зворотним викликом транзакції, рівні ізоляції та точки збереження | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Параметризовані підготовлені запити бінарного протоколу (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| Масове завантаження `LOAD DATA LOCAL INFILE`, потоковий CDC із binlog і контрольні точки GTID | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| Бінарний `DECIMAL` MySQL і декодування просторових даних WKB/EWKB → GeoJSON | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Вендорно-незалежний код, переносимий між SQLite, PostgreSQL і MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Швидкий старт {#quick-start}

### Чистий конструктор конфігурації (виконується без сервера баз даних) {#pure-mysql-config}

```verum
mount core.database.mysql.{MysqlConfig};

fn main() {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let dev = MysqlConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"mysql config ok: {label}\n");
}
```

### Підключення та виконання запиту {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.mysql.{MysqlConfig, connect};

fn ping_mysql() -> Result<(), DbError> {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Архітектурні рівні {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  ПУБЛІЧНИЙ API        MysqlConnection, MysqlTransaction   │
├─────────────────────────────────────────────────────────────┤
│ L6  СЕСІЯ                підготовлені запити (бін. протокол)│
├─────────────────────────────────────────────────────────────┤
│ L5  КОМАНДИ              COM_QUERY / COM_STMT_PREPARE /      │
│                          EXECUTE / CLOSE / RESET / PING      │
├─────────────────────────────────────────────────────────────┤
│ L4  АВТЕНТИФІКАЦІЯ       caching_sha2_password (за замовч.)  │
├─────────────────────────────────────────────────────────────┤
│ L3  МЕРЕЖЕВІ КАДРИ       MysqlPacket (із префіксом довжини)  │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  через core.net.tls                  │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  через core.net.tcp.TcpStream        │
└─────────────────────────────────────────────────────────────┘
```

## Відкриття з'єднання {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` приймає п'ять полів з'єднання позиційно.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` приймає ЧИСЛОВИЙ ідентифікатор сортування (collation id), не ім'я —
// значення за замовчуванням 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Або для тимчасового локального екземпляра:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Власний `MysqlConfig` реалізує `Send` і може бути переміщений у потік, що відкриває з'єднання.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` повертає дескриптор після автентифікації. Його клони спільно використовують ідентифікатор з'єднання з привітання сервера. Обробник зберігає кількість змінених рядків, повідомлену сервером. `cancel_running_query().await` відкриває друге з'єднання з початковими обліковими даними та надсилає `KILL QUERY` із цим ідентифікатором. `close().await` надсилає `COM_QUIT` в основній сесії.

`with_connect_timeout_ms` задає бюджет TCP-з'єднання в мілісекундах. Значення за замовчуванням — 10 000. Спроба з'єднання, час якої вичерпано, повертає `DbError.TimedOut` із фазою `TpConnect`. Відхилене з'єднання повертає `DbError.ConnectionFailed` із причиною `CekConnectRefused`.

`AsyncMysqlPool.launch` приймає додатний максимум і мінімум між нулем і цим максимумом. Нульовий мінімум запускає порожній пул і відкладає перше з'єднання до моменту взяття з пулу. Некоректний розмір повертає помилку адаптера `ASYNC_POOL` ще до відкриття з'єднання.

Синхронні взяття із `MysqlPool` вимагають явного здорового або відкидального звільнення. `AsyncMysqlPoolGuard` використовує інший шлях повернення на основі каналу; афінне володіння не встановлює автоматичного очищення. Див. [пули з'єднань та звільнення](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` повертає `Database<AsyncMysqlPool, DbReadWriteTx>`. Підключіть `AsyncMysqlTransactions` із `core.database.mysql`, щоб викликати `begin().await` або `begin_with_opts(&opts).await`. Обидва методи повертають `AsyncMysqlTxScope`. Виконуйте інструкції на `tx.conn_ref()` і завершуйте область через `tx.commit().await` або `tx.rollback().await`.

Підключіть `AsyncMysqlReadDatabase` для `query_simple` та `AsyncMysqlWriteDatabase` для `execute_simple`. Дескриптор `DbRead` може запитувати рядки. Початок транзакції вимагає `CanTx`, а виконання запису — `CanWrite`.

Виконання простого запиту повертає `MySimpleQueryResult`. Викличте `result.rows()`, щоб запозичити рядки в порядку, повернутому сервером. Запит без збіжних рядків повертає порожній список.

## Афінна `MysqlTransaction` {#affine-mysqltransaction}

`MysqlTransaction` оголошено як `affine`, без вимоги `@must_consume`: він допускає щонайбільше одне споживальне використання. Викликачі повинні явно завершувати ручні транзакції через `commit_tx` або `rollback_tx` та обробляти повернену помилку. Модифікатор не відхиляє кожен забутий термінальний виклик і не встановлює очищення при виході з області видимості. Див. [володіння транзакцією та обмеження очищення](./database#affine-transaction).

`with_transaction` намагається виконати фіксацію (`commit`) при звичайному результаті `Ok` функції зворотного виклику та відкат (`rollback`) за можливості при `Err`, зберігаючи початкову помилку тіла, якщо відкат також зазнає невдачі. Вона не встановлює запобіжник на випадок `panic` або скасування. Термінальні виклики споживають токен навіть у разі помилки; відновіть або відкиньте з'єднання перед повторним використанням. Параметри, специфічні для MySQL:

```verum
mount core.database.mysql.{
    MysqlTransaction, MyTxOpts,
    MyTkSerializable, MyAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`MyTxOpts` зберігає свої поля приватними та обирає рівень ізоляції й режим доступу через `my_tx_opts_default()`, `.with_isolation(...)` і `.with_mode(...)`:

| Параметр | Значення |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (за замовчуванням у драйвері), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (за замовчуванням), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` повертає дві команди в порядку виконання. Наприклад, серіалізовні параметри лише для читання утворюють `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE`, а за ним `START TRANSACTION READ ONLY`. Синхронний драйвер чекає на першу відповідь перед надсиланням другої команди тим самим з'єднанням. Асинхронний драйвер виконує обидва кроки в одному запиті актора. Обидва повертають дескриптор транзакції лише після того, як сервер прийме обидві команди. Налаштування ізоляції застосовується лише до наступної транзакції. [Характеристики транзакцій MySQL](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Підготовлені запити (бінарний протокол) {#prepared-statements-binary-protocol}

У 3–5 разів швидше за текстовий протокол `COM_QUERY` на повторюваних запитах І єдиний безпечний інтерфейс для параметризованих значень (конкатенація в текстовому протоколі відкриває шлях до SQL-ін'єкцій).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int видає SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` та `invalidate(&sql)` порівнюють початковий текст SQL. Пробіли всередині значення в лапках є значущими. `insert(statement)` використовує SQL, записаний підготовленим запитом, і повертає будь-який витіснений серверний дескриптор для закриття викликачем.

`AsyncMysqlPreparedSession.query_cached` зберігає підготовлені запити для одного фізичного з'єднання. Клони цього з'єднання можуть користуватися тією самою сесією. Якщо MySQL повертає `ER_UNKNOWN_STMT_HANDLER` (1243), сесія повторно готує SQL і виконує його один раз із початковими значеннями параметрів. Повторна помилка 1243 або будь-яка інша помилка виконання передається викликачу.

`StmtParam` охоплює набір типів бінарного протоколу:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // UTF-8 із префіксом довжини
    | SpBlob(List<Byte>);    // сирі байти із префіксом довжини
```

Константи `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`, `MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) покривають мережеві байти типів полів.

`typed_prepared_rows(&result, &stmt)` перетворює кожен рядок, використовуючи типи стовпців, зафіксовані під час підготовки запиту. Порожній результат дає порожній список. Щоб декодувати один сирий рядок, повернутий `parse_binary_row`, використовуйте `typed_prepared_row(&row, &column_types)`.

Читач пакетів споживає префікс довжини для кожного поля змінної ширини. Типізований декодер зберігає позиції `NULL`, зчитує знакові цілі числа та поля IEEE з рухомою комою, а вміст BLOB повертає у вигляді байтів. Рядкове поле повертає текст для коректного UTF-8 і байти для інших даних. Рядок, у якого кількість значень і типів стовпців не збігається, повертає `PREPARED_ROW_ARITY`. Числова комірка неправильного розміру повертає `PREPARED_CELL`.

Виклик `execute_prepared` із неправильною кількістю параметрів повертає `DbError.Adapter` із кодом `PARAM_COUNT_MISMATCH`.

Обізнаність щодо `CAP_DEPRECATE_EOF`: MySQL 8+ пропускає проміжні пакети EOF між `ColumnDefinitions`, тому драйвер умовно виконує `recv_packet` для EOF лише тоді, коли цю можливість НЕ узгоджено.

## Декодування типізованих рядків binlog {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` зчитує спільний зріз значень стовпців binlog. Передавайте `row.as_slice()` до `T.from_mysql_row`, коли маєте `DecodedRow`. Щоб декодувати один стовпець, викличте `decode_field<T>(row.as_slice(), index)`. Індекси починаються з нуля. Декодер отримує одностовпцеве подання вихідного рядка. Індекс менший за нуль або за межами останнього стовпця повертає `DbError.Adapter` із кодом `MYSQL_TYPED_ROW_DECODE`.

## Декодування просторової геометрії (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` декодує бінарні геометричні значення, що передаються у стовпцях MySQL `GEOMETRY` та подіях рядків binlog, в об'єкти `JsonValue` формату RFC 7946 GeoJSON (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` і `GeometryCollection`):

- `decode_wkb(bytes)` та `decode_ewkb(bytes)` обробляють заголовки порядку байтів як little-endian (`1`), так і big-endian (`0`) (включно з вкладеними геометріями зі змішаним порядком байтів), прапори старших бітів типу PostGIS EWKB (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`) та зміщення ISO WKB Z/M/ZM (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` розбирає 4-байтний little-endian префікс SRID MySQL перед тілом WKB і додає поле `crs` у форматі EPSG, коли SRID ненульовий (зберігаючи внутрішній EWKB SRID, якщо він уже присутній).
- Урізані буфери, некоректні маркери порядку байтів і невідомі коди типів геометрії повертають `DbError.Adapter` із кодом `WKB_DECODE`.

## Бінарні десяткові поля {#binary-decimal-fields}

`core.database.mysql.decimal_codec` записує знакові значення `Decimal` і `BigDecimal` у поле MySQL `DECIMAL(precision, scale)` через `encode_mysql_decimal` та `encode_mysql_decimal_from_bigdecimal`. Обидві функції повертають `Bool`. Вони відсікають зайві дробові розряди до нуля та повертають `false`, якщо ціла частина перевищує ширину стовпця.

`mysql_decimal_byte_length` повертає розмір поля в байтах або нуль для некоректного оголошення. Точність (`precision`) лежить у межах від 1 до 65, а масштаб (`scale`) — від 0 до 30 і не перевищує точність. `decode_mysql_decimal_to_bigdecimal` зберігає знаковий коефіцієнт та оголошений масштаб. Урізане поле, некоректне оголошення або група цифр, завелика для своєї ширини, повертає `DbError`. Події рядків binlog використовують той самий декодер полів. [Формат зберігання MySQL DECIMAL](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## Автентифікація `caching_sha2_password` {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — плагін за замовчуванням у MySQL 8.
Шлях:

1. Сервер надсилає випадковий виклик (scramble) у початковому Handshake.
2. Клієнт обчислює `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Сервер із кешованим верифікатором пароля може повернути `AuthMoreData(0x03)`, а за ним пакет OK. `AuthMoreData(0x04)` вимагає повної автентифікації. Драйвер надсилає пароль усередині TLS або запитує відкритий ключ RSA сервера на незашифрованому з'єднанні.

Початкове рукостискання відкриває плагін автентифікації, оголошений сервером. Декодер X.509 витягує беззнаковий модуль та експоненту з відкритого ключа RSA у кодуванні DER. Драйвер з'єднання також вимагає потоковий адаптер MySQL для завершення автентифікації.

## Поверхня мережевого протоколу {#wire-protocol-surface}

Будівники та парсери кадрів містяться в `core.database.mysql.wire`:

| Модуль | Поверхня |
|---|---|
| `wire.frame` | `try_parse_packet` повертає `None`, доки кадр неповний. Для повного кадру `outcome.into_parts()` повертає пакет і кількість байтів, які треба спожити зі входу. `MysqlPacket.sequence()` і `payload()` відкривають порядковий байт і корисне навантаження. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, байти типів полів `MY_TYPE_*` та кодери параметрів для бінарного протоколу EXECUTE |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Прапори можливостей (`CAP_*`), прапори стану (`STATUS_*`), опкоди `COM_*`, `SPINDLE_CLIENT_FLAGS` |

Декодер пакетів перевіряє мінімальну довжину заголовка перед зчитуванням його тега (`MyFrameError` реалізує `Display`, `Debug`, `PartialEq` і `Eq`). Зіставляйте `MyFrameError.FeShort { wanted, available }` для урізаного заголовка. Коли тег належить іншому типу пакета, `MyFrameError.FeUnexpectedHeader { expected, actual }` містить обидва мережеві байти.

Набір можливостей `SPINDLE_CLIENT_FLAGS` узгоджує всі 11 прапорів:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH | CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB | CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF | CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Потокове завантаження локального файлу (local infile) {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` надсилає переданий SQL актору з'єднання та чекає на його підтвердження перед поверненням записувача. Виклик `writer.cancel(&reason).await` доставляє цю причину актору та чекає на окрему відповідь про скасування. Якщо поштова скринька запитів або канал відповіді закривається під час відкриття, виклик повертає `DbError.Adapter` із кодом `ACTOR_CLOSED`.

## Споживання асинхронних подій binlog {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` обгортає наявний потік. Його `next_change().await` повертає `BcTableMap`, коли надходить схема. Для події рядка він повертає `BcRowsRaw`, доки відповідний ідентифікатор таблиці не матиме схеми, а потім `BcRowsDecoded` із рядками та знімком їхньої схеми. Пізніша карта таблиці для того самого ідентифікатора керує наступними рядками. Раніше декодована зміна зберігає свій початковий знімок. Помилка декодування рядка повертає `BcTerminated`, а непов'язані події зберігають своє початкове корисне навантаження в `BcOther`.

## Асинхронне завершення binlog {#asynchronous-binlog-shutdown}

`AsyncMysqlBinlogStream` та його клони споживають один потік подій. Виклик `close().await` запитує завершення роботи, перериває очікувальне читання із сокета та спорожняє непрочитані події. Кожен клон отримує той самий термінальний результат. Серверна помилка або помилка декодування, про яку вже повідомив `next_event_message()`, також доступна з `close()`. Знищення останнього дескриптора запитує завершення роботи й перериває читання.

Коли черга подій binlog заповнена, обробник поступається виконанням, доки читач не звільнить місце. Події зберігають мережевий порядок. В інтерпретаторі читання з бездіяльного серверного сокета все ще може займати потік, що надіслав запит.

## Алгебра множин GTID і реплікація з відновленням зі зміщення {#gtid-set-algebra-and-resume-from-offset-replication}

Модуль `core.database.mysql.gtid` (реекспортується з `core.database.mysql`)
реалізує канонічний парсинг множин GTID MySQL, форматування, алгебру множин
і бінарну мережеву серіалізацію для `COM_BINLOG_DUMP_GTID` і подій
`ET_PREVIOUS_GTIDS`.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Суворий парсинг: повертає DbError у разі некоректних UUID або інтервалів
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Елемент | Сигнатура / Методи | Примітки |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Включний інтервал у пам’яті `[start, end]` (`end >= start`); у бінарному протоколі перетворюється на напіввідкритий `[start, end + 1)` |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Відсортовані, неперетинні, максимально злиті інтервали для кожного UUID джерела |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Канонічна множина, відсортована за UUID, із повною алгеброю множин |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Повний цикл для текстового формату MySQL `uuid:1-100:200`; повертає `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` і `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Реекспортовані як `encode_gtid_wire` / `decode_gtid_wire` для бінарних корисних навантажень `COM_BINLOG_DUMP_GTID` (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Структурована початкова позиція, яку споживають `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` і `BinlogConfig.from_gtid` |

Під час завантаження контрольних точок із тривалого сховища віддавайте перевагу
`BinlogConfig.try_from_gtid_text(server_id, text)` або
`BinlogConfig.from_gtid_set(server_id, set)`; `BinlogConfig.from_gtid` мовчки
повертається до порожнього `GtidSet` у разі помилки парсингу.

## Поточні обмеження {#current-limitations}

* Із `MtmDisable` потік читає та записує TCP напряму. Оновлення до TLS споживає з'єднання. Зашифровані з'єднання вимагають провайдера часу виконання для рукостискання та операцій над записами.
* Виявлення топології групової реплікації та маршрутизація читання primary/secondary не реалізовані.

Див. також: [stdlib → database](./database.md) щодо крос-вендорної поверхні та [stdlib → database (postgres)](./database-postgres.md) щодо спорідненої реалізації.
