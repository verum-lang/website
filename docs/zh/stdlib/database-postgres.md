---
sidebar_position: 42
title: "core.database.postgres — 纯 Verum PostgreSQL 驱动"
description: "PostgreSQL v3 线协议的纯 Verum 实现——无 libpq，无 FFI 垫片。支持仿射事务、查询取消、LISTEN/NOTIFY、COPY 流式传输、SCRAM-SHA-256 认证以及带预处理语句缓存的扩展协议。"
status: partial
status_detail: "Ring 5（domain）。core-tests/database/postgres 中的解释器覆盖范围包括 auth/scram、adapter、base_backup、composite_registry、config、connection、copy、error、extended、migrations、notify、pg_prepared_session、pg_stmt_cache、pgoutput、pipeline、pool、async_pool、replication、replication_tracker、row、stmt_cache、transaction、typed_database、typed_row、wire/* 以及 async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}；实时网络 I/O 与原生 AOT 对等性需要单独验证。"
locale: "zh"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/zh/docs/stdlib/database-postgres"
---

# `core.database.postgres` — 纯 Verum PostgreSQL 驱动 {#core-database-postgres-pure-verum-postgresql-driver}

**Ring 5（`domain`）—— 纯 Verum PostgreSQL v3 线协议驱动**

`core.database.postgres` —— 代号 **spindle（postgres 后端）** —— 是 PostgreSQL v3 线协议的纯 Verum 实现。协议编码器与解码器均以 Verum 编写，不包含 `libpq` FFI 垫片。这并不会移除底层[网络运行时](./net.md)的依赖。

该适配器实现了定义在 `core.database.common.protocol` 中的跨厂商协议（`Adapter`、`Connection`、仿射 `Transaction`、`Pool`、`Row`、`Params`），因此处理器代码可在 SQLite / Postgres / MySQL 后端之间移植 —— 参见[跨厂商能力表](./database#postgres-mysql-parity-surface)。

## 选择 PostgreSQL 驱动接口 {#choosing-a-postgres-driver-surface}

| 需求 | 使用 | 主要接口 |
| --- | --- | --- |
| 同步单连接查询、SCRAM 认证与显式连接池 | `core.database.postgres.{connection, pool}` | `PgConfig`、`connect`、`PgConnection`、`PgPool`、`PgRow`（`Row`）、`cancel_running_query` |
| 非阻塞异步查询、连接池与类型化数据库句柄 | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`、`AsyncPgPool`、`AsyncPgPoolGuard`、`async_database_from_pool`、`AsyncPgPreparedSession` |
| 显式或回调作用域的 ACID 事务与保存点 | `core.database.postgres.transaction` | `with_transaction`、`PgTransaction`、`PgTxOpts`、`AsyncPgTxScope`、`savepoint` |
| 高吞吐预处理语句、客户端流水线与批量 `COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`、`PgPipeline`、`PipelineHandle`、`copy_in`、`copy_out` |
| 实时发布/订阅通知（`LISTEN`/`NOTIFY`）、基础备份与逻辑 CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`、`AsyncPgListener`、`AsyncBaseBackupSession`、`AsyncPgReplicationConnection`、`decode_pgoutput`、`LsnTracker` |
| 可在 SQLite、PostgreSQL 与 MySQL 之间移植的厂商无关代码 | [`core.database.common`](./database) | `Adapter`、`Connection`、`Transaction`、`Pool`、`DbError` |

## 快速开始 {#quick-start}

### 纯配置构建器（无需数据库服务器即可运行） {#pure-pg-config}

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

### 连接并执行查询 {#connecting-and-querying}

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

## 架构分层 {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  公共 API             PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  会话                 cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  扩展协议             Parse / Bind / Execute / Sync；    │
│                          每连接预处理语句缓存               │
├─────────────────────────────────────────────────────────────┤
│ L4  认证                 SCRAM-SHA-256-PLUS, 通道绑定       │
├─────────────────────────────────────────────────────────────┤
│ L3  线协议帧             frontend / backend / 消息类型      │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  通过 core.net.tls                  │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  通过 core.net.tcp.TcpStream        │
└─────────────────────────────────────────────────────────────┘
```

## 建立连接 {#opening-a-connection}

明文解释器连接支持 SCRAM 认证、预处理查询、二进制与文本参数、SQL 错误恢复以及显式关闭。被拒绝的认证和 TLS 拒绝同样会释放其 TCP 套接字。

解释器验证覆盖了注册中心的 PostgreSQL 存储路径：跨全新进程的写入与读取、精确存储字节、相同重试、冲突记录以及受限发布者角色下的并发写入。这确立了经过测试的存储行为；完整的 HTTP 发布、崩溃恢复以及持续的池化会话复用仍需应用层验证。基于 PostgreSQL 的注册中心发布尚未达到生产就绪状态。原生编译目前仍拒绝跨控制流的紧凑数组读取。TLS 连接需要单独的端到端验证。

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` 按位置接收五个连接字段。
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// 或者，用于临时本地实例：
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

拥有所有权的 `PgConfig` 实现了 `Send`，可以移动到用于建立连接的线程中。

`AsyncPgPool.launch` 接受一个正数最大值以及一个介于零与该最大值之间的最小值。最小值为零时会启动空连接池，并将首个连接的创建推迟到借出（checkout）时。无效的大小会在建立连接之前返回适配器错误 `ASYNC_POOL`。

同步 `PgPool` 借出需要显式执行健康归还或丢弃释放。异步守卫（guard）具有独立的基于通道的归还路径；其仿射声明并不能确立自动清理行为。参见[连接池与释放](./database#connection-pools-and-release)。

`async_database_from_pool(pool)` 返回一个 `Database<AsyncPgPool, DbReadWriteTx>`。从 `core.database.postgres` 挂载 `AsyncPgTransactions` 以调用 `begin().await` 或 `begin_with_opts(&opts).await`。两者均返回 `AsyncPgTxScope`。在 `tx.conn_ref()` 上运行语句，并通过 `tx.commit().await` 或 `tx.rollback().await` 结束作用域。

挂载 `AsyncPgReadDatabase` 以使用 `query_simple`，挂载 `AsyncPgWriteDatabase` 以使用 `execute_simple`。`DbRead` 句柄可以查询行。开启事务需要 `CanTx`，执行写入需要 `CanWrite`。

## 仿射 `PgTransaction` {#affine-pgtransaction}

`PgTransaction` 遵循与 SQLite 句柄相同的已声明仿射约束：至多一次消费使用，且不强制要求 `@must_consume`。调用方必须通过 `commit_tx` 或 `rollback_tx` 结束手动事务并处理错误；未使用的句柄不会仅仅因为它是仿射类型而被拒绝。参见[事务所有权与清理限制](./database#affine-transaction)。

`with_transaction` 在回调返回 `Ok` 后尝试提交，或在返回 `Err` 后尽力回滚。回滚失败不会替换原有的主体错误。该辅助函数或仿射声明均不能确立 panic 和取消时的清理保证。

异步事务 API 在连接 actor 确认 `BEGIN` 后返回一个 `AsyncPgTransaction`。提交和回滚会消费该令牌。若邮箱拒绝请求或回复通道关闭，事务和保存点辅助函数会返回错误码为 `ACTOR_CLOSED` 的适配器错误。若提交之后回复丢失，调用方无法从该错误中推断数据库的实际结果。

`core.database.postgres.async_connection.connect(&cfg, capacity).await` 在服务器到达 `ReadyForQuery` 后返回句柄。其克隆体将请求提交到同一主会话。`execute(&sql).await` 返回服务器的命令标签。`cancel_running_query().await` 会打开一个独立套接字，并发送来自 `BackendKeyData` 的进程 ID 与密钥。若服务器未提供密钥，取消操作将返回 `CANCEL_NO_KEY`。

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// 推荐 —— 回调组合子。
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` 将其字段保持为私有，并通过 `pg_tx_opts_default()`、`.with_isolation(...)`、`.with_mode(...)` 与 `.with_deferrable(...)` 构建事务选项：

| 选项 | 可选值 |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted`（默认）、`PgTkRepeatableRead`、`PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite`（默认）、`PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone`（默认）、`PgDfDeferrable`、`PgDfNotDeferrable` |

纵深防御：`commit_tx` 会检查 `conn.tx_status()`（由服务端每次 `ReadyForQuery` 驱动），若连接处于 `TxFailedTransaction`（Postgres 要求出错后执行 ROLLBACK）或 `TxIdle`（当前无进行中的事务）状态，则拒绝提交——返回 `DbMisuse(...)`，而不是触发静默警告 NOTICE。

对于服务器已结束事务的 `TxIdle` 状态，`rollback_tx` 会立即返回 `Ok`。否则它会发送可能失败的 `ROLLBACK`。两个终结函数即使在返回错误时也会消费该句柄；在复用连接之前应先恢复或丢弃连接，而不要尝试复用该令牌。在手动编码中，应在返回前先处理查询错误，以免早期的 `?` 跳过了回滚尝试。

## 查询取消 {#query-cancellation}

Postgres 协议 §6.1.7：取消请求必须通过*独立的* TCP 连接发送（原套接字正被活跃查询占用）。驱动从启动阶段的 `BackendKeyData` 帧中捕获 `(process_id, secret_key)`，并提供两个入口：

```verum
// 便捷形式 —— 使用连接中保存的 backend_key。
conn.cancel_running_query(&"localhost", 5432)?;

// 独立形式 —— 适用于在 PgConnection 之外持有该元组的调用方
// （连接池预留、监管看门狗、审计日志回放）。
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

传入 `Maybe.Some(local_addr)` 可将取消套接字绑定到本地端点；传入 `Maybe.None` 则由操作系统选择源地址。两种形式都会同时解析主机名和端口，包括 IPv6 字面量。成功返回表示驱动已写入完整请求。PostgreSQL 不会发送回复，且可能在此之前已经完成了查询。

当可用时，`PgConnection.cancel_running_query` 会使用主连接的本地 IP 与 IPv6 接口作用域。操作系统会为取消套接字分配独立的本地端口，以便主会话保持连接。

## LISTEN / NOTIFY {#listen-notify}

```verum
// 订阅。
conn.listen(&"orders_channel")?;

// 发布（按 SQL 标准对载荷进行单引号转义）。
conn.notify(&"orders_channel", &"order_id=42")?;

// 排空所有待处理的线协议级 NotificationResponse 条目。
let pending = conn.take_notifications();
let _pending_count = pending.len();

// 阻塞直到连接上至少收到一条通知。
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` 是内部线协议帧（其字段为私有，且访问器作用域限定在 `core.database.postgres` 内）。如需在应用层使用 `Notification` 上公开的 `channel`、`payload` 与 `sender_pid` 字段进行发布/订阅，请使用 `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream`（同步）或 `connect_listener_async` / `AsyncPgListener`（异步，参见[异步监听器与基础备份](#asynchronous-listeners-and-base-backups)）。

实现细节：每当服务器在查询轮次之间推送 `BmNotification(...)` 帧时，`read_message` 会自动将其分流至 `conn.notifications`。高层调用方看到的仍是同步响应流；通知会在后台透明地累积。

## COPY FROM / TO — 批量流式传输 {#copy-from-to-bulk-streaming}

在批量导入场景下比流水线化的 `INSERT` 还要快 5–10 倍，因为服务器跳过了逐行的 Parse+Bind 往返：

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// 批量导入 —— 每个 List<Text> 条目代表一行，以制表符分隔。
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// 批量导出。
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

`PgConnection` 上的底层驱动方法：

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` —— 自动以换行符结尾
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` —— 中途中止流
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## SCRAM-SHA-256-PLUS 认证 {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` 实现了 SCRAM-SHA-256，并在认证成功前校验服务器签名。当 TLS 处于激活状态且服务器提供 `SCRAM-SHA-256-PLUS` 时，驱动使用服务器证书哈希进行通道绑定；若缺少证书哈希则认证失败。

客户端要求 nonce、salt 和迭代次数属性按顺序出现，拒绝不支持的强制性扩展以及重复的认证属性，并要求服务器 nonce 是客户端 nonce 的扩展。格式错误的质询会使客户端停留在失败状态。独立密码学测试向量覆盖了普通及通道绑定证明以及服务端校验。

明文密码和 MD5 质询在运行时会被拒绝。配置为 `trust` 的服务器可以在没有密码质询的情况下发送认证成功；请将服务器配置为要求 SCRAM。不存在 `@allow_legacy_auth` 选择加入开关。

`PgConfig.with_connect_timeout_ms(ms)` 为解析后的地址设置 TCP 连接超时期限；零表示阻塞式 TCP 连接尝试。TLS 协商和 SCRAM 认证使用已连接流的阻塞读写。

`PtmDisable` 使用明文。其他模式会先在 TCP 连接上发送 `SSLRequest`。`PtmAllow` 接受服务器的明文回退拒绝；其余模式在服务器拒绝 TLS 时报告 `TLS_REJECTED_BY_SERVER`。如果服务器接受而 TLS 提供方失败，驱动会报告 `TLS_HANDSHAKE_FAILED`。`PtmVerifyCa` 和 `PtmVerifyFull` 均请求完整的证书校验，包括主机名校验。

## 扩展协议 {#extended-protocol}

`core.database.postgres.extended` 覆盖 Parse / Bind / Describe / Execute / Sync。位于 `core.database.postgres.pg_stmt_cache` 的每连接 LRU 缓存默认可容纳 128 条预处理语句。缓存命中时将跳过 Parse 阶段。

`PgStmtCache.lookup(&sql)` 和 `invalidate(&sql)` 比较原始 SQL 文本。引号值内部的空白符是有意义的。`insert(statement)` 使用预处理语句记录的 SQL，并返回被逐出的服务器句柄供调用方关闭。

将 `AsyncPgPreparedSession` 与单一物理连接配合使用（包括其异步句柄的克隆体）。若某次执行报告 SQLSTATE `26000`（`invalid_sql_statement_name`），`query_cached` 会重新预处理该 SQL 并使用原始类型化参数执行一次。第二次 `26000` 或任何其他执行错误都会直接传回给调用方。

### 流水线批次 {#pipeline-batches}

`PgPipeline.submit` 接收编码后的请求并返回一个仿射 `PipelineHandle`。连接驱动写入带有单个末尾 `Sync` 的批次，并按提交顺序将回复路由到各自的句柄。驱动连接推进后，调用一次 `handle.wait()` 以取出结果。句柄的收集顺序可以与提交顺序不同。

在底层线协议层面，当存在未完成的 `Sync` 轮次时，`flush_into` 返回零。`ErrorResponse` 会送达发生失败的那条语句。在 `ReadyForQuery` 时，同一批次中其后发送的语句会收到 `PIPELINE_ABORTED`。在刷新之后入队的语句仍可用于下一批次。若提前收到 `ReadyForQuery` 且缺少终结回复，受影响的语句将产生 `PIPELINE_INCOMPLETE`。关闭或丢弃流水线会唤醒所有未决句柄。

## 线协议接口 {#wire-protocol-surface}

帧构建器与解析器位于 `core.database.postgres.wire` 下：

| 模块 | 接口 |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` 读取带长度前缀的帧。`into_frame()` 返回解码后的 `PgFrame`。`into_parts()` 返回帧以及它消耗的输入字节数（包含标签与长度字段）。 |
| `wire.frontend` | `startup`、`simple_query`、`parse`、`bind`、`execute`、`sync`、`flush`、`terminate`、`cancel_request`、`copy_data`、`copy_done`、`copy_fail`、SCRAM 辅助函数 |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`；`BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` 等 |
| `wire.types` | `BE_*` / `FE_*` 字节常量、`TX_*` 状态字节、`AUTH_*` SASL 子代码 |

在 `DataRow` 中，列长度 `-1` 表示 SQL NULL，长度零表示存在的空值。两个行解码器都会拒绝截断的列、其他负长度以及声明列数之后的多余字节。`parse_data_row_arena(payload, formats, arena)` 会将每个非 NULL 列解码到连接的 `SpindleArena` 中，作为包装在 `ArenaWireRow` 里的 `ArenaSlice`，并在逐行 `ArenaScope` 内执行，从而使失败行能够回滚其部分分配。

请使用产生基于 arena 的行的同一个 `SpindleArena` 来读取它们。由于 `SpindleArena` 委派给 `GenerationalArena` 的分块固定扩容机制，扩容 arena 时会分配一块新块并将之前的块原地固定，而不会搬迁或释放原有内存；无论在行内还是跨多行发生 arena 扩容，已解码的 `ArenaSlice` 值和 `ArenaWireRow` 结果都会在其底层地址处保持存活。丢弃查询作用域（`ArenaScope.discard` / `with_query_scope`）会跨越该作用域内新增的所有块回滚快照，并使该作用域内产生的分配失效（包括存在的空字段），同时让先前作用域中的分配保持可读。重置（`SpindleArena.reset()`，在池化连接健康归还时运行）会释放已退役块、复用活跃缓冲区并推进共享代数，从而使重置前的所有 `ArenaSlice` 和 `ArenaWireRow` 变为陈旧；`destroy()` 会释放所有块并使全部切片失效。若需在作用域回滚或 arena 重置之后继续保留列字节，请在切片仍存活时调用 `slice.to_owned(&arena)`。

## 二进制类型编解码器 {#binary-type-codecs}

`core.database.postgres.wire.codec` 承载了 PostgreSQL 内建标量、数组、范围类型以及复合类型的线协议级二进制编解码器。编解码器将编码路径和解码路径分离，使参数绑定（Verum 值 → PG 字节）与行解码（PG 字节 → Verum 值）可以按类型独立演进。

分发表 `supports_binary` 对二进制路径能够处理的每种类型均返回 `true`；不在表中的类型会回退到文本 `FmtText` 表示，因此连接绝不会卡在冷门的 OID 上。

### 覆盖矩阵 {#coverage-matrix}

| PG 类型 | 解码 | 编码 | 说明 |
|---|---|---|---|
| `BOOL` / `BYTEA` | ✓ | ✓ | 透传。 |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | 网络字节序。 |
| `FLOAT4` / `FLOAT8` | ✓ | ✓ | IEEE 754。 |
| `TEXT` / `VARCHAR` | ✓ | ✓ | UTF-8。 |
| `UUID` | ✓ | ✓ | 16 字节。 |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | 微秒（µs）精度 Postgres 纪元。 |
| `INTERVAL` | ✓ | ✓ | `(months, days, µs)` 三元组。 |
| `JSON` / `JSONB` | ✓ | ✓ | 保留 JSONB 版本字节。 |
| `INET` / `CIDR` | ✓ | ✓ | 地址族字节 + 前缀长度。 |
| **`NUMERIC`** | ✓ | ✓ | 整数快速路径，以及 `Decimal` / `BigDecimal` / 文本二进制编码器。 |
| **`tsvector`** | ✓ | — | 支持二进制解码；编码通过服务端的 `to_tsvector` 完成。 |
| **`composite` / `record`** | ✓ | ✓ | 通过 `decode_composite` / `encode_composite` 为每个字段提供 `(type_oid, ArenaSlice)`。 |
| 上述所有 `T` 对应的 **`array<T>`** | ✓ | ✓ | 头部 + 逐元素分发。 |
| `range<T>` | ✓ | ✓ | `(lower, upper, flags)`。 |

线协议编解码器覆盖 PostgreSQL 内建的标量、数组与复合类型，包括 `NUMERIC` 和 `tsvector`。对于内建类型，参数绑定直接使用这些编解码器，无需回退到 `FmtText`。

### 数值参数 {#numeric-parameters}

对于整数请使用 `encode_numeric_from_int`。十进制与文本编码器接收相同的输出缓冲区和可变连接 arena。两者均返回布尔值，指示参数是否已写入。二进制解码器接收输入切片及其 arena。

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### 读取全文检索向量 {#reading-a-text-search-vector}

调用 `decode_tsvector(&slice, &arena)`，并在返回的向量上使用 `lexemes()`。每个词位（lexeme）将其文本暴露为 arena 切片，并将其位置信息暴露为借用序列。被剥离位置信息的词位具有空序列。PostgreSQL 的位置按从 1 开始的词序号计数。权重 D、C、B 和 A 分别对应值 0、1、2 和 3。

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### 复合字段 {#composite-fields}

调用 `decode_composite(&slice, &arena)` 读取二进制记录。解码后的值暴露 `field_count()` 和 `into_fields()`。每个字段通过 `type_oid()` 提供其 PostgreSQL 类型 OID。其消费性方法 `into_parts()` 返回该 OID 以及一个可选的 arena 切片；缺失的切片表示 SQL NULL。读取存在的字段时请使用同一个 arena。

`encode_composite(buf, arena, fields)` 通过可变的 `SpindleArena` 将一系列字段写入 `ArenaWireBuf`。

如需类型化访问，`decode_composite_at` 会返回包装 `TypedValue.TvComposite(TypedComposite)` 的 `Result<TypedValue, DbError>`。内部 `TypedComposite` 的 `arity()` 和 `field_at(index)` 方法按 PostgreSQL 声明顺序暴露字段。即使字段值为 SQL NULL，每个字段仍保留其线协议类型 OID。

配合连接与 `CompositeRegistry` 使用 `populate_from_pg_type` 以按名称查找字段。异步连接使用 `populate_from_pg_type_async`。未限定的类型名称遵循连接的搜索路径。带模式限定及带引号的标识符遵循 PostgreSQL 的类型名称语法。单次系统目录查询即可读取可见类型及其有序字段，包括零属性复合类型的空布局。驱动在解码每一行后会注册该快照。

当名称存在、元数一致且该字段的 OID 与模式匹配时，`field_by_name` 会借用所选字段。存在的 SQL NULL 对应一个 `value()` 为 `Maybe.None` 的字段。名称缺失、元数过期或 OID 不匹配会使查找本身返回 `Maybe.None`。

## 错误模型 {#error-model}

后端载荷解码器在遇到格式错误的回复时返回 `BackendDecodeError`。驱动通过 `dberr_from_pg` 转换服务器 `ErrorResponse` 消息。SQLSTATE 类别 `08` 产生 `DbError.ConnectionFailed`，类别 `28` 产生 `DbError.AuthFailed`。其他类别产生 `DbError.QueryFailed`，并附带 SQLSTATE、服务器消息以及可选的数字语句位置。缺失或无效的 SQLSTATE 使用 `XX000`。

当某个步骤失败且清理成功时，迁移运行器返回原始 `DbError`。若记录失败状态、回滚早期步骤或释放锁时同样失败，运行器会返回错误码为 `migration_cleanup_failed` 的适配器错误。其消息保留两个原因并指明清理阶段。合并后的错误在 `is_retryable()` 中返回 `false`。

## 解码类型化线协议行 {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` 读取 `TypedValue` 的共享切片和可选的行描述。要解码单列，请调用 `decode_field<T>(cells, index, desc)`。索引从零开始。解码器接收原始行的单列视图及所提供的描述。索引小于零或超出最后一列时，将返回错误码为 `TYPED_ROW_DECODE` 的 `DbError.Adapter`。

## 类型化行门面 —— `PgRow`（重导出为 `core.database.postgres.Row`） {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow`（定义于 `core.database.postgres.row`，并从伞状模块重导出为 `core.database.postgres.Row`）是对 `PgConnection.simple_query` 与 `execute_prepared_typed` 所返回的线协议级 `(RowDescription, List<WireValue>)` 对的按列名索引视图。11 个类型化 getter 覆盖了已注册的 PostgreSQL 标量与文本数组族，每条路径上均包含按 OID 的守卫、严格的 NULL 约束以及 TEXT + BINARY 线协议格式覆盖。

```verum
mount core.database.postgres.{Row};
// 等价的定义路径：mount core.database.postgres.row.PgRow;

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
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // 可空 BOOL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // 可空 TEXT
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // 可空 BYTEA
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

全部 11 个类型化 getter：

| 方法 | 返回类型 | OID 族 | 线协议格式 | NULL 处理 |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`、`VARCHAR`、`BPCHAR` | UTF-8（TEXT 与 BINARY 收敛一致） | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`、`VARCHAR`、`BPCHAR` | UTF-8（TEXT 与 BINARY 收敛一致） | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f`（TEXT）或 `0x00`/`0x01`（BINARY） | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f`（TEXT）或 `0x00`/`0x01`（BINARY） | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`、`INT4`、`INT8` | 十进制文本（TEXT）或符号扩展大端序（BINARY） | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`、`INT4`、`INT8` | 十进制文本（TEXT）或符号扩展大端序（BINARY） | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | 按 `bytea_output=hex` 为 `\x<hex>`（TEXT）或原始字节（BINARY） | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | 按 `bytea_output=hex` 为 `\x<hex>`（TEXT）或原始字节（BINARY） | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`、`TIMESTAMPTZ` | 规范化 PostgreSQL 文本或自 PG 纪元起的 int64 微秒（BINARY） | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`、`TIMESTAMPTZ` | 规范化 PostgreSQL 文本或自 PG 纪元起的 int64 微秒（BINARY） | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text`（1009）、`_varchar`（1015）、`_bpchar`（1014） | `{a,b,"c"}` 字面量（TEXT）或一维二进制数组（空数组可具有 0 维） | 列为 NULL 时返回 `DbError.DecodeFailed`；NULL 元素折叠为 `""`，而带引号的 `"NULL"` 保留其文本 |

另附自省接口：`column_count()`、`column_index(name) -> Maybe<Int>`、`is_null(name) -> Bool`，以及用于适配器装配的 `PgRow.new(description, values)`（`PgRow` 派生 `Clone` 与 `Debug`）。类型族不匹配时通过 `DbError.DecodeFailed { fault: DecodeFault { column_index, column_name, expected_type, found_oid, detail } }` 报错，未知列名则返回带有适配器错误码 `PG_ROW_COL_NOT_FOUND` 的 `DbError.Adapter(AdapterSpecific)`。

**NULL 约束。** 当列为 SQL-NULL 时，`get_X` 报错；`get_X_opt` 返回 `Result.Ok(Maybe.None)`。查询可空列的调用方**必须**使用 `_opt` 形式——在 NULL 列上使用 `get_text` 属于程序员错误。

## 参数化查询 API —— `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

`AsyncPgPoolGuard` 上的四个方法会预处理并执行一条语句，随后无论执行返回结果还是发生执行错误，都会尝试调用 `close_prepared`。每个 `PgRow` 保留其各列的二进制值与 SQL null。时间戳 getter 为 PostgreSQL 纪元前后的微秒返回纳秒值，并对无穷时间戳报告解码错误。请保持守卫直至操作完成，先捕获结果，然后在传播普通查询错误前显式尝试释放。`release().await` 不返回投递确认或健康状态判定；panic 与取消清理仍受限于[连接池限制](./database#connection-pools-and-release)。

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// 捕获结果，以免普通的查询错误跳过释放步骤。
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| 方法 | 成功结果 |
|---|---|
| `query` | 所有行，类型为 `List<PgRow>`。 |
| `query_one` | 第一行 `PgRow`；无可用行时报告 SQLSTATE `02000`。 |
| `query_one_opt` | 第一行，类型为 `Maybe<PgRow>`，结果为空时返回 `Maybe.None`。未提供描述信息的行会产生适配器错误。 |
| `execute_with_params` | 文本形式的命令标签，例如 `UPDATE 3`。 |

另附四个无参数委托方法，直接转发给内部的 `AsyncPgConnection`：`execute(sql)`、`simple_query(sql)`、`ping()`、`prepare(sql)`。

**参数编码。** 调用方传入 `List<Maybe<TypedValue>>`——通常通过 `core.database.postgres.wire.typed` 中的 `Tv*` 构造函数构造。`Maybe.None` 编码为 SQL NULL；`Maybe.Some(value)` 经过按 OID 分发的二进制编码器，最终写入 Bind 帧的参数区。

**结果投影。** `execute_prepared_typed` 返回的 `List<List<TypedValue>>` 中的每个单元格都会通过 `core.database.postgres.wire.typed.encode_result_cells` 编码为二进制格式的 `WireValue`（`WireFormat.FmtBinary`），并保留 SQL NULL，从而使 `PgRow` 能够通过统一的 OID 校验 getter 同时处理简单查询的 TEXT 结果与预处理语句的二进制结果。

## 异步监听器与基础备份 {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` 在工作任务完成认证并配置套接字后返回句柄。调用 `subscribe(channel, capacity).await` 创建本地接收端，随后调用 `listen(channel).await` 向 PostgreSQL 注册频道。从每条通知中读取 `channel`、`payload` 和 `sender_pid`。

`AsyncPgListener` 会在读取下一帧之前，先投递在 `LISTEN` 或 `UNLISTEN` 命令确认期间收到的通知。每个队列中仍有空位的匹配订阅者都会收到一份副本；队列已满时则会丢弃该订阅者的副本。当所有命令发送端断开连接后，监听器向 PostgreSQL 发送 `Terminate` 消息并关闭套接字。

每个表空间条目报告其 PostgreSQL OID（`oid`）、源路径（`location`）以及以 1024 字节块为单位的估算大小（`size_kb`）。表空间数据块在 `BseTsChunk { ts_idx, bytes }` 中携带其从零开始的索引与字节内容。

克隆出来的 `AsyncBaseBackupSession` 句柄消费同一个事件流。调用 `close().await` 会排空未读事件并返回工作任务的终结结果。即使某个读取端已经消费了 `BseFailed`，每个句柄依然能够获取原始数据库错误。丢弃最后一个句柄会中断正在进行的套接字读取。

在解释器中，监听器会在两次套接字读取之间让出调度权（yield），因此调用方可以在同一连接上订阅、发出命令并接收通知。当备份事件队列已满时，工作任务会让出直至读取端腾出空间。表空间数据块、清单数据块及最终事件保持其协议顺序。在解释器中，来自备份套接字的未决读取仍可能占用提交线程。

## 流式复制 {#streaming-replication}

当 PostgreSQL 发送 `CopyBothResponse` 时，复制连接进入流式模式。首个 WAL 帧对读取端保持可用。异步连接的克隆体共享同一套接字。读取操作按需拉取帧。握手与命令使用同步传输，而空闲状态的流式读取会在定时尝试之间释放会话锁。

`AsyncPgReplicationConnection.attach_cancellation_token` 和 `LsnTracker.attach_cancellation_token` 接收 `&CancellationToken`。调用方可以传入 `source.token()` 并通过 `source.cancel()` 保持控制。连接接受已处于取消状态的令牌。关闭连接会撤销其未决的注册。

关闭活跃的复制会话会发送一个 PostgreSQL `Terminate` 帧并释放套接字。如果写入该帧失败，`close().await` 会返回传输错误。随后的读取会报告一次该终结错误，然后返回 `Maybe.None`。在共享会话上第二次调用关闭将直接成功。

对于基于 `pgoutput` 的逻辑复制，每次行变更都会携带解码该变更时生效的关系描述。`PgoRelationCache.record` 按关系 ID 存储描述符并返回 `Shared<RelationMessage>`。查询会共享同一个描述符。后续的模式通告会替换缓存条目。已经投递的事件即使在缓存释放后仍保留其先前的列名和类型 OID。

`decode_pgoutput` 每次读取一个载荷。流起始（stream start）会区分第一段与延续段。流中止（stream abort）携带顶层事务 ID 与被中止的子事务 ID；其可选的 `position` 同时包含 WAL 位置与中止时间戳——从协议版本 4 起启用并行流式传输时，PostgreSQL 会发送这一对信息。解码器会拒绝已识别消息上的格式错误标志位、不完整成对数据以及多余字节，并保留未知消息标签的载荷。[PostgreSQL 逻辑复制消息格式](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html)。

当消费端收到 WAL 时调用 `update_received`，持久化存储后调用 `confirm_flush`，下游应用完成后调用 `confirm_apply`。跟踪器会报告至已确认刷新位置为止的已应用前缀。其关闭流程会等待周期性反馈停止，并在最终状态帧写入套接字后返回。PostgreSQL 在 `pg_stat_replication` 中将这些报告的位置公开为 `write_lsn`、`flush_lsn` 和 `replay_lsn`。

## 当前限制 {#whats-not-in-this-module-yet}

* 连接池弹性恢复模式（自动重连 + 重试）。
* `pgvector` 类型化编解码器。

另请参阅：[stdlib → database](./database.md) 了解跨厂商接口，以及 [stdlib → database (mysql)](./database-mysql.md) 了解姊妹实现。
