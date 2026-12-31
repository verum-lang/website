---
sidebar_position: 43
title: "core.database.mysql — 纯 Verum MySQL 8 驱动"
description: "MySQL 8 二进制协议的纯 Verum 实现——无 libmysqlclient、无 FFI 垫片。仿射事务、COM_STMT_PREPARE/EXECUTE 预处理语句、caching_sha2_password 认证、GTID 集合代数以及 binlog CDC 流式传输。"
status: partial
status_detail: "Ring 5（领域层）。core-tests/database/mysql 中的解释器覆盖范围包括 auth/caching_sha2、adapter、async_binlog、async_binlog_consumer、async_connection、async_pool、async_prepared_session、async_typed_database、binlog、binlog_rows、config、connection、decimal_codec、error、gtid、json_binary、load_data_csv、pool、prepared、stmt_cache、transaction、typed_database、typed_prepared、typed_row、wkb_decoder 以及 wire/{backend, frame, frontend, types}；实时异步 binlog 流式传输与网络路径需要单独验证。"
locale: "zh"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/zh/docs/stdlib/database-mysql"
---

# `core.database.mysql` — 纯 Verum MySQL 8 驱动 {#core-database-mysql-pure-verum-mysql-8-driver}

**Ring 5（`domain`）—— 纯 Verum MySQL 8.0 二进制协议驱动**

`core.database.mysql`——代号 **spindle (mysql backend)**——是 MySQL 8.0 二进制协议的纯 Verum 实现。其编码器和解码器不使用 `libmysqlclient` FFI 垫片。这不会移除底层[网络运行时](./net.md)的依赖。

该适配器实现了定义在 `core.database.common.protocol` 中的跨厂商协议（`Adapter`、`Connection`、仿射 `Transaction`、`Pool`、`Row`、`Params`），因此处理器代码可以在 SQLite / Postgres / MySQL 后端之间便携迁移——参见[跨厂商能力对照表](./database#postgres-mysql-parity-surface)。

## 选择 MySQL 驱动接口 {#choosing-a-mysql-driver-surface}

| 需求 | 使用 | 主要接口 |
| --- | --- | --- |
| 同步查询、`caching_sha2_password` 认证与显式连接池 | `core.database.mysql.{connection, pool}` | `MysqlConfig`、`connect`、`MysqlConnection`、`MysqlPool`、`MySimpleQueryResult` |
| 非阻塞异步连接、连接池、缓存预处理会话与类型化句柄 | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`、`AsyncMysqlPool`、`AsyncMysqlPreparedSession`、`async_mysql_database_from_pool` |
| 显式或回调作用域事务、隔离级别与保存点 | `core.database.mysql.transaction` | `with_transaction`、`MysqlTransaction`、`MyTxOpts`、`AsyncMysqlTxScope`、`savepoint` |
| 参数化二进制协议预处理语句（`COM_STMT_PREPARE` / `EXECUTE`） | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`、`prepare`、`execute_prepared`、`typed_prepared_rows`、`MysqlStmtCache` |
| 批量 `LOAD DATA LOCAL INFILE`、binlog CDC 流式传输与 GTID 检查点 | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`、`AsyncMysqlBinlogStream`、`attach_table_map_cache`、`GtidSet`、`parse_gtid_set`、`BinlogConfig` |
| MySQL 二进制 `DECIMAL` 与空间 WKB/EWKB → GeoJSON 解码 | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`、`decode_mysql_decimal_to_bigdecimal`、`decode_wkb`、`decode_geometry_with_srid`、`MysqlTypedRow` |
| 可在 SQLite、PostgreSQL 与 MySQL 之间移植的厂商无关代码 | [`core.database.common`](./database) | `Adapter`、`Connection`、`Transaction`、`Pool`、`DbError` |

## 快速开始 {#quick-start}

### 纯配置构建器（无需数据库服务器即可运行） {#pure-mysql-config}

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

### 连接并执行查询 {#connecting-and-querying}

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

## 架构分层 {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  公共 API             MysqlConnection, MysqlTransaction   │
├─────────────────────────────────────────────────────────────┤
│ L6  会话层               预处理语句（二进制协议）            │
├─────────────────────────────────────────────────────────────┤
│ L5  命令层               COM_QUERY / COM_STMT_PREPARE /      │
│                          EXECUTE / CLOSE / RESET / PING       │
├─────────────────────────────────────────────────────────────┤
│ L4  认证层               caching_sha2_password（默认）       │
├─────────────────────────────────────────────────────────────┤
│ L3  线协议帧层           MysqlPacket（长度前缀帧）           │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  通过 core.net.tls                   │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  通过 core.net.tcp.TcpStream         │
└─────────────────────────────────────────────────────────────┘
```

## 建立连接 {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` 按位置依次接收五个连接字段。
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` 接收的是数值型的排序规则 ID，而不是名称——
// 默认值为 255（utf8mb4_0900_ai_ci）。
let cfg = cfg.with_character_set(255);

// 或者用于临时本地实例：
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

拥有所有权的 `MysqlConfig` 实现了 `Send`，可以移动到建立连接的线程中。

`core.database.mysql.async_connection.connect(&cfg, capacity).await` 在认证完成后返回一个句柄。它的克隆句柄共享来自服务端问候包的连接 ID。工作器会保留服务端报告的受影响行数。`cancel_running_query().await` 使用原始凭证建立第二个连接，并发送带有该 ID 的 `KILL QUERY`。`close().await` 在主会话上发送 `COM_QUIT`。

`with_connect_timeout_ms` 以毫秒为单位设置 TCP 连接预算时间，默认值为 10,000。超时的连接尝试返回 `DbError.TimedOut`，阶段为 `TpConnect`。被拒绝的连接返回 `DbError.ConnectionFailed`，原因为 `CekConnectRefused`。

`AsyncMysqlPool.launch` 接收一个正数最大值，以及一个介于零和该最大值之间的最小值。最小值为零时将启动空池，并将第一次连接推迟到借出（checkout）时。无效的容量参数会在建立连接前返回适配器错误 `ASYNC_POOL`。

同步 `MysqlPool` 的借出需要显式执行健康归还或丢弃释放。`AsyncMysqlPoolGuard` 使用基于通道的另一套归还路径；仿射所有权并不建立自动清理机制。参见[连接池与释放](./database#connection-pools-and-release)。

`async_mysql_database_from_pool(pool)` 返回一个 `Database<AsyncMysqlPool, DbReadWriteTx>`。从 `core.database.mysql` 导入 `AsyncMysqlTransactions` 以调用 `begin().await` 或 `begin_with_opts(&opts).await`。两者都会返回一个 `AsyncMysqlTxScope`。在 `tx.conn_ref()` 上执行语句，并使用 `tx.commit().await` 或 `tx.rollback().await` 结束该作用域。

导入 `AsyncMysqlReadDatabase` 以使用 `query_simple`，导入 `AsyncMysqlWriteDatabase` 以使用 `execute_simple`。`DbRead` 句柄可查询行记录。开启事务需要 `CanTx`，执行写入需要 `CanWrite`。

执行简单查询将返回 `MySimpleQueryResult`。调用 `result.rows()` 可按服务端顺序借用行集合。没有匹配行的查询将返回空列表。

## 仿射 `MysqlTransaction` {#affine-mysqltransaction}

`MysqlTransaction` 被声明为 `affine`，且不带 `@must_consume` 约束：它允许最多一次消费使用。调用方必须通过 `commit_tx` 或 `rollback_tx` 显式结束手动事务，并处理返回的错误。该修饰符不会拒绝所有遗漏终止调用的情况，也不会建立作用域退出时的自动清理。参见[事务所有权与清理限制](./database#affine-transaction)。

`with_transaction` 会在回调返回普通 `Ok` 结果时尝试提交，并在返回 `Err` 时执行尽力回滚；如果回滚也失败，则保留原始主体错误。它不会安装 panic 或取消守卫。即使发生错误，终止调用也会消耗该令牌；在复用连接前必须恢复或丢弃该连接。MySQL 专属选项如下：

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

`MyTxOpts` 将其字段保持为私有，并通过 `my_tx_opts_default()`、`.with_isolation(...)` 与 `.with_mode(...)` 为单个事务选择隔离级别和访问模式：

| 选项 | 取值 |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead`（驱动默认）、`MyTkReadCommitted`、`MyTkReadUncommitted`、`MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite`（默认）、`MyAmReadOnly` |

`MyTxOpts.begin_statements()` 按执行顺序返回两条命令。例如，可串行化只读选项会生成 `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE`，随后是 `START TRANSACTION READ ONLY`。同步驱动会在同一连接上等待第一条回复后再发送第二条命令。异步驱动会在一次 actor 请求中执行这两个步骤。两者都仅在服务端接受两条命令后才返回事务句柄。隔离级别设置仅对下一个事务生效。[MySQL 事务特性文档](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## 预处理语句（二进制协议） {#prepared-statements-binary-protocol}

在重复查询上比 `COM_QUERY` 文本协议快 3–5×，**同时也是**参数化值唯一安全的接口（文本协议字符串拼接会招致 SQL 注入）。

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY（param_int 生成 SpLongLong / MY_TYPE_LONGLONG）

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` 和 `invalidate(&sql)` 比较原始 SQL 文本。引号值内部的空白字符具有语义区别。`insert(statement)` 使用预处理语句记录的 SQL，并返回任何被淘汰的服务端句柄供调用方关闭。

`AsyncMysqlPreparedSession.query_cached` 为单个物理连接维护预处理语句。该连接的克隆句柄可以使用同一会话。如果 MySQL 返回 `ER_UNKNOWN_STMT_HANDLER`（1243），该会话会重新准备 SQL 并使用原始参数值再次执行一次。第二次出现 1243 或其他任何执行错误都会返回给调用方。

`StmtParam` 涵盖二进制协议类型集合：

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 小端序
    | SpLong(Int)            // i32 小端序
    | SpLongLong(Int64)      // i64 小端序
    | SpDouble(Float64)      // IEEE 754 双精度小端序
    | SpFloat(Float)         // IEEE 754 单精度小端序
    | SpString(Text)         // 长度编码 UTF-8
    | SpBlob(List<Byte>);    // 长度编码原始字节
```

`MY_TYPE_*` 常量（`MY_TYPE_TINY=0x01`、`MY_TYPE_LONGLONG=0x08`、`MY_TYPE_VAR_STRING=0xFD`、`MY_TYPE_BLOB=0xFC` 等）覆盖了字段类型线字节。

`typed_prepared_rows(&result, &stmt)` 使用预处理语句时记录的列类型转换每一行。空结果将生成空列表。如需解码 `parse_binary_row` 返回的单条原始行，请使用 `typed_prepared_row(&row, &column_types)`。

数据包读取器会为每个变长字段消费其长度前缀。类型化解码器保留 NULL 位置，读取有符号整数和 IEEE 浮点字段，并将 BLOB 内容作为字节列表返回。字符串字段在为有效 UTF-8 时返回文本，否则返回字节序列。当行中的值数量与列类型数量不一致时，返回 `PREPARED_ROW_ARITY`。数值单元格大小不正确时返回 `PREPARED_CELL`。

使用错误的参数数量调用 `execute_prepared` 将返回带有错误码 `PARAM_COUNT_MISMATCH` 的 `DbError.Adapter`。

感知 `CAP_DEPRECATE_EOF`：MySQL 8+ 会跳过 ColumnDefinitions 之间的中间 EOF 数据包，因此驱动仅在未协商该能力时才有条件地执行 `recv_packet` 接收 EOF。

## 解码类型化 binlog 行 {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` 读取 binlog 列值的共享切片。当你拥有 `DecodedRow` 时，可将 `row.as_slice()` 传给 `T.from_mysql_row`。如需解码单个列，可调用 `decode_field<T>(row.as_slice(), index)`。索引从零开始。解码器接收原始行的单列视图。索引小于零或超出最后一列时，将返回带有错误码 `MYSQL_TYPED_ROW_DECODE` 的 `DbError.Adapter`。

## 空间几何解码（WKB / EWKB → GeoJSON） {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` 将 MySQL `GEOMETRY` 列与 binlog 行事件中携带的二进制几何值解码为 RFC 7946 GeoJSON `JsonValue` 对象（`Point`、`LineString`、`Polygon`、`MultiPoint`、`MultiLineString`、`MultiPolygon` 与 `GeometryCollection`）：

- `decode_wkb(bytes)` 与 `decode_ewkb(bytes)` 同时支持小端（`1`）和大端（`0`）字节序头（包括混合字节序的嵌套几何对象）、PostGIS EWKB 高位类型标志（`EWKB_FLAG_Z`、`EWKB_FLAG_M`、`EWKB_FLAG_SRID`）以及 ISO WKB Z/M/ZM 偏移量（`+1000`、`+2000`、`+3000`）。
- `decode_geometry_with_srid(bytes)` 会解析 WKB 主体之前的 MySQL 4 字节小端 SRID 前缀，并在 SRID 非零时附加一个 EPSG `crs` 成员（若内部 EWKB 已携带 SRID，则予以保留）。
- 被截断的缓冲区、无效的字节序标记以及未知的几何类型码均会返回带有错误码 `WKB_DECODE` 的 `DbError.Adapter`。

## 二进制定点数（Decimal）字段 {#binary-decimal-fields}

`core.database.mysql.decimal_codec` 通过 `encode_mysql_decimal` 和 `encode_mysql_decimal_from_bigdecimal` 将有符号 `Decimal` 和 `BigDecimal` 值写入 MySQL 的 `DECIMAL(precision, scale)` 字段。两者均返回一个 `Bool`。它们会将多余的小数位向零截断，如果整数部分超出列宽则返回 `false`。

`mysql_decimal_byte_length` 返回字段的字节大小，对于无效声明则返回零。精度（precision）范围为 1 到 65，小数位数（scale）范围为 0 到 30 且不超过精度。`decode_mysql_decimal_to_bigdecimal` 保留带符号系数和声明的小数位数。被截断的字段、无效声明或超出其位宽的数字分组都会返回 `DbError`。Binlog 行事件使用相同的字段解码器。[MySQL DECIMAL 存储格式](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## `caching_sha2_password` 认证 {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` —— MySQL 8 默认认证插件。
流程如下：

1. 服务端在初始握手（Handshake）中发送加扰挑战（scrambled challenge）。
2. 客户端计算 `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`。
3. 带有缓存密码验证器的服务端可以返回 `AuthMoreData(0x03)` 后跟一个 OK 数据包。`AuthMoreData(0x04)` 请求完整认证。驱动会在 TLS 内部发送密码，或在明文连接上请求服务端的 RSA 公钥。

初始握手会暴露服务端通告的认证插件。X.509 解码器从 DER 编码的 RSA 公钥中提取无符号模数与指数。连接驱动还需要 MySQL 流适配器以完成认证。

## 线协议接口 {#wire-protocol-surface}

帧构造器与解析器位于 `core.database.mysql.wire` 下：

| 模块 | 接口 |
|---|---|
| `wire.frame` | `try_parse_packet` 在帧不完整时返回 `None`。对于完整帧，`outcome.into_parts()` 返回数据包及需从输入消费的字节数。`MysqlPacket.sequence()` 和 `payload()` 暴露序列字节与载荷。 |
| `wire.frontend` | `handshake_response`、`com_query`、`com_ping`、`com_quit`、`com_init_db`、`com_reset_connection`、`com_stmt_prepare`、`com_stmt_execute`、`com_stmt_close`、`com_stmt_reset`、`auth_switch_response`、`MY_TYPE_*` 字段类型字节，以及二进制 EXECUTE 协议的参数编码器 |
| `wire.backend` | `parse_initial_handshake`、`parse_ok`、`parse_err`、`parse_auth_switch`、`parse_auth_more`、`parse_column_def`、`parse_stmt_prepare_ok`、`parse_binary_row`、`classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | 能力标志（`CAP_*`）、状态标志（`STATUS_*`）、`COM_*` 操作码、`SPINDLE_CLIENT_FLAGS` |

数据包解码器在读取标签之前会检查最小头部长度（`MyFrameError` 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`）。对于截断的头部，可匹配 `MyFrameError.FeShort { wanted, available }`。当标签属于其他数据包类型时，`MyFrameError.FeUnexpectedHeader { expected, actual }` 会携带两个线协议字节。

能力集 `SPINDLE_CLIENT_FLAGS` 协商全部 11 个标志：
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`。

## 流式写入本地 infile {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` 将提供的 SQL 发送给连接 actor，并在等待其确认后返回写入器。调用 `writer.cancel(&reason).await` 会将该原因投递给 actor 并等待单独的取消回复。如果在打开过程中请求邮箱或其回复通道关闭，调用将返回带有错误码 `ACTOR_CLOSED` 的 `DbError.Adapter`。

## 消费异步 binlog 事件 {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` 包装一个现有流。其 `next_change().await` 在模式（schema）到达时返回 `BcTableMap`。对于行事件，在对应表 ID 尚未收到模式之前返回 `BcRowsRaw`，收到后则返回包含行数据及其模式快照的 `BcRowsDecoded`。同一 ID 的后续表映射将支配之后的行数据，而先前的已解码变更保留其原始快照。行解码错误将返回 `BcTerminated`，无关事件则在 `BcOther` 中保留其原始载荷。

## 异步 binlog 关闭 {#asynchronous-binlog-shutdown}

`AsyncMysqlBinlogStream` 及其克隆句柄共同消费同一个事件流。调用 `close().await` 会请求关闭、中断正在进行的套接字读取并排空未读事件。每个克隆句柄都会收到相同的终止结果。`next_event_message()` 已报告的服务端或解码错误同样可从 `close()` 获取。丢弃最后一个句柄也会请求关闭并中断读取。

当 binlog 事件队列已满时，工作器会让出执行权直到读取方腾出空间。事件保持其线协议顺序。在解释器中，从空闲的服务端套接字读取仍可能占用提交任务的线程。

## GTID 集合代数与断点续传复制 {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid`（从 `core.database.mysql` 重新导出）实现了标准的 MySQL GTID 集合解析、格式化、集合代数以及用于 `COM_BINLOG_DUMP_GTID` 和 `ET_PREVIOUS_GTIDS` 事件的二进制线协议序列化。

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // 严格解析：遇到格式错误的 UUID 或区间时返回 DbError
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| 项 | 签名 / 方法 | 说明 |
|---|---|---|
| `GnoInterval` | `new(start, end)`、`singleton(gno)`、`contains(&self, gno)`、`count(&self)` | 内存中的闭区间 `[start, end]`（`end >= start`）；在二进制线协议上转换为半开区间 `[start, end + 1)` |
| `GnoIntervalSet` | `new()`、`is_empty()`、`arity()`、`count()`、`contains(gno)`、`add(iv)`、`clone()` | 按源 UUID 分组的有序、不重叠且极大合并的区间集合 |
| `GtidSet` | `new()`、`is_empty()`、`arity()`、`count()`、`contains(&uuid, gno)`、`add_gtid(uuid, gno)`、`add_interval(uuid, iv)`、`union(&other)`、`intersect(&other)`、`subtract(&other)`、`clone()` | 按 UUID 规范排序并支持完整集合代数的集合 |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | 往返转换 MySQL 的 `uuid:1-100:200` 文本格式；暴露 `GTID_PARSE_BAD_UUID`、`GTID_PARSE_BAD_INTERVAL`、`GTID_PARSE_EMPTY_INTERVAL` 与 `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | 以 `encode_gtid_wire` / `decode_gtid_wire` 重新导出，用于 `COM_BINLOG_DUMP_GTID` 二进制载荷（`GTID_DECODE_TRUNCATED`、`GTID_DECODE_BAD_INTERVAL`） |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | 由 `BinlogConfig.from_gtid_set`、`BinlogConfig.try_from_gtid_text` 与 `BinlogConfig.from_gtid` 使用的结构化起始位置 |

从持久化存储加载检查点时，请优先使用 `BinlogConfig.try_from_gtid_text(server_id, text)` 或 `BinlogConfig.from_gtid_set(server_id, set)`；`BinlogConfig.from_gtid` 在解析出错时会静默回退到空的 `GtidSet`。

## 当前限制 {#current-limitations}

* 在 `MtmDisable` 模式下，流直接读写 TCP。TLS 升级会消耗该连接。加密连接需要提供握手与记录操作的运行时提供者。
* 组复制拓扑检测与主/从只读路由尚未实现。

另请参阅：[stdlib → database](./database.md)（跨厂商通用接口）与[stdlib → database (postgres)](./database-postgres.md)（姊妹实现）。
