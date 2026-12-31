---
sidebar_position: 41
title: "core.database — Spindle データベースフレームワーク＆ネイティブ SQLite（「loom」）"
description: "Spindle — ベンダー非依存プロトコル、アファイントランザクション、プーリング、および純粋 Verum 組み込み SQLite エンジン（「loom」）を備えた Verum の統合マルチバックエンド・データベースフレームワーク（SQLite、PostgreSQL、MySQL）。"
status: partial
status_detail: "Ring 5 (domain)。共通の arena、capability、check_codegen、copy_metrics、db_handle、error、into_response、migrations、pool、pool_impl、pool_supervisor、protocol、query、retry、retry_run、schema、schema_diff、および types の各スイートと sqlite/{error, pool, typed_database}、ネイティブ SQLite の L0–L7 レイヤースイート（l0_vfs、l1_pager、l2_record、l3_btree、l4_vdbe、l5_sql、l6_session、l7_api）およびサブシステム（alter、auth、autovacuum_pages_api、backup、backup_api、bind、bind_pointer、builtins、busy_timeout、changegroup、changes、changeset_iter、checkpoint_api、close_api、column、complete、concurrency、config、constraints、context_api、create_collation、create_function、cte_api、datetime、dbstat、deserialize、differential、distribution、dst、encryption、errors、exec、explain、export、ext、file_control、filename_api、finalize、free_api、freelist_api、fts5、fts5_api、fts5_ranking_api、full_outer_join_api、fuzz、generated_col_api、get_table_api、having_clause_api、hooks_api、hot_journal_detector、identifier_quote_api、incrblob、index_key_sort_api、index_variants、initialize、integer_overflow_api、integrity、integrity_walker_api、interrupt、interrupt_deadline、io_methods、iter、journal_header_api、journal_mode、json1_fn_taxonomy、json_each_api、json_path_api、json_subtype、jsonb_binary_format、keyword_api、keyword_conflict_table、limits、limits_api、load_extension、lockfile、log、lookaside_allocator_api、malloc_fault_injection、master_btree_meta、math_fn_package、mem_methods、memdb_vfs_api、memory_stats、mmap_region_api、mutex、mutex_assertions、next_stmt、observability、omit_join_ordering、opcode_catalog、open_v2、os_init_api、overflow_page_api、page_struct、pager_state_machine、partial_index_api、pcache_api、pcache_dirty_list、pcache_methods、planner_cost、pragma_op_list、pragmas、prefix_like_opt、prepare、preupdate_api、printf_api、prng、progress、pushdown_filter_api、query_flattening_rule、query_invariant_hoist、randomness_api、rebaser、recursive_cte_queue、release_memory_global、result_api、returning_clause_api、row_value_api、rowid_api、rtree_geom、rtree_index_info、savepoint_ops_api、scanstatus_v2、schema_migration_state、schema_version_api、session_api、session_attach_api、shadow_vtab_meta_api、shutdown、sleep_api、snapshot_api、snapshot_isolation_api、soft_heap、sorter_api、sqlar_api、stmt_aggregate_api、stmt_introspect、stmt_param_mapping、strcmp_api、subjournal_api、subprograms、table_metadata、temp_path、test_control、testing、threadsafe、token_kind_api、tokenizer_interface_api、trace、trace_v1_legacy、trace_v2_api、trigger_action_api、two_phase_commit_api、txn_rollback_ops、unique_constraint_api、unix_vfs_lock_style、unlock_notify、update_from_api、upsert_api、utf16_codec、vacuum_into_api、value_api、value_dup_api、vdbe_register_model、verify、version_api、vfs_api、vfs_xshm_methods、view_variants_api、virtual_column_api、vtab_collation、vtab_in、vtab_module、wal2_mode_api、wal_frame_layout、walblock、where_clause_term_api、where_loop_cost_model、win32_vfs_paths、window_partition_api、xfilter_argv_api、affinity_matrix_api、alter_table_api、attach_detach_api、authorizer_api、bind_blob_v2、bind_parameter_api、bind_text_v2、bind_zeroblob、bitvec_api、bitvec_test_api、btree_cell_parse_api、changeset_apply_policy、changeset_op_codes、checkpoint_frame_range、cksm_file、client_data、collation_policy_api、column_origin、column_text16、commit_phasetwo、compile_option_detail、create_table_default_cols、cross_db_ref_api、csv_vtab_api、cursor_hint_codes、database_file_object、db_handle、db_release_memory_api、dbpage_vtab_api、declare_vtab_api、default_value_api、deferred_fk_api、destructor_api、double_quoted_string_api、drop_modules、eqp_node_emitter、exec_row_callback、explain_opcode_dump、expr_const_folding、expr_decorrelation、expr_index_api、expr_precedence_api、extended_codes、access_flags、iocap_flags、lock_modes、shm_flags、sync_flags、aggregate_context_api、aggregate_window_fn_api、application_id_pragma、auto_vacuum_pragma、autoincrement_register_api、automatic_index_pragma、backup_attach_api、between_op_api、bind_clear_api、bind_parameter_count_api、bind_parameter_index_api、bind_parameter_name_api、bind_pointer_destructor_api、bloom_filter_api、btree_balance_invariant、btree_balance_strategy、btree_seek_op_codes、busy_retry_policy、cache_size_pragma、carray_vtab_api、case_sensitive_like_pragma、case_when_api、cell_size_check_pragma、char_fn_api、check_tri_valued_api、clear_bindings_api、column_count_api、column_decltype_api、column_origin_name_api、column_type_api、compile_options_pragma、compound_select_api、concat_ws_fn、conflict_clause_api、data_count_api、data_version_pragma、date_modifier_grammar、db_cacheflush_api、db_filename_api、db_readonly_api、db_release_memory_per_conn_api、dbpage_writeguard_api、dbstatus_op_codes、declared_type_parser_api、defer_foreign_keys_pragma、drop_modules_keepset_api、drop_view_api、error_offset_api、error_str_api、expanded_sql_api、expr_affinity_resolver、expr_collation_carry、expr_in_subquery_api、fk_trigger_interaction、fkey_check_api、float_literal_guard、foreign_keys_pragma、format_fn、freelist_count_pragma、fts5_auxiliary_api、fts5_offsets_fn_api、generate_series_vtab、glob_pattern_api、hash_api、iif_three_arg_fn、incremental_vacuum_api、index_hint_api、index_scan_hint_api、insert_on_conflict_api、journal_mode_pragma_api、journal_mode_transition、journal_size_limit_api、json_group_array_fn、json_group_object_fn、json_patch_merge_api、json_tree_vtab_api、keyword_check_api、legacy_alter_table_pragma、legacy_file_format_pragma、like_escape_clause_api、limit_clause_validator、locking_mode_pragma、lookaside_two_size_api、mmap_size_pragma、mutex_class_api、nocase_ascii_fold、nocase_icu_compat_api、null_op_api、null_safe_compare_op_api、nullif_coalesce_api、numeric_affinity_coerce_api、numeric_literal_parser_api、octet_length_fn、online_backup_rate、open_v2_flags_api、order_by_term_api、page_cache_sizing_api、page_count_pragma、page_write_back_budget_api、pragma_analysis_limit_api、pragma_foreign_keys_toggle、pragma_mmap_size_api、pragma_optimize_api、pragma_query_only_api、pragma_synchronous_mode、prepare_tail_api、prepare_v3_flags_api、progress_handler_api、query_only_pragma、random_bytes_stream_api、random_vtab_api、read_uncommitted_pragma、readonly_db_detect、readonly_shm_mode_api、recursive_trigger_pragma、regexp_fn_api、result_subtype_api、returning_clause_shape、scan_direction_api、scanstatus_v2_op_codes、schema_cookie_api、secure_delete_api、secure_delete_pragma、serial_type_api、set_authorizer_codes、shared_cache_api、snapshot_get_open_api、soft_int_api、sorter_config_api、sqlite3_str_builder_api、sqlite_db_config_op、sqlite_version_fmt、stat1_schema_api、stat4_sample_api、stat4_sample_blob、stmt_busy_api、stmt_expired、stmt_isexplain_api、stmt_readonly_api、stmt_status_op_codes、string_agg_fn、subquery_coroutine_api、subquery_materialization_api、synchronous_pragma、system_errno_api、temp_store_policy、temp_store_pragma、text_to_int_strict_api、total_changes64_api、trace_v2_payload_api、trigger_recursion_limit、truncate_optimization、txn_state_api、union_all_flatten_api、unixepoch_fn、update_hook_payload、uri_param_decode_api、user_version_pragma、utf8_validator、vacuum_truncate_api、value_frombind_api、value_pointer_type_api、vdbe_subprogram_api、vfs_xcurrenttime_api、vfs_xrandomness_api、vfs_xsleep_api、vtab_constraint_ops、vtab_distinct_api、vtab_in_first_next_api、vtab_nochange_api、vtab_overload_function_api、vtab_rename_api、vtab_savepoint_methods、vtab_update_api、wal_autocheckpoint_pragma、xfilecontrol_opcodes、xshm_barrier_doc、zeroblob_fill_api、profiler、rbu、recover、replication、result_codes、rtree、session、shadow_tables、sql_render、statistics、status、stmt_cache、test_vectors、text_encoding、triggers、txn、uri、vacuum、views、vtab_helpers、vtabs、wal_index、window_frame_api）、ならびに MySQL／PostgreSQL のワイヤ、認証、コーデック、プール、typed_database、row、notify、セッション、非同期接続／COPY／型付きデータベース、論理レプリケーションの各スイートは core-tests/database でインタープリタカバレッジを持ちます。ライブなマルチバックエンド・ネットワーク経路およびネイティブ AOT パリティは引き続き部分的です。"
locale: "ja"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/ja/docs/stdlib/database"
---

# `core.database` — Spindle データベースフレームワーク {#core-database-spindle-database-framework}

**Ring 5（`domain`） — 統合マルチバックエンド・データベースフレームワークおよび組み込み SQLite エンジン**

`core.database` は Verum の統合マルチバックエンド・データベースフレームワークである **Spindle** です。ベンダー非依存のプロトコルと 3 つの純粋 Verum データベースバックエンドを単一の名前空間の下に整理しています。

| モジュール | 役割 | 専用ガイド |
|---|---|---|
| `core.database.common` | ベンダー非依存プロトコル（`Adapter`、`Connection`、アファイン `Transaction`、関連型 `type Mode` を持つ `Pool`、`Row`、`Params`、`PreparedQuery<R, P>`、`DbError`、`RetryPolicy`、`Capability` — サブモジュール `protocol`、`pool`、`query`、`error`、`retry`、`capability` からマウント） | 以下で解説 |
| `core.database.sqlite` | 純粋 Verum 組み込み SQLite 3.x エンジン（コードネーム **loom**、`core.database.sqlite.native` 配下） | [Loom — SQLite エンジン詳細解説](./database-sqlite-architecture) |
| `core.database.postgres` | 純粋 Verum PostgreSQL v3 ワイヤードライバ（`libpq` 不要） | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | 純粋 Verum MySQL 8 バイナリプロトコルドライバ（`libmysqlclient` 不要） | [`core.database.mysql`](./database-mysql) |

このページでは、バックエンド横断の **Spindle** 抽象化（コネクションプール、ケイパビリティハンドル、リトライ、マイグレーション、ベンダー間のパリティ）と、組み込みの **loom**（`core.database.sqlite.native`）エンジン API の両方を解説します。

## バックエンドの選択 {#choosing-a-backend}

| バックエンド | マウントパス | デプロイモデル | エラー型 |
|---|---|---|---|
| **SQLite（「loom」）** | `core.database.sqlite` | インプロセス純粋 Verum 組み込みエンジン（C / `libsqlite3` 不要） | `SqliteApiDbError`（Spindle 境界で `DbError` へマップ） |
| **PostgreSQL** | `core.database.postgres` | ネットワーク越しの PostgreSQL v3 ワイヤプロトコル（`PgAdapter` / `PgPool`、`libpq` 不要） | `DbError` |
| **MySQL** | `core.database.mysql` | ネットワーク越しの MySQL 8 バイナリプロトコル（`libmysqlclient` 不要） | `DbError` |
| **バックエンド非依存コード** | `core.database.common.*` | `Adapter` / `Connection` / `Pool` プロトコルに対するジェネリック実装 | `DbError` |

## クイックスタート {#quick-start}

DDL 権限付きでインメモリの組み込み SQLite（「loom」）データベースを開き、テーブルを作成して行を挿入し、クエリで取得し直します。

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

## 組み込み SQLite エンジン（「loom」） {#embedded-sqlite-engine-loom}

`core.database.sqlite.native`（コードネーム **loom**）は、Spindle 内に実装された SQLite 3.x の純粋 Verum 再実装です。C コードは一切含まれず、仮想ファイルシステムから VDBE インタープリタまでの全層が Verum で記述されており、オーケストレーションには標準ライブラリのアリーナアロケータ、非同期ランタイム、およびスーパーバイザツリーを使用しています。

loom が存在する理由は、SQLite の C 実装が POSIX 的なシングルプロセス環境を前提としているためです。Verum ランタイム内部に組み込むことで、次の利点が得られます。

- **構造化並行性（Structured concurrency）。** ページャーは標準ライブラリのスーパーバイザツリーに監視されるアクターとして動作し、チェックポインター、WAL ライター、カーソルタスクは他の Verum サブシステムと同じライフタイム機構の下で実行されます。
- **アリーナベースのページキャッシュ。** ページは世代エポックタグ付きの CBGR（ケイパビリティ付き世代参照）アリーナに配置されるため、ページャーの再起動をまたいで残存した不正なカーソルは、古いバイト列を返すのではなく安全に失敗します。
- **機械検証された不変条件。** B-tree のバランス、WAL ヘッダのチェックサム、ページスロットの整合性には `@verify` 契約が付与されており、ビルド時に SMT 層によって証明（discharge）されます。
- **テスト容易性。** フォールトインジェクション機能を備えた `MockVfs` が本番用の `PosixVfs` と同じ `VfsProtocol` 上に実装されているため、実際の SQLite を対象とした決定論的シミュレーションテスト（DST）をファーストクラスのテストモードとして利用できます。

## アーキテクチャ {#architecture}

コードベースは上から下へ 8 つの層（L0 — VFS から L7 — パブリック API まで）に階層化されており、「各層は自身より下の層にのみ依存する」という単一のルールに従っています。各層の個別の解説は [`Loom — SQLite エンジン詳細解説`](./database-sqlite-architecture) を参照してください。以下の図は全体像です。

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 セッション: SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL: レキサー、パーサー、リゾルバ、プランナー、コード生成"]
    L4["L4 VDBE: レジスタ SSA バイトコード VM"]
    L3["L3 B-tree: カーソル、ページレイアウト、バランス"]
    L2["L2 レコード: varint、型アフィニティ、照合順序"]
    L1["L1 ページャー: アクター、ページキャッシュ、WAL + ロールバックジャーナル"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

直交する軸：

| 軸 | 関心事 |
|------|---------|
| **S** — 監視（Supervision） | ページャーとチェックポインターを管理するスーパーバイザツリー。`core.runtime.supervisor` による障害伝播 |
| **O** — 可観測性（Observability） | 全層を囲む `core.tracing` スパン。`core.metrics` によるカウンタおよびヒストグラム |
| **V** — 検証（Verification） | `@verify` 篩型と SMT により証明される B-tree / WAL 不変条件 |
| **T** — テスト（Testing） | 決定論的シミュレーションテスト（DST）、ファズテスト、および C 版 SQLite との差分チェック |

## 標準ライブラリの再利用 {#stdlib-reuse}

loom は独立したサイロでは**ありません**。標準ライブラリの次のプリミティブを利用しています。

| 標準ライブラリプリミティブ | 使用箇所 |
|------------------|-------|
| `core.encoding.varint` | SQLite の varint エンコーディング（レコードヘッダ、rowid） |
| `core.collections.list`, `core.collections.map` | ページャーキャッシュにおける所有権付きページバッファ、行ストレージ、およびページ番号検索 |
| `core.sys.common` + プラットフォーム固有 `core.sys.{linux, darwin, windows}` | `l0_vfs` 内のプラットフォームファイル I/O、アドバイザリロック、および `fsync` / `fdatasync` |
| `core.database.sqlite.native.observability` | 組み込みの `MetricRegistry` および JSON-lines エクスポータ |

## データベースを開く {#opening-a-database}

`Database.from_connection(connection)` は、開かれた `SqliteNativeConnection` の所有権を取得し、そのアクセスモードおよび進行中のトランザクションを保持します。

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // 3 つのケイパビリティレベル — 読み取り専用 / 読み書き / 管理者 (DDL)。
    // DDL（`CREATE TABLE`）には `open_admin()`（`ConnectionMode.CmAdmin`）が必要です。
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

### ケイパビリティレベル {#capability-levels}

| モード | SELECT | INSERT / UPDATE / DELETE | CREATE / DROP / ALTER |
|------|------------|------------------------------|---------------------------|
| `ConnectionMode.CmRead` | 可 | — | — |
| `ConnectionMode.CmWrite` | 可 | 可 | — |
| `ConnectionMode.CmAdmin` | 可 | 可 | 可 |

`CmAdmin` なしで DDL 操作（`CREATE TABLE`、`DROP TABLE`、`CREATE INDEX`）を試みると VDBE 実行前に `SqliteApiDbError.DbAuthDenied` で失敗し、`CmRead` 接続での書き込み試行は行の変更がコミットされる前のライトバック時（`publish_rows`）に `SqliteApiDbError.DbReadonly` で拒否されます。

## L7 — パブリック API {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // アファイントランザクションハンドル — 下の「Transaction」セクションを参照。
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

    public fn close(self);                                        // アファイン消費
}
```

### アファイン `Transaction` {#affine-transaction}

`SqliteTransaction` は `affine` として宣言されており、**最大 1 回の消費的使用**を許可します。この宣言は、スコープを抜ける前の消費を強制するものではありません。より強い局所的な消費義務を表すのは `linear` または `@must_consume` ですが、これらのトランザクションハンドルにはどちらも付いていません。[線形性（linearity）](/ja/docs/language/linearity)を参照してください。

呼び出し側は、手動で開始したトランザクションを `commit_tx` または `rollback_tx` で明示的に終了し、返されたエラーを処理する必要があります。これは API の使用要件であり、`affine` から推論される保証ではありません。早期リターン、パニック、またはキャンセルによって終端呼び出しがバイパスされる可能性があります。そうした経路における自動ロールバックやリソース解放は、両方の実行バックエンドで確立されているわけではありません。また、トークンを消費してもデータベース操作が成功したことの証明にはなりません。終端呼び出しは所有権を受け取った後にエラーを返すことがあります。

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // 整合性チェック用の tx-depth スナップショット
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

多層防御（Defence-in-depth）：`commit_tx` は接続の tx-depth（サーバー側の `ReadyForQuery` 相当ごとに駆動される値）をチェックし、セーブポイントが未処理のまま残っている場合は実行を拒否します。トランザクション状態を破損させるのではなく、`DbMisuse(...)` を返します。

### スコープ付きトランザクション {#scoped-transactions}

`Database.with_transaction(work)` は開かれた接続の所有権を受け取り、結果とともに返します。このメソッドは deferred トランザクションを開始します。`with_transaction_immediate(work)` は immediate トランザクションを開始します。すでにトランザクションが開いている場合、呼び出し側は同じ接続と `DbMisuse` エラーを受け取り、以前から開いていたトランザクションはアクティブなまま維持されます。

`SqliteTransactionWork` を実装し、関連型 `Output` を宣言して、`run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>` を実装してください。結果には所有権付きデータ、またはトランザクションより長く生存する呼び出し側提供の参照を含めることができます。

`run` の実行中、`session.execute(&sql)` は元の接続上で SQL を実行します。`session.query_all(&sql)` は所有権付きの行を読み取り、`session.inspect(observer)` は `Result<(), SqliteApiDbError>` を返す同期オブザーバにデータベースを貸し出します。トランザクション制御は外側の操作が所有します。`session.execute` を通じて `BEGIN`、`COMMIT`、`ROLLBACK`、`SAVEPOINT`、または `RELEASE` を発行すると、`DbMisuse` が返されます。

トランザクションセッションは接続が返される前に閉じられます。保持されたセッションを後から使用すると `DbMisuse` が返されます。`Ok` 結果は変更された行をコミットします。コミット時のエラーは呼び出し側に返されます。`Err` 結果は行の変更をロールバックし、操作から返されたエラーを保持します。`CREATE TABLE` などのスキーマ変更は、ネイティブ接続のインメモリカタログ内ではロールバック後も残ります。

次のコールバックはテーブルを作成して支払いレコードを書き込みます。呼び出し側は返された接続を使って、コミットされた金額 `41` を読み取ります。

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

### オンラインバックアップ {#online-backup}

`backup_to_path_in_one_go` はコミット済みの SQLite ページをコピーし、宛先を閉じた後、完了したファイルを再度開きます。開かれた `Database`、あるいはコピー・ファイナライズ・クローズ・再オープン時のエラーを返します。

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

バウンド付きコピーを行う場合、`backup_init_to_path(&source, path)` が宛先ファイルを開きます。`backup_init_into(&source, destination)` は既存の書き込み可能なデータベースを受け取ります。返されるアファイン型の `BackupSession` がその宛先を所有します。毎回の `backup_step` には同じソース接続を渡してください。バッチサイズを指定するには `from_n_pages(n)` を使用します。ゼロは何も行わないことを要求し、負の値は残りの全ページを要求します。`session.page_count()` および `session.remaining()` はページ単位で進捗を報告します。

最終ステップが成功すると、ステージングされたページが書き込まれ、宛先がソースのサイズに合わせてリサイズされ、物理サイズがチェックされたうえで、宛先に設定された同期ポリシーが適用されます。これらの操作の後に `BoDone` が返されます。I/O 障害が発生した場合は `BoFailed` が返されます。`backup_finish` と `backup_abandon` はどちらも、所有している宛先を呼び出し側に返還します。中断されたセッションには部分的なページが含まれている可能性があります。そのファイルは、返還された宛先が閉じられるまで排他ロックされたままになります。`Database.close()` は保留中のページをフラッシュして下位ハンドルを解放し、ユニット値 `()` を返します。ファイナライズ中の I/O 障害により、宛先が部分的に書き込まれた状態のままになることがあります。

ファイルを開くヘルパー関数群は 4096 バイトページを使用します。ソースはロールバックジャーナリングを使用している必要があり、そのヘッダのページサイズはページャーと一致している必要があります。各データベースとそのジャーナルには、SQLite が使用するものと同じパス名を使用してください。各バッチはソース上で共有 SQLite ロックを保持します。バッチ間でページ数または SQLite ヘッダの変更カウンタが変化した場合（ファイルサイズが変わらないコミットを含む）、コピーは最初からやり直されます。宛先は初期化から最終同期まで排他 SQLite ロックを保持します。ロックの競合、アクティブなソーストランザクション、またはダーティなページャーがある場合、初期化時に `DbBusy` が返されます。

この操作は、隣接する `-journal` または `-wal` が存在するソースや宛先（クラッシュ後に残存したジャーナルを含む）を拒否します。コピーする前に SQLite でリカバリを完了してください。WAL モードのソース、および接続のインメモリカタログや行ストアに保持されている SQL 変更も `DbUnsupported` を返します。ソースと宛先が同じファイルであるコピーは `DbMisuse` を返します。

### 接続レベルのフック {#connection-level-hooks}

8 種類の観測サーフェス（`commit` / `rollback` / `update` / `pre_update` / `authorizer` / `busy` / `progress` / `trace`）は、`core.database.sqlite.native.l7_api` の自由関数（`set_commit_hook`、`set_rollback_hook`、`set_update_hook`、`set_pre_update_hook`、`set_authorizer`、`set_busy_handler`、`set_progress_handler`、`set_trace_hook`）を通じて接続します。最後に登録されたサブスクライバが有効になります（Last subscriber wins）。

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` は接続が COMMIT を確定する*前*に発火します。`CdAbort(msg)` を返すと強制的な ROLLBACK に切り替わります。update フックは L4 VDBE の Insert / Update / Delete オペコードから発火します。変更ログはプログラム実行ごとに記録され、L6 ライトバックブリッジによってリプレイされるため、サブスクライバはコミットされたすべての行変更について `(op, schema, table, rowid)` タプルを受け取ります。

### 型付き PRAGMA サーフェス {#typed-pragma-surface}

生の `db.execute("PRAGMA cache_size = 1000")` も動作しますが、型安全性が失われます。タイプミス（`cach_size`）は C 版 SQLite では黙って no-op になります。型付きサーフェスでは `PragmaKind` 列挙型を使用するため、スペルミスは*コンパイルエラー*になります。

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

汎用サーフェス（`pragma_get` / `pragma_set`）は、値を抽象的に保持する必要がある呼び出し側（CLI ドライバ、REPL、監査ログのリプレイなど）向けに `PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }` を返し、また受け取ります。

`pragmas.dispatch.execute` はインメモリの `PragmaConfig` も受け付けます。名前は大文字・小文字を区別せずに解決され、代入されたレジスタまたは括弧付き引数のいずれかを受け入れます。`pragma_list` を読み取ると、検索に使用されるものと同じカタログ内の名前一覧が返されます。無効な値は `PrError` を返し、以前の設定を保持します。たとえば `page_size` は 512 から 65536 までの 2 のべき乗を受け入れます。`integrity_check` を含め、ページデータやスキーマデータを必要とする操作は、このエントリポイントでは `PrError` を返します。

### インクリメンタル BLOB I/O {#incremental-blob-i-o}

rowid テーブル内の BLOB または TEXT セルに対するハンドルを開きます。読み取りは要求されたバイト範囲をコピーします。書き込みはストレージ型と元のバイト長を保持します。無効な UTF-8 を生成する TEXT 書き込みは `DbDataTypeMismatch` を返し、セルを変更せずに残します。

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

`blob_bytes` はオープン時に記録されたサイズを返します。空の操作であっても、ハンドル、オフセット、および書き込み権限がチェックされます。`blob_reopen` が失敗するとハンドルは無効化されます。ネイティブ行ストアは行を位置で識別しているため、テーブル内の行を削除または並べ替える前にハンドルを閉じてください。

### コンパイル済みステートメント ID のキャッシュ {#caching-compiled-statement-ids}

`core.database.sqlite.native.stmt_cache.cache` モジュールは、コンパイル済みステートメントに整数 ID を割り当てる呼び出し側向けに `StatementCache<P>` を提供しています。兄弟モジュール `policy` の `lru()`、`lfu()`、または `fifo()` を使って `cache_new(capacity, lru())` で作成します。キャッシュは渡されたポリシーの所有権を持ちます。実行時にポリシーを選択するには、生存中の `&dyn EvictionPolicy` を指定して `borrow_policy(policy)` を渡してください。

`insert` と `lookup` は SQL テキストとナノ秒単位の単調増加タイムスタンプを受け取ります。ヒットするとエントリのタイムスタンプと再利用回数が更新されます。同等のキーを挿入すると、そのプログラム ID が置き換えられ、再利用が記録されます。LRU は最も古いタイムスタンプを退避します。LFU は最も使用回数の少ないエントリを退避し、同数の場合はタイムスタンプでタイブレークします。FIFO は挿入順で選択します。カスタムポリシーでは、各候補に対して `evictable()`、`use_count()`、`last_used_ns()` を検査できます。ポリシーが退避を拒否するか、ピン留めされたエントリや範囲外のエントリを選択した場合、満杯のキャッシュは `CeNoSpace` を返します。

`pin` は退避や `clear_unpinned()` からエントリを保護します。`stats_snapshot()` はヒット数、ミス数、退避数、ピン留め数、容量を報告します。`CacheKey.positional_parameter_count()` および `named_parameter_count()` は、匿名プレースホルダの出現数と一意な名前付きパラメータの数を報告します。

### FTS5 ポスティングの読み取り {#reading-fts5-postings}

`core.database.sqlite.native.fts5.index` モジュールは、`InvertedIndex.add_posting(term, posting(rowid, column, position))` を通じて出現情報を受け付けます。`flush()` は現在のターム辞書を L0 セグメントへ移動します。その後の `lookup(&term)` は、すべてのセグメントとライブバッファから一致する出現情報を、行 ID、列、トークン位置の昇順でマージします。`PostingList.get(index)` は、これら 3 つの座標を持つオプショナルな出現情報を返します。`term_frequency()` は出現総数をカウントし、`unique_rowids()` は重複を除いた符号付き行 ID 数をカウントします。

兄弟モジュールがインメモリ FTS5 パイプラインを補完します。`fts5.tokenizer` は `simple`、`unicode61`、`porter`、および `trigram` の各トークナイザを提供します。`fts5.query.{ast, parser, executor, ranker}` はブール（`AND`/`OR`/`NOT`）、引用符付きフレーズ、および `NEAR` クエリを解析して `InvertedIndex` に対して実行し、一致する行を BM25（`bm25_default()` は `k1 = 1.2`、`b = 0.75` を使用）でランク付けします。`fts5.merger` はレベル `L0`–`L3` にわたる LSM コンパクションの判定を計算し、`fts5.helpers` は `highlight` および `snippet` のテキスト整形を提供します。

### Spindle アダプターファサード {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` は、明示的なトランザクションハンドル、オンラインバックアップ（`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`）、フック、および PRAGMA を `core.database.common.error.DbError` へ適合させます。アダプター上では `begin_tx`、`commit_tx`、`rollback_tx` を使用し、スコープ付きトランザクション処理およびインクリメンタル BLOB（`blob_*`）操作には `core.database.sqlite.native.l7_api.Database` を直接使用してください。

### コネクションプールと解放 {#connection-pools-and-release}

`SqlitePool`、`PgPool`、および `MysqlPool` はそれぞれのアダプター設定を所有します。`launch` は制限値を検証し、設定された最小数の接続を開きます。最小数がゼロの場合、最初の接続試行は `acquire` まで遅延されます。アダプターがオープンエラーを返した場合、プールはそれを呼び出し側に転送します。カスタムの `ConnectionPool<C>` は同期ファクトリを受け取ります。

`acquire` が成功すると、新しいチェックアウト ID を持つアファイン型の `PooledConnection<C>` が返されます。その接続とアリーナは一体となって移動します。健全なチェックアウトを返却すると、同じ接続が再利用可能になり、`conn_mut()` を通じて行われた変更もそのまま引き継がれます。

どちらの解放メソッドもチェックアウトを消費します。エラー時を含むすべての戻り経路で、その処分方法を選択してください。

| 呼び出し | プールロック取得後の動作 | 制限事項 |
|---|---|---|
| `release_healthy()` | 接続アリーナをリセットし、接続とアリーナをキューに戻し、チェックアウト数をデクリメントした後、待機中の呼び出し側に通知します。 | 健全性の判定は呼び出し側が行います。この呼び出し自体はヘルスチェックを実行しません。 |
| `release_discard(reason)` | アリーナを破棄し、接続値を手放し、チェックアウト数をデクリメントした後、待機中の呼び出し側に通知します。 | 明示的なベンダーのクローズ呼び出しは行われません。値を破棄しても、その下位リソースが閉じられたことの証明にはなりません。 |

どちらのメソッドも `()` を返します。ポイズン化されたロックがあると、キューとカウンタは更新されません。スコープの脱出、パニック、およびキャンセルによって、チェックアウトが未返却のまま残ることがあります。`drain` を呼び出す前に新規取得を停止してください。`drain` はデッドラインまで未返却のチェックアウトの完了を待ち、アイドル状態の接続のアリーナを破棄します。ベンダー固有の接続クリーンアップは接続型に依存します。

`pool.stats()` は `PoolStatsSnapshot` を返します。`idle` フィールドは待機中の接続数をカウントします。`in_use` はチェックアウト中の接続数と、ファクトリが接続を開いている途中の予約数をカウントします。`total` はそれらの合計です。`total_acquired` は成功したチェックアウト数、`total_timeouts` は取得タイムアウト数、`total_errors` は失敗したファクトリ呼び出し数をカウントします。健全な解放が行われるたびに `total_arena_resets` がインクリメントされます。プールロックがポイズン化されている場合、7 つのフィールドすべてがゼロに設定されたスナップショットが生成されます。[Connection pool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` は別個のアファイン・プロトコル表現です。コンストラクタとアクセサを提供しますが、`release`、`with_connection`、および `Drop` 実装を持ちません。これは上述の同期プールが返す具象ハンドルではありません。

非同期の PostgreSQL プールおよび MySQL プールは、異なるアファインガードである `AsyncPgPoolGuard` と `AsyncMysqlPoolGuard` を使用します。それらの明示的な `release().await` はチャネル送信を試み、宣言された `Drop` 本体はノンブロッキングの `try_send` を試みます。どちらも送信結果を破棄し、健全性や破棄の判定を受け付けません。これらの実装では、特にパニックやキャンセルが発生した場合に、インタープリタとネイティブ実行の双方で返却の成功や正しいデストラクタのタイミングは確立されていません。ソースレベルの挙動については、`core/database/common/pool_impl.vr`、`core/database/postgres/async_pool.vr`、および `core/database/mysql/async_pool.vr` の解放経路を参照してください。

### COPY 転送の観測 {#observing-copy-transfers}

PostgreSQL の COPY ライターおよび MySQL のバルク転送ライターは `CopyMetricsSnapshot` を公開しています。`chunks_sent()` および `bytes_sent()` メソッドは成功した書き込み回数をカウントします。`cancellations()` はキャンセルイベント数を報告します。`last_write_us()` は Unix エポックからのマイクロ秒単位で最終書き込み時刻を返します（初期化時はゼロ）。

`CopyMetrics.clone()` はライブカウンタを共有します。スナップショットはコピーされた数値を保持し、転送が継続してもその値を維持します。各カウンタは並行書き込み中に独立してサンプリングされます。`microseconds_since_last_write()` は最初の書き込み前は `-1` を返し、ウォールクロックが逆行した場合は経過時間をゼロにクランプします。

### データベース操作のリトライ {#retrying-a-database-operation}

安全に再実行できる操作には `run_with_retry_sync(policy, body)` を使用します。`body` は `Result<R, DbError>` を返します。ランナーは最初の成功結果を返すか、`DbError.is_retryable()` が false の場合または試行回数バジェットを使い切った場合に元のエラーを返します。`RetryPolicy.default()` は初回を含めて 5 回、`aggressive()` は 10 回の試行を許可し、`disabled()` は 1 回だけ実行します。[Retry policy](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

各リトライでは、ゼロから現在の指数的上限までの間の遅延時間が選択されます。`policy.with_seed(seed)` を指定すると、毎回同じ遅延シーケンスを再現できます。ゼロのシードはデフォルトのシーケンスを選択します。同期ランナーは次の試行の前に待機します。非同期版の `run_with_retry` は同じボディを受け取り、タイマーを await します。`run_with_retry_inspect_sync` および `run_with_retry_inspect` バリアントは、各リトライの前に失敗した試行番号（1 始まり）、エラーメッセージ、および選択された遅延（ミリ秒単位）を引数にしてオブザーバを呼び出します。[Retry runners](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### 適応的プールサイジング {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` は CPU ごとに 1 接続（最小 1）から開始します。デフォルトの上限は初期サイズの 2 倍で、最大 `Int.MAX` です。取得レイテンシ（ミリ秒単位）を `record_acquire_latency` に供給します。正のレイテンシが観測された後、`tick()` は平滑化されたレイテンシと記録された最小レイテンシを比較します。差が 3 ms 未満であれば推奨サイズを 1 増やし、6 ms を超えていれば 1 減らします。3〜6 ms の値は現在のサイズを維持します。`resize_count()` は推奨サイズが変更された回数をカウントします。[Sizing configuration](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Pool supervisor](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### 篩述語の SQL CHECK へのコンパイル {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` は、構造化された Verum の篩述語（`RefinementPredicate`）を、PostgreSQL、MySQL、および SQLite にわたる多層防御 DDL 向けの方言固有の SQL `CHECK` 句本体へと変換します。

簡潔なコンストラクタ（`int_range`、`int_min`、`int_max`、`positive`、`non_negative`、`len_min`、`len_max`、`len_range`、`not_empty`、`regex`、`one_of_int`、`one_of_text`、`or_null`、`all`、`any`、`not_`）で述語を構築し、`to_check_sql(&pred, &col, adapter)` または `to_check_sql_for_column(&pred, &col, nullable, adapter)` でローワリングします。

- **正規化**: 自明な述語（`RpTrue`、空の `all([])`、または `or_null(RpTrue)`）は `Maybe.None` を返すため、呼び出し側は空の `CHECK ()` 句を省略できます。反転した範囲（`lo > hi`）および空の `one_of_*` 集合は `FALSE` に簡約され、縮退した `int_range(v, v)` は `= v` にまとめられます。
- **NULL 許容性**: `nullable` が `false` の場合、`to_check_sql_for_column` は外側の `or_null(...)` ラッパーを取り除くため、非 NULL 列で冗長な `IS NULL OR (...)` 分岐が出力されません。
- **方言規則**: PostgreSQL と SQLite は列識別子を二重引用符（`"col"`）でクォートし、MySQL はバッククォート（`` `col` ``）を使用します。長さ関数は `char_length`（PostgreSQL）、`CHAR_LENGTH`（MySQL）、および `length`（SQLite）へとローワリングされます。正規表現述語は PostgreSQL では `~` を、MySQL（文字列リテラル向けにバックスラッシュを二重化）および SQLite では `REGEXP` を出力します。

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

[CHECK コード生成](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### ケイパビリティ型付きプールハンドル {#capability-typed-pool-handles}

`Database<P, C>` は型 `P` の共有プールを保持します。マーカー `C` は、ハンドラが呼び出せるアダプターメソッドを選択します。アダプターはチェックアウトのために下位のプールを借用します。アプリケーションは `capability_name()` を通じてマーカーを、`capabilities().has(flag)` を通じてランタイムフラグを検査できます。

結果順にすべての行を読み取るには `SqliteConnection.query_all(&sql)` を使用します。`query_first(&sql)` は最初の行の後に停止し、クエリが行を生成しない場合は空のリストを返します。どちらのメソッドも共有接続参照を受け取り、SELECT の結果およびカタログ PRAGMA を読み取ります。いずれかのクエリメソッドを通じて書き込みを送信すると SQLSTATE `25006` が返されます。変更には `SqliteConnection.execute` を使用してください。

`Database<SqlitePool, C>` を使用する際は、`core.database.sqlite` から操作プロトコルをマウントしてください。マーカー `C` によって、ハンドルが呼び出せる操作が決まります。

| プロトコル | 必要なケイパビリティ | 操作 |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

0 行を返す成功クエリでは、`query_rows` から空のリストが、`query_first` から `Maybe.None` が返されます。各トランザクションは、`commit()` または `rollback()` がその `SqliteTxScope<SqlitePool>` を消費するまで 1 つのプールチェックアウトを保持します。匿名のインメモリ SQLite データベースは 1 つの接続に属します。最大数が 1 のプールは健全な解放をまたいでテーブルを保持しますが、その接続を破棄すると次のチェックアウトで新しいデータベースが開かれます。[SQLite connection](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Pooled SQLite operations](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

管理者ハンドルは、読み取り/書き込み/トランザクション、または読み取り専用アクセスに権限を縮小できます。また、COPY を明示的に委譲することもできます。その結果得られる `DbCopy` ハンドルは READ、WRITE、COPY を持ち、`DbRead` へ縮小可能です。PostgreSQL 通知ハンドルは READ と NOTIFY を持ち、`notify_database_from_pool` を使ってプールから作成します。メソッドによって送信された SQL テキストに対しては、データベースサーバーが認証済みロールの権限を強制します。[Database handle](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Capability markers](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### カタログスナップショット {#catalog-snapshots}

PostgreSQL と MySQL は、各アダプターの `introspect` モジュールで `introspect_schema(conn, schema)` を公開しています。結果は `core.database.common.schema.SchemaSnapshot` です。取得したデフォルトスキーマ内のテーブルを検索するには `snapshot.table("", name)` を使用するか、スキーマ名を明示的に渡してください。`schema_diff.diff(before, after)` は順序付きの変更リストを返し、両方の入力スナップショットを呼び出し側が引き続き利用できるよう保持します。

複合外部キーでは、各ローカル列が対応する参照先列と対になって保持されます。PostgreSQL アダプターは、外部キーが一意インデックスとは異なる順序で参照先列を指定している場合も含め、これらのペアを制約定義順に読み取ります。

SQLite は `core.database.sqlite.introspect` で `introspect(&conn)`（`&SqliteConnection` を借用）を公開しています。この関数は `sqlite_version()` からエンジンバージョンを読み取り、カタログフィールドのストレージクラスと位置を検査します。バージョンの欠落、不正な形式の行、または列メタデータを持たない既知テーブルがある場合はデータベースエラーを返します。ネイティブ SQL エンジンはカタログ PRAGMA の行生成を備えていないため、完全なライブ SQLite スキーマスナップショットは利用できません。

### マイグレーションジャーナルエントリ {#migration-journal-entries}

`core.database.common.migrations.store` にあるベンダー非依存の `MigrationStore` プロトコルは、`upsert_entry(entry)` および `execute_step(sql, entry)` に渡された `JournalEntry` の所有権を取得します。アダプターは呼び出し完了後もその行をジャーナルに保持できます。`execute_step` に渡されるステートメントは共有参照 `&Text` です。ランナーは順方向ステップとロールバックステップの両方で、マイグレーションプランからそれを借用します。

ネイティブ SQLite アダプターは、スキーマ変更がロールバック後も残るため、トランザクション的ステップを実行する前に `migration_atomicity_unavailable` を報告します。`transactional` が `false` に設定されている場合は、SQL を実行してからジャーナルエントリを書き込みます。SQL の失敗には `migration_sql` コードと下位の SQLite 診断情報が含まれます。

### Postgres + MySQL パリティサーフェス {#postgres-mysql-parity-surface}

同じアーキテクチャパターンは他のバックエンドにも拡張されています。

| ケイパビリティ | SQLite | Postgres | MySQL |
|---|---|---|---|
| アファイントランザクション | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| クエリキャンセル | （`sqlite3_interrupt`） | `cancel_running_query` | `cancel_running_query` / `cancel_session`（`AsyncMysqlConnection`） |
| LISTEN/NOTIFY / レプリケーションストリーム | （相当機能なし） | `listen` / `notify` / `take_notifications` | Binlog ストリーミング（`BinlogConfig`、`connect_binlog_async`） |
| バルク取り込み | （トランザクションバッチ） | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| プリペアドステートメント | `prepare` | 拡張プロトコル | `prepare` / `execute_prepared` |
| オンラインバックアップ | `backup_*` | （`pg_basebackup` — サーバー側） | （`mysqldump` — サーバー側） |
| フック | commit / rollback / update | （ロジカルレプリケーション — サーバー） | （binlog — サーバー） |
| 型付き Pragma | `pragma_*` | （相当機能なし） | （相当機能なし） |
| BLOB I/O | `blob_*` | bytea 値（ラージオブジェクトは利用不可） | サーバー BLOB |

### `SqliteApiDbError` — SQLSTATE 形式のタグ付き直和型 {#sqliteapidberror-sqlstate-style-tagged-sum}

このモジュールの下には 2 つの異なるエラー型が存在し、`match` を行う際にその違いが重要になります。ここで示すのは `core.database.sqlite.native.l7_api` にある loom 固有の型であり、名前は **`SqliteApiDbError`** です。一方、アダプター横断の `DbError`（`core/database/common/error.vr`）はまったく別の直和型（`ConnectionFailed`、`QueryFailed`、`DecodeFailed`、`EncodeFailed`、`TimedOut`、`Cancelled`、`RefinementViolated`、`PoolFailure`、`AuthFailed`、`Adapter`）であり、Postgres または MySQL アダプターが返すエラー型です。

アダプターは、`SqlState.parse`（5 文字の ASCII 大文字英字または数字を受け付ける）から生成した `SqlState` を伴う `DbError.QueryFailed` を構築できます。`state.code()` は検証済みテキストを借用します。ベンダー固有のエラーについては、`AdapterSpecific.new(adapter, code, message, retryable)` がアダプター独自のコードと診断メッセージを記録します。`code()` および `message()` アクセサはそれらの値を借用します。ベンダーメッセージにはサーバーの詳細情報が含まれることがあります。

SQLite アダプターは `IOERR` と `CANTOPEN` についてネイティブメッセージを保持します。どちらもリトライ不可の `DbError.Adapter` を返します。ロック競合（`BUSY` または `LOCKED`）ではリトライが許可されます。中断されたステートメントは `DbError.Cancelled` を返し、制約違反は SQLSTATE `23000` を運びます。

サービスはリトライ判断に `DbError.is_retryable()` を、構造化された制約違反の取得に `as_constraint_violation()` を使用できます。返される違反オブジェクトは `kind()` と `detected_at()` に加え、オプショナルな `column()` と `predicate()` を公開しています。クライアント側の篩型は列名と述語を提供します。サーバー側の違反は SQLSTATE から種別を導出し、`predicate()` にクォートされた制約名を提供することがあります。

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // ロック競合；リトライ可能
    | DbLocked                     // 他のトランザクションがロックを保持中
    | DbOutOfMemory
    | DbReadonly                   // 読み取り専用接続への書き込み試行
    | DbInterrupted                // ユーザーによるキャンセル
    | DbIoError(Text)              // 下位 VFS の障害
    | DbCorrupt(Text)              // ページチェックサム / フォーマット違反
    | DbFull                       // ディスク容量不足
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK、UNIQUE、CHECK、FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // API 契約違反（呼び出し元のバグ）
    | DbAuthDenied
    | DbBindRange(Int)             // パラメータインデックスが範囲外
    | DbNotADatabase
    | DbCompileError(CompileError) // パーサー / リゾルバ / プランナー
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // 未対応の SQL 機能
```

L6 エラーから `SqliteApiDbError` へのマッピングは `db_error_from_conn` で行われます。L6 の `ConnectionError.NotWritable` は `DbReadonly` に、`NotAdmin` は `DbAuthDenied` に変換される、といった具合です。下位の VDBE 実行エラーは `DbStmtError` にラップされます。

### `DbError` の HTTP レスポンスへのマッピング（Weft） {#dberror-into-response}

`core.database.common.into_response` は `DbError` に対して `core.net.weft.error.IntoResponse` を実装しており、HTTP ハンドラが生の SQL テキスト、ベンダーコード、またはサーバー内部の詳細を露出させることなく、一貫性があり外部公開しても安全なレスポンスを返せるようにします。クライアント側の篩型（`RefinementViolated`）およびサーバーの SQLSTATE `22xxx`/`23xxx` コードの両方に由来する制約違反は、汎用カテゴリ表よりも優先されます。

| `DbError` の分類 | HTTP ステータス | レスポンスボディ |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient`（`TimedOut`、`ConnectionFailed`、`PoolFailure`、リトライ可能な `QueryFailed` / `Adapter`） | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity`（`AuthFailed`） | `403 Forbidden` | `"access denied"` |
| `EcUpstream`（`DecodeFailed`、リトライ不可の `QueryFailed` / `Adapter`） | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient`（`Cancelled`、`EncodeFailed`、`CkOther`） | `400 Bad Request` | 外部公開しても安全な `DbError.message()` の要約 |

ジェネリックな `IntoResponse` 境界を通じて `DbError` 値を変換する際は、`core.net.weft.error.IntoResponse` と併せて `core.database.common.into_response.*` をマウントしてください。[HTTP レスポンスブリッジ](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — 仮想ファイルシステム {#l0-virtual-filesystem}

`VfsProtocol` プロトコルはストレージを抽象化しており、本番コードとテストコードは同じインターフェースを通じて一様にやり取りします。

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

各プロバイダーは関連型 `File` を宣言します。共有レコードである `OpenFlags`、`SyncFlags`、`DeviceFlags`、`Timestamp`、および `ShmLockFlags` はフィールドを公開しており、プロバイダーがリクエストを読み取ってケイパビリティを報告できるようになっています。`VfsError` は呼び出し側がストレージ障害を処理できるように `kind` と `message` を公開します。`flags_default`、`flags_rwc`、`flags_ro`、`sync_default`、`sync_full`、および `device_flags_default` が対応する初期値を提供します。

| バックエンド | 用途 |
|---------|---------|
| `MemDbVfs` | `:memory:` データベースおよび DST 実行向けの純粋インメモリ実装 |
| `MockVfs` | 決定論テスト向けのフォールトインジェクション（`inject_crash_after_fsync(n)`、`inject_partial_write(offset, bytes)`、`set_disk_full_after(cap_bytes)`、`power_cycle()`、`num_blobs()`） |
| `PosixVfs` | Linux / macOS バックエンド（`@cfg(any(target_os = "linux", target_os = "macos"))`）；`open` + `pread` + `pwrite` + `fsync` + POSIX アドバイザリロック |
| `Win32Vfs` | Windows バックエンド（`l0_vfs/win32_vfs.vr` の `@cfg(target_os = "windows")`）；`file_vfs.{FileVfs, DatabaseFile}` を再エクスポートする同期 Windows ファイルハンドル VFS |

### 5 状態の SQLite ロック {#five-state-sqlite-locking}

SQLite のファイルレベルロック状態機械は `core.database.sqlite.native.l0_vfs.locking` でモデル化されています。

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (読み取り)
    Shared --> Reserved: acquire_reserved (書き込み意図)
    Reserved --> Pending: acquire_pending (排他待機)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`、`SHARED_SIZE` は SQLite ファイルフォーマット仕様のバイトオフセット定数と一致しているため、ディスク上のレイアウトは C 版 SQLite と相互運用可能です。

## L1 — ページャー（アクター） {#l1-pager-actor}

ページャーはページキャッシュと WAL / ロールバックジャーナルを所有します。監視下のアクターとして動作し、すべての読み取り / 書き込み / `begin_tx` / `commit` が型付きメールボックスを経由します。これにより次の特性が得られます。

- 並行するリーダーは WAL を介してブロックされることなくスナップショットを共有します。
- 不正な形式のリクエストがアクターをパニックさせることはありません。変更がコミットされる前に不変条件チェックが実行されます。
- チェックポイント処理は独立した兄弟アクター上で実行されます。バックプレッシャーはグローバルミューテックスではなくアクターのメールボックスサイズを通じて伝達されます。

## L2 — レコード層 {#l2-record-layer}

SQLite の「型アフィニティ（type affinity）」強制変換ルール（`TEXT`、`NUMERIC`、`INTEGER`、`REAL`、`BLOB`）を備えた varint エンコードレコードです。照合順序（Collation）は `Collation` レコード構造体（`CollationKind`、`UserCollationFn`、および `CollationRegistry`）によってプラガブルであり、`BINARY`、`NOCASE`、`RTRIM` が標準で同梱されています。

## L4 — VDBE {#l4-vdbe}

VDBE は、SQLite の C 実装と同じ抽象マシンであるレジスタ SSA バイトコード仮想マシンです。L5 によってコンパイルされたプログラムは L4 上で `PreparedStatement.step()` を通じて実行され、次のいずれかを返します。

```verum
public type StepResult is
    | Done                              // ステートメント完了
    | Row(reg_start: Int, n_cols: Int)  // 行開始位置 + 列数；column(i) を呼び出して読み取る
    | Yield                             // コルーチンイールド（再帰 CTE、トリガー）
    | ExecError(code: Int, msg: Text);  // 拡張 SQLite エラーコード + メッセージ
```

オプションの SSA パイプラインは `lift_vdbe_to_ssa(&program)` でレジスタプログラムを持ち上げ（lift）、`Result<SsaProgram, Text>` を返します。成功したプログラムは最適化したり、`lower_ssa_to_vdbe` に渡したりできます。分岐やループでは、レジスタ読み取りは実際にブロックに入ったエッジからの値を使用します。最初の書き込みより前に行われるレジスタ読み取りは、`VdbeState` の初期値を使用します。新しい状態はレジスタを SQL `NULL` に初期化し、実行前に `set_reg` で明示的な入力を与えることができます。位置パラメータのバインディングなど未対応の操作に遭遇した場合、リフティングは命令アドレスを伴うエラーを返します。

### 組み込み SQL 関数およびディストリビューションメタデータ {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` は、SQLite の組み込み SQL 関数カタログを単一のワイヤコード権威（`builtins.registry`）とディスパッチャ（`builtins.dispatch.eval_scalar`）の背後に整理しています。

| モジュール | カバレッジ |
| --- | --- |
| `builtins.registry` | `ScalarKind` のワイヤコード全単射（`kind_code` / `kind_from_code`）、大文字・小文字を区別しない `kind_from_name` エイリアス（`substring`、`power`、`ceiling`）、`Arity` 検証、および `AggregateKind` 分類体系 |
| `builtins.dispatch` | 文字列、数値、数学、メタデータ、および日時ファミリーへ VDBE の `ScalarFn` オペコードをルーティングする `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>`（`KNotLike` の反転および `KAbs` の `Int64.MIN` オーバーフローエラーを含む） |
| `builtins.string_fns` | `length`、`lower`/`upper`、1 始まりの `substr`、1 引数および 2 引数の `trim`/`ltrim`/`rtrim`、`replace`、`instr`、`hex`/`unhex`、`unicode`/`char_from_codepoints`、`concat`/`concat_ws`、`sql_quote`、`like`（`ESCAPE` 付き）、`glob`、および `soundex` |
| `builtins.numeric_fns` | `abs`、`round`、`sign`、`coalesce`、`ifnull`、`nullif`、スカラー `min_var`/`max_var`、`iif`、`RngState`（`random`/`random_blob`）、`zero_blob`、および `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | 定義域エラー時の `RNull` セマンティクスを備えた IEEE 数学組み込み関数（`pi`、`sqrt`、`ceil`、`floor`、`trunc`、`exp`、`ln`、`log`/`log2`/`log10`、`pow`、`modulo`、三角関数、逆三角関数、双曲線関数、`degrees`/`radians`） |
| `builtins.aggregate_fns` & `builtins.window_fns` | `COUNT`、`SUM`、`AVG`、`MIN`、`MAX`、`TOTAL`、`GROUP_CONCAT`、`STRING_AGG` 向けの状態付きアキュムレータ、およびフレームウィンドウ関数（`ROW_NUMBER`、`RANK`、`DENSE_RANK`、`PERCENT_RANK`、`CUME_DIST`、`NTILE`、`LAG`、`LEAD`、`FIRST_VALUE`、`LAST_VALUE`、`NTH_VALUE`） |
| `builtins.datetime_fns` & `builtins.meta_fns` | 先発グレゴリオ暦 `Calendar`／ユリウス日変換、ISO-8601 パース、`date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`、日付修飾子、`typeof_value`、バージョン文字列、および `MetaCtx` DML カウンタ |
| `builtins.json_fns` & `builtins.json_path` | JSON1 パース／検証／抽出（`json_valid`、`json_canonical`、`json_type`、`json_array_length`、`json_extract`、`json_array`、`json_object`、`json_quote`）、パス文法（`parse_path`）、純粋ミューテータ（`SmSet`/`SmInsert`/`SmReplace`、`apply_remove`）、および RFC 7396 `apply_patch` |

兄弟モジュールのビルドメタデータは `core.database.sqlite.native.distribution` 配下に配置されています：`version`（`DistributionVersion`、`loom_version`、`version_string`、`sqlite_version_compat`、`precedes`/`at_least`）、`features`（`FeatureFlag`、`loom_features`、`enabled_features`、大文字・小文字を区別しない `feature_enabled`/`feature_lookup`、`ENABLE_LOAD_EXTENSION` はデフォルトで無効）、および `manifest`（`BuildManifest`、`manifest_default`、`has_feature`、`one_line_summary`）。

## L5 — SQL フロントエンド {#l5-sql-frontend}

古典的なパイプラインで構成されます：レキサー → パーサー → AST → リゾルバ（名前解決 + 型アフィニティ） → プランナー（探索空間コストモデル） → コード生成（VDBE バイトコード）。サポートされている SQL サーフェスは以下のとおりです。

| カテゴリ | サーフェス |
|----------|---------|
| DDL | `CREATE TABLE`、`DROP TABLE`、`CREATE INDEX`、`DROP INDEX` |
| DML | `INSERT`、`UPDATE`、`DELETE`、`SELECT`（結合、サブクエリ、CTE） |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`、`COMMIT`、`ROLLBACK` |
| 式 | 算術演算、比較、`IS NULL`、`IN (…)`、`CASE … WHEN`、組み込みスカラー関数 |

ネイティブ SQL パーサーは `INSERT` 文における `ON CONFLICT … DO NOTHING` および `ON CONFLICT … DO UPDATE SET …` を受理します。競合句の順序、それぞれの `WHERE` 述語、および `excluded.name` のような式を保持します。ネイティブデータベースを通じていずれかの形式を実行すると、行が変更される前にプランニングエラーが返されます。

拡張 SQL 機能（再帰 CTE、`WITHIN GROUP`、`OVER (…)`、FTS、RTree）は `core.database.sqlite.native` カタログを通じて公開されています。エンジンはキーワードの構文形状を認識し、構造化された*未対応機能（unsupported feature）*診断を返すため、呼び出し側はクエリ途中でクラッシュするのではなく、検出してフォールバックできます。

## L6 — セッション {#l6-session}

`SqliteNativeConnection` は以下を保持します。

- 開かれた `SqliteFile`（L0 経由）
- ページャーハンドル（アクター参照）
- `SchemaCache` — テーブル / インデックス / トリガーのインメモリカタログ（DDL によって更新）
- トランザクション状態（`TxMode.TmAutocommit` / `TmDeferred` / `TmImmediate` / `TmExclusive` を追跡する `TxState`）

`PreparedStatement.sql_text()` はコンパイル済みプログラムから元の SQL を借用し、ステートメントのリセットをまたいでも空白やコメントを保持します。SQLite はステートメントをプリペアする際、接続のカタログに対して各テーブル名を解決します。読み取り、挿入、更新、削除はそのテーブルの行を対象とします。複合クエリは同じ接続上の複数のテーブルを読み取ることができます。各プリペアドステートメントは、そのテーブルルートのインメモリ行のスナップショットを読み取ります。カーソルを閉じたり開き直したりしても、ステートメントによる変更は保持されます。手動のライターが `StepResult.Done` に達した後、ステートメントを `Database.flush_statement` に渡してください。成功するとステートメントが返されます。失敗したステートメントは接続の行を変更せずに残します。別のステートメントが同じルートを変更した場合は、最新の行からライターを再度プリペアしてください。

接続のトランザクション API は、ロールバック時にインメモリ行を復元し、コミット時にそれらを保持します。インメモリカーソルはテーブル行を位置で識別するため、先行する行を削除すると行が報告する ROWID が変化する場合があります。

### 仮想テーブルプロバイダー {#virtual-table-providers}

プロバイダーは `core.database.sqlite.native.vtabs.protocol` の `VirtualTable` を実装します。`create` および `connect` メソッドは、列、そのアフィニティ、およびどの列が隠し列かを記述した `VtabSchema` を返します。`best_index` では、プロバイダーは `IndexInfo` から制約と要求された並び順を読み取ります（`vtabs.index_info` のヘルパー `add_constraint`、`add_order_by`、`use_constraint`、`op_name`、および `count_usable` を使用）。受理する各制約について、対応する `constraint_usage` エントリを設定します。正の `arg_slot` は、カーソルの `filter` メソッドへ渡される 1 始まりの引数を割り当てます。ゼロはその制約を未使用のままにします。`omit` はカーソル自身がその制約を強制する場合にのみ設定してください。

`vtabs.registry` は接続ごとのモジュールバインディングを管理します（`registry_with_builtins` は `dbstat`、`generate_series`、`pragma_table_info`、`pragma_index_list`、`pragma_index_info`、`pragma_foreign_key_list`、`json_each`、および `json_tree` を事前登録し、大文字・小文字を区別しない `find` とユーザーによる `register` をサポートします）。組み込み仮想テーブル実装は `core.database.sqlite.native.vtabs` 配下に同梱されています：`generate_series`（隠し列 `start`/`stop`/`step` を持つ昇順／降順の整数列）、`csv`（RFC-4180 の `parse_row_at`/`parse_all`、`options_tsv`、ヘッダ対応の `infer_schema`、および `CsvCursor`）、`dbstat`（ページ単位統計のスキーマおよびカーソル）、`json_each`（直接の子要素を走査する `json_each` カーソルおよび再帰的な `json_tree` カーソル）、`pragma_table`（イントロスペクション PRAGMA 向けのスキーマ／カーソルラッパー）、`rtree`（インメモリ N 次元空間インデックス）、および `fts5`（`simple`、`porter`、`unicode61`、`trigram` トークナイザを備えたマルチセグメント転置インデックス全文検索、`merger` によるレベルコンパクション、BM25 ランキング付きの `MATCH` クエリ評価、トゥームストーン DML 回収、および `highlight`/`snippet`/`bm25_for_row` ヘルパー）。

### Loom のランタイム、保守、および検証サブシステム {#loom-subsystems}

`core.database.sqlite.native` 配下の追加の独立した純粋 Verum サブシステムが、クエリプランニング、ビュー、統計情報、トリガー、オンラインバックアップ、整合性チェック、バキューム処理、フックディスパッチ、決定論的シミュレーション、および差分テストをカバーします。

| サブシステム | モジュール | サーフェス |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | `AccessMethod` コストモデル（`estimate_full_scan`、`estimate_rowid_lookup`、`estimate_index_seek`、`estimate_index_range`、`estimate_covering_index`）、`TableStats`/`IndexStats`/`StatsRegistry`、`PredicateKind` 選択率コンビネータ、`greedy`/`dp_choose` 結合順序決定、および `ExplainBuilder` |
| **`views`** | `spec`, `store` | `ViewDef` メタデータ（一時／スキーマスコープおよび明示的な列エイリアス引数数）と、接続単位の `ViewStore` 登録（`IF NOT EXISTS` 対応の `add`、`lookup`、`names`、および `drop_named`） |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | `sqlite_stat1` プレフィックス重複テーブル（`Stat1Row`、`Stat1Table`）、`sqlite_stat4` 累積サンプルヒストグラム（`Stat4Histogram`）、マルチテーブル対応の `AnalyzeEngine` 状態機械、および `PredicateShape` 選択率推定（`estimate_with_stat1`、`estimate_with_stat4`、`combine_and`、`combine_or`） |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent`（`UPDATE OF` 列フィルタを含む）、`TriggerStore` のルックアップおよび削除、`RowBinding` の `OLD`/`NEW` 検証、`RAISE(...)` 競合アクション、および再帰深度ガード |
| **`backup`** | `state`, `policy`, `progress` | 再読み取りロールバックを備えた `BackupEngineHandle` フェーズ状態機械（`Initialised` → `Streaming` → `Done`/`Failed`）、`ThrottlePolicy` 実装（`UnlimitedThrottle`、`BoundedPagesThrottle`、`AdaptiveThrottle`）、および `ProgressTracker` の ETA スナップショットと 1 行 `render` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | 5 つの `ErrorClass` バケットにわたる 15 バリアントの `IntegrityError` 分類体系、`CheckMode` フィルタリング（`integrity_check`、`quick_check`、`foreign_key_check`、`cell_size_check`）、`IntegrityReport` 集計、およびフェーズ実行型 `IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | `AutoVacuumMode` / `VacuumOp` 許可マトリクス（`NONE`、`FULL`、`INCREMENTAL`）、LIFO 順 `IncrementalSession` フリーリスト削減、`Relocator` によるページポインタ再マッピング、およびフル VACUUM 用 `Engine` フェーズ状態機械 |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp`（`SQLITE_INSERT`/`UPDATE`/`DELETE`）、6 種類のフック種別にわたる `HooksEngine` のスロット交換ハンドル登録、および全 8 フックスロットにわたる `HookCallbacks` の型付きディスパッチ |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | 再現可能な xoshiro256** `DstSeed`、`DbOp`/`DstOpStream`、`Fault`/`FaultSchedule`（`FaultPowerLoss` 優先）、`DstGenerator`、永続性／原子性 `Oracle`、`DstHarness`、およびストレージ非依存の `bridge.drive`（ページャーレベルの VFS フォールトインジェクションが進行中の間は実行リプレイモードで動作） |
| **`differential`** | `case`, `result`, `compare`, `oracle` | `DifferentialCase` のセットアップ／モード定義、`RunResult` の行および副作用スナップショット、4 モードの `compare`（`CmExactRows`、`CmRowsetEquivalent`、`CmErrorClass`、`CmSideEffect`）、および `DifferentialOracle` の差異サマリー |
| **`auth`** | `action`, `decision`, `dispatch` | `AuthAction` のフォーマットと DML/DDL/メタ/読み取り述語、`AuthDecision` の優先順位（`Deny > Ignore > Allow`）、および組み込みの `AllowAll`/`AuthReadOnly` フックを備えた `Authorizer` |
| **`bind`** | `error`, `param`, `index`, `bindset` | `BindError` の SQLite コード、6 バリアントの `TypedParam`（`TpZeroBlob` を含む）、5 形式の `ParamIndex` スロット重複排除、および `BindSet` によるバインド／リセット／クリアの強制 |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | `ExportValue` の SQL リテラル描画と L6 ブリッジ `from_sql_value`、依存順の `dump_schema`、`DfInsert`/`DfCsv`/`DfJsonl` 行エミッタ、および引用符／コメントを認識する `RestoreEngine` |
| **`uri`** | `decode`, `params`, `parser` | RFC 3986 の `percent_decode`、`UriOpenMode`/`CacheMode`/`UriParams` のクエリパラメータ統合、および `file:` URI のパース |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | `TextEncoding` の SQLite 定数、UTF-8/UTF-16LE/UTF-16BE の BOM 検出、および BOM なしヌルバイトによるエンコーディング推定ヒューリスティック |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | ミリ秒精度の `DatetimeInstant`、Fliegel–Van Flandern 法によるユリウス日変換、ISO-8601 のパース／描画、14 種類の SQLite 日付修飾子、および `strftime` フォーマット |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | `QueryPlanTree` フォレスト、`VdbeExplainTable` オペコードテーブル、および CLI 互換の `format_query_plan`/`format_vdbe` レンダラ |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | 7 種類の `LimitDimension` 上限、`Permissive`/`SoftWarn`/`Strict` ポリシー、`BreachJournal`、および `LimitTracker` によるクォータ検査 |
| **`sql_render`** | `literal`, `expand`, `normalize` | SQL リテラルのエスケープ、位置指定／番号付き `?` プレースホルダの展開（`sqlite3_expanded_sql`）、およびプランキャッシュ向けクエリ正規化（`sqlite3_normalized_sql`） |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState`（`NONE`/`READ`/`WRITE`）、`AutocommitFlag`、およびアタッチされたデータベース全体でのスキーマ別 `TxnEngine` 追跡 |
| **`column`** | `spec`, `value`, `coerce`, `row` | `ColumnSpec`/`ColumnSpecList` メタデータ、5 クラスの `ColumnValue`、SQLite の `to_int64`/`to_double`/`to_text`/`to_blob` 型変換、および `ResultRow` アクセサ |
| **`journal_mode`** | `mode`, `semantics`, `transition` | 6 つの `JournalMode` バリアント（`delete`/`truncate`/`persist`/`memory`/`wal`/`off`）、クラッシュ安全性および並行性述語、および `TransitionPlan` のステップ順序決定 |
| **`lockfile`** | `region`, `state`, `transition` | SQLite の 1 GiB バイト範囲ロック定数（`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`）、5 状態の `LockState` 階層、および `LockTransitionPlan` の妥当性／操作導出 |
| **`log`** | `level`, `record`, `sink`, `engine` | `SqliteLogLevel` マッピング（`notice`/`warning`/`error`）、`LogSink` しきい値フィルタ、および有界リングバッファによる `LogEngine` ディスパッチ（`sqlite3_log`） |
| **`complete`** | `state`, `scanner`, `engine` | 引用符、コメント、および `CREATE TRIGGER ... BEGIN ... END;` のネスト深度を認識する `sqlite3_complete_bytes` SQL ステートメント完結性スキャナ |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy`（`NoRetry`、`ConstantRetry`、`ExponentialRetry`）、DST 向け `WaitForGraph` 循環検出器、ABA スタンプ付き LIFO `DbConnectionPool`、WAL `SnapshotTable`、および `ThreadSafetyMode` マーカー |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | プランノード単位の `NodeStatTable`、オペコード単位の `OpStatTable`、`ProfileSession` 実行スタック、および `EXPLAIN ANALYZE` テキストレンダラ |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | `sqlite_autoindex_<table>_<n>` 生成器、`MasterTable`（`sqlite_master`）、`SequenceTable`（`sqlite_sequence` `AUTOINCREMENT`）、および `TempMasterTable`（`sqlite_temp_master`） |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | ハイウォーターマーク `StatusCounter`/`CounterPair` および分離された `read_and_reset` を備える SQLite C-API テレメトリ（`DbStatus`、`ProcessStatus`、`StmtStatus`） |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | B-tree ページ使用率行（`DbStatTable`）、`pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` スキーマ集合、およびストリーミング `generate_series`（`SeriesCursor`） |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | N 次元 `BoundingBox` ジオメトリ、リーフ／内部 `RNode` の被覆 MBB、Guttman `quadratic_split`、`RTree` の挿入／検索／削除、および `RangeQuery` モード |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | 仮想テーブルの `DistinctHint` コード、`sqlite3_vtab_in_first`/`_in_next` イテレータ、`NoChangeSignal`、`OnConflictAction`、および `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | `SQLITE_CONFIG_*` および `SQLITE_DBCONFIG_*` オペコード分類体系、型付き `ConfigValue` 型変換、および初期化前／実行中／シャットダウンの `ConfigEngine` フェーズゲート |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode`（`ro`/`rw`）、`BlobError` コード、`BlobHandle` の境界／再オープン追跡、および `BlobEngine` の読み取り／書き込み検証 |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | 既定の `sqlite3_<stem>_init` シンボル導出、独立した C レベル／SQL レベルの `LoadExtPolicy` トグル、`AutoExtensionRegistry`、および `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Resumable Bulk Update の `RbuStage`（`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`）、単調増加の `BpProgress` カウンタ、結果、および `Rbu` ハンドル |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | `SQLITE_RECOVER_*` オプション（`LOST_AND_FOUND`、`FREELIST_CORRUPT`、`ROWIDS`、`SLOWINDEXES`）、`RecoveryStats` カウンタ、結果、および URI／コールバック `Recover` ハンドル |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | 48 バイト二重コピー `WalIndexHeader` シリアライズ、8192 スロットの `HashGroup` ページ対フレームテーブル、5 スロットの `ReaderMarks` ローウォーターマーク追跡、および `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | SQL 文法、ファイルフォーマットバイト、および WAL フレームの各ミューテータ（`Mutator`）、エージング対応の `Corpus`、およびシグネチャ重複排除を行う `CrashBucket` |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | 固定化された VDBE `OpcodeKind` のワイヤ／名前テーブル、`OperandShape` スロット配置、純粋性／DML／ホイストの `Effects`、および `OpcodeErrorCode` → `OpcodeDbError` マッピング |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | SQLite C-API の `SQLITE_CHANGESET_*`、`SQLITE_CHECKPOINT_*`、`FunctionFlagBits`（`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`）、および `SQLITE_INDEX_CONSTRAINT_*` コード |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | 1〜9 バイト varint、レコードシリアル型、WAL 累積チェックサム、および B-tree リーフ／内部セルの正規ワイヤフォーマット参照ベクタ |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | SQL ウィンドウフレーム単位（`ROWS`/`RANGE`/`GROUPS`）、境界、`EXCLUDE` ポリシー、`is_well_formed` 検証、およびパーティション全体高速パス述語 |
| **`errors`** | `code`, `message`, `engine` | プライマリおよび 32 ビット `ExtendedCode` パッキング（`ExtIoErrRead`/`Write`）、`SqlErrorMessage` のパースオフセット／システム errno、および `sqlite3_err*` アクセサ |
| **`changes`** | `counter`, `engine`, `snapshot` | 接続ごとの `ChangeCounter`（直接行 + 補助行、`last_insert_rowid`）、32/64 ビット `sqlite3_changes*` ラッパー、および `ChangeSnapshot` 差分 |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`、SQLite の段階的バックオフスケジュール（`sleep_ns_for_attempt`）、および単一スロットの `BusyEngine` ハンドラ置換 |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode`（`CmStrict`/`CmDeferred`）、`ConnectionState`（`CsLive`/`CsZombie`/`CsClosed`）、および `CloseEngine` の `SQLITE_BUSY` 対 `close_v2` ドレインセマンティクス |
| **`deserialize`** | `flags`, `image`, `engine` | `SQLITE_DESERIALIZE_*` `FlagSet`、1 始まりページ `DbImage`、ゼロパディングを行う `SerializeEngine`、および `DeserializeEngine` の検証／読み取り専用優先規則 |
| **`memory_stats`** | `counter`, `engine`, `release` | `MemoryCounter` のソフト／ハードヒープ上限、`sqlite3_memory_used`/`highwater` リセットラッパー、および `RelaxationAttempt` 解放クォータ追跡 |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | `AutoVacuumRequest` の空きページ比率計算、`DecisionOutcome`（`default_policy`/`threshold_policy`）、および `AutoVacuumEngine` コールバック呼び出し |
| **`backup_api`** | `handle`, `outcome`, `request` | `BackupHandle` のページ数進捗追跡、`BackupOutcome`（`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`）、および `BackupStepRequest`（`from_n_pages`） |
| **`bind_pointer`** | `tag`, `handle`, `engine` | 既知の SQLite ポインタタグ（`carray`/`json`/`regexp`/`series`）、`TagRegistry`、`TypedPointer`、および 1 始まりタグ検査付き `BindPointerEngine` |
| **`changegroup`** | `group`, `ingest`, `outcome` | スキーマ認識型 `Changegroup` のテーブル／サイズ追跡、`IngestKind`（`IkBuffered`/`IkIterator`）、および `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | `ChangeOp`（`INSERT`/`UPDATE`/`DELETE`）の列テーブル述語、`IteratorState`、`FilterVerdict`、`ApplyFlags`、および `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | `AutoCheckpoint` のページしきい値トリガ（既定 1000 ページ）、`CheckpointProgress` の残フレーム計算、および `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | 引数ごとのハンドル用 `AuxRegistry` スロット、`FnResult` バリアント、および `FunctionContext`（`sqlite3_aggregate_context`、auxdata、`sqlite3_result_subtype`） |
| **`create_collation`** | `spec`, `needed`, `outcome` | `CollationSpec` の UTF-8/UTF-16／遅延記述子、`NeededHook`/`NeededOutcome`、および `validate` エンコーディング検査 |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind`（`FkScalar`/`FkAggregate`/`FkWindow`）、`FunctionSpec`/`pure_spec`、および `validate_n_arg`（`-1..=127`）検査 |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint`（`MATERIALIZED`/`NOT MATERIALIZED`）、`CteDefinition` の列／再帰メタデータ、および `WithClause` のルックアップ／重複検査 |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision`（`CdContinue`/`CdAbort`）、型付き `ExecRow`/`ExecColumn` レコード、および `ExecOutcome`（`EoOk`/`EoAborted`/`EoError`） |
| **`file_control`** | `opcode`, `request`, `result` | `FileCtrlOp`（`SQLITE_FCNTL_*`）コード／書き込み可否、`FileCtrlRequest`、および `FileCtrlResult` の VFS チェーンカスケード（`should_cascade`） |
| **`filename_api`** | `filename`, `uri`, `engine` | `FilenameHandle` のサイドカー導出（`-journal`、`-wal`、`-mj`）、順序付き `UriParameters`、および `sqlite3_uri_{parameter,boolean,int64,key}` アクセサ |
| **`finalize`** | `action`, `outcome` | `FinalizeAction`（`FaFinalize`/`FaReset`/`FaClearBindings`）のバインディング保持規則および `FinalizeOutcome` の最終ステップ継続エラー集約 |
| **`free_api`** | `ptr`, `engine` | `OpaqueHandle` NULL センチネルおよびハード上限 OOM 時ハンドル保持付きの `FreeEngine`（`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`） |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind`（`FkTrunk`/`FkLeaf`）、8 バイトヘッダ／4 バイトスロットのトランク容量（`max_leaves_in_trunk`）、および `TrunkHeader` ジオメトリ |
| **`fts5_api`** | `api`, `registration` | `Fts5Api` 仮想テーブルのバージョンゲート（v2 トークナイザ向け `iVersion >= 3`）および重複検査付き `Fts5Registry` トークナイザ／補助関数テーブル |
| **`fts5_ranking_api`** | `params`, `score` | `Bm25Params`（`k1=1.2`、`b=0.75`）検証、ならびに `idf_rank`、`term_score`、`accumulate`、および反転極性 `sqlite_polarity` による BM25 スコアリング |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | `JoinKind` の保持／並替ゲート、`JoinAliasPair` の ON／NATURAL ビルダー、および `JoinStrategy`（FULL OUTER JOIN 向け `JsLeftThenRightFillup`） |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage`（既定の `VIRTUAL` 対ディスク消費型の `STORED`）および `GeneratedColSpec` の制約適用可否（`allowed_in_constraint`） |
| **`get_table_api`** | `matrix`, `engine` | `ResultMatrix` のヘッダ／行ストレージ（`(nRow + 1) * nColumn` 平坦化セル）および `sqlite3_get_table` / `sqlite3_free_table` 引数数検証 |
| **`having_clause_api`** | `reference`, `rule` | `ExprRefKind` 分類、ならびに裸の列や GROUP BY なしの非集約 HAVING 句を拒否する `HavingClauseVerdict`（`classify`） |
| **`hot_journal_detector`** | `signal`, `verdict` | `HotJournalSignal` プローブおよび 5 状態の `HotJournalVerdict`（`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`）リプレイ判定 |
| **`identifier_quote_api`** | `style`, `classify` | `QuoteStyle`（SQL-92 `"..."`、MSSQL `[...]`、MySQL `` `...` ``）エスケープ規則、区切り記号 `classify`、および `bare_is_valid` 識別子文法 |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | `NullsPolicy`（`NULLS FIRST`/`LAST`/`DEFAULT`）の ASC／DESC 解決、`compare_null_vs_val`、および `KeyColumn` ソート／照合順序ビルダー |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind`（`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`）、`IndexDescriptor` のカバレッジ／フォーマット、および `CostAdjustment` プランナー順位付け |
| **`initialize`** | `phase`, `engine` | `InitPhase`（`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`）および冪等な `InitEngine` / `drive_full` サブシステム立ち上げ |
| **`integer_overflow_api`** | `policy`, `arithmetic` | `OverflowPolicy`（`OpPromoteReal`/`OpWrap`/`OpError`）既定値、および `INT64_MIN` を含む厳密な `Int64` `add`/`sub`/`mul`/`div`/`neg` オーバーフロー検証 |
| **`integrity_walker_api`** | `finding`, `walker` | 8 バリアントの `FindingKind` 構造的／論理的重要度ランクおよび `WalkerIntegrityReport` による `PRAGMA integrity_check` 行集計 |
| **`interrupt`** | `token`, `engine` | `InterruptReason`/`InterruptToken` 状態機械（`ItArmed` → `ItFiring` → `ItServed`）、`sqlite3_interrupt`/`is_interrupted`、および `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | 単調増加ナノ秒 `Deadline`（`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`）および一度だけ発火する `DeadlineEngine` ティックドライバ |
| **`io_methods`** | `method_set`, `version` | `sqlite3_io_methods` v1/v2/v3 ケーパビリティセット（`supports_wal`、`supports_mmap`）および `IoMethodsVersion` 整合性検証 |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome`（`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`）、`StmtCursor` 終端ガード、および `step_once`/`collect_all` ドライバ |
| **`journal_header_api`** | `constants`, `header` | 28 バイトのロールバックジャーナルヘッダマジック（`0xD9D505F920A163D7`）、2 の冪乗セクタ／ページサイズ検証、および `0xFFFFFFFF` 長さ未確定センチネル |
| **`json1_fn_taxonomy`** | `kind`, `entry` | 5 つの `JsonFnKind` 純粋性／出力クラスおよび固定／可変長引数数検査を備えた 16 関数の SQLite JSON1 `FnEntry` レジストリ |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode`（`json_each` 対再帰的 `json_tree`）、`JsonTypeName` コンテナ／スカラー述語、および 8 列 `WalkRow` メタデータ |
| **`json_path_api`** | `segment`, `path` | `PathSegment`（`$`、`.key`、`[n]`、`[#-n]`、`.**`）および `JsonPath` 整形式検証、ワイルドカード検出、具体パスゲート |
| **`json_subtype`** | `tag`, `dispatch` | `'J'`（`0x4A`）サブタイプタグ、`JsonbKind` 4 ビットニブル（`0x0..0xF`）、および `FunctionFlags` サブタイプ伝播／除去規則 |
| **`jsonb_binary_format`** | `element`, `header` | 13 バリアントの `JsonbElementType` ニブル分類体系、および空ペイロード検査付き 1 バイトインライン／1・2・4・8 バイト拡張 JSONB `Header` コーデック |
| **`keyword_api`** | `table`, `engine` | 安定した大文字 SQLite キーワード表（`keywords`、`keyword_count`）および大文字小文字非区別・長さ制限付き `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass`（`KcFullReserved`/`KcContextReserved`/`KcFallback`）、文法位置ごとの使用可否、および大文字小文字非区別 `find` |
| **`limits_api`** | `category`, `budget` | 全 12 種の `SQLITE_LIMIT_*` カテゴリ、`default_hard_max` 上限、および接続ごとの `LimitBudget.sqlite3_limit` 照会／引き下げ／クランプ意味論 |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig`（既定 120 KB、2 サイズモード、スロット適合検査）および `LookasideStats` ヒット率・枯渇・ピーク追跡 |
| **`malloc_fault_injection`** | `schedule`, `engine` | 決定論的 ENOMEM テストスケジュール（`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`）および `FaultEngine.tick` 障害カウンタ |
| **`master_btree_meta`** | `meta`, `row` | データベースヘッダ `MetaSlot` インデックス（`0..7`、`15`）、`WITHOUT ROWID` スキーマ形式検査、および `sqlite_schema` の `SchemaRow` ／自動インデックス述語 |
| **`math_fn_package`** | `kind`, `registry` | 7 つの SQLite 数学関数グループ（`MathKind`）および可変長 `log` 引数数検索を備えた 30 件の `MathEntry` レジストリ |
| **`mem_methods`** | `vtable`, `stats`, `engine` | `sqlite3_mem_methods` 有効性検査（`is_viable`/`missing_methods`）、`MemMethodStats` 会計、および 8 バイト `default_roundup` |
| **`memdb_vfs_api`** | `policy`, `uri` | `MemdbPolicy` の最大サイズ／不変上限（`fits`、`set_max_bytes`）および `MemdbOpenSpec` による `:memory:` / `file:/memdb` URI キャッシュモードのパース |
| **`mmap_region_api`** | `policy`, `region` | `MmapPolicy` の `SQLITE_MAX_MMAP_SIZE` 上限クランプおよび `MmapRegion` のオフセット／範囲包含と重複ジオメトリ |
| **`mutex`** | `kind`, `state`, `methods` | 11 種の SQLite `MutexClass` コード、`MutexState` の高速対再帰所有規則、および `MutexMethods`（`NoopMethods`/`TrackingMethods`） |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode`（`BmDebug`/`BmRelease`）および `MutexAssertEngine` のデバッグ時 `sqlite3_mutex_held` / `sqlite3_mutex_notheld` 検査対リリース時ノーオペ |
| **`next_stmt`** | `stmt_list`, `engine` | 挿入順の `StmtList` 生存ステートメントレジストリおよび `sqlite3_next_stmt` / `walk_all` による接続ステートメント走査 |
| **`omit_join_ordering`** | `reason`, `lattice` | 7 種の並替バリア `Reason` バリアント（`CROSS JOIN`、外部結合、マテリアライズド CTE）およびビットマップ束 `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | `SQLITE_OPEN_*` の `OpenV2Flags` 検証、`OpenTarget`（`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`）解決、および `OpenResult` 結果 |
| **`os_init_api`** | `phase`, `engine` | `OsPhase`（`OsFresh`/`OsInitialised`/`OsTornDown`）および `OsInitEngine` の冪等な `sqlite3_os_init` / `sqlite3_os_end` 呼び出し追跡 |
| **`overflow_page_api`** | `layout`, `chain` | 4 バイトのオーバーフローページヘッダジオメトリ（`usable_payload`、`max_local`/`min_local`、`inline_bytes_for_overflow`）および `OverflowCursor` ページ数計算 |
| **`page_struct`** | `extra`, `page` | `SQLITE_CONFIG_PCACHE_HDRSZ` の 8 バイト `round_up` アラインメント（`ExtraSlot`）および `PcachePage` 割り当て／追加スロット述語 |
| **`pager_state_machine`** | `state`, `transition` | 7 つの `PagerState` ロック／読み取り／書き込み不変条件および `PagerEvent` の `step` 遷移（`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`） |
| **`partial_index_api`** | `spec`, `applicability` | `PartialIndexSpec` の述語／引数数メタデータおよび 3 値の `Applicability`（`AppUsable`/`AppUnusable`/`AppInconclusive`）分類 |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | `PageSlot` のピン留め／ダーティ／退避可能フラグ、LRU `PCache` 退避／切り詰め、および `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` ファサード |
| **`pcache_dirty_list`** | `state`, `list` | 4 状態の `DirtyState`（`clean`/`dirty`/`writing`/`pinned`）および MRU/LRU `DirtyList` の `touch`、`first_evictable`、フラッシュ件数集計 |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand`（`0`/`1`/`2`）、`sqlite3_pcache_methods2` の `PcacheMethodSet` 有効性、および `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | 5 つの `PragmaCategory` 可変性クラスおよび正準の SQLite PRAGMA テーブル（`all_pragmas`、大文字小文字非区別 `find`） |
| **`prefix_like_opt`** | `pattern`, `range` | `LIKE`/`GLOB` リテラルプレフィックス抽出（`extract_prefix`、`is_pure_literal`）および半開区間 `[lo, hi)` の `PrefixRange` プランナー境界 |
| **`prepare`** | `flags`, `request`, `result` | `SQLITE_PREPARE_*` v3 フラグ（`PERSISTENT`/`NORMALIZE`/`NO_VTAB`）、`PrepareApiVersion` リクエスト、および `PrepareResult` ステータスヘルパー |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp`（`INSERT`/`DELETE`/`UPDATE`）、`PreupdateContext` の rowid／列追跡、および `ValueView`（`old`/`new`）アクセスガード |
| **`printf_api`** | `conv`, `builder`, `engine` | SQLite `printf` 変換指定子（`%q`/`%Q`/`%w`/`%z`）、有界 `PrintfBuilder` フォーマット、および `PrintfEngine` カウンタ |
| **`prng`** | `seed`, `arc4`, `engine` | `PrngSeed` 初期化、決定論的 `Arc4State` キーストリーム生成器、および `reset_prng` 付きの `PrngEngine` バイト／int64 生成 |
| **`progress`** | `handler`, `tick`, `engine` | `ProgressHandler` の N オペコード間隔、`ProgressTick` 割り込み判定、および `ProgressEngine` の VM オペコードコールバック集計 |
| **`pushdown_filter_api`** | `target`, `eligibility` | `PushdownTarget` サブクエリ／ビュー種別および `LIMIT`、ウィンドウ関数、`DISTINCT` を阻止する `PushdownEligibility` プランナールール |
| **`query_flattening_rule`** | `rule`, `context` | 21 ルールの `FlatteningRule` カタログおよびサブクエリの外側クエリへの平坦化をゲート制御する `FlattenContext` 事前条件 |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency`（`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`）および `HoistPlan` のループ不変式巻き上げ判定 |
| **`randomness_api`** | `request`, `engine` | `RandomRequest`（`zero`/`negative`/`positive` ノーオペ検査）および `RandomnessEngine` の `drive` 再シード／充填集計 |
| **`rebaser`** | `config`, `handle`, `outcome` | `PriorRebase` 変更グループペイロード設定、`Rebaser` の configure/note/release ライフサイクル、および `RebaseOutcome` ステータスコード |
| **`recursive_cte_queue`** | `mode`, `queue` | BFS/DFS `TraversalMode` プロパティおよび再帰 CTE 向け `WorkQueue` のエンキュー／デキュー／ピーク／ハイウォーター集計 |
| **`release_memory_global`** | `request`, `engine` | `ReleaseRequest` のバイト予算検査および `ReleaseMemoryEngine` の `sqlite3_release_memory` 回収可能プール集計 |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError`（`SQLITE_NOMEM`/`SQLITE_TOOBIG`）、`ResultPayload` スカラー／blob／zeroblob 種別、および `ResultEngine` サブタイプ／上書きスロット |
| **`returning_clause_api`** | `spec`, `row`, `engine` | `ReturningSpec` の `*`／列／rowid／式射影、`ReturningRow` セル、およびアリティ検証付き行出力 `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | `RowShape` スカラー／タプルアリティ整合、`CmpOp` の NULL 安全／順序比較演算、および 3 値論理 `Tri`（`TRUE`/`FALSE`/`UNKNOWN`） |
| **`rowid_api`** | `kind`, `policy` | `RowidKind`（`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`）ケーパビリティおよび単調増加／再スキャン `scheme_for` 割り当てポリシー |
| **`rtree_geom`** | `verdict`, `registration` | `RtreeVerdict`（`outside`/`partial`/`inside`）枝刈り述語および `(name, kind)` で重複排除された `GeomRegistry` コールバック |
| **`rtree_index_info`** | `bbox`, `node` | N 次元 `RtreeBBox` 整形式性／交差／広がりジオメトリおよび R-tree ノードのファンアウト／アンダーフル／オーバーフルページ閾値 |
| **`savepoint_ops_api`** | `op`, `stack` | `SavepointOp`（`BEGIN`/`RELEASE`/`ROLLBACK_TO`）述語および `SavepointStack` ネスト巻き戻しセマンティクス |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | `SQLITE_SCANSTAT_*` フィールド分類体系、`FetchRequest`/`ScanValue` 形状整合、および `ResetEngine` カウンタリセット |
| **`schema_migration_state`** | `phase`, `session` | 7 フェーズの `Phase`（`init`..`done`/`failed`）ロック／遷移ルールおよび `MigrationSession` 行／インデックス進捗追跡 |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters`（`schema_version`/`user_version`/`application_id`）、既知アプリ ID、および読み取り専用／書き込み可能 `VersionEngine` |
| **`session_api`** | `handle`, `op`, `outcome` | `SessionHandle` テーブルアタッチ、12 種の `SessionOp` 生成／変更操作、および正規化 `SessionOutcome` ステータスヘルパー |
| **`session_attach_api`** | `mode`, `session` | `AttachMode`（`all`/`specific`/`filter`）、rowid／仮想テーブル適格性、および `SessionAttach` 記録ルール |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | FTS5（`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`）および R-tree（`_node`/`_rowid`/`_parent`）シャドウテーブル命名 |
| **`shutdown`** | `subsystem`, `phase`, `engine` | 5 サブシステムの `init_order`/`shutdown_order` 終了処理、`ShutdownPhase` 追跡、および `ShutdownEngine` マイクロステップ |
| **`sleep_api`** | `request`, `engine` | `SleepRequest` ノーオペ／ナノ秒変換および `SleepEngine` の `sqlite3_sleep` 下限クランプ集計 |
| **`snapshot_api`** | `handle`, `op`, `result` | WAL ウォーターマーク `SnapshotHandle` の順序付け／解放、6 種の `SnapshotOp` 述語、および `SnapshotOrder`/`SnapshotResult` コード |
| **`snapshot_isolation_api`** | `handle`, `level` | WAL 世代／クッキー `SnapshotIsolationHandle` 比較および `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` ルール |
| **`soft_heap`** | `limit`, `pressure`, `engine` | `SoftHeapLimit` ハイウォーター追跡、`PressureCallback` イベント、および `SoftHeapEngine` 回収／ハードリミット受入制御 |
| **`sorter_api`** | `state`, `pma`, `engine` | 4 状態の `SorterState`、`PmaRun` スピル記述子、および `SorterEngine` 自動スピル／マージ／排出ドライバ |
| **`sqlar_api`** | `compress`, `entry` | `CompressionDecision`（`too-small`/`store`/`compress`）閾値ロジックおよび `SqlarEntry` ファイル／ディレクトリ／圧縮比ヘルパー |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | 通常対ウィンドウ `CallbackSlot`（`xStep`/`xFinal`/`xValue`/`xInverse`）ルールおよび `AggState` 生存ウィンドウ集計 |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `SQLITE_STMTSTATUS_*` の `StmtCounters`、`busy`/`readonly`/`explain` フラグ、および `SqlView` 原文／展開済み／正規化 SQL |
| **`stmt_param_mapping`** | `form`, `mapping` | `?`/`?NNN`/`:name`/`@name`/`$name` の `StmtParamForm` 分類体系および 1 始まり `Mapping` スロット割り当て／解決 |
| **`strcmp_api`** | `compare`, `glob`, `like` | 反復型 `sqlite3_stricmp`、有界 `sqlite3_strnicmp`、大文字小文字区別 `sqlite3_strglob`、およびエスケープ対応 `sqlite3_strlike` |
| **`subjournal_api`** | `mark`, `record` | `SubjMark` セーブポイントロールバック／切り詰め位置および `SubjRecord` ディスク上長（`4 + page_size`）とバイトオフセット |
| **`subprograms`** | `program`, `recursion`, `registry` | トリガ／CTE の `SubProgram` メタデータ、`RecursionGuard` の深度／循環上限、および `SubProgramRegistry` テーブル無効化 |
| **`table_metadata`** | `column_info`, `query` | `ColumnInfo` 整合性および SQLite `affinity_hint` ルールと `TableColumnQuery`/`QueryOutcome` 検索ラッパー |
| **`temp_path`** | `slot`, `engine` | `PathSlot` 初期化前凍結ガードおよびデュアルスロット `TempPathEngine`（`sqlite3_temp_directory` / `sqlite3_data_directory`） |
| **`test_control`** | `opcode`, `engine` | 29 バリアントの `TestCtrlOp`（`SQLITE_TESTCTRL_*`）本番安全性述語および `TestControlEngine` 呼び出し追跡 |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | 階層別 `CoverageReport`、`DiffResult` 比較モード、`StepClock`/`DstLedger`、`PropertyMutator` ファザー、およびバイトベクタ |
| **`threadsafe`** | `mode`, `engine` | `TsMode`（`single-thread`/`multi-thread`/`serialized`）コーデックおよびダウングレード専用 `ThreadsafeEngine` ポリシー |
| **`token_kind_api`** | `kind`, `properties` | 13 クラスの SQL `TokenClass` 分類体系（`meaningful`/`literal`/`comment`）および `TokenSpan` バイト範囲ヘルパー |
| **`tokenizer_interface_api`** | `method`, `token` | FTS5 `TokenizerMethod`（`xCreate`/`xDelete`/`xTokenize`）、`xTokenize` モードフラグ、および `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | `SqliteTraceEvent`/`TraceMask` ビルダー、型付き `TracePayload` レコード、および `TraceHandler`（`counting`/`silent`） |
| **`trace_v1_legacy`** | `kind`, `engine` | 非推奨の `sqlite3_trace`/`sqlite3_profile` 用 `LegacyHookKind` および `LegacyTraceEngine` スロットディスパッチ |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `SQLITE_TRACE_*` の `TraceEventMask`、`CallbackSpec` の NULL 検査、および `TraceEngine` 配信／破棄カウント |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `BEFORE`/`AFTER`/`INSTEAD OF` の `TriggerTiming`、`TriggerEvent` の `OLD`/`NEW` 可視性、および `TriggerSpec` ビルダー |
| **`two_phase_commit_api`** | `phase`, `coordinator` | 7 フェーズの `TpcPhase` リカバリ規則およびマルチ DB `TpcCoordinator` コミット／サブジャーナル・マスタージャーナル解除 |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` の `BeginMode`、`TxnOp`（`BEGIN`/`COMMIT`/`ROLLBACK`）、および `TxnOutcome` コード |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | `PRIMARY KEY`/`UNIQUE` 規則、5 種の参照アクション `UniqueFkAction`、および `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` の `LockStyle` 特性および `FsCapabilities` ロック方式リゾルバ |
| **`unlock_notify`** | `request`, `engine` | `RegistrationRequest` の登録／キャンセルおよび循環検出によるデッドロック拒否を行う `UnlockNotifyEngine`（`SQLITE_LOCKED`） |
| **`update_from_api`** | `source`, `spec` | `UPDATE ... FROM` の `SourceKind`（`table`/`subquery`/`cte`/`vtab`）および `UpdateFromSpec` 自己結合の適格性検査 |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction`（`DO NOTHING`/`DO UPDATE`）、`ConflictTarget` の部分述語、および `UpsertClause` ビルダー |
| **`utf16_codec`** | `byte_order`, `codec` | `ByteOrder`（`LE`/`BE`）のペアスワップ、`encode_u16`/`decode_u16`、および UTF-16 コード単位長ヘルパー |
| **`vacuum_into_api`** | `mode`, `spec` | `VacuumMode`（`in_place`/`into`）のロック／並行性規則および `VacuumSpec` のアタッチ DB／ターゲット検証 |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype`（`INTEGER`..`NULL`）、`SqliteApiValue` フラグ（`frombind`/`nochange`/`subtype`）、および `sqlite3_value_*` アクセサ |
| **`value_dup_api`** | `handle`, `registry` | `DupHandle` のライフタイム追跡および `DupRegistry` による `sqlite3_value_dup`/`sqlite3_value_free` の二重解放検査 |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | `MemKind` の SQL 型コード、排他的な `MEM_*` 所有権ビットマップ、および `MemCell` のリセット／整合性ガード |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | B-tree の順序／充填率、SQLite ヘッダレイアウト、結合／集約セマンティクス、VDBE タグ束、および WAL リカバリの純粋な構造的不変条件 |
| **`version_api`** | `identity`, `compile_option`, `engine` | `LibVersion` の数値／テキスト整形、大文字小文字非区別 `OptionRegistry`、および `sqlite3_libversion`/`compileoption_*` ファサード |
| **`vfs_api`** | `entry`, `registry` | `VfsEntry` の検索一致および `VfsApiRegistry` における `register`/`find`/`unregister` とデフォルト VFS 昇格 |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod`（`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`）、32 KiB 領域、および 8 スロットの `SQLITE_SHM_*` ロック検証 |
| **`view_variants_api`** | `scope`, `spec` | `ViewScope`（`main`/`temp`/`attached`）の永続化規則および `ViewSpec` の列エイリアス／IF NOT EXISTS 仕様 |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind`（`normal`/`hidden`/`generated_virtual`/`generated_stored`）および `VtabColumnSpec` の `SELECT *`/主キー適格性 |
| **`vtab_collation`** | `lookup`, `engine` | `CollationTable` の制約単位検索および `sqlite3_vtab_collation` / `BINARY` フォールバックアクセサ |
| **`vtab_in`** | `mode`, `registry` | `RequestMode`（`bHandle` からの `query`/`commit`/`revert`）および `VtabInRegistry` の `sqlite3_vtab_in` ディスパッチ状態 |
| **`vtab_module`** | `method_set`, `version` | `VtabModuleMethodSet` の必須スロット有効性、同名（eponymous）判定、および `iVersion` 1〜4 の整合性検査 |
| **`wal2_mode_api`** | `slot`, `engine` | デュアルスロット `WalSlot`（`wal-0`/`wal-1`）の役割および `Wal2Engine` の単一ライターローテーションとチェックポイント実行 |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | WAL の 32B/24B ヘッダサイズ、LE/BE マジック値、2 のべき乗ページサイズ、コミットフレーム検査、およびソルト照合 |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*`（`passive`/`full`/`restart`/`truncate`）、`CheckpointResult`、および段階的な `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | `TermOp` のインデックス適用可能性（sargability）、カーソルビットセットによる `WhereTerm` のスコープ／結合等価規則、および `WhereClause` 項統計 |
| **`where_loop_cost_model`** | `logest`, `loop_` | 固定小数点 `logest` 算術（`from_int`/`mul`/`div`/`add`）および `WhereLoop` のコスト／カーディナリティ／優越性選択 |
| **`win32_vfs_paths`** | `kind`, `prefix` | Win32 の `PathKind`（`drive_absolute`/`unc`/`device`/…）および `MAX_PATH`（`>260`）に対する `\\?\` / `\\?\UNC\` プレフィックス判定 |
| **`window_partition_api`** | `boundary`, `runner` | `BoundaryVerdict`（`first`/`continue`/`boundary`）のパーティションキー比較および `WindowRunner` の行／パーティション追跡 |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource`（`constraint`/`rowid`/`limit`/`offset`）および `FilterFrame` の制約／プッシュダウン適格性検査 |
| **`affinity_matrix_api`** | `affinity`, `classify` | SQLite §3.1 `MatrixAffinity`（`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`）、STRICT 規則、強制変換優先順位、および大文字小文字非区別の `classify` |
| **`alter_table_api`** | `restriction` | PK/UNIQUE/NOT NULL/FK/ビュー制約に対する `ALTER TABLE` の `Rejection` 分類体系（`classify_add_column`/`classify_drop_column`） |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`、予約済み `main`/`temp` エイリアス検査、および `AttachEngine` のスキーマ上限と大文字小文字非区別検索 |
| **`authorizer_api`** | `decision`, `engine` | `Decision`（`SQLITE_OK`/`DENY`/`IGNORE`）のコード往復変換、および `AuthorizerEngine` のスロットライフサイクルとプリペア拒否 |
| **`bind_blob_v2`** | `spec`, `engine` | `BindBlobSpec` の 32 ビット v1 / 64 ビット v2 境界、および `BindBlobEngine` の `sqlite3_bind_blob` ステータスコード（`0`/`25`/`21`/`18`）と `bound_size` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind`（`?`/`?NNN`/`:name`/`@name`/`$name`）、`spec_name`、および 1 始まり `ParamTable` の件数／名前／インデックス検索 |
| **`bind_text_v2`** | `spec`, `engine` | `BindTextSpec` の UTF-8/UTF-16 偶数バイト検証、および `BindTextEngine` の `sqlite3_bind_text` スロットバインドと拒否 |
| **`bind_zeroblob`** | `spec`, `engine` | `ZeroBlobSpec` の v1/v2 範囲検証、負の v1 サイズの空 blob クランプ、および `LimitBudget` で制限された `ZeroBlobBindEngine` |
| **`bitvec_api`** | `node`, `bitvec` | 512 バイト／4096 ビット `NodeKind`（`leaf`/`hash`/`internal`）しきい値、および `Bitvec` の密度と 126 要素での昇格 |
| **`bitvec_test_api`** | `bitvec`, `harness` | バイト丸め `PagerBitmap`（`get`/`set`/`clear`/`reset`）、および重複／ミス／設定数を計測する `TestOp` テストハーネス |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | `CellKind`（`0x0D`/`0x05`/`0x0A`/`0x02`）述語、および `ParsedCell` のオーバーフローと構造的不変条件検査 |
| **`changeset_apply_policy`** | `flags`, `policy` | `SQLITE_CHANGESETAPPLY_*` フラグ（`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`）、`ChangesetDisposition`、および `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | `ConflictReason`（1–5）、`Disposition`（`OMIT`/`REPLACE`/`ABORT`）、および `RowOp`（`INSERT`/`UPDATE`/`DELETE`）のワイヤコード |
| **`checkpoint_frame_range`** | `range`, `session` | 両端を含む 1 始まり `FrameRange` の消費、および `CkptSession` の状態遷移・バックログ・進捗率 |
| **`cksm_file`** | `status`, `engine` | `CksmStatus`（`not-checked`/`verified`/`corrupted`）、および `CksmEngine` の予約バイトと `SQLITE_FCNTL_CKSM_FILE` 検証パス |
| **`client_data`** | `registry` | 接続ごとの名前付きハンドルスロット `ClientDataRegistry`（`sqlite3_get_clientdata`/`sqlite3_set_clientdata`）、`clear`、および `close` |
| **`collation_policy_api`** | `policy`, `compare` | `CollationPolicy`（`BINARY`/`NOCASE`/`RTRIM`）規則、および ASCII 大文字小文字畳み込みと末尾空白除去を伴うバイト単位の `compare` |
| **`column_origin`** | `info`, `engine` | `ColumnOriginInfo` の派生式検査、および `ColumnOriginTable` の `sqlite3_column_{database,table,origin,decltype}` アクセサ |
| **`column_text16`** | `view`, `engine` | `U16ColumnView` の LE/BE バイト数・コード単位数、および `Text16Row` の `sqlite3_column_text16`/`sqlite3_column_bytes16` アクセサ |
| **`commit_phasetwo`** | `phase`, `engine` | `CommitPhase` ステートマシン、および `CommitEngine` の 2 フェーズコミット（`SQLITE_FCNTL_COMMIT_PHASETWO = 22`）・ロールバック・リセット |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory`（`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`）および大文字小文字非区別の `SQLITE_*` フラグ検索 |
| **`create_table_default_cols`** | `implicit`, `infer` | 暗黙の `rowid`/`_rowid_`/`oid` エイリアス規則、および `CREATE TABLE ... AS SELECT` の列推論と `_N` 曖昧さ解消 |
| **`cross_db_ref_api`** | `reference`, `resolver` | `CrossDbTableRef` の修飾／予約スキーマ検査、および `SchemaRegistry` の `main → temp → attached` 解決 |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions`（`DsFilename`/`DsInline`、ヘッダ／区切り文字／クォート）および `infer_schema` の `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | `BTREE_*` ビットマスクフラグ（`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`）および `CursorHint`（`RANGE`/`FLAGS`）コード |
| **`database_file_object`** | `handle`, `registry` | `FileObjectHandle` の NULL／ポインタ検査、および `FileObjectRegistry` のスキーマ別 `sqlite3_database_file_object` 検索 |
| **`db_handle`** | `handle`, `engine` | `DbHandle` の `main`/`temp`/アタッチ済みスキーマメタデータ、および `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` アクセサ |
| **`db_release_memory_api`** | `lookaside`, `engine` | `Lookaside` の固定スラブ割り当て／排出、および `DbReleaseEngine` の `sqlite3_db_release_memory` によるルックアサイド＋ページキャッシュ回収 |
| **`dbpage_vtab_api`** | `row`, `write_guard` | `DbPageRow` のページ 1／NULL 検査、および `WriteGuard` の読み取り専用・ページ 1 `writable_schema`・アクティブトランザクション書き込み判定 |
| **`declare_vtab_api`** | `declaration`, `engine` | `DeclarationText` の `CREATE` 形式検査、および `DeclareVtabEngine` の `sqlite3_declare_vtab` 受理／拒否キャッシュ |
| **`default_value_api`** | `current_marker`, `form` | `CurrentMarker`（`CURRENT_DATE`/`TIME`/`TIMESTAMP`）の長さ、および `DefaultForm` のリテラル対 `ADD COLUMN` 式規則 |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | `FkMode`（`IMMEDIATE`／遅延可能）のステートメント時対コミット時判定、および `ViolationSet` の保留／解決済みコミット安全性 |
| **`destructor_api`** | `kind`, `engine` | `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` の `BindDestructorKind` 往復変換、および `DestructorEngine` の呼び出し回数集計 |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig`（`defensive`/`legacy`/`permissive`）および識別子対レガシー文字列フォールバックの `resolve`（`PRAGMA` は拒否） |
| **`drop_modules`** | `keep_list`, `plan` | `KeepList` の重複排除、`recommended_safe_keep`、および `DropPlan` の `build_plan` による保持／削除分割 |
| **`eqp_node_emitter`** | `node`, `render` | `EqpNode`/`EqpTree` の循環安全な深度・子クエリ、および `\|--` インデント付き `render_line`/`render_all` |
| **`exec_row_callback`** | `row`, `verdict` | `ExecCallbackRow` の引数数／整形式性検査、および非ゼロ戻り値を `SQLITE_ABORT`（`4`）へ対応付ける `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`, `formatter` | 8 列の `ExplainOpcodeRow` ビルダー（`p1`–`p5`、任意コメント）およびパイプ区切りシェル出力 `format_row` |
| **`expr_const_folding`** | `level`, `classify` | 4 段階の `ConstLevel` 下限束（`variable`..`compile_const`）、決定論的関数の上限キャップ、および行ループ外への巻き上げ |
| **`expr_decorrelation`** | `position`, `eligibility` | `SubqueryPosition` のセミ結合／アンチセミ結合／スカラー形式、および `ExprDecorrelationVerdict` の `classify` 適格性 |
| **`expr_index_api`** | `expr_key`, `spec` | `ExprKey`（`column`/`expression`）タグ付け、および `ExprIndexSpec` の通常・混合・純粋式インデックス分類 |
| **`expr_precedence_api`** | `op`, `level` | 32 演算子の `ExprOp` 分類体系、11 段階の SQLite 優先順位（`1..11`）、および `left`/`right`/`non` 結合性 |
| **`extended_codes`** | `state`, `engine` | `ExtendedCodeState` の切り替え、および `sqlite3_extended_result_codes`/`project_code` の 8 ビット一次コードマスク対完全コード透過 |

#### VFS フラグおよび `a..c` 単一ファイルカタログ {#vfs-flags-and-a-c-catalogues}

| グループ | 対象カタログ | サーフェス |
| --- | --- | --- |
| **L0 VFS フラグ** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`、`SQLITE_IOCAP_*` のアトミック書き込みサイズクラス、`SQLITE_LOCK_*` §7.4 遷移、8 スロット `SQLITE_SHM_*` / 32 KiB 丸め、および `SQLITE_SYNC_*` ビットマスク |
| **集約、バインディング、およびブルームフィルタ** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | `sqlite3_aggregate_context` スロット、`xStep`/`xFinal`/`xValue`/`xInverse` フック、単調増加 `AUTOINCREMENT`、バックアップハンドル検証、パラメータ数／インデックス／名前／ポインタデストラクタ／クリア API、およびブルームフィルタの偽陽性率（FPR）ヒューリスティック |
| **B-tree バランス、シーク演算、およびビジーバックオフ** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 つの B-tree 不変条件、`balance_quick`/`deeper`/`nonroot` 戦略選択、`EQ`/`GE`/`LE`/`GT`/`LT` シーク反転、12 段階のビジーリトライスケジュール、および `carray()` 仮想テーブルフィルタ |
| **PRAGMA ゲートおよびサイジング** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | オフセット 68 のビッグエンディアン `application_id`、`auto_vacuum` の空 DB 規則、`automatic_index` プランナーゲート、`-2000` KiB / ページ指定の `cache_size`、ASCII `LIKE` 大文字小文字畳み込み、`cell_size_check` の `SQLITE_CORRUPT`、および `compile_options` の利用可否 |
| **SQL 式、列、および競合** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | 3 値の `BETWEEN`/`CHECK`（`275`）、`CASE` 形状、`char`/`unicode`/`hex`/`unhex`、列数／decltype／由来／型の強制変換、`UNION`/`INTERSECT`/`EXCEPT`、`concat_ws` の NULL スキップ、および `ON CONFLICT` アクション |

#### `d..j` 単一ファイルカタログ {#d-j-single-file-catalogues}

| グループ | 対象カタログ | サーフェス |
| --- | --- | --- |
| **接続イントロスペクション、エラー、およびメモリ解放** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | `sqlite3_data_count` フェーズ、ダーティページ `cacheflush`、スキーマファイル名と読み取り専用理由、接続単位のメモリ解放、`dbpage` 書き込みガード、13 種の `SQLITE_DBSTATUS_*` コード、エラーバイトオフセットと `errstr` テーブル、および `sql`/`expanded_sql`/`normalized_sql` のライフタイム |
| **PRAGMA ゲート、ジャーナルモード、およびインクリメンタルバキューム** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | `data_version` 変更検出、`foreign_keys` / `defer_foreign_keys` のコミット制御、`freelist_count` 断片化とバキューム推奨、`incremental_vacuum(N)` ステップガード、6 つの `journal_mode` プロファイル、排他ロック遷移計画、および `journal_size_limit` 切り詰め |
| **DDL/DML、外部キー、ビュー、および競合動詞** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | 19 桁超の飽和処理付き `(N, M)` 宣言型パーサー、`sqlite3_drop_modules` 保持セット、`DROP VIEW [IF EXISTS]` 検査、7 フェーズのトリガー／外部キー書き込み順序、`PRAGMA foreign_key_check` 行、および `INSERT OR` 競合動詞（`1..5`） |
| **式、プランナーヒント、リテラル、および識別子ハッシュ** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | 日時単位／修飾子、§4.2 式アフィニティおよび `COLLATE` 優先順位、`IN` サブクエリのマテリアライズ戦略、REAL 対 INTEGER リテラル分類、大文字小文字非区別 `HashTable`、`INDEXED BY`/`NOT INDEXED` ヒント、およびスキャンヒントビットマスク |
| **SQL 関数、JSON 集約、FTS5、および仮想テーブル** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | `printf`/`format` の `%q`/`%Q` 指定子、13 種の FTS5 補助コールバックと `offsets()` ヒット描画、`generate_series` の既定値／方向、`LIKE`/`GLOB` プレフィックス範囲簡約、3 値 `iif()`、および `'J'` サブタイプ `json_group_array`/`json_group_object` アキュムレータ |

#### `j..r` 単一ファイルカタログ {#j-r-single-file-catalogues}

| グループ | 対象カタログ | サーフェス |
| --- | --- | --- |
| **JSON1、キーワード、SQL 演算子、および NULL／数値ヘルパー** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | RFC 7396 JSON マージパッチ規則、`json_each`/`json_tree` 8 列ウォーカー、147 個の SQLite キーワード、`LIKE ESCAPE` 検証、`LIMIT`/`OFFSET` オーバーフローガード、`IS`/`IS DISTINCT FROM`、`NULLIF`/`COALESCE`/`IFNULL`、NUMERIC アフィニティ強制変換、および 10 進／`0x`／`0b`／指数表記リテラルパース |
| **照合順序、順序付け、バイト長、および PRNG 組み込み関数** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | ASCII `NOCASE` 畳み込みと ICU ポリシー分離、`octet_length()` シリアル幅（`Int64.MIN` を含む）、`ORDER BY` `NULLS FIRST`/`LAST` と列インデックス境界、`sqlite3_randomness` 自動シード／再シードストリーム、および `random()`/`randomblob(n)` クランプ |
| **PRAGMA ゲート、トグル、および永続性ポリシー** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | `legacy_alter_table` リネーム書き換え、スキーマ形式 `1..4`、`locking_mode` SHM なし WAL と遅延切替、`analysis_limit`、遅延 `foreign_keys` 切替、`optimize` ビットマスク、`query_only` `SQLITE_READONLY`（`8`）ゲート、`synchronous` `OFF`..`EXTRA`、および `read_uncommitted` WAL 規則 |
| **メモリ、ページキャッシュ、mmap、バックアップペーシング、およびライトバック** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | 大小分離ルックアサイドプール、`mmap_size` ページ丸めと上限、`sqlite3_backup_step` ペーシング／ETA、`-2000` KiB `cache_size` サイジング、`page_count` の 2 のべき乗検査（`512..65536`）、およびトークンバケット非同期ライトバック予算 |
| **open／prepare フラグ、ミューテックス、進捗ティック、および読み取り専用モード** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 種の `SQLITE_MUTEX_*` クラス、11 種の `SQLITE_OPEN_*` フラグと競合検査、複数ステートメント SQL のコメント／空白テイルウォーカー、`SQLITE_PREPARE_*` ピン留めフラグ、`sqlite3_progress_handler` ティック（`SQLITE_INTERRUPT = 9`）、7 種の `SQLITE_READONLY_*` 拡張コード、および読み取り専用 `-shm` フォールバック解決 |

#### `r..z` 単一ファイルカタログ {#r-z-single-file-catalogues}

| グループ | 対象カタログ | サーフェス |
| --- | --- | --- |
| **トリガー、PRAGMA、永続性、および temp／WAL 設定** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | 再帰トリガー深度ゲートと `SQLITE_TOOBIG`（`18`）、`u32` スキーマクッキー無効化、`secure_delete` `OFF`/`ON`/`FAST`（`3.31.0`）、`synchronous` WAL／ロールバックリスク、`temp_store` 解決、オフセット 60 の `user_version` マイグレーション、`VACUUM` 切り詰め計画、および 1000 フレーム `wal_autocheckpoint` |
| **ステートメントライフサイクル、scanstatus、テレメトリ、およびトランザクション状態** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 種の `SQLITE_SCANSTAT_*` と 9 種の `SQLITE_STMTSTATUS_*` オペコード、`stmt_busy`/`expired`/`isexplain`/`readonly` プローブ、POSIX／Windows errno クラス、32 ビット飽和付き 64 ビット変更カウンタ、`SQLITE_TRACE_*` マスク、マルチスキーマ `txn_state` 昇格、および `update_hook` スコープ |
| **プランナー、統計情報、サブクエリ、ソータ、および VDBE サブプログラム** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | `RETURNING` 事前／事後イメージ、`ASC`/`DESC` 逆方向スキャン、K ウェイソータのスピルとマージパス、`sqlite_stat1`/`sqlite_stat4` 行とブロブ、コルーチンの yield／resume 均衡、平坦化／マテリアライズ／コルーチン戦略、`DELETE` 切り詰め阻害要因、`UNION ALL` 平坦化、および VDBE サブプログラムスタック |
| **値、エンコーディング、ビルダー、SQL 関数、および URI パラメータ** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | `regexp(pat, subj)` フック、`'J'`/`'B'` サブタイプと `SUBTYPE_NOCHANGE`、レコードシリアル型 `0..13+`、`sqlite3_str` UTF-8／`TOOBIG` ビルダー、`string_agg`、厳格な `Int64` と URI パラメータパース、`unixepoch()`、RFC 3629 UTF-8 検証、`frombind` 監査タグ、および型付き `value_pointer` 一致 |
| **C-API 設定、認可、スナップショット、VFS クロック／PRNG、および zeroblob** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 種のオーソライザアクションコード、非推奨の共有キャッシュおよびソフトヒープラッパー、WAL スナップショットのソルト比較、20 種の `SQLITE_DBCONFIG_*` トグル（`1000..1019`）、`3045002` バージョン整形、VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`、および `zeroblob` 実体化領域 |
| **仮想テーブルプロトコル、ファイル制御オペコード、および SHM バリア** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 種の `SQLITE_INDEX_CONSTRAINT_*` 演算、`DISTINCT` モード `0..3`、ストリーミング `vtab_in_first`/`_next`、`vtab_nochange` スキップ判定、`xFindFunction` オーバーロード、`xRename`、`xSavepoint`/`xRelease`/`xRollbackTo`、`xUpdate` 分類、40 種の `SQLITE_FCNTL_*` オペコード、および `MoSeqCst` `xShmBarrier` フェンシング |

## 可観測性 {#observability}

`core.database.sqlite.native.observability` は、4 つのモジュールにわたる独立したテレメトリプリミティブを提供しています：`metric`（`MetricObsCounter`、`MetricObsGauge`、および累積カウントと分位点推定を備えたレイテンシバケット付き `MetricObsHistogram`）、`registry`（`MetricRegistry` および `register_defaults`）、`exporter`（`PrometheusExporter`、`JsonLineExporter`、および `otlp_export` 経由の `SqliteOtlpExporter`）、および `span`（`TraceCtx`、`TracingSpan`、および `BufferingSink`）。L0〜L7 全体のエンジン実行パスへの `core.tracing` スパン自動発行および `core.metrics` カウンタの配線はまだ行われていません。

## カタログインベントリ {#catalogue-inventory}

8 つの実行層に加えて、loom には広範な*カタログ（catalogue）*モジュール群が含まれており、SQLite のサーフェス領域を純粋なデータと述語定義として表しています。各カタログは 1 つの既知の機能（PRAGMA、C-API エントリポイント、組み込み SQL 関数、オペコードファミリー）を型付き直和型、分類子、および純粋ヘルパーとしてエンコードしているため、プランナー、VDBE、および API 層から直接参照でき、適合性スイートで具体的なコードやデフォルト値を固定できます。

カタログはトピック別に整理されています。

| トピック | 代表的なモジュール |
|-------|------------------------|
| **C-API サーフェス** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **SQL 演算子および組み込み関数** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **仮想テーブルインターフェース** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **プランナーおよび VDBE プリミティブ** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **ページャー、WAL、および B-tree 内部構造** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **セッション、changeset、および RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **JSON1、FTS5、および R-tree 拡張** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **エンコーディング、値、および照合順序** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **DDL および DML サーフェス** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **診断およびイントロスペクション** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **その他の API およびランタイムカタログ** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

SQLite 文字列ビルダーはバイト数をカウントします。追記によって上限を超える場合、ビルダーは以前の内容を保持して `SQLITE_TOOBIG` を報告します。それ以降の追記は `reset` されるまでそのエラーを保持します。これはテキストの追記と単一バイトの反復追加の両方に適用されます。

埋め込み NUL や無効な UTF-8 を含むバイト列リストの所有権を取得するには `finish_bytes` を使用してください。テキスト結果を読み取るには `finish` を使用します。`finish` は蓄積されたバイト列を検証し、無効な UTF-8 に対して `FErr(SQLITE_MISMATCH)` を返します。

## 層別ファイルインベントリ {#layer-by-layer-file-inventory}

| 層 | 主なファイル |
|-------|-----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 ページャー**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 レコード**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 セッション**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## 命名規則 {#naming-conventions}

カタログの作成者は、インポートグラフをクリーンに保ち、標準ライブラリの型を誤ってシャドーイングしないために、小さく厳格な命名規律に従います。

1. **予約名 — カタログ型として絶対に再利用しない。** `Result`、`Maybe`、`List`、`Map`、`Set`、`Bytes`、`Iterator`、およびバリアントコンストラクタ `Ok`、`Err`、`Some`、`None`。カタログ内で `public type Result is | RNull | RText` を定義すると、両方をインポートした兄弟モジュールの `core.Result<T, E>` を黙ってシャドーイングしてしまい、下流では「Unknown variant constructor 'Ok'. Available variants: [RNull, RText]」という見落としやすいエラーが発生します。代わりに `JournalSizeResult`、`OctetLengthResult`、`CacheflushResult` のようにプロジェクト固有の接頭辞を付けた名前を使用してください。
2. **モジュール名 — 単数形、snake_case、24 文字以内。** モジュールが C-API サーフェスを反映する場合は `<domain>_<aspect>_api`（`prepare_v3_flags_api`、`db_release_memory_per_conn_api`）を、機能を反映する場合は `<feature>_<piece>`（`json_group_array_fn`、`wal_frame_layout`）を推奨します。
3. **バリアント — ドメイン接頭辞付き。** 兄弟モジュールの別の `Mode` と共存し得る `Mode` 列挙型には、`locking_mode_pragma.Mode` の `LmNormal` / `LmExclusive` や、`journal_mode_pragma_api.JournalMode` の `JmDelete` / `JmWal` のように接頭辞を付けたバリアント名を与えます。
4. **サブモジュール名 `mod_`** — 自然な名前（`mod`、`module`、`iter`、`next`）が Verum のキーワードや標準ライブラリプロトコルと衝突する場合に使用します。`concat_ws_fn.fn_` や `format_fn.spec_` を参照してください。

すべての CI 実行でガードレールがカタログツリーを走査し、予約名が再定義されている場合は失敗させます。

## ビルドとカバレッジ {#build-coverage}

| サーフェス | カバレッジ |
|---------|----------|
| カタログ / 型付きサーフェス | 8 つの実行層すべてにわたる型付きカタログモジュールが `@test: typecheck-pass` チェックで検証済み |
| ランタイム適合性テスト | `l0_vfs/memdb_open_write_read.vr`、`l1_pager/page_roundtrip.vr`、`l2_record/varint_roundtrip.vr`、`l2_record/crc32_vectors.vr`、および `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` をカバーするランタイムスモークチェック |
| C 版 SQLite との差分コーパス | リファレンス C 版 SQLite と比較するクロス実装 SQL フィクスチャ（`create+insert+select`、`transaction`、`join+aggregate`、`window+cte`） |
| パフォーマンスベンチマーク | マクロデータベースクエリベンチマークスイート |
| 検証 | `@verify` により B-tree バランスおよび WAL ヘッダの不変条件を証明 |

## ビルド衛生 {#build-hygiene}

最も重要な不変条件は 2 つの CI ガードレールによって強制されています。

1. **命名衛生。** CI ガードレールが `core/database/sqlite/native/` を走査し、`{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}` のいずれかの名前に対して `public type X is …` を定義しているカタログがあると失敗します。これらはすべて標準ライブラリに存在し、再定義されると黙ってシャドーイングを引き起こします。

2. **VBC コード生成の決定性。** CI ガードレールが固定フィクスチャに対して 2 つの子 `vtest` プロセスを起動し、バイト単位で同一の（終了コード、stderr）シグネチャであることをアサートします。2 プロセス構成は意図的なもので、各子プロセスには異なるハッシュテーブルシードが与えられるため、コード生成パイプラインに新たに混入した未ソートの反復処理は直ちにこのテストで検出されます。

## 既知の制限事項 {#known-limitations}

* **マルチページ・ページャーのラウンドトリップ** — `memdb_pager_roundtrip.vr` は `run-*` ではなく `@test: typecheck-pass` として宣言されています。記録された対照実験では、マルチページのラウンドトリップが完了しませんでした。型チェックは 1 秒未満で完了しましたが、実行では 3 分以内に出力が一切生成されず、`main` 内の最初の `print` も出力されませんでした。原因は未特定であり、ページャーやコレクション伸長のボトルネックが原因と断定するものではありません。

  別の 512,000 要素の `List<Byte>.push` 対照実験は数秒で完了しました。比較は次のコマンドで再現できます。

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  これらは記録された対照実験であり、パフォーマンス保証ではありません。単一ページの `page_roundtrip.vr` 対照実験は完了しましたが、マルチページのカバレッジを実証するものではありません。

* **`PosixVfs`** — `core.sys.common` およびプラットフォームのシステムコール/`libSystem` バインディング（`random_bytes`、`current_time`、`file_size`、`truncate`、`access`）に支えられた `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` を再エクスポートします。`MappedFileShm` はパスのタグ付き領域をプロセスローカルメモリ内に保持しており、独立したプロセス間で WAL インデックスを共有する OS ファイルバックの `mmap` は利用できません。

* **C 版 SQLite とのファイルフォーマット互換性** — 診断ハーネスは VFS パス経由で SQLite 3.x ファイルを開きますが、任意の外部 SQLite ファイル全体に対するエンドツーエンドの `parse_header → schema_walker → SELECT` 互換性は部分的です。

* **VBC（Verum バイトコード）インタープリタにおける `&[T]` パラメータ変換** — Tier-0 下で低レベルのシステムコールブリッジを記述する際、再帰上限に達する場合は、深くネストされた `&[Byte]` スライス変換よりも `&Byte` + 明示的な長さポインタの使用を推奨します。

* **標準ライブラリのモジュール横断 impl ブロックメソッド。** VBC コード生成の `compile_module_items_lenient` は、呼び出し元のスコープに存在しない他モジュールの関数を本体で参照している impl ブロックメソッドを黙って除外する場合があります。除外されたメソッドはモジュールロード時に次のような警告として出力されます。

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  回避策：利用側の `mount` リストに不足しているモジュールを追加してください（例：`mount core.database.sqlite.native.l7_api.*` と併せて `mount core.database.sqlite.native.l5_sql.{parse_one}` を記述します）。

## 関連項目 {#see-also}

- [`Loom — SQLite エンジン詳細解説`](./database-sqlite-architecture) — L0（VFS）から L7（パブリック API）までの 8 層スタックの層別解剖、各上位境界が担う実際の契約、およびエンジンに並置されたカタログサーフェスの解説。
- [`core.database.postgres`](./database-postgres) — 純粋 Verum PostgreSQL v3 ドライバ：SCRAM-SHA-256、拡張プロトコル、アファイン `PgTransaction`、クエリキャンセル、LISTEN/NOTIFY、COPY ストリーミング。
- [`core.database.mysql`](./database-mysql) — 純粋 Verum MySQL 8.0 バイナリプロトコルドライバ：`caching_sha2_password`、COM_STMT_PREPARE プリペアドステートメント、アファイン `MysqlTransaction`。
- [`stdlib/encoding`](/ja/docs/stdlib/encoding) — varint コーデックが配置されているモジュール。
- [`stdlib/runtime`](/ja/docs/stdlib/runtime) — ページャーアクターが使用するスーパーバイザツリープリミティブ。
- [`stdlib/mem`](/ja/docs/stdlib/mem) — ページキャッシュを支える CBGR アリーナ。
