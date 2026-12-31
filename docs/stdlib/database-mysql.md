---
sidebar_position: 43
title: core.database.mysql — pure-Verum MySQL 8 driver
description: Pure-Verum implementation of the MySQL 8 binary protocol — no libmysqlclient, no FFI shim. Affine transactions, COM_STMT_PREPARE/EXECUTE prepared statements, caching_sha2_password authentication, GTID set algebra, and binlog CDC streaming.
status: partial
status_detail: "Ring 5 (domain). Interpreter coverage in core-tests/database/mysql includes auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder, and wire/{backend, frame, frontend, types}; live async binlog streaming and network paths require separate validation."
---

# `core.database.mysql` — pure-Verum MySQL 8 driver

**Ring 5 (`domain`) — Pure-Verum MySQL 8.0 binary-protocol driver**

`core.database.mysql` — codename **spindle (mysql backend)** — is a
pure-Verum implementation of the MySQL 8.0 binary protocol. Its encoder
and decoder do not use a `libmysqlclient` FFI shim. This does not remove
the dependencies of the underlying [network runtime](./net.md).

The adapter implements the cross-vendor protocols defined in
`core.database.common.protocol` (`Adapter`, `Connection`, affine
`Transaction`, `Pool`, `Row`, `Params`) so handler code is portable
across the SQLite / Postgres / MySQL backends — see
[the cross-vendor capability table](./database#postgres-mysql-parity-surface).

## Choosing a MySQL driver surface {#choosing-a-mysql-driver-surface}

| Need | Reach for | Primary surface |
| --- | --- | --- |
| Synchronous queries, `caching_sha2_password` auth, and explicit pooling | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Non-blocking async connections, pools, cached prepared sessions, and typed handles | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Explicit or callback-scoped transactions, isolation levels, and savepoints | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Parameterised binary protocol prepared statements (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| Bulk `LOAD DATA LOCAL INFILE`, binlog CDC streaming, and GTID checkpointing | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| MySQL binary `DECIMAL` and spatial WKB/EWKB → GeoJSON decoding | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Vendor-neutral code portable across SQLite, PostgreSQL, and MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Quick start {#quick-start}

### Pure configuration builder (runnable without a database server) {#pure-mysql-config}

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

### Connecting and running a query {#connecting-and-querying}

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

## Architectural layers

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLIC API           MysqlConnection, MysqlTransaction   │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              prepared statements (binary proto)  │
├─────────────────────────────────────────────────────────────┤
│ L5  COMMANDS             COM_QUERY / COM_STMT_PREPARE /      │
│                          EXECUTE / CLOSE / RESET / PING       │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 caching_sha2_password (default)     │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE FRAMES          MysqlPacket (length-prefixed)        │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                     │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream           │
└─────────────────────────────────────────────────────────────┘
```

## Opening a connection

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` takes the five connection fields positionally.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` takes the NUMERIC collation id, not a name —
// the default is 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Or, for a throwaway local instance:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

An owned `MysqlConfig` implements `Send` and can move to the thread that opens the connection.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` returns a handle after authentication. Its clones share the connection ID from the server greeting. The worker preserves the server’s affected-row count. `cancel_running_query().await` opens a second connection using the original credentials and sends `KILL QUERY` with that ID. `close().await` sends `COM_QUIT` on the primary session.

`with_connect_timeout_ms` sets the TCP connection budget in milliseconds. The
default is 10,000. An expired connection attempt returns `DbError.TimedOut`
with phase `TpConnect`. A refused connection returns `DbError.ConnectionFailed`
with cause `CekConnectRefused`.

`AsyncMysqlPool.launch` accepts a positive maximum and a minimum between
zero and that maximum. A zero minimum starts an empty pool and defers the first
connection until checkout. An invalid size returns the adapter error
`ASYNC_POOL` before opening a connection.

Synchronous `MysqlPool` checkouts require an explicit healthy or discard
release. `AsyncMysqlPoolGuard` uses a different channel-based return path;
affine ownership does not establish automatic cleanup. See
[connection pools and release](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` returns a `Database<AsyncMysqlPool, DbReadWriteTx>`.
Mount `AsyncMysqlTransactions` from `core.database.mysql` to call `begin().await`
or `begin_with_opts(&opts).await`. Both return an `AsyncMysqlTxScope`. Run statements
on `tx.conn_ref()` and finish the scope with `tx.commit().await` or `tx.rollback().await`.

Mount `AsyncMysqlReadDatabase` for `query_simple` and `AsyncMysqlWriteDatabase` for
`execute_simple`. A `DbRead` handle can query rows. Starting a transaction requires
`CanTx`, and executing a write requires `CanWrite`.

Executing a simple query returns `MySimpleQueryResult`. Call `result.rows()` to borrow
the rows in server order. A query with no matching rows returns an empty list.

## Affine `MysqlTransaction`

`MysqlTransaction` is declared `affine`, with no `@must_consume`
requirement: it permits at most one consuming use. Callers must explicitly
finish manual transactions through `commit_tx` or `rollback_tx` and handle
the returned error. The modifier does not reject every forgotten terminal
call or establish scope-exit cleanup. See
[transaction ownership and cleanup limits](./database#affine-transaction).

`with_transaction` attempts commit on an ordinary `Ok` callback result and
best-effort rollback on `Err`, retaining the original body error if rollback
also fails. It does not install a panic or cancellation guard. Terminal
calls consume the token even on error; recover or discard the connection
before reuse. MySQL-specific options follow:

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

`MyTxOpts` keeps its fields private and selects the isolation level and access mode via `my_tx_opts_default()`, `.with_isolation(...)`, and `.with_mode(...)`:

| Option | Values |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (driver default), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (default), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` returns the two commands in execution order.
For example, serializable read-only options produce
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` followed by
`START TRANSACTION READ ONLY`. The synchronous driver waits for the first
reply before sending the second command on the same connection. The async
driver performs both steps in one actor request. Both return a transaction
handle only after the server accepts both commands. The isolation setting
applies only to the next transaction. [MySQL transaction characteristics](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Prepared statements (binary protocol)

3–5× faster than `COM_QUERY` text protocol on repeated queries
AND the only safe surface for parameterised values (text-protocol
concatenation invites SQL injection).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int emits SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` and `invalidate(&sql)` compare the original SQL
text. Whitespace inside a quoted value is significant. `insert(statement)`
uses the SQL recorded by the prepared statement and returns any displaced
server handle for the caller to close.

`AsyncMysqlPreparedSession.query_cached` keeps prepared statements for one
physical connection. Clones of that connection can use the same session.
If MySQL returns `ER_UNKNOWN_STMT_HANDLER` (1243), the session prepares the
SQL again and executes it once with the original parameter values. A second
1243 or any other execution error reaches the caller.

`StmtParam` covers the binary-protocol type set:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // length-encoded UTF-8
    | SpBlob(List<Byte>);    // length-encoded raw bytes
```

`MY_TYPE_*` constants (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) cover the field-
type wire bytes.

`typed_prepared_rows(&result, &stmt)` converts every row using the column
types recorded when the statement was prepared. An empty result produces an
empty list. To decode a single raw row returned by `parse_binary_row`, use
`typed_prepared_row(&row, &column_types)`.

The packet reader consumes the length prefix for each variable-width field.
The typed decoder preserves NULL positions, reads signed integer and IEEE
floating-point fields, and returns BLOB contents as bytes. A string field
returns text for valid UTF-8 and bytes for other input. A row with a different
number of values and column types returns `PREPARED_ROW_ARITY`. An incorrectly
sized numeric cell returns `PREPARED_CELL`.

A call to `execute_prepared` with the wrong number of parameters returns
`DbError.Adapter` with code `PARAM_COUNT_MISMATCH`.

CAP_DEPRECATE_EOF aware: MySQL 8+ skips intermediate EOF packets
between ColumnDefinitions, so the driver conditionally `recv_packet`
an EOF only when the capability is NOT negotiated.

## Decoding typed binlog rows

`core.database.mysql.typed_row.MysqlTypedRow` reads a shared slice of binlog
column values. Pass `row.as_slice()` to `T.from_mysql_row` when you have a
`DecodedRow`. To decode one column, call `decode_field<T>(row.as_slice(), index)`.
Indices start at zero. The decoder receives a one-column view of the original
row. An index below zero or beyond the last column returns `DbError.Adapter`
with code `MYSQL_TYPED_ROW_DECODE`.

## Spatial geometry decoding (WKB / EWKB → GeoJSON)

`core.database.mysql.wkb_decoder` decodes binary geometry values carried in MySQL `GEOMETRY` columns and binlog row events into RFC 7946 GeoJSON `JsonValue` objects (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon`, and `GeometryCollection`):

- `decode_wkb(bytes)` and `decode_ewkb(bytes)` handle both little-endian (`1`) and big-endian (`0`) byte-order headers (including mixed-endian nested geometries), PostGIS EWKB high-bit type flags (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`), and ISO WKB Z/M/ZM offsets (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` parses MySQL's 4-byte little-endian SRID prefix before the WKB body and attaches an EPSG `crs` member when the SRID is non-zero (preserving any inner EWKB SRID when already present).
- Truncated buffers, invalid byte-order markers, and unknown geometry type codes return `DbError.Adapter` with code `WKB_DECODE`.

## Binary decimal fields

`core.database.mysql.decimal_codec` writes signed `Decimal` and `BigDecimal` values to a MySQL `DECIMAL(precision, scale)` field through `encode_mysql_decimal` and `encode_mysql_decimal_from_bigdecimal`. Both return a `Bool`. They truncate excess fractional digits toward zero and return `false` if the integer part exceeds the column width.

`mysql_decimal_byte_length` returns the field size in bytes, or zero for an invalid declaration. Precision ranges from 1 to 65 and scale ranges from 0 to 30, up to the precision. `decode_mysql_decimal_to_bigdecimal` preserves the signed coefficient and declared scale. A truncated field, an invalid declaration or a digit group too large for its width returns a `DbError`. Binlog row events use the same field decoder. [MySQL DECIMAL storage format](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## `caching_sha2_password` authentication

`core.database.mysql.auth.caching_sha2` — MySQL 8 default plugin.
Path:

1. Server sends scrambled challenge in initial Handshake.
2. Client computes `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. A server with a cached password verifier can return `AuthMoreData(0x03)`
   followed by an OK packet. `AuthMoreData(0x04)` requests full authentication.
   The driver sends the password inside TLS or requests the server's RSA
   public key on a plaintext connection.

The initial handshake exposes the authentication plugin advertised by the
server. The X.509 decoder extracts the unsigned modulus and exponent from a
DER-encoded RSA public key. The connection driver also requires the MySQL
stream adapter to complete authentication.

## Wire-protocol surface

Frame builders + parsers live under `core.database.mysql.wire`:

| Module | Surface |
|---|---|
| `wire.frame` | `try_parse_packet` returns `None` while a frame is incomplete. For a complete frame, `outcome.into_parts()` returns the packet and the number of bytes to consume from the input. `MysqlPacket.sequence()` and `payload()` expose the sequence byte and payload. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, `MY_TYPE_*` field-type bytes, and param encoders for the binary-EXECUTE protocol |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Capability flags (`CAP_*`), status flags (`STATUS_*`), `COM_*` opcodes, `SPINDLE_CLIENT_FLAGS` |

A packet decoder checks the minimum header length before reading its tag (`MyFrameError` implements `Display`, `Debug`, `PartialEq`, and `Eq`). Match `MyFrameError.FeShort { wanted, available }` for a truncated header. When the tag belongs to another packet type, `MyFrameError.FeUnexpectedHeader { expected, actual }` carries both wire bytes.

The capability set `SPINDLE_CLIENT_FLAGS` negotiates all 11 flags:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Streaming a local infile

`load_data_local_async(&conn, &sql, chunk_capacity).await` sends the supplied SQL to the connection actor and waits for its acknowledgement before returning a writer. Calling `writer.cancel(&reason).await` delivers that reason to the actor and waits for a separate cancellation reply. If the request mailbox or its reply channel closes during opening, the call returns `DbError.Adapter` with code `ACTOR_CLOSED`.

## Consuming asynchronous binlog events

`attach_table_map_cache(stream)` wraps an existing stream. Its `next_change().await` returns `BcTableMap` when a schema arrives. For a row event it returns `BcRowsRaw` until the matching table ID has a schema, then `BcRowsDecoded` with the rows and their schema snapshot. A later table map for the same ID governs subsequent rows. An earlier decoded change keeps its original snapshot. A row decoding error returns `BcTerminated`, and unrelated events retain their original payload in `BcOther`.

## Asynchronous binlog shutdown

An `AsyncMysqlBinlogStream` and its clones consume one event stream. Calling `close().await` requests shutdown, interrupts an outstanding socket read, and drains unread events. Each clone receives the same terminal result. A server or decoding error already reported by `next_event_message()` is also available from `close()`. Dropping the last handle requests shutdown and interrupts the read.

When the binlog event queue is full, the worker yields until a reader makes room. Events retain their wire order. In the interpreter, reading from an idle server socket can still occupy the submitting thread.

## GTID set algebra and resume-from-offset replication

`core.database.mysql.gtid` (re-exported from `core.database.mysql`)
implements canonical MySQL GTID set parsing, formatting, set algebra,
and binary wire serialization for `COM_BINLOG_DUMP_GTID` and
`ET_PREVIOUS_GTIDS` events.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Strict parse: returns DbError on malformed UUIDs or intervals
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Item | Signature / Methods | Notes |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Inclusive in-memory `[start, end]` interval (`end >= start`); translated to half-open `[start, end + 1)` on the binary wire |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Sorted, non-overlapping, maximally merged intervals per source UUID |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Canonical UUID-sorted set with full set algebra |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Round-trips MySQL's `uuid:1-100:200` textual form; surfaces `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL`, and `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Re-exported as `encode_gtid_wire` / `decode_gtid_wire` for `COM_BINLOG_DUMP_GTID` binary payloads (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Structured start position consumed by `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text`, and `BinlogConfig.from_gtid` |

Prefer `BinlogConfig.try_from_gtid_text(server_id, text)` or
`BinlogConfig.from_gtid_set(server_id, set)` when loading checkpoints
from durable storage; `BinlogConfig.from_gtid` silently falls back to an
empty `GtidSet` on parse error.

## Current limitations

* With `MtmDisable`, the stream reads and writes TCP directly. A TLS
  upgrade consumes the connection. Encrypted connections require a
  runtime provider for the handshake and record operations.
* Group replication topology detection and primary/secondary read
  routing are not implemented.

See also: [stdlib → database](./database.md) for the
cross-vendor surface, and
[stdlib → database (postgres)](./database-postgres.md) for the
sister implementation.
