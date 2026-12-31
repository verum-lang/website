---
sidebar_position: 41
title: "core.database — Spindle 資料庫框架與原生 SQLite（\"loom\"）"
description: "Spindle — Verum 統一的多後端資料庫框架（SQLite、PostgreSQL、MySQL），具備廠商無關協定、仿射交易、連線池，以及純 Verum 內嵌式 SQLite 引擎（\"loom\"）。"
status: partial
status_detail: "Ring 5（領域層）。通用的 arena、capability、check_codegen、copy_metrics、db_handle、error、into_response、migrations、pool、pool_impl、pool_supervisor、protocol、query、retry、retry_run、schema、schema_diff 與 types 測試套件，以及 sqlite/{error, pool, typed_database}、原生 SQLite L0–L7 層測試套件（l0_vfs、l1_pager、l2_record、l3_btree、l4_vdbe、l5_sql、l6_session、l7_api）及子系統（alter、auth、autovacuum_pages_api、backup、backup_api、bind、bind_pointer、builtins、busy_timeout、changegroup、changes、changeset_iter、checkpoint_api、close_api、column、complete、concurrency、config、constraints、context_api、create_collation、create_function、cte_api、datetime、dbstat、deserialize、differential、distribution、dst、encryption、errors、exec、explain、export、ext、file_control、filename_api、finalize、free_api、freelist_api、fts5、fts5_api、fts5_ranking_api、full_outer_join_api、fuzz、generated_col_api、get_table_api、having_clause_api、hooks_api、hot_journal_detector、identifier_quote_api、incrblob、index_key_sort_api、index_variants、initialize、integer_overflow_api、integrity、integrity_walker_api、interrupt、interrupt_deadline、io_methods、iter、journal_header_api、journal_mode、json1_fn_taxonomy、json_each_api、json_path_api、json_subtype、jsonb_binary_format、keyword_api、keyword_conflict_table、limits、limits_api、load_extension、lockfile、log、lookaside_allocator_api、malloc_fault_injection、master_btree_meta、math_fn_package、mem_methods、memdb_vfs_api、memory_stats、mmap_region_api、mutex、mutex_assertions、next_stmt、observability、omit_join_ordering、opcode_catalog、open_v2、os_init_api、overflow_page_api、page_struct、pager_state_machine、partial_index_api、pcache_api、pcache_dirty_list、pcache_methods、planner_cost、pragma_op_list、pragmas、prefix_like_opt、prepare、preupdate_api、printf_api、prng、progress、pushdown_filter_api、query_flattening_rule、query_invariant_hoist、randomness_api、rebaser、recursive_cte_queue、release_memory_global、result_api、returning_clause_api、row_value_api、rowid_api、rtree_geom、rtree_index_info、savepoint_ops_api、scanstatus_v2、schema_migration_state、schema_version_api、session_api、session_attach_api、shadow_vtab_meta_api、shutdown、sleep_api、snapshot_api、snapshot_isolation_api、soft_heap、sorter_api、sqlar_api、stmt_aggregate_api、stmt_introspect、stmt_param_mapping、strcmp_api、subjournal_api、subprograms、table_metadata、temp_path、test_control、testing、threadsafe、token_kind_api、tokenizer_interface_api、trace、trace_v1_legacy、trace_v2_api、trigger_action_api、two_phase_commit_api、txn_rollback_ops、unique_constraint_api、unix_vfs_lock_style、unlock_notify、update_from_api、upsert_api、utf16_codec、vacuum_into_api、value_api、value_dup_api、vdbe_register_model、verify、version_api、vfs_api、vfs_xshm_methods、view_variants_api、virtual_column_api、vtab_collation、vtab_in、vtab_module、wal2_mode_api、wal_frame_layout、walblock、where_clause_term_api、where_loop_cost_model、win32_vfs_paths、window_partition_api、xfilter_argv_api、affinity_matrix_api、alter_table_api、attach_detach_api、authorizer_api、bind_blob_v2、bind_parameter_api、bind_text_v2、bind_zeroblob、bitvec_api、bitvec_test_api、btree_cell_parse_api、changeset_apply_policy、changeset_op_codes、checkpoint_frame_range、cksm_file、client_data、collation_policy_api、column_origin、column_text16、commit_phasetwo、compile_option_detail、create_table_default_cols、cross_db_ref_api、csv_vtab_api、cursor_hint_codes、database_file_object、db_handle、db_release_memory_api、dbpage_vtab_api、declare_vtab_api、default_value_api、deferred_fk_api、destructor_api、double_quoted_string_api、drop_modules、eqp_node_emitter、exec_row_callback、explain_opcode_dump、expr_const_folding、expr_decorrelation、expr_index_api、expr_precedence_api、extended_codes、access_flags、iocap_flags、lock_modes、shm_flags、sync_flags、aggregate_context_api、aggregate_window_fn_api、application_id_pragma、auto_vacuum_pragma、autoincrement_register_api、automatic_index_pragma、backup_attach_api、between_op_api、bind_clear_api、bind_parameter_count_api、bind_parameter_index_api、bind_parameter_name_api、bind_pointer_destructor_api、bloom_filter_api、btree_balance_invariant、btree_balance_strategy、btree_seek_op_codes、busy_retry_policy、cache_size_pragma、carray_vtab_api、case_sensitive_like_pragma、case_when_api、cell_size_check_pragma、char_fn_api、check_tri_valued_api、clear_bindings_api、column_count_api、column_decltype_api、column_origin_name_api、column_type_api、compile_options_pragma、compound_select_api、concat_ws_fn、conflict_clause_api、data_count_api、data_version_pragma、date_modifier_grammar、db_cacheflush_api、db_filename_api、db_readonly_api、db_release_memory_per_conn_api、dbpage_writeguard_api、dbstatus_op_codes、declared_type_parser_api、defer_foreign_keys_pragma、drop_modules_keepset_api、drop_view_api、error_offset_api、error_str_api、expanded_sql_api、expr_affinity_resolver、expr_collation_carry、expr_in_subquery_api、fk_trigger_interaction、fkey_check_api、float_literal_guard、foreign_keys_pragma、format_fn、freelist_count_pragma、fts5_auxiliary_api、fts5_offsets_fn_api、generate_series_vtab、glob_pattern_api、hash_api、iif_three_arg_fn、incremental_vacuum_api、index_hint_api、index_scan_hint_api、insert_on_conflict_api、journal_mode_pragma_api、journal_mode_transition、journal_size_limit_api、json_group_array_fn、json_group_object_fn、json_patch_merge_api、json_tree_vtab_api、keyword_check_api、legacy_alter_table_pragma、legacy_file_format_pragma、like_escape_clause_api、limit_clause_validator、locking_mode_pragma、lookaside_two_size_api、mmap_size_pragma、mutex_class_api、nocase_ascii_fold、nocase_icu_compat_api、null_op_api、null_safe_compare_op_api、nullif_coalesce_api、numeric_affinity_coerce_api、numeric_literal_parser_api、octet_length_fn、online_backup_rate、open_v2_flags_api、order_by_term_api、page_cache_sizing_api、page_count_pragma、page_write_back_budget_api、pragma_analysis_limit_api、pragma_foreign_keys_toggle、pragma_mmap_size_api、pragma_optimize_api、pragma_query_only_api、pragma_synchronous_mode、prepare_tail_api、prepare_v3_flags_api、progress_handler_api、query_only_pragma、random_bytes_stream_api、random_vtab_api、read_uncommitted_pragma、readonly_db_detect、readonly_shm_mode_api、recursive_trigger_pragma、regexp_fn_api、result_subtype_api、returning_clause_shape、scan_direction_api、scanstatus_v2_op_codes、schema_cookie_api、secure_delete_api、secure_delete_pragma、serial_type_api、set_authorizer_codes、shared_cache_api、snapshot_get_open_api、soft_int_api、sorter_config_api、sqlite3_str_builder_api、sqlite_db_config_op、sqlite_version_fmt、stat1_schema_api、stat4_sample_api、stat4_sample_blob、stmt_busy_api、stmt_expired、stmt_isexplain_api、stmt_readonly_api、stmt_status_op_codes、string_agg_fn、subquery_coroutine_api、subquery_materialization_api、synchronous_pragma、system_errno_api、temp_store_policy、temp_store_pragma、text_to_int_strict_api、total_changes64_api、trace_v2_payload_api、trigger_recursion_limit、truncate_optimization、txn_state_api、union_all_flatten_api、unixepoch_fn、update_hook_payload、uri_param_decode_api、user_version_pragma、utf8_validator、vacuum_truncate_api、value_frombind_api、value_pointer_type_api、vdbe_subprogram_api、vfs_xcurrenttime_api、vfs_xrandomness_api、vfs_xsleep_api、vtab_constraint_ops、vtab_distinct_api、vtab_in_first_next_api、vtab_nochange_api、vtab_overload_function_api、vtab_rename_api、vtab_savepoint_methods、vtab_update_api、wal_autocheckpoint_pragma、xfilecontrol_opcodes、xshm_barrier_doc、zeroblob_fill_api、profiler、rbu、recover、replication、result_codes、rtree、session、shadow_tables、sql_render、statistics、status、stmt_cache、test_vectors、text_encoding、triggers、txn、uri、vacuum、views、vtab_helpers、vtabs、wal_index、window_frame_api）與 MySQL／PostgreSQL 線路、驗證、編解碼器、連線池、typed_database、row、notify、工作階段、非同步連線／COPY／具型別資料庫與邏輯複製套件在 core-tests/database 中具備直譯器涵蓋；即時多後端網路路徑與原生 AOT 對等性仍為部分狀態。"
locale: "zh-tw"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/zh-tw/docs/stdlib/database"
---

# `core.database` — Spindle 資料庫框架 {#core-database-spindle-database-framework}

**Ring 5（`domain`）— 統一的多後端資料庫框架與內嵌式 SQLite 引擎**

`core.database` 即為 **Spindle**，它是 Verum 統一的多後端資料庫框架。它將廠商無關的協定與三個純 Verum 資料庫後端組織在單一命名空間下：

| 模組 | 角色 | 專門指南 |
|---|---|---|
| `core.database.common` | 廠商無關協定（`Adapter`、`Connection`、仿射 `Transaction`、帶有關聯 `type Mode` 的 `Pool`、`Row`、`Params`、`PreparedQuery<R, P>`、`DbError`、`RetryPolicy`、`Capability`——可從子模組 `protocol`、`pool`、`query`、`error`、`retry`、`capability` 掛載） | 如下所述 |
| `core.database.sqlite` | 純 Verum 內嵌式 SQLite 3.x 引擎（代號 **loom**，位於 `core.database.sqlite.native` 下） | [Loom — SQLite 引擎深入解析](./database-sqlite-architecture) |
| `core.database.postgres` | 純 Verum PostgreSQL v3 通訊協定驅動程式（無 `libpq`） | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | 純 Verum MySQL 8 二進位協定驅動程式（無 `libmysqlclient`） | [`core.database.mysql`](./database-mysql) |

本頁同時記錄了跨後端的 **Spindle** 抽象層（連線池、權能控制代碼、重試、遷移與跨廠商對等性），以及內嵌式 **loom**（`core.database.sqlite.native`）引擎 API。

## 選擇後端 {#choosing-a-backend}

| 後端 | 掛載路徑 | 部署模型 | 錯誤型別 |
|---|---|---|---|
| **SQLite（"loom"）** | `core.database.sqlite` | 同程序純 Verum 內嵌式引擎（無 C／`libsqlite3`） | `SqliteApiDbError`（於 Spindle 邊界對應至 `DbError`） |
| **PostgreSQL** | `core.database.postgres` | 網路化 PostgreSQL v3 通訊協定（`PgAdapter` / `PgPool`，無 `libpq`） | `DbError` |
| **MySQL** | `core.database.mysql` | 網路化 MySQL 8 二進位協定（無 `libmysqlclient`） | `DbError` |
| **與後端無關的程式碼** | `core.database.common.*` | 針對 `Adapter` / `Connection` / `Pool` 協定泛型化 | `DbError` |

## 快速入門 {#quick-start}

開啟具備 DDL 權限的記憶體內嵌式 SQLite（"loom"）資料庫，建立資料表、插入一筆資料列，並將其查詢出來：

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

## 內嵌式 SQLite 引擎（"loom"） {#embedded-sqlite-engine-loom}

`core.database.sqlite.native`（代號 **loom**）是 Spindle 中 SQLite 3.x 的純 Verum 重新實作。它不包含任何 C 程式碼；從虛擬檔案系統到 VDBE 直譯器的每一層皆以 Verum 編寫，並使用標準程式庫的 arena 配置器、非同步執行期與監督樹進行編排。

之所以打造 loom，是因為 SQLite 的 C 實作假設了一種類似 POSIX 的單一程序環境——將其內嵌在 Verum 執行期中能帶來以下優勢：

- **結構化並行。** 分頁器（pager）是由標準程式庫監督樹所監督的 actor；檢查點執行器（checkpointer）、WAL 寫入器與游標任務都在與其他 Verum 子系統相同的生命週期機制下運作。
- **Arena 支援的頁面快取。** 頁面位於具備世代 epoch 標籤的 CBGR（基於權能與世代的參考）arena 中，因此跨越分頁器重啟的迷途游標會安全地失敗，而不會傳回過期的位元組。
- **機器檢查的不變量。** B-tree 平衡、WAL 標頭核對和與頁面槽一致性都帶有 `@verify` 合約，由 SMT 層在建置期消解。
- **可測試性。** 具備錯誤注入功能的 `MockVfs` 與正式環境的 `PosixVfs` 共用相同的 `VfsProtocol`，因此針對真實 SQLite 進行確定性模擬測試（DST）是一等測試模式。

## 架構 {#architecture}

程式碼庫由上而下分為八個層級（L0 — VFS 至 L7 — 公開 API），遵循單一原則：每一層僅相依於其下方的層級。[`Loom — SQLite 引擎深入解析`](./database-sqlite-architecture) 深入解析了各個層級；下圖則為整體鳥瞰圖。

```mermaid
flowchart TD
    L7["L7 API: Database、PreparedStatement、DbError"]
    L6["L6 工作階段: SqliteNativeConnection、SchemaCache、TxMode"]
    L5["L5 SQL: 詞法分析器、剖析器、解析器、規劃器、程式碼產生器"]
    L4["L4 VDBE: 暫存器 SSA 位元組碼 VM"]
    L3["L3 B-tree: 游標、頁面配置、平衡"]
    L2["L2 記錄: varint、型別親和性、定序"]
    L1["L1 分頁器: actor、頁面快取、WAL + 復原日誌"]
    L0["L0 VFS: VfsProtocol、MemDbVfs、PosixVfs、Win32Vfs、MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

正交軸線：

| 軸線 | 關注點 |
|------|--------|
| **S** — 監督（Supervision） | 分頁器與檢查點執行器之上的監督樹；透過 `core.runtime.supervisor` 傳播失敗 |
| **O** — 可觀測性（Observability） | 圍繞每一層的 `core.tracing` span；`core.metrics` 計數器 / 直方圖 |
| **V** — 驗證（Verification） | `@verify` 精化型別 + 由 SMT 消解的 B-tree / WAL 不變量 |
| **T** — 測試（Testing） | 確定性模擬測試（DST）、模糊測試，以及與 C-SQLite 的差異比對檢查 |

## 標準程式庫複用 {#stdlib-reuse}

loom 明確地*並非*一個自成一格的孤島。它複用了以下標準程式庫原語：

| 標準程式庫原語 | 用途 |
|----------------|------|
| `core.encoding.varint` | SQLite varint 編碼（記錄標頭、rowid） |
| `core.collections.list`、`core.collections.map` | 分頁器快取中擁有的頁面緩衝區、資料列儲存區與頁號查詢 |
| `core.sys.common` + 平台 `core.sys.{linux, darwin, windows}` | `l0_vfs` 內的平台檔案 I/O、諮詢性鎖定與 `fsync` / `fdatasync` |
| `core.database.sqlite.native.observability` | 內建 `MetricRegistry` 與 JSON-lines 匯出器 |

## 開啟資料庫 {#opening-a-database}

`Database.from_connection(connection)` 會接管已開啟之 `SqliteNativeConnection` 的所有權，並保留其存取模式及任何作用中的交易。

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // 三種權能等級 — 唯讀 / 讀寫 / 管理員 (DDL)。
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

### 權能等級 {#capability-levels}

| 模式 | 可執行 SELECT | 可執行 INSERT / UPDATE / DELETE | 可執行 CREATE / DROP / ALTER |
|------|---------------|--------------------------------|------------------------------|
| `ConnectionMode.CmRead` | 是 | — | — |
| `ConnectionMode.CmWrite` | 是 | 是 | — |
| `ConnectionMode.CmAdmin` | 是 | 是 | 是 |

在沒有 `CmAdmin` 的情況下嘗試執行 DDL 操作（`CREATE TABLE`、`DROP TABLE`、`CREATE INDEX`）會在 VDBE 執行前以 `SqliteApiDbError.DbAuthDenied` 失敗；而對 `CmRead` 連線進行寫入嘗試則會在回寫階段（`publish_rows`）於任何資料列異動提交之前遭到 `SqliteApiDbError.DbReadonly` 拒絕。

## L7 — 公開 API {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // 仿射交易控制代碼 — 請參閱下方「仿射 Transaction」章節。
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

`SqliteTransaction` 宣告為 `affine`：它允許**至多一次消耗性使用**。此宣告並不要求在離開作用域前必須消耗它。`linear` 或 `@must_consume` 才表達了更強的區域消耗義務；這些交易控制代碼皆不具備該屬性。請參閱[線性型別](/zh-tw/docs/language/linearity)。

呼叫端必須以 `commit_tx` 或 `rollback_tx` 明確結束手動開啟的交易，並處理傳回的錯誤。這是一項 API 使用要求，而非從 `affine` 推導出的保證。提早返回、panic 或取消都可能繞過終止呼叫。在兩個執行後端上，並未確立這些路徑會自動復原或清理資源。消耗權杖也不代表資料庫操作成功：終止呼叫在取得所有權後仍可能傳回錯誤。

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // 用於健全性檢查的交易深度快照
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

縱深防禦：`commit_tx` 會檢查連線的交易深度（由每個相當於伺服器端 `ReadyForQuery` 的機制驅動），若發現有懸空未釋放的 savepoint 則拒絕執行——回報 `DbMisuse(...)` 而非破壞交易狀態。

### 作用域交易 {#scoped-transactions}

`Database.with_transaction(work)` 會接管已開啟連線的所有權，並將其與結果一併傳回。它會啟動一個延遲（deferred）交易。`with_transaction_immediate(work)` 則會啟動一個立即（immediate）交易。若交易已經開啟，呼叫端會收到同一個連線以及 `DbMisuse` 錯誤，先前開啟的交易則維持作用中。

實作 `SqliteTransactionWork`、宣告其關聯型別 `Output`，並實作 `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`。結果可攜帶擁有的資料，或由呼叫端提供且生命週期長於該交易的參考。

在 `run` 期間，`session.execute(&sql)` 會在原連線上執行 SQL。`session.query_all(&sql)` 會讀取擁有的資料列，而 `session.inspect(observer)` 會將資料庫借予傳回 `Result<(), SqliteApiDbError>` 的同步觀察者。外層操作擁有交易控制權；透過 `session.execute` 發出 `BEGIN`、`COMMIT`、`ROLLBACK`、`SAVEPOINT` 或 `RELEASE` 會傳回 `DbMisuse`。

交易工作階段會在連線傳回前關閉。若保留工作階段並於之後使用，會傳回 `DbMisuse`。`Ok` 結果會提交變更的資料列，若提交發生錯誤則傳回給呼叫端。`Err` 結果會復原資料列變更，並保留操作所傳回的錯誤。諸如 `CREATE TABLE` 等結構描述（schema）變更在原生連線的記憶體內目錄中於復原後仍會保留。

以下回呼函式會建立資料表並寫入一筆付款。呼叫端使用傳回的連線讀取已提交的金額 `41`。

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

### 線上備份 {#online-backup}

`backup_to_path_in_one_go` 會複製已提交的 SQLite 頁面、關閉目的端並重新開啟完成的檔案。它會傳回一個開啟的 `Database`，或是在複製、定案、關閉或重新開啟期間發生的錯誤。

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

若需進行有界複製，`backup_init_to_path(&source, path)` 會開啟目的端。`backup_init_into(&source, destination)` 則接受既有的可寫入資料庫。傳回的仿射 `BackupSession` 擁有該目的端。每次呼叫 `backup_step` 都必須傳入同一個來源連線。使用 `from_n_pages(n)` 請求一個批次：零表示不執行任何工作，負數表示請求所有剩餘頁面。`session.page_count()` 與 `session.remaining()` 會以頁為單位回報進度。

成功的最終步驟會寫入暫存頁面、將目的端調整至來源大小、檢查其實體大小並套用目的端設定的同步原則。這些操作完成後會傳回 `BoDone`。I/O 失敗則傳回 `BoFailed`。`backup_finish` 與 `backup_abandon` 都會將擁有的目的端轉移回呼叫端。中斷的工作階段可能包含部分頁面；其檔案在傳回的目的端關閉前會維持獨佔鎖定。`Database.close()` 會排清待處理頁面並釋放底層控制代碼，傳回單元值 `()`。定案期間發生 I/O 失敗可能會使目的端處於部分寫入狀態。

檔案開啟輔助函式使用 4096 位元組的頁面。來源端必須使用復原日誌（rollback journaling），且其標頭頁面大小必須與分頁器相符。每個資料庫與其日誌請使用與 SQLite 相同的路徑名稱。每個批次會在來源端持有共享的 SQLite 鎖定。在批次之間，若頁數變更或 SQLite 標頭變更計數器改變，即使提交後檔案維持相同大小，也會重新啟動複製。目的端從初始化到最終同步期間都會持有獨佔的 SQLite 鎖定。若發生鎖定衝突、來源交易尚在進行中或分頁器有未寫入的髒頁（dirty pager），初始化會傳回 `DbBusy`。

若來源端或目的端相鄰存在 `-journal` 或 `-wal`（包括當機後遺留的日誌），該操作會予以拒絕；請先使用 SQLite 完成復原後再進行複製。WAL 來源以及保留在連線記憶體內目錄或資料列儲存區中的 SQL 變更，也會傳回 `DbUnsupported`。若來源與目的端為同一檔案，複製會傳回 `DbMisuse`。

### 連線層級掛鉤 {#connection-level-hooks}

八個觀測介面（`commit` / `rollback` / `update` / `pre_update` / `authorizer` / `busy` / `progress` / `trace`）透過 `core.database.sqlite.native.l7_api` 中的自由函式（`set_commit_hook`、`set_rollback_hook`、`set_update_hook`、`set_pre_update_hook`、`set_authorizer`、`set_busy_handler`、`set_progress_handler`、`set_trace_hook`）掛載。最後註冊的訂閱者會覆寫前者。

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` 會在連線完成 COMMIT *之前*觸發；`CdAbort(msg)` 會將其轉為強制 ROLLBACK。Update-hook 會從 L4 VDBE 的 Insert / Update / Delete 作業碼觸發——每次程式執行時會擷取變更記錄，並由 L6 回寫橋接器重播，讓訂閱者針對每一筆已提交的資料列變更看到 `(op, schema, table, rowid)` 元組。

### 具型別 PRAGMA 介面 {#typed-pragma-surface}

原始的 `db.execute("PRAGMA cache_size = 1000")` 雖然可行，但缺乏型別安全性——名稱拼錯（`cach_size`）在 C 版 SQLite 中會靜默無效。具型別介面使用 `PragmaKind` 列舉，讓拼寫錯誤成為*編譯時期錯誤*：

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

泛型介面（`pragma_get` / `pragma_set`）會傳回 / 接受 `PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`，供需要以抽象方式持有該值的呼叫端使用（CLI 驅動程式、REPL、稽核日誌重播）。

`pragmas.dispatch.execute` 也接受記憶體內的 `PragmaConfig`。它以不區分大小寫的方式解析名稱，並接受指派的暫存器或括號內的引數。讀取 `pragma_list` 會傳回與查詢所用相同目錄中的名稱。無效值會傳回 `PrError` 並保留先前的設定。例如，`page_size` 接受 512 到 65536 之間的 2 的冪。需要頁面或結構描述資料的操作（包含 `integrity_check`）在此進入點會傳回 `PrError`。

### 增量 BLOB I/O {#incremental-blob-i-o}

在 rowid 資料表的 BLOB 或 TEXT 儲存格上開啟控制代碼。讀取會複製請求的位元組範圍。寫入會保留儲存型別與原始位元組長度。若 TEXT 寫入會產生無效的 UTF-8，將傳回 `DbDataTypeMismatch` 並保持儲存格內容不變。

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

`blob_bytes` 會傳回開啟時記錄的大小。空操作會檢查控制代碼、偏移量與寫入權限。失敗的 `blob_reopen` 會使控制代碼失效。原生資料列儲存區以位置識別資料列，因此在刪除或重新排序資料表中的資料列之前，請先關閉控制代碼。

### 快取已編譯陳述式 ID {#caching-compiled-statement-ids}

`core.database.sqlite.native.stmt_cache.cache` 模組為需要為已編譯陳述式指派整數 ID 的呼叫端提供了 `StatementCache<P>`。使用同層 `policy` 模組中的 `cache_new(capacity, lru())`、`lfu()` 或 `fifo()` 來建立快取。快取擁有傳入的淘汰策略；若要在執行期選擇策略，請搭配作用中的 `&dyn EvictionPolicy` 傳入 `borrow_policy(policy)`。

`insert` 與 `lookup` 接收 SQL 文字及以奈秒為單位的單調時間戳記。命中會更新該項目的時間戳記與重用次數。插入等價的鍵會替換其程式 ID 並記錄一次重用。LRU 會淘汰最舊的時間戳記；LFU 會淘汰使用次數最少的項目，次數相同時以時間戳記決勝；FIFO 則依插入順序選擇。自訂策略可檢查每個候選項目的 `evictable()`、`use_count()` 與 `last_used_ns()`。若快取已滿，且策略拒絕淘汰或選擇了已釘選或超出範圍的項目，則會傳回 `CeNoSpace`。

`pin` 可保護項目免於在淘汰或 `clear_unpinned()` 時被清除。`stats_snapshot()` 會回報命中數、未命中數、淘汰數、已釘選數量與容量。`CacheKey.positional_parameter_count()` 與 `named_parameter_count()` 則分別回報匿名預留位置出現的次數與不重複的具名參數數量。

### 讀取 FTS5 倒排項目 {#reading-fts5-postings}

`core.database.sqlite.native.fts5.index` 模組透過 `InvertedIndex.add_posting(term, posting(rowid, column, position))` 接受出現記錄。`flush()` 會將目前的詞彙字典移入 L0 區段。隨後的 `lookup(&term)` 會依遞增的 row ID、欄位與語彙基元位置，合併來自每個區段與即時緩衝區中相符的出現記錄。`PostingList.get(index)` 會傳回包含這三個座標的選擇性出現記錄。`term_frequency()` 計算出現次數，`unique_rowids()` 則計算不重複的有號 row ID 數量。

同層模組補齊了記憶體內的 FTS5 管線：`fts5.tokenizer` 提供 `simple`、`unicode61`、`porter` 與 `trigram` 斷詞器；`fts5.query.{ast, parser, executor, ranker}` 會剖析布林（`AND`/`OR`/`NOT`）、引號片語與 `NEAR` 查詢，針對 `InvertedIndex` 執行這些查詢，並以 BM25 對相符資料列進行排序（`bm25_default()` 使用 `k1 = 1.2`、`b = 0.75`）；`fts5.merger` 計算跨 `L0`–`L3` 層級的 LSM 壓實決策；而 `fts5.helpers` 則提供 `highlight` 與 `snippet` 文字格式化功能。

### Spindle 配接器外觀 {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` 將明確的交易控制代碼、線上備份（`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`）、掛鉤與 PRAGMA 配接至 `core.database.common.error.DbError`。在配接器上請使用 `begin_tx`、`commit_tx` 與 `rollback_tx`，並直接使用 `core.database.sqlite.native.l7_api.Database` 進行作用域交易工作與增量 BLOB（`blob_*`）操作。

### 連線池與釋放 {#connection-pools-and-release}

`SqlitePool`、`PgPool` 與 `MysqlPool` 各自擁有其配接器組態。`launch` 會驗證限制並開啟所設定的最小連線數。最小值為零時會將第一次連線嘗試延後至 `acquire`。當配接器傳回開啟錯誤時，連線池會將其轉交給呼叫端。自訂的 `ConnectionPool<C>` 則接收一個同步工廠函式。

成功的 `acquire` 會傳回帶有全新檢出 ID 的仿射 `PooledConnection<C>`。其連線與 arena 會一併隨行。歸還健康的檢出物會使同一個連線再次可供重用，包括透過 `conn_mut()` 所做的變更。

兩種釋放方法都會消耗檢出物。請在每條回傳路徑（包含錯誤路徑）上選擇其處置方式。

| 呼叫 | 取得連線池鎖定後的行為 | 限制 |
|---|---|---|
| `release_healthy()` | 重設連線 arena、將連線與 arena 重新排入佇列、遞減檢出計數，然後通知等待者。 | 由呼叫端提供健康判定；此呼叫本身不執行健康檢查。 |
| `release_discard(reason)` | 銷毀 arena、放棄連線值、遞減檢出計數，然後通知等待者。 | 沒有明確的廠商關閉呼叫；捨棄該值並不保證其底層資源已被關閉。 |

兩種方法皆傳回 `()`。已中毒的鎖定會阻止佇列與計數器更新。離開作用域、panic 與取消皆可能使檢出物保持未歸還狀態。呼叫 `drain` 前請停止新的取得請求；它會等待未歸還的檢出物直到期限為止，並銷毀閒置連線的 arena。廠商連線的清理取決於連線型別。

`pool.stats()` 會傳回 `PoolStatsSnapshot`。其 `idle` 欄位計算停駐中的連線數；`in_use` 計算已檢出的連線數與工廠仍在開啟連線的保留名額；`total` 為兩者總和。`total_acquired` 計算成功的檢出次數，`total_timeouts` 計算取得逾時次數，`total_errors` 計算失敗的工廠呼叫次數。每次健康釋放都會遞增 `total_arena_resets`。若連線池鎖定已中毒，則會產生所有七個欄位皆為零的快照。[連線池](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` 是一個獨立的仿射協定表示法。它提供了建構函式與存取器，但沒有 `release`、`with_connection` 或 `Drop` 實作；它並非這些同步連線池所傳回的具體控制代碼。

非同步的 PostgreSQL 與 MySQL 連線池使用不同的仿射守衛（guard）：`AsyncPgPoolGuard` 與 `AsyncMysqlPoolGuard`。其明確的 `release().await` 會嘗試通道傳送；其宣告的 `Drop` 主體則嘗試非阻塞的 `try_send`。兩者皆會捨棄傳送結果，且不接受健康或捨棄判定。這些實作並未在直譯器與原生執行環境中確立成功返回或正確的解構子時機，特別是在 panic 或取消的情況下。關於原始碼層級的行為，請參閱 `core/database/common/pool_impl.vr`、`core/database/postgres/async_pool.vr` 與 `core/database/mysql/async_pool.vr` 中的釋放路徑。

### 觀察 COPY 傳輸 {#observing-copy-transfers}

PostgreSQL COPY 與 MySQL 批次傳輸寫入器會公開 `CopyMetricsSnapshot`。其 `chunks_sent()` 與 `bytes_sent()` 方法會計算成功寫入的次數與位元組數。`cancellations()` 回報取消事件。`last_write_us()` 傳回自 Unix epoch 起算的最後一次寫入時間（以微秒為單位），初始化時為零。

`CopyMetrics.clone()` 會共享即時計數器。快照則保有複製下來的數值，並在傳輸持續進行時維持原值。在並行寫入期間，每個計數器會獨立取樣。`microseconds_since_last_write()` 在首次寫入前傳回 `-1`，若牆上時鐘（wall clock）倒退則會將經過時間鉗制為零。

### 重試資料庫操作 {#retrying-a-database-operation}

對於可安全重新執行的操作，請使用 `run_with_retry_sync(policy, body)`。主體會傳回 `Result<R, DbError>`。執行器會在第一次成功時傳回結果，或在 `DbError.is_retryable()` 為 false 或嘗試配額用盡時傳回原始錯誤。`RetryPolicy.default()` 允許包含首次在內共五次嘗試，`aggressive()` 允許十次，而 `disabled()` 僅執行主體一次。[重試原則](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

每次重試會在零與目前的指數上限之間抽取延遲時間。`policy.with_seed(seed)` 會在每次執行時重現相同的延遲序列；零種子則選擇預設序列。同步執行器會在下次嘗試前等待。非同步的 `run_with_retry` 接受相同的主體並 await 計時器。`run_with_retry_inspect_sync` 與 `run_with_retry_inspect` 變體會在每次重試前呼叫觀察者，傳入失敗的嘗試編號（從 1 開始）、錯誤訊息以及選定的延遲時間（毫秒）。[重試執行器](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### 自適應連線池大小調整 {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` 會從每個 CPU 一條連線開始，最小值為一。預設上限為初始大小的兩倍，最高不超過 `Int.MAX`。將取得延遲（毫秒）輸入 `record_acquire_latency`。觀測到正值延遲後，`tick()` 會將平滑後的延遲與記錄到的最小延遲進行比較。差異小於 3 ms 時會將建議大小加一，差異大於 6 ms 時會減一；介於 3 到 6 ms 之間則維持目前大小。`resize_count()` 計算建議大小的變更次數。[大小調整組態](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [連線池監督器](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### 將精化述詞編譯為 SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` 會將結構化的 Verum 精化述詞（`RefinementPredicate`）轉譯為針對 PostgreSQL、MySQL 與 SQLite 的特定方言 SQL `CHECK` 子句主體，用於縱深防禦（defence-in-depth）DDL。

使用精簡建構子（`int_range`、`int_min`、`int_max`、`positive`、`non_negative`、`len_min`、`len_max`、`len_range`、`not_empty`、`regex`、`one_of_int`、`one_of_text`、`or_null`、`all`、`any`、`not_`）建構述詞，並透過 `to_check_sql(&pred, &col, adapter)` 或 `to_check_sql_for_column(&pred, &col, nullable, adapter)` 將其編譯為 SQL：

- **正規化**：平凡述詞（`RpTrue`、空的 `all([])` 或 `or_null(RpTrue)`）會傳回 `Maybe.None`，使呼叫端省略空的 `CHECK ()` 子句；反轉區間（`lo > hi`）與空的 `one_of_*` 集合會化簡為 `FALSE`；退化的 `int_range(v, v)` 會摺疊為 `= v`。
- **可空性**：當 `nullable` 為 `false` 時，`to_check_sql_for_column` 會剝除外層的 `or_null(...)` 包裝，使非空欄位不會產生多餘的 `IS NULL OR (...)` 分支。
- **方言規則**：PostgreSQL 與 SQLite 以雙引號（`"col"`）括住欄位識別字，而 MySQL 使用反引號（`` `col` ``）；長度函式分別對應為 `char_length`（PostgreSQL）、`CHAR_LENGTH`（MySQL）與 `length`（SQLite）；正規表示式述詞在 PostgreSQL 上產生 `~`，在 MySQL（為字串常值將反斜線雙寫跳脫）與 SQLite 上則產生 `REGEXP`。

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

[CHECK 程式碼產生](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### 權能型別化的連線池控制代碼 {#capability-typed-pool-handles}

`Database<P, C>` 保存型別為 `P` 的共享連線池。其標記 `C` 決定了處理常式可呼叫的配接器方法。配接器會借用底層連線池進行檢出。應用程式可透過 `capability_name()` 檢查該標記，並透過 `capabilities().has(flag)` 檢查執行期旗標。

使用 `SqliteConnection.query_all(&sql)` 依結果順序讀取每一筆資料列。`query_first(&sql)` 會在第一筆資料列後停止，若查詢未產生資料列則傳回空串列。兩個方法皆接受共享的連線參考，並可讀取 SELECT 結果與目錄 PRAGMA。透過任一查詢方法送出的寫入操作都會傳回 SQLSTATE `25006`；若需變更資料，請使用 `SqliteConnection.execute`。

使用 `Database<SqlitePool, C>` 時，請從 `core.database.sqlite` 掛載操作協定。標記 `C` 決定了該控制代碼可呼叫的操作。

| 協定 | 所需權能 | 操作 |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`、`query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`、`begin_immediate`、`begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

若查詢成功但結果為零筆資料列，`query_rows` 會傳回空串列，`query_first` 則傳回 `Maybe.None`。每筆交易會持有一個連線池檢出物，直到 `commit()` 或 `rollback()` 消耗其 `SqliteTxScope<SqlitePool>`。匿名的記憶體內 SQLite 資料庫專屬於單一連線。最大值為一的連線池會在健康釋放之間保留其資料表；捨棄該連線則會使下一次檢出開啟一個全新的資料庫。
[SQLite 連線](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [連線池化 SQLite 操作](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

管理員控制代碼可限縮為讀寫／交易權限或唯讀存取權，亦可明確委派 COPY 權限。產生的 `DbCopy` 控制代碼具備 READ、WRITE 與 COPY 權能，且可進一步限縮為 `DbRead`。PostgreSQL 通知控制代碼具備 READ 與 NOTIFY 權能，可使用 `notify_database_from_pool` 從連線池建立。資料庫伺服器會針對各方法送出的 SQL 文字強制執行已驗證角色的權限。[資料庫控制代碼](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [權能標記](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### 目錄快照 {#catalog-snapshots}

PostgreSQL 與 MySQL 各自在配接器的 `introspect` 模組中公開了 `introspect_schema(conn, schema)`。結果為 `core.database.common.schema.SchemaSnapshot`。使用 `snapshot.table("", name)` 可查詢擷取的預設結構描述（schema）中的資料表，或明確傳入結構描述名稱。`schema_diff.diff(before, after)` 會傳回一個有序的變更串列，並讓呼叫端保留兩個輸入快照可供使用。

複合外來鍵會將每個本地欄位與其對應的被參考欄位成對保留。PostgreSQL 配接器會依條件約束的順序讀取這些配對，即使外來鍵命名被參考欄位的順序與唯一索引不同亦然。

SQLite 在 `core.database.sqlite.introspect` 中公開了 `introspect(&conn)`（借用 `&SqliteConnection`）。它會從 `sqlite_version()` 讀取引擎版本，並檢查目錄欄位的儲存類別與位置。若缺少版本、資料列格式錯誤或已知資料表缺少欄位中繼資料，則會傳回資料庫錯誤。原生 SQL 引擎尚不支援目錄 PRAGMA 的資料列產生功能，因此無法取得完整的即時 SQLite 結構描述快照。

### 遷移日誌項目 {#migration-journal-entries}

`core.database.common.migrations.store` 中的廠商無關 `MigrationStore` 協定會取得傳給 `upsert_entry(entry)` 與 `execute_step(sql, entry)` 之 `JournalEntry` 的所有權。配接器可在呼叫完成後將該資料列保留在其日誌中。傳給 `execute_step` 的陳述式是一個共享的 `&Text`；執行器會為正向與復原（rollback）步驟從遷移計畫中借用它。

由於結構描述變更在復原後仍會保留，原生 SQLite 配接器在執行交易式步驟前會回報 `migration_atomicity_unavailable`。當 `transactional` 設為 `false` 時，它會先執行 SQL，然後寫入日誌項目。SQL 失敗時會帶有 `migration_sql` 代碼與底層 SQLite 診斷訊息。

### Postgres + MySQL 對等介面 {#postgres-mysql-parity-surface}

相同的架構模式也延伸至其他後端：

| 能力 | SQLite | Postgres | MySQL |
|---|---|---|---|
| 仿射交易 | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| 查詢取消 | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / 複寫串流 | `(無對應功能)` | `listen` / `notify` / `take_notifications` | Binlog 串流（`BinlogConfig`、`connect_binlog_async`） |
| 批次匯入 | `(交易批次)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| 預備陳述式 | `prepare` | 延伸協定 | `prepare` / `execute_prepared` |
| 線上備份 | `backup_*` | `(pg_basebackup — 伺服器端)` | `(mysqldump — 伺服器端)` |
| 掛鉤 | commit / rollback / update | `(邏輯複寫 — 伺服器端)` | `(binlog — 伺服器端)` |
| 具型別 Pragma | `pragma_*` | `(無對應功能)` | `(無對應功能)` |
| BLOB I/O | `blob_*` | bytea 值（大型物件不可用） | 伺服器端 BLOB |

### `SqliteApiDbError` — SQLSTATE 風格的標籤和型別 {#sqliteapidberror-sqlstate-style-tagged-sum}

此模組下存在兩種不同的錯誤型別，且在 `match` 時必須區分清楚。這一種屬於 loom，位於 `core.database.sqlite.native.l7_api`，名為 **`SqliteApiDbError`**。跨配接器的 `DbError`（`core/database/common/error.vr`）則是完全不同的和型別——包含 `ConnectionFailed`、`QueryFailed`、`DecodeFailed`、`EncodeFailed`、`TimedOut`、`Cancelled`、`RefinementViolated`、`PoolFailure`、`AuthFailed`、`Adapter`——也是 Postgres 或 MySQL 配接器所引發的錯誤。

配接器可使用 `SqlState.parse`（接受五個大寫 ASCII 字母或數字）產生的 `SqlState` 來建構 `DbError.QueryFailed`。`state.code()` 會借用通過驗證的文字。對於廠商特定錯誤，`AdapterSpecific.new(adapter, code, message, retryable)` 會記錄配接器自身的代碼與診斷訊息；其 `code()` 與 `message()` 存取器會借用那些值。廠商訊息可能包含伺服器詳細資訊。

SQLite 配接器會為 `IOERR` 與 `CANTOPEN` 保留原生訊息。兩者皆會產生不可重試的 `DbError.Adapter`。鎖定競爭（`BUSY` 或 `LOCKED`）允許重試。被中斷的陳述式會產生 `DbError.Cancelled`，而條件約束失敗則會帶有 SQLSTATE `23000`。

服務可使用 `DbError.is_retryable()` 來進行重試決策，並使用 `as_constraint_violation()` 取得結構化的條件約束失敗資訊。傳回的違規物件會公開 `kind()` 與 `detected_at()`，以及選擇性的 `column()` 與 `predicate()`。用戶端精化（refinement）會提供其欄位與述詞；伺服器端違規會從 SQLSTATE 推導其種類，並可能在 `predicate()` 中提供加引號的條件約束名稱。

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // 鎖定競爭；重試
    | DbLocked                     // 鎖定由另一筆交易持有
    | DbOutOfMemory
    | DbReadonly                   // 嘗試在唯讀連線上寫入
    | DbInterrupted                // 使用者取消
    | DbIoError(Text)              // 底層 VFS 失敗
    | DbCorrupt(Text)              // 頁面核對和 / 格式違規
    | DbFull                       // 磁碟已滿
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // 違反 API 合約（可呼叫的錯誤）
    | DbAuthDenied
    | DbBindRange(Int)             // 參數索引超出範圍
    | DbNotADatabase
    | DbCompileError(CompileError) // 剖析器 / 解析器 / 規劃器
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // 不支援的 SQL 功能
```

從 L6 錯誤映射至 `SqliteApiDbError` 是在 `db_error_from_conn` 中完成——L6 的 `ConnectionError.NotWritable` 會轉為 `DbReadonly`，`NotAdmin` 轉為 `DbAuthDenied`，以此類推。較低層級的 VDBE 執行錯誤則包裝於 `DbStmtError` 之下。

### 將 `DbError` 映射為 HTTP 回應（Weft） {#dberror-into-response}

`core.database.common.into_response` 為 `DbError` 實作了 `core.net.weft.error.IntoResponse`，使 HTTP 處理常式能傳回一致且公開安全的回應，而不會暴露原始 SQL 文字、廠商代碼或伺服器內部詳細資訊。來自用戶端精化（`RefinementViolated`）與伺服器 SQLSTATE `22xxx`/`23xxx` 代碼的條件約束違規優先於通用分類表：

| `DbError` 分類 | HTTP 狀態 | 回應主體 |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient`（`TimedOut`、`ConnectionFailed`、`PoolFailure`、可重試的 `QueryFailed` / `Adapter`） | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity`（`AuthFailed`） | `403 Forbidden` | `"access denied"` |
| `EcUpstream`（`DecodeFailed`、不可重試的 `QueryFailed` / `Adapter`） | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient`（`Cancelled`、`EncodeFailed`、`CkOther`） | `400 Bad Request` | 公開安全的 `DbError.message()` 摘要 |

透過泛型 `IntoResponse` 邊界轉換 `DbError` 值時，請將 `core.database.common.into_response.*` 與 `core.net.weft.error.IntoResponse` 一併掛載。[HTTP 回應橋接](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — 虛擬檔案系統 {#l0-virtual-filesystem}

`VfsProtocol` 協定抽象化了儲存層；正式程式碼與測試程式碼皆統一透過此介面溝通。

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

每個提供者會宣告其關聯型別 `File`。共享記錄型別 `OpenFlags`、`SyncFlags`、`DeviceFlags`、`Timestamp` 與 `ShmLockFlags` 會公開其欄位，以便提供者讀取請求與回報能力。`VfsError` 會公開 `kind` 與 `message` 供呼叫端處理儲存失敗。`flags_default`、`flags_rwc`、`flags_ro`、`sync_default`、`sync_full` 與 `device_flags_default` 則提供對應的初始值。

| 後端 | 用途 |
|------|------|
| `MemDbVfs` | 純記憶體內建實作，用於 `:memory:` 資料庫與 DST 執行 |
| `MockVfs` | 錯誤注入——`inject_crash_after_fsync(n)`、`inject_partial_write(offset, bytes)`、`set_disk_full_after(cap_bytes)`、`power_cycle()`、`num_blobs()`——用於確定性測試 |
| `PosixVfs` | Linux / macOS 後端（`@cfg(any(target_os = "linux", target_os = "macos"))`）；`open` + `pread` + `pwrite` + `fsync` + POSIX 諮詢性鎖定 |
| `Win32Vfs` | Windows 後端（位於 `l0_vfs/win32_vfs.vr` 的 `@cfg(target_os = "windows")`）；同步 Windows 檔案控制代碼 VFS，重新匯出 `file_vfs.{FileVfs, DatabaseFile}` |

### 五狀態 SQLite 鎖定 {#five-state-sqlite-locking}

SQLite 的檔案層級鎖定狀態機建模於 `core.database.sqlite.native.l0_vfs.locking`：

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (讀取)
    Shared --> Reserved: acquire_reserved (寫入意圖)
    Reserved --> Pending: acquire_pending (等待獨佔)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`、`SHARED_SIZE` 與 SQLite 檔案格式規格中的位元組偏移常數完全一致，因此磁碟上的配置可與 C-SQLite 雙向互通。

## L1 — 分頁器（actor） {#l1-pager-actor}

分頁器擁有頁面快取以及 WAL / 復原日誌。它作為受監督的 actor 運作——每次讀取 / 寫入 / `begin_tx` / `commit` 都會經過具型別信箱，這意味著：

- 並行讀取者可透過 WAL 共享快照而不互相阻塞。
- 格式錯誤的請求絕不會使 actor 發生 panic——不變量檢查會在變更提交前執行。
- 檢查點執行在自身的同層 actor 上運作；背壓透過 actor 的信箱大小傳遞，而非全域互斥鎖。

## L2 — 記錄層 {#l2-record-layer}

採用 varint 編碼的記錄，具備 SQLite 的「型別親和性」（type affinity）強制轉型規則（`TEXT`、`NUMERIC`、`INTEGER`、`REAL`、`BLOB`）。定序（collation）可透過 `Collation` 記錄結構（`CollationKind`、`UserCollationFn` 與 `CollationRegistry`）抽換；程式庫內建 `BINARY`、`NOCASE` 與 `RTRIM`。

## L4 — VDBE {#l4-vdbe}

VDBE 是暫存器 SSA 位元組碼虛擬機——與 SQLite 的 C 實作所使用的抽象機器相同。由 L5 編譯的程式透過 `PreparedStatement.step()` 在 L4 上執行，並傳回下列變體之一：

```verum
public type StepResult is
    | Done                              // 陳述式執行完成
    | Row(reg_start: Int, n_cols: Int)  // 資料列起始位置 + 欄位數；呼叫 column(i) 讀取
    | Yield                             // 協程讓出（遞迴 CTE、觸發器）
    | ExecError(code: Int, msg: Text);  // 延伸 SQLite 錯誤代碼 + 訊息
```

選用的 SSA 管線會使用 `lift_vdbe_to_ssa(&program)` 提升暫存器程式，並傳回 `Result<SsaProgram, Text>`。成功的程式可進一步最佳化或傳給 `lower_ssa_to_vdbe`。在分支或迴圈處，暫存器讀取會使用實際進入該區塊的邊緣所傳來的值。在首次寫入前進行的暫存器讀取會使用來自 `VdbeState` 的初始值。全新狀態會將暫存器初始化為 SQL `NULL`，且 `set_reg` 可在執行前提供明確輸入。若遇到不支援的操作（例如位置參數繫結），提升過程會傳回包含指令位址的錯誤。

### 內建 SQL 函式與發行中繼資料 {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` 將 SQLite 的內建 SQL 函式目錄組織在單一線路代碼權威（`builtins.registry`）與分派器（`builtins.dispatch.eval_scalar`）之後：

| 模組 | 涵蓋範圍 |
| --- | --- |
| `builtins.registry` | `ScalarKind` 線路代碼雙射（`kind_code` / `kind_from_code`）、不分大小寫的 `kind_from_name` 別名（`substring`、`power`、`ceiling`）、`Arity` 驗證與 `AggregateKind` 分類體系 |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>`，將 VDBE `ScalarFn` 作業碼路由至字串、數值、數學、中繼資料與日期時間函式家族（包含 `KNotLike` 反轉與 `KAbs` 的 `Int64.MIN` 溢位錯誤） |
| `builtins.string_fns` | `length`、`lower`/`upper`、從 1 起算索引的 `substr`、1 引數與 2 引數 `trim`/`ltrim`/`rtrim`、`replace`、`instr`、`hex`/`unhex`、`unicode`/`char_from_codepoints`、`concat`/`concat_ws`、`sql_quote`、`like`（支援 `ESCAPE`）、`glob` 與 `soundex` |
| `builtins.numeric_fns` | `abs`、`round`、`sign`、`coalesce`、`ifnull`、`nullif`、純量 `min_var`/`max_var`、`iif`、`RngState`（`random`/`random_blob`）、`zero_blob` 與 `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | 具備定義域錯誤回傳 `RNull` 語意的 IEEE 數學內建函式（`pi`、`sqrt`、`ceil`、`floor`、`trunc`、`exp`、`ln`、`log`/`log2`/`log10`、`pow`、`modulo`、三角函式、反三角函式、雙曲函式、`degrees`/`radians`） |
| `builtins.aggregate_fns` 與 `builtins.window_fns` | 針對 `COUNT`、`SUM`、`AVG`、`MIN`、`MAX`、`TOTAL`、`GROUP_CONCAT`、`STRING_AGG` 的具狀態累加器，以及視窗框函式（`ROW_NUMBER`、`RANK`、`DENSE_RANK`、`PERCENT_RANK`、`CUME_DIST`、`NTILE`、`LAG`、`LEAD`、`FIRST_VALUE`、`LAST_VALUE`、`NTH_VALUE`） |
| `builtins.datetime_fns` 與 `builtins.meta_fns` | 外推格里曆 `Calendar`／儒略日轉換、ISO-8601 剖析、`date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`、日期修飾詞、`typeof_value`、版本字串與 `MetaCtx` DML 計數器 |
| `builtins.json_fns` 與 `builtins.json_path` | JSON1 剖析／驗證／擷取（`json_valid`、`json_canonical`、`json_type`、`json_array_length`、`json_extract`、`json_array`、`json_object`、`json_quote`）、路徑文法（`parse_path`）、純變更函式（`SmSet`/`SmInsert`/`SmReplace`、`apply_remove`）與 RFC 7396 `apply_patch` |

同層建置中繼資料位於 `core.database.sqlite.native.distribution` 下：`version`（`DistributionVersion`、`loom_version`、`version_string`、`sqlite_version_compat`、`precedes`/`at_least`）、`features`（`FeatureFlag`、`loom_features`、`enabled_features`、不分大小寫的 `feature_enabled`/`feature_lookup`，預設停用 `ENABLE_LOAD_EXTENSION`）與 `manifest`（`BuildManifest`、`manifest_default`、`has_feature`、`one_line_summary`）。

## L5 — SQL 前端 {#l5-sql-frontend}

經典管線：詞法分析器 → 剖析器 → AST → 解析器（名稱繫結 + 型別親和性）→ 規劃器（搜尋空間成本模型）→ 程式碼產生器（VDBE 位元組碼）。支援的 SQL 語法範圍如下：

| 類別 | 支援語法 |
|------|----------|
| DDL | `CREATE TABLE`、`DROP TABLE`、`CREATE INDEX`、`DROP INDEX` |
| DML | `INSERT`、`UPDATE`、`DELETE`、`SELECT`（聯結、子查詢、CTE） |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`、`COMMIT`、`ROLLBACK` |
| 運算式 | 算術、比較、`IS NULL`、`IN (…)`、`CASE … WHEN`、內建純量函式 |

原生 SQL 剖析器在 `INSERT` 中接受 `ON CONFLICT … DO NOTHING` 與 `ON CONFLICT … DO UPDATE SET …`。它會保留衝突子句的順序、其 `WHERE` 述詞以及如 `excluded.name` 等運算式。透過原生資料庫執行這兩種形式時，會在任何資料列異動前傳回規劃錯誤。

延伸 SQL 功能（遞迴 CTE、`WITHIN GROUP`、`OVER (…)`、FTS、RTree）透過 `core.database.sqlite.native` 目錄公開——引擎會辨識關鍵字形狀並傳回結構化的*不支援功能*診斷訊息，使呼叫端能夠偵測並採取備援方案，而非在查詢中途崩潰。

## L6 — 工作階段 {#l6-session}

`SqliteNativeConnection` 持有：

- 開啟的 `SqliteFile`（透過 L0）
- 分頁器控制代碼（actor 參考）
- `SchemaCache` — 記憶體內的資料表 / 索引 / 觸發器目錄，由 DDL 更新
- 交易狀態（追蹤 `TxMode.TmAutocommit` / `TmDeferred` / `TmImmediate` / `TmExclusive` 的 `TxState`）

`PreparedStatement.sql_text()` 會從已編譯的程式中借用原始 SQL，並在陳述式重設之間保留空白字元與註解。SQLite 會在準備陳述式時依據連線的目錄解析每個資料表名稱。讀取、插入、更新與刪除會定址至該資料表的資料列。複合查詢可在同一連線上讀取多個資料表。每個預備陳述式會讀取其資料表根節點之記憶體內資料列的快照。關閉或重新開啟游標會保留該陳述式的變更。當手動寫入器達到 `StepResult.Done` 後，將陳述式傳給 `Database.flush_statement`；成功時會傳回該陳述式。失敗的陳述式會維持連線資料列不變。若另一個陳述式已變更相同的根節點，請從最新的資料列重新準備寫入器。

連線的交易 API 會在復原時還原其記憶體內資料列，並在提交時保留它們。記憶體內游標以位置識別資料表資料列；刪除前面的資料列可能會改變該資料列回報的 ROWID。

### 虛擬資料表提供者 {#virtual-table-providers}

提供者實作來自 `core.database.sqlite.native.vtabs.protocol` 的 `VirtualTable`。其 `create` 與 `connect` 方法會傳回描述欄位、親和性及哪些欄位為隱藏欄位的 `VtabSchema`。在 `best_index` 中，提供者會從 `IndexInfo` 讀取條件約束與請求的排序方式（使用來自 `vtabs.index_info` 的輔助函式：`add_constraint`、`add_order_by`、`use_constraint`、`op_name` 與 `count_usable`）。對於每個接受的條件約束，它會設定對應的 `constraint_usage` 項目。正數的 `arg_slot` 會指派從 1 開始編號的引數給游標的 `filter` 方法；零則保留該條件約束不使用。僅當游標自身強制執行該條件約束時才設定 `omit`。

`vtabs.registry` 維護逐連線的模組繫結（`registry_with_builtins` 預先註冊 `dbstat`、`generate_series`、`pragma_table_info`、`pragma_index_list`、`pragma_index_info`、`pragma_foreign_key_list`、`json_each` 與 `json_tree`，並支援不分大小寫的 `find` 以及使用者 `register`）。內建虛擬資料表實作隨附於 `core.database.sqlite.native.vtabs` 下：`generate_series`（帶有隱藏欄位 `start`/`stop`/`step` 的遞增／遞減整數序列）、`csv`（RFC-4180 `parse_row_at`/`parse_all`、`options_tsv`、具標頭感知的 `infer_schema` 與 `CsvCursor`）、`dbstat`（逐分頁統計結構描述與游標）、`json_each`（`json_each` 直接子項游標與 `json_tree` 遞迴游標）、`pragma_table`（內省 PRAGMA 的結構描述／游標包裝器）、`rtree`（記憶體內 N 維空間索引），以及 `fts5`（多區段倒排索引全文檢索，具備 `simple`、`porter`、`unicode61` 與 `trigram` 斷詞器、透過 `merger` 進行的層級壓實、含 BM25 排序的 `MATCH` 查詢求值、墓碑（tombstone）DML 回收，以及 `highlight`/`snippet`/`bm25_for_row` 輔助函式）。

### Loom 執行期、維護與驗證子系統 {#loom-subsystems}

`core.database.sqlite.native` 底下另有數個獨立的純 Verum 子系統，涵蓋查詢規劃、檢視表、統計資料、觸發器、線上備份、完整性檢查、空間回收（vacuum）、掛鉤分派、確定性模擬與差異測試：

| 子系統 | 模組 | 介面範圍 |
| --- | --- | --- |
| **`planner_cost`** | `cost`、`stats`、`selectivity`、`join_order`、`explain` | `AccessMethod` 成本模型（`estimate_full_scan`、`estimate_rowid_lookup`、`estimate_index_seek`、`estimate_index_range`、`estimate_covering_index`）、`TableStats`/`IndexStats`/`StatsRegistry`、`PredicateKind` 選擇率組合子、`greedy`/`dp_choose` 聯結順序，以及 `ExplainBuilder` |
| **`views`** | `spec`、`store` | `ViewDef` 中繼資料（暫存／結構描述作用域與明確欄位別名數量）以及逐連線的 `ViewStore` 註冊（支援 `IF NOT EXISTS` 處理的 `add`、`lookup`、`names` 與 `drop_named`） |
| **`statistics`** | `stat1`、`histogram`、`analyze`、`selectivity` | `sqlite_stat1` 前綴重複資料表（`Stat1Row`、`Stat1Table`）、`sqlite_stat4` 累計樣本直方圖（`Stat4Histogram`）、多資料表 `AnalyzeEngine` 狀態機，以及 `PredicateShape` 選擇率估計（`estimate_with_stat1`、`estimate_with_stat4`、`combine_and`、`combine_or`） |
| **`triggers`** | `spec`、`store`、`fire` | `TriggerTiming`/`TriggerEvent`（包含 `UPDATE OF` 欄位篩選器）、`TriggerStore` 查詢與卸除、`RowBinding` `OLD`/`NEW` 驗證、`RAISE(...)` 衝突動作，以及遞迴深度防呆檢查 |
| **`backup`** | `state`、`policy`、`progress` | 具備重讀復原的 `BackupEngineHandle` 階段狀態機（`Initialised` → `Streaming` → `Done`/`Failed`）、`ThrottlePolicy` 實作（`UnlimitedThrottle`、`BoundedPagesThrottle`、`AdaptiveThrottle`），以及 `ProgressTracker` ETA 快照與單行 `render` |
| **`integrity`** | `error`、`mode`、`report`、`engine` | 歸類於五個 `ErrorClass` 分組中的十五變體 `IntegrityError` 分類體系、`CheckMode` 篩選（`integrity_check`、`quick_check`、`foreign_key_check`、`cell_size_check`）、`IntegrityReport` 統計計數，以及分階段 `IntegrityEngine` 執行 |
| **`vacuum`** | `mode`、`incremental`、`relocator`、`engine` | `AutoVacuumMode`／`VacuumOp` 權限矩陣（`NONE`、`FULL`、`INCREMENTAL`）、LIFO `IncrementalSession` 可用空間串列修剪、`Relocator` 分頁指標重新對應，以及完整 VACUUM `Engine` 階段狀態機 |
| **`hooks_api`** | `op`、`registration`、`engine`、`callback_registry`、`dispatcher` | `UpdateOp`（`SQLITE_INSERT`/`UPDATE`/`DELETE`）、跨六種掛鉤類型的 `HooksEngine` 槽位交換控制代碼註冊，以及跨全部八個掛鉤槽位的 `HookCallbacks` 具型別分派 |
| **`dst`** | `seed`、`op`、`fault`、`generator`、`oracle`、`harness`、`bridge` | 可重現的 xoshiro256** `DstSeed`、`DbOp`/`DstOpStream`、`Fault`/`FaultSchedule`（`FaultPowerLoss` 優先）、`DstGenerator`、持久性／原子性 `Oracle`、`DstHarness`，以及與儲存無關的 `bridge.drive`（在分頁器層級 VFS 錯誤注入仍持續開發期間以執行重播模式運作） |
| **`differential`** | `case`、`result`、`compare`、`oracle` | `DifferentialCase` 前置設定與模式定義、`RunResult` 資料列與副作用快照、四模式 `compare`（`CmExactRows`、`CmRowsetEquivalent`、`CmErrorClass`、`CmSideEffect`），以及 `DifferentialOracle` 差異摘要 |
| **`auth`** | `action`、`decision`、`dispatch` | `AuthAction` 格式化與 DML/DDL/中繼資料/讀取述詞、`AuthDecision` 優先順序（`Deny > Ignore > Allow`），以及內建 `AllowAll`/`AuthReadOnly` 掛鉤的 `Authorizer` |
| **`bind`** | `error`、`param`、`index`、`bindset` | `BindError` SQLite 代碼、六變體 `TypedParam`（包含 `TpZeroBlob`）、五種形式的 `ParamIndex` 槽位去重，以及 `BindSet` 繫結／重設／清除強制檢查 |
| **`export`** | `value`、`schema_dump`、`data_dump`、`restore` | `ExportValue` SQL 常值呈現與 `from_sql_value` L6 橋接、依相依順序排列的 `dump_schema`、`DfInsert`/`DfCsv`/`DfJsonl` 資料列輸出器，以及可辨識引號與註解的 `RestoreEngine` |
| **`uri`** | `decode`、`params`、`parser` | RFC 3986 `percent_decode`、`UriOpenMode`/`CacheMode`/`UriParams` 查詢參數袋合併，以及 `file:` URI 解析 |
| **`text_encoding`** | `kind`、`bom`、`detect_encoding` | `TextEncoding` SQLite 常數、UTF-8/UTF-16LE/UTF-16BE BOM 偵測，以及無 BOM 情境下的空位元組編碼啟發式判斷 |
| **`datetime`** | `instant`、`julian`、`iso`、`modifier`、`format` | 毫秒級 `DatetimeInstant`、Fliegel–Van Flandern 儒略日轉換、ISO-8601 解析／呈現、14 種 SQLite 日期修飾詞，以及 `strftime` 格式化 |
| **`explain`** | `query_plan`、`vdbe_row`、`formatter` | `QueryPlanTree` 森林、`VdbeExplainTable` 操作碼表，以及與 CLI 相容的 `format_query_plan`/`format_vdbe` 呈現器 |
| **`limits`** | `dimension`、`policy`、`breach`、`tracker` | 七項 `LimitDimension` 上限、`Permissive`/`SoftWarn`/`Strict` 策略、`BreachJournal`，以及 `LimitTracker` 配額檢查 |
| **`sql_render`** | `literal`、`expand`、`normalize` | SQL 常值跳脫、位置／編號 `?` 預留位置展開（`sqlite3_expanded_sql`），以及計畫快取查詢正規化（`sqlite3_normalized_sql`） |
| **`txn`** | `state`、`autocommit`、`engine` | `TxnState`（`NONE`/`READ`/`WRITE`）、`AutocommitFlag`，以及跨附加資料庫的逐結構描述 `TxnEngine` 追蹤 |
| **`column`** | `spec`、`value`、`coerce`、`row` | `ColumnSpec`/`ColumnSpecList` 中繼資料、五類 `ColumnValue`、SQLite `to_int64`/`to_double`/`to_text`/`to_blob` 型別強制轉換，以及 `ResultRow` 存取子 |
| **`journal_mode`** | `mode`、`semantics`、`transition` | 六種 `JournalMode` 變體（`delete`/`truncate`/`persist`/`memory`/`wal`/`off`）、當機安全與並行述詞，以及 `TransitionPlan` 步驟排序 |
| **`lockfile`** | `region`、`state`、`transition` | SQLite 1 GiB 位元組範圍鎖定常數（`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`）、五狀態 `LockState` 階層，以及 `LockTransitionPlan` 合法性／操作推導 |
| **`log`** | `level`、`record`、`sink`、`engine` | `SqliteLogLevel` 對應（`notice`/`warning`/`error`）、`LogSink` 臨界值篩選器，以及 `LogEngine` 有界環形緩衝區分派（`sqlite3_log`） |
| **`complete`** | `state`、`scanner`、`engine` | 可辨識引號、註解與 `CREATE TRIGGER ... BEGIN ... END;` 巢狀深度的 `sqlite3_complete_bytes` SQL 陳述式完整性掃描器 |
| **`concurrency`** | `busy`、`deadlock`、`pool`、`snapshot`、`thread_safety` | `BusyPolicy`（`NoRetry`、`ConstantRetry`、`ExponentialRetry`）、DST `WaitForGraph` 循環偵測器、帶 ABA 戳記的 LIFO `DbConnectionPool`、WAL `SnapshotTable`，以及 `ThreadSafetyMode` 標記 |
| **`profiler`** | `nodestat`、`opstat`、`session`、`report` | 逐計畫節點的 `NodeStatTable`、逐操作碼的 `OpStatTable`、`ProfileSession` 執行堆疊，以及 `EXPLAIN ANALYZE` 文字呈現器 |
| **`shadow_tables`** | `autoindex`、`master`、`sequence`、`temp` | `sqlite_autoindex_<table>_<n>` 產生器、`MasterTable`（`sqlite_master`）、`SequenceTable`（`sqlite_sequence` `AUTOINCREMENT`），以及 `TempMasterTable`（`sqlite_temp_master`） |
| **`status`** | `kind`、`counter`、`database`、`process`、`stmt` | 高水位 `StatusCounter`/`CounterPair` 與 SQLite C-API 遙測（`DbStatus`、`ProcessStatus`、`StmtStatus`），支援隔離的 `read_and_reset` |
| **`dbstat`** | `page_stat`、`table_info`、`index_info`、`foreign_key_info`、`series` | B-tree 分頁使用率資料列（`DbStatTable`）、`pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` 結構描述集合，以及串流式 `generate_series`（`SeriesCursor`） |
| **`rtree`** | `bbox`、`node`、`split`、`tree`、`query` | N 維 `BoundingBox` 幾何體、葉／內部 `RNode` 覆蓋最小包圍盒（MBB）、Guttman `quadratic_split`、`RTree` 插入／搜尋／刪除，以及 `RangeQuery` 模式 |
| **`vtab_helpers`** | `distinct`、`in_iter`、`nochange`、`on_conflict`、`overload` | 虛擬資料表 `DistinctHint` 代碼、`sqlite3_vtab_in_first`/`_in_next` 疊代器、`NoChangeSignal`、`OnConflictAction`，以及 `OverloadRegistry` |
| **`config`** | `global_op`、`db_op`、`value`、`engine` | `SQLITE_CONFIG_*` 與 `SQLITE_DBCONFIG_*` 操作碼分類體系、具型別 `ConfigValue` 強制轉換，以及初始化前／執行中／關閉階段的 `ConfigEngine` 閘門 |
| **`incrblob`** | `flags`、`error`、`handle`、`engine` | `BlobOpenMode`（`ro`/`rw`）、`BlobError` 錯誤碼、`BlobHandle` 邊界／重開追蹤，以及 `BlobEngine` 讀寫驗證 |
| **`load_extension`** | `entry_point`、`policy`、`request`、`engine` | 預設 `sqlite3_<stem>_init` 符號推導、獨立的 C 層級／SQL 層級 `LoadExtPolicy` 開關、`AutoExtensionRegistry`，以及 `LoadEngine.gate` |
| **`rbu`** | `stage`、`progress`、`outcome`、`handle` | 可續傳批次更新（RBU）`RbuStage`（`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`）、單調遞增 `BpProgress` 計數器、執行結果與 `Rbu` 控制代碼 |
| **`recover`** | `config`、`stats`、`outcome`、`handle` | `SQLITE_RECOVER_*` 選項（`LOST_AND_FOUND`、`FREELIST_CORRUPT`、`ROWIDS`、`SLOWINDEXES`）、`RecoveryStats` 計數器、復原結果與 URI／回呼 `Recover` 控制代碼 |
| **`wal_index`** | `header`、`hash`、`reader`、`state` | 48 位元組雙副本 `WalIndexHeader` 序列化、8192 槽 `HashGroup` 分頁至訊框對照表、5 槽 `ReaderMarks` 低水位追蹤，以及 `WalIndexState` |
| **`fuzz`** | `mutation`、`corpus`、`crash`、`grammar`、`format`、`wal` | SQL 文法、檔案格式位元組與 WAL 訊框變異器（`Mutator`）、具老化機制的 `Corpus` 語料庫，以及依簽章去重的 `CrashBucket` |
| **`opcode_catalog`** | `metadata`、`operand_shape`、`effects`、`error_codes` | 凍結的 VDBE `OpcodeKind` 線路代碼／名稱表、`OperandShape` 槽位配置、純度／DML／提升 `Effects`，以及 `OpcodeErrorCode` → `OpcodeDbError` 對應 |
| **`result_codes`** | `changeset`、`checkpoint`、`function`、`vtab` | SQLite C-API `SQLITE_CHANGESET_*`、`SQLITE_CHECKPOINT_*`、`FunctionFlagBits`（`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`）與 `SQLITE_INDEX_CONSTRAINT_*` 代碼 |
| **`test_vectors`** | `varint`、`record_encoding`、`wal_checksum`、`btree_cell` | 針對 1–9 位元組 varint、記錄序列型別、WAL 累計校驗和，以及 B-tree 葉／內部儲存格的規範線路格式參考測試向量 |
| **`window_frame_api`** | `frame_unit`、`frame_bound`、`exclude_clause`、`frame_spec` | SQL 視窗框單位（`ROWS`/`RANGE`/`GROUPS`）、邊界、`EXCLUDE` 策略、`is_well_formed` 驗證，以及全分割區快速路徑述詞 |
| **`errors`** | `code`、`message`、`engine` | 主錯誤碼與 32 位元 `ExtendedCode` 封裝（`ExtIoErrRead`/`Write`）、`SqlErrorMessage` 剖析偏移量／系統 errno，以及 `sqlite3_err*` 存取子 |
| **`changes`** | `counter`、`engine`、`snapshot` | 逐連線的 `ChangeCounter`（直接 + 輔助資料列、`last_insert_rowid`）、32/64 位元 `sqlite3_changes*` 包裝器，以及 `ChangeSnapshot` 差異 |
| **`busy_timeout`** | `handler`、`timeout`、`engine` | `BusyHandlerKind`/`BusyDecision`、SQLite 漸進式退避排程（`sleep_ns_for_attempt`），以及單槽 `BusyEngine` 處理常式替換 |
| **`close_api`** | `mode`、`state`、`engine` | `CloseMode`（`CmStrict`/`CmDeferred`）、`ConnectionState`（`CsLive`/`CsZombie`/`CsClosed`），以及 `CloseEngine` 的 `SQLITE_BUSY` 與 `close_v2` 排空語意 |
| **`deserialize`** | `flags`、`image`、`engine` | `SQLITE_DESERIALIZE_*` `FlagSet`、1 起算分頁 `DbImage`、補零 `SerializeEngine`，以及 `DeserializeEngine` 驗證／唯讀優先順序 |
| **`memory_stats`** | `counter`、`engine`、`release` | `MemoryCounter` 軟／硬堆積上限、`sqlite3_memory_used`/`highwater` 重設包裝器，以及 `RelaxationAttempt` 釋放配額追蹤 |
| **`autovacuum_pages_api`** | `request`、`decision`、`engine` | `AutoVacuumRequest` 空閒分頁比例計算、`DecisionOutcome`（`default_policy`/`threshold_policy`），以及 `AutoVacuumEngine` 回呼呼叫 |
| **`backup_api`** | `handle`、`outcome`、`request` | `BackupHandle` 分頁數進度追蹤、`BackupOutcome`（`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`），以及 `BackupStepRequest`（`from_n_pages`） |
| **`bind_pointer`** | `tag`、`handle`、`engine` | 熟知 SQLite 指標標籤（`carray`/`json`/`regexp`/`series`）、`TagRegistry`、`TypedPointer`，以及 1 起算標籤閘門 `BindPointerEngine` |
| **`changegroup`** | `group`、`ingest`、`outcome` | 結構描述感知的 `Changegroup` 資料表／大小追蹤、`IngestKind`（`IkBuffered`/`IkIterator`），以及 `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`、`iter_state`、`apply` | `ChangeOp`（`INSERT`/`UPDATE`/`DELETE`）欄位表述詞、`IteratorState`、`FilterVerdict`、`ApplyFlags`，以及 `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`、`progress`、`request` | `AutoCheckpoint` 分頁臨界值觸發器（預設 1000 頁）、`CheckpointProgress` 剩餘訊框計算，以及 `CheckpointRequest` |
| **`context_api`** | `auxdata`、`result`、`context` | `AuxRegistry` 逐引數控制代碼槽位、`FnResult` 變體，以及 `FunctionContext`（`sqlite3_aggregate_context`、auxdata、`sqlite3_result_subtype`） |
| **`create_collation`** | `spec`、`needed`、`outcome` | `CollationSpec` UTF-8/UTF-16／惰性描述子、`NeededHook`/`NeededOutcome`，以及 `validate` 編碼檢查 |
| **`create_function`** | `kind`、`spec`、`outcome` | `FunctionKind`（`FkScalar`/`FkAggregate`/`FkWindow`）、`FunctionSpec`/`pure_spec`，以及 `validate_n_arg`（`-1..=127`）檢查 |
| **`cte_api`** | `materialization`、`definition`、`clause` | `MaterializeHint`（`MATERIALIZED`/`NOT MATERIALIZED`）、`CteDefinition` 欄位／遞迴中繼資料，以及 `WithClause` 查詢／重複檢查 |
| **`exec`** | `callback`、`row`、`engine` | `CallbackDecision`（`CdContinue`/`CdAbort`）、具型別 `ExecRow`/`ExecColumn` 記錄，以及 `ExecOutcome`（`EoOk`/`EoAborted`/`EoError`） |
| **`file_control`** | `opcode`、`request`、`result` | `FileCtrlOp`（`SQLITE_FCNTL_*`）操作碼／可寫性、`FileCtrlRequest`，以及 `FileCtrlResult` VFS 鏈串聯傳遞（`should_cascade`） |
| **`filename_api`** | `filename`、`uri`、`engine` | `FilenameHandle` 附屬檔案衍生（`-journal`、`-wal`、`-mj`）、有序 `UriParameters`，以及 `sqlite3_uri_{parameter,boolean,int64,key}` 存取子 |
| **`finalize`** | `action`、`outcome` | `FinalizeAction`（`FaFinalize`/`FaReset`/`FaClearBindings`）繫結保留規則，以及 `FinalizeOutcome` 黏性末步錯誤折疊 |
| **`free_api`** | `ptr`、`engine` | `OpaqueHandle` NULL 哨兵值，以及具備硬上限 OOM 保護的 `FreeEngine`（`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`） |
| **`freelist_api`** | `kind`、`trunk` | `FreePageKind`（`FkTrunk`/`FkLeaf`）、8 位元組標頭／4 位元組槽位主幹分頁容量（`max_leaves_in_trunk`），以及 `TrunkHeader` 幾何結構 |
| **`fts5_api`** | `api`、`registration` | `Fts5Api` 虛擬表版本把關（v2 斷詞器需 `iVersion >= 3`）以及具備重複檢查的 `Fts5Registry` 斷詞器／輔助函式登錄表 |
| **`fts5_ranking_api`** | `params`、`score` | `Bm25Params`（`k1=1.2`、`b=0.75`）驗證以及 `idf_rank`、`term_score`、`accumulate` 與反向 `sqlite_polarity` BM25 評分 |
| **`full_outer_join_api`** | `join_kind`、`pair`、`plan` | `JoinKind` 保留／重排門檻、`JoinAliasPair` ON/NATURAL 建構器，以及 `JoinStrategy`（FULL OUTER JOIN 使用 `JsLeftThenRightFillup`） |
| **`generated_col_api`** | `storage`、`spec` | `GenStorage`（預設 `VIRTUAL` 對比消耗磁碟空間的 `STORED`）與 `GeneratedColSpec` 條件約束資格（`allowed_in_constraint`） |
| **`get_table_api`** | `matrix`、`engine` | `ResultMatrix` 標頭／列儲存（`(nRow + 1) * nColumn` 扁平化儲存格）以及 `sqlite3_get_table` / `sqlite3_free_table` 元數驗證 |
| **`having_clause_api`** | `reference`、`rule` | `ExprRefKind` 分類以及拒絕裸欄位與無 GROUP BY 非彙總 HAVING 子句的 `HavingClauseVerdict`（`classify`） |
| **`hot_journal_detector`** | `signal`、`verdict` | `HotJournalSignal` 探測以及五態 `HotJournalVerdict`（`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`）重播決策 |
| **`identifier_quote_api`** | `style`、`classify` | `QuoteStyle`（SQL-92 `"..."`、MSSQL `[...]`、MySQL `` `...` ``）跳脫規則、分隔符號 `classify`，以及 `bare_is_valid` 識別字語法 |
| **`index_key_sort_api`** | `nulls_policy`、`key_column` | `NullsPolicy`（`NULLS FIRST`/`LAST`/`DEFAULT`）ASC/DESC 解析、`compare_null_vs_val`，以及 `KeyColumn` 排序／定序建構器 |
| **`index_variants`** | `kind`、`descriptor`、`estimator` | `IndexKind`（`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`）、`IndexDescriptor` 覆蓋率／格式化，以及 `CostAdjustment` 規劃器排序 |
| **`initialize`** | `phase`、`engine` | `InitPhase`（`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`）以及冪等 `InitEngine` / `drive_full` 子系統啟動 |
| **`integer_overflow_api`** | `policy`、`arithmetic` | `OverflowPolicy`（`OpPromoteReal`/`OpWrap`/`OpError`）預設策略與精確 `Int64` `add`/`sub`/`mul`/`div`/`neg` 溢位探測（含 `INT64_MIN`） |
| **`integrity_walker_api`** | `finding`、`walker` | 八變體 `FindingKind` 結構／邏輯嚴重度分級以及 `WalkerIntegrityReport` `PRAGMA integrity_check` 結果列累積 |
| **`interrupt`** | `token`、`engine` | `InterruptReason`/`InterruptToken` 狀態機（`ItArmed` → `ItFiring` → `ItServed`）、`sqlite3_interrupt`/`is_interrupted` 以及 `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`、`engine` | 單調奈秒級 `Deadline`（`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`）與一次性觸發的 `DeadlineEngine` 節拍驅動器 |
| **`io_methods`** | `method_set`、`version` | `sqlite3_io_methods` v1/v2/v3 能力集合（`supports_wal`、`supports_mmap`）與 `IoMethodsVersion` 一致性驗證 |
| **`iter`** | `outcome`、`cursor`、`collect` | `RawStepOutcome`（`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`）、`StmtCursor` 終態防呆檢查以及 `step_once`/`collect_all` 驅動器 |
| **`journal_header_api`** | `constants`、`header` | 28 位元組回滾日誌標頭魔術數字（`0xD9D505F920A163D7`）、2 的次方磁區／分頁驗證以及 `0xFFFFFFFF` 未知長度哨兵值 |
| **`json1_fn_taxonomy`** | `kind`、`entry` | 五類 `JsonFnKind` 純度／輸出分類與具固定／可變參數元數檢查的 16 函式 SQLite JSON1 `FnEntry` 登錄表 |
| **`json_each_api`** | `mode`、`row_shape` | `WalkMode`（`json_each` 對比遞迴 `json_tree`）、`JsonTypeName` 容器／純量述詞以及 8 欄 `WalkRow` 中繼資料 |
| **`json_path_api`** | `segment`、`path` | `PathSegment`（`$`、`.key`、`[n]`、`[#-n]`、`.**`）與 `JsonPath` 良構性檢查、萬用字元偵測以及具體路徑把關 |
| **`json_subtype`** | `tag`、`dispatch` | `'J'`（`0x4A`）子型別標籤、`JsonbKind` 4 位元半位元組（`0x0..0xF`）以及 `FunctionFlags` 子型別傳播／剝除規則 |
| **`jsonb_binary_format`** | `element`、`header` | 13 變體 `JsonbElementType` 半位元組分類體系以及具空酬載檢查的 1 位元組內嵌／1-2-4-8 位元組延伸 JSONB `Header` 編解碼器 |
| **`keyword_api`** | `table`、`engine` | 穩定的大寫 SQLite 關鍵字表（`keywords`、`keyword_count`）與不分大小寫且有長度邊界的 `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`、`entry` | `KeywordClass`（`KcFullReserved`/`KcContextReserved`/`KcFallback`）、文法位置可用性以及不分大小寫的 `find` |
| **`limits_api`** | `category`、`budget` | 全部 12 項 `SQLITE_LIMIT_*` 類別、`default_hard_max` 上限以及逐連線 `LimitBudget.sqlite3_limit` 查詢／下調／鉗制語意 |
| **`lookaside_allocator_api`** | `config`、`stats` | `LookasideConfig`（預設 120 KB、雙尺寸模式、槽位適配檢查）與 `LookasideStats` 命中率、耗盡與峰值追蹤 |
| **`malloc_fault_injection`** | `schedule`、`engine` | 確定性 ENOMEM 測試排程（`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`）與 `FaultEngine.tick` 錯誤計數器 |
| **`master_btree_meta`** | `meta`、`row` | 資料庫標頭 `MetaSlot` 索引（`0..7`、`15`）、`WITHOUT ROWID` 結構描述格式檢查以及 `sqlite_schema` `SchemaRow`／自動索引述詞 |
| **`math_fn_package`** | `kind`、`registry` | 七個 SQLite 數學函式分組（`MathKind`）與支援可變參數 `log` 元數查詢的 30 筆 `MathEntry` 登錄表 |
| **`mem_methods`** | `vtable`、`stats`、`engine` | `sqlite3_mem_methods` 可行性檢查（`is_viable`/`missing_methods`）、`MemMethodStats` 記帳統計以及 8 位元組 `default_roundup` |
| **`memdb_vfs_api`** | `policy`、`uri` | `MemdbPolicy` 最大大小／不可變上限（`fits`、`set_max_bytes`）與 `MemdbOpenSpec` `:memory:` / `file:/memdb` URI 快取模式剖析 |
| **`mmap_region_api`** | `policy`、`region` | `MmapPolicy` `SQLITE_MAX_MMAP_SIZE` 上限鉗制與 `MmapRegion` 偏移量／範圍包含及重疊幾何檢查 |
| **`mutex`** | `kind`、`state`、`methods` | 十一種 `MutexClass` SQLite 代碼、`MutexState` 快速對比遞迴所有權規則，以及 `MutexMethods`（`NoopMethods`/`TrackingMethods`） |
| **`mutex_assertions`** | `mode`、`engine` | `BuildMode`（`BmDebug`/`BmRelease`）與 `MutexAssertEngine` 的 `sqlite3_mutex_held` / `sqlite3_mutex_notheld` 除錯檢查對比發行模式空操作 |
| **`next_stmt`** | `stmt_list`、`engine` | 依插入順序維護的 `StmtList` 運作中陳述式登錄表與 `sqlite3_next_stmt` / `walk_all` 連線陳述式走訪 |
| **`omit_join_ordering`** | `reason`、`lattice` | 七種重排屏障 `Reason` 變體（`CROSS JOIN`、外部聯結、具體化 CTE）與位元圖格 `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`、`target`、`result` | `SQLITE_OPEN_*` `OpenV2Flags` 驗證、`OpenTarget`（`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`）解析與 `OpenResult` 結果封裝 |
| **`os_init_api`** | `phase`、`engine` | `OsPhase`（`OsFresh`/`OsInitialised`/`OsTornDown`）與 `OsInitEngine` 冪等 `sqlite3_os_init` / `sqlite3_os_end` 呼叫追蹤 |
| **`overflow_page_api`** | `layout`、`chain` | 4 位元組溢位分頁標頭幾何（`usable_payload`、`max_local`/`min_local`、`inline_bytes_for_overflow`）與 `OverflowCursor` 分頁數計算 |
| **`page_struct`** | `extra`、`page` | `SQLITE_CONFIG_PCACHE_HDRSZ` 8 位元組 `round_up` 對齊（`ExtraSlot`）與 `PcachePage` 配置／額外槽位述詞 |
| **`pager_state_machine`** | `state`、`transition` | 七種 `PagerState` 鎖定／讀取／寫入不變量與 `PagerEvent` `step` 狀態轉移（`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`） |
| **`partial_index_api`** | `spec`、`applicability` | `PartialIndexSpec` 述詞／元數中繼資料與三值 `Applicability`（`AppUsable`/`AppUnusable`/`AppInconclusive`）分類 |
| **`pcache_api`** | `page_slot`、`cache`、`engine` | `PageSlot` 固定／髒頁／可驅逐旗標、LRU `PCache` 驅逐／截斷與 `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` 門面介面 |
| **`pcache_dirty_list`** | `state`、`list` | 四態 `DirtyState`（`clean`/`dirty`/`writing`/`pinned`）與 MRU/LRU `DirtyList` `touch`、`first_evictable` 及刷寫計數 |
| **`pcache_methods`** | `flags`、`vtable`、`engine` | `CreateFlags`/`FetchDemand`（`0`/`1`/`2`）、`sqlite3_pcache_methods2` `PcacheMethodSet` 可行性與 `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`、`names` | 五種 `PragmaCategory` 可變性類別與正準 SQLite PRAGMA 資料表（`all_pragmas`、不分大小寫的 `find`） |
| **`prefix_like_opt`** | `pattern`、`range` | `LIKE`/`GLOB` 常值前綴擷取（`extract_prefix`、`is_pure_literal`）與半開 `[lo, hi)` `PrefixRange` 規劃器掃描邊界 |
| **`prepare`** | `flags`、`request`、`result` | `SQLITE_PREPARE_*` v3 旗標（`PERSISTENT`/`NORMALIZE`/`NO_VTAB`）、`PrepareApiVersion` 請求與 `PrepareResult` 狀態輔助函式 |
| **`preupdate_api`** | `context`、`value_view` | `PreupdateOp`（`INSERT`/`DELETE`/`UPDATE`）、`PreupdateContext` rowid／欄位追蹤與 `ValueView`（`old`/`new`）存取防呆檢查 |
| **`printf_api`** | `conv`、`builder`、`engine` | SQLite `printf` 轉換格式規格（`%q`/`%Q`/`%w`/`%z`）、有界 `PrintfBuilder` 格式化與 `PrintfEngine` 計數器 |
| **`prng`** | `seed`、`arc4`、`engine` | `PrngSeed` 初始化、確定性 `Arc4State` 金鑰串流產生器，以及支援 `reset_prng` 的 `PrngEngine` 位元組／int64 抽取 |
| **`progress`** | `handler`、`tick`、`engine` | `ProgressHandler` N-操作碼間隔、`ProgressTick` 中斷決策與 `ProgressEngine` VM 操作碼回呼記帳 |
| **`pushdown_filter_api`** | `target`、`eligibility` | `PushdownTarget` 子查詢／檢視表類型與阻擋 `LIMIT`、視窗函式或 `DISTINCT` 的 `PushdownEligibility` 規劃器規則 |
| **`query_flattening_rule`** | `rule`、`context` | 21 條規則的 `FlatteningRule` 目錄與把關子查詢扁平化併入外層查詢的 `FlattenContext` 前置條件 |
| **`query_invariant_hoist`** | `dependency`、`plan` | `ExprDependency`（`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`）與 `HoistPlan` 迴圈不變量提升決策 |
| **`randomness_api`** | `request`、`engine` | `RandomRequest`（`zero`/`negative`/`positive` 空操作檢查）與 `RandomnessEngine` `drive` 重新播種／填滿記帳 |
| **`rebaser`** | `config`、`handle`、`outcome` | `PriorRebase` 變更群組酬載組態、`Rebaser` 組態／記錄／釋放生命週期與 `RebaseOutcome` 狀態碼 |
| **`recursive_cte_queue`** | `mode`、`queue` | BFS/DFS `TraversalMode` 性質與面向遞迴 CTE 的 `WorkQueue` 入佇列／出佇列／檢視／高水位記帳 |
| **`release_memory_global`** | `request`、`engine` | `ReleaseRequest` 位元組預算檢查與 `ReleaseMemoryEngine` `sqlite3_release_memory` 可回收記憶體池記帳 |
| **`result_api`** | `error`、`payload`、`engine` | `ResultError`（`SQLITE_NOMEM`/`SQLITE_TOOBIG`）、`ResultPayload` 純量／blob／zeroblob 類型與 `ResultEngine` 子型別／覆寫槽位 |
| **`returning_clause_api`** | `spec`、`row`、`engine` | `ReturningSpec` `*`／欄位／rowid／運算式投影、`ReturningRow` 儲存格與 `ReturningEngine` 元數驗證資料列發出 |
| **`row_value_api`** | `shape`、`compare` | `RowShape` 純量／元組元數比對、`CmpOp` 空值安全／排序運算子與三值 `Tri`（`TRUE`/`FALSE`/`UNKNOWN`）邏輯 |
| **`rowid_api`** | `kind`、`policy` | `RowidKind`（`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`）能力與單調遞增／重新掃描 `scheme_for` 配置策略 |
| **`rtree_geom`** | `verdict`、`registration` | `RtreeVerdict`（`outside`/`partial`/`inside`）剪枝述詞與依 `(name, kind)` 去重的 `GeomRegistry` 回呼登錄表 |
| **`rtree_index_info`** | `bbox`、`node` | N 維 `RtreeBBox` 良構性／相交／範圍幾何計算與 R-tree 節點扇出／過疏／過滿分頁臨界值 |
| **`savepoint_ops_api`** | `op`、`stack` | `SavepointOp`（`BEGIN`/`RELEASE`/`ROLLBACK_TO`）述詞與 `SavepointStack` 巢狀解開回捲語意 |
| **`scanstatus_v2`** | `flags`、`fetch`、`reset` | `SQLITE_SCANSTAT_*` 欄位分類、`FetchRequest`/`ScanValue` 值形態比對與 `ResetEngine` 計數器重設 |
| **`schema_migration_state`** | `phase`、`session` | 七階段 `Phase`（`init`..`done`/`failed`）鎖定／轉移規則與 `MigrationSession` 資料列／索引進度追蹤 |
| **`schema_version_api`** | `counters`、`engine` | `HeaderCounters`（`schema_version`/`user_version`/`application_id`）、已知應用 ID 與唯讀／可寫 `VersionEngine` |
| **`session_api`** | `handle`、`op`、`outcome` | `SessionHandle` 資料表附加、12 種 `SessionOp` 產生器／變更器與正規化 `SessionOutcome` 狀態輔助函式 |
| **`session_attach_api`** | `mode`、`session` | `AttachMode`（`all`/`specific`/`filter`）、rowid／虛擬資料表適用性與 `SessionAttach` 記錄規則 |
| **`shadow_vtab_meta_api`** | `fts5_family`、`rtree_family` | FTS5（`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`）與 R-tree（`_node`/`_rowid`/`_parent`）影子資料表命名 |
| **`shutdown`** | `subsystem`、`phase`、`engine` | 五子系統 `init_order`/`shutdown_order` 拆解、`ShutdownPhase` 追蹤與 `ShutdownEngine` 微步驟 |
| **`sleep_api`** | `request`、`engine` | `SleepRequest` 空操作／奈秒換算與 `SleepEngine` `sqlite3_sleep` 下限箝位記帳 |
| **`snapshot_api`** | `handle`、`op`、`result` | WAL 水位 `SnapshotHandle` 排序／釋放、6 種 `SnapshotOp` 述詞與 `SnapshotOrder`/`SnapshotResult` 代碼 |
| **`snapshot_isolation_api`** | `handle`、`level` | WAL 世代／cookie `SnapshotIsolationHandle` 比較與 `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` 規則 |
| **`soft_heap`** | `limit`、`pressure`、`engine` | `SoftHeapLimit` 高水位追蹤、`PressureCallback` 事件與 `SoftHeapEngine` 回收／硬限制准入 |
| **`sorter_api`** | `state`、`pma`、`engine` | 四態 `SorterState`、`PmaRun` 溢寫段描述子與 `SorterEngine` 自動溢寫／合併／排空驅動程式 |
| **`sqlar_api`** | `compress`、`entry` | `CompressionDecision`（`too-small`/`store`/`compress`）臨界值邏輯與 `SqlarEntry` 檔案／目錄／壓縮比輔助函式 |
| **`stmt_aggregate_api`** | `callback`、`lifecycle` | 一般與視窗 `CallbackSlot`（`xStep`/`xFinal`/`xValue`/`xInverse`）規則及 `AggState` 作用中視窗記帳 |
| **`stmt_introspect`** | `counter`、`flags`、`sql_view` | `SQLITE_STMTSTATUS_*` `StmtCounters`、`busy`/`readonly`/`explain` 旗標與 `SqlView` 原始／展開／正規化 SQL |
| **`stmt_param_mapping`** | `form`、`mapping` | `?`/`?NNN`/`:name`/`@name`/`$name` `StmtParamForm` 分類與以 1 為起始的 `Mapping` 槽位配置／解析 |
| **`strcmp_api`** | `compare`、`glob`、`like` | 疊代式 `sqlite3_stricmp`、有界 `sqlite3_strnicmp`、區分大小寫的 `sqlite3_strglob` 與支援跳脫的 `sqlite3_strlike` |
| **`subjournal_api`** | `mark`、`record` | `SubjMark` 儲存點回捲／截斷點與 `SubjRecord` 磁碟記錄長度（`4 + page_size`）及位元組位移 |
| **`subprograms`** | `program`、`recursion`、`registry` | 觸發器／CTE `SubProgram` 中繼資料、`RecursionGuard` 深度／迴圈限制與 `SubProgramRegistry` 資料表失效機制 |
| **`table_metadata`** | `column_info`、`query` | `ColumnInfo` 一致性與 SQLite `affinity_hint` 規則，以及 `TableColumnQuery`/`QueryOutcome` 查詢包裝器 |
| **`temp_path`** | `slot`、`engine` | `PathSlot` 初始化前凍結防護與雙槽 `TempPathEngine`（`sqlite3_temp_directory` / `sqlite3_data_directory`） |
| **`test_control`** | `opcode`、`engine` | 29 變體 `TestCtrlOp`（`SQLITE_TESTCTRL_*`）生產安全述詞與 `TestControlEngine` 呼叫追蹤 |
| **`testing`** | `coverage`、`differential`、`dst`、`fuzz`、`test_vectors` | 分層 `CoverageReport`、`DiffResult` 比較模式、`StepClock`/`DstLedger`、`PropertyMutator` 模糊測試器與位元組向量 |
| **`threadsafe`** | `mode`、`engine` | `TsMode`（`single-thread`/`multi-thread`/`serialized`）編解碼器與僅限降級的 `ThreadsafeEngine` 策略 |
| **`token_kind_api`** | `kind`、`properties` | 13 類 SQL `TokenClass` 分類（`meaningful`/`literal`/`comment`）與 `TokenSpan` 位元組範圍輔助函式 |
| **`tokenizer_interface_api`** | `method`、`token` | FTS5 `TokenizerMethod`（`xCreate`/`xDelete`/`xTokenize`）、`xTokenize` 模式旗標與 `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`、`payload`、`handler` | `SqliteTraceEvent`/`TraceMask` 建構器、具型別 `TracePayload` 記錄與 `TraceHandler`（`counting`/`silent`） |
| **`trace_v1_legacy`** | `kind`、`engine` | 已棄用的 `sqlite3_trace`/`sqlite3_profile` `LegacyHookKind` 與 `LegacyTraceEngine` 槽位分派 |
| **`trace_v2_api`** | `mask`、`callback`、`engine` | `SQLITE_TRACE_*` `TraceEventMask`、`CallbackSpec` 空值檢查與 `TraceEngine` 已傳遞／已捨棄事件記帳 |
| **`trigger_action_api`** | `timing`、`event`、`spec` | `BEFORE`/`AFTER`/`INSTEAD OF` `TriggerTiming`、`TriggerEvent` `OLD`/`NEW` 可見性與 `TriggerSpec` 建構器 |
| **`two_phase_commit_api`** | `phase`、`coordinator` | 七階段 `TpcPhase` 復原規則與多資料庫 `TpcCoordinator` 提交／子日誌／主日誌取消連結 |
| **`txn_rollback_ops`** | `mode`、`op`、`outcome` | `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` `BeginMode`、`TxnOp`（`BEGIN`/`COMMIT`/`ROLLBACK`）與 `TxnOutcome` 代碼 |
| **`unique_constraint_api`** | `kind`、`fk_action`、`constraint` | `PRIMARY KEY`/`UNIQUE` 規則、五種 `UniqueFkAction` 參照動作與 `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`、`decision` | `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` `LockStyle` 性質與 `FsCapabilities` 鎖定風格解析器 |
| **`unlock_notify`** | `request`、`engine` | `RegistrationRequest` 登錄／取消與 `UnlockNotifyEngine` 迴圈偵測死結拒絕（`SQLITE_LOCKED`） |
| **`update_from_api`** | `source`、`spec` | `UPDATE ... FROM` `SourceKind`（`table`/`subquery`/`cte`/`vtab`）與 `UpdateFromSpec` 自我聯結良構性檢查 |
| **`upsert_api`** | `action`、`target`、`clause` | `UpsertAction`（`DO NOTHING`/`DO UPDATE`）、`ConflictTarget` 部分述詞與 `UpsertClause` 建構器 |
| **`utf16_codec`** | `byte_order`、`codec` | `ByteOrder`（`LE`/`BE`）位元組對互換、`encode_u16`/`decode_u16` 與 UTF-16 編碼單位長度輔助函式 |
| **`vacuum_into_api`** | `mode`、`spec` | `VacuumMode`（`in_place`/`into`）鎖定／並行規則與 `VacuumSpec` 附加資料庫／目標驗證 |
| **`value_api`** | `datatype`、`value`、`engine` | `Datatype`（`INTEGER`..`NULL`）、`SqliteApiValue` 旗標（`frombind`/`nochange`/`subtype`）與 `sqlite3_value_*` 存取器 |
| **`value_dup_api`** | `handle`、`registry` | `DupHandle` 存留期追蹤與 `DupRegistry` `sqlite3_value_dup`/`sqlite3_value_free` 重複釋放檢查 |
| **`vdbe_register_model`** | `kind`、`flags`、`cell` | `MemKind` SQL 型別代碼、互斥的 `MEM_*` 所有權位元圖與 `MemCell` 重設／一致性防護 |
| **`verify`** | `btree_invariants`、`file_format_invariants`、`sql_semantics`、`vdbe_register_consistency`、`wal_invariants` | B-tree 排序／填滿、SQLite 標頭配置、聯結／彙總語意、VDBE 標籤格與 WAL 復原的純結構不變量 |
| **`version_api`** | `identity`、`compile_option`、`engine` | `LibVersion` 數值／文字格式化、不分大小寫的 `OptionRegistry` 與 `sqlite3_libversion`/`compileoption_*` 外觀介面 |
| **`vfs_api`** | `entry`、`registry` | `VfsEntry` 查詢比對與 `VfsApiRegistry` `register`/`find`/`unregister` 預設 VFS 提升 |
| **`vfs_xshm_methods`** | `method`、`lock_op` | `ShmMethod`（`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`）、32 KiB 區域與 8 槽 `SQLITE_SHM_*` 鎖定驗證 |
| **`view_variants_api`** | `scope`、`spec` | `ViewScope`（`main`/`temp`/`attached`）持久化規則與 `ViewSpec` 欄位別名／IF NOT EXISTS 規格 |
| **`virtual_column_api`** | `kind`、`spec` | `VtabColumnKind`（`normal`/`hidden`/`generated_virtual`/`generated_stored`）與 `VtabColumnSpec` `SELECT *`/PK 資格判定 |
| **`vtab_collation`** | `lookup`、`engine` | `CollationTable` 逐約束查詢與 `sqlite3_vtab_collation` / `BINARY` 後備存取器 |
| **`vtab_in`** | `mode`、`registry` | `RequestMode`（由 `bHandle` 推導的 `query`/`commit`/`revert`）與 `VtabInRegistry` `sqlite3_vtab_in` 分派狀態 |
| **`vtab_module`** | `method_set`、`version` | `VtabModuleMethodSet` 必要槽位有效性、同名虛擬資料表偵測與 `iVersion` 1–4 一致性檢查 |
| **`wal2_mode_api`** | `slot`、`engine` | 雙槽 `WalSlot`（`wal-0`/`wal-1`）角色與 `Wal2Engine` 單一寫入者輪替及檢查點執行 |
| **`wal_frame_layout`** | `constants`、`file_header`、`frame_header` | WAL 32B/24B 標頭大小、LE/BE 魔術數字、2 的次方分頁大小、提交訊框檢查與鹽值比對 |
| **`walblock`** | `mode`、`result`、`engine` | `SQLITE_CHECKPOINT_*`（`passive`/`full`/`restart`/`truncate`）、`CheckpointResult` 與逐步 `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`、`term`、`clause` | `TermOp` 可索引性（sargability）、游標位元集 `WhereTerm` 作用域／聯結等式規則與 `WhereClause` 條件項統計 |
| **`where_loop_cost_model`** | `logest`、`loop_` | 定點 `logest` 算術（`from_int`/`mul`/`div`/`add`）與 `WhereLoop` 成本／基數／支配關係選擇 |
| **`win32_vfs_paths`** | `kind`、`prefix` | Win32 `PathKind`（`drive_absolute`/`unc`/`device`/…）與 `MAX_PATH`（`>260`）`\\?\` / `\\?\UNC\` 前綴決策 |
| **`window_partition_api`** | `boundary`、`runner` | `BoundaryVerdict`（`first`/`continue`/`boundary`）分割區鍵比較與 `WindowRunner` 資料列／分割區追蹤 |
| **`xfilter_argv_api`** | `slot`、`frame` | `SlotSource`（`constraint`/`rowid`/`limit`/`offset`）與 `FilterFrame` 約束／推降良構性檢查 |
| **`affinity_matrix_api`** | `affinity`、`classify` | SQLite §3.1 `MatrixAffinity`（`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`）、STRICT 規則、強制轉換優先順序與不分大小寫 `classify` |
| **`alter_table_api`** | `restriction` | 針對 PK／UNIQUE／NOT NULL／FK／檢視表限制的 `ALTER TABLE` `Rejection` 分類體系（`classify_add_column`/`classify_drop_column`） |
| **`attach_detach_api`** | `directive`、`engine` | `AttachDirective`/`DetachDirective`、保留 `main`/`temp` 檢查，以及 `AttachEngine` 結構描述上限與不分大小寫查詢 |
| **`authorizer_api`** | `decision`、`engine` | `Decision`（`SQLITE_OK`/`DENY`/`IGNORE`）代碼往返編解碼，以及 `AuthorizerEngine` 槽位生命週期與預備拒絕 |
| **`bind_blob_v2`** | `spec`、`engine` | `BindBlobSpec` 32 位元 v1 ／ 64 位元 v2 邊界，以及 `BindBlobEngine` `sqlite3_bind_blob` 狀態碼（`0`/`25`/`21`/`18`）與 `bound_size` |
| **`bind_parameter_api`** | `descriptor`、`table` | `ParamKind`（`?`/`?NNN`/`:name`/`@name`/`$name`）、`spec_name`，以及 1 起算 `ParamTable` 計數／名稱／索引查詢 |
| **`bind_text_v2`** | `spec`、`engine` | `BindTextSpec` UTF-8/UTF-16 偶數位元組驗證，以及 `BindTextEngine` `sqlite3_bind_text` 槽位繫結與拒絕 |
| **`bind_zeroblob`** | `spec`、`engine` | `ZeroBlobSpec` v1/v2 範圍驗證、負值 v1 空 blob 箝位，以及受 `LimitBudget` 限制的 `ZeroBlobBindEngine` |
| **`bitvec_api`** | `node`、`bitvec` | 512 位元組／4096 位元 `NodeKind`（`leaf`/`hash`/`internal`）臨界值，以及 `Bitvec` 密度與 126 元素提升 |
| **`bitvec_test_api`** | `bitvec`、`harness` | 依位元組進位的 `PagerBitmap`（`get`/`set`/`clear`/`reset`）與 `TestOp` 重複／未命中／族群數測試框架 |
| **`btree_cell_parse_api`** | `cell_kind`、`parsed` | `CellKind`（`0x0D`/`0x05`/`0x0A`/`0x02`）述詞，以及 `ParsedCell` 溢位與結構不變量檢查 |
| **`changeset_apply_policy`** | `flags`、`policy` | `SQLITE_CHANGESETAPPLY_*` 旗標（`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`）、`ChangesetDisposition` 與 `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`、`row_op` | `ConflictReason`（1–5）、`Disposition`（`OMIT`/`REPLACE`/`ABORT`）與 `RowOp`（`INSERT`/`UPDATE`/`DELETE`）線路代碼 |
| **`checkpoint_frame_range`** | `range`、`session` | 含兩端點 1 起算 `FrameRange` 消耗，以及 `CkptSession` 狀態轉移、積壓量與進度比 |
| **`cksm_file`** | `status`、`engine` | `CksmStatus`（`not-checked`/`verified`/`corrupted`），以及 `CksmEngine` 保留位元組與 `SQLITE_FCNTL_CKSM_FILE` 驗證趟 |
| **`client_data`** | `registry` | `ClientDataRegistry` 逐連線具名控制代碼槽位（`sqlite3_get_clientdata`/`sqlite3_set_clientdata`）、`clear` 與 `close` |
| **`collation_policy_api`** | `policy`、`compare` | `CollationPolicy`（`BINARY`/`NOCASE`/`RTRIM`）規則，以及具備 ASCII 大小寫摺疊與尾端空白修剪的位元組層級 `compare` |
| **`column_origin`** | `info`、`engine` | `ColumnOriginInfo` 衍生運算式檢查，以及 `ColumnOriginTable` `sqlite3_column_{database,table,origin,decltype}` 存取器 |
| **`column_text16`** | `view`、`engine` | `U16ColumnView` LE/BE 位元組與編碼單位計數，以及 `Text16Row` `sqlite3_column_text16`/`sqlite3_column_bytes16` 存取器 |
| **`commit_phasetwo`** | `phase`、`engine` | `CommitPhase` 狀態機，以及 `CommitEngine` 二階段提交（`SQLITE_FCNTL_COMMIT_PHASETWO = 22`）、回捲與重設 |
| **`compile_option_detail`** | `category`、`flags` | `OptionCategory`（`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`）與不分大小寫的 `SQLITE_*` 旗標查詢 |
| **`create_table_default_cols`** | `implicit`、`infer` | 隱含 `rowid`/`_rowid_`/`oid` 別名規則，以及 `CREATE TABLE ... AS SELECT` 欄位推論與 `_N` 消歧 |
| **`cross_db_ref_api`** | `reference`、`resolver` | `CrossDbTableRef` 限定名稱／保留結構描述檢查與 `SchemaRegistry` 依 `main → temp → attached` 順序解析 |
| **`csv_vtab_api`** | `options`、`schema` | `CsvVtabOptions`（`DsFilename`/`DsInline`、標頭／分隔字元／引號選項）與 `infer_schema` `CREATE TABLE x(c0 TEXT, ...)` 推論 |
| **`cursor_hint_codes`** | `flag`、`hint` | `BTREE_*` 位元遮罩旗標（`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`）與 `CursorHint`（`RANGE`/`FLAGS`）代碼 |
| **`database_file_object`** | `handle`、`registry` | `FileObjectHandle` 空值／指標檢查與 `FileObjectRegistry` 逐結構描述查詢 `sqlite3_database_file_object` |
| **`db_handle`** | `handle`、`engine` | `DbHandle` `main`/`temp`/附加結構描述中繼資料與 `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` 存取器 |
| **`db_release_memory_api`** | `lookaside`、`engine` | `Lookaside` 固定分片配置／排空與 `DbReleaseEngine` `sqlite3_db_release_memory` lookaside 與分頁快取回收 |
| **`dbpage_vtab_api`** | `row`、`write_guard` | `DbPageRow` 第 1 頁／NULL 檢查與 `WriteGuard` 唯讀、第 1 頁 `writable_schema` 及作用中交易寫入判定 |
| **`declare_vtab_api`** | `declaration`、`engine` | `DeclarationText` `CREATE` 結構檢查與 `DeclareVtabEngine` `sqlite3_declare_vtab` 接受／拒絕快取 |
| **`default_value_api`** | `current_marker`、`form` | `CurrentMarker`（`CURRENT_DATE`/`TIME`/`TIMESTAMP`）長度與 `DefaultForm` 常值對比 `ADD COLUMN` 運算式規則 |
| **`deferred_fk_api`** | `constraint_mode`、`violation_set` | `FkMode`（`IMMEDIATE`/可延遲）陳述式對比提交時機，以及 `ViolationSet` 待處理／已解決提交安全性 |
| **`destructor_api`** | `kind`、`engine` | `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` `BindDestructorKind` 往返編解碼與 `DestructorEngine` 呼叫計數 |
| **`double_quoted_string_api`** | `context`、`resolver` | `DqsConfig`（`defensive`/`legacy`/`permissive`）與 `resolve` 識別字對比舊版字串後備（拒絕 `PRAGMA`） |
| **`drop_modules`** | `keep_list`、`plan` | `KeepList` 去重複、`recommended_safe_keep` 以及 `DropPlan` `build_plan` 保留／移除劃分 |
| **`eqp_node_emitter`** | `node`、`render` | `EqpNode`/`EqpTree` 迴圈安全深度與子節點查詢，以及帶 `\|--` 縮排的 `render_line`/`render_all` |
| **`exec_row_callback`** | `row`、`verdict` | `ExecCallbackRow` 元數／良構性檢查，以及將非零回傳值對應至 `SQLITE_ABORT`（`4`）的 `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`、`formatter` | 八欄 `ExplainOpcodeRow` 建構器（`p1`–`p5`、選用註解）與管線符號分隔的殼層 `format_row` |
| **`expr_const_folding`** | `level`、`classify` | 四層 `ConstLevel` 下確界格（`variable`..`compile_const`）、決定性函式上限限制與資料列迴圈提升 |
| **`expr_decorrelation`** | `position`、`eligibility` | `SubqueryPosition` 半聯結／反半聯結／純量形態與 `ExprDecorrelationVerdict` `classify` 去關聯資格判定 |
| **`expr_index_api`** | `expr_key`、`spec` | `ExprKey`（`column`/`expression`）標記與 `ExprIndexSpec` 一般、混合及純運算式索引分類 |
| **`expr_precedence_api`** | `op`、`level` | 32 種運算子 `ExprOp` 分類體系、11 個 SQLite 優先順序層級（`1..11`）與 `left`/`right`/`non` 結合性 |
| **`extended_codes`** | `state`、`engine` | `ExtendedCodeState` 切換與 `sqlite3_extended_result_codes`/`project_code` 主 8 位元遮罩對比完整代碼透傳 |

#### VFS 旗標與 `a..c` 單檔案目錄 {#vfs-flags-and-a-c-catalogues}

| 群組 | 涵蓋目錄 | 介面範圍 |
| --- | --- | --- |
| **L0 VFS 旗標** | `access_flags`、`iocap_flags`、`lock_modes`、`shm_flags`、`sync_flags` | `SQLITE_ACCESS_*`、`SQLITE_IOCAP_*` 原子寫入大小分類、`SQLITE_LOCK_*` §7.4 狀態轉移、8 槽 `SQLITE_SHM_*` / 32 KiB 進位以及 `SQLITE_SYNC_*` 位元遮罩 |
| **彙總、繫結與布隆過濾器** | `aggregate_context_api`、`aggregate_window_fn_api`、`autoincrement_register_api`、`backup_attach_api`、`bind_clear_api`、`bind_parameter_count_api`、`bind_parameter_index_api`、`bind_parameter_name_api`、`bind_pointer_destructor_api`、`bloom_filter_api`、`clear_bindings_api` | `sqlite3_aggregate_context` 槽位、`xStep`/`xFinal`/`xValue`/`xInverse` 掛鉤、單調 `AUTOINCREMENT`、備份控制代碼驗證、參數計數／索引／名稱／指標解構函式／清除 API 與布隆過濾器偽陽性率（FPR）啟發式 |
| **B-tree 平衡、搜尋操作與忙碌退避** | `btree_balance_invariant`、`btree_balance_strategy`、`btree_seek_op_codes`、`busy_retry_policy`、`carray_vtab_api` | 7 項 B-tree 不變量、`balance_quick`/`deeper`/`nonroot` 策略選擇、`EQ`/`GE`/`LE`/`GT`/`LT` 搜尋反轉、12 步忙碌重試排程與 `carray()` 虛擬資料表過濾器 |
| **PRAGMA 閘道與容量設定** | `application_id_pragma`、`auto_vacuum_pragma`、`automatic_index_pragma`、`cache_size_pragma`、`case_sensitive_like_pragma`、`cell_size_check_pragma`、`compile_options_pragma` | 偏移量 68 大端序 `application_id`、`auto_vacuum` 空資料庫規則、`automatic_index` 規劃器閘道、`-2000` KiB / 分頁 `cache_size`、ASCII `LIKE` 大小寫摺疊、`cell_size_check` `SQLITE_CORRUPT` 與 `compile_options` 可用性 |
| **SQL 運算式、欄位與衝突動作** | `between_op_api`、`case_when_api`、`char_fn_api`、`check_tri_valued_api`、`column_count_api`、`column_decltype_api`、`column_origin_name_api`、`column_type_api`、`compound_select_api`、`concat_ws_fn`、`conflict_clause_api` | 三值 `BETWEEN`/`CHECK`（`275`）、`CASE` 形態、`char`/`unicode`/`hex`/`unhex`、欄位計數／宣告型別／來源／型別強制轉換、`UNION`/`INTERSECT`/`EXCEPT`、`concat_ws` 略過 NULL 與 `ON CONFLICT` 動作 |

#### `d..j` 單檔案目錄 {#d-j-single-file-catalogues}

| 群組 | 涵蓋目錄 | 介面範圍 |
| --- | --- | --- |
| **連線內省、錯誤與記憶體釋放** | `data_count_api`、`db_cacheflush_api`、`db_filename_api`、`db_readonly_api`、`db_release_memory_per_conn_api`、`dbpage_writeguard_api`、`dbstatus_op_codes`、`error_offset_api`、`error_str_api`、`expanded_sql_api` | `sqlite3_data_count` 階段、髒頁 `cacheflush`、結構描述檔案名稱與唯讀原因、逐連線記憶體釋放、`dbpage` 寫入守衛、13 個 `SQLITE_DBSTATUS_*` 代碼、錯誤位元組偏移量與 `errstr` 對照表，以及 `sql`/`expanded_sql`/`normalized_sql` 生命週期 |
| **PRAGMA 閘道、日誌模式與增量空間回收** | `data_version_pragma`、`defer_foreign_keys_pragma`、`foreign_keys_pragma`、`freelist_count_pragma`、`incremental_vacuum_api`、`journal_mode_pragma_api`、`journal_mode_transition`、`journal_size_limit_api` | `data_version` 變更偵測、`foreign_keys` / `defer_foreign_keys` 提交閘道、`freelist_count` 碎片化與回收建議、`incremental_vacuum(N)` 步進守衛、六種 `journal_mode` 設定檔、排他鎖轉換規劃，以及 `journal_size_limit` 截斷 |
| **DDL/DML、外鍵、檢視表與衝突動詞** | `declared_type_parser_api`、`drop_modules_keepset_api`、`drop_view_api`、`fk_trigger_interaction`、`fkey_check_api`、`insert_on_conflict_api` | 具超過 19 位數飽和處理的 `(N, M)` 宣告型別剖析器、`sqlite3_drop_modules` 保留集、`DROP VIEW [IF EXISTS]` 檢查、7 階段觸發器／外鍵寫入順序、`PRAGMA foreign_key_check` 資料列，以及 `INSERT OR` 衝突動詞（`1..5`） |
| **運算式、規劃器提示、常值與識別字雜湊** | `date_modifier_grammar`、`expr_affinity_resolver`、`expr_collation_carry`、`expr_in_subquery_api`、`float_literal_guard`、`hash_api`、`index_hint_api`、`index_scan_hint_api` | 日期時間單位／修飾詞、§4.2 運算式親和性與 `COLLATE` 優先順序、`IN` 子查詢具體化策略、REAL 對比 INTEGER 常值分類、不分大小寫 `HashTable`、`INDEXED BY`/`NOT INDEXED` 提示，以及掃描提示位元遮罩 |
| **SQL 函式、JSON 彙總、FTS5 與虛擬資料表** | `format_fn`、`fts5_auxiliary_api`、`fts5_offsets_fn_api`、`generate_series_vtab`、`glob_pattern_api`、`iif_three_arg_fn`、`json_group_array_fn`、`json_group_object_fn` | `printf`/`format` `%q`/`%Q` 格式規格、13 個 FTS5 輔助回呼與 `offsets()` 命中呈現、`generate_series` 預設值／方向、`LIKE`/`GLOB` 前綴範圍化簡、三值 `iif()`，以及 `'J'` 子型別 `json_group_array`/`json_group_object` 累加器 |

#### `j..r` 單檔案目錄 {#j-r-single-file-catalogues}

| 群組 | 涵蓋目錄 | 介面範圍 |
| --- | --- | --- |
| **JSON1、關鍵字、SQL 運算子與 NULL／數值輔助函式** | `json_patch_merge_api`、`json_tree_vtab_api`、`keyword_check_api`、`like_escape_clause_api`、`limit_clause_validator`、`null_op_api`、`null_safe_compare_op_api`、`nullif_coalesce_api`、`numeric_affinity_coerce_api`、`numeric_literal_parser_api` | RFC 7396 JSON 合併修補規則、`json_each`/`json_tree` 8 欄走訪器、147 個 SQLite 關鍵字、`LIKE ESCAPE` 驗證、`LIMIT`/`OFFSET` 溢位守衛、`IS`/`IS DISTINCT FROM`、`NULLIF`/`COALESCE`/`IFNULL`、NUMERIC 親和性強制轉換，以及十進位／`0x`／`0b`／科學記號常值剖析 |
| **定序、排序、位元組長度與 PRNG 內建函式** | `nocase_ascii_fold`、`nocase_icu_compat_api`、`octet_length_fn`、`order_by_term_api`、`random_bytes_stream_api`、`random_vtab_api` | ASCII `NOCASE` 大小寫摺疊與 ICU 策略區分、`octet_length()` 序列化寬度（含 `Int64.MIN`）、`ORDER BY` `NULLS FIRST`/`LAST` 與欄位索引邊界、`sqlite3_randomness` 自動播種／重新播種串流，以及 `random()`/`randomblob(n)` 箝位 |
| **PRAGMA 閘道、開關與持久性策略** | `legacy_alter_table_pragma`、`legacy_file_format_pragma`、`locking_mode_pragma`、`pragma_analysis_limit_api`、`pragma_foreign_keys_toggle`、`pragma_optimize_api`、`pragma_query_only_api`、`pragma_synchronous_mode`、`query_only_pragma`、`read_uncommitted_pragma` | `legacy_alter_table` 重新命名改寫、結構描述格式 `1..4`、`locking_mode` 無 SHM 的 WAL 與延遲切換、`analysis_limit`、延遲 `foreign_keys` 切換、`optimize` 位元遮罩、`query_only` `SQLITE_READONLY`（`8`）閘道、`synchronous` `OFF`..`EXTRA`，以及 `read_uncommitted` WAL 規則 |
| **記憶體、分頁快取、mmap、備份速率控制與回寫** | `lookaside_two_size_api`、`mmap_size_pragma`、`online_backup_rate`、`page_cache_sizing_api`、`page_count_pragma`、`page_write_back_budget_api`、`pragma_mmap_size_api` | 拆分大小規格的 lookaside 集區、`mmap_size` 分頁取整與上限、`sqlite3_backup_step` 速率控制／預估剩餘時間（ETA）、`-2000` KiB `cache_size` 容量計算、`page_count` 2 的次方檢查（`512..65536`），以及權杖桶非同步回寫預算 |
| **開啟／預備旗標、互斥鎖、進度節拍與唯讀模式** | `mutex_class_api`、`open_v2_flags_api`、`prepare_tail_api`、`prepare_v3_flags_api`、`progress_handler_api`、`readonly_db_detect`、`readonly_shm_mode_api` | 14 個 `SQLITE_MUTEX_*` 類別、11 個 `SQLITE_OPEN_*` 旗標與衝突檢查、多陳述式 SQL 註解／空白尾端走訪器、`SQLITE_PREPARE_*` 釘選旗標、`sqlite3_progress_handler` 節拍（`SQLITE_INTERRUPT = 9`）、7 個 `SQLITE_READONLY_*` 擴展錯誤碼，以及唯讀 `-shm` 後備解析 |

#### `r..z` 單檔案目錄 {#r-z-single-file-catalogues}

| 群組 | 涵蓋目錄 | 介面範圍 |
| --- | --- | --- |
| **觸發器、PRAGMA、持久性與暫存／WAL 設定** | `recursive_trigger_pragma`、`schema_cookie_api`、`secure_delete_api`、`secure_delete_pragma`、`synchronous_pragma`、`temp_store_policy`、`temp_store_pragma`、`trigger_recursion_limit`、`user_version_pragma`、`vacuum_truncate_api`、`wal_autocheckpoint_pragma` | 遞迴觸發器深度閘道與 `SQLITE_TOOBIG`（`18`）、`u32` 結構描述 cookie 失效、`secure_delete` `OFF`/`ON`/`FAST`（`3.31.0`）、`synchronous` WAL／回滾風險、`temp_store` 解析、偏移量 60 `user_version` 移轉、`VACUUM` 截斷計畫，以及 1000 訊框 `wal_autocheckpoint` |
| **陳述式生命週期、scanstatus、遙測與交易狀態** | `scanstatus_v2_op_codes`、`stmt_busy_api`、`stmt_expired`、`stmt_isexplain_api`、`stmt_readonly_api`、`stmt_status_op_codes`、`system_errno_api`、`total_changes64_api`、`trace_v2_payload_api`、`txn_state_api`、`update_hook_payload` | 8 個 `SQLITE_SCANSTAT_*` 與 9 個 `SQLITE_STMTSTATUS_*` 操作碼、`stmt_busy`/`expired`/`isexplain`/`readonly` 探測、POSIX／Windows errno 類別、含 32 位元飽和處理的 64 位元變更計數器、`SQLITE_TRACE_*` 遮罩、多結構描述 `txn_state` 升級，以及 `update_hook` 作用域 |
| **規劃器、統計資料、子查詢、排序器與 VDBE 子程式** | `returning_clause_shape`、`scan_direction_api`、`sorter_config_api`、`stat1_schema_api`、`stat4_sample_api`、`stat4_sample_blob`、`subquery_coroutine_api`、`subquery_materialization_api`、`truncate_optimization`、`union_all_flatten_api`、`vdbe_subprogram_api` | `RETURNING` 前／後映像、`ASC`/`DESC` 反向掃描、K 路排序器溢寫與合併趟、`sqlite_stat1`/`sqlite_stat4` 資料列與 blob、協程讓出／恢復平衡、扁平化／具體化／協程策略、`DELETE` 截斷阻礙條件、`UNION ALL` 扁平化，以及 VDBE 子程式堆疊 |
| **值、編碼、建構器、SQL 函式與 URI 參數** | `regexp_fn_api`、`result_subtype_api`、`serial_type_api`、`sqlite3_str_builder_api`、`string_agg_fn`、`text_to_int_strict_api`、`unixepoch_fn`、`uri_param_decode_api`、`utf8_validator`、`value_frombind_api`、`value_pointer_type_api` | `regexp(pat, subj)` 掛鉤、`'J'`/`'B'` 子型別與 `SUBTYPE_NOCHANGE`、記錄序列化型別 `0..13+`、`sqlite3_str` UTF-8/`TOOBIG` 建構器、`string_agg`、嚴格 `Int64` 與 URI 參數剖析、`unixepoch()`、RFC 3629 UTF-8 驗證、`frombind` 稽核標籤，以及具型別 `value_pointer` 比對 |
| **C-API 組態、授權、快照、VFS 時鐘／PRNG 與 zeroblob** | `set_authorizer_codes`、`shared_cache_api`、`snapshot_get_open_api`、`soft_int_api`、`sqlite_db_config_op`、`sqlite_version_fmt`、`vfs_xcurrenttime_api`、`vfs_xrandomness_api`、`vfs_xsleep_api`、`zeroblob_fill_api` | 33 個授權器動作碼、已棄用的共用快取與軟堆積包裝器、WAL 快照鹽值比較、20 個 `SQLITE_DBCONFIG_*` 開關（`1000..1019`）、`3045002` 版本格式化、VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`，以及 `zeroblob` 具體化區域 |
| **虛擬資料表協定、檔案控制操作碼與 SHM 屏障** | `vtab_constraint_ops`、`vtab_distinct_api`、`vtab_in_first_next_api`、`vtab_nochange_api`、`vtab_overload_function_api`、`vtab_rename_api`、`vtab_savepoint_methods`、`vtab_update_api`、`xfilecontrol_opcodes`、`xshm_barrier_doc` | 16 個 `SQLITE_INDEX_CONSTRAINT_*` 操作碼、`DISTINCT` 模式 `0..3`、串流 `vtab_in_first`/`_next`、`vtab_nochange` 略過判定、`xFindFunction` 多載、`xRename`、`xSavepoint`/`xRelease`/`xRollbackTo`、`xUpdate` 分類、40 個 `SQLITE_FCNTL_*` 操作碼，以及 `MoSeqCst` `xShmBarrier` 記憶體屏障 |

## 可觀測性 {#observability}

`core.database.sqlite.native.observability` 在四個模組中提供了獨立的遙測原語：`metric`（`MetricObsCounter`、`MetricObsGauge`，以及具備累計計數與分位數估計的依延遲分桶 `MetricObsHistogram`）、`registry`（`MetricRegistry` 與 `register_defaults`）、`exporter`（`PrometheusExporter`、`JsonLineExporter`，以及透過 `otlp_export` 匯出的 `SqliteOtlpExporter`）與 `span`（`TraceCtx`、`TracingSpan` 與 `BufferingSink`）。跨 L0–L7 的自動 `core.tracing` span 發射與 `core.metrics` 計數器尚未接線至引擎執行路徑中。

## 目錄清冊 {#catalogue-inventory}

除了八個執行層級之外，loom 還包含一組廣泛的*目錄（catalogue）*模組——以純資料與述詞定義 SQLite 的功能介面。每個目錄將一個廣為人知的功能（pragma、C-API 進入點、內建 SQL 函式或作業碼家族）編碼為具型別和型別、分類器與純函式輔助工具，使規劃器、VDBE 與 API 層能夠直接引用，而一致性測試套件也可藉此固定具體的代碼與預設值。

目錄依主題分類如下：

| 主題 | 代表性模組 |
|------|------------|
| **C-API 介面** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **SQL 運算子與內建函式** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **虛擬資料表（vtab）介面** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **規劃器與 VDBE 原語** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **分頁器、WAL 與 B-tree 內部實作** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Session、changeset 與 RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **JSON1、FTS5 與 R-tree 延伸套件** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **編碼、值與定序** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **DDL 與 DML 介面** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **診斷與內省** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **其他 API 與執行期目錄** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

SQLite 字串建構器會計算位元組數。若附加操作會超過其上限，建構器會保留先前的內容並回報 `SQLITE_TOOBIG`。後續的附加操作在呼叫 `reset` 之前都會維持該錯誤。此規則同時適用於文字附加與重複單一位元組附加。

使用 `finish_bytes` 可取得位元組串列的所有權，包括內嵌的 NUL 字元或無效 UTF-8。使用 `finish` 可讀取文字結果；它會驗證累積的位元組，若為無效 UTF-8 則傳回 `FErr(SQLITE_MISMATCH)`。

## 逐層檔案清冊 {#layer-by-layer-file-inventory}

| 層級 | 重點檔案 |
|------|----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## 命名慣例 {#naming-conventions}

目錄作者遵循一套精簡但嚴格的命名紀律，以維持匯入圖的整潔並防止無意間遮蔽標準程式庫型別：

1. **保留名稱——絕不可重複用作目錄型別。** `Result`、`Maybe`、`List`、`Map`、`Set`、`Bytes`、`Iterator`，以及變體建構子 `Ok`、`Err`、`Some`、`None`。在目錄中定義 `public type Result is | RNull | RText` 會靜默遮蔽同時匯入兩者的同層模組中的 `core.Result<T, E>`，而下游錯誤訊息只會顯示「Unknown variant constructor 'Ok'. Available variants: [RNull, RText]」——極易漏看。請改用加上專案前綴的名稱，例如 `JournalSizeResult`、`OctetLengthResult`、`CacheflushResult`。
2. **模組名稱——單數、snake_case、≤ 24 字元。** 當模組對應 C-API 介面時，優先使用 `<domain>_<aspect>_api`（`prepare_v3_flags_api`、`db_release_memory_per_conn_api`）；當對應特定功能時，則使用 `<feature>_<piece>`（`json_group_array_fn`、`wal_frame_layout`）。
3. **變體——加上領域前綴。** 可能與同層模組的另一個 `Mode` 共存的 `Mode` 列舉，應加上前綴變體：`locking_mode_pragma.Mode` 使用 `LmNormal` / `LmExclusive`，`journal_mode_pragma_api.JournalMode` 使用 `JmDelete` / `JmWal`。
4. **子模組名稱 `mod_`**——當自然名稱（`mod`、`module`、`iter`、`next`）與 Verum 關鍵字或標準程式庫協定衝突時使用——請參閱 `concat_ws_fn.fn_`、`format_fn.spec_`。

每次 CI 執行時，防護檢查（guardrail）都會走訪整個目錄樹，並在發現任何保留名稱被重新定義時回報失敗。

## 建置與覆蓋率 {#build-coverage}

| 層面 | 覆蓋範圍 |
|------|----------|
| 目錄 / 具型別介面 | 涵蓋全部 8 個引擎層級的具型別目錄模組，由 `@test: typecheck-pass` 檢查覆蓋 |
| 執行期一致性測試 | 執行期煙霧測試涵蓋 `l0_vfs/memdb_open_write_read.vr`、`l1_pager/page_roundtrip.vr`、`l2_record/varint_roundtrip.vr`、`l2_record/crc32_vectors.vr` 與 `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| 與 C-SQLite 的差異比對語料庫 | 跨實作 SQL 測試夾具（`create+insert+select`、`transaction`、`join+aggregate`、`window+cte`）與參考 C-SQLite 進行比對 |
| 效能基準測試 | 巨集資料庫查詢基準測試套件 |
| 驗證 | `@verify` 消解 B-tree 平衡與 WAL 標頭不變量 |

## 建置規範 {#build-hygiene}

兩項 CI 防護檢查強制執行最核心的不變量：

1. **命名規範。** CI 防護檢查會走訪 `core/database/sqlite/native/`，當任何目錄為 `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}` 中的任一名稱定義 `public type X is …` 時便會失敗——這些名稱皆位於標準程式庫中，重新定義將會靜默遮蔽它們。

2. **VBC 程式碼產生確定性。** CI 防護檢查會在固定測試夾具上啟動兩個子 `vtest` 程序，並斷言其（結束碼、stderr）簽章在位元組層級完全相同。雙程序設計是刻意為之——每個子程序都會取得全新的雜湊表種子，因此程式碼產生管線中任何新引入的未排序疊代都會觸發測試失敗。

## 已知限制 {#known-limitations}

* **多頁分頁器往返測試** — `memdb_pager_roundtrip.vr` 宣告為 `@test: typecheck-pass` 而非 `run-*`：多頁往返測試在已記錄的對照測試中未能完成。型別檢查耗時不到一秒，但執行時在三分鐘內未產生任何輸出（包含 `main` 中的第一個 `print`）。原因尚未查明；這並不表示存在分頁器或集合增長的瓶頸。

  另一個獨立的 512,000 個元素之 `List<Byte>.push` 對照測試在個位數秒數內完成。可使用下列指令重現該比較：

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  這些僅為已記錄的對照測試，而非效能保證。單頁的 `page_roundtrip.vr` 對照測試已完成；這並不代表多頁覆蓋已完成。

* **`PosixVfs`** — 重新匯出由 `core.sys.common` 與平台系統呼叫／`libSystem` 繫結（`random_bytes`、`current_time`、`file_size`、`truncate`、`access`）支援的 `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}`。`MappedFileShm` 將帶有路徑標籤的區域保留在程序本地記憶體中；目前尚不支援跨獨立程序的 OS 檔案支援 `mmap` WAL 索引共享。

* **與 C-SQLite 的檔案格式對等性** — 診斷測試架構可透過 VFS 路徑開啟 SQLite 3.x 檔案，然而跨越任意外部 SQLite 檔案的完整端對端 `parse_header → schema_walker → SELECT` 相容性僅為部分支援。

* **VBC（Verum 位元組碼）直譯器 `&[T]` 參數強制轉型** — 在 Tier 0 下撰寫底層系統呼叫橋接程式時，若出現遞迴上限問題，請優先使用 `&Byte` 搭配明確長度指標，而非深層巢狀的 `&[Byte]` 切片強制轉型。

* **標準程式庫跨模組 impl 區塊方法。** VBC 程式碼產生器的 `compile_module_items_lenient` 可能會靜默捨棄其主體參考了在呼叫端作用域外之跨模組函式的 impl 區塊方法。被捨棄的方法在模組載入時會以如下形式的警告呈現：

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  權宜解法：將缺少的模組加入使用端的 `mount` 清單中（例如在 `mount core.database.sqlite.native.l7_api.*` 旁加上 `mount core.database.sqlite.native.l5_sql.{parse_one}`）。

## 另請參閱 {#see-also}

- [`Loom — SQLite 引擎深入解析`](./database-sqlite-architecture) — 逐層剖析從 L0 (VFS) 到 L7 (公開 API) 的八層堆疊、每個向上邊界所承載的實際合約，以及引擎旁的目錄介面。
- [`core.database.postgres`](./database-postgres) — 純 Verum PostgreSQL v3 驅動程式：SCRAM-SHA-256、延伸協定、仿射 `PgTransaction`、查詢取消、LISTEN/NOTIFY、COPY 串流。
- [`core.database.mysql`](./database-mysql) — 純 Verum MySQL 8.0 二進位協定驅動程式：`caching_sha2_password`、`COM_STMT_PREPARE` 預備陳述式、仿射 `MysqlTransaction`。
- [`stdlib/encoding`](/zh-tw/docs/stdlib/encoding) — varint 編解碼器所在位置。
- [`stdlib/runtime`](/zh-tw/docs/stdlib/runtime) — 分頁器 actor 所使用的監督樹原語。
- [`stdlib/mem`](/zh-tw/docs/stdlib/mem) — 支援頁面快取的 CBGR arena。
