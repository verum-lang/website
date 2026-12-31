---
sidebar_position: 22
title: redis
description: Multi-purpose Redis client at Ring 5 — RESP2/RESP3 codec, pooled TCP client with fluent RedisConfig builders, 46 typed commands, Streams, Pub/Sub publish, MULTI/EXEC transactions, and Lua scripting.
status: partial
status_detail: "RESP2/RESP3 wire encoding and decoding across all 16 RespValue variants, PubSubMessage, StreamEntry, and TxResult types are covered under the interpreter across core-tests/redis/{protocol,codec,pubsub,stream,transaction}; live TCP server integration and native AOT parity remain tracked."
---

# `core.redis` — Multi-purpose Redis client

`core.redis` is a multi-purpose Redis client at **Ring 5 (domain)** speaking RESP3 (with automatic RESP2 fallback) over TCP (`core.net.tcp`). It combines a semaphore-bounded connection pool with typed wrappers for strings, keys/TTLs, lists, hashes, sets, sorted sets, streams, pub/sub publishing, pipelined `MULTI`/`EXEC` transactions, and server-side Lua scripting.

## Choosing a Redis API {#choosing-a-redis-api}

| Need | Use | Module |
| --- | --- | --- |
| Backend-agnostic key/value caching with TTLs and counters | [`core.cache`](/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Pooled TCP setup, `HELLO 3` / RESP2 fallback, raw `exec` / `exec_bytes`, and pipelined batches | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Typed strings, keys/TTL, lists, hashes, sets, sorted sets, and server admin (46 wrappers) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan`, etc. | `core.redis.commands` |
| Append-only event logs, consumer groups, and acknowledgements | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Atomic `MULTI`/`EXEC` blocks, Pub/Sub publishing, or server-side Lua scripts | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Direct RESP2/RESP3 wire framing and decoding without a live socket | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Quick start {#quick-start}

### Pure client config and RESP3 encoder (runnable without a server) {#pure-redis-config-and-resp3}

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

### Async counter and pipeline over a live Redis server {#async-counter-and-pipeline}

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

    // Send multiple commands in one round-trip on a pooled connection.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Module layout

| Module | Contents |
| --- | --- |
| `core.redis` | Root re-exports: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | RESP2/RESP3 wire codec: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Pooled TCP client, `RedisConfig` + fluent builders, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 typed `async` command wrappers across strings, keys/TTL, lists, hashes, sets, sorted sets, and server admin. |
| `core.redis.stream` | `StreamEntry` (with `id()` / `fields()` accessors), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | `PubSubMessage` ADT and `publish`. |
| `core.redis.transaction` | `TxResult` and `run_simple` (re-exported at root as `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Client configuration and connection pool

`RedisConfig` stores all fields privately and derives `Clone` and `Debug`. Start from `redis_config_default()` (connecting to `127.0.0.1:6379`, database `0`, `pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`, `max_redirects = 6`) and chain the fluent `with_*` builders:

| Builder / Method | Signature | Notes |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Canonical default single-node config. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Set `"host:port"` endpoint. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Optional Redis 6+ ACL username. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Optional `AUTH` password. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | Logical DB selected via `SELECT` after handshake. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Maximum concurrent commands/pipelines (semaphore permits). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Per-socket read and write timeout in milliseconds. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | TCP connect timeout budget in milliseconds. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Currently rejected with `RedisError.Network` before opening a socket (TLS transport is not yet wired). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Surface `MOVED` / `ASK` replies as `RedisError.Backend` for caller handling. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Client name sent with `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Borrow the configured `"host:port"` string. |

### Connecting and low-level execution

| Function | Signature | Behavior |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Opens an initial TCP connection, negotiates `HELLO 3` (falling back to RESP2 `AUTH` if `HELLO` is unknown), selects non-zero `db`, and initializes the LIFO pool. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Parses `redis://[user[:pass]@]host:port[/db]` (`db` in `0..=15`). `rediss://` sets `tls = true` and fails with `RedisError.Network` before connecting. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Execute one text-argument command on a pooled connection. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Binary-safe single command execution. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Write all `commands` and read all replies in order on one pooled connection. |

Each `exec`, `exec_bytes`, or `exec_pipeline` call acquires one semaphore permit for its full round-trip; on socket I/O or decode failure, the connection is discarded rather than returned to the pool and its permit is released.

### `RedisError`

`RedisError` implements `Display`, `Debug`, `Clone`, `PartialEq`, and `Eq`: `NotFound(Text)`, `Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`, `TypeMismatch { public expected: Text, public found: Text }`, `RedirectLoop { public hops: Int }`, and `Backend(Text)`.

## Typed commands (`core.redis.commands`)

All 46 command functions in `core.redis.commands` are `pub async fn` taking `client: &RedisClient` as their first parameter and returning `Result<T, RedisError>`. Binary-safe mutations take `&[Byte]`, `&[List<Byte>]`, or `&[(Text, List<Byte>)]` (for `mset`) and route through `exec_bytes`.

### Strings (16 functions)

| Function | Parameters (after `client`) | Return `T` |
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

### Keys and TTL (9 functions)

| Function | Parameters (after `client`) | Return `T` |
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

### Lists (6 functions)

| Function | Parameters (after `client`) | Return `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Hashes (5 functions)

| Function | Parameters (after `client`) | Return `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Sets (4 functions)

| Function | Parameters (after `client`) | Return `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Sorted sets (3 functions)

| Function | Parameters (after `client`) | Return `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Server and admin (3 functions)

| Function | Parameters (after `client`) | Return `T` |
| --- | --- | --- |
| `ping` | *(none)* | `()` |
| `flushdb` | *(none)* | `()` |
| `dbsize` | *(none)* | `Int` |

## Redis Streams (`core.redis.stream`)

`StreamEntry` derives `Eq`, `Clone`, and `Debug`, declares public `id: Text` and `fields: List<(Text, List<Byte>)>` fields, and also exposes read-only accessors:

- `entry.id(&self) -> &Text` — server-assigned stream ID (for example `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — field/value pairs in insertion order.

| Function | Exact signature | Description |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Append an entry; pass `id = &"*"` for server-assigned IDs. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Read historical entries between `start` and `end` (for example `"-"` to `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Read one or more `(stream_name, last_id)` pairs; returns an empty list on timeout/nil reply. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Create a consumer group, optionally creating the stream (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Consume `(stream_name, id_or_">")` entries as `consumer` in `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Acknowledge processed entry IDs; returns the count acknowledged. |

### Streams consumer-group example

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

## Pub/Sub (`core.redis.pubsub`)

`core.redis.pubsub` defines the `PubSubMessage` sum type and the `publish` function:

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

`publish` sends a binary-safe `PUBLISH` command and returns the number of subscribers that received the message.

:::warning{title="Publisher only — no subscriber loop"}
`core.redis.pubsub` currently exposes only `publish` and the `PubSubMessage` type. A dedicated-connection `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` loop is not implemented, and the pooled `RedisClient` skips out-of-band `RespValue.Push(_)` frames during normal request/reply reads.
:::

## Transactions (`core.redis.transaction`)

`run_simple` — re-exported from `core.redis` as **`transaction_run`** — sends optional `WATCH`, `MULTI`, all queued commands, and `EXEC` as one pipeline batch on a single pooled connection:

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

`TxResult` implements `Clone`, `Debug`, `PartialEq`, and `Eq`. Because `run_simple` pipelines `WATCH`, `MULTI`, commands, and `EXEC` together, it does not allow reading intermediate values between `WATCH` and `MULTI`. For interactive compare-and-swap loops, use Lua scripting (`eval` / `evalsha`) for single-round-trip atomicity.

## Lua scripting (`core.redis.script`)

All five helpers are `async` and re-exported at `core.redis`:

| Function | Exact signature | Description |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Load a Lua script into the server cache and return its SHA-1 hex digest. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Evaluate `source` server-side with `KEYS` and binary-safe `ARGV`. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Execute a previously loaded script by SHA-1 digest. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Check whether `sha` is cached on the server. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Clear the server-side script cache. |

## RESP2 / RESP3 wire codec (`core.redis.protocol`)

`core.redis.protocol` models all 16 RESP2/RESP3 frame shapes as `RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`, `Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`, `NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`, `BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`, `VerbatimString { public format: Text, public content: Text }`, `MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`, `Push(List<RespValue>)`, and `Nil_`.

`Error_` and `Nil_` carry trailing underscores to avoid prelude collisions. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`), and `Nil_` (`_\r\n`) remain distinct from empty `BulkString` / `Array`.

- **Encoding:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Decoding:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` derives `Clone` and `Debug`), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>`, and `Cursor.remaining_bytes(&self) -> List<Byte>`. Caps nesting depth at 64 and bulk strings at 512 MiB.
- **`RespError` (8 variants, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Status

| File | Status | Notes |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) and [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — RESP2/RESP3 full 16-variant encode/decode round-trips, command encoding, pipelined `Cursor`, and `RespError` coverage under the interpreter. |
| `client.vr` | **undocumented** | TCP transport, RESP3/RESP2 handshake, semaphore-bounded LIFO connection pool, and pipelining. |
| `commands.vr` | **undocumented** | 46 typed command wrappers across strings, keys, lists, hashes, sets, sorted sets, and server admin. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — `PubSubMessage` variants and `publish` surface covered under the interpreter. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` and pipelined `run_simple` (`transaction_run`) surface covered under the interpreter. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — `StreamEntry` accessors and stream command surface covered under the interpreter. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists`, and `script_flush`. |

## See also

- [`core.cache`](/docs/stdlib/cache) — `CacheBackend` abstraction and `RedisCacheAdapter`.
- [`core.net`](/docs/stdlib/net) — `TcpStream` transport underlying `RedisClient`.
- [`core.sync`](/docs/stdlib/sync) — `RwLock` and `Semaphore` primitives backing the connection pool.
- [`core.async`](/docs/stdlib/async) — async runtime model.
