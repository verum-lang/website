---
sidebar_position: 43
title: "core.database.mysql — драйвер MySQL 8 на чистом Verum"
description: "Реализация бинарного протокола MySQL 8 на чистом Verum — без libmysqlclient, без FFI-прослойки. Аффинные транзакции, подготовленные запросы COM_STMT_PREPARE/EXECUTE, аутентификация caching_sha2_password, алгебра множеств GTID и потоковая передача CDC из binlog."
status: partial
status_detail: "Ring 5 (доменный уровень). Покрытие в интерпретаторе в core-tests/database/mysql включает auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder и wire/{backend, frame, frontend, types}; живая асинхронная потоковая передача binlog и сетевые пути требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/ru/docs/stdlib/database-mysql"
---

# `core.database.mysql` — драйвер MySQL 8 на чистом Verum {#core-database-mysql-pure-verum-mysql-8-driver}

**Ring 5 (`domain`) — Драйвер бинарного протокола MySQL 8.0 на чистом Verum**

`core.database.mysql` — кодовое имя **spindle (бэкенд mysql)** — это
реализация бинарного протокола MySQL 8.0 на чистом Verum. Его кодировщик
и декодер не используют FFI-прослойку над `libmysqlclient`. Это не снимает
зависимостей нижележащей [сетевой среды выполнения](./net.md).

Адаптер реализует кросс-вендорные протоколы, определённые в
`core.database.common.protocol` (`Adapter`, `Connection`, аффинный
`Transaction`, `Pool`, `Row`, `Params`), благодаря чему код обработчиков
переносим между бэкендами SQLite / Postgres / MySQL — см.
[таблицу паритета возможностей между вендорами](./database#postgres-mysql-parity-surface).

## Выбор поверхности драйвера MySQL {#choosing-a-mysql-driver-surface}

| Задача | Что использовать | Основная поверхность |
| --- | --- | --- |
| Синхронные запросы, аутентификация `caching_sha2_password` и явный пулинг | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Неблокирующие асинхронные соединения, пулы, кэшированные подготовленные сеансы и типизированные дескрипторы | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Явные или ограниченные обратным вызовом транзакции, уровни изоляции и точки сохранения | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Параметризованные подготовленные запросы бинарного протокола (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| Массовая загрузка `LOAD DATA LOCAL INFILE`, потоковый CDC из binlog и контрольные точки GTID | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| Бинарный `DECIMAL` MySQL и декодирование пространственных данных WKB/EWKB → GeoJSON | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Вендоронезависимый код, переносимый между SQLite, PostgreSQL и MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Быстрый старт {#quick-start}

### Чистый построитель конфигурации (запускается без сервера БД) {#pure-mysql-config}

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

### Подключение и выполнение запроса {#connecting-and-querying}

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

## Архитектурные слои {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  ПУБЛИЧНЫЙ API        MysqlConnection, MysqlTransaction   │
├─────────────────────────────────────────────────────────────┤
│ L6  СЕАНС                подготовленные запросы (бин. прот.) │
├─────────────────────────────────────────────────────────────┤
│ L5  КОМАНДЫ              COM_QUERY / COM_STMT_PREPARE /      │
│                          EXECUTE / CLOSE / RESET / PING       │
├─────────────────────────────────────────────────────────────┤
│ L4  АУТЕНТИФИКАЦИЯ       caching_sha2_password (по умолч.)   │
├─────────────────────────────────────────────────────────────┤
│ L3  КАДРЫ ПРОТОКОЛА      MysqlPacket (с префиксом длины)     │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  через core.net.tls                  │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  через core.net.tcp.TcpStream        │
└─────────────────────────────────────────────────────────────┘
```

## Открытие соединения {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` принимает пять полей подключения позиционно.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` принимает ЧИСЛОВОЙ id сортировки (collation), а не имя —
// по умолчанию используется 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Или, для временного локального экземпляра:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Владеемый `MysqlConfig` реализует `Send` и может быть перемещён в поток,
открывающий соединение.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` возвращает
дескриптор после аутентификации. Его клоны разделяют идентификатор соединения из
приветствия сервера. Воркер сохраняет счётчик затронутых строк, полученный от
сервера. `cancel_running_query().await` открывает второе соединение с исходными
учётными данными и отправляет `KILL QUERY` с этим идентификатором.
`close().await` отправляет `COM_QUIT` в основном сеансе.

`with_connect_timeout_ms` задаёт бюджет времени на TCP-подключение в
миллисекундах. По умолчанию это 10 000. Истёкшая попытка подключения
возвращает `DbError.TimedOut` с фазой `TpConnect`. Отклонённое подключение
возвращает `DbError.ConnectionFailed` с причиной `CekConnectRefused`.

`AsyncMysqlPool.launch` принимает положительный максимум и минимум в пределах
от нуля до этого максимума. Нулевой минимум запускает пустой пул и откладывает
первое подключение до выдачи из пула. Недопустимый размер возвращает ошибку
адаптера `ASYNC_POOL` ещё до открытия соединения.

Выдачи из синхронного `MysqlPool` требуют явного освобождения со статусом
исправности или отбрасывания. `AsyncMysqlPoolGuard` использует другой путь
возврата на базе каналов; аффинное владение само по себе не обеспечивает
автоматическую очистку. См. [пулы соединений и освобождение](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` возвращает `Database<AsyncMysqlPool, DbReadWriteTx>`.
Подключите `AsyncMysqlTransactions` из `core.database.mysql`, чтобы вызывать
`begin().await` или `begin_with_opts(&opts).await`. Оба вызова возвращают
`AsyncMysqlTxScope`. Выполняйте операторы на `tx.conn_ref()` и завершайте
область с помощью `tx.commit().await` или `tx.rollback().await`.

Подключите `AsyncMysqlReadDatabase` для `query_simple` и `AsyncMysqlWriteDatabase`
для `execute_simple`. Дескриптор `DbRead` может выполнять запросы строк. Для
запуска транзакции требуется `CanTx`, а для выполнения записи — `CanWrite`.

Выполнение простого запроса возвращает `MySimpleQueryResult`. Вызовите
`result.rows()`, чтобы заимствовать строки в порядке, возвращённом сервером.
Запрос без подходящих строк возвращает пустой список.

## Аффинная `MysqlTransaction` {#affine-mysqltransaction}

`MysqlTransaction` объявлена как `affine` без требования `@must_consume`: она
допускает не более одного потребляющего использования. Вызывающая сторона
должна явно завершать ручные транзакции через `commit_tx` или `rollback_tx` и
обрабатывать возвращённую ошибку. Модификатор не отклоняет каждый забытый
терминальный вызов и не обеспечивает очистку при выходе из области видимости.
См. [владение транзакциями и ограничения очистки](./database#affine-transaction).

`with_transaction` пытается выполнить фиксацию при обычном результате `Ok`
коллбэка и откат по мере возможности при `Err`, сохраняя исходную ошибку тела,
если откат также не удался. Она не устанавливает защиту от паники или отмены.
Терминальные вызовы потребляют токен даже при ошибке; восстановите или
отбросьте соединение перед повторным использованием. Ниже приведены
параметры, специфичные для MySQL:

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

`MyTxOpts` держит свои поля приватными и выбирает уровень изоляции и режим доступа через `my_tx_opts_default()`, `.with_isolation(...)` и `.with_mode(...)`:

| Параметр | Значения |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (по умолчанию в драйвере), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (по умолчанию), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` возвращает две команды в порядке их выполнения.
Например, параметры serializable read-only формируют
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE`, за которой следует
`START TRANSACTION READ ONLY`. Синхронный драйвер дожидается первого ответа,
прежде чем отправить вторую команду по тому же соединению. Асинхронный драйвер
выполняет оба шага в одном запросе актора. Оба возвращают дескриптор
транзакции только после того, как сервер примет обе команды. Настройка изоляции
действует только для следующей транзакции. [Характеристики транзакций MySQL](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Подготовленные запросы (бинарный протокол) {#prepared-statements-binary-protocol}

В 3–5 раз быстрее текстового протокола `COM_QUERY` на повторяющихся запросах
И единственная безопасная поверхность для параметризованных значений
(конкатенация в текстовом протоколе открывает путь к SQL-инъекциям).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int создаёт SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` и `invalidate(&sql)` сравнивают исходный текст
SQL. Пробелы внутри строкового литерала в кавычках учитываются.
`insert(statement)` использует SQL, записанный в подготовленном операторе, и
возвращает любой вытесненный серверный дескриптор, чтобы вызывающая сторона
могла его закрыть.

`AsyncMysqlPreparedSession.query_cached` хранит подготовленные операторы для
одного физического соединения. Клоны этого соединения могут использовать тот же
сеанс. Если MySQL возвращает `ER_UNKNOWN_STMT_HANDLER` (1243), сеанс повторно
подготавливает SQL и выполняет его один раз с исходными значениями параметров.
Повторная ошибка 1243 или любая другая ошибка выполнения передаётся вызывающей
стороне.

`StmtParam` охватывает набор типов бинарного протокола:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // UTF-8 с префиксом длины
    | SpBlob(List<Byte>);    // сырые байты с префиксом длины
```

Константы `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) покрывают байты типов полей
на сетевом уровне.

`typed_prepared_rows(&result, &stmt)` преобразует каждую строку с использованием
типов столбцов, сохранённых при подготовке оператора. Пустой результат даёт
пустой список. Чтобы декодировать одну сырую строку, возвращённую
`parse_binary_row`, используйте `typed_prepared_row(&row, &column_types)`.

Читатель пакетов считывает префикс длины для каждого поля переменной ширины.
Типизированный декодер сохраняет позиции `NULL`, считывает знаковые целые и
поля с плавающей запятой IEEE, а содержимое `BLOB` возвращает как байты.
Строковое поле возвращает текст для корректного UTF-8 и байты для иных данных.
Строка, в которой количество значений не совпадает с числом типов столбцов,
возвращает `PREPARED_ROW_ARITY`. Числовая ячейка некорректного размера
возвращает `PREPARED_CELL`.

Вызов `execute_prepared` с неверным числом параметров возвращает
`DbError.Adapter` с кодом `PARAM_COUNT_MISMATCH`.

Учитывается флаг `CAP_DEPRECATE_EOF`: MySQL 8+ опускает промежуточные пакеты
EOF между `ColumnDefinitions`, поэтому драйвер условно вызывает `recv_packet`
для EOF только тогда, когда эта возможность НЕ согласована.

## Декодирование типизированных строк binlog {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` считывает разделяемый срез
значений столбцов binlog. Передайте `row.as_slice()` в `T.from_mysql_row`,
когда у вас есть `DecodedRow`. Чтобы декодировать один столбец, вызовите
`decode_field<T>(row.as_slice(), index)`. Индексация начинается с нуля.
Декодер получает представление исходной строки из одного столбца. Индекс
меньше нуля или выходящий за пределы последнего столбца возвращает
`DbError.Adapter` с кодом `MYSQL_TYPED_ROW_DECODE`.

## Декодирование пространственной геометрии (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` декодирует бинарные геометрические значения, передаваемые в столбцах MySQL `GEOMETRY` и событиях строк binlog, в объекты `JsonValue` формата RFC 7946 GeoJSON (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` и `GeometryCollection`):

- `decode_wkb(bytes)` и `decode_ewkb(bytes)` обрабатывают заголовки порядка байтов как little-endian (`1`), так и big-endian (`0`) (включая вложенные геометрии со смешанным порядком байтов), флаги старших битов типа PostGIS EWKB (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`) и смещения ISO WKB Z/M/ZM (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` разбирает 4-байтный little-endian префикс SRID MySQL перед телом WKB и добавляет поле `crs` в формате EPSG при ненулевом SRID (сохраняя внутренний EWKB SRID, если он уже присутствует).
- Усечённые буферы, недопустимые маркеры порядка байтов и неизвестные коды типов геометрии возвращают `DbError.Adapter` с кодом `WKB_DECODE`.

## Бинарные поля decimal {#binary-decimal-fields}

`core.database.mysql.decimal_codec` записывает знаковые значения `Decimal` и
`BigDecimal` в поле MySQL `DECIMAL(precision, scale)` через
`encode_mysql_decimal` и `encode_mysql_decimal_from_bigdecimal`. Обе функции
возвращают `Bool`. Они усекают лишние дробные разряды в сторону нуля и
возвращают `false`, если целая часть превышает ширину столбца.

`mysql_decimal_byte_length` возвращает размер поля в байтах или ноль для
недопустимого объявления. Точность (`precision`) лежит в диапазоне от 1 до 65,
а масштаб (`scale`) — от 0 до 30, но не больше точности.
`decode_mysql_decimal_to_bigdecimal` сохраняет знаковый коэффициент и
объявленный масштаб. Усечённое поле, недопустимое объявление или группа цифр,
слишком большая для своей ширины, возвращает `DbError`. События строк binlog
используют тот же декодер полей. [Формат хранения DECIMAL в MySQL](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## Аутентификация `caching_sha2_password` {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — плагин по умолчанию в MySQL 8.
Порядок работы:

1. Сервер отправляет скремблированный вызов (challenge) в начальном пакете
   Handshake.
2. Клиент вычисляет `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Сервер с кэшированным верификатором пароля может вернуть
   `AuthMoreData(0x03)`, за которым следует пакет OK. `AuthMoreData(0x04)`
   запрашивает полную аутентификацию. Драйвер отправляет пароль внутри TLS или
   запрашивает открытый ключ RSA сервера при незашифрованном соединении.

Начальное рукопожатие раскрывает плагин аутентификации, объявленный сервером.
Декодер X.509 извлекает беззнаковый модуль и экспоненту из открытого ключа RSA
в кодировке DER. Для завершения аутентификации драйверу соединения также
требуется потоковый адаптер MySQL.

## Интерфейс сетевого протокола {#wire-protocol-surface}

Конструкторы и парсеры кадров находятся в `core.database.mysql.wire`:

| Модуль | Интерфейс |
|---|---|
| `wire.frame` | `try_parse_packet` возвращает `None`, пока кадр не завершён. Для завершённого кадра `outcome.into_parts()` возвращает пакет и число байтов для поглощения из входного потока. `MysqlPacket.sequence()` и `payload()` предоставляют порядковый байт и полезную нагрузку. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, байты типов полей `MY_TYPE_*` и кодировщики параметров для бинарного протокола EXECUTE |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Флаги возможностей (`CAP_*`), флаги состояния (`STATUS_*`), опкоды `COM_*`, `SPINDLE_CLIENT_FLAGS` |

Декодер пакетов проверяет минимальную длину заголовка перед чтением его
тега (`MyFrameError` реализует `Display`, `Debug`, `PartialEq` и `Eq`).
Для усечённого заголовка сопоставляйте с `MyFrameError.FeShort { wanted, available }`.
Когда тег принадлежит другому типу пакета, `MyFrameError.FeUnexpectedHeader { expected, actual }`
содержит оба байта сетевого уровня.

Набор возможностей `SPINDLE_CLIENT_FLAGS` согласовывает все 11 флагов:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Потоковая загрузка локального файла (`LOAD DATA LOCAL`) {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` отправляет
переданный SQL актору соединения и ожидает его подтверждения, прежде чем
вернуть писателя. Вызов `writer.cancel(&reason).await` передаёт указанную
причину актору и ожидает отдельного ответа об отмене. Если почтовый ящик
запросов или его канал ответов закрывается во время открытия, вызов
возвращает `DbError.Adapter` с кодом `ACTOR_CLOSED`.

## Чтение асинхронных событий binlog {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` оборачивает существующий поток. Его метод
`next_change().await` возвращает `BcTableMap`, когда приходит схема. Для
события строки он возвращает `BcRowsRaw`, пока для соответствующего
идентификатора таблицы нет схемы, а затем — `BcRowsDecoded` со строками и
снимком их схемы. Более поздний `table map` для того же идентификатора
применяется к последующим строкам. Ранее декодированное изменение сохраняет
свой исходный снимок. Ошибка декодирования строки возвращает `BcTerminated`,
а несвязанные события сохраняют исходную полезную нагрузку в `BcOther`.

## Асинхронное завершение binlog {#asynchronous-binlog-shutdown}

`AsyncMysqlBinlogStream` и его клоны потребляют один поток событий. Вызов
`close().await` запрашивает завершение, прерывает незавершённое чтение из
сокета и опустошает непрочитанные события. Каждый клон получает один и тот же
терминальный результат. Ошибка сервера или декодирования, о которой уже
сообщил `next_event_message()`, также доступна через `close()`. Удаление
последнего дескриптора запрашивает завершение и прерывает чтение.

Когда очередь событий binlog заполнена, воркер уступает управление, пока
читатель не освободит место. События сохраняют сетевой порядок. В интерпретаторе
чтение из простаивающего серверного сокета всё ещё может занимать отправивший
его поток.

## Алгебра множеств GTID и репликация с возобновлением по смещению {#gtid-set-algebra-and-resume-from-offset-replication}

Модуль `core.database.mysql.gtid` (реэкспортируемый из `core.database.mysql`)
реализует канонический разбор множеств MySQL GTID, форматирование, алгебру
множеств и бинарную сериализацию сетевого уровня для событий
`COM_BINLOG_DUMP_GTID` и `ET_PREVIOUS_GTIDS`.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Строгий разбор: возвращает DbError при некорректных UUID или интервалах
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Элемент | Сигнатура / Методы | Примечания |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Замкнутый интервал в памяти `[start, end]` (`end >= start`); на сетевом уровне преобразуется в полуоткрытый `[start, end + 1)` |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Отсортированные, непересекающиеся, максимально объединённые интервалы на каждый UUID источника |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Каноническое множество с сортировкой по UUID и полной алгеброй множеств |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Преобразование туда и обратно для текстовой формы MySQL `uuid:1-100:200`; возвращает `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` и `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Реэкспортируются как `encode_gtid_wire` / `decode_gtid_wire` для бинарных нагрузок `COM_BINLOG_DUMP_GTID` (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Структурированная начальная позиция, принимаемая `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` и `BinlogConfig.from_gtid` |

При загрузке контрольных точек из постоянного хранилища предпочитайте
`BinlogConfig.try_from_gtid_text(server_id, text)` или
`BinlogConfig.from_gtid_set(server_id, set)`; `BinlogConfig.from_gtid` при
ошибке разбора молча откатывается к пустому `GtidSet`.

## Текущие ограничения {#current-limitations}

* При `MtmDisable` поток читает и пишет в TCP напрямую. Повышение до TLS
  потребляет соединение. Зашифрованные соединения требуют провайдера среды
  выполнения для рукопожатия и операций с записями.
* Определение топологии Group Replication и маршрутизация чтения
  primary/secondary не реализованы.

См. также: [stdlib → database](./database.md) для кросс-вендорного
интерфейса и [stdlib → database (postgres)](./database-postgres.md) для
родственной реализации.
