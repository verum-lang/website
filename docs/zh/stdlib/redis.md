---
sidebar_position: 22
title: redis
description: "多用途 Redis 子系统——RESP3 客户端、命令集、发布/订阅、流（Stream）、事务与脚本。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/redis"
canonicalSha256: "e24d01a0244f8c76"
slug: "/zh/docs/stdlib/redis"
---

# `core.redis` — 多用途 Redis 子系统 {#core-redis-multi-purpose-redis-subsystem}

Redis 客户端通过 TCP 发送 RESP2 和 RESP3 命令。标准库为缓存、发布/订阅（pub/sub）、流（streams）、事务及脚本提供了命令辅助函数。

## 架构组合 {#architectural-composition}

协议模块负责对命令进行编码并对响应进行解码。客户端使用信号量限制并发请求数，并维护一个空闲 TCP 连接池。每条命令或流水线（pipeline）在其最终响应完成前持有一个许可（permit）。一旦发生套接字读取、写入或解码失败，客户端会丢弃该连接并释放其许可。下一个请求可以打开新的连接。

**组合自**更底层的标准库子系统：

| 依赖 | 提供的能力 |
|---|---|
| `core.net.tcp` | 传输层 |
| `core.async` | 并发 |
| `core.sync.{rwlock, semaphore}` | 连接池原语 |

零新增低级原语——每一项协议关注点均委托给对应的规范子系统处理。

## 目录布局 {#layout}

| 文件 | 内容 |
|---|---|
| `protocol.vr` | RESP2 / RESP3 帧格式（`RespValue`、`RespError`、`encode`、`decode`） |
| `client.vr` | `RedisClient`、`RedisConfig`、`RedisError`、`connect`、`connect_url`、`exec`、`exec_bytes`、`exec_pipeline` |
| `commands.vr` | 常用命令集的类型化封装 |
| `pubsub.vr` | `PubSubMessage`、`publish` 及订阅循环 |
| `transaction.vr` | `TxResult`、MULTI/EXEC 事务执行 |
| `stream.vr` | `StreamEntry`、`xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`、`eval`、`evalsha`、`script_exists`、`script_flush` |

## RESP 协议模型 {#resp-protocol-model}

```verum
// RESP3（而非 RESP2）：十六个分支，且空值（nullity）拥有独立变体，
// 而不是在载荷中嵌套 `Maybe`。
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"（尾部带 _）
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
    | Push(List<RespValue>)               // 带外消息，用于 pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // 携带引发错误的字节
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` 实现了 `PartialEq`。当两个响应的变体匹配且其载荷相等时，两者比较为相等。数组、集合和映射按顺序比较其存储的元素。载荷为 NaN 的 `Double` 与自身比较为不相等，即使位于嵌套响应内部亦然。

有两个名称带有尾部下划线——`Error_` 和 `Nil_`——因为不带下划线的裸名称会与 prelude 冲突。

空值被建模为独立变体，而非载荷中的 `Maybe`：`NullBulk` 和 `NullArray` 不同于空的 `BulkString` 或 `Array`，这是 Redis 所作出的区分，而 `Maybe<List<Byte>>` 会将其抹平。

每一个解析错误都会指明其观测到的内容。`InvalidPrefix` 携带出错的字节，`TooDeep` 和 `TooLarge` 同时携带实际值与上限值——从而使调用方无需重新读取帧即可报告故障原因。这里没有笼统的 `InvalidFrame` 兜底错误，也没有 `IntegerOverflow`。

解码器是二进制安全的：`BulkString` 持有 `List<Byte>`，逐字节保留非 UTF-8 载荷。UTF-8 转换在上层命令边界处按需进行。

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port"，单个字段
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

`connect_timeout_ms` 为所有已解析的端点提供统一的连接预算。`command_timeout_ms` 分别设置阻塞套接字的读取和写入超时时间。一条流水线（pipeline）可以跨越多次读取操作。

使用 `redis://` 协议启用 TCP 传输。传入 `rediss://` URL 或设置 `tls = true` 会在客户端打开套接字或传输凭据之前直接返回网络错误。客户端通过 `HELLO 3` 协商启用 RESP3。如果服务端返回 `HELLO` 为未知命令，则会触发 RESP2 认证流程。认证失败会被直接返回给调用方。

在启用 `cluster_mode` 时，`exec` 会将服务端返回的 `MOVED` 或 `ASK` 响应报告为 `RedisError.Backend`。由调用方自行决定是否跟随重定向。`RedisError.RedirectLoop` 携带公开字段 `hops` 计数；`RedisError.TypeMismatch` 携带公开字段 `expected` 和 `found` 类型名称。默认配置连接到 `127.0.0.1:6379`，选择数据库 0，并允许最多 16 个并发命令。两项超时配置默认均为 5000 毫秒。

## 命令执行接口 {#command-execution-surface}

| 函数 | 用途 |
|---|---|
| `exec(client, args)` | 文本参数，返回解码后的 `RespValue` 响应 |
| `exec_bytes(client, args)` | 以 `List<List<Byte>>` 表示的二进制参数，返回解码后的 `RespValue` 响应 |
| `exec_pipeline(client, batches)` | 在单条池化连接上返回有序的 `List<RespValue>` 响应列表 |

推荐入口点是使用 `commands.vr` 中提供的类型化封装——它们为常用命令集（`GET`、`SET`、`INCR`、`LPUSH`、`ZADD` 等）封装了参数格式化与响应解析。仅当你需要尚未封装的命令或非标准响应结构时，才需要回退到底层的 `exec`。

## 流（事件队列） {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| 函数 | 参数 | 返回值 |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


流的语义与 Redis 5+ 保持一致：按流键索引的只追加日志（append-only log）、消费者组确认（acknowledgement），以及首次创建消费组时可选的 `MKSTREAM` 参数。类型化的 `xread` / `xreadgroup` 会阻塞在底层套接字上，直到收到响应或达到套接字超时。调用方通过 `await` 等待结果。

## 发布/订阅 {#pub-sub}

```verum
// 使用和类型而非记录类型：流会在载荷旁携带订阅/取消订阅确认消息，
// 消费者必须对收到的变体进行模式匹配。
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

订阅操作会通过一条专用连接从 `RedisClient` 进行消费（与命令连接池隔离——Redis 的发布/订阅语义要求该连接在执行 UNSUBSCRIBE 之前一直保持在订阅模式）。

## 事务 {#transactions}

`MULTI` / `EXEC` 通过 `transaction.run_simple` 实现，并在 `core.redis` 中以 **`transaction_run`** 为名重导出——`mount core.redis.{...}` 所见到的正是该别名。它返回一个 `TxResult`。对于乐观并发控制（基于 WATCH 的 CAS），请回退到原始 `exec` 并手动编排——目前没有相应的类型化封装。

## 脚本（Lua） {#scripting-lua}

```verum
// 以下五个函数均为 `async`。
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

标准的 SCRIPT LOAD / EVALSHA 往返流程；`script_load` 返回脚本的 SHA 校验和，供 `evalsha` 消费以走优化后的快速路径。

## 状态 {#status}

| 文件 | 状态 |
|---|---|
| `protocol.vr` | **regression-only** — RESP2 + RESP3 帧格式完整实现 — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | TCP 传输层、池化命令与流水线 |
| `commands.vr` | **undocumented** — 已封装常用命令；长尾命令待补充 — 尚无一致性测试套件 |
| `pubsub.vr` | **unverified** — 发布与订阅循环 — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — 已封装 MULTI/EXEC；基于 WATCH 的 CAS 待补充 — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — 完整的 XADD/XREAD/XREADGROUP/XACK 接口 — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — 完整的 SCRIPT LOAD/EVAL/EVALSHA 接口 — 尚无一致性测试套件 |

## 与 `core.cache` 集成 {#integration-with-core-cache}

`core.cache.adapters.redis` 是抽象缓存适配器，通过 `CacheBackend` 协议重新暴露 `core.redis` 的一个子集。它与所有其他适配器遵循相同的组合规范——将协议级关注点委托给 `core.redis`，仅向上暴露符合 `CacheBackend` 形态的方法。
