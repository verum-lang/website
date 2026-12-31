---
sidebar_position: 22
title: redis
description: "Ring 5 多用途 Redis 客户端 —— RESP2/RESP3 编解码器、带流畅 RedisConfig 构建器的连接池 TCP 客户端、46 个类型化命令、Streams、发布/订阅消息发布、MULTI/EXEC 事务以及 Lua 脚本。"
status: partial
status_detail: "全部 16 种 RespValue 变体的 RESP2/RESP3 线协议编解码以及 PubSubMessage、StreamEntry 和 TxResult 类型已在 core-tests/redis/{protocol,codec,pubsub,stream,transaction} 下获得解释器覆盖；在线 TCP 服务器集成与原生 AOT 一致性仍在跟踪中。"
locale: "zh"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/zh/docs/stdlib/redis"
---

# `core.redis` — 多用途 Redis 客户端 {#core-redis-multi-purpose-redis-client}

`core.redis` 是位于 **Ring 5（domain）** 的多用途 Redis 客户端，通过 TCP（`core.net.tcp`）使用 RESP3 协议（自动回退至 RESP2）通信。它将信号量限流的连接池与针对字符串、键/TTL、列表、哈希、集合、有序集合、流（Streams）、发布/订阅（Pub/Sub）消息发布、流水线化 `MULTI`/`EXEC` 事务以及服务端 Lua 脚本的类型化包装器结合在一起。

## 选择 Redis API {#choosing-a-redis-api}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 与后端无关、带 TTL 与计数器的键值缓存 | [`core.cache`](/zh/docs/stdlib/cache)（`RedisCacheAdapter`） | `core.cache` |
| 连接池化 TCP 配置、`HELLO 3` / RESP2 回退、原始 `exec` / `exec_bytes` 以及流水线批次 | `RedisConfig`、`connect` / `connect_url`、`exec_pipeline` | `core.redis.client` |
| 类型化字符串、键/TTL、列表、哈希、集合、有序集合与服务器管理（46 个包装器） | `get_text`、`set_ex`、`incr`、`hset`、`zadd`、`scan` 等 | `core.redis.commands` |
| 只追加事件日志、消费者组与消息确认 | `StreamEntry`、`xadd`、`xread`、`xreadgroup`、`xack`、`xgroup_create` | `core.redis.stream` |
| 原子 `MULTI`/`EXEC` 块、Pub/Sub 消息发布或服务端 Lua 脚本 | `transaction_run`、`publish`、`script_load`、`eval`、`evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| 无需实时套接字即可直接进行 RESP2/RESP3 线协议成帧与解码 | `RespValue`、`encode`、`encode_command`、`Cursor`、`decode` | `core.redis.protocol` |

## 快速开始 {#quick-start}

### 纯客户端配置与 RESP3 编码器（无需服务器即可运行） {#pure-redis-config-and-resp3}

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

### 通过实时 Redis 服务器执行异步计数器与流水线 {#async-counter-and-pipeline}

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

    // 在单个连接池连接上用一次往返发送多条命令。
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## 模块布局 {#module-layout}

| 模块 | 导出内容 |
| --- | --- |
| `core.redis` | 根重导出：`RedisClient`、`RedisConfig`、`RedisError`、`redis_config_default`、`connect`、`connect_url`、`exec`、`exec_bytes`、`exec_pipeline`、`RespValue`、`RespError`、`PubSubMessage`、`publish`、`TxResult`、`transaction_run`、`StreamEntry`、`xadd`、`xrange`、`xread`、`xreadgroup`、`xack`、`xgroup_create`、`script_load`、`eval`、`evalsha`、`script_exists`、`script_flush`。 |
| `core.redis.protocol` | RESP2/RESP3 线协议编解码器：`RespValue`、`RespError`、`encode`、`encode_command`、`encode_command_text`、`Cursor`、`cursor_new`、`decode`。 |
| `core.redis.client` | 连接池化 TCP 客户端、`RedisConfig` + 流畅构建器、`RedisError`、`connect`、`connect_url`、`exec`、`exec_bytes`、`exec_pipeline`。 |
| `core.redis.commands` | 覆盖字符串、键/TTL、列表、哈希、集合、有序集合以及服务器管理的 46 个类型化 `async` 命令包装器。 |
| `core.redis.stream` | `StreamEntry`（带 `id()` / `fields()` 访问器）、`xadd`、`xrange`、`xread`、`xreadgroup`、`xack`、`xgroup_create`。 |
| `core.redis.pubsub` | `PubSubMessage` ADT 与 `publish`。 |
| `core.redis.transaction` | `TxResult` 与 `run_simple`（在根模块重导出为 `transaction_run`）。 |
| `core.redis.script` | `script_load`、`eval`、`evalsha`、`script_exists`、`script_flush`。 |

## 客户端配置与连接池 {#client-configuration-and-connection-pool}

`RedisConfig` 将所有字段保存为私有，并派生了 `Clone` 与 `Debug`。从 `redis_config_default()` 起步（连接至 `127.0.0.1:6379`、数据库 `0`、`pool_size = 16`、`command_timeout_ms = 5_000`、`connect_timeout_ms = 5_000`、`tls = false`、`cluster_mode = false`、`max_redirects = 6`），再链式调用流畅的 `with_*` 构建器：

| 构建器 / 方法 | 签名 | 说明 |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | 规范的默认单节点配置。 |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | 设置 `"host:port"` 端点。 |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | 可选的 Redis 6+ ACL 用户名。 |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | 可选的 `AUTH` 密码。 |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | 握手后通过 `SELECT` 选定的逻辑库编号。 |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | 最大并发命令/流水线数（信号量许可数）。 |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | 单套接字读写超时（毫秒）。 |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | TCP 连接超时预算（毫秒）。 |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | 当前会在打开套接字前以 `RedisError.Network` 拒绝（TLS 传输尚未接入）。 |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | 将 `MOVED` / `ASK` 回复作为 `RedisError.Backend` 暴露给调用方处理。 |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | 随 `HELLO 3 ... SETNAME` 发送的客户端名称。 |
| `address` | `fn address(&self) -> &Text` | 借用已配置的 `"host:port"` 字符串。 |

### 建立连接与底层执行 {#connecting-and-low-level-execution}

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | 打开初始 TCP 连接，协商 `HELLO 3`（若 `HELLO` 未知则回退至 RESP2 `AUTH`），选择非零 `db`，并初始化 LIFO 连接池。 |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | 解析 `redis://[user[:pass]@]host:port[/db]`（`db` 范围 `0..=15`）。`rediss://` 会设置 `tls = true` 并在连接前以 `RedisError.Network` 失败。 |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | 在连接池连接上执行单条文本参数命令。 |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | 二进制安全的单条命令执行。 |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | 在单个连接池连接上写入所有 `commands` 并按顺序读取全部回复。 |

每次 `exec`、`exec_bytes` 或 `exec_pipeline` 调用会在整个往返期间持有一个信号量许可；若发生套接字 I/O 或解码失败，该连接会被直接丢弃而不归还到连接池，同时释放其许可。

### `RedisError` {#rediserror}

`RedisError` 实现了 `Display`、`Debug`、`Clone`、`PartialEq` 与 `Eq`：`NotFound(Text)`、`Network(Text)`、`Auth(Text)`、`InvalidReply(Text)`、`TypeMismatch { public expected: Text, public found: Text }`、`RedirectLoop { public hops: Int }` 与 `Backend(Text)`。

## 类型化命令（`core.redis.commands`） {#typed-commands-core-redis-commands}

`core.redis.commands` 中的全部 46 个命令函数均为 `pub async fn`，以 `client: &RedisClient` 作为首个参数并返回 `Result<T, RedisError>`。二进制安全的写入命令接收 `&[Byte]`、`&[List<Byte>]` 或 `&[(Text, List<Byte>)]`（用于 `mset`），并路由至 `exec_bytes`。

### 字符串（16 个函数） {#strings-16-functions}

| 函数 | 参数（`client` 之后） | 返回类型 `T` |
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

### 键与 TTL（9 个函数） {#keys-and-ttl-9-functions}

| 函数 | 参数（`client` 之后） | 返回类型 `T` |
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

### 列表（6 个函数） {#lists-6-functions}

| 函数 | 参数（`client` 之后） | 返回类型 `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### 哈希（5 个函数） {#hashes-5-functions}

| 函数 | 参数（`client` 之后） | 返回类型 `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### 集合（4 个函数） {#sets-4-functions}

| 函数 | 参数（`client` 之后） | 返回类型 `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### 有序集合（3 个函数） {#sorted-sets-3-functions}

| 函数 | 参数（`client` 之后） | 返回类型 `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### 服务器与管理（3 个函数） {#server-and-admin-3-functions}

| 函数 | 参数（`client` 之后） | 返回类型 `T` |
| --- | --- | --- |
| `ping` | *（无）* | `()` |
| `flushdb` | *（无）* | `()` |
| `dbsize` | *（无）* | `Int` |

## Redis Streams（`core.redis.stream`） {#redis-streams-core-redis-stream}

`StreamEntry` 派生了 `Eq`、`Clone` 与 `Debug`，声明了公开字段 `id: Text` 与 `fields: List<(Text, List<Byte>)>`，同时也暴露只读访问器：

- `entry.id(&self) -> &Text` —— 服务端分配的流 ID（例如 `"1700000000000-0"`）。
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` —— 按插入顺序排列的字段/值对。

| 函数 | 精确签名 | 说明 |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | 追加一条记录；传入 `id = &"*"` 以由服务端分配 ID。 |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | 读取 `start` 与 `end`（例如 `"-"` 至 `"+"`）之间的历史记录。 |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | 读取一个或多个 `(stream_name, last_id)` 对；超时或 nil 回复时返回空列表。 |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | 创建消费者组，可选同时创建流（`MKSTREAM`）。 |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | 作为 `group` 中的 `consumer` 消费 `(stream_name, id_or_">")` 记录。 |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | 确认已处理的记录 ID；返回已确认的计数。 |

### Streams 消费者组示例 {#streams-consumer-group-example}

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

## 发布/订阅（`core.redis.pubsub`） {#pub-sub-core-redis-pubsub}

`core.redis.pubsub` 定义了 `PubSubMessage` 和类型与 `publish` 函数：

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

`publish` 发送二进制安全的 `PUBLISH` 命令，并返回接收到该消息的订阅者数量。

:::warning{title="仅支持发布 —— 暂无订阅者循环"}
`core.redis.pubsub` 目前仅暴露 `publish` 与 `PubSubMessage` 类型。专用连接的 `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` 循环尚未实现，且连接池化的 `RedisClient` 在常规请求/回复读取期间会跳过带外的 `RespValue.Push(_)` 帧。
:::

## 事务（`core.redis.transaction`） {#transactions-core-redis-transaction}

`run_simple`（在 `core.redis` 重导出为 **`transaction_run`**）会在单个连接池连接上将可选的 `WATCH`、`MULTI`、全部入队命令及 `EXEC` 作为一个流水线批次发送：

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

`TxResult` 实现了 `Clone`、`Debug`、`PartialEq` 与 `Eq`。由于 `run_simple` 将 `WATCH`、`MULTI`、命令与 `EXEC` 一同流水线化发送，因此在 `WATCH` 与 `MULTI` 之间无法读取中间值。对于交互式比较并交换（CAS）循环，请使用 Lua 脚本（`eval` / `evalsha`）以获得单次往返的原子性。

## Lua 脚本（`core.redis.script`） {#lua-scripting-core-redis-script}

以下五个辅助函数均为 `async`，并在 `core.redis` 处重导出：

| 函数 | 精确签名 | 说明 |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | 将 Lua 脚本加载到服务器缓存中并返回其 SHA-1 十六进制摘要。 |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | 使用 `KEYS` 与二进制安全的 `ARGV` 在服务端求值 `source`。 |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | 按 SHA-1 摘要执行先前已加载的脚本。 |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | 检查 `sha` 是否已缓存在服务器上。 |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | 清空服务端脚本缓存。 |

## RESP2 / RESP3 线协议编解码器（`core.redis.protocol`） {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` 将全部 16 种 RESP2/RESP3 帧形态建模为 `RespValue`（`@derive(PartialEq, Clone, Debug)`）：`SimpleString(Text)`、`Error_(Text)`、`Integer(Int)`、`BulkString(List<Byte>)`、`NullBulk`、`NullArray`、`Array(List<RespValue>)`、`Boolean(Bool)`、`Double(Float)`、`BigNumber(Text)`、`BulkError { public code: Text, public message: Text }`、`VerbatimString { public format: Text, public content: Text }`、`MapValue(List<(RespValue, RespValue)>)`、`SetValue(List<RespValue>)`、`Push(List<RespValue>)` 与 `Nil_`。

`Error_` 与 `Nil_` 带有末尾下划线以避免与 prelude 命名冲突。`NullBulk`（`$-1\r\n`）、`NullArray`（`*-1\r\n`）与 `Nil_`（`_\r\n`）与空的 `BulkString` / `Array` 保持区分。

- **编码**：`encode(&RespValue) -> List<Byte>`、`encode_command(&List<List<Byte>>) -> List<Byte>`、`encode_command_text(&[Text]) -> List<Byte>`。
- **解码**：`cursor_new(bytes: List<Byte>) -> Cursor`（`Cursor` 派生 `Clone` 与 `Debug`）、`decode(&Cursor) -> Result<(RespValue, Cursor), RespError>` 以及 `Cursor.remaining_bytes(&self) -> List<Byte>`。嵌套深度上限为 64，批量字符串上限为 512 MiB。
- **`RespError`（8 个变体，`Display`、`Debug`、`Clone`、`PartialEq`、`Eq`）**：`UnexpectedEof`、`InvalidPrefix(Byte)`、`InvalidUtf8(Text)`、`InvalidInteger(Text)`、`InvalidBulkLength(Int)`、`InvalidArrayLength(Int)`、`TooDeep { depth: Int, limit: Int }`、`TooLarge { size: Int, limit: Int }`。

## 状态 {#status}

| 文件 | 状态 | 备注 |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) 与 [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — 全部 16 种变体的 RESP2/RESP3 编解码往返、命令编码、流水线 `Cursor` 与 `RespError` 已在解释器下获得覆盖。 |
| `client.vr` | **undocumented** | TCP 传输、RESP3/RESP2 握手、信号量限流的 LIFO 连接池与流水线。 |
| `commands.vr` | **undocumented** | 覆盖字符串、键、列表、哈希、集合、有序集合与服务器管理的 46 个类型化命令包装器。 |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — `PubSubMessage` 变体与 `publish` 接口已在解释器下获得覆盖。 |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` 与流水线化 `run_simple`（`transaction_run`）接口已在解释器下获得覆盖。 |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — `StreamEntry` 访问器与流命令接口已在解释器下获得覆盖。 |
| `script.vr` | **undocumented** | `script_load`、`eval`、`evalsha`、`script_exists` 与 `script_flush`。 |

## 另请参阅 {#see-also}

- [`core.cache`](/zh/docs/stdlib/cache) —— `CacheBackend` 抽象与 `RedisCacheAdapter`。
- [`core.net`](/zh/docs/stdlib/net) —— 支撑 `RedisClient` 的 `TcpStream` 传输层。
- [`core.sync`](/zh/docs/stdlib/sync) —— 支撑连接池的 `RwLock` 与 `Semaphore` 原语。
- [`core.async`](/zh/docs/stdlib/async) —— 异步运行时模型。
