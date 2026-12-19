---
title: "core.database — 原生 SQLite（代号 “loom”）"
description: "纯 Verum 实现的 SQLite 3.x 重构——8 层存储栈（从 L0 VFS 到 L7 API），具备基于 actor 的分页器（pager）、CBGR（基于能力与代际的引用）arena 页缓存、WAL 与回滚日志，以及经过 SMT 验证的 B 树和 WAL 不变量。"
status: undocumented
locale: "zh"
canonicalId: "stdlib/database"
canonicalSha256: "3061fd3d8b56bceb"
slug: "/zh/docs/stdlib/database"
---

# `core.database` — 原生 SQLite（"loom"） {#core-database-native-sqlite-loom}

`core.database.sqlite.native`——代号 **loom**——是对 SQLite 3.x 的纯 Verum
重写。它不包含任何 C 代码；从虚拟文件系统到 VDBE 解释器的每一层都由
Verum 编写，并使用标准库的 arena 分配器、异步运行时和监督树进行编排。

之所以构建 loom，是因为 SQLite 的 C 实现假设了一个类 POSIX 的单进程世界——
将其嵌入 Verum 运行时内部可以带来以下优势：

- **结构化并发。** 分页器（pager）是一个受标准库监督树监督的 actor；
  检查点任务（checkpointer）、WAL 写入器以及游标任务都在与其它 Verum
  子系统相同的生命周期机制下运行。
- **基于 Arena 的页缓存。** 页存储在带有代际 epoch 标记的 CBGR（基于能力与代际的引用）
  arena 中，因此跨越分页器重启的迷途游标会安全失败，而不会返回过时的字节数据。
- **机器检查的不变量。** B 树平衡、WAL 头部校验和以及页槽一致性都带有
  `@verify` 契约，并在构建时由 SMT 层消解验证。
- **可测试性。** 带有故障注入功能的 `MockVfs` 与生产环境的 `PosixVfs`
  实现同一套 `VfsProtocol` 协议，因此针对真实 SQLite 的确定性仿真测试（DST）
  成为一等测试模式。

## 架构 {#architecture}

代码库自底向上分为八个层次（L0——VFS 至 L7——公共 API），遵循唯一一条规则：
每一层仅依赖于其下方的层。深入解析文档
[`Loom — SQLite 引擎深度解析`](./database-sqlite-architecture)
逐层介绍了各层的细节；下图展示了整体架构鸟瞰。

```mermaid
flowchart TD
    L7["L7 API：Database、PreparedStatement、DbError"]
    L6["L6 Session：Connection、SchemaCache、TxMode"]
    L5["L5 SQL：词法分析器、解析器、解析绑定器、查询规划器、代码生成器"]
    L4["L4 VDBE：寄存器 SSA 字节码虚拟机，89 条操作码"]
    L3["L3 B-tree：游标、页布局、平衡"]
    L2["L2 Record：varint、类型亲和性、排序规则"]
    L1["L1 Pager：actor、页缓存、WAL + 回滚日志"]
    L0["L0 VFS：VfsProtocol、MemDbVfs、PosixVfs、MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

正交维度：

| 维度 | 关注点 |
|------|--------|
| **S** — 监督（Supervision） | 针对分页器 + 检查点任务的监督树；通过 `core.runtime.supervisor` 传播故障 |
| **O** — 可观测性（Observability） | 围绕每一层的 `core.tracing` span；`core.metrics` 计数器 / 直方图 |
| **V** — 验证（Verification） | `@verify` 精化类型 + 由 SMT 消解的 B 树 / WAL 不变量 |
| **T** — 测试（Testing） | DST、模糊测试（`vcs/fuzz/sqlite/`）、与 C-SQLite 的差分测试 |

## 标准库复用 {#stdlib-reuse}

loom 明确*不是*一个封闭的孤岛。它复用了以下组件：

| 标准库原语 | 用途 |
|------------|------|
| `core.encoding.varint` | SQLite varint 编码（记录头、rowid） |
| `core.collections.{btree, map}` | 内存有序映射（临时表、排序器） |
| `core.collections.list`、`core.collections.map` | 分页器缓存中的自有页缓冲区和页号查找 |
| `core.async.{nursery, channel}` | 分页器 actor 邮箱 + 检查点工作协程 |
| `core.runtime.supervisor` | 分页器 + 检查点任务监督 |
| `core.tracing`、`core.metrics` | 可观测性 |
| `core.sys.locking`、`core.sys.durability` | 平台 I/O、POSIX 锁、`fsync` / `fdatasync` |

## 打开数据库 {#opening-a-database}

`Database.from_connection(connection)` 接管一个已打开的 `SqliteNativeConnection`
的所有权，并保留其访问模式及任何活动事务。

```verum
mount core.database.sqlite.native.l7_api.{Database, DbError,
    open_memory_db, open_readwrite};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // 三种能力级别——只读 / 读写 / 管理（DDL）。
    let mut db: Database = open_readwrite()?;

    db.execute(&"CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL)".into())?;
    db.execute(&"INSERT INTO users (id, name) VALUES (1, 'alice'), (2, 'bob')".into())?;

    let rows = db.query_all(&"SELECT id, name FROM users ORDER BY id".into())?;
    for row in rows.iter() {
        let _id = row[0].as_int();
        let _name = row[1].as_text();
    }
    Ok(())
}
```

### 能力级别 {#capability-levels}

| 模式 | 可执行 SELECT | 可执行 INSERT / UPDATE / DELETE | 可执行 CREATE / DROP / ALTER |
|------|---------------|----------------------------------|------------------------------|
| `ConnectionMode.CmRead` | ✓ | — | — |
| `ConnectionMode.CmWrite` | ✓ | ✓ | — |
| `ConnectionMode.CmAdmin` | ✓ | ✓ | ✓ |

尝试执行超出当前能力级别的操作会快速失败，并返回 `DbError.DbReadonly` 或
`DbError.DbAuthDenied`——该错误会在语句到达 VDBE *之前*暴露，从而确保不会泄漏任何部分副作用。

## L7 — 公共 API {#l7-public-api}

```verum
public type Database is { conn: Connection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // 仿射事务句柄——参见下文“事务”一节。
    public fn begin_tx(&mut self)           -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_immediate(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_exclusive(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn commit_tx(&mut self, tx: SqliteTransaction)   -> Result<(), SqliteApiDbError>;
    public fn rollback_tx(&mut self, tx: SqliteTransaction) -> Result<(), SqliteApiDbError>;
    public fn with_transaction<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);
    public fn with_transaction_immediate<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);

    public fn close(self);                                        // 仿射消耗
}
```

### 仿射 `Transaction` {#affine-transaction}

`Transaction` 被声明为 `affine`：它允许**至多一次消耗性使用**。该声明
并不强制要求在离开作用域前必须消耗。`linear` 或 `@must_consume` 才表达
更强的局部消耗义务；而这些事务句柄均不具备这两种约束。参见
[线性类型](/zh/docs/language/linearity)。

调用者必须使用 `commit_tx` 或 `rollback_tx` 显式结束手动开启的事务，并处理
返回的错误。这是 API 使用要求，而非从 `affine` 推断出的保证。提前返回、
panic 或取消都可能绕过终结调用。在这两种执行后端上，均未确立在这些路径上
自动回滚和清理资源的能力。此外，消耗令牌也不证明数据库操作成功：终结调用
可能在接管所有权后返回错误。

```verum
public type affine Transaction is {
    started_at_depth: Int,    // 用于健全性检查的事务深度快照
    kind: TxKind,             // 延迟（Deferred）/ 立即（Immediate）/ 独占（Exclusive）
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

纵深防御：`commit_tx` 会检查连接的事务深度（由等价于服务端 `ReadyForQuery`
的每次状态转换驱动），如果发现存在悬空的保存点（savepoint），则拒绝提交——
转而返回 `DbMisuse(...)`，而不是破坏事务状态。

### 作用域事务 {#scoped-transactions}

`Database.with_transaction(work)` 接管一个已打开连接的所有权，并将其与结果一同返回。它启动一个延迟（deferred）事务。`with_transaction_immediate(work)` 启动一个立即（immediate）事务。如果已有事务处于打开状态，调用者会收到同一连接以及一个 `DbMisuse` 错误。此前打开的事务仍保持活动状态。

实现 `SqliteTransactionWork`，声明其关联类型 `Output`，并实现 `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`。结果可以携带自有数据，或携带由调用者提供且生命周期长于该事务的引用。

在 `run` 期间，`session.execute(&sql)` 在原连接上执行 SQL。`session.query_all(&sql)` 读取自有行数据，而 `session.inspect(observer)` 将数据库借给一个返回 `Result<(), SqliteApiDbError>` 的同步观察器。外层操作拥有事务控制权。通过 `session.execute` 发出 `BEGIN`、`COMMIT`、`ROLLBACK`、`SAVEPOINT` 或 `RELEASE` 会返回 `DbMisuse`。

事务会话在连接返回前关闭。保留的会话在后续使用时将返回 `DbMisuse`。返回 `Ok` 结果会提交已更改的行。提交错误会返回给调用者。返回 `Err` 结果会回滚行更改并保留操作返回的错误。诸如 `CREATE TABLE` 之类的模式更改在原生连接的内存目录中会在回滚后保留下来。

下面的回调创建一个表并写入一笔付款。调用者使用返回的连接读取已提交的金额 `41`。

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l4_vdbe.register.Register;
mount core.database.sqlite.native.l7_api.{
    SqliteApiDbError, SqliteTransactionSession, SqliteTransactionWork, open_admin,
};

const CREATE_PAYMENT: Text = "CREATE TABLE payment (amount INTEGER)";
const READ_PAYMENT: Text = "SELECT amount FROM payment";

type AddPayment is {};
implement SqliteTransactionWork for AddPayment {
    type Output = ();
    fn run(self, session: SqliteTransactionSession) -> Result<(), SqliteApiDbError> {
        session.execute(&CREATE_PAYMENT)?;
        session.execute(&"INSERT INTO payment VALUES (41)")
    }
}

fn payment_total() -> Result<Int, SqliteApiDbError> {
    let db = open_admin()?;
    let (mut committed, result) = db.with_transaction(AddPayment {});
    result?;
    let rows = committed.query_all(&READ_PAYMENT)?;
    if rows.len() == 1 && rows[0].len() == 1 {
        match rows[0][0] { Register.RInt(n) => Result.Ok(n), _ => Result.Ok(0) }
    } else { Result.Ok(0) }
}
```

### 在线备份 {#online-backup}

`backup_to_path_in_one_go` 复制已提交的 SQLite 页，关闭目标文件并重新打开
完成后的文件。它返回一个已打开的 `Database`，或返回复制、终结、关闭或重新打开
过程中产生的错误。

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l7_api.backup.backup_to_path_in_one_go;
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};

fn snapshot_to(source: &Database, path: &Text) -> Result<(), SqliteApiDbError> {
    let snapshot = backup_to_path_in_one_go(source, path)?;
    snapshot.close();
    Result.Ok(())
}
```

对于有界增量复制，`backup_init_to_path(&source, path)` 会打开目标文件。
`backup_init_into(&source, destination)` 则接受一个现有的可写数据库。
返回的仿射 `BackupSession` 拥有该目标数据库。每次调用 `backup_step` 时都应
传入同一个源连接。使用 `from_n_pages(n)` 请求一个批次。零值表示不执行工作，
负值表示请求所有剩余页。`session.page_count()` 和 `session.remaining()` 以页为
单位报告进度。

成功的最后一步会写入暂存的页，将目标文件大小调整为源数据库范围，检查其物理大小，
并应用目标数据库配置的同步策略。完成这些操作后，它返回 `BoDone`。I/O 失败则返回
`BoFailed`。`backup_finish` 和 `backup_abandon` 都会将自有的目标数据库转移给
调用者。被中断的会话可能包含部分页。在返回的目标数据库关闭之前，其文件始终处于
独占锁定状态。`Database.close()` 会刷新待写入的页并释放底层句柄，返回单元值。
终结过程中的 I/O 失败可能导致目标文件处于部分写入状态。

这些打开文件的辅助函数使用 4096 字节页。源数据库必须使用回滚日志模式，且其头部页
大小必须与分页器匹配。请为每个数据库及其日志使用与 SQLite 相同的路径名。一个批次
会在源数据库上持有一个共享 SQLite 锁。在批次之间，如果页数或 SQLite 头部变更
计数器发生变化（包括保持文件大小不变的提交），复制过程将重新启动。目标数据库从
初始化直到最终同步期间始终持有一个独占 SQLite 锁。初始化时若遇到冲突的锁、活动的
源事务或脏分页器，将返回 `DbBusy`。

该操作拒绝带有相邻 `-journal` 或 `-wal` 文件（包括崩溃后残留的日志）的源数据库或
目标数据库。请先使用 SQLite 完成恢复，然后再进行复制。WAL 模式的源数据库以及保留在
连接内存目录或行存储中的 SQL 更改同样会返回 `DbUnsupported`。源与目标为同一文件的
复制将返回 `DbMisuse`。

### 连接级钩子 {#connection-level-hooks}

八个观测接口（`commit` / `rollback` / `update` / `pre_update` / `authorizer` /
`busy` / `progress` / `trace`）通过 `Database.set_*_hook` 接入。采用后注册者
覆盖的策略（Last subscriber wins）。

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` 在连接最终完成 COMMIT *之前*触发；`CdAbort(msg)` 会将其转化为
强制 ROLLBACK。更新钩子（update-hook）由 L4 VDBE 的 Insert / Update / Delete
操作码触发——每次程序运行都会捕获变更日志，并由 L6 写回桥接器重放，从而使
订阅者能够看到每一条已提交行变更的 `(op, schema, table, rowid)` 元组。

### 类型化 PRAGMA 接口 {#typed-pragma-surface}

原始的 `db.execute("PRAGMA cache_size = 1000")` 虽然可用，但缺乏类型安全性——
拼写错误的名称（如 `cach_size`）在 SQLite C 实现中会静默无操作。类型化接口使用
`PragmaKind` 枚举，使拼写错误成为*编译期错误*：

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

通用接口（`pragma_get` / `pragma_set`）返回 / 接受
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`，
供需要抽象持有该值的调用方（CLI 驱动、REPL、审计日志重放）使用。

`pragmas.dispatch.execute` 也接受内存中的 `PragmaConfig`。它以大小写不敏感的方式
解析名称，并接受赋值表达式或带括号的参数。读取 `pragma_list` 会返回用于查找的同一
目录中的名称。无效值会返回 `PrError` 并保留先前设置。例如，`page_size` 接受 512 到
65536 之间的 2 的幂。需要页数据或模式数据的操作（包括 `integrity_check`）在此入口
点会返回 `PrError`。

### 增量 BLOB I/O {#incremental-blob-i-o}

在 rowid 表的 BLOB 或 TEXT 单元格上打开句柄。读取操作会复制所请求的字节范围。写入操作会保留存储类型与原始字节长度。若 TEXT 写入会产生无效 UTF-8，则返回 `DbDataTypeMismatch` 并保持单元格原样不变。

```verum
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};
mount core.database.sqlite.native.l7_api.blob.{blob_open, blob_write, blob_close};

fn replace_first_byte(db: &mut Database, rowid: Int64, value: Byte) -> Result<(), SqliteApiDbError> {
    let handle = blob_open(db, &"main", &"docs", &"body", rowid, true)?;
    let written = blob_write(db, handle, 0, &[value]);
    blob_close(db, handle)?;
    written
}
```

`blob_bytes` 返回打开时记录的大小。即使是空操作仍会检查句柄、偏移量和写权限。失败的 `blob_reopen` 会使句柄失效。原生行存储目前通过位置标识行，因此在删除或重排表中的行之前请先关闭句柄。

### 缓存已编译的语句 ID {#caching-compiled-statement-ids}

`core.database.sqlite.native.stmt_cache.cache` 模块为将整数 ID 分配给已编译语句的
调用方提供 `StatementCache<P>`。可使用同级 `policy` 模块中的
`cache_new(capacity, lru())`、`lfu()` 或 `fifo()` 创建缓存。缓存拥有所传入策略的
所有权。若需在运行时选择策略，可传入带有存活 `&dyn EvictionPolicy` 的
`borrow_policy(policy)`。

`insert` 和 `lookup` 接收 SQL 文本和以纳秒为单位的单调时间戳。命中会更新条目的
时间戳和复用计数。插入等价键会替换其程序 ID 并记录一次复用。LRU 驱逐最旧的
时间戳。LFU 驱逐使用次数最少的条目，并在相同时按时间戳打破平局。FIFO 按插入顺序
选择。自定义策略可检查每个候选项的 `evictable()`、`use_count()` 和
`last_used_ns()`。如果策略拒绝驱逐，或者选择了已固定（pinned）或越界的条目，
已满的缓存将返回 `CeNoSpace`。

`pin` 可保护条目免受驱逐以及 `clear_unpinned()` 的清理。`stats_snapshot()`
报告命中数、未命中数、驱逐数、已固定数量和容量。`CacheKey.positional_parameter_count()`
和 `named_parameter_count()` 分别报告匿名占位符出现次数和不同的命名参数数量。

### 读取 FTS5 倒排项 {#reading-fts5-postings}

`core.database.sqlite.native.fts5.index` 模块通过
`InvertedIndex.add_posting(term, posting(rowid, column, position))` 接收出现记录。
`flush()` 将当前词项词典移入 L0 段（segment）。随后的 `lookup(&term)` 会按升序的
行 ID、列号和词元位置合并来自每个段以及活动缓冲区中的匹配出现记录。
`PostingList.get(index)` 返回带有上述三个坐标的可选出现记录。`term_frequency()`
统计出现次数，而 `unique_rowids()` 统计不同的带符号行 ID 数量。

### Spindle 适配器门面 {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` 将显式事务句柄、备份、钩子、PRAGMA 和 blob 操作适配到 `core.database.common.error.DbError`。在适配器上使用 `begin_tx`、`commit_tx` 和 `rollback_tx`。对于作用域事务工作，则使用 `core.database.sqlite.native.l7_api.Database`。

### 连接池与释放 {#connection-pools-and-release}

`SqlitePool`、`PgPool` 和 `MysqlPool` 各自拥有其适配器配置。`launch` 会校验限制参数并打开配置的最小连接数。如果最小值为零，则将首次连接尝试推迟到 `acquire`。当适配器返回打开错误时，连接池会将其转发给调用者。自定义的 `ConnectionPool<C>` 则接收一个同步工厂。

一次成功的 `acquire` 会返回一个带有全新借出 ID 的仿射 `PooledConnection<C>`。它的连接与 arena 一同流转。归还健康的借出连接会使同一连接可被再次复用，包括通过 `conn_mut()` 所做的更改。

两个释放方法都会消耗该借出句柄。请在包括错误路径在内的每条返回路径上选择其处置方式。

| 调用 | 获取连接池锁后的行为 | 限制 |
|---|---|---|
| `release_healthy()` | 重置连接 arena，将连接和 arena 重新入队，递减借出计数，然后通知等待者。 | 由调用方给出健康判定；该调用本身不执行健康检查。 |
| `release_discard(reason)` | 销毁 arena，放弃连接值，递减借出计数，然后通知等待者。 | 不存在显式的厂商关闭调用；丢弃该值并不证明其底层资源已被关闭。 |

两个方法都返回 `()`。中毒的锁（poisoned lock）会阻止队列和计数器更新。离开作用域、panic 和取消都可能导致借出连接处于未归还状态。在调用 `drain` 之前请先停止新的获取请求。它会等待未归还的借出连接直到截止时间，并销毁空闲连接的 arena。厂商连接的清理取决于连接类型。

`pool.stats()` 返回一个 `PoolStatsSnapshot`。其中的 `idle` 字段统计停放中的连接数。`in_use` 统计已借出的连接以及其工厂仍在打开连接中的预留槽位。`total` 为两者之和。`total_acquired` 统计成功借出次数，`total_timeouts` 统计获取超时次数，`total_errors` 统计失败的工厂调用次数。每次健康释放都会递增 `total_arena_resets`。中毒的连接池锁会产生所有七个字段均为零的快照。[连接池](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` 是一个独立的仿射协议表示。它提供构造函数和访问器，但没有 `release`、`with_connection` 或 `Drop` 实现。它并非这些同步连接池所返回的具体句柄。

异步 PostgreSQL 和 MySQL 连接池使用不同的仿射守卫：`AsyncPgPoolGuard` 和 `AsyncMysqlPoolGuard`。它们显式的 `release().await` 会尝试通道发送；而它们声明的 `Drop` 函数体则尝试非阻塞的 `try_send`。两者都会丢弃发送结果，且都不接收健康或丢弃判定。这些实现并未在解释器与原生执行之间确立成功归还或正确的析构器时机，尤其是在 panic 或取消的情况下。源码级行为请参阅 `core/database/common/pool_impl.vr`、`core/database/postgres/async_pool.vr` 和 `core/database/mysql/async_pool.vr` 中的释放路径。

### 观测 COPY 传输 {#observing-copy-transfers}

PostgreSQL COPY 和 MySQL 批量传输写入器会暴露一个 `CopyMetricsSnapshot`。其 `chunks_sent()` 和 `bytes_sent()` 方法统计成功写入次数与字节数。`cancellations()` 报告取消事件。`last_write_us()` 返回自 Unix 纪元以来的最后一次写入时间（微秒），初始化时为零。

`CopyMetrics.clone()` 共享实时计数器。快照保存复制出来的数值，并在传输继续期间保持其值不变。在并发写入期间，每个计数器都会独立采样。`microseconds_since_last_write()` 在首次写入前返回 `-1`，若挂钟时间发生回拨则将经过时间钳制为零。

### 重试数据库操作 {#retrying-a-database-operation}

对于可安全重新运行的操作，请使用 `run_with_retry_sync(policy, body)`。操作体返回 `Result<R, DbError>`。运行器会在首次成功时返回结果，或者在 `DbError.is_retryable()` 为 false 或尝试预算耗尽时返回原始错误。`RetryPolicy.default()` 允许最多五次尝试（含首次），`aggressive()` 允许十次，而 `disabled()` 仅运行操作体一次。[重试策略](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

每次重试都会在零与当前指数退避上限之间抽取一个延迟值。`policy.with_seed(seed)` 会在每次运行时复现相同的延迟序列。零种子会选择默认序列。同步运行器会在下次尝试前等待。异步的 `run_with_retry` 接收相同的操作体并 await 定时器。`run_with_retry_inspect_sync` 和 `run_with_retry_inspect` 变体会在每次重试前调用观察器，并传入失败的尝试序号（从 1 开始）、错误消息以及所选延迟（毫秒）。[重试运行器](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### 自适应连接池大小调整 {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` 以每个 CPU 一个连接起步，最小值为 1。默认上限为初始大小的两倍，最高不超过 `Int.MAX`。将毫秒级获取延迟输入 `record_acquire_latency`。观测到正延迟后，`tick()` 会将平滑延迟与记录到的最小延迟进行比较。差值低于 3 ms 时将建议大小增加 1，差值高于 6 ms 时减少 1。从 3 到 6 ms（含边界）的值保持当前大小不变。`resize_count()` 统计建议大小的变更次数。[大小调整配置](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [连接池监督器](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### 带能力类型的连接池句柄 {#capability-typed-pool-handles}

`Database<P, C>` 持有类型为 `P` 的共享连接池。其标记 `C` 选择处理程序可以调用的适配器方法。适配器向底层连接池借用连接以进行检出。应用程序可以通过 `capability_name()` 检查该标记，并通过 `capabilities().has(flag)` 检查运行时标志。

使用 `SqliteConnection.query_all(&sql)` 按结果顺序读取所有行。`query_first(&sql)` 在第一行之后停止，当查询未产生任何行时返回空列表。这两个方法都接收共享连接引用。它们读取 SELECT 结果和目录 PRAGMA。通过任一查询方法提交写入操作都会返回 SQLSTATE `25006`。请使用 `SqliteConnection.execute` 执行变更。

使用 `Database<SqlitePool, C>` 时，请从 `core.database.sqlite` 挂载操作协议。标记 `C` 决定了句柄可以调用哪些操作。

| 协议 | 所需能力 | 操作 |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`、`query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`、`begin_immediate`、`begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

对于零行的成功查询，`query_rows` 返回空列表，而 `query_first` 返回 `Maybe.None`。每个事务都会持有一个连接池检出，直到 `commit()` 或 `rollback()` 消耗其 `SqliteTxScope<SqlitePool>`。匿名内存 SQLite 数据库归属于单个连接。最大连接数为 1 的连接池会在健康释放之间保留其表。丢弃该连接会使下一次检出打开一个全新的数据库。[SQLite 连接](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [池化 SQLite 操作](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

管理员句柄可以收缩为读/写/事务访问或只读访问。它还可以显式委托 COPY。由此得到的 `DbCopy` 句柄携带 READ、WRITE 和 COPY 能力，且可进一步收缩为 `DbRead`。PostgreSQL 通知句柄携带 READ 和 NOTIFY 能力。可使用 `notify_database_from_pool` 从连接池创建此类句柄。对于方法发送的 SQL 文本，数据库服务器会强制执行已认证角色的权限。[数据库句柄](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [能力标记](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### 目录快照 {#catalog-snapshots}

PostgreSQL 和 MySQL 在各自适配器的 `introspect` 模块中暴露了 `introspect_schema(conn, schema)`。其结果是一个 `core.database.common.schema.SchemaSnapshot`。使用 `snapshot.table("", name)` 在捕获的默认模式中查找表，或者显式传入模式名。`schema_diff.diff(before, after)` 返回有序的变更列表，并使两个输入快照对调用者保持可用。

复合外键将每个本地列与其对应的被引用列配对保存。PostgreSQL 适配器按约束顺序读取这些配对，即使外键命名被引用列的顺序与唯一索引不同时也是如此。

SQLite 在 `core.database.sqlite.introspect` 中暴露了 `introspect(&mut conn)`。它从 `sqlite_version()` 读取引擎版本，并检查目录字段的存储类和位置。缺少版本、格式错误的行或没有列元数据的已知表都会返回数据库错误。原生 SQL 引擎目前尚缺少目录 PRAGMA 的行生成支持，因此完整的实时 SQLite 模式快照仍不可用。

### 迁移日志条目 {#migration-journal-entries}

`core.database.common.migrations.store` 中厂商中立的 `MigrationStore` 协议会接管传入 `upsert_entry(entry)` 和 `execute_step(sql, entry)` 的 `JournalEntry` 的所有权。适配器在调用完成后可以将该行保留在其日志中。传入 `execute_step` 的语句是一个共享的 `&Text`。运行器会同时为前向步骤和回滚步骤从迁移计划中借用该语句。

原生 SQLite 适配器会在执行事务性步骤之前报告 `migration_atomicity_unavailable`，因为模式更改在回滚后依然保留。当 `transactional` 设为 `false` 时，它会先执行 SQL，然后再写入日志条目。SQL 失败会携带 `migration_sql` 错误码以及底层的 SQLite 诊断信息。

### Postgres + MySQL 对等接口 {#postgres-mysql-parity-surface}

相同的架构模式也延伸至其他后端：

| 能力 | SQLite | Postgres | MySQL |
|---|---|---|---|
| 仿射事务 | ✓ `Transaction` | ✓ `PgTransaction` | ✓ `MysqlTransaction` |
| 查询取消 | (`sqlite3_interrupt`) | ✓ `cancel_running_query` | (KILL — 待实现) |
| LISTEN/NOTIFY 发布订阅 | (无对应功能) | ✓ `listen` / `notify` / `take_notifications` | (binlog — 待实现) |
| COPY 批量导入导出 | (事务批处理) | ✓ `copy_in_text_lines` / `copy_out_bytes` | (LOAD DATA — 待实现) |
| 预处理语句 | ✓ `prepare` | ✓ 扩展协议 | ✓ `prepare` / `execute_prepared` |
| 在线备份 | ✓ `backup_*` | (pg_basebackup — 服务端) | (mysqldump — 服务端) |
| 钩子 | ✓ commit/rollback/update | (逻辑复制 — 服务端) | (binlog — 服务端) |
| 类型化 Pragma | ✓ `pragma_*` | (无对应功能) | (无对应功能) |
| BLOB I/O | ✓ `blob_*` | (大对象 — 待实现) | (服务端 BLOB) |

### `SqliteApiDbError` — SQLSTATE 风格带标签和类型 {#sqliteapidberror-sqlstate-style-tagged-sum}

本模块下存在两种不同的错误类型，在编写 `match` 时必须区分。下面这一种属于 loom，位于 `core.database.sqlite.native.l7_api`，名为 **`SqliteApiDbError`**。而跨适配器的 `DbError`（`core/database/common/error.vr`）则是一个完全不同的和类型——包含 `ConnectionFailed`、`QueryFailed`、`DecodeFailed`、`EncodeFailed`、`TimedOut`、`Cancelled`、`RefinementViolated`、`PoolFailure`、`AuthFailed`、`Adapter`——它是 Postgres 或 MySQL 适配器抛出的错误类型。

适配器可以使用来自 `SqlState.parse` 的 `SqlState` 构造 `DbError.QueryFailed`，`SqlState.parse` 接受五个大写 ASCII 字母或数字。`state.code()` 借用已校验的文本。对于厂商特定错误，`AdapterSpecific.new(adapter, code, message, retryable)` 记录适配器自身的错误码与诊断消息。其 `code()` 和 `message()` 访问器借用这些值。厂商消息中可能包含服务端详细信息。

SQLite 适配器会为 `IOERR` 和 `CANTOPEN` 保留原生消息。两者均产生不可重试的 `DbError.Adapter`。锁竞争（`BUSY` 或 `LOCKED`）允许重试。被中断的语句产生 `DbError.Cancelled`，而约束失败携带 SQLSTATE `23000`。

服务方可使用 `DbError.is_retryable()` 进行重试决策，并使用 `as_constraint_violation()` 获取结构化的约束失败信息。返回的违规对象暴露 `kind()` 和 `detected_at()`，以及可选的 `column()` 和 `predicate()`。客户端精化类型会提供其列和谓词。服务端违规会根据 SQLSTATE 推导其类型，并可在 `predicate()` 中提供带引号的约束名称。

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // 锁竞争；可重试
    | DbLocked                     // 锁被另一事务持有
    | DbOutOfMemory
    | DbReadonly                   // 在只读连接上尝试写入
    | DbInterrupted                // 用户取消
    | DbIoError(Text)              // 底层 VFS 失败
    | DbCorrupt(Text)              // 页校验和 / 格式违规
    | DbFull                       // 磁盘已满
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK、UNIQUE、CHECK、FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // 违反 API 契约（调用方缺陷）
    | DbAuthDenied
    | DbBindRange(Int)             // 参数索引越界
    | DbNotADatabase
    | DbCompileError(CompileError) // 解析器 / 解析绑定器 / 查询规划器
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // 尚未实现的 SQL 特性
```

从 L6 错误到 `SqliteApiDbError` 的映射在 `db_error_from_conn` 中完成——L6 的 `ConnectionError.NotWritable` 映射为 `DbReadonly`，`NotAdmin` 映射为 `DbAuthDenied`，依此类推。更底层的 VDBE 执行错误则包装在 `DbStmtError` 之下。

## L0 — 虚拟文件系统 {#l0-virtual-filesystem}

`VfsProtocol` 协议对存储进行抽象；生产代码和测试代码以统一方式与该接口交互。

```verum
public type VfsProtocol is protocol {
    type File;
    fn open(&self, path: &Text, flags: OpenFlags) -> Result<Self.File, VfsError>;
    fn delete(&self, path: &Text, sync_dir: Bool) -> Result<(), VfsError>;
    fn access(&self, path: &Text, kind: AccessKind) -> Result<Bool, VfsError>;
    fn full_pathname(&self, path: &Text) -> Result<Text, VfsError>;
    fn random_bytes(&self, len: Int) -> Result<List<Byte>, VfsError>;
    fn current_time(&self) -> Timestamp;
    fn get_last_error(&self) -> Maybe<VfsError>;
    fn sleep_us(&self, micros: Int);
};
```

每个提供方都会声明其关联类型 `File`。共享记录类型 `OpenFlags`、`SyncFlags`、`DeviceFlags`、`Timestamp` 和 `ShmLockFlags` 暴露各自的字段，以便提供方读取请求并报告能力。`VfsError` 暴露 `kind` 和 `message`，供调用方处理存储失败。`flags_default`、`flags_rwc`、`flags_ro`、`sync_default`、`sync_full` 和 `device_flags_default` 提供相应的初始值。

| 后端 | 用途 |
|------|------|
| `MemDbVfs` | 纯内存实现，用于 `:memory:` 数据库和 DST 运行 |
| `MockVfs` | 故障注入——`pwrite_returns_short`、`fsync_fails`、调度延迟——用于确定性测试 |
| `PosixVfs` | 生产环境 Linux / macOS 后端；`open` + `pread` + `pwrite` + `fsync` + POSIX 建议性锁 |
| `Win32Vfs` | 待实现——Win32 文件句柄 + `LockFileEx` |

### 五态 SQLite 锁机制 {#five-state-sqlite-locking}

SQLite 的文件级锁定状态机在 `core.database.sqlite.native.l0_vfs.locking` 中建模：

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared（读）
    Shared --> Reserved: acquire_reserved（写意图）
    Reserved --> Pending: acquire_pending（等待独占）
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`、`SHARED_SIZE` 与 SQLite 文件格式规范中的字节偏移常量完全一致，因此磁盘布局可与 C-SQLite 往返互通。

## L1 — 分页器（actor） {#l1-pager-actor}

分页器（pager）拥有页缓存和 WAL / 回滚日志。它作为受监督的 actor 运行——每次读取 / 写入 / `begin_tx` / `commit` 都通过带类型的邮箱进行，这意味着：

- 并发读取者可以通过 WAL 共享快照而不阻塞。
- 格式错误的请求绝不会使 actor panic——不变量检查会在变更提交前执行。
- 检查点（checkpointing）在独立的同级 actor 上运行；背压通过 actor 邮箱大小而非全局互斥锁传递。

## L2 — 记录层 {#l2-record-layer}

采用 varint 编码的记录，遵循 SQLite 的“类型亲和性（type affinity）”强制转换规则（`TEXT`、`NUMERIC`、`INTEGER`、`REAL`、`BLOB`）。排序规则可通过 `Collation` 协议插拔；源码树内置提供 `BINARY`、`NOCASE` 和 `RTRIM`。

## L4 — VDBE {#l4-vdbe}

VDBE 是一个寄存器 SSA 字节码虚拟机——与 SQLite 的 C 实现所采用的抽象机相同。
由 L5 编译生成的程序通过 `PreparedStatement.step()` 在 L4 上运行，并返回以下变体之一：

```verum
public type StepResult is
    | Done                     // 语句执行完成
    | Row(Int, Int)            // 行起始位置 + 列数；调用 column(i) 读取
    | Yield                    // 协程让出（递归 CTE、触发器）
    | ExecError(Int, Text);    // 扩展 SQLite 错误码 + 消息
```

可选的 SSA 流水线使用 `lift_vdbe_to_ssa(&program)` 将寄存器程序提升为 SSA 形式。它返回 `Result<SsaProgram, Text>`。成功生成的程序可进行优化或传入 `lower_ssa_to_vdbe`。在分支或循环处，寄存器读取使用的是实际进入该基本块的边所携带的值。在首次写入之前读取寄存器时，使用来自 `VdbeState` 的初始值。全新状态会将寄存器初始化为 SQL `NULL`，而 `set_reg` 可在执行前提供显式输入。当遇到不支持的操作（例如位置参数绑定）时，提升过程会返回包含指令地址的错误。

## L5 — SQL 前端 {#l5-sql-frontend}

经典流水线：词法分析器 → 解析器 → AST → 解析绑定器（名称绑定 + 类型亲和性）→
查询规划器（搜索空间代价模型）→ 代码生成器（VDBE 字节码）。当前覆盖范围如下：

| 类别 | 接口 |
|------|------|
| DDL | `CREATE TABLE`、`DROP TABLE`、`CREATE INDEX`、`DROP INDEX` |
| DML | `INSERT`、`UPDATE`、`DELETE`、`SELECT`（连接、子查询、CTE） |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`、`COMMIT`、`ROLLBACK` |
| 表达式 | 算术运算、比较运算、`IS NULL`、`IN (…)`、`CASE … WHEN`、内置标量函数 |

原生 SQL 解析器在 `INSERT` 中接受 `ON CONFLICT … DO NOTHING` 和 `ON CONFLICT … DO UPDATE SET …`。它会保留冲突子句的顺序、其 `WHERE` 谓词以及诸如 `excluded.name` 之类的表达式。通过原生数据库执行这两种形式中的任何一种，都会在更改任何行之前返回规划错误。

扩展 SQL 特性（递归 CTE、`WITHIN GROUP`、`OVER (…)`、FTS、RTree）通过 `core.database.sqlite.native` 目录暴露——引擎识别这些关键字形态并返回结构化的*不支持特性*诊断信息，使调用方能够检测并回退，而不是在查询中途崩溃。

## L6 — 会话 {#l6-session}

`Connection` 持有：

- 已打开的 `SqliteFile`（通过 L0）
- 分页器句柄（actor 引用）
- `SchemaCache`——表 / 索引 / 触发器的内存目录，由 DDL 更新
- 事务状态机（`TxState.Autocommit` / `Deferred` / `Immediate` / `Exclusive`）

`PreparedStatement.sql_text()` 从已编译程序中借用原始 SQL。它在语句重置之间保留空白字符和注释。SQLite 在准备语句时会根据连接的目录解析每个表名。读取、插入、更新和删除操作均作用于该表的行。复合查询可以读取同一连接上的多个表。每个预处理语句都会读取其表根的内存行快照。关闭或重新打开游标会保留该语句的更改。当手动写入器达到 `StepResult.Done` 后，将该语句传入 `Database.flush_statement`。成功时会返回该语句。失败的语句会保持连接中的行原样不变。如果另一条语句更改了同一表根，请基于最新行重新准备该写入器。

连接的事务 API 会在回滚时恢复其内存行，并在提交时保留它们。内存游标通过位置标识表行。删除前面的行可能会改变后续行所报告的 ROWID。

### 虚拟表提供方 {#virtual-table-providers}

提供方需实现来自 `core.database.sqlite.native.vtabs.protocol` 的 `VirtualTable`。其 `create` 和 `connect` 方法返回一个描述列、列亲和性以及哪些列为隐藏列的 `VtabSchema`。在 `best_index` 中，提供方从 `IndexInfo` 读取约束和请求的排序方式。对于其接受的每个约束，它设置对应的 `constraint_usage` 条目。正数的 `arg_slot` 会向游标的 `filter` 方法分配一个从 1 开始的参数。零表示不使用该约束。仅当游标自身强制执行该约束时才设置 `omit`。

## 可观测性 {#observability}

每一层都会发出追踪（tracing）span：

| 层级 | Span 名称 |
|------|-----------|
| L7 | `db.prepare`、`db.execute`、`db.query` |
| L5 | `sql.compile`、`sql.plan` |
| L4 | `vdbe.run`、`vdbe.opcode.<NAME>`（取决于 `SQLITE_DEBUG`） |
| L1 | `pager.read`、`pager.write`、`pager.checkpoint`、`wal.append` |
| L0 | `vfs.read`、`vfs.write`、`vfs.fsync` |

指标计数器：

- `db_query_total{kind="select|dml|ddl|tx"}`
- `db_query_duration_seconds`（直方图）
- `pager_cache_hits_total`、`pager_cache_misses_total`、`pager_wal_frames_total`
- `wal_checkpoint_duration_seconds`

## 目录清单 {#catalogue-inventory}

除了八个执行层之外，loom 还附带了约 360 个*目录*（catalogue）模块——对 SQLite 接口领域的纯数据与谓词定义。每个目录将一项知名特性（一个 pragma、一个 C-API、一个内置 SQL 函数、一个操作码家族）编码为带类型的和类型 + 分类器 + 纯辅助函数，从而使规划器 / VDBE / API 层能够直接引用它们，并且一致性测试套件能够锁定具体的字节、错误码与默认值。

目录按主题大致组织如下：

| 主题 | 示例 | 数量 |
|------|------|------|
| **C-API 接口** | `prepare_v3_flags_api`、`bind_pointer_destructor_api`、`value_pointer_type_api`、`db_filename_api`、`db_readonly_api`、`expanded_sql_api`、`stmt_busy_api`、`stmt_isexplain_api`、`txn_state_api`、`error_offset_api`、`error_str_api`、`system_errno_api`、`total_changes64_api`、`keyword_check_api`、`progress_handler_api`、`db_cacheflush_api`、`value_frombind_api`、`result_subtype_api`、`bind_*_api`、`column_*_api`、`vfs_*_api` | ~80 |
| **PRAGMA** | `temp_store_pragma`、`synchronous_pragma`、`secure_delete_pragma`、`cache_size_pragma`、`mmap_size_pragma`、`automatic_index_pragma`、`foreign_keys_pragma`、`defer_foreign_keys_pragma`、`query_only_pragma`、`cell_size_check_pragma`、`legacy_alter_table_pragma`、`legacy_file_format_pragma`、`application_id_pragma`、`user_version_pragma`、`freelist_count_pragma`、`page_count_pragma`、`data_version_pragma`、`auto_vacuum_pragma`、`journal_mode_pragma_api`、`locking_mode_pragma`、`read_uncommitted_pragma`、`compile_options_pragma`、`wal_autocheckpoint_pragma`、`recursive_trigger_pragma`、`case_sensitive_like_pragma` | ~30 |
| **SQL 运算符 / 内置函数** | `glob_pattern_api`、`regexp_fn_api`、`between_op_api`、`null_op_api`、`null_safe_compare_op_api`、`unixepoch_fn`、`iif_three_arg_fn`、`format_fn`、`octet_length_fn`、`concat_ws_fn`、`string_agg_fn`、`json_group_array_fn`、`json_group_object_fn`、`json_tree_vtab_api` | ~25 |
| **虚表相关组件** | `carray_vtab_api`、`generate_series_vtab`、`vtab_savepoint_methods`、`vtab_in_first_next_api`、`vtab_nochange_api`、`vtab_distinct_api`、`vtab_collation`、`vtab_overload_function_api`、`vtab_rename_api`、`vtab_update_api`、`fts5_offsets_fn_api`、`dbpage_writeguard_api` | ~25 |
| **规划器 / VDBE 组件** | `subquery_materialization_api`、`union_all_flatten_api`、`aggregate_window_fn_api`、`expr_in_subquery_api`、`expr_collation_carry`、`expr_decorrelation`、`expr_const_folding`、`expr_affinity_resolver`、`where_clause_term_api`、`where_loop_cost_model`、`index_scan_hint_api`、`index_key_sort_api`、`bitvec_api`、`sorter_config_api`、`vdbe_register_model`、`vdbe_subprogram_api`、`prefix_like_opt`、`query_invariant_hoist`、`pushdown_filter_api`、`keyword_conflict_table` | ~30 |
| **分页器 / WAL / B 树内部实现** | `pager_state_machine`、`mmap_region_api`、`checkpoint_frame_range`、`wal_index`、`wal_frame_layout`、`wal2_mode_api`、`walblock`、`journal_header_api`、`journal_size_limit_api`、`subjournal_api`、`hot_journal_detector`、`lookaside_allocator_api`、`lookaside_two_size_api`、`freelist_api`、`overflow_page_api`、`master_btree_meta`、`btree_balance_invariant`、`btree_cell_parse_api`、`btree_seek_op_codes`、`btree_balance_strategy`、`vfs_xshm_methods`、`xshm_barrier_doc`、`xfilecontrol_opcodes`、`xfilter_argv_api`、`xshm_barrier_doc`、`lock_modes`、`iocap_flags` | ~30 |
| **会话 / 变更集 / RBU** | `session_api`、`changeset_iter`、`changegroup`、`rebaser`、`rbu`、`recover`、`changeset_op_codes`、`changeset_apply_policy`、`snapshot_api`、`snapshot_get_open_api`、`snapshot_isolation_api`、`dbpage_vtab_api` | ~15 |
| **JSON1 / FTS5 / RTree 扩展** | `json_path_api`、`json_each_api`、`json1_fn_taxonomy`、`jsonb_binary_format`、`json_patch_merge_api`、`json_subtype`、`fts5_api`、`fts5_auxiliary_api`、`fts5_ranking_api`、`fts5_offsets_fn_api`、`tokenizer_interface_api`、`rtree_index_info`、`rtree_geom`、`bloom_filter_api` | ~15 |
| **编码 / 值 / 类型** | `varint_encode_api`、`serial_type_api`、`record_*`、`text_encoding`、`utf8_validator`、`affinity_matrix_api`、`numeric_affinity_coerce_api`、`text_to_int_strict_api`、`numeric_literal_parser_api`、`nocase_icu_compat_api`、`nocase_ascii_fold`、`collation_policy_api`、`expr_collation_carry`、`unicode_class_collations`、`utf16_codec` | ~20 |
| **DDL / DML 接口** | `alter_table_api`、`compound_select_api`、`insert_on_conflict_api`、`update_from_api`、`vacuum_into_api`、`vacuum_truncate_api`、`incremental_vacuum_api`、`truncate_optimization`、`default_value_api`、`unique_constraint_api`、`partial_index_api`、`expr_index_api`、`generated_col_api`、`virtual_column_api`、`cte_api`、`recursive_cte_queue`、`upsert_api`、`returning_clause_api`、`returning_clause_shape`、`case_when_api`、`view_variants_api`、`drop_view_api`、`drop_modules_keepset_api`、`trigger_action_api`、`deferred_fk_api`、`fk_trigger_interaction`、`fkey_check_api`、`check_tri_valued_api`、`having_clause_api`、`nullif_coalesce_api`、`row_value_api`、`limit_clause_validator`、`order_by_term_api`、`window_frame_api`、`window_partition_api`、`full_outer_join_api`、`pragma_*` | ~50 |
| **诊断 / 自省** | `dbstatus_op_codes`、`db_status_api`、`db_release_memory_per_conn_api`、`stmt_status_op_codes`、`set_authorizer_codes`、`mutex_class_api`、`scanstatus_v2_op_codes`、`scanstatus_v2`、`integrity_walker_api`、`cell_size_check_pragma`、`eqp_node_emitter`、`bytecode_vtab_row_shape`、`random_vtab_api`、`random_bytes_stream_api`、`dbsig_path_helper`、`print_format_api`、`printf_api`、`sqlite3_str_builder_api`、`bytecode_vtab_api`、`column_origin_name_api` | ~25 |
| **杂项 / 第 1–30 批目录** | `sqlar_api`、`csv_vtab_api`、`dbpage_vtab_api`、`client_data`、`keyword_api`、`extended_codes`、`iocap_flags`、`shm_flags`、`access_flags`、`sync_flags`、`lock_modes`、`pragma_op_list`、`autovacuum_pages_api`、`cksm_file`、`interrupt_deadline`、`result_codes`、`limits_api`、`scanstatus_v2`、`pcache_methods`、`mem_methods`、`bind_pointer`、`value_api`、`context_api`、`hooks_api`、`master_journal_api`、`transition_table_api` | ~40 |

SQLite 字符串构建器按字节计数。如果一次追加会超出其上限，构建器将保留先前内容并报告 `SQLITE_TOOBIG`。在调用 `reset` 之前，后续追加会持续保留该错误。这同时适用于文本追加和重复的单字节追加。

使用 `finish_bytes` 可接管字节列表的所有权，其中包括内嵌 NUL 或无效 UTF-8。使用 `finish` 可读取文本结果。它会校验累积的字节，对于无效 UTF-8 返回 `FErr(SQLITE_MISMATCH)`。

## 按层划分的文件清单 {#layer-by-layer-file-inventory}

| 层级 | 文件数 | 重点文件 |
|------|--------|----------|
| **L0 VFS**       | 9   | `posix_vfs.vr`、`memdb_vfs.vr`、`mock_vfs.vr`、`locking.vr`、`shm.vr`、`clock.vr`、`registry.vr` |
| **L1 Pager**     | 12  | `pager.vr`、`actor.vr`、`page_cache.vr`、`db_header.vr`、`recovery.vr`、`checkpointer.vr`、`journal/` |
| **L2 Record**    | 7   | `record.vr`、`varint.vr`、`affinity.vr`、`collation.vr`、`type_coercion.vr`、`strict.vr` |
| **L3 B-tree**    | 7   | `btree.vr`、`cursor.vr`、`balance.vr`、`overflow.vr`、`page_layout.vr`、`integrity.vr` |
| **L4 VDBE**      | 7   | `interpreter.vr`、`opcode.vr`、`program.vr`、`register.vr`、`optimizer.vr`、`cursor_table.vr` |
| **L5 SQL**       | 15  | `lexer.vr`、`parser/`、`ast.vr`、`resolver.vr`、`planner.vr`、`codegen.vr`、`compile.vr` |
| **L6 Session**   | 5   | `connection.vr`、`statement.vr`、`schema_cache.vr`、`bridge.vr` |
| **L7 API**       | 2   | `database.vr` |

引擎合计约 62 个文件；若计入目录与辅助模块，完整的 SQLite 兼容树约有 1,400 个文件。

## 命名约定 {#naming-conventions}

目录作者遵循一套精简但严格的命名规范，以保持导入图整洁并防止意外遮蔽标准库类型：

1. **保留名称——切勿复用作目录类型。** `Result`、`Maybe`、`List`、`Map`、`Set`、
   `Bytes`、`Iterator`，以及变体构造器 `Ok`、`Err`、`Some`、`None`。在目录中
   定义一个 `public type Result is | RNull | RText` 会为同时导入两者的任何同级模块
   静默遮蔽 `core.Result<T, E>`，导致下游报出难以排查的错误消息：
   “Unknown variant constructor 'Ok'. Available variants: [RNull, RText]”。请使用
   带项目前缀的名称，例如 `JournalSizeResult`、`OctetLengthResult`、`CacheflushResult`。
2. **模块名——单数形式、snake_case、≤ 24 个字符。** 当模块镜像 C-API 接口时，
   优先采用 `<domain>_<aspect>_api`（`prepare_v3_flags_api`、
   `db_release_memory_per_conn_api`）；当镜像某个特性时，优先采用
   `<feature>_<piece>`（`json_group_array_fn`、`wal_frame_layout`）。
3. **变体——带领域前缀。** 可能与同级模块中的另一个 `Mode` 共存的 `Mode` 枚举，
   其变体应带前缀：`locking_mode_pragma.Mode` 使用 `LmNormal` / `LmExclusive`，
   `journal_mode_pragma_api.JournalMode` 使用 `JmDelete` / `JmWal`。
4. **子模块名 `mod_`** 用于自然名称（`mod`、`module`、`iter`、`next`）与 Verum
   关键字或标准库协议冲突的场景——参见 `concat_ws_fn.fn_`、`format_fn.spec_`。

每次 CI 运行都会有一个护栏遍历目录树，一旦发现任何保留名称被重定义即判定失败。

## 构建与覆盖率 {#build-coverage}

| 接口层 | 覆盖情况 |
|--------|----------|
| 目录 / 类型化接口 | 跨 8 个引擎层的约 1,400 个 `.vr` 文件、约 368 个目录模块；511 个 `@test: typecheck-pass` 冒烟测试通过 |
| 运行时一致性测试 | 5 个 `@test: run-*` 冒烟测试：`l0_vfs/memdb_open_write_read.vr`、`l1_pager/page_roundtrip.vr`、`l2_record/varint_roundtrip.vr`、`l2_record/crc32_vectors.vr`、`_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| 与 C-SQLite 的差分语料库 | `vcs/differential/sqlite/cross-impl/sql/` 中的 4 个 SQL 用例（`create+insert+select`、`transaction`、`join+aggregate`、`window+cte`）；驱动脚本位于 `vcs/differential/sqlite/compare.sh` |
| 性能基准测试 | `vcs/benchmarks/macro/db_query.vr` 中的 1 个宏基准用例 |
| 验证 | `@verify` 消解验证 B 树平衡 + WAL 头部不变量 |

## 构建规范 {#build-hygiene}

两项 CI 护栏强制执行最核心的不变量：

1. **命名规范检查。** 一项 CI 护栏会遍历 `core/database/sqlite/native/`，如果任何目录为 `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}` 中的任意名称定义了 `public type X is …`，则会失败——这些名称均位于标准库中，重定义会造成静默遮蔽。

2. **VBC（Verum 字节码）代码生成确定性。** 一项 CI 护栏会在固定测试用例上启动两个子 `vtest` 进程，并断言其（退出码、stderr）签名逐字节一致。双进程设计是有意为之——每个子进程都会获得全新的哈希表种子，因此代码生成流水线中任何新引入的无序迭代都会触发该测试失败。

## 已知限制 {#known-limitations}

* **多页分页器往返** — `memdb_pager_roundtrip.vr` 被声明为
  `@test: typecheck-pass` 而非 `run-*`：多页往返在已记录的对照实验中未能完成。
  类型检查耗时不到一秒，但在三分钟内执行未产生任何输出，包括 `main` 中的第一条
  `print`。原因尚不明确；这并不代表分页器或集合增长存在瓶颈。

  另一项包含 512,000 个元素的 `List<Byte>.push` 对照实验在个位数秒内完成。
  可通过以下命令复现对比：

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  这些是已记录的对照实验，并非性能保证。单页的 `page_roundtrip.vr` 对照实验已
  完成；这并不代表具备多页覆盖能力。

* **`PosixVfs`** — 已可投入生产：真实数据库路径通过 `safe_open_raw` 路由，以绕过
  Tier 0 解释器在 `&[Byte]` 参数强转中的递归问题。全部 5 个关键 L0 原语
  （`random_bytes`、`current_time`、`file_size`、`truncate`、`access`）均已连接至
  真实系统调用；与 `core.sys.locking` 和 `core.sys.durability` 的集成已就绪。用于
  跨进程 WAL-index 的 shm 路径（`MappedFileShm`）仍待实现。

* **与 C-SQLite 的文件格式对等性** — 位于本地被 git 忽略的诊断测试框架中的诊断工具
  通过生产 VFS 路径端到端打开真实的 SQLite 3.x 文件；完整的
  `parse_header → schema_walker → SELECT` 阶梯路径是下一步诊断步骤（任务队列中的
  DIAG-3..6）。

* **VBC（Verum 字节码）解释器 `&[T]` 参数强转** — Tier 0 解释器在将切片作为函数参数传递时会递归至深度 16384。临时规避方案：提供一个接收 `&Byte` 而非 `&[Byte]` 的并行 `_raw` 入口；`PosixVfs.open` 出于此原因通过 `safe_open_raw` 路由。真正的修复位于 VBC 切片参数传递机制中——待处理项为 RUNTIME-3-DEEPER。

* **标准库跨模块 impl 块方法。** VBC 代码生成器的 `compile_module_items_lenient`
  可能会静默丢弃其函数体引用了在调用点作用域内不可见的跨模块函数的 impl 块方法。
  被丢弃的方法会在模块加载时以如下形式的警告暴露出来：

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  临时规避方案：将缺失的模块添加到使用方的 `mount` 列表中（例如在
  `mount core.database.sqlite.native.l7_api.*` 旁添加
  `mount core.database.sqlite.native.l5_sql.{parse_one}`）。

## 另见 {#see-also}

- [`Loom — SQLite 引擎深度解析`](./database-sqlite-architecture) —
  逐层剖析从 L0（VFS）到 L7（公共 API）的八层栈、每条向上边界所承载的实际契约，以及位于引擎旁侧的目录接口。
- [`core.database.postgres`](./database-postgres) — 纯 Verum
  PostgreSQL v3 驱动：SCRAM-SHA-256、扩展协议、仿射 `PgTransaction`、查询取消、LISTEN/NOTIFY、COPY 流式传输。
- [`core.database.mysql`](./database-mysql) — 纯 Verum MySQL 8.0
  二进制协议驱动：`caching_sha2_password`、`COM_STMT_PREPARE` 预处理语句、仿射 `MysqlTransaction`。
- [`stdlib/encoding`](/zh/docs/stdlib/encoding) — varint 编解码器所在模块。
- [`stdlib/runtime`](/zh/docs/stdlib/runtime) — 分页器 actor 使用的监督树原语。
- [`stdlib/mem`](/zh/docs/stdlib/mem) — 支撑页缓存的 CBGR（基于能力与代际的引用）arena。
