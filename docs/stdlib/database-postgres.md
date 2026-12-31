---
sidebar_position: 42
title: core.database.postgres — pure-Verum PostgreSQL driver
description: Pure-Verum implementation of the PostgreSQL v3 wire protocol — no libpq, no FFI shim. Affine transactions, query cancellation, LISTEN/NOTIFY, COPY streaming, SCRAM-SHA-256 auth, extended protocol with prepared-statement cache.
status: partial
status_detail: "Ring 5 (domain). Interpreter coverage in core-tests/database/postgres includes auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/*, and async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; live network I/O and native AOT parity require separate validation."
---

# `core.database.postgres` — pure-Verum PostgreSQL driver

**Ring 5 (`domain`) — Pure-Verum PostgreSQL v3 wire-protocol driver**

`core.database.postgres` — codename **spindle (postgres backend)** —
is a pure-Verum implementation of PostgreSQL's v3 wire protocol.
The protocol encoder and decoder are written in Verum, without a `libpq`
FFI shim. This does not remove the dependencies of the underlying
[network runtime](./net.md).

The adapter implements the cross-vendor protocols defined in
`core.database.common.protocol` (`Adapter`, `Connection`, affine
`Transaction`, `Pool`, `Row`, `Params`) so handler code is portable
across the SQLite / Postgres / MySQL backends — see
[the cross-vendor capability table](./database#postgres-mysql-parity-surface).

## Choosing a PostgreSQL driver surface {#choosing-a-postgres-driver-surface}

| Need | Reach for | Primary surface |
| --- | --- | --- |
| Synchronous single-connection queries, SCRAM auth, and explicit pooling | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Non-blocking async queries, connection pools, and typed database handles | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Explicit or callback-scoped ACID transactions and savepoints | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| High-throughput prepared statements, client-side pipelining, and bulk `COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Real-time pub/sub notifications (`LISTEN`/`NOTIFY`), base backups, and logical CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Vendor-neutral code portable across SQLite, PostgreSQL, and MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Quick start {#quick-start}

### Pure configuration builder (runnable without a database server) {#pure-pg-config}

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

### Connecting and running a query {#connecting-and-querying}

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

## Architectural layers

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLIC API           PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  EXTENDED PROTOCOL    Parse / Bind / Execute / Sync;      │
│                          per-connection prepared cache       │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 SCRAM-SHA-256-PLUS, channel bind    │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE FRAMES          frontend / backend / message types  │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  via core.net.tls                    │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  via core.net.tcp.TcpStream          │
└─────────────────────────────────────────────────────────────┘
```

## Opening a connection

Plaintext interpreter connections support SCRAM authentication, prepared
queries, binary and text parameters, SQL-error recovery, and explicit close.
Rejected authentication and TLS refusal also release their TCP sockets.

Interpreter validation covers the registry's PostgreSQL storage path: writes
and reads across fresh processes, exact stored bytes, identical retries,
conflicting records and competing writers under a restricted publisher role.
This establishes the tested storage behavior; complete HTTP publishing, crash
recovery and sustained pooled-session reuse still require application validation.
PostgreSQL-backed registry publishing is not ready for production.
Native compilation still rejects packed-array reads across control flow.
TLS connections require separate end-to-end validation.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` takes the five connection fields positionally.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Or, for a throwaway local instance:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

An owned `PgConfig` implements `Send` and can move to the thread that opens the connection.

`AsyncPgPool.launch` accepts a positive maximum and a minimum between
zero and that maximum. A zero minimum starts an empty pool and defers the first
connection until checkout. An invalid size returns the adapter error
`ASYNC_POOL` before opening a connection.

Synchronous `PgPool` checkouts require an explicit healthy or discard
release. Async guards have separate channel-based return paths; automatic
cleanup is not established by their affine declaration. See
[connection pools and release](./database#connection-pools-and-release).

`async_database_from_pool(pool)` returns a `Database<AsyncPgPool, DbReadWriteTx>`.
Mount `AsyncPgTransactions` from `core.database.postgres` to call `begin().await`
or `begin_with_opts(&opts).await`. Both return an `AsyncPgTxScope`. Run statements
on `tx.conn_ref()` and finish the scope with `tx.commit().await` or `tx.rollback().await`.

Mount `AsyncPgReadDatabase` for `query_simple` and `AsyncPgWriteDatabase` for
`execute_simple`. A `DbRead` handle can query rows. Starting a transaction requires
`CanTx`, and executing a write requires `CanWrite`.

## Affine `PgTransaction`

`PgTransaction` follows the same declared affine discipline as the SQLite
handle: at most one consuming use, with no `@must_consume` requirement.
Callers must finish manual transactions through `commit_tx` or `rollback_tx`
and handle errors; an unused handle is not rejected merely because it is
affine. See [transaction ownership and cleanup limits](./database#affine-transaction).

`with_transaction` attempts commit after the callback returns `Ok`, or
best-effort rollback after `Err`. A rollback failure does not replace the
original body error. Panic and cancellation cleanup are not established by
this helper or by the affine declaration.

The async transaction API returns an `AsyncPgTransaction` after the connection
actor acknowledges `BEGIN`. Commit and rollback consume that token. The
transaction and savepoint helpers return an adapter error with code
`ACTOR_CLOSED` if the mailbox rejects a request or the reply channel closes.
If a reply is lost after submission, the caller cannot infer the database
outcome from that error.

`core.database.postgres.async_connection.connect(&cfg, capacity).await` returns the handle after the server reaches `ReadyForQuery`. Clones submit requests to the same primary session. `execute(&sql).await` returns the server’s command tag. `cancel_running_query().await` opens a separate socket and sends the process ID and secret from `BackendKeyData`. If the server omitted the key, cancellation returns `CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Recommended — callback combinator.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` keeps its fields private and builds transaction options via `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)`, and `.with_deferrable(...)`:

| Option | Values |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (default), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (default), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (default), `PgDfDeferrable`, `PgDfNotDeferrable` |

Defence-in-depth: `commit_tx` checks `conn.tx_status()` (driven by
every server-side `ReadyForQuery`) and refuses to fire if the
connection is in `TxFailedTransaction` (Postgres requires ROLLBACK
after error) or `TxIdle` (no tx in progress) — surfaces
`DbMisuse(...)` rather than emitting the silent-warning NOTICE.

`rollback_tx` returns `Ok` immediately for `TxIdle`, where the server has
already ended the transaction. Otherwise it sends `ROLLBACK`, which can
fail. Both terminal functions consume the handle even when they return an
error; recover or discard the connection before reuse instead of attempting
to reuse that token. In manual code, handle query errors before returning
so that an early `?` does not skip the rollback attempt.

## Query cancellation

Postgres protocol §6.1.7: cancellation must travel on a *separate*
TCP connection (the original socket is held busy by the active
query). The driver captures `(process_id, secret_key)` from the
startup `BackendKeyData` frame and offers two entry points:

```verum
// Convenience — uses the connection's stored backend_key.
conn.cancel_running_query(&"localhost", 5432)?;

// Standalone — for callers that hold the tuple outside a PgConnection
// (pool reservations, supervisor watchdogs, audit-log replay).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Pass `Maybe.Some(local_addr)` to bind the cancellation socket to a local endpoint.
With `Maybe.None`, the operating system chooses the source address. Both forms
resolve the hostname and port together, including IPv6 literals. A successful
return means the driver wrote the complete request. PostgreSQL sends no reply
and may already have completed the query.

`PgConnection.cancel_running_query` uses the primary connection’s local IP
and IPv6 interface scope when available. The operating system allocates a
separate local port for the cancellation socket so the primary session can
remain connected.

## LISTEN / NOTIFY

```verum
// Subscribe.
conn.listen(&"orders_channel")?;

// Publish (single-quote-escapes the payload per SQL standard).
conn.notify(&"orders_channel", &"order_id=42")?;

// Drain all pending wire-level NotificationResponse entries.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Block until at least one notification arrives on the connection.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` is the internal wire frame (its fields are private and its accessors are scoped to `core.database.postgres`). For application-level pub/sub with public `channel`, `payload`, and `sender_pid` fields on `Notification`, use `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (sync) or `connect_listener_async` / `AsyncPgListener` (async, see [Asynchronous listeners and base backups](#asynchronous-listeners-and-base-backups)).

Implementation: `read_message` auto-demuxes `BmNotification(...)`
frames into `conn.notifications` whenever the server pushes one
between query rounds.  Higher-level callers see only synchronous
response streams; notifications accumulate transparently.

## COPY FROM / TO — bulk-streaming

5–10× faster than even pipelined `INSERT` for bulk ingest because
the server skips per-row Parse+Bind round-trips:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Bulk ingest — one row per List<Text> entry, tab-separated.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Bulk export.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Driver methods on PgConnection (lower-level):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — auto-newline-terminates
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — abort mid-stream
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## SCRAM-SHA-256-PLUS authentication

`core.database.postgres.auth.scram` implements SCRAM-SHA-256 and verifies
the server signature before authentication succeeds. When TLS is active and
the server offers `SCRAM-SHA-256-PLUS`, the driver uses the server certificate
hash for channel binding; a missing certificate hash fails authentication.

The client requires ordered nonce, salt and iteration attributes, rejects
unsupported mandatory extensions and duplicate authentication attributes,
and requires the server nonce to extend the client nonce. Malformed challenges
leave the client in its failed state. Independent cryptographic vectors cover
plain and channel-bound proofs and server verification.

Cleartext-password and MD5 challenges are rejected at runtime. A server that
uses `trust` can send authentication success without a password challenge;
configure the server to require SCRAM. There is no `@allow_legacy_auth` opt-in.

`PgConfig.with_connect_timeout_ms(ms)` sets the TCP connection deadline
across resolved addresses. Zero selects blocking TCP connection attempts.
TLS negotiation and SCRAM authentication use the connected stream’s blocking
reads and writes.

`PtmDisable` uses plaintext. Other modes first send an SSLRequest on the TCP
connection. `PtmAllow` accepts a server's plaintext refusal. The remaining
modes report `TLS_REJECTED_BY_SERVER` when the server declines TLS. If the
server accepts and the TLS provider fails, the driver reports
`TLS_HANDSHAKE_FAILED`. Both `PtmVerifyCa` and `PtmVerifyFull` request full
certificate verification, including the hostname.

## Extended protocol

`core.database.postgres.extended` covers Parse / Bind / Describe /
Execute / Sync. The per-connection LRU in `core.database.postgres.pg_stmt_cache`
holds 128 prepared statements by default. A cache hit skips Parse.

`PgStmtCache.lookup(&sql)` and `invalidate(&sql)` compare the original SQL
text. Whitespace inside a quoted value is significant. `insert(statement)`
uses the SQL recorded by the prepared statement and returns any displaced
server handle for the caller to close.

Use an `AsyncPgPreparedSession` with one physical connection, including clones
of its async handle. If an execution reports SQLSTATE `26000`
(`invalid_sql_statement_name`), `query_cached` prepares the SQL again and
executes it once with the original typed parameters. A second `26000` or any
other execution error reaches the caller.

### Pipeline batches

`PgPipeline.submit` accepts the encoded request and returns an affine `PipelineHandle`. The connection driver writes a batch with one trailing Sync and routes replies to their handles in submission order. After pumping the connection, call `handle.wait()` once to take its result. Handles may be collected in a different order from submission.

At the wire level, `flush_into` returns zero while a Sync round is outstanding. An ErrorResponse reaches the statement that failed. At ReadyForQuery, later statements sent in the same batch receive `PIPELINE_ABORTED`. Statements queued after the flush remain available for the next batch. An early ReadyForQuery with a missing terminal reply produces `PIPELINE_INCOMPLETE` for the affected statements. Closing or dropping the pipeline wakes outstanding handles.

## Wire-protocol surface

Frame builders + parsers live under `core.database.postgres.wire`:

| Module | Surface |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` reads a length-prefixed frame. `into_frame()` returns the decoded `PgFrame`. `into_parts()` returns the frame and the number of input bytes it consumed, including the tag and length field. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, SCRAM helpers |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / etc. |
| `wire.types` | `BE_*` / `FE_*` byte constants, `TX_*` status bytes, `AUTH_*` SASL sub-codes |

In a `DataRow`, a column length of `-1` denotes SQL NULL and a length of zero denotes a present empty value. Both row decoders reject truncated columns, other negative lengths and extra bytes after the declared columns. `parse_data_row_arena(payload, formats, arena)` decodes each non-NULL column into the connection's `SpindleArena` as an `ArenaSlice` wrapped in an `ArenaWireRow`, running inside a per-row `ArenaScope` so a failed row rolls back its partial allocations.

Read arena-backed rows with the same `SpindleArena` that produced them. Because `SpindleArena` delegates to `GenerationalArena`'s chunked pinning growth, growing the arena allocates a fresh chunk and pins previous chunks in place rather than relocating or freeing prior memory; decoded `ArenaSlice` values and `ArenaWireRow` results stay live at their backing addresses across both intra-row and multi-row arena growth. Discarding a query scope (`ArenaScope.discard` / `with_query_scope`) rewinds the snapshot across any chunks added inside that scope and expires the allocations made inside it (including present empty fields), while leaving prior-scope allocations readable. Resetting (`SpindleArena.reset()`, run when a pooled connection is released healthy) frees retired chunks, reuses the active buffer, and advances the shared generation so every pre-reset `ArenaSlice` and `ArenaWireRow` becomes stale; `destroy()` frees all chunks and invalidates all slices. To keep column bytes beyond a scope rewind or arena reset, call `slice.to_owned(&arena)` while the slice is live.

## Binary type codecs

`core.database.postgres.wire.codec` carries the wire-level binary
codec for PostgreSQL built-in scalars, arrays, ranges, and
composites. The codec splits the encode and decode paths so
parameter binding (Verum value → PG bytes) and row decoding
(PG bytes → Verum value) can evolve independently per type.

The dispatch table `supports_binary` returns `true` for every
type the binary path can carry; types not in the table fall
back to the textual `FmtText` representation so the connection
never gets stuck on an exotic OID.

### Coverage matrix

| PG type            | Decode | Encode | Notes |
|--------------------|--------|--------|-------|
| `BOOL` / `BYTEA`   | ✓      | ✓      | Pass-through. |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | Network-byte-order. |
| `FLOAT4` / `FLOAT8`| ✓      | ✓      | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓      | ✓      | UTF-8. |
| `UUID`             | ✓      | ✓      | 16 bytes. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | µs-precision Postgres epoch. |
| `INTERVAL`         | ✓      | ✓      | (months, days, µs) triple. |
| `JSON` / `JSONB`   | ✓      | ✓      | JSONB version byte preserved. |
| `INET` / `CIDR`    | ✓      | ✓      | Family-byte + prefix. |
| **`NUMERIC`**      | ✓      | ✓      | Integer fast-path plus `Decimal` / `BigDecimal` / text binary encoders. |
| **`tsvector`**     | ✓      | —      | Binary decode; encode server-side via `to_tsvector`. |
| **`composite` / `record`** | ✓ | ✓  | `(type_oid, ArenaSlice)` per field via `decode_composite` / `encode_composite`. |
| **`array<T>`** for every `T` above | ✓ | ✓ | Header + per-element dispatch. |
| `range<T>`         | ✓      | ✓      | `(lower, upper, flags)`. |

The wire codecs cover PostgreSQL built-in scalar, array and composite
types, including `NUMERIC` and `tsvector`. Parameter binding uses these
codecs without falling back to `FmtText` for built-in types.

### Numeric parameters

Use `encode_numeric_from_int` for whole numbers. The decimal and text encoders accept the same output buffer and mutable connection arena. Each returns a boolean indicating whether the parameter was written. The binary decoder takes the input slice and its arena.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Reading a text search vector

Call `decode_tsvector(&slice, &arena)` and use `lexemes()` on the returned vector. Each lexeme exposes its text as an arena slice and its positions as a borrowed sequence. A stripped lexeme has an empty sequence. PostgreSQL positions count words starting at one. Weights D, C, B and A have values 0, 1, 2 and 3 respectively.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Composite fields

Call `decode_composite(&slice, &arena)` to read a binary record. The decoded value exposes `field_count()` and `into_fields()`. Each field provides its PostgreSQL type OID via `type_oid()`. Its consuming `into_parts()` returns the OID and an optional arena slice. An absent slice means SQL NULL. Use the same arena when reading a present field.

`encode_composite(buf, arena, fields)` writes a sequence of fields to an `ArenaWireBuf` through a mutable `SpindleArena`.

For typed access, `decode_composite_at` returns `Result<TypedValue, DbError>` wrapping `TypedValue.TvComposite(TypedComposite)`. The inner `TypedComposite`'s `arity()` and `field_at(index)` methods expose fields in PostgreSQL declaration order. Each field retains its wire type OID even when its value is SQL NULL.

Use `populate_from_pg_type` with a connection and a `CompositeRegistry` to look fields up by name. The async connection uses `populate_from_pg_type_async`. An unqualified type name follows the connection’s search path. Schema-qualified and quoted identifiers follow PostgreSQL’s type-name syntax. A single catalog query reads the visible type and its ordered fields, including the empty layout of a composite with zero attributes. The driver registers the snapshot after decoding every row.

`field_by_name` borrows the selected field when the name exists, the arities agree and that field’s OID matches the schema. A present SQL NULL has a field whose `value()` is `Maybe.None`. A missing name, stale arity or mismatched OID makes the lookup itself return `Maybe.None`.

## Error model

Backend payload decoders return `BackendDecodeError` for malformed replies. The driver translates server `ErrorResponse` messages through `dberr_from_pg`. SQLSTATE class `08` produces `DbError.ConnectionFailed`, and class `28` produces `DbError.AuthFailed`. Other classes produce `DbError.QueryFailed` with the SQLSTATE, server message and optional numeric statement position. A missing or invalid SQLSTATE uses `XX000`.

The migration runner returns the original `DbError` when a step fails and cleanup succeeds. If recording the failure, rolling back an earlier step, or releasing the lock also fails, the runner returns an adapter error with code `migration_cleanup_failed`. Its message preserves both causes and names the cleanup phase. The combined error reports `false` from `is_retryable()`.

## Decoding typed wire rows

`core.database.postgres.typed_row.TypedRow` reads a shared slice of
`TypedValue` and an optional row description. To decode one column, call
`decode_field<T>(cells, index, desc)`. Indices start at zero. The decoder
receives a one-column view of the original row and the supplied description.
An index below zero or beyond the last column returns `DbError.Adapter`
with code `TYPED_ROW_DECODE`.

## Typed row façade — `PgRow` (re-exported as `core.database.postgres.Row`)

`PgRow` (defined in `core.database.postgres.row` and re-exported from the
umbrella module as `core.database.postgres.Row`) is a column-name-keyed view
over the wire-level `(RowDescription, List<WireValue>)` pair returned by
`PgConnection.simple_query` and `execute_prepared_typed`. Eleven typed
getters cover the registered PostgreSQL scalar and text-array families with
per-OID guards, strict NULL discipline, and TEXT + BINARY wire-format
coverage on every path.

```verum
mount core.database.postgres.{Row};
// Equivalent defining path: mount core.database.postgres.row.PgRow;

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
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // nullable BOOL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // nullable TEXT
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // nullable BYTEA
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

All eleven typed getters:

| Method | Return type | OID family | Wire formats | NULL handling |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY converge) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY converge) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) or `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) or `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Decimal text (TEXT) or sign-extending big-endian (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Decimal text (TEXT) or sign-extending big-endian (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` per `bytea_output=hex` (TEXT) or raw bytes (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` per `bytea_output=hex` (TEXT) or raw bytes (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Normalized PostgreSQL text or int64 µs since PG epoch (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Normalized PostgreSQL text or int64 µs since PG epoch (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | `{a,b,"c"}` literal (TEXT) or 1-D binary array (empty array may have 0 dimensions) | `DbError.DecodeFailed` on column NULL; NULL elements collapse to `""`, while quoted `"NULL"` keeps its text |

Plus introspection: `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` for adapter
wiring (`PgRow` derives `Clone` and `Debug`). Errors via `DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` for
type-family mismatches, and `DbError.Adapter(AdapterSpecific)` with adapter code
`PG_ROW_COL_NOT_FOUND` for unknown column names.

**NULL discipline.**  `get_X` errors when the column is SQL-NULL;
`get_X_opt` returns `Result.Ok(Maybe.None)`.  Callers that query nullable columns
MUST use the `_opt` form — using `get_text` on a NULL column is a
programmer error.

## Parameterised query API — `AsyncPgPoolGuard`

Four methods on `AsyncPgPoolGuard` prepare and execute a statement, then
attempt `close_prepared` after either an execution result or an execution
error. Each `PgRow` retains its columns’ binary values and SQL nulls. The
timestamp getter returns nanoseconds for microseconds before and after the
PostgreSQL epoch, and reports a decode error for infinite timestamps.
Keep the guard until the operation
completes, capture its result, then explicitly attempt release before
propagating an ordinary query error. `release().await` returns no delivery
acknowledgement or health verdict; panic and cancellation cleanup remain
subject to the [pool limitations](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Capture the result so an ordinary query error does not skip release.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Method | Successful result |
|---|---|
| `query` | All rows as `List<PgRow>`. |
| `query_one` | The first `PgRow`; reports SQLSTATE `02000` when no row is available. |
| `query_one_opt` | The first row as `Maybe<PgRow>`, with `Maybe.None` for an empty result. Rows supplied without a description produce an adapter error. |
| `execute_with_params` | The command tag as `Text`, such as `UPDATE 3`. |

Plus four parameter-less delegations forwarding to the inner
`AsyncPgConnection`: `execute(sql)`, `simple_query(sql)`, `ping()`,
`prepare(sql)`.

**Param encoding.**  Caller hands a `List<Maybe<TypedValue>>` —
typically constructed via the `Tv*` constructors from
`core.database.postgres.wire.typed`.  `Maybe.None` encodes as SQL NULL;
`Maybe.Some(value)` runs through the per-OID binary encoder and ends up in
the Bind frame's parameter section.

**Result projection.**  Every cell from `execute_prepared_typed`'s
`List<List<TypedValue>>` is encoded into a binary-format `WireValue`
(`WireFormat.FmtBinary`) via `core.database.postgres.wire.typed.encode_result_cells`,
preserving SQL NULLs so `PgRow` handles both simple-query TEXT results and
prepared-statement binary results through its unified OID-checked getters.

## Asynchronous listeners and base backups

`connect_listener_async(config).await` returns the handle after the worker authenticates and configures the socket. Call `subscribe(channel, capacity).await` to create a local receiver, then `listen(channel).await` to register the channel with PostgreSQL. Read `channel`, `payload` and `sender_pid` from each notification.

`AsyncPgListener` delivers notifications received during the acknowledgement of a `LISTEN` or `UNLISTEN` command before it reads the next frame. Every matching subscriber with room in its queue receives a copy. A full queue drops that subscriber's copy. When all command senders disconnect, the listener sends PostgreSQL a `Terminate` message and closes the socket.

Each tablespace entry reports its PostgreSQL OID (`oid`), its source path (`location`) and its estimated size in 1024-byte blocks (`size_kb`). A tablespace chunk carries its zero-based index and its bytes in `BseTsChunk { ts_idx, bytes }`.

Cloned `AsyncBaseBackupSession` handles consume one event stream. Calling `close().await` drains unread events and returns the worker's terminal result. Every handle can retrieve the original database error even after one reader has consumed `BseFailed`. Dropping the last handle interrupts an outstanding socket read.

In the interpreter the listener yields between socket reads, so callers can subscribe, issue commands and receive notifications on the same connection. When the backup event queue is full, the worker yields until a reader makes room. Tablespace chunks, manifest chunks and the final event retain their protocol order. In the interpreter, an outstanding read from the backup socket can still occupy the submitting thread.

## Streaming replication

A replication connection enters streaming mode when PostgreSQL sends
`CopyBothResponse`. The first WAL frame remains available to the reader.
Clones of an async connection share the socket. Reads pull frames on demand.
The handshake and commands use synchronous transport, and idle streaming
reads release the session lock between timed attempts.

`AsyncPgReplicationConnection.attach_cancellation_token` and
`LsnTracker.attach_cancellation_token` accept `&CancellationToken`. The caller
can pass `source.token()` and keep control through `source.cancel()`. The
connection accepts an already-cancelled token. Closing the connection
withdraws its outstanding registrations.

Closing a live replication session sends one PostgreSQL `Terminate` frame
and releases the socket. If writing the frame fails, `close().await` returns
the transport error. A subsequent read reports the terminal error once,
then returns `Maybe.None`. A second close on the shared session succeeds.

For logical replication with `pgoutput`, each row change carries the relation
description in effect when the change was decoded. `PgoRelationCache.record`
stores a descriptor by relation ID and returns a `Shared<RelationMessage>`.
A lookup shares that same descriptor. A later schema announcement replaces
the cache entry. Events already delivered keep their previous column names
and type OIDs, even after the cache is released.

`decode_pgoutput` reads one payload at a time. A stream start distinguishes
the first segment from a continuation. A stream abort carries the top-level
transaction ID and the aborted subtransaction ID. Its optional `position`
contains both the WAL position and the abort timestamp. PostgreSQL sends this
pair when parallel streaming is enabled from protocol version 4 onward.
The decoder rejects malformed flags, partial pairs, and extra bytes on
recognized messages. It preserves the payload of unknown message tags.
[PostgreSQL logical replication message formats](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Call `update_received` when a consumer receives WAL, `confirm_flush` after
durable storage, and `confirm_apply` after downstream application. The tracker
reports the applied prefix up to the confirmed flush position. Its shutdown
waits for periodic feedback to stop and returns when the final status frame
has been written to the socket. PostgreSQL exposes the reported positions
as `write_lsn`, `flush_lsn`, and `replay_lsn` in `pg_stat_replication`.

## Current limitations {#whats-not-in-this-module-yet}

* Connection-pool resilience patterns (auto-reconnect + retry).
* `pgvector` typed codec.

See also: [stdlib → database](./database.md) for the
cross-vendor surface, and
[stdlib → database (mysql)](./database-mysql.md) for the
sister implementation.
