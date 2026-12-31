---
sidebar_position: 41
title: 'core.database — Spindle 数据库框架与原生 SQLite（"loom"）'
description: 'Spindle — Verum 统一的多后端数据库框架（SQLite、PostgreSQL、MySQL），提供与厂商无关的协议、仿射事务、连接池以及纯 Verum 嵌入式 SQLite 引擎（"loom"）。'
status: partial
status_detail: "Ring 5 (domain)。通用的 arena、capability、check_codegen、copy_metrics、db_handle、error、into_response、migrations、pool、pool_impl、pool_supervisor、protocol、query、retry、retry_run、schema、schema_diff 与 types 套件，以及 sqlite/{error, pool, typed_database}、原生 SQLite L0–L7 层套件（l0_vfs、l1_pager、l2_record、l3_btree、l4_vdbe、l5_sql、l6_session、l7_api）及子系统（alter、auth、autovacuum_pages_api、backup、backup_api、bind、bind_pointer、builtins、busy_timeout、changegroup、changes、changeset_iter、checkpoint_api、close_api、column、complete、concurrency、config、constraints、context_api、create_collation、create_function、cte_api、datetime、dbstat、deserialize、differential、distribution、dst、encryption、errors、exec、explain、export、ext、file_control、filename_api、finalize、free_api、freelist_api、fts5、fts5_api、fts5_ranking_api、full_outer_join_api、fuzz、generated_col_api、get_table_api、having_clause_api、hooks_api、hot_journal_detector、identifier_quote_api、incrblob、index_key_sort_api、index_variants、initialize、integer_overflow_api、integrity、integrity_walker_api、interrupt、interrupt_deadline、io_methods、iter、journal_header_api、journal_mode、json1_fn_taxonomy、json_each_api、json_path_api、json_subtype、jsonb_binary_format、keyword_api、keyword_conflict_table、limits、limits_api、load_extension、lockfile、log、lookaside_allocator_api、malloc_fault_injection、master_btree_meta、math_fn_package、mem_methods、memdb_vfs_api、memory_stats、mmap_region_api、mutex、mutex_assertions、next_stmt、observability、omit_join_ordering、opcode_catalog、open_v2、os_init_api、overflow_page_api、page_struct、pager_state_machine、partial_index_api、pcache_api、pcache_dirty_list、pcache_methods、planner_cost、pragma_op_list、pragmas、prefix_like_opt、prepare、preupdate_api、printf_api、prng、progress、pushdown_filter_api、query_flattening_rule、query_invariant_hoist、randomness_api、rebaser、recursive_cte_queue、release_memory_global、result_api、returning_clause_api、row_value_api、rowid_api、rtree_geom、rtree_index_info、savepoint_ops_api、scanstatus_v2、schema_migration_state、schema_version_api、session_api、session_attach_api、shadow_vtab_meta_api、shutdown、sleep_api、snapshot_api、snapshot_isolation_api、soft_heap、sorter_api、sqlar_api、stmt_aggregate_api、stmt_introspect、stmt_param_mapping、strcmp_api、subjournal_api、subprograms、table_metadata、temp_path、test_control、testing、threadsafe、token_kind_api、tokenizer_interface_api、trace、trace_v1_legacy、trace_v2_api、trigger_action_api、two_phase_commit_api、txn_rollback_ops、unique_constraint_api、unix_vfs_lock_style、unlock_notify、update_from_api、upsert_api、utf16_codec、vacuum_into_api、value_api、value_dup_api、vdbe_register_model、verify、version_api、vfs_api、vfs_xshm_methods、view_variants_api、virtual_column_api、vtab_collation、vtab_in、vtab_module、wal2_mode_api、wal_frame_layout、walblock、where_clause_term_api、where_loop_cost_model、win32_vfs_paths、window_partition_api、xfilter_argv_api、affinity_matrix_api、alter_table_api、attach_detach_api、authorizer_api、bind_blob_v2、bind_parameter_api、bind_text_v2、bind_zeroblob、bitvec_api、bitvec_test_api、btree_cell_parse_api、changeset_apply_policy、changeset_op_codes、checkpoint_frame_range、cksm_file、client_data、collation_policy_api、column_origin、column_text16、commit_phasetwo、compile_option_detail、create_table_default_cols、cross_db_ref_api、csv_vtab_api、cursor_hint_codes、database_file_object、db_handle、db_release_memory_api、dbpage_vtab_api、declare_vtab_api、default_value_api、deferred_fk_api、destructor_api、double_quoted_string_api、drop_modules、eqp_node_emitter、exec_row_callback、explain_opcode_dump、expr_const_folding、expr_decorrelation、expr_index_api、expr_precedence_api、extended_codes、access_flags、iocap_flags、lock_modes、shm_flags、sync_flags、aggregate_context_api、aggregate_window_fn_api、application_id_pragma、auto_vacuum_pragma、autoincrement_register_api、automatic_index_pragma、backup_attach_api、between_op_api、bind_clear_api、bind_parameter_count_api、bind_parameter_index_api、bind_parameter_name_api、bind_pointer_destructor_api、bloom_filter_api、btree_balance_invariant、btree_balance_strategy、btree_seek_op_codes、busy_retry_policy、cache_size_pragma、carray_vtab_api、case_sensitive_like_pragma、case_when_api、cell_size_check_pragma、char_fn_api、check_tri_valued_api、clear_bindings_api、column_count_api、column_decltype_api、column_origin_name_api、column_type_api、compile_options_pragma、compound_select_api、concat_ws_fn、conflict_clause_api、data_count_api、data_version_pragma、date_modifier_grammar、db_cacheflush_api、db_filename_api、db_readonly_api、db_release_memory_per_conn_api、dbpage_writeguard_api、dbstatus_op_codes、declared_type_parser_api、defer_foreign_keys_pragma、drop_modules_keepset_api、drop_view_api、error_offset_api、error_str_api、expanded_sql_api、expr_affinity_resolver、expr_collation_carry、expr_in_subquery_api、fk_trigger_interaction、fkey_check_api、float_literal_guard、foreign_keys_pragma、format_fn、freelist_count_pragma、fts5_auxiliary_api、fts5_offsets_fn_api、generate_series_vtab、glob_pattern_api、hash_api、iif_three_arg_fn、incremental_vacuum_api、index_hint_api、index_scan_hint_api、insert_on_conflict_api、journal_mode_pragma_api、journal_mode_transition、journal_size_limit_api、json_group_array_fn、json_group_object_fn、json_patch_merge_api、json_tree_vtab_api、keyword_check_api、legacy_alter_table_pragma、legacy_file_format_pragma、like_escape_clause_api、limit_clause_validator、locking_mode_pragma、lookaside_two_size_api、mmap_size_pragma、mutex_class_api、nocase_ascii_fold、nocase_icu_compat_api、null_op_api、null_safe_compare_op_api、nullif_coalesce_api、numeric_affinity_coerce_api、numeric_literal_parser_api、octet_length_fn、online_backup_rate、open_v2_flags_api、order_by_term_api、page_cache_sizing_api、page_count_pragma、page_write_back_budget_api、pragma_analysis_limit_api、pragma_foreign_keys_toggle、pragma_mmap_size_api、pragma_optimize_api、pragma_query_only_api、pragma_synchronous_mode、prepare_tail_api、prepare_v3_flags_api、progress_handler_api、query_only_pragma、random_bytes_stream_api、random_vtab_api、read_uncommitted_pragma、readonly_db_detect、readonly_shm_mode_api、recursive_trigger_pragma、regexp_fn_api、result_subtype_api、returning_clause_shape、scan_direction_api、scanstatus_v2_op_codes、schema_cookie_api、secure_delete_api、secure_delete_pragma、serial_type_api、set_authorizer_codes、shared_cache_api、snapshot_get_open_api、soft_int_api、sorter_config_api、sqlite3_str_builder_api、sqlite_db_config_op、sqlite_version_fmt、stat1_schema_api、stat4_sample_api、stat4_sample_blob、stmt_busy_api、stmt_expired、stmt_isexplain_api、stmt_readonly_api、stmt_status_op_codes、string_agg_fn、subquery_coroutine_api、subquery_materialization_api、synchronous_pragma、system_errno_api、temp_store_policy、temp_store_pragma、text_to_int_strict_api、total_changes64_api、trace_v2_payload_api、trigger_recursion_limit、truncate_optimization、txn_state_api、union_all_flatten_api、unixepoch_fn、update_hook_payload、uri_param_decode_api、user_version_pragma、utf8_validator、vacuum_truncate_api、value_frombind_api、value_pointer_type_api、vdbe_subprogram_api、vfs_xcurrenttime_api、vfs_xrandomness_api、vfs_xsleep_api、vtab_constraint_ops、vtab_distinct_api、vtab_in_first_next_api、vtab_nochange_api、vtab_overload_function_api、vtab_rename_api、vtab_savepoint_methods、vtab_update_api、wal_autocheckpoint_pragma、xfilecontrol_opcodes、xshm_barrier_doc、zeroblob_fill_api、profiler、rbu、recover、replication、result_codes、rtree、session、shadow_tables、sql_render、statistics、status、stmt_cache、test_vectors、text_encoding、triggers、txn、uri、vacuum、views、vtab_helpers、vtabs、wal_index、window_frame_api）与 MySQL/PostgreSQL 线协议、认证、编解码器、连接池、typed_database、row、notify、会话、异步连接/COPY/类型化数据库以及逻辑复制套件在 core-tests/database 中具备解释器测试覆盖；实时多后端网络路径与原生 AOT 对等性仍处于部分覆盖状态。"
locale: "zh"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/zh/docs/stdlib/database"
---

# `core.database` — Spindle 数据库框架 {#core-database-spindle-database-framework}

**Ring 5（`domain`）— 统一的多后端数据库框架与嵌入式 SQLite 引擎**

`core.database` 即 **Spindle**，是 Verum 统一的多后端数据库框架。它将与厂商无关的协议以及三个纯 Verum 数据库后端组织在同一个命名空间下：

| 模块 | 职责 | 专题指南 |
|---|---|---|
| `core.database.common` | 与厂商无关的协议（`Adapter`、`Connection`、仿射 `Transaction`、带关联 `type Mode` 的 `Pool`、`Row`、`Params`、`PreparedQuery<R, P>`、`DbError`、`RetryPolicy`、`Capability` —— 从子模块 `protocol`、`pool`、`query`、`error`、`retry`、`capability` 挂载） | 下文涵盖 |
| `core.database.sqlite` | 纯 Verum 嵌入式 SQLite 3.x 引擎（代号 **loom**，位于 `core.database.sqlite.native` 下） | [Loom — SQLite 引擎深度解析](./database-sqlite-architecture) |
| `core.database.postgres` | 纯 Verum PostgreSQL v3 线协议驱动（不依赖 `libpq`） | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | 纯 Verum MySQL 8 二进制协议驱动（不依赖 `libmysqlclient`） | [`core.database.mysql`](./database-mysql) |

本页同时介绍跨后端的 **Spindle** 抽象（连接池、能力句柄、重试、迁移以及跨厂商对等能力）与嵌入式 **loom**（`core.database.sqlite.native`）引擎 API。

## 选择后端 {#choosing-a-backend}

| 后端 | 挂载路径 | 部署模型 | 错误类型 |
|---|---|---|---|
| **SQLite（"loom"）** | `core.database.sqlite` | 进程内纯 Verum 嵌入式引擎（零 C / `libsqlite3`） | `SqliteApiDbError`（在 Spindle 边界映射为 `DbError`） |
| **PostgreSQL** | `core.database.postgres` | 网络化 PostgreSQL v3 线协议（`PgAdapter` / `PgPool`，零 `libpq`） | `DbError` |
| **MySQL** | `core.database.mysql` | 网络化 MySQL 8 二进制协议（零 `libmysqlclient`） | `DbError` |
| **后端无关代码** | `core.database.common.*` | 基于 `Adapter` / `Connection` / `Pool` 协议的泛型代码 | `DbError` |

## 快速开始 {#quick-start}

打开一个具有 DDL 权限的内存版嵌入式 SQLite（"loom"）数据库，创建数据表、插入一行数据并将其查询返回：

```verum
mount core.database.common.error.DbError;
mount core.database.sqlite.connection.{SqliteConnection, SqliteValue};

const DDL: Text = "CREATE TABLE items (id INTEGER PRIMARY KEY, title TEXT NOT NULL)";
const INS: Text = "INSERT INTO items (id, title) VALUES (1, 'spindle')";
const SEL: Text = "SELECT id, title FROM items ORDER BY id";

fn run_queries(db: &mut SqliteConnection) -> Result<Int, DbError> {
    db.execute(&DDL)?;
    db.execute(&INS)?;
    let rows: List<List<SqliteValue>> = db.query_all(&SEL)?;
    Result.Ok(rows.len())
}

fn main() {
    let mut db = SqliteConnection.open_in_memory_admin().unwrap();
    let count = run_queries(&mut db).unwrap();
    assert_eq(count, 1);
    print(f"sqlite rows = {count}\n");
}
```

## 嵌入式 SQLite 引擎（"loom"） {#embedded-sqlite-engine-loom}

`core.database.sqlite.native`（代号 **loom**）是 Spindle 中对 SQLite 3.x 的纯 Verum 重新实现。它不包含任何 C 代码；从虚拟文件系统到 VDBE 解释器的每一层均由 Verum 编写，并借助标准库的 arena 分配器、异步运行时和监督树进行编排。

之所以打造 loom，是因为 SQLite 的 C 实现假定了一个类 POSIX 的单进程世界——将其直接嵌入 Verum 运行时为我们带来了以下优势：

- **结构化并发。** 分页器（pager）是一个受标准库监督树监管的 Actor；检查点生成器（checkpointer）、WAL 写入器以及游标任务都在与 Verum 其他子系统相同的生命周期机制下运行。
- **基于 Arena 的页面缓存。** 页面存储在带有代际纪元（generational epoch）标签的 CBGR（基于能力与代际的引用）arena 中，因此跨越分页器重启后残留的游标会安全失败，而不会返回陈旧字节。
- **机器检查的不变式。** B-tree 平衡、WAL 头部校验和以及页面槽位一致性均带有 `@verify` 契约，并在构建时由 SMT 层完成消解。
- **可测试性。** 带有故障注入功能的 `MockVfs` 与生产级 `PosixVfs` 实现相同的 `VfsProtocol`，因此针对真实 SQLite 的确定性模拟测试（DST）成为了一等测试模式。

## 架构 {#architecture}

代码库自顶向下划分为八个层级（从 L0 — VFS 到 L7 — 公共 API），并遵循一条原则：每一层只依赖其下方的层。[`Loom — SQLite 引擎深度解析`](./database-sqlite-architecture) 逐层剖析了这些层次；下图为其全局概览。

```mermaid
flowchart TD
    L7["L7 API：Database、PreparedStatement、DbError"]
    L6["L6 Session：SqliteNativeConnection、SchemaCache、TxMode"]
    L5["L5 SQL：词法分析器、解析器、名称解析器、规划器、代码生成"]
    L4["L4 VDBE：寄存器 SSA 字节码虚拟机"]
    L3["L3 B-tree：游标、页面布局、平衡"]
    L2["L2 Record：varint、类型亲和性、排序规则"]
    L1["L1 Pager：Actor、页面缓存、WAL + 回滚日志"]
    L0["L0 VFS：VfsProtocol、MemDbVfs、PosixVfs、Win32Vfs、MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

正交维度：

| 维度 | 关注点 |
|------|--------|
| **S** — 监督（Supervision） | 覆盖 pager 与 checkpointer 的监督树；通过 `core.runtime.supervisor` 传播故障 |
| **O** — 可观测性（Observability） | 环绕每一层的 `core.tracing` span；`core.metrics` 计数器与直方图 |
| **V** — 验证（Verification） | `@verify` 精化与通过 SMT 消解的 B-tree / WAL 不变式 |
| **T** — 测试（Testing） | 确定性模拟测试（DST）、模糊测试以及针对 C-SQLite 的差分测试 |

## 标准库复用 {#stdlib-reuse}

loom 明确*不是*一个自给自足的孤岛。它复用了以下标准库组件：

| 标准库原语 | 用途 |
|------------|------|
| `core.encoding.varint` | SQLite varint 编码（记录头部、rowid） |
| `core.collections.list`, `core.collections.map` | pager 缓存中的自有页面缓冲区、行存储与页号查找 |
| `core.sys.common` 与平台模块 `core.sys.{linux, darwin, windows}` | `l0_vfs` 内部的平台文件 I/O、劝告锁与 `fsync` / `fdatasync` |
| `core.database.sqlite.native.observability` | 内置的 `MetricRegistry` 与 JSON-lines 导出器 |

## 打开数据库 {#opening-a-database}

`Database.from_connection(connection)` 接管一个已打开的 `SqliteNativeConnection` 的所有权，并保留其访问模式及任何活动事务。

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // 三个能力级别 — 只读 / 读写 / 管理（DDL）。
    // DDL（`CREATE TABLE`）需要 `open_admin()`（`ConnectionMode.CmAdmin`）。
    let mut db: Database = open_admin()?;

    db.execute(&"CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL)")?;
    db.execute(&"INSERT INTO users (id, name) VALUES (1, 'alice'), (2, 'bob')")?;

    let rows = db.query_all(&"SELECT id, name FROM users ORDER BY id")?;
    for row in rows.iter() {
        let _id = match &row[0] { Register.RInt(n) => *n, _ => 0 };
        let _name = match &row[1] { Register.RText(s) => s.clone(), _ => Text.new() };
    }
    Result.Ok(())
}
```

### 能力级别 {#capability-levels}

| 模式 | 可执行 SELECT | 可执行 INSERT / UPDATE / DELETE | 可执行 CREATE / DROP / ALTER |
|------|---------------|----------------------------------|------------------------------|
| `ConnectionMode.CmRead` | 是 | — | — |
| `ConnectionMode.CmWrite` | 是 | 是 | — |
| `ConnectionMode.CmAdmin` | 是 | 是 | 是 |

在未持有 `CmAdmin` 时尝试执行 DDL 操作（`CREATE TABLE`、`DROP TABLE`、`CREATE INDEX`）会在 VDBE 执行之前失败并返回 `SqliteApiDbError.DbAuthDenied`；在 `CmRead` 连接上的写入尝试会在写回阶段（`publish_rows`）被拒绝并返回 `SqliteApiDbError.DbReadonly`，从而在任何行变更提交前阻止写入。

## L7 — 公共 API {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // 仿射事务句柄 — 参见下文 Transaction 部分。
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

`SqliteTransaction` 被声明为 `affine`：它允许**至多一次消耗性使用**。该声明并不要求在离开作用域前必须消耗它。`linear` 或 `@must_consume` 才表达更强的局部消耗义务；这些事务句柄两者都不具备。参见[线性类型](/zh/docs/language/linearity)。

调用者必须使用 `commit_tx` 或 `rollback_tx` 显式结束手动打开的事务，并处理返回的错误。这是一项 API 使用要求，而非从 `affine` 推导出的保证。提前返回、panic 或取消操作可能会绕过终结调用。这些路径上的自动回滚和资源清理在两种执行后端上均未得到确立。消耗令牌也不能证明数据库操作已成功：终结调用在获取所有权后仍可能返回错误。

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // 用于健全性检查的事务深度快照
    kind: TxKind,             // Deferred（延迟）/ Immediate（立即）/ Exclusive（独占）
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

纵深防御：`commit_tx` 会检查连接的事务深度（由每个服务端的 `ReadyForQuery` 等价机制驱动），若发现有未闭合的 savepoint 则拒绝执行——抛出 `DbMisuse(...)`，而不是破坏事务状态。

### 作用域事务 {#scoped-transactions}

`Database.with_transaction(work)` 接管一个已打开连接的所有权，并将其与结果一同返回。它会启动一个延迟事务（deferred transaction）。`with_transaction_immediate(work)` 则启动一个立即事务（immediate transaction）。若此时已有事务处于打开状态，调用者会收到同一连接以及 `DbMisuse` 错误，而先前打开的事务保持活动状态。

实现 `SqliteTransactionWork` 时，需声明其关联类型 `Output`，并实现 `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`。结果可以携带自有数据，或携带由调用者提供且生命周期长于事务的引用。

在 `run` 期间，`session.execute(&sql)` 会在原连接上执行 SQL。`session.query_all(&sql)` 读取自有行，`session.inspect(observer)` 则将数据库借用给返回 `Result<(), SqliteApiDbError>` 的同步观察器。外层操作拥有事务控制权。通过 `session.execute` 发出 `BEGIN`、`COMMIT`、`ROLLBACK`、`SAVEPOINT` 或 `RELEASE` 会返回 `DbMisuse`。

事务会话在连接返回之前关闭。保留的会话在后续使用时会返回 `DbMisuse`。`Ok` 结果会提交已更改的行，提交错误会返回给调用者。`Err` 结果会回滚行更改，并保留来自该操作的错误。在原生连接的内存目录中，诸如 `CREATE TABLE` 之类的模式（schema）更改在回滚后仍会保留。

下面这个回调会创建一张表并写入一条付款记录。调用者使用返回的连接读取已提交的金额 `41`。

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

`backup_to_path_in_one_go` 会复制已提交的 SQLite 页面，关闭目标数据库并重新打开已完成的文件。它返回一个已打开的 `Database`，或返回在复制、终结、关闭或重新打开过程中发生的错误。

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

若需进行有界复制，`backup_init_to_path(&source, path)` 会打开目标文件。`backup_init_into(&source, destination)` 接受一个现有的可写数据库。返回的仿射 `BackupSession` 拥有该目标数据库的所有权。每次调用 `backup_step` 时都需传入同一个源连接。使用 `from_n_pages(n)` 请求一个批次：零表示不执行任何工作，负值表示请求所有剩余页面。`session.page_count()` 和 `session.remaining()` 以页为单位报告进度。

成功的最后一步会写入暂存的页面，将目标文件大小调整为源范围大小，检查其物理大小并应用目标数据库配置的同步策略。完成这些操作后返回 `BoDone`。I/O 失败返回 `BoFailed`。`backup_finish` 和 `backup_abandon` 都会将自有的目标数据库移交给调用者。被中断的会话可能包含部分页面。在返回的目标数据库关闭之前，其文件将一直保持独占锁定状态。`Database.close()` 会刷新待处理的页面并释放底层句柄，返回 unit。终结过程中的 I/O 失败可能会导致目标文件处于部分写入状态。

这些文件打开辅助函数使用 4096 字节的页面。源数据库必须使用回滚日志模式（rollback journaling），且其头部页大小必须与分页器匹配。请为每个数据库及其日志使用与 SQLite 相同的路径名。每个批次都会在源数据库上持有共享 SQLite 锁。在批次之间，页数或 SQLite 头部更改计数器的任何变化都会重启复制，包括保持文件大小不变的提交。目标数据库从初始化到最终同步期间一直持有独占 SQLite 锁。初始化时若遇到锁冲突、活动的源事务或脏分页器，将返回 `DbBusy`。

该操作拒绝带有相邻 `-journal` 或 `-wal` 文件（包括崩溃后残留的日志）的源或目标数据库。请在复制前先使用 SQLite 完成恢复。WAL 源数据库以及保存在连接内存目录或行存储中的 SQL 更改也会返回 `DbUnsupported`。源与目标为同一文件的复制会返回 `DbMisuse`。

### 连接级钩子 {#connection-level-hooks}

八个观测面（`commit` / `rollback` / `update` / `pre_update` / `authorizer` / `busy` / `progress` / `trace`）可通过 `core.database.sqlite.native.l7_api` 中的自由函数接入（`set_commit_hook`、`set_rollback_hook`、`set_update_hook`、`set_pre_update_hook`、`set_authorizer`、`set_busy_handler`、`set_progress_handler`、`set_trace_hook`）。后注册的订阅者覆盖前者。

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` 在连接最终完成 COMMIT *之前*触发；`CdAbort(msg)` 会将其转为强制 ROLLBACK。Update-hook 由 L4 VDBE 的 Insert / Update / Delete 操作码触发——每次程序运行都会捕获变更日志，并由 L6 写回桥接器（writeback bridge）重放，使订阅者能够看到每次已提交行变更的 `(op, schema, table, rowid)` 元组。

### 类型化 PRAGMA 接口 {#typed-pragma-surface}

直接执行 `db.execute("PRAGMA cache_size = 1000")` 虽然可行，但会失去类型安全性——拼写错误的名称（如 `cach_size`）在 C 版 SQLite 中会静默无操作。类型化接口采用 `PragmaKind` 枚举，使拼写错误在*编译期即报错*：

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

通用接口（`pragma_get` / `pragma_set`）返回 / 接受 `PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`，适用于需要抽象持有值的调用方（CLI 驱动、REPL、审计日志重放）。

`pragmas.dispatch.execute` 也接受一个内存中的 `PragmaConfig`。它以不区分大小写的方式解析名称，并接受赋值表达式或带括号的参数。读取 `pragma_list` 会返回同一查找目录中的名称。无效值会返回 `PrError` 并保留先前的设置。例如，`page_size` 接受 512 到 65536 之间 2 的幂。在此入口点上，需要页面或模式数据的操作（包括 `integrity_check`）会返回 `PrError`。

### 增量 BLOB I/O {#incremental-blob-i-o}

在 rowid 表的 BLOB 或 TEXT 单元格上打开一个句柄。读取操作会复制请求的字节范围。写入操作会保留存储类型与原始字节长度。如果对 TEXT 的写入会产生无效的 UTF-8，则会返回 `DbDataTypeMismatch` 并保持单元格完好无损。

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

`blob_bytes` 返回打开时记录的大小。即使是空操作也仍会检查句柄、偏移量和写权限。失败的 `blob_reopen` 会使句柄失效。原生行存储按位置标识行，因此在删除或重排表中的行之前请关闭句柄。

### 缓存已编译语句 ID {#caching-compiled-statement-ids}

`core.database.sqlite.native.stmt_cache.cache` 模块为将整数 ID 分配给已编译语句的调用方提供了 `StatementCache<P>`。可使用同级 `policy` 模块中的 `cache_new(capacity, lru())`、`lfu()` 或 `fifo()` 创建缓存。缓存拥有所提供策略的所有权。若需在运行时选择策略，可传入带有有效 `&dyn EvictionPolicy` 的 `borrow_policy(policy)`。

`insert` 和 `lookup` 接收 SQL 文本和以纳秒为单位的单调时间戳。命中会更新条目的时间戳和复用计数。插入等价键会替换其程序 ID 并记录一次复用。LRU 淘汰时间戳最旧的条目。LFU 淘汰使用次数最少的条目，并使用时间戳打破平局。FIFO 按插入顺序选择。自定义策略可以检查每个候选项的 `evictable()`、`use_count()` 和 `last_used_ns()`。如果缓存已满且策略拒绝淘汰，或者选中了已固定（pinned）或越界的条目，则会返回 `CeNoSpace`。

`pin` 可保护条目免受淘汰及 `clear_unpinned()` 的清除。`stats_snapshot()` 报告命中数、未命中数、淘汰数、已固定计数和容量。`CacheKey.positional_parameter_count()` 和 `named_parameter_count()` 分别报告匿名占位符的出现次数和不同的命名参数数量。

### 读取 FTS5 倒排表 {#reading-fts5-postings}

`core.database.sqlite.native.fts5.index` 模块通过 `InvertedIndex.add_posting(term, posting(rowid, column, position))` 接收词项出现记录。`flush()` 将当前词项词典移入 L0 段。随后的 `lookup(&term)` 会按行 ID、列和词元位置的升序，合并来自每个段和活动缓冲区中的匹配出现记录。`PostingList.get(index)` 返回带有这三个坐标的可选出现记录。`term_frequency()` 统计出现次数，`unique_rowids()` 统计不同的带符号行 ID 数量。

同级模块补全了内存中的 FTS5 流水线：`fts5.tokenizer` 提供 `simple`、`unicode61`、`porter` 和 `trigram` 分词器；`fts5.query.{ast, parser, executor, ranker}` 解析布尔（`AND`/`OR`/`NOT`）、引号短语和 `NEAR` 查询，在 `InvertedIndex` 上执行它们，并使用 BM25 对匹配行进行排序（`bm25_default()` 使用 `k1 = 1.2`、`b = 0.75`）；`fts5.merger` 计算跨 `L0`–`L3` 层的 LSM 压缩决策；`fts5.helpers` 提供 `highlight` 和 `snippet` 文本格式化功能。

### Spindle 适配器外观（façade） {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` 将显式事务句柄、在线备份（`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`）、钩子以及 PRAGMA 适配到 `core.database.common.error.DbError`。在适配器上使用 `begin_tx`、`commit_tx` 和 `rollback_tx`；若需作用域事务工作以及增量 BLOB（`blob_*`）操作，请直接使用 `core.database.sqlite.native.l7_api.Database`。

### 连接池与释放 {#connection-pools-and-release}

`SqlitePool`、`PgPool` 和 `MysqlPool` 各自拥有其适配器配置。`launch` 会校验限制参数并打开配置的最少连接数。最小值为零会将首次连接尝试推迟到 `acquire` 时进行。当适配器返回打开错误时，连接池会将其转发给调用者。自定义的 `ConnectionPool<C>` 接收一个同步工厂函数。

成功的 `acquire` 返回一个带有全新签出 ID（checkout ID）的仿射 `PooledConnection<C>`。其连接与 arena 一同流转。归还健康的签出连接会使同一连接可被再次复用，包括通过 `conn_mut()` 所做的更改。

两个释放方法都会消耗该签出句柄。请在每条返回路径（包括错误路径）上选择其处置方式。

| 调用 | 获取池锁后的行为 | 限制 |
|---|---|---|
| `release_healthy()` | 重置连接 arena，将连接与 arena 重新入队，递减签出计数，然后通知一个等待者。 | 由调用者提供健康判定；此调用本身不执行健康检查。 |
| `release_discard(reason)` | 销毁 arena，放弃连接值，递减签出计数，然后通知一个等待者。 | 没有显式的厂商关闭调用；丢弃该值并不证明其底层资源已被关闭。 |

两个方法均返回 `()`。中毒的锁（poisoned lock）会阻止队列和计数器被更新。离开作用域、panic 和取消操作都可能使签出处于未归还状态。调用 `drain` 前请先停止新的获取请求；它会等待未归还的签出直至截止时间，并销毁空闲连接的 arena。厂商连接的清理取决于具体的连接类型。

`pool.stats()` 返回一个 `PoolStatsSnapshot`。其 `idle` 字段统计停放中的连接。`in_use` 统计已签出的连接以及工厂仍在打开连接中的预留槽位。`total` 为两者之和。`total_acquired` 统计成功签出次数，`total_timeouts` 统计获取超时次数，`total_errors` 统计工厂调用失败次数。每次健康释放都会递增 `total_arena_resets`。中毒的池锁会产生所有七个字段均为零的快照。[连接池](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` 是一个独立的仿射协议表示。它提供了构造函数和访问器，但没有 `release`、`with_connection` 或 `Drop` 实现。它不是这些同步连接池所返回的具体句柄。

异步 PostgreSQL 和 MySQL 连接池使用不同的仿射守卫：`AsyncPgPoolGuard` 和 `AsyncMysqlPoolGuard`。它们的显式 `release().await` 会尝试一次通道发送；其声明的 `Drop` 体内会尝试非阻塞的 `try_send`。两者都会丢弃发送结果，且都不接受健康或丢弃判定。这些实现并未在解释器与原生执行之间确立成功归还或正确的析构时机，尤其是在发生 panic 或取消时。有关源码级行为，请参阅 `core/database/common/pool_impl.vr`、`core/database/postgres/async_pool.vr` 和 `core/database/mysql/async_pool.vr` 中的释放路径。

### 观测 COPY 传输 {#observing-copy-transfers}

PostgreSQL COPY 和 MySQL 批量传输写入器公开了 `CopyMetricsSnapshot`。其 `chunks_sent()` 和 `bytes_sent()` 方法统计成功的写入次数与字节数。`cancellations()` 报告取消事件。`last_write_us()` 返回自 Unix 纪元以来的最后写入时间（微秒），初始化时为零。

`CopyMetrics.clone()` 共享实时计数器。快照持有复制的数值，并在传输继续期间保持其值不变。在并发写入期间，每个计数器都是独立采样的。`microseconds_since_last_write()` 在首次写入前返回 `-1`，并在挂钟时间向后跳变时将经过时间钳制为零。

### 重试数据库操作 {#retrying-a-database-operation}

对于可以安全重跑的操作，请使用 `run_with_retry_sync(policy, body)`。操作体返回 `Result<R, DbError>`。运行器会返回首次成功的结果，或在 `DbError.is_retryable()` 为 false 或尝试次数预算耗尽时返回原始错误。`RetryPolicy.default()` 允许最多五次尝试（含首次），`aggressive()` 允许十次，`disabled()` 则只运行一次。[重试策略](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

每次重试都会在零与当前指数上限之间抽取一个延迟时间。`policy.with_seed(seed)` 可在每次运行时复现相同的延迟序列。种子为零时选择默认序列。同步运行器会在下一次尝试前等待。异步的 `run_with_retry` 接收相同的操作体并等待定时器。`run_with_retry_inspect_sync` 和 `run_with_retry_inspect` 变体会在每次重试前调用观察器，传入失败的尝试次数（从 1 开始）、错误消息以及所选延迟（毫秒）。[重试运行器](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### 自适应连接池大小调整 {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` 以每个 CPU 一个连接作为起点，最小值为 1。默认上限为初始大小的 2 倍，封顶为 `Int.MAX`。将获取延迟（毫秒）输入 `record_acquire_latency`。在观察到正延迟后，`tick()` 会将平滑延迟与记录到的最小延迟进行比较。差值低于 3 ms 时将建议大小加一，高于 6 ms 时减一；3 到 6 ms 之间（含边界）的值保持当前大小不变。`resize_count()` 统计建议大小的变更次数。[调整大小配置](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [连接池监督器](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### 将精化谓词编译为 SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` 将结构化的 Verum 精化谓词（`RefinementPredicate`）转换为面向 PostgreSQL、MySQL 与 SQLite 的特定方言 SQL `CHECK` 子句体，用于纵深防御（defence-in-depth）DDL。

使用简洁的构造器（`int_range`、`int_min`、`int_max`、`positive`、`non_negative`、`len_min`、`len_max`、`len_range`、`not_empty`、`regex`、`one_of_int`、`one_of_text`、`or_null`、`all`、`any`、`not_`）构建谓词，并通过 `to_check_sql(&pred, &col, adapter)` 或 `to_check_sql_for_column(&pred, &col, nullable, adapter)` 将其编译为 SQL：

- **规范化**：平凡谓词（`RpTrue`、空的 `all([])` 或 `or_null(RpTrue)`）返回 `Maybe.None`，以便调用方省略空的 `CHECK ()` 子句；倒置区间（`lo > hi`）与空的 `one_of_*` 集合化简为 `FALSE`；退化的 `int_range(v, v)` 折叠为 `= v`。
- **可空性**：当 `nullable` 为 `false` 时，`to_check_sql_for_column` 会剥离最外层的 `or_null(...)` 包装，从而避免非空列生成冗余的 `IS NULL OR (...)` 分支。
- **方言规则**：PostgreSQL 与 SQLite 使用双引号（`"col"`）引用列标识符，而 MySQL 使用反引号（`` `col` ``）；长度函数分别生成 `char_length`（PostgreSQL）、`CHAR_LENGTH`（MySQL）与 `length`（SQLite）；正则谓词在 PostgreSQL 上生成 `~`，在 MySQL（为字符串字面量对反斜杠进行双写转义）与 SQLite 上生成 `REGEXP`。

```verum
mount core.database.common.check_codegen.{
    all, int_range, len_max, not_empty, or_null, to_check_sql_for_column,
};
mount core.database.common.error.{AdPostgres, AdMysql, AdSqlite};

fn emit_constraints() {
    let age_pred = int_range(18, 120);
    let pg = to_check_sql_for_column(&age_pred, &"age", false, AdPostgres).unwrap();
    assert_eq(pg, "\"age\" >= 18 AND \"age\" <= 120");

    let tag_pred = or_null(all([not_empty(), len_max(32)]));
    let my = to_check_sql_for_column(&tag_pred, &"tag", true, AdMysql).unwrap();
    assert_eq(my, "`tag` IS NULL OR (CHAR_LENGTH(`tag`) >= 1 AND CHAR_LENGTH(`tag`) <= 32)");

    let sq = to_check_sql_for_column(&tag_pred, &"tag", false, AdSqlite).unwrap();
    assert_eq(sq, "length(\"tag\") >= 1 AND length(\"tag\") <= 32");
}
```

[CHECK 代码生成](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### 按能力类型化的连接池句柄 {#capability-typed-pool-handles}

`Database<P, C>` 持有一个类型为 `P` 的共享连接池。其标记 `C` 选择处理器可以调用的适配器方法。适配器从底层连接池借用连接以完成签出。应用程序可以通过 `capability_name()` 检查标记，并通过 `capabilities().has(flag)` 检查运行时标志。

使用 `SqliteConnection.query_all(&sql)` 按结果顺序读取所有行。`query_first(&sql)` 在第一行后停止，当查询不产生任何行时返回空列表。这两个方法都接收共享连接引用，用于读取 SELECT 结果和目录 PRAGMA。通过任一查询方法提交写入操作都会返回 SQLSTATE `25006`。更改操作请使用 `SqliteConnection.execute`。

使用 `Database<SqlitePool, C>` 时，请从 `core.database.sqlite` 挂载操作协议。标记 `C` 决定了句柄可以调用哪些操作。

| 协议 | 所需能力 | 操作 |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`、`query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`、`begin_immediate`、`begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

返回零行的成功查询在 `query_rows` 中返回空列表，在 `query_first` 中返回 `Maybe.None`。每个事务都会持有一个连接池签出，直到 `commit()` 或 `rollback()` 消耗其 `SqliteTxScope<SqlitePool>`。匿名的内存 SQLite 数据库归属于单个连接。最大连接数为 1 的连接池可在健康释放后保留其表结构。丢弃该连接会使下一次签出打开一个全新的数据库。
[SQLite 连接](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [池化 SQLite 操作](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

管理句柄可以缩窄为读/写/事务访问或只读访问，也可以显式委派 COPY 能力。由此得到的 `DbCopy` 句柄携带 READ、WRITE 和 COPY，并可以继续缩窄为 `DbRead`。PostgreSQL 通知句柄携带 READ 和 NOTIFY，可使用 `notify_database_from_pool` 从连接池创建。数据库服务器会针对方法所发送的 SQL 文本强制执行已认证角色的权限。[数据库句柄](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [能力标记](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### 目录快照 {#catalog-snapshots}

PostgreSQL 和 MySQL 在各自适配器的 `introspect` 模块中公开了 `introspect_schema(conn, schema)`。其返回结果为 `core.database.common.schema.SchemaSnapshot`。使用 `snapshot.table("", name)` 可在捕获的默认模式中查找表，也可以显式传入模式名称。`schema_diff.diff(before, after)` 返回一个有序的变更列表，并同时为调用者保留两个输入快照。

复合外键将每个本地列与其对应的引用列配对保存。PostgreSQL 适配器会按约束顺序读取这些配对，包括外键以不同于唯一索引的顺序列出被引用列的情况。

SQLite 在 `core.database.sqlite.introspect` 中公开了 `introspect(&conn)`（借用 `&SqliteConnection`）。它从 `sqlite_version()` 读取引擎版本，并检查目录字段的存储类型与位置。缺少版本、畸形行或缺少列元数据的已知表都会返回数据库错误。原生 SQL 引擎缺少目录 PRAGMA 的行生成支持，因此完整的实时 SQLite 模式快照不可用。

### 迁移日志条目 {#migration-journal-entries}

`core.database.common.migrations.store` 中的厂商无关协议 `MigrationStore` 会接管传给 `upsert_entry(entry)` 和 `execute_step(sql, entry)` 的 `JournalEntry` 的所有权。适配器在调用完成后可以将该行保留在其日志中。传给 `execute_step` 的语句是一个共享的 `&Text`，运行器会从迁移计划中借用它用于正向和回滚步骤。

原生 SQLite 适配器会在执行事务性步骤之前报告 `migration_atomicity_unavailable`，因为模式更改在回滚后仍会保留。当 `transactional` 设为 `false` 时，它会先执行 SQL，然后再写入日志条目。SQL 失败会携带 `migration_sql` 错误码及底层的 SQLite 诊断信息。

### Postgres + MySQL 对等能力接口 {#postgres-mysql-parity-surface}

相同的架构模式也延伸至其他后端：

| 能力 | SQLite | Postgres | MySQL |
|---|---|---|---|
| 仿射事务 | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| 查询取消 | (`sqlite3_interrupt`) | `cancel_running_query` | `cancel_running_query` / `cancel_session`（`AsyncMysqlConnection`） |
| LISTEN/NOTIFY / 复制流 | (无等价物) | `listen` / `notify` / `take_notifications` | Binlog 流式传输（`BinlogConfig`、`connect_binlog_async`） |
| 批量导入 | (事务批处理) | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| 预处理语句 | `prepare` | 扩展协议 | `prepare` / `execute_prepared` |
| 在线备份 | `backup_*` | (`pg_basebackup` — 服务端) | (`mysqldump` — 服务端) |
| 钩子 | commit / rollback / update | (逻辑复制 — 服务端) | (binlog — 服务端) |
| 类型化 Pragma | `pragma_*` | (无等价物) | (无等价物) |
| BLOB I/O | `blob_*` | bytea 值（大对象不可用） | 服务端 BLOB |

### `SqliteApiDbError` — SQLSTATE 风格的带标签和类型 {#sqliteapidberror-sqlstate-style-tagged-sum}

该模块下存在两种不同的错误类型，在 `match` 时区分它们非常重要。此处介绍的是 loom 的错误类型，位于 `core.database.sqlite.native.l7_api`，名为 **`SqliteApiDbError`**。跨适配器的 `DbError`（`core/database/common/error.vr`）是另一个完全不同的和类型——包含 `ConnectionFailed`、`QueryFailed`、`DecodeFailed`、`EncodeFailed`、`TimedOut`、`Cancelled`、`RefinementViolated`、`PoolFailure`、`AuthFailed`、`Adapter`——它是 Postgres 或 MySQL 适配器所抛出的错误类型。

适配器可以使用来自 `SqlState.parse` 的 `SqlState` 构造 `DbError.QueryFailed`，`SqlState.parse` 接受五个大写 ASCII 字母或数字。`state.code()` 借用经过验证的文本。对于特定于厂商的错误，`AdapterSpecific.new(adapter, code, message, retryable)` 会记录适配器自身的错误码与诊断消息。其 `code()` 和 `message()` 访问器借用这些值。厂商消息可能包含服务端详细信息。

SQLite 适配器为 `IOERR` 和 `CANTOPEN` 保留原生消息。两者均产生不可重试的 `DbError.Adapter`。锁争用（`BUSY` 或 `LOCKED`）允许重试。被中断的语句产生 `DbError.Cancelled`，约束失败则携带 SQLSTATE `23000`。

服务层可以使用 `DbError.is_retryable()` 进行重试决策，并使用 `as_constraint_violation()` 获取结构化的约束失败信息。返回的违例对象公开 `kind()` 和 `detected_at()`，以及可选的 `column()` 和 `predicate()`。客户端精化会提供其列名和谓词。服务端违例从 SQLSTATE 推导其类型，并可在 `predicate()` 中提供带引号的约束名称。

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // 锁争用；可重试
    | DbLocked                     // 锁被另一个事务持有
    | DbOutOfMemory
    | DbReadonly                   // 在只读连接上尝试写入
    | DbInterrupted                // 用户取消
    | DbIoError(Text)              // 底层 VFS 失败
    | DbCorrupt(Text)              // 页面校验和 / 格式违例
    | DbFull                       // 磁盘已满
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK、UNIQUE、CHECK、FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // API 契约违例（调用方缺陷）
    | DbAuthDenied
    | DbBindRange(Int)             // 参数索引越界
    | DbNotADatabase
    | DbCompileError(CompileError) // 解析器 / 名称解析器 / 规划器
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // 不受支持的 SQL 特性
```

从 L6 错误到 `SqliteApiDbError` 的映射在 `db_error_from_conn` 中完成——L6 的 `ConnectionError.NotWritable` 变为 `DbReadonly`，`NotAdmin` 变为 `DbAuthDenied`，以此类推。更底层的 VDBE 执行错误则包装在 `DbStmtError` 之下。

### 将 `DbError` 映射为 HTTP 响应（Weft） {#dberror-into-response}

`core.database.common.into_response` 为 `DbError` 实现了 `core.net.weft.error.IntoResponse`，使 HTTP 处理器能够返回一致且公开安全的响应，而不会暴露原始 SQL 文本、厂商错误码或服务端内部细节。来自客户端精化（`RefinementViolated`）与服务端 SQLSTATE `22xxx`/`23xxx` 错误码的约束违例优先于通用分类表：

| `DbError` 分类 | HTTP 状态 | 响应体 |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient`（`TimedOut`、`ConnectionFailed`、`PoolFailure`、可重试的 `QueryFailed` / `Adapter`） | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity`（`AuthFailed`） | `403 Forbidden` | `"access denied"` |
| `EcUpstream`（`DecodeFailed`、不可重试的 `QueryFailed` / `Adapter`） | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient`（`Cancelled`、`EncodeFailed`、`CkOther`） | `400 Bad Request` | 公开安全的 `DbError.message()` 摘要 |

通过泛型 `IntoResponse` 边界转换 `DbError` 值时，请将 `core.database.common.into_response.*` 与 `core.net.weft.error.IntoResponse` 一同挂载。[HTTP 响应桥接](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — 虚拟文件系统 {#l0-virtual-filesystem}

`VfsProtocol` 协议对存储层进行了抽象；生产代码与测试代码以统一的方式与该接口交互。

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

每个提供程序都声明其关联类型 `File`。共享记录 `OpenFlags`、`SyncFlags`、`DeviceFlags`、`Timestamp` 和 `ShmLockFlags` 公开了各自的字段，以便提供程序读取请求并报告能力。`VfsError` 公开 `kind` 和 `message`，供调用者处理存储故障。`flags_default`、`flags_rwc`、`flags_ro`、`sync_default`、`sync_full` 和 `device_flags_default` 提供相应的初始值。

| 后端 | 用途 |
|------|------|
| `MemDbVfs` | 纯内存实现，用于 `:memory:` 数据库和 DST 运行 |
| `MockVfs` | 故障注入——`inject_crash_after_fsync(n)`、`inject_partial_write(offset, bytes)`、`set_disk_full_after(cap_bytes)`、`power_cycle()`、`num_blobs()`——用于确定性测试 |
| `PosixVfs` | Linux / macOS 后端（`@cfg(any(target_os = "linux", target_os = "macos"))`）；`open` + `pread` + `pwrite` + `fsync` + POSIX 建议锁 |
| `Win32Vfs` | Windows 后端（位于 `l0_vfs/win32_vfs.vr` 的 `@cfg(target_os = "windows")`）；同步 Windows 文件句柄 VFS，重导出 `file_vfs.{FileVfs, DatabaseFile}` |

### 五态 SQLite 锁机制 {#five-state-sqlite-locking}

SQLite 的文件级锁状态机在 `core.database.sqlite.native.l0_vfs.locking` 中建模：

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (读取)
    Shared --> Reserved: acquire_reserved (写入意图)
    Reserved --> Pending: acquire_pending (等待独占)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`、`SHARED_SIZE` 与 SQLite 文件格式规范中的字节偏移常量完全匹配，因此磁盘布局可与 C-SQLite 互操作往返。

## L1 — 分页器（Actor） {#l1-pager-actor}

分页器拥有页面缓存以及 WAL / 回滚日志。它作为受监督的 Actor 运行——每次读取 / 写入 / `begin_tx` / `commit` 都通过类型化邮箱传递，这意味着：

- 并发读取者可通过 WAL 共享同一个快照而不会互相阻塞。
- 畸形请求永远不会使 Actor 发生 panic——不变式检查会在变更提交之前运行。
- 检查点生成（checkpointing）在独立的同级 Actor 上运行；背压通过 Actor 的邮箱大小传递，而非全局互斥锁。

## L2 — 记录层 {#l2-record-layer}

使用 varint 编码的记录，遵循 SQLite 的“类型亲和性（type affinity）”强制转换规则（`TEXT`、`NUMERIC`、`INTEGER`、`REAL`、`BLOB`）。排序规则（collation）可通过 `Collation` 记录结构体（`CollationKind`、`UserCollationFn` 与 `CollationRegistry`）插拔；源码树内置了 `BINARY`、`NOCASE` 和 `RTRIM`。

## L4 — VDBE {#l4-vdbe}

VDBE 是一个寄存器 SSA 字节码虚拟机——与 SQLite 的 C 实现所用的抽象机相同。由 L5 编译的程序通过 `PreparedStatement.step()` 在 L4 上运行，并返回以下变体之一：

```verum
public type StepResult is
    | Done                              // 语句执行完成
    | Row(reg_start: Int, n_cols: Int)  // 行起始位置 + 列数；调用 column(i) 读取
    | Yield                             // 协程让出（递归 CTE、触发器）
    | ExecError(code: Int, msg: Text);  // 扩展 SQLite 错误码 + 消息
```

可选的 SSA 流水线使用 `lift_vdbe_to_ssa(&program)` 提升寄存器程序，返回 `Result<SsaProgram, Text>`。成功的程序可以进行优化，或传给 `lower_ssa_to_vdbe`。在分支或循环处，寄存器读取会使用实际进入该基本块的边所提供的值。在首次写入之前进行的寄存器读取会使用 `VdbeState` 中的初始值。全新状态会将寄存器初始化为 SQL `NULL`，执行前可通过 `set_reg` 提供显式输入。当遇到不受支持的操作（例如位置参数绑定）时，提升过程会返回包含指令地址的错误。

### 内置 SQL 函数与发行元数据 {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` 将 SQLite 的内置 SQL 函数目录组织在单一线编码权威（`builtins.registry`）与分发器（`builtins.dispatch.eval_scalar`）之后：

| 模块 | 覆盖范围 |
| --- | --- |
| `builtins.registry` | `ScalarKind` 线编码双射（`kind_code` / `kind_from_code`）、不区分大小写的 `kind_from_name` 别名（`substring`、`power`、`ceiling`）、`Arity` 校验以及 `AggregateKind` 分类体系 |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>`，将 VDBE `ScalarFn` 操作码路由至字符串、数值、数学、元数据与日期时间函数族（包含 `KNotLike` 取反以及 `KAbs` 对 `Int64.MIN` 的溢出错误） |
| `builtins.string_fns` | `length`、`lower`/`upper`、从 1 开始索引的 `substr`、单参及双参 `trim`/`ltrim`/`rtrim`、`replace`、`instr`、`hex`/`unhex`、`unicode`/`char_from_codepoints`、`concat`/`concat_ws`、`sql_quote`、`like`（支持 `ESCAPE`）、`glob` 以及 `soundex` |
| `builtins.numeric_fns` | `abs`、`round`、`sign`、`coalesce`、`ifnull`、`nullif`、标量 `min_var`/`max_var`、`iif`、`RngState`（`random`/`random_blob`）、`zero_blob` 以及 `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | 具备定义域错误返回 `RNull` 语义的 IEEE 数学内置函数（`pi`、`sqrt`、`ceil`、`floor`、`trunc`、`exp`、`ln`、`log`/`log2`/`log10`、`pow`、`modulo`、三角函数、反三角函数、双曲函数、`degrees`/`radians`） |
| `builtins.aggregate_fns` 与 `builtins.window_fns` | 面向 `COUNT`、`SUM`、`AVG`、`MIN`、`MAX`、`TOTAL`、`GROUP_CONCAT`、`STRING_AGG` 的有状态累加器，以及窗口帧函数（`ROW_NUMBER`、`RANK`、`DENSE_RANK`、`PERCENT_RANK`、`CUME_DIST`、`NTILE`、`LAG`、`LEAD`、`FIRST_VALUE`、`LAST_VALUE`、`NTH_VALUE`） |
| `builtins.datetime_fns` 与 `builtins.meta_fns` | 外推格里高利历 `Calendar`/儒略日转换、ISO-8601 解析、`date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`、日期修饰符、`typeof_value`、版本字符串以及 `MetaCtx` DML 计数器 |
| `builtins.json_fns` 与 `builtins.json_path` | JSON1 解析/校验/提取（`json_valid`、`json_canonical`、`json_type`、`json_array_length`、`json_extract`、`json_array`、`json_object`、`json_quote`）、路径语法（`parse_path`）、纯变更器（`SmSet`/`SmInsert`/`SmReplace`、`apply_remove`）以及 RFC 7396 `apply_patch` |

同级构建元数据位于 `core.database.sqlite.native.distribution` 下：`version`（`DistributionVersion`、`loom_version`、`version_string`、`sqlite_version_compat`、`precedes`/`at_least`）、`features`（`FeatureFlag`、`loom_features`、`enabled_features`、不区分大小写的 `feature_enabled`/`feature_lookup`，其中 `ENABLE_LOAD_EXTENSION` 默认关闭）以及 `manifest`（`BuildManifest`、`manifest_default`、`has_feature`、`one_line_summary`）。

## L5 — SQL 前端 {#l5-sql-frontend}

经典流水线：词法分析器 → 解析器 → AST → 名称解析器（名称绑定 + 类型亲和性）→ 规划器（搜索空间代价模型）→ 代码生成（VDBE 字节码）。受支持的 SQL 语法范围：

| 类别 | 支持范围 |
|------|----------|
| DDL | `CREATE TABLE`、`DROP TABLE`、`CREATE INDEX`、`DROP INDEX` |
| DML | `INSERT`、`UPDATE`、`DELETE`、`SELECT`（连接、子查询、CTE） |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`、`COMMIT`、`ROLLBACK` |
| 表达式 | 算术运算、比较运算、`IS NULL`、`IN (…)`、`CASE … WHEN`、内置标量函数 |

原生 SQL 解析器在 `INSERT` 中接受 `ON CONFLICT … DO NOTHING` 和 `ON CONFLICT … DO UPDATE SET …`。它会保留冲突子句的顺序、其 `WHERE` 谓词以及诸如 `excluded.name` 的表达式。通过原生数据库执行这两种形式时，会在任何行发生更改之前返回一个规划错误。

扩展 SQL 特性（递归 CTE、`WITHIN GROUP`、`OVER (…)`、FTS、RTree）通过 `core.database.sqlite.native` 目录模块暴露——引擎能够识别关键字形状并返回结构化的*不支持特性*诊断信息，使调用者能够检测并回退，而不是在查询中途崩溃。

## L6 — 会话 {#l6-session}

`SqliteNativeConnection` 持有：

- 已打开的 `SqliteFile`（通过 L0）
- 分页器句柄（Actor 引用）
- `SchemaCache`——表 / 索引 / 触发器的内存目录，由 DDL 更新
- 事务状态（跟踪 `TxMode.TmAutocommit` / `TmDeferred` / `TmImmediate` / `TmExclusive` 的 `TxState`）

`PreparedStatement.sql_text()` 从已编译程序中借用原始 SQL，在语句重置之间保留空白符与注释。SQLite 在准备语句时会根据连接的目录解析每个表名。读取、插入、更新和删除操作均作用于该表的行。复合查询可以在同一连接上读取多个表。每条预处理语句都会读取其表根的内存行快照。关闭或重新打开游标会保留该语句的更改。在手动写入器到达 `StepResult.Done` 后，将该语句传给 `Database.flush_statement`，成功时会返回该语句。失败的语句会使连接的行保持不变。如果另一条语句更改了同一表根，请基于最新行重新准备写入器。

连接的事务 API 在回滚时恢复其内存行，并在提交时保留它们。内存游标通过位置标识表行，因此删除前面的行可能会改变后续行所报告的 ROWID。

### 虚拟表提供程序 {#virtual-table-providers}

提供程序实现来自 `core.database.sqlite.native.vtabs.protocol` 的 `VirtualTable`。其 `create` 和 `connect` 方法返回一个描述列、其亲和性以及哪些列是隐藏列的 `VtabSchema`。在 `best_index` 中，提供程序从 `IndexInfo` 读取约束和请求的排序方式（使用 `vtabs.index_info` 中的辅助函数：`add_constraint`、`add_order_by`、`use_constraint`、`op_name` 与 `count_usable`）。对于其接受的每个约束，它设置相应的 `constraint_usage` 条目。正数的 `arg_slot` 会向游标的 `filter` 方法分配一个从 1 开始的参数，零则表示不使用该约束。仅当游标自身会强制执行该约束时，才设置 `omit`。

`vtabs.registry` 维护按连接的模块绑定（`registry_with_builtins` 会预先注册 `dbstat`、`generate_series`、`pragma_table_info`、`pragma_index_list`、`pragma_index_info`、`pragma_foreign_key_list`、`json_each` 与 `json_tree`，并支持不区分大小写的 `find` 以及用户调用 `register` 注册）。内置虚拟表实现位于 `core.database.sqlite.native.vtabs` 下：`generate_series`（带隐藏列 `start`/`stop`/`step` 的升序/降序整数序列）、`csv`（RFC-4180 `parse_row_at`/`parse_all`、`options_tsv`、表头感知的 `infer_schema` 与 `CsvCursor`）、`dbstat`（逐页统计模式与游标）、`json_each`（直接子节点游标 `json_each` 与递归游标 `json_tree`）、`pragma_table`（面向自省 PRAGMA 的模式/游标包装器）、`rtree`（内存 N 维空间索引）以及 `fts5`（多段倒排索引全文检索，配备 `simple`、`porter`、`unicode61` 与 `trigram` 分词器、通过 `merger` 实现的层级压缩、带 BM25 排序的 `MATCH` 查询求值、墓碑 DML 回收以及 `highlight`/`snippet`/`bm25_for_row` 辅助函数）。

### Loom 运行时、维护与验证子系统 {#loom-subsystems}

`core.database.sqlite.native` 下另有若干独立的纯 Verum 子系统，涵盖查询规划、视图、统计信息、触发器、在线备份、完整性检查、空间回收（vacuum）、钩子分发、确定性模拟与差分测试：

| 子系统 | 模块 | 接口范围 |
| --- | --- | --- |
| **`planner_cost`** | `cost`、`stats`、`selectivity`、`join_order`、`explain` | `AccessMethod` 代价模型（`estimate_full_scan`、`estimate_rowid_lookup`、`estimate_index_seek`、`estimate_index_range`、`estimate_covering_index`）、`TableStats`/`IndexStats`/`StatsRegistry`、`PredicateKind` 选择率组合子、`greedy`/`dp_choose` 连接排序以及 `ExplainBuilder` |
| **`views`** | `spec`、`store` | `ViewDef` 元数据（临时/模式作用域与显式列别名元数）以及按连接的 `ViewStore` 注册（支持 `IF NOT EXISTS` 处理的 `add`、`lookup`、`names` 与 `drop_named`） |
| **`statistics`** | `stat1`、`histogram`、`analyze`、`selectivity` | `sqlite_stat1` 前缀重复表（`Stat1Row`、`Stat1Table`）、`sqlite_stat4` 累计样本直方图（`Stat4Histogram`）、多表 `AnalyzeEngine` 状态机以及 `PredicateShape` 选择率估计（`estimate_with_stat1`、`estimate_with_stat4`、`combine_and`、`combine_or`） |
| **`triggers`** | `spec`、`store`、`fire` | `TriggerTiming`/`TriggerEvent`（含 `UPDATE OF` 列过滤器）、`TriggerStore` 查找与删除、`RowBinding` `OLD`/`NEW` 校验、`RAISE(...)` 冲突动作以及递归深度守卫 |
| **`backup`** | `state`、`policy`、`progress` | 带重读回滚的 `BackupEngineHandle` 阶段状态机（`Initialised` → `Streaming` → `Done`/`Failed`）、`ThrottlePolicy` 实现（`UnlimitedThrottle`、`BoundedPagesThrottle`、`AdaptiveThrottle`）以及 `ProgressTracker` ETA 快照与单行 `render` |
| **`integrity`** | `error`、`mode`、`report`、`engine` | 归类于五个 `ErrorClass` 桶中的十五变体 `IntegrityError` 分类体系、`CheckMode` 过滤（`integrity_check`、`quick_check`、`foreign_key_check`、`cell_size_check`）、`IntegrityReport` 统计计数以及分阶段 `IntegrityEngine` 执行 |
| **`vacuum`** | `mode`、`incremental`、`relocator`、`engine` | `AutoVacuumMode` / `VacuumOp` 权限矩阵（`NONE`、`FULL`、`INCREMENTAL`）、LIFO `IncrementalSession` 空闲列表裁剪、`Relocator` 页指针重映射以及完整 VACUUM `Engine` 阶段状态机 |
| **`hooks_api`** | `op`、`registration`、`engine`、`callback_registry`、`dispatcher` | `UpdateOp`（`SQLITE_INSERT`/`UPDATE`/`DELETE`）、覆盖六种钩子类型的 `HooksEngine` 槽位交换句柄注册以及覆盖全部八个钩子槽位的 `HookCallbacks` 类型化分发 |
| **`dst`** | `seed`、`op`、`fault`、`generator`、`oracle`、`harness`、`bridge` | 可复现的 xoshiro256** `DstSeed`、`DbOp`/`DstOpStream`、`Fault`/`FaultSchedule`（`FaultPowerLoss` 优先）、`DstGenerator`、持久性/原子性 `Oracle`、`DstHarness` 以及与存储无关的 `bridge.drive`（在分页器级 VFS 故障注入仍在开发期间以执行重放模式运行） |
| **`differential`** | `case`、`result`、`compare`、`oracle` | `DifferentialCase` 前置设置与模式定义、`RunResult` 行与副作用快照、四模式 `compare`（`CmExactRows`、`CmRowsetEquivalent`、`CmErrorClass`、`CmSideEffect`）以及 `DifferentialOracle` 分歧摘要 |
| **`auth`** | `action`、`decision`、`dispatch` | `AuthAction` 格式化与 DML/DDL/元数据/只读谓词、`AuthDecision` 优先级（`Deny > Ignore > Allow`），以及内置 `AllowAll`/`AuthReadOnly` 钩子的 `Authorizer` |
| **`bind`** | `error`、`param`、`index`、`bindset` | `BindError` SQLite 状态码、六变体 `TypedParam`（含 `TpZeroBlob`）、五种形式的 `ParamIndex` 槽位去重，以及 `BindSet` 绑定/重置/清除约束校验 |
| **`export`** | `value`、`schema_dump`、`data_dump`、`restore` | `ExportValue` SQL 字面量渲染与 `from_sql_value` L6 桥接、按依赖排序的 `dump_schema`、`DfInsert`/`DfCsv`/`DfJsonl` 行输出器，以及感知引号与注释的 `RestoreEngine` |
| **`uri`** | `decode`、`params`、`parser` | RFC 3986 `percent_decode`、`UriOpenMode`/`CacheMode`/`UriParams` 查询参数合并，以及 `file:` URI 解析 |
| **`text_encoding`** | `kind`、`bom`、`detect_encoding` | `TextEncoding` SQLite 常量、UTF-8/UTF-16LE/UTF-16BE BOM 嗅探，以及无 BOM 场景下的空字节编码启发式检测 |
| **`datetime`** | `instant`、`julian`、`iso`、`modifier`、`format` | 毫秒级 `DatetimeInstant`、Fliegel–Van Flandern 儒略日转换、ISO-8601 解析/渲染、14 种 SQLite 日期修饰符，以及 `strftime` 格式化 |
| **`explain`** | `query_plan`、`vdbe_row`、`formatter` | `QueryPlanTree` 森林、`VdbeExplainTable` 操作码表，以及与 CLI 兼容的 `format_query_plan`/`format_vdbe` 渲染器 |
| **`limits`** | `dimension`、`policy`、`breach`、`tracker` | 七项 `LimitDimension` 上限、`Permissive`/`SoftWarn`/`Strict` 策略、`BreachJournal`，以及 `LimitTracker` 配额检查 |
| **`sql_render`** | `literal`、`expand`、`normalize` | SQL 字面量转义、位置/编号 `?` 占位符展开（`sqlite3_expanded_sql`），以及计划缓存查询规范化（`sqlite3_normalized_sql`） |
| **`txn`** | `state`、`autocommit`、`engine` | `TxnState`（`NONE`/`READ`/`WRITE`）、`AutocommitFlag`，以及跨附加数据库的按模式 `TxnEngine` 状态追踪 |
| **`column`** | `spec`、`value`、`coerce`、`row` | `ColumnSpec`/`ColumnSpecList` 元数据、五类 `ColumnValue`、SQLite `to_int64`/`to_double`/`to_text`/`to_blob` 类型强制转换，以及 `ResultRow` 访问器 |
| **`journal_mode`** | `mode`、`semantics`、`transition` | 六种 `JournalMode` 变体（`delete`/`truncate`/`persist`/`memory`/`wal`/`off`）、崩溃安全与并发谓词，以及 `TransitionPlan` 步骤排序 |
| **`lockfile`** | `region`、`state`、`transition` | SQLite 1 GiB 字节范围锁常量（`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`）、五状态 `LockState` 层级，以及 `LockTransitionPlan` 合法性/操作推导 |
| **`log`** | `level`、`record`、`sink`、`engine` | `SqliteLogLevel` 映射（`notice`/`warning`/`error`）、`LogSink` 阈值过滤器，以及 `LogEngine` 有界环形缓冲区分发（`sqlite3_log`） |
| **`complete`** | `state`、`scanner`、`engine` | 感知引号、注释及 `CREATE TRIGGER ... BEGIN ... END;` 嵌套深度的 `sqlite3_complete_bytes` SQL 语句完整性扫描器 |
| **`concurrency`** | `busy`、`deadlock`、`pool`、`snapshot`、`thread_safety` | `BusyPolicy`（`NoRetry`、`ConstantRetry`、`ExponentialRetry`）、DST `WaitForGraph` 环路检测器、带 ABA 序号戳的 LIFO `DbConnectionPool`、WAL `SnapshotTable`，以及 `ThreadSafetyMode` 标记 |
| **`profiler`** | `nodestat`、`opstat`、`session`、`report` | 按计划节点的 `NodeStatTable`、按操作码的 `OpStatTable`、`ProfileSession` 执行栈，以及 `EXPLAIN ANALYZE` 文本渲染器 |
| **`shadow_tables`** | `autoindex`、`master`、`sequence`、`temp` | `sqlite_autoindex_<table>_<n>` 生成器、`MasterTable`（`sqlite_master`）、`SequenceTable`（`sqlite_sequence` `AUTOINCREMENT`），以及 `TempMasterTable`（`sqlite_temp_master`） |
| **`status`** | `kind`、`counter`、`database`、`process`、`stmt` | 高水位 `StatusCounter`/`CounterPair` 与 SQLite C-API 遥测（`DbStatus`、`ProcessStatus`、`StmtStatus`），支持隔离的 `read_and_reset` |
| **`dbstat`** | `page_stat`、`table_info`、`index_info`、`foreign_key_info`、`series` | B-tree 页面利用率行（`DbStatTable`）、`pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` 模式集合，以及流式 `generate_series`（`SeriesCursor`） |
| **`rtree`** | `bbox`、`node`、`split`、`tree`、`query` | N 维 `BoundingBox` 几何体、叶/内部 `RNode` 覆盖最小包围盒（MBB）、Guttman `quadratic_split`、`RTree` 插入/查找/删除，以及 `RangeQuery` 模式 |
| **`vtab_helpers`** | `distinct`、`in_iter`、`nochange`、`on_conflict`、`overload` | 虚拟表 `DistinctHint` 编码、`sqlite3_vtab_in_first`/`_in_next` 迭代器、`NoChangeSignal`、`OnConflictAction`，以及 `OverloadRegistry` |
| **`config`** | `global_op`、`db_op`、`value`、`engine` | `SQLITE_CONFIG_*` 与 `SQLITE_DBCONFIG_*` 操作码分类体系、类型化 `ConfigValue` 强制转换，以及初始化前/运行中/关闭阶段 `ConfigEngine` 门控 |
| **`incrblob`** | `flags`、`error`、`handle`、`engine` | `BlobOpenMode`（`ro`/`rw`）、`BlobError` 错误码、`BlobHandle` 边界/重开追踪，以及 `BlobEngine` 读写校验 |
| **`load_extension`** | `entry_point`、`policy`、`request`、`engine` | 默认 `sqlite3_<stem>_init` 符号推导、独立的 C 级/SQL 级 `LoadExtPolicy` 开关、`AutoExtensionRegistry`，以及 `LoadEngine.gate` |
| **`rbu`** | `stage`、`progress`、`outcome`、`handle` | 可恢复批量更新（RBU）`RbuStage`（`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`）、单调 `BpProgress` 计数器、执行结果以及 `Rbu` 句柄 |
| **`recover`** | `config`、`stats`、`outcome`、`handle` | `SQLITE_RECOVER_*` 选项（`LOST_AND_FOUND`、`FREELIST_CORRUPT`、`ROWIDS`、`SLOWINDEXES`）、`RecoveryStats` 计数器、恢复结果以及 URI/回调 `Recover` 句柄 |
| **`wal_index`** | `header`、`hash`、`reader`、`state` | 48 字节双副本 `WalIndexHeader` 序列化、8192 槽 `HashGroup` 页到帧映射表、5 槽 `ReaderMarks` 低水位追踪，以及 `WalIndexState` |
| **`fuzz`** | `mutation`、`corpus`、`crash`、`grammar`、`format`、`wal` | SQL 文法、文件格式字节与 WAL 帧变异器（`Mutator`）、带老化机制的 `Corpus` 语料库，以及按签名去重的 `CrashBucket` |
| **`opcode_catalog`** | `metadata`、`operand_shape`、`effects`、`error_codes` | 冻结的 VDBE `OpcodeKind` 线编码/名称表、`OperandShape` 槽位布局、纯度/DML/提升 `Effects`，以及 `OpcodeErrorCode` → `OpcodeDbError` 映射 |
| **`result_codes`** | `changeset`、`checkpoint`、`function`、`vtab` | SQLite C-API `SQLITE_CHANGESET_*`、`SQLITE_CHECKPOINT_*`、`FunctionFlagBits`（`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`）与 `SQLITE_INDEX_CONSTRAINT_*` 状态码 |
| **`test_vectors`** | `varint`、`record_encoding`、`wal_checksum`、`btree_cell` | 面向 1–9 字节 varint、记录序列类型、WAL 累积校验和以及 B-tree 叶/内部单元的规范线格式参考测试向量 |
| **`window_frame_api`** | `frame_unit`、`frame_bound`、`exclude_clause`、`frame_spec` | SQL 窗口帧单位（`ROWS`/`RANGE`/`GROUPS`）、边界、`EXCLUDE` 策略、`is_well_formed` 校验，以及全分区快路径谓词 |
| **`errors`** | `code`、`message`、`engine` | 主错误码与 32 位 `ExtendedCode` 打包（`ExtIoErrRead`/`Write`）、`SqlErrorMessage` 解析偏移量/系统 errno，以及 `sqlite3_err*` 访问器 |
| **`changes`** | `counter`、`engine`、`snapshot` | 按连接的 `ChangeCounter`（直接 + 辅助行、`last_insert_rowid`）、32/64 位 `sqlite3_changes*` 包装器，以及 `ChangeSnapshot` 差值 |
| **`busy_timeout`** | `handler`、`timeout`、`engine` | `BusyHandlerKind`/`BusyDecision`、SQLite 渐进式退避调度（`sleep_ns_for_attempt`），以及单槽 `BusyEngine` 处理器替换 |
| **`close_api`** | `mode`、`state`、`engine` | `CloseMode`（`CmStrict`/`CmDeferred`）、`ConnectionState`（`CsLive`/`CsZombie`/`CsClosed`），以及 `CloseEngine` 的 `SQLITE_BUSY` 与 `close_v2` 排空语义 |
| **`deserialize`** | `flags`、`image`、`engine` | `SQLITE_DESERIALIZE_*` `FlagSet`、从 1 开始分页的 `DbImage`、零填充 `SerializeEngine`，以及 `DeserializeEngine` 校验/只读优先顺序 |
| **`memory_stats`** | `counter`、`engine`、`release` | `MemoryCounter` 软/硬堆上限、`sqlite3_memory_used`/`highwater` 重置包装器，以及 `RelaxationAttempt` 释放配额追踪 |
| **`autovacuum_pages_api`** | `request`、`decision`、`engine` | `AutoVacuumRequest` 空闲页比例计算、`DecisionOutcome`（`default_policy`/`threshold_policy`），以及 `AutoVacuumEngine` 回调调用 |
| **`backup_api`** | `handle`、`outcome`、`request` | `BackupHandle` 页数进度追踪、`BackupOutcome`（`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`），以及 `BackupStepRequest`（`from_n_pages`） |
| **`bind_pointer`** | `tag`、`handle`、`engine` | 熟知 SQLite 指针标签（`carray`/`json`/`regexp`/`series`）、`TagRegistry`、`TypedPointer`，以及从 1 开始的按标签门控 `BindPointerEngine` |
| **`changegroup`** | `group`、`ingest`、`outcome` | 感知模式的 `Changegroup` 表/大小追踪、`IngestKind`（`IkBuffered`/`IkIterator`），以及 `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`、`iter_state`、`apply` | `ChangeOp`（`INSERT`/`UPDATE`/`DELETE`）列值表谓词、`IteratorState`、`FilterVerdict`、`ApplyFlags`，以及 `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`、`progress`、`request` | `AutoCheckpoint` 页阈值触发器（默认 1000 页）、`CheckpointProgress` 剩余帧计算，以及 `CheckpointRequest` |
| **`context_api`** | `auxdata`、`result`、`context` | `AuxRegistry` 按参数句柄槽位、`FnResult` 变体，以及 `FunctionContext`（`sqlite3_aggregate_context`、auxdata、`sqlite3_result_subtype`） |
| **`create_collation`** | `spec`、`needed`、`outcome` | `CollationSpec` UTF-8/UTF-16/惰性描述符、`NeededHook`/`NeededOutcome`，以及 `validate` 编码检查 |
| **`create_function`** | `kind`、`spec`、`outcome` | `FunctionKind`（`FkScalar`/`FkAggregate`/`FkWindow`）、`FunctionSpec`/`pure_spec`，以及 `validate_n_arg`（`-1..=127`）检查 |
| **`cte_api`** | `materialization`、`definition`、`clause` | `MaterializeHint`（`MATERIALIZED`/`NOT MATERIALIZED`）、`CteDefinition` 列/递归元数据，以及 `WithClause` 查找/重复检查 |
| **`exec`** | `callback`、`row`、`engine` | `CallbackDecision`（`CdContinue`/`CdAbort`）、类型化 `ExecRow`/`ExecColumn` 记录，以及 `ExecOutcome`（`EoOk`/`EoAborted`/`EoError`） |
| **`file_control`** | `opcode`、`request`、`result` | `FileCtrlOp`（`SQLITE_FCNTL_*`）操作码/可写性、`FileCtrlRequest`，以及 `FileCtrlResult` VFS 链级联（`should_cascade`） |
| **`filename_api`** | `filename`、`uri`、`engine` | `FilenameHandle` 附属文件派生（`-journal`、`-wal`、`-mj`）、有序 `UriParameters`，以及 `sqlite3_uri_{parameter,boolean,int64,key}` 访问器 |
| **`finalize`** | `action`、`outcome` | `FinalizeAction`（`FaFinalize`/`FaReset`/`FaClearBindings`）绑定保留规则，以及 `FinalizeOutcome` 粘性末步错误折叠 |
| **`free_api`** | `ptr`、`engine` | `OpaqueHandle` NULL 哨兵值，以及带硬上限 OOM 保护的 `FreeEngine`（`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`） |
| **`freelist_api`** | `kind`、`trunk` | `FreePageKind`（`FkTrunk`/`FkLeaf`）、8 字节头部 / 4 字节槽位主干页容量（`max_leaves_in_trunk`），以及 `TrunkHeader` 几何结构 |
| **`fts5_api`** | `api`、`registration` | `Fts5Api` 虚表版本门控（v2 分词器要求 `iVersion >= 3`）以及带重复检查的 `Fts5Registry` 分词器/辅助函数注册表 |
| **`fts5_ranking_api`** | `params`、`score` | `Bm25Params`（`k1=1.2`、`b=0.75`）校验以及 `idf_rank`、`term_score`、`accumulate` 和反向 `sqlite_polarity` BM25 评分 |
| **`full_outer_join_api`** | `join_kind`、`pair`、`plan` | `JoinKind` 保留/重排门控、`JoinAliasPair` ON/NATURAL 构建器，以及 `JoinStrategy`（FULL OUTER JOIN 使用 `JsLeftThenRightFillup`） |
| **`generated_col_api`** | `storage`、`spec` | `GenStorage`（默认 `VIRTUAL` 对比占用磁盘的 `STORED`）与 `GeneratedColSpec` 约束资格（`allowed_in_constraint`） |
| **`get_table_api`** | `matrix`、`engine` | `ResultMatrix` 表头/行存储（`(nRow + 1) * nColumn` 扁平化单元格）以及 `sqlite3_get_table` / `sqlite3_free_table` 元数校验 |
| **`having_clause_api`** | `reference`、`rule` | `ExprRefKind` 分类以及拒绝裸列与无 GROUP BY 非聚合 HAVING 子句的 `HavingClauseVerdict`（`classify`） |
| **`hot_journal_detector`** | `signal`、`verdict` | `HotJournalSignal` 探测以及五态 `HotJournalVerdict`（`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`）重放决策 |
| **`identifier_quote_api`** | `style`、`classify` | `QuoteStyle`（SQL-92 `"..."`、MSSQL `[...]`、MySQL `` `...` ``）转义规则、分隔符 `classify`，以及 `bare_is_valid` 标识符语法 |
| **`index_key_sort_api`** | `nulls_policy`、`key_column` | `NullsPolicy`（`NULLS FIRST`/`LAST`/`DEFAULT`）ASC/DESC 解析、`compare_null_vs_val`，以及 `KeyColumn` 排序/排序规则构建器 |
| **`index_variants`** | `kind`、`descriptor`、`estimator` | `IndexKind`（`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`）、`IndexDescriptor` 覆盖度/格式化，以及 `CostAdjustment` 规划器排序 |
| **`initialize`** | `phase`、`engine` | `InitPhase`（`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`）以及幂等 `InitEngine` / `drive_full` 子系统启动 |
| **`integer_overflow_api`** | `policy`、`arithmetic` | `OverflowPolicy`（`OpPromoteReal`/`OpWrap`/`OpError`）默认策略与精确 `Int64` `add`/`sub`/`mul`/`div`/`neg` 溢出探测（含 `INT64_MIN`） |
| **`integrity_walker_api`** | `finding`、`walker` | 八变体 `FindingKind` 结构/逻辑严重级别排序以及 `WalkerIntegrityReport` `PRAGMA integrity_check` 结果行累积 |
| **`interrupt`** | `token`、`engine` | `InterruptReason`/`InterruptToken` 状态机（`ItArmed` → `ItFiring` → `ItServed`）、`sqlite3_interrupt`/`is_interrupted` 以及 `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`、`engine` | 单调纳秒级 `Deadline`（`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`）与一次性触发的 `DeadlineEngine` 节拍驱动器 |
| **`io_methods`** | `method_set`、`version` | `sqlite3_io_methods` v1/v2/v3 能力集（`supports_wal`、`supports_mmap`）与 `IoMethodsVersion` 一致性校验 |
| **`iter`** | `outcome`、`cursor`、`collect` | `RawStepOutcome`（`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`）、`StmtCursor` 终态守卫以及 `step_once`/`collect_all` 驱动器 |
| **`journal_header_api`** | `constants`、`header` | 28 字节回滚日志头魔数（`0xD9D505F920A163D7`）、2 的幂扇区/页大小校验以及 `0xFFFFFFFF` 未知长度哨兵值 |
| **`json1_fn_taxonomy`** | `kind`、`entry` | 五类 `JsonFnKind` 纯度/输出分类与包含固定/可变参数元数检查的 16 函数 SQLite JSON1 `FnEntry` 注册表 |
| **`json_each_api`** | `mode`、`row_shape` | `WalkMode`（`json_each` 对比递归 `json_tree`）、`JsonTypeName` 容器/标量谓词以及 8 列 `WalkRow` 元数据 |
| **`json_path_api`** | `segment`、`path` | `PathSegment`（`$`、`.key`、`[n]`、`[#-n]`、`.**`）与 `JsonPath` 良构性校验、通配符检测以及具体路径门控 |
| **`json_subtype`** | `tag`、`dispatch` | `'J'`（`0x4A`）子类型标签、`JsonbKind` 4 位半字节（`0x0..0xF`）以及 `FunctionFlags` 子类型传播/剥离规则 |
| **`jsonb_binary_format`** | `element`、`header` | 13 变体 `JsonbElementType` 半字节分类体系以及带空载荷检查的 1 字节内联 / 1-2-4-8 字节扩展 JSONB `Header` 编解码器 |
| **`keyword_api`** | `table`、`engine` | 稳定的大写 SQLite 关键字表（`keywords`、`keyword_count`）与不区分大小写且长度有界的 `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`、`entry` | `KeywordClass`（`KcFullReserved`/`KcContextReserved`/`KcFallback`）、文法位置可用性以及不区分大小写的 `find` |
| **`limits_api`** | `category`、`budget` | 全部 12 项 `SQLITE_LIMIT_*` 类别、`default_hard_max` 上限以及按连接的 `LimitBudget.sqlite3_limit` 查询/下调/钳制语义 |
| **`lookaside_allocator_api`** | `config`、`stats` | `LookasideConfig`（默认 120 KB、双尺寸模式、槽位适配检查）与 `LookasideStats` 命中率、耗尽与峰值追踪 |
| **`malloc_fault_injection`** | `schedule`、`engine` | 确定性 ENOMEM 测试调度（`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`）与 `FaultEngine.tick` 故障计数器 |
| **`master_btree_meta`** | `meta`、`row` | 数据库头 `MetaSlot` 索引（`0..7`、`15`）、`WITHOUT ROWID` 模式格式检查以及 `sqlite_schema` `SchemaRow` / 自动索引谓词 |
| **`math_fn_package`** | `kind`、`registry` | 七个 SQLite 数学函数分组（`MathKind`）与支持可变参数 `log` 元数查找的 30 项 `MathEntry` 注册表 |
| **`mem_methods`** | `vtable`、`stats`、`engine` | `sqlite3_mem_methods` 可用性检查（`is_viable`/`missing_methods`）、`MemMethodStats` 记账统计以及 8 字节 `default_roundup` |
| **`memdb_vfs_api`** | `policy`、`uri` | `MemdbPolicy` 最大大小/不可变上限（`fits`、`set_max_bytes`）与 `MemdbOpenSpec` `:memory:` / `file:/memdb` URI 缓存模式解析 |
| **`mmap_region_api`** | `policy`、`region` | `MmapPolicy` `SQLITE_MAX_MMAP_SIZE` 上限钳制与 `MmapRegion` 偏移/范围包含及重叠几何检查 |
| **`mutex`** | `kind`、`state`、`methods` | 十一种 `MutexClass` SQLite 代码、`MutexState` 快速与递归所有权规则，以及 `MutexMethods`（`NoopMethods`/`TrackingMethods`） |
| **`mutex_assertions`** | `mode`、`engine` | `BuildMode`（`BmDebug`/`BmRelease`）与 `MutexAssertEngine` 的 `sqlite3_mutex_held` / `sqlite3_mutex_notheld` 调试检查对比发布模式空操作 |
| **`next_stmt`** | `stmt_list`、`engine` | 按插入顺序维护的 `StmtList` 活跃语句注册表与 `sqlite3_next_stmt` / `walk_all` 连接语句遍历 |
| **`omit_join_ordering`** | `reason`、`lattice` | 七种重排屏障 `Reason` 变体（`CROSS JOIN`、外连接、物化 CTE）与位图格 `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`、`target`、`result` | `SQLITE_OPEN_*` `OpenV2Flags` 校验、`OpenTarget`（`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`）解析与 `OpenResult` 结果封装 |
| **`os_init_api`** | `phase`、`engine` | `OsPhase`（`OsFresh`/`OsInitialised`/`OsTornDown`）与 `OsInitEngine` 幂等 `sqlite3_os_init` / `sqlite3_os_end` 调用追踪 |
| **`overflow_page_api`** | `layout`、`chain` | 4 字节溢出页头几何（`usable_payload`、`max_local`/`min_local`、`inline_bytes_for_overflow`）与 `OverflowCursor` 页数计算 |
| **`page_struct`** | `extra`、`page` | `SQLITE_CONFIG_PCACHE_HDRSZ` 8 字节 `round_up` 对齐（`ExtraSlot`）与 `PcachePage` 分配/额外槽位谓词 |
| **`pager_state_machine`** | `state`、`transition` | 七种 `PagerState` 锁/读/写不变量与 `PagerEvent` `step` 状态迁移（`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`） |
| **`partial_index_api`** | `spec`、`applicability` | `PartialIndexSpec` 谓词/元数元数据与三值 `Applicability`（`AppUsable`/`AppUnusable`/`AppInconclusive`）分类 |
| **`pcache_api`** | `page_slot`、`cache`、`engine` | `PageSlot` 固定/脏页/可驱逐标志、LRU `PCache` 驱逐/截断与 `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` 门面接口 |
| **`pcache_dirty_list`** | `state`、`list` | 四态 `DirtyState`（`clean`/`dirty`/`writing`/`pinned`）与 MRU/LRU `DirtyList` `touch`、`first_evictable` 及刷盘计数 |
| **`pcache_methods`** | `flags`、`vtable`、`engine` | `CreateFlags`/`FetchDemand`（`0`/`1`/`2`）、`sqlite3_pcache_methods2` `PcacheMethodSet` 可用性与 `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`、`names` | 五种 `PragmaCategory` 可变性分类与规范 SQLite PRAGMA 表（`all_pragmas`、不区分大小写的 `find`） |
| **`prefix_like_opt`** | `pattern`、`range` | `LIKE`/`GLOB` 字面量前缀提取（`extract_prefix`、`is_pure_literal`）与半开 `[lo, hi)` `PrefixRange` 规划器扫描边界 |
| **`prepare`** | `flags`、`request`、`result` | `SQLITE_PREPARE_*` v3 标志（`PERSISTENT`/`NORMALIZE`/`NO_VTAB`）、`PrepareApiVersion` 请求与 `PrepareResult` 状态辅助函数 |
| **`preupdate_api`** | `context`、`value_view` | `PreupdateOp`（`INSERT`/`DELETE`/`UPDATE`）、`PreupdateContext` rowid/列追踪与 `ValueView`（`old`/`new`）访问守卫 |
| **`printf_api`** | `conv`、`builder`、`engine` | SQLite `printf` 转换说明符（`%q`/`%Q`/`%w`/`%z`）、有界 `PrintfBuilder` 格式化与 `PrintfEngine` 计数器 |
| **`prng`** | `seed`、`arc4`、`engine` | `PrngSeed` 初始化、确定性 `Arc4State` 密钥流生成器与带 `reset_prng` 的 `PrngEngine` 字节/int64 抽取 |
| **`progress`** | `handler`、`tick`、`engine` | `ProgressHandler` N-操作码间隔、`ProgressTick` 中断决策与 `ProgressEngine` VM 操作码回调记账 |
| **`pushdown_filter_api`** | `target`、`eligibility` | `PushdownTarget` 子查询/视图类型与拦截 `LIMIT`、窗口函数或 `DISTINCT` 的 `PushdownEligibility` 规划器规则 |
| **`query_flattening_rule`** | `rule`、`context` | 21 条规则的 `FlatteningRule` 目录与控制子查询扁平化至外层查询的 `FlattenContext` 前置条件 |
| **`query_invariant_hoist`** | `dependency`、`plan` | `ExprDependency`（`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`）与 `HoistPlan` 循环不变量提升决策 |
| **`randomness_api`** | `request`、`engine` | `RandomRequest`（`zero`/`negative`/`positive` 空操作检查）与 `RandomnessEngine` `drive` 重新播种/填充记账 |
| **`rebaser`** | `config`、`handle`、`outcome` | `PriorRebase` 变更组载荷配置、`Rebaser` 配置/记录/释放生命周期与 `RebaseOutcome` 状态码 |
| **`recursive_cte_queue`** | `mode`、`queue` | BFS/DFS `TraversalMode` 属性与面向递归 CTE 的 `WorkQueue` 入队/出队/查看/高水位记账 |
| **`release_memory_global`** | `request`、`engine` | `ReleaseRequest` 字节预算检查与 `ReleaseMemoryEngine` `sqlite3_release_memory` 可回收内存池记账 |
| **`result_api`** | `error`、`payload`、`engine` | `ResultError`（`SQLITE_NOMEM`/`SQLITE_TOOBIG`）、`ResultPayload` 标量/blob/zeroblob 类型与 `ResultEngine` 子类型/覆写槽位 |
| **`returning_clause_api`** | `spec`、`row`、`engine` | `ReturningSpec` `*`/列/rowid/表达式投影、`ReturningRow` 单元格与 `ReturningEngine` 元数校验行发射 |
| **`row_value_api`** | `shape`、`compare` | `RowShape` 标量/元组元数匹配、`CmpOp` 空值安全/排序运算符与三值 `Tri`（`TRUE`/`FALSE`/`UNKNOWN`）逻辑 |
| **`rowid_api`** | `kind`、`policy` | `RowidKind`（`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`）能力与单调/重扫描 `scheme_for` 分配策略 |
| **`rtree_geom`** | `verdict`、`registration` | `RtreeVerdict`（`outside`/`partial`/`inside`）剪枝谓词与按 `(name, kind)` 去重的 `GeomRegistry` 回调注册表 |
| **`rtree_index_info`** | `bbox`、`node` | N 维 `RtreeBBox` 良构性/相交/范围几何计算与 R-tree 节点扇出/欠满/过满页阈值 |
| **`savepoint_ops_api`** | `op`、`stack` | `SavepointOp`（`BEGIN`/`RELEASE`/`ROLLBACK_TO`）谓词与 `SavepointStack` 嵌套回退语义 |
| **`scanstatus_v2`** | `flags`、`fetch`、`reset` | `SQLITE_SCANSTAT_*` 字段分类、`FetchRequest`/`ScanValue` 值形态匹配与 `ResetEngine` 计数器重置 |
| **`schema_migration_state`** | `phase`、`session` | 七阶段 `Phase`（`init`..`done`/`failed`）锁/状态迁移规则与 `MigrationSession` 行/索引进度追踪 |
| **`schema_version_api`** | `counters`、`engine` | `HeaderCounters`（`schema_version`/`user_version`/`application_id`）、已知应用 ID 与只读/可写 `VersionEngine` |
| **`session_api`** | `handle`、`op`、`outcome` | `SessionHandle` 表附加、12 种 `SessionOp` 产生器/修改器与规范化 `SessionOutcome` 状态辅助函数 |
| **`session_attach_api`** | `mode`、`session` | `AttachMode`（`all`/`specific`/`filter`）、rowid/虚拟表适用性与 `SessionAttach` 记录规则 |
| **`shadow_vtab_meta_api`** | `fts5_family`、`rtree_family` | FTS5（`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`）与 R-tree（`_node`/`_rowid`/`_parent`）影子表命名 |
| **`shutdown`** | `subsystem`、`phase`、`engine` | 五子系统 `init_order`/`shutdown_order` 拆解、`ShutdownPhase` 追踪与 `ShutdownEngine` 微步骤 |
| **`sleep_api`** | `request`、`engine` | `SleepRequest` 空操作/纳秒换算与 `SleepEngine` `sqlite3_sleep` 下限钳位记账 |
| **`snapshot_api`** | `handle`、`op`、`result` | WAL 水位 `SnapshotHandle` 排序/释放、6 种 `SnapshotOp` 谓词与 `SnapshotOrder`/`SnapshotResult` 状态码 |
| **`snapshot_isolation_api`** | `handle`、`level` | WAL 代际/cookie `SnapshotIsolationHandle` 比较与 `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` 规则 |
| **`soft_heap`** | `limit`、`pressure`、`engine` | `SoftHeapLimit` 高水位追踪、`PressureCallback` 事件与 `SoftHeapEngine` 回收/硬限制准入 |
| **`sorter_api`** | `state`、`pma`、`engine` | 四态 `SorterState`、`PmaRun` 溢出归并段描述符与 `SorterEngine` 自动溢出/归并/排空驱动 |
| **`sqlar_api`** | `compress`、`entry` | `CompressionDecision`（`too-small`/`store`/`compress`）阈值逻辑与 `SqlarEntry` 文件/目录/压缩比辅助函数 |
| **`stmt_aggregate_api`** | `callback`、`lifecycle` | 普通与窗口 `CallbackSlot`（`xStep`/`xFinal`/`xValue`/`xInverse`）规则及 `AggState` 活跃窗口记账 |
| **`stmt_introspect`** | `counter`、`flags`、`sql_view` | `SQLITE_STMTSTATUS_*` `StmtCounters`、`busy`/`readonly`/`explain` 标志与 `SqlView` 原始/展开/规范化 SQL |
| **`stmt_param_mapping`** | `form`、`mapping` | `?`/`?NNN`/`:name`/`@name`/`$name` `StmtParamForm` 分类与基于 1 起始的 `Mapping` 槽位分配/解析 |
| **`strcmp_api`** | `compare`、`glob`、`like` | 迭代式 `sqlite3_stricmp`、有界 `sqlite3_strnicmp`、区分大小写的 `sqlite3_strglob` 与带转义的 `sqlite3_strlike` |
| **`subjournal_api`** | `mark`、`record` | `SubjMark` 保存点回滚/截断点与 `SubjRecord` 磁盘记录长度（`4 + page_size`）及字节偏移量 |
| **`subprograms`** | `program`、`recursion`、`registry` | 触发器/CTE `SubProgram` 元数据、`RecursionGuard` 深度/环路限制与 `SubProgramRegistry` 表失效机制 |
| **`table_metadata`** | `column_info`、`query` | `ColumnInfo` 一致性与 SQLite `affinity_hint` 规则，以及 `TableColumnQuery`/`QueryOutcome` 查询包装器 |
| **`temp_path`** | `slot`、`engine` | `PathSlot` 初始化前冻结守卫与双槽 `TempPathEngine`（`sqlite3_temp_directory` / `sqlite3_data_directory`） |
| **`test_control`** | `opcode`、`engine` | 29 变体 `TestCtrlOp`（`SQLITE_TESTCTRL_*`）生产安全谓词与 `TestControlEngine` 调用追踪 |
| **`testing`** | `coverage`、`differential`、`dst`、`fuzz`、`test_vectors` | 分层 `CoverageReport`、`DiffResult` 对比模式、`StepClock`/`DstLedger`、`PropertyMutator` 模糊测试器与字节向量 |
| **`threadsafe`** | `mode`、`engine` | `TsMode`（`single-thread`/`multi-thread`/`serialized`）编解码与仅限降级的 `ThreadsafeEngine` 策略 |
| **`token_kind_api`** | `kind`、`properties` | 13 类 SQL `TokenClass` 分类（`meaningful`/`literal`/`comment`）与 `TokenSpan` 字节范围辅助函数 |
| **`tokenizer_interface_api`** | `method`、`token` | FTS5 `TokenizerMethod`（`xCreate`/`xDelete`/`xTokenize`）、`xTokenize` 模式标志与 `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`、`payload`、`handler` | `SqliteTraceEvent`/`TraceMask` 构建器、类型化 `TracePayload` 记录与 `TraceHandler`（`counting`/`silent`） |
| **`trace_v1_legacy`** | `kind`、`engine` | 已废弃的 `sqlite3_trace`/`sqlite3_profile` `LegacyHookKind` 与 `LegacyTraceEngine` 槽位分派 |
| **`trace_v2_api`** | `mask`、`callback`、`engine` | `SQLITE_TRACE_*` `TraceEventMask`、`CallbackSpec` 空值检查与 `TraceEngine` 已投递/已丢弃事件记账 |
| **`trigger_action_api`** | `timing`、`event`、`spec` | `BEFORE`/`AFTER`/`INSTEAD OF` `TriggerTiming`、`TriggerEvent` `OLD`/`NEW` 可见性与 `TriggerSpec` 构建器 |
| **`two_phase_commit_api`** | `phase`、`coordinator` | 七阶段 `TpcPhase` 恢复规则与多库 `TpcCoordinator` 提交/子日志/主日志解链 |
| **`txn_rollback_ops`** | `mode`、`op`、`outcome` | `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` `BeginMode`、`TxnOp`（`BEGIN`/`COMMIT`/`ROLLBACK`）与 `TxnOutcome` 状态码 |
| **`unique_constraint_api`** | `kind`、`fk_action`、`constraint` | `PRIMARY KEY`/`UNIQUE` 规则、五种 `UniqueFkAction` 引用动作与 `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`、`decision` | `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` `LockStyle` 属性与 `FsCapabilities` 锁风格解析器 |
| **`unlock_notify`** | `request`、`engine` | `RegistrationRequest` 注册/取消与 `UnlockNotifyEngine` 环路检测死锁拒绝（`SQLITE_LOCKED`） |
| **`update_from_api`** | `source`、`spec` | `UPDATE ... FROM` `SourceKind`（`table`/`subquery`/`cte`/`vtab`）与 `UpdateFromSpec` 自连接良构性检查 |
| **`upsert_api`** | `action`、`target`、`clause` | `UpsertAction`（`DO NOTHING`/`DO UPDATE`）、`ConflictTarget` 部分谓词与 `UpsertClause` 构建器 |
| **`utf16_codec`** | `byte_order`、`codec` | `ByteOrder`（`LE`/`BE`）字节对交换、`encode_u16`/`decode_u16` 与 UTF-16 码元长度辅助函数 |
| **`vacuum_into_api`** | `mode`、`spec` | `VacuumMode`（`in_place`/`into`）锁/并发规则与 `VacuumSpec` 附加数据库/目标校验 |
| **`value_api`** | `datatype`、`value`、`engine` | `Datatype`（`INTEGER`..`NULL`）、`SqliteApiValue` 标志（`frombind`/`nochange`/`subtype`）与 `sqlite3_value_*` 访问器 |
| **`value_dup_api`** | `handle`、`registry` | `DupHandle` 生命周期追踪与 `DupRegistry` `sqlite3_value_dup`/`sqlite3_value_free` 双重释放检查 |
| **`vdbe_register_model`** | `kind`、`flags`、`cell` | `MemKind` SQL 类型码、互斥的 `MEM_*` 所有权位图与 `MemCell` 重置/一致性守卫 |
| **`verify`** | `btree_invariants`、`file_format_invariants`、`sql_semantics`、`vdbe_register_consistency`、`wal_invariants` | B 树排序/填充、SQLite 文件头布局、连接/聚合语义、VDBE 标签格与 WAL 恢复的纯结构不变量 |
| **`version_api`** | `identity`、`compile_option`、`engine` | `LibVersion` 数值/文本格式化、大小写不敏感的 `OptionRegistry` 与 `sqlite3_libversion`/`compileoption_*` 外观接口 |
| **`vfs_api`** | `entry`、`registry` | `VfsEntry` 查找匹配与 `VfsApiRegistry` `register`/`find`/`unregister` 默认 VFS 提升 |
| **`vfs_xshm_methods`** | `method`、`lock_op` | `ShmMethod`（`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`）、32 KiB 区域与 8 槽 `SQLITE_SHM_*` 锁校验 |
| **`view_variants_api`** | `scope`、`spec` | `ViewScope`（`main`/`temp`/`attached`）持久化规则与 `ViewSpec` 列别名/IF NOT EXISTS 规范 |
| **`virtual_column_api`** | `kind`、`spec` | `VtabColumnKind`（`normal`/`hidden`/`generated_virtual`/`generated_stored`）与 `VtabColumnSpec` `SELECT *`/PK 资格判定 |
| **`vtab_collation`** | `lookup`、`engine` | `CollationTable` 按约束查找与 `sqlite3_vtab_collation` / `BINARY` 回退访问器 |
| **`vtab_in`** | `mode`、`registry` | `RequestMode`（由 `bHandle` 推导的 `query`/`commit`/`revert`）与 `VtabInRegistry` `sqlite3_vtab_in` 分派状态 |
| **`vtab_module`** | `method_set`、`version` | `VtabModuleMethodSet` 必需槽位有效性、同名虚拟表检测与 `iVersion` 1–4 一致性检查 |
| **`wal2_mode_api`** | `slot`、`engine` | 双槽 `WalSlot`（`wal-0`/`wal-1`）角色与 `Wal2Engine` 单写入者轮转及检查点推进 |
| **`wal_frame_layout`** | `constants`、`file_header`、`frame_header` | WAL 32B/24B 头部大小、LE/BE 魔数、2 的幂次页大小、提交帧检查与盐值匹配 |
| **`walblock`** | `mode`、`result`、`engine` | `SQLITE_CHECKPOINT_*`（`passive`/`full`/`restart`/`truncate`）、`CheckpointResult` 与分步 `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`、`term`、`clause` | `TermOp` 可索引性（sargability）、游标位集 `WhereTerm` 作用域/连接等式规则与 `WhereClause` 条件项统计 |
| **`where_loop_cost_model`** | `logest`、`loop_` | 定点 `logest` 算术（`from_int`/`mul`/`div`/`add`）与 `WhereLoop` 代价/基数/支配关系选择 |
| **`win32_vfs_paths`** | `kind`、`prefix` | Win32 `PathKind`（`drive_absolute`/`unc`/`device`/…）与 `MAX_PATH`（`>260`）`\\?\` / `\\?\UNC\` 前缀决策 |
| **`window_partition_api`** | `boundary`、`runner` | `BoundaryVerdict`（`first`/`continue`/`boundary`）分区键比较与 `WindowRunner` 行/分区追踪 |
| **`xfilter_argv_api`** | `slot`、`frame` | `SlotSource`（`constraint`/`rowid`/`limit`/`offset`）与 `FilterFrame` 约束/下推良构性检查 |
| **`affinity_matrix_api`** | `affinity`、`classify` | SQLite §3.1 `MatrixAffinity`（`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`）、STRICT 规则、强制转换优先级与大小写不敏感 `classify` |
| **`alter_table_api`** | `restriction` | 面向 PK/UNIQUE/NOT NULL/FK/视图限制的 `ALTER TABLE` `Rejection` 分类体系（`classify_add_column`/`classify_drop_column`） |
| **`attach_detach_api`** | `directive`、`engine` | `AttachDirective`/`DetachDirective`、保留 `main`/`temp` 检查，以及 `AttachEngine` 模式上限与大小写不敏感查找 |
| **`authorizer_api`** | `decision`、`engine` | `Decision`（`SQLITE_OK`/`DENY`/`IGNORE`）错误码往返编解码，以及 `AuthorizerEngine` 槽位生命周期与预处理拒绝 |
| **`bind_blob_v2`** | `spec`、`engine` | `BindBlobSpec` 32 位 v1 / 64 位 v2 边界，以及 `BindBlobEngine` `sqlite3_bind_blob` 状态码（`0`/`25`/`21`/`18`）与 `bound_size` |
| **`bind_parameter_api`** | `descriptor`、`table` | `ParamKind`（`?`/`?NNN`/`:name`/`@name`/`$name`）、`spec_name`，以及从 1 开始的 `ParamTable` 计数/名称/索引查找 |
| **`bind_text_v2`** | `spec`、`engine` | `BindTextSpec` UTF-8/UTF-16 偶数字节校验，以及 `BindTextEngine` `sqlite3_bind_text` 槽位绑定与拒绝 |
| **`bind_zeroblob`** | `spec`、`engine` | `ZeroBlobSpec` v1/v2 范围校验、负值 v1 空 blob 钳位，以及受 `LimitBudget` 约束的 `ZeroBlobBindEngine` |
| **`bitvec_api`** | `node`、`bitvec` | 512 字节/4096 位 `NodeKind`（`leaf`/`hash`/`internal`）阈值，以及 `Bitvec` 密度与 126 元素提升 |
| **`bitvec_test_api`** | `bitvec`、`harness` | 按字节取整的 `PagerBitmap`（`get`/`set`/`clear`/`reset`）与 `TestOp` 重复/未命中/基数测试工具 |
| **`btree_cell_parse_api`** | `cell_kind`、`parsed` | `CellKind`（`0x0D`/`0x05`/`0x0A`/`0x02`）谓词，以及 `ParsedCell` 溢出与结构不变量检查 |
| **`changeset_apply_policy`** | `flags`、`policy` | `SQLITE_CHANGESETAPPLY_*` 标志（`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`）、`ChangesetDisposition` 与 `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`、`row_op` | `ConflictReason`（1–5）、`Disposition`（`OMIT`/`REPLACE`/`ABORT`）与 `RowOp`（`INSERT`/`UPDATE`/`DELETE`）线编码 |
| **`checkpoint_frame_range`** | `range`、`session` | 闭区间从 1 开始的 `FrameRange` 消费，以及 `CkptSession` 状态转移、积压量与进度比 |
| **`cksm_file`** | `status`、`engine` | `CksmStatus`（`not-checked`/`verified`/`corrupted`），以及 `CksmEngine` 保留字节与 `SQLITE_FCNTL_CKSM_FILE` 校验趟 |
| **`client_data`** | `registry` | `ClientDataRegistry` 按连接具名句柄槽位（`sqlite3_get_clientdata`/`sqlite3_set_clientdata`）、`clear` 与 `close` |
| **`collation_policy_api`** | `policy`、`compare` | `CollationPolicy`（`BINARY`/`NOCASE`/`RTRIM`）规则，以及带 ASCII 大小写折叠与尾部空格裁剪的字节级 `compare` |
| **`column_origin`** | `info`、`engine` | `ColumnOriginInfo` 派生表达式检查，以及 `ColumnOriginTable` `sqlite3_column_{database,table,origin,decltype}` 访问器 |
| **`column_text16`** | `view`、`engine` | `U16ColumnView` LE/BE 字节与码元计数，以及 `Text16Row` `sqlite3_column_text16`/`sqlite3_column_bytes16` 访问器 |
| **`commit_phasetwo`** | `phase`、`engine` | `CommitPhase` 状态机，以及 `CommitEngine` 两阶段提交（`SQLITE_FCNTL_COMMIT_PHASETWO = 22`）、回滚与重置 |
| **`compile_option_detail`** | `category`、`flags` | `OptionCategory`（`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`）与大小写不敏感的 `SQLITE_*` 标志查找 |
| **`create_table_default_cols`** | `implicit`、`infer` | 隐式 `rowid`/`_rowid_`/`oid` 别名规则，以及 `CREATE TABLE ... AS SELECT` 列推断与 `_N` 消歧 |
| **`cross_db_ref_api`** | `reference`、`resolver` | `CrossDbTableRef` 限定名/保留模式检查与 `SchemaRegistry` 按 `main → temp → attached` 顺序解析 |
| **`csv_vtab_api`** | `options`、`schema` | `CsvVtabOptions`（`DsFilename`/`DsInline`、表头/分隔符/引号选项）与 `infer_schema` `CREATE TABLE x(c0 TEXT, ...)` 推断 |
| **`cursor_hint_codes`** | `flag`、`hint` | `BTREE_*` 位掩码标志（`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`）与 `CursorHint`（`RANGE`/`FLAGS`）编码 |
| **`database_file_object`** | `handle`、`registry` | `FileObjectHandle` 空值/指针检查与 `FileObjectRegistry` 按模式查找 `sqlite3_database_file_object` |
| **`db_handle`** | `handle`、`engine` | `DbHandle` `main`/`temp`/附加模式元数据与 `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` 访问器 |
| **`db_release_memory_api`** | `lookaside`、`engine` | `Lookaside` 固定分片分配/排空与 `DbReleaseEngine` `sqlite3_db_release_memory` lookaside 与页缓存回收 |
| **`dbpage_vtab_api`** | `row`、`write_guard` | `DbPageRow` 第 1 页/NULL 检查与 `WriteGuard` 只读、第 1 页 `writable_schema` 及活跃事务写入判定 |
| **`declare_vtab_api`** | `declaration`、`engine` | `DeclarationText` `CREATE` 结构检查与 `DeclareVtabEngine` `sqlite3_declare_vtab` 接受/拒绝缓存 |
| **`default_value_api`** | `current_marker`、`form` | `CurrentMarker`（`CURRENT_DATE`/`TIME`/`TIMESTAMP`）长度与 `DefaultForm` 字面量及 `ADD COLUMN` 表达式规则 |
| **`deferred_fk_api`** | `constraint_mode`、`violation_set` | `FkMode`（`IMMEDIATE`/可延迟）语句级与提交级检查时机，以及 `ViolationSet` 待处理/已解决提交安全性 |
| **`destructor_api`** | `kind`、`engine` | `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` `BindDestructorKind` 往返编解码与 `DestructorEngine` 调用计数 |
| **`double_quoted_string_api`** | `context`、`resolver` | `DqsConfig`（`defensive`/`legacy`/`permissive`）与 `resolve` 标识符及遗留字符串回退（拒绝 `PRAGMA`） |
| **`drop_modules`** | `keep_list`、`plan` | `KeepList` 去重、`recommended_safe_keep` 以及 `DropPlan` `build_plan` 保留/移除划分 |
| **`eqp_node_emitter`** | `node`、`render` | `EqpNode`/`EqpTree` 环路安全深度与子节点查询，以及带 `\|--` 缩进的 `render_line`/`render_all` |
| **`exec_row_callback`** | `row`、`verdict` | `ExecCallbackRow` 元数/良构性检查，以及将非零返回值映射为 `SQLITE_ABORT`（`4`）的 `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`、`formatter` | 八列 `ExplainOpcodeRow` 构建器（`p1`–`p5`、可选注释）与竖线分隔的命令行 `format_row` |
| **`expr_const_folding`** | `level`、`classify` | 四层 `ConstLevel` 下确界格（`variable`..`compile_const`）、确定性函数上限限制与行循环外提 |
| **`expr_decorrelation`** | `position`、`eligibility` | `SubqueryPosition` 半连接/反半连接/标量形态与 `ExprDecorrelationVerdict` `classify` 去相关资格判定 |
| **`expr_index_api`** | `expr_key`、`spec` | `ExprKey`（`column`/`expression`）标记与 `ExprIndexSpec` 普通、混合及纯表达式索引分类 |
| **`expr_precedence_api`** | `op`、`level` | 32 种运算符 `ExprOp` 分类体系、11 个 SQLite 优先级层级（`1..11`）以及 `left`/`right`/`non` 结合性 |
| **`extended_codes`** | `state`、`engine` | `ExtendedCodeState` 开关与 `sqlite3_extended_result_codes`/`project_code` 主 8 位掩码或完整错误码透传 |

#### VFS 标志与 `a..c` 单文件目录 {#vfs-flags-and-a-c-catalogues}

| 分组 | 涵盖目录 | 接口范围 |
| --- | --- | --- |
| **L0 VFS 标志** | `access_flags`、`iocap_flags`、`lock_modes`、`shm_flags`、`sync_flags` | `SQLITE_ACCESS_*`、`SQLITE_IOCAP_*` 原子写大小分类、`SQLITE_LOCK_*` §7.4 状态转移、8 槽 `SQLITE_SHM_*` / 32 KiB 向上取整以及 `SQLITE_SYNC_*` 位掩码 |
| **聚合、绑定与布隆过滤器** | `aggregate_context_api`、`aggregate_window_fn_api`、`autoincrement_register_api`、`backup_attach_api`、`bind_clear_api`、`bind_parameter_count_api`、`bind_parameter_index_api`、`bind_parameter_name_api`、`bind_pointer_destructor_api`、`bloom_filter_api`、`clear_bindings_api` | `sqlite3_aggregate_context` 槽位、`xStep`/`xFinal`/`xValue`/`xInverse` 钩子、单调 `AUTOINCREMENT`、备份句柄校验、参数计数/索引/名称/指针析构器/清除 API 以及布隆过滤器误报率（FPR）启发式 |
| **B-tree 平衡、查找操作与忙重试退避** | `btree_balance_invariant`、`btree_balance_strategy`、`btree_seek_op_codes`、`busy_retry_policy`、`carray_vtab_api` | 7 项 B-tree 不变量、`balance_quick`/`deeper`/`nonroot` 策略选择、`EQ`/`GE`/`LE`/`GT`/`LT` 查找反转、12 步忙重试调度表以及 `carray()` 虚拟表过滤器 |
| **PRAGMA 门控与容量设置** | `application_id_pragma`、`auto_vacuum_pragma`、`automatic_index_pragma`、`cache_size_pragma`、`case_sensitive_like_pragma`、`cell_size_check_pragma`、`compile_options_pragma` | 偏移 68 处的大端序 `application_id`、`auto_vacuum` 空库规则、`automatic_index` 规划器门控、`-2000` KiB / 页数 `cache_size`、ASCII `LIKE` 大小写折叠、`cell_size_check` `SQLITE_CORRUPT` 以及 `compile_options` 可用性 |
| **SQL 表达式、列访问与冲突动作** | `between_op_api`、`case_when_api`、`char_fn_api`、`check_tri_valued_api`、`column_count_api`、`column_decltype_api`、`column_origin_name_api`、`column_type_api`、`compound_select_api`、`concat_ws_fn`、`conflict_clause_api` | 三值 `BETWEEN`/`CHECK`（`275`）、`CASE` 形态、`char`/`unicode`/`hex`/`unhex`、列计数/声明类型/来源/类型强制转换、`UNION`/`INTERSECT`/`EXCEPT`、`concat_ws` 跳过 NULL 以及 `ON CONFLICT` 动作 |

#### `d..j` 单文件目录 {#d-j-single-file-catalogues}

| 分组 | 涵盖目录 | 接口范围 |
| --- | --- | --- |
| **连接自省、错误与内存释放** | `data_count_api`、`db_cacheflush_api`、`db_filename_api`、`db_readonly_api`、`db_release_memory_per_conn_api`、`dbpage_writeguard_api`、`dbstatus_op_codes`、`error_offset_api`、`error_str_api`、`expanded_sql_api` | `sqlite3_data_count` 阶段、脏页 `cacheflush`、模式文件名与只读原因、按连接内存释放、`dbpage` 写守卫、13 个 `SQLITE_DBSTATUS_*` 代码、错误字节偏移量与 `errstr` 表，以及 `sql`/`expanded_sql`/`normalized_sql` 生命周期 |
| **PRAGMA 门控、日志模式与增量回收** | `data_version_pragma`、`defer_foreign_keys_pragma`、`foreign_keys_pragma`、`freelist_count_pragma`、`incremental_vacuum_api`、`journal_mode_pragma_api`、`journal_mode_transition`、`journal_size_limit_api` | `data_version` 变更检测、`foreign_keys` / `defer_foreign_keys` 提交门控、`freelist_count` 碎片化与回收建议、`incremental_vacuum(N)` 步进守卫、六种 `journal_mode` 配置、排他锁迁移规划以及 `journal_size_limit` 截断 |
| **DDL/DML、外键、视图与冲突动词** | `declared_type_parser_api`、`drop_modules_keepset_api`、`drop_view_api`、`fk_trigger_interaction`、`fkey_check_api`、`insert_on_conflict_api` | 带超过 19 位饱和处理的 `(N, M)` 声明类型解析器、`sqlite3_drop_modules` 保留集、`DROP VIEW [IF EXISTS]` 检查、7 阶段触发器/外键写入顺序、`PRAGMA foreign_key_check` 结果行以及 `INSERT OR` 冲突动词（`1..5`） |
| **表达式、规划器提示、字面量与标识符哈希** | `date_modifier_grammar`、`expr_affinity_resolver`、`expr_collation_carry`、`expr_in_subquery_api`、`float_literal_guard`、`hash_api`、`index_hint_api`、`index_scan_hint_api` | 日期时间单位/修饰符、§4.2 表达式亲和性与 `COLLATE` 优先级、`IN` 子查询物化策略、REAL 与 INTEGER 字面量分类、大小写不敏感 `HashTable`、`INDEXED BY`/`NOT INDEXED` 提示以及扫描提示位掩码 |
| **SQL 函数、JSON 聚合、FTS5 与虚拟表** | `format_fn`、`fts5_auxiliary_api`、`fts5_offsets_fn_api`、`generate_series_vtab`、`glob_pattern_api`、`iif_three_arg_fn`、`json_group_array_fn`、`json_group_object_fn` | `printf`/`format` `%q`/`%Q` 说明符、13 个 FTS5 辅助回调与 `offsets()` 命中渲染、`generate_series` 默认值/方向、`LIKE`/`GLOB` 前缀范围归约、三值 `iif()` 以及 `'J'` 子类型 `json_group_array`/`json_group_object` 累加器 |

#### `j..r` 单文件目录 {#j-r-single-file-catalogues}

| 分组 | 涵盖目录 | 接口范围 |
| --- | --- | --- |
| **JSON1、关键字、SQL 运算符与 NULL/数值辅助函数** | `json_patch_merge_api`、`json_tree_vtab_api`、`keyword_check_api`、`like_escape_clause_api`、`limit_clause_validator`、`null_op_api`、`null_safe_compare_op_api`、`nullif_coalesce_api`、`numeric_affinity_coerce_api`、`numeric_literal_parser_api` | RFC 7396 JSON 合并补丁规则、`json_each`/`json_tree` 8 列遍历器、147 个 SQLite 关键字、`LIKE ESCAPE` 校验、`LIMIT`/`OFFSET` 溢出守卫、`IS`/`IS DISTINCT FROM`、`NULLIF`/`COALESCE`/`IFNULL`、NUMERIC 亲和性强制转换，以及十进制/`0x`/`0b`/科学计数法字面量解析 |
| **排序规则、排序、字节长度与 PRNG 内置函数** | `nocase_ascii_fold`、`nocase_icu_compat_api`、`octet_length_fn`、`order_by_term_api`、`random_bytes_stream_api`、`random_vtab_api` | ASCII `NOCASE` 大小写折叠与 ICU 策略划分、`octet_length()` 序列化宽度（含 `Int64.MIN`）、`ORDER BY` `NULLS FIRST`/`LAST` 与列索引边界、`sqlite3_randomness` 自动播种/重新播种流，以及 `random()`/`randomblob(n)` 钳位 |
| **PRAGMA 门控、开关与持久性策略** | `legacy_alter_table_pragma`、`legacy_file_format_pragma`、`locking_mode_pragma`、`pragma_analysis_limit_api`、`pragma_foreign_keys_toggle`、`pragma_optimize_api`、`pragma_query_only_api`、`pragma_synchronous_mode`、`query_only_pragma`、`read_uncommitted_pragma` | `legacy_alter_table` 重命名改写、模式格式 `1..4`、`locking_mode` 无 SHM 的 WAL 与延迟切换、`analysis_limit`、延迟 `foreign_keys` 切换、`optimize` 位掩码、`query_only` `SQLITE_READONLY`（`8`）门控、`synchronous` `OFF`..`EXTRA`，以及 `read_uncommitted` WAL 规则 |
| **内存、页缓存、mmap、备份速率控制与回写** | `lookaside_two_size_api`、`mmap_size_pragma`、`online_backup_rate`、`page_cache_sizing_api`、`page_count_pragma`、`page_write_back_budget_api`、`pragma_mmap_size_api` | 拆分的大小规格 lookaside 内存池、`mmap_size` 页对齐取整与上限、`sqlite3_backup_step` 速率控制/剩余时间估算（ETA）、`-2000` KiB `cache_size` 容量计算、`page_count` 2 的幂校验（`512..65536`），以及令牌桶异步回写预算 |
| **打开/预处理标志、互斥锁、进度节拍与只读模式** | `mutex_class_api`、`open_v2_flags_api`、`prepare_tail_api`、`prepare_v3_flags_api`、`progress_handler_api`、`readonly_db_detect`、`readonly_shm_mode_api` | 14 个 `SQLITE_MUTEX_*` 类别、11 个 `SQLITE_OPEN_*` 标志与冲突校验、多语句 SQL 注释/空白尾部遍历器、`SQLITE_PREPARE_*` 固定标志、`sqlite3_progress_handler` 节拍（`SQLITE_INTERRUPT = 9`）、7 个 `SQLITE_READONLY_*` 扩展错误码，以及只读 `-shm` 回退解析 |

#### `r..z` 单文件目录 {#r-z-single-file-catalogues}

| 分组 | 涵盖目录 | 接口范围 |
| --- | --- | --- |
| **触发器、PRAGMA、持久性与临时存储/WAL 设置** | `recursive_trigger_pragma`、`schema_cookie_api`、`secure_delete_api`、`secure_delete_pragma`、`synchronous_pragma`、`temp_store_policy`、`temp_store_pragma`、`trigger_recursion_limit`、`user_version_pragma`、`vacuum_truncate_api`、`wal_autocheckpoint_pragma` | 递归触发器深度门控与 `SQLITE_TOOBIG`（`18`）、`u32` 模式 cookie 失效、`secure_delete` `OFF`/`ON`/`FAST`（`3.31.0`）、`synchronous` WAL/回滚风险、`temp_store` 解析、偏移 60 `user_version` 迁移、`VACUUM` 截断计划，以及 1000 帧 `wal_autocheckpoint` |
| **语句生命周期、scanstatus、遥测与事务状态** | `scanstatus_v2_op_codes`、`stmt_busy_api`、`stmt_expired`、`stmt_isexplain_api`、`stmt_readonly_api`、`stmt_status_op_codes`、`system_errno_api`、`total_changes64_api`、`trace_v2_payload_api`、`txn_state_api`、`update_hook_payload` | 8 个 `SQLITE_SCANSTAT_*` 与 9 个 `SQLITE_STMTSTATUS_*` 操作码、`stmt_busy`/`expired`/`isexplain`/`readonly` 探测、POSIX/Windows errno 分类、带 32 位饱和处理的 64 位变更计数器、`SQLITE_TRACE_*` 掩码、多模式 `txn_state` 升级，以及 `update_hook` 作用域 |
| **规划器、统计信息、子查询、排序器与 VDBE 子程序** | `returning_clause_shape`、`scan_direction_api`、`sorter_config_api`、`stat1_schema_api`、`stat4_sample_api`、`stat4_sample_blob`、`subquery_coroutine_api`、`subquery_materialization_api`、`truncate_optimization`、`union_all_flatten_api`、`vdbe_subprogram_api` | `RETURNING` 前/后镜像、`ASC`/`DESC` 反向扫描、K 路排序器溢出与归并趟、`sqlite_stat1`/`sqlite_stat4` 行与样本 blob、协程让出/恢复平衡、扁平化/物化/协程策略、`DELETE` 截断阻碍条件、`UNION ALL` 扁平化，以及 VDBE 子程序调用栈 |
| **值、编码、构建器、SQL 函数与 URI 参数** | `regexp_fn_api`、`result_subtype_api`、`serial_type_api`、`sqlite3_str_builder_api`、`string_agg_fn`、`text_to_int_strict_api`、`unixepoch_fn`、`uri_param_decode_api`、`utf8_validator`、`value_frombind_api`、`value_pointer_type_api` | `regexp(pat, subj)` 钩子、`'J'`/`'B'` 子类型与 `SUBTYPE_NOCHANGE`、记录序列化类型 `0..13+`、`sqlite3_str` UTF-8/`TOOBIG` 构建器、`string_agg`、严格 `Int64` 与 URI 参数解析、`unixepoch()`、RFC 3629 UTF-8 校验、`frombind` 审计标签，以及类型化 `value_pointer` 匹配 |
| **C-API 配置、授权、快照、VFS 时钟/PRNG 与 zeroblob** | `set_authorizer_codes`、`shared_cache_api`、`snapshot_get_open_api`、`soft_int_api`、`sqlite_db_config_op`、`sqlite_version_fmt`、`vfs_xcurrenttime_api`、`vfs_xrandomness_api`、`vfs_xsleep_api`、`zeroblob_fill_api` | 33 个授权器动作码、已废弃的共享缓存与软堆包装器、WAL 快照盐值比较、20 个 `SQLITE_DBCONFIG_*` 开关（`1000..1019`）、`3045002` 版本格式化、VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`，以及 `zeroblob` 物化区域 |
| **虚拟表协议、文件控制操作码与 SHM 屏障** | `vtab_constraint_ops`、`vtab_distinct_api`、`vtab_in_first_next_api`、`vtab_nochange_api`、`vtab_overload_function_api`、`vtab_rename_api`、`vtab_savepoint_methods`、`vtab_update_api`、`xfilecontrol_opcodes`、`xshm_barrier_doc` | 16 个 `SQLITE_INDEX_CONSTRAINT_*` 操作码、`DISTINCT` 模式 `0..3`、流式 `vtab_in_first`/`_next`、`vtab_nochange` 跳过判定、`xFindFunction` 重载、`xRename`、`xSavepoint`/`xRelease`/`xRollbackTo`、`xUpdate` 分类、40 个 `SQLITE_FCNTL_*` 操作码，以及 `MoSeqCst` `xShmBarrier` 内存屏障 |

## 可观测性 {#observability}

`core.database.sqlite.native.observability` 在四个模块中提供了独立的遥测原语：`metric`（`MetricObsCounter`、`MetricObsGauge`，以及带有累计计数和分位数估计的按延迟分桶 `MetricObsHistogram`）、`registry`（`MetricRegistry` 与 `register_defaults`）、`exporter`（`PrometheusExporter`、`JsonLineExporter`，以及通过 `otlp_export` 导出的 `SqliteOtlpExporter`）和 `span`（`TraceCtx`、`TracingSpan` 与 `BufferingSink`）。跨越 L0–L7 的自动 `core.tracing` span 发射与 `core.metrics` 计数器尚未接入引擎执行路径。

## 目录模块清单 {#catalogue-inventory}

除了八个执行层之外，loom 还包含一组广泛的*目录（catalogue）*模块——即对 SQLite 接口范围的纯数据与谓词定义。每个目录模块将一个知名特性（某个 pragma、某个 C-API 入口点、某个内置 SQL 函数或某个操作码家族）编码为类型化的和类型、分类器与纯辅助函数，以便规划器、VDBE 与 API 层能够直接引用它们，同时一致性测试套件也能据此固定具体的错误码与默认值。

目录模块按主题组织：

| 主题 | 代表性模块 |
|------|------------|
| **C-API 接口** | `prepare_v3_flags_api`、`bind_pointer_destructor_api`、`value_pointer_type_api`、`db_filename_api`、`db_readonly_api`、`expanded_sql_api`、`stmt_busy_api`、`stmt_isexplain_api`、`txn_state_api`、`error_offset_api`、`error_str_api`、`system_errno_api`、`total_changes64_api`、`keyword_check_api`、`progress_handler_api`、`db_cacheflush_api`、`value_frombind_api`、`result_subtype_api`、`bind_*_api`、`column_*_api`、`vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`、`synchronous_pragma`、`secure_delete_pragma`、`cache_size_pragma`、`mmap_size_pragma`、`automatic_index_pragma`、`foreign_keys_pragma`、`defer_foreign_keys_pragma`、`query_only_pragma`、`cell_size_check_pragma`、`legacy_alter_table_pragma`、`legacy_file_format_pragma`、`application_id_pragma`、`user_version_pragma`、`freelist_count_pragma`、`page_count_pragma`、`data_version_pragma`、`auto_vacuum_pragma`、`journal_mode_pragma_api`、`locking_mode_pragma`、`read_uncommitted_pragma`、`compile_options_pragma`、`wal_autocheckpoint_pragma`、`recursive_trigger_pragma`、`case_sensitive_like_pragma` |
| **SQL 运算符与内置函数** | `glob_pattern_api`、`regexp_fn_api`、`between_op_api`、`null_op_api`、`null_safe_compare_op_api`、`unixepoch_fn`、`iif_three_arg_fn`、`format_fn`、`octet_length_fn`、`concat_ws_fn`、`string_agg_fn`、`json_group_array_fn`、`json_group_object_fn`、`json_tree_vtab_api` |
| **虚拟表接口** | `carray_vtab_api`、`generate_series_vtab`、`vtab_savepoint_methods`、`vtab_in_first_next_api`、`vtab_nochange_api`、`vtab_distinct_api`、`vtab_collation`、`vtab_overload_function_api`、`vtab_rename_api`、`vtab_update_api`、`dbpage_writeguard_api` |
| **规划器与 VDBE 原语** | `subquery_materialization_api`、`union_all_flatten_api`、`aggregate_window_fn_api`、`expr_in_subquery_api`、`expr_collation_carry`、`expr_decorrelation`、`expr_const_folding`、`expr_affinity_resolver`、`where_clause_term_api`、`where_loop_cost_model`、`index_scan_hint_api`、`index_key_sort_api`、`bitvec_api`、`sorter_config_api`、`vdbe_register_model`、`vdbe_subprogram_api`、`prefix_like_opt`、`query_invariant_hoist`、`pushdown_filter_api`、`keyword_conflict_table` |
| **分页器、WAL 与 B-tree 内部机制** | `pager_state_machine`、`mmap_region_api`、`checkpoint_frame_range`、`wal_index`、`wal_frame_layout`、`wal2_mode_api`、`walblock`、`journal_header_api`、`journal_size_limit_api`、`subjournal_api`、`hot_journal_detector`、`lookaside_allocator_api`、`lookaside_two_size_api`、`freelist_api`、`overflow_page_api`、`master_btree_meta`、`btree_balance_invariant`、`btree_cell_parse_api`、`btree_seek_op_codes`、`btree_balance_strategy`、`vfs_xshm_methods`、`xshm_barrier_doc`、`xfilecontrol_opcodes`、`xfilter_argv_api`、`lock_modes`、`iocap_flags` |
| **会话、变更集与 RBU** | `session_api`、`changeset_iter`、`changegroup`、`rebaser`、`rbu`、`recover`、`changeset_op_codes`、`changeset_apply_policy`、`snapshot_api`、`snapshot_get_open_api`、`snapshot_isolation_api`、`dbpage_vtab_api` |
| **JSON1、FTS5 与 R-tree 扩展** | `json_path_api`、`json_each_api`、`json1_fn_taxonomy`、`jsonb_binary_format`、`json_patch_merge_api`、`json_subtype`、`fts5_api`、`fts5_auxiliary_api`、`fts5_ranking_api`、`fts5_offsets_fn_api`、`tokenizer_interface_api`、`rtree_index_info`、`rtree_geom`、`bloom_filter_api` |
| **编码、值与排序规则** | `serial_type_api`、`text_encoding`、`utf8_validator`、`affinity_matrix_api`、`numeric_affinity_coerce_api`、`text_to_int_strict_api`、`numeric_literal_parser_api`、`nocase_icu_compat_api`、`nocase_ascii_fold`、`collation_policy_api`、`utf16_codec` |
| **DDL 与 DML 接口** | `alter_table_api`、`compound_select_api`、`insert_on_conflict_api`、`update_from_api`、`vacuum_into_api`、`vacuum_truncate_api`、`incremental_vacuum_api`、`truncate_optimization`、`default_value_api`、`unique_constraint_api`、`partial_index_api`、`expr_index_api`、`generated_col_api`、`virtual_column_api`、`cte_api`、`recursive_cte_queue`、`upsert_api`、`returning_clause_api`、`returning_clause_shape`、`case_when_api`、`view_variants_api`、`drop_view_api`、`drop_modules_keepset_api`、`trigger_action_api`、`deferred_fk_api`、`fk_trigger_interaction`、`fkey_check_api`、`check_tri_valued_api`、`having_clause_api`、`nullif_coalesce_api`、`row_value_api`、`limit_clause_validator`、`order_by_term_api`、`window_frame_api`、`window_partition_api`、`full_outer_join_api` |
| **诊断与自省** | `dbstatus_op_codes`、`db_release_memory_per_conn_api`、`stmt_status_op_codes`、`set_authorizer_codes`、`mutex_class_api`、`scanstatus_v2_op_codes`、`scanstatus_v2`、`integrity_walker_api`、`eqp_node_emitter`、`random_vtab_api`、`random_bytes_stream_api`、`printf_api`、`sqlite3_str_builder_api`、`column_origin_name_api` |
| **附加 API 与运行时目录模块** | `sqlar_api`、`csv_vtab_api`、`client_data`、`keyword_api`、`extended_codes`、`shm_flags`、`access_flags`、`sync_flags`、`pragma_op_list`、`autovacuum_pages_api`、`cksm_file`、`interrupt_deadline`、`result_codes`、`limits_api`、`pcache_methods`、`mem_methods`、`bind_pointer`、`value_api`、`context_api`、`hooks_api` |

SQLite 字符串构建器按字节计数。如果一次追加将超出其限制，构建器会保留先前的全部内容并报告 `SQLITE_TOOBIG`。在调用 `reset` 之前，后续追加均会保留该错误。此规则同时适用于文本追加和重复单字节追加。

使用 `finish_bytes` 可接管字节列表的所有权，包括嵌入的 NUL 字节或无效 UTF-8。使用 `finish` 可读取文本结果；它会校验累积的字节，若存在无效 UTF-8 则返回 `FErr(SQLITE_MISMATCH)`。

## 逐层文件清单 {#layer-by-layer-file-inventory}

| 层级 | 核心文件 |
|------|----------|
| **L0 VFS**       | `posix_vfs.vr`、`win32_vfs.vr`、`file_vfs.vr`、`memdb_vfs.vr`、`mock_vfs.vr`、`locking.vr`、`shm.vr`、`clock.vr`、`registry.vr`、`vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`、`actor.vr`、`page_cache.vr`、`db_header.vr`、`recovery.vr`、`checkpointer.vr`、`savepoint.vr`、`snapshot.vr`、`wal_*.vr`、`journal/` |
| **L2 Record**    | `record.vr`、`varint.vr`、`affinity.vr`、`collation.vr`、`type_coercion.vr`、`strict.vr` |
| **L3 B-tree**    | `btree.vr`、`btree_ops.vr`、`cursor.vr`、`cursor_seek.vr`、`balance.vr`、`overflow.vr`、`page_layout.vr`、`record_compare.vr`、`integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`、`opcode.vr`、`program.vr`、`register.vr`、`optimizer.vr`、`cursor_table.vr`、`ssa/` |
| **L5 SQL**       | `lexer.vr`、`parser/`、`ast.vr`、`resolver.vr`、`planner.vr`、`access_planning.vr`、`plan_passes.vr`、`cost_annotated.vr`、`codegen.vr`、`compile.vr` |
| **L6 Session**   | `connection.vr`、`statement.vr`、`statement_lifecycle.vr`、`sql_value.vr`、`sqlite_schema_parser.vr`、`statement_cache.vr`、`schema_cache.vr`、`row_store.vr`、`bridge.vr` |
| **L7 API**       | `database.vr`、`transaction.vr`、`backup.vr`、`blob.vr`、`capability.vr`、`hooks.vr`、`hook_registry.vr`、`pragma_api.vr`、`typed_connection.vr` |

## 命名约定 {#naming-conventions}

目录模块作者遵循一套简洁但严格的命名规范，以保持导入图清晰并防止无意间遮蔽标准库类型：

1. **保留名称——绝不能用作目录模块中的类型名。** `Result`、`Maybe`、`List`、`Map`、`Set`、`Bytes`、`Iterator`，以及变体构造器 `Ok`、`Err`、`Some`、`None`。在目录模块中定义 `public type Result is | RNull | RText` 会悄无声息地为同时导入两者的同级模块遮蔽 `core.Result<T, E>`，导致下游报错为“Unknown variant constructor 'Ok'. Available variants: [RNull, RText]”——极易被忽略。请使用带项目前缀的名称，例如 `JournalSizeResult`、`OctetLengthResult`、`CacheflushResult`。
2. **模块名——单数形式、snake_case、不超过 24 个字符。** 当模块镜像 C-API 接口时，优先使用 `<domain>_<aspect>_api`（`prepare_v3_flags_api`、`db_release_memory_per_conn_api`）；当镜像某个特性时，使用 `<feature>_<piece>`（`json_group_array_fn`、`wal_frame_layout`）。
3. **变体——带领域前缀。** 当一个 `Mode` 枚举可能与来自同级模块的另一个 `Mode` 共存时，为其变体加上前缀：`locking_mode_pragma.Mode` 使用 `LmNormal` / `LmExclusive`，`journal_mode_pragma_api.JournalMode` 使用 `JmDelete` / `JmWal`。
4. **子模块名 `mod_`** 用于自然名称（`mod`、`module`、`iter`、`next`）与 Verum 关键字或标准库协议冲突的场景——参见 `concat_ws_fn.fn_`、`format_fn.spec_`。

每次 CI 运行都会有一项护栏检查遍历目录模块树，一旦发现任何保留名称被重新定义即判定失败。

## 构建与覆盖率 {#build-coverage}

| 范围 | 覆盖情况 |
|------|----------|
| 目录模块 / 类型化接口 | 覆盖全部 8 个引擎层的类型化目录模块均已纳入 `@test: typecheck-pass` 检查 |
| 运行时一致性测试 | 运行时冒烟检查覆盖 `l0_vfs/memdb_open_write_read.vr`、`l1_pager/page_roundtrip.vr`、`l2_record/varint_roundtrip.vr`、`l2_record/crc32_vectors.vr` 以及 `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| 针对 C-SQLite 的差分测试集 | 跨实现 SQL 测试夹具（`create+insert+select`、`transaction`、`join+aggregate`、`window+cte`），用于与参考 C-SQLite 进行对比 |
| 性能基准测试 | 宏观数据库查询基准测试套件 |
| 验证 | `@verify` 消解 B-tree 平衡与 WAL 头部不变式 |

## 构建规范 {#build-hygiene}

两项 CI 护栏强制保障最核心的不变式：

1. **命名规范。** CI 护栏会遍历 `core/database/sqlite/native/`，当任何目录模块将 `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}` 中的任何名称定义为 `public type X is …` 时即判定失败——这些名称全部位于标准库中，重新定义会造成静默遮蔽。

2. **VBC（Verum 字节码）代码生成确定性。** CI 护栏会在固定夹具上启动两个子 `vtest` 进程，并断言两者的（退出码、stderr）签名逐字节一致。双进程设计是有意为之的——每个子进程都会获得新的哈希表种子，因此代码生成流水线中新引入的任何无序迭代都会触发该测试失败。

## 已知限制 {#known-limitations}

* **多页分页器往返（Multi-page pager round-trip）** — `memdb_pager_roundtrip.vr` 声明为 `@test: typecheck-pass` 而非 `run-*`：多页往返测试在记录的对照组中未能完成。类型检查耗时不到一秒，但执行在三分钟内未产生任何输出（包括 `main` 中的第一个 `print`）。原因未明；这并不能证明存在分页器或集合增长瓶颈。

  另一项包含 512,000 个元素的 `List<Byte>.push` 对照实验在数秒内完成。可使用以下命令复现该对比：

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  这些是记录的对照实验，而非性能保证。单页的 `page_roundtrip.vr` 对照实验已完成；它并不代表多页覆盖。

* **`PosixVfs`** — 重导出 `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}`，底层基于 `core.sys.common` 与平台系统调用/`libSystem` 绑定（`random_bytes`、`current_time`、`file_size`、`truncate`、`access`）。`MappedFileShm` 在进程本地内存中保留按路径标记的区域；跨独立进程的操作系统文件支持 `mmap` WAL 索引共享不可用。

* **与 C-SQLite 的文件格式对等** — 诊断测试框架可通过 VFS 路径打开 SQLite 3.x 文件，而针对任意外部 SQLite 文件的完整端到端 `parse_header → schema_walker → SELECT` 兼容性为部分支持。

* **VBC 解释器 `&[T]` 参数强制转换** — 在 Tier 0 下编写底层系统调用桥接代码时，若出现递归限制，请优先使用 `&Byte` 搭配显式长度指针，而非深层嵌套的 `&[Byte]` 切片强制转换。

* **标准库跨模块 impl 块方法。** VBC 代码生成的 `compile_module_items_lenient` 可能会静默丢弃函数体中引用了在调用点不可见的跨模块函数的 impl 块方法。被丢弃的方法会在模块加载时以如下形式的警告暴露出来：

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  变通方案：将缺失的模块添加到使用方的 `mount` 列表中（例如，在 `mount core.database.sqlite.native.l7_api.*` 的同时添加 `mount core.database.sqlite.native.l5_sql.{parse_one}`）。

## 另请参阅 {#see-also}

- [`Loom — SQLite 引擎深度解析`](./database-sqlite-architecture) — 从 L0（VFS）到 L7（公共 API）的八层栈逐层剖析、每个向上边界实际承载的契约，以及位于引擎旁侧的目录模块接口。
- [`core.database.postgres`](./database-postgres) — 纯 Verum PostgreSQL v3 驱动：SCRAM-SHA-256、扩展协议、仿射 `PgTransaction`、查询取消、LISTEN/NOTIFY、COPY 流式传输。
- [`core.database.mysql`](./database-mysql) — 纯 Verum MySQL 8.0 二进制协议驱动：`caching_sha2_password`、`COM_STMT_PREPARE` 预处理语句、仿射 `MysqlTransaction`。
- [`stdlib/encoding`](/zh/docs/stdlib/encoding) — varint 编解码器所在模块。
- [`stdlib/runtime`](/zh/docs/stdlib/runtime) — 分页器 Actor 所使用的监督树原语。
- [`stdlib/mem`](/zh/docs/stdlib/mem) — 支撑页面缓存的 CBGR（基于能力与代际的引用）arena。
