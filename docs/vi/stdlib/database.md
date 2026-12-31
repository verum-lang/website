---
sidebar_position: 41
title: "core.database — Khung cơ sở dữ liệu Spindle & SQLite thuần Verum (\"loom\")"
description: "Spindle — khung cơ sở dữ liệu đa backend hợp nhất của Verum (SQLite, PostgreSQL, MySQL) với các giao thức độc lập nhà cung cấp, giao dịch affine, pooling và engine SQLite nhúng thuần Verum (\"loom\")."
status: partial
status_detail: "Vòng 5 (domain). Các bộ kiểm thử dùng chung arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff và types cùng sqlite/{error, pool, typed_database}, các bộ kiểm thử tầng L0–L7 của SQLite thuần Verum (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) và các hệ thống con (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api), và các bộ kiểm thử giao thức dây, xác thực, bộ mã hóa/giải mã, pool, typed_database, row, notify, phiên, kết nối/copy/cơ sở dữ liệu định kiểu bất đồng bộ và nhân bản logic của MySQL/PostgreSQL có độ bao phủ trên trình thông dịch trong core-tests/database; các đường dẫn mạng đa backend trực tiếp và tính tương đương AOT gốc vẫn ở mức một phần."
locale: "vi"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/vi/docs/stdlib/database"
---

# `core.database` — Khung cơ sở dữ liệu Spindle {#core-database-spindle-database-framework}

**Vòng 5 (`domain`) — Khung cơ sở dữ liệu đa backend hợp nhất và engine SQLite nhúng**

`core.database` là **Spindle**, khung cơ sở dữ liệu đa backend hợp nhất của
Verum. Khung này tổ chức các giao thức độc lập nhà cung cấp và ba backend cơ
sở dữ liệu thuần Verum dưới cùng một không gian tên:

| Mô-đun | Vai trò | Tài liệu chuyên sâu |
|---|---|---|
| `core.database.common` | Các giao thức độc lập nhà cung cấp (`Adapter`, `Connection`, `Transaction` affine, `Pool` với kiểu liên kết `type Mode`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — mount từ các mô-đun con `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Trình bày bên dưới |
| `core.database.sqlite` | Engine SQLite 3.x nhúng thuần Verum (tên mã **loom**, nằm dưới `core.database.sqlite.native`) | [Loom — Khảo sát chuyên sâu engine SQLite](./database-sqlite-architecture) |
| `core.database.postgres` | Trình điều khiển giao thức dây PostgreSQL v3 thuần Verum (không dùng `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Trình điều khiển giao thức nhị phân MySQL 8 thuần Verum (không dùng `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

Trang này trình bày cả các trừu tượng hóa liên backend của **Spindle**
(pool kết nối, tay cầm quyền năng, thử lại, di trú lược đồ và mức độ tương
đương giữa các nhà cung cấp) lẫn API của engine nhúng **loom**
(`core.database.sqlite.native`).

## Chọn backend {#choosing-a-backend}

| Backend | Đường dẫn mount | Mô hình triển khai | Kiểu lỗi |
|---|---|---|---|
| **SQLite ("loom")** | `core.database.sqlite` | Engine nhúng nội tiến trình thuần Verum (không dùng C / `libsqlite3`) | `SqliteApiDbError` (ánh xạ sang `DbError` tại ranh giới Spindle) |
| **PostgreSQL** | `core.database.postgres` | Giao thức dây mạng PostgreSQL v3 (`PgAdapter` / `PgPool`, không dùng `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Giao thức nhị phân mạng MySQL 8 (không dùng `libmysqlclient`) | `DbError` |
| **Mã độc lập backend** | `core.database.common.*` | Tổng quát hóa trên các giao thức `Adapter` / `Connection` / `Pool` | `DbError` |

## Bắt đầu nhanh {#quick-start}

Mở một cơ sở dữ liệu SQLite nhúng ("loom") trên bộ nhớ với quyền DDL, tạo bảng, chèn một hàng và truy vấn lại:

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

## Engine SQLite nhúng ("loom") {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — tên mã **loom** — là bản tái triển khai
SQLite 3.x hoàn toàn bằng Verum trong Spindle. Engine này không mang theo mã
C; mọi tầng từ hệ thống tệp ảo đến trình thông dịch VDBE đều viết bằng
Verum, sử dụng bộ cấp phát arena, runtime bất đồng bộ và cây giám sát
(supervision tree) của thư viện chuẩn để điều phối.

loom ra đời vì bản triển khai C của SQLite giả định một môi trường đơn tiến
trình kiểu POSIX — việc nhúng nó vào bên trong runtime Verum mang lại cho
chúng ta:

- **Đồng thời có cấu trúc.** Pager là một actor được giám sát bởi cây giám
  sát của thư viện chuẩn; các tác vụ checkpointer, bộ ghi WAL và con trỏ
  (cursor) chạy dưới cùng cơ chế vòng đời như mọi hệ thống con khác của
  Verum.
- **Bộ nhớ đệm trang dựa trên arena.** Các trang dữ liệu nằm trong một
  arena CBGR (tham chiếu thế hệ dựa trên quyền năng) có thẻ epoch theo thế
  hệ, nên một con trỏ còn sót lại sau khi pager khởi động lại sẽ thất bại
  an toàn thay vì trả về các byte cũ.
- **Bất biến được kiểm chứng bằng máy.** Tính cân bằng B-tree, checksum tiêu
  đề WAL và tính nhất quán khe trang mang các hợp đồng `@verify` được tầng
  SMT giải quyết tại thời điểm biên dịch.
- **Khả năng kiểm thử.** `MockVfs` có khả năng tiêm lỗi nằm trên cùng giao
  thức `VfsProtocol` với `PosixVfs` dùng cho môi trường sản xuất, do đó kiểm
  thử mô phỏng tất định (DST) đối chiếu với SQLite thực là một chế độ kiểm
  thử hạng nhất.

## Kiến trúc {#architecture}

Mã nguồn được phân tầng từ trên xuống dưới thành tám tầng (L0 — VFS đến
L7 — API công khai) theo một quy tắc duy nhất: mỗi tầng chỉ phụ thuộc vào
các tầng bên dưới nó. Tài liệu chuyên sâu tại
[`Loom — Khảo sát chuyên sâu engine SQLite`](./database-sqlite-architecture)
đi qua từng tầng riêng lẻ; sơ đồ dưới đây cho cái nhìn tổng quan.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Session: SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL: lexer, parser, resolver, planner, codegen"]
    L4["L4 VDBE: máy ảo bytecode thanh ghi-SSA"]
    L3["L3 B-tree: con trỏ, bố cục trang, cân bằng"]
    L2["L2 Record: varint, type affinity, collation"]
    L1["L1 Pager: actor, bộ nhớ đệm trang, WAL + nhật ký khôi phục"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Các trục trực giao:

| Trục | Mối quan tâm |
|------|--------------|
| **S** — Giám sát (Supervision) | Cây giám sát bao trùm pager + checkpointer; lan truyền lỗi qua `core.runtime.supervisor` |
| **O** — Quan sát (Observability) | Các span `core.tracing` bọc quanh từng tầng; bộ đếm / biểu đồ phân bố `core.metrics` |
| **V** — Kiểm chứng (Verification) | Các kiểu tinh chỉnh `@verify` + bất biến B-tree / WAL được giải quyết bằng SMT |
| **T** — Kiểm thử (Testing) | Kiểm thử mô phỏng tất định (DST), fuzzing và kiểm thử đối chiếu với C-SQLite |

## Tái sử dụng thư viện chuẩn {#stdlib-reuse}

loom được thiết kế rõ ràng là *không* phải một khối tách biệt. Nó sử dụng:

| Thành phần nguyên thủy của stdlib | Vị trí sử dụng |
|----------------------------------|----------------|
| `core.encoding.varint` | Mã hóa varint của SQLite (tiêu đề bản ghi, rowid) |
| `core.collections.list`, `core.collections.map` | Bộ đệm trang thuộc sở hữu, kho lưu trữ hàng và tra cứu số trang trong bộ nhớ đệm pager |
| `core.sys.common` + nền tảng `core.sys.{linux, darwin, windows}` | I/O tệp nền tảng, khóa tư vấn và `fsync` / `fdatasync` bên trong `l0_vfs` |
| `core.database.sqlite.native.observability` | `MetricRegistry` tích hợp sẵn và bộ xuất JSON-lines |

## Mở cơ sở dữ liệu {#opening-a-database}

`Database.from_connection(connection)` tiếp nhận quyền sở hữu một
`SqliteNativeConnection` đang mở, bảo toàn chế độ truy cập và mọi giao dịch
đang hoạt động của kết nối đó.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Ba mức quyền năng — chỉ đọc / đọc-ghi / quản trị (DDL).
    // DDL (`CREATE TABLE`) yêu cầu `open_admin()` (`ConnectionMode.CmAdmin`).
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

### Các mức quyền năng {#capability-levels}

| Chế độ | Có thể SELECT | Có thể INSERT / UPDATE / DELETE | Có thể CREATE / DROP / ALTER |
|--------|---------------|---------------------------------|------------------------------|
| `ConnectionMode.CmRead` | Có | — | — |
| `ConnectionMode.CmWrite` | Có | Có | — |
| `ConnectionMode.CmAdmin` | Có | Có | Có |

Việc thử thực hiện một thao tác DDL (`CREATE TABLE`, `DROP TABLE`,
`CREATE INDEX`) khi không có `CmAdmin` sẽ thất bại trước khi VDBE thực
thi với `SqliteApiDbError.DbAuthDenied`; các nỗ lực ghi trên kết nối
`CmRead` bị từ chối ở bước ghi lại (`publish_rows`) với
`SqliteApiDbError.DbReadonly` trước khi bất kỳ đột biến hàng nào được
commit.

## L7 — API công khai {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Tay cầm giao dịch affine — xem phần Transaction bên dưới.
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

    public fn close(self);                                        // tiêu thụ affine
}
```

### `Transaction` affine {#affine-transaction}

`SqliteTransaction` được khai báo là `affine`: nó cho phép **tối đa một lần
sử dụng mang tính tiêu thụ**. Khai báo này không bắt buộc phải tiêu thụ trước
khi thoát phạm vi. `linear` hoặc `@must_consume` biểu thị nghĩa vụ tiêu thụ
cục bộ chặt chẽ hơn; các tay cầm giao dịch này không có thuộc tính đó. Xem
[tính tuyến tính](/vi/docs/language/linearity).

Bên gọi phải tự kết thúc một giao dịch mở thủ công bằng `commit_tx` hoặc
`rollback_tx` và xử lý lỗi trả về. Đây là yêu cầu sử dụng API, không phải
đảm bảo suy ra từ `affine`. Một lệnh return sớm, panic hoặc hủy bỏ có thể
bỏ qua lời gọi kết thúc. Cơ chế tự động rollback và dọn dẹp tài nguyên trên
các nhánh đó chưa được thiết lập cho cả hai backend thực thi. Việc tiêu thụ
một token cũng không chứng minh rằng thao tác cơ sở dữ liệu đã thành công:
một lời gọi kết thúc có thể trả về lỗi sau khi tiếp nhận quyền sở hữu.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // ảnh chụp độ sâu giao dịch để kiểm tra hợp lệ
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Phòng thủ theo chiều sâu: `commit_tx` kiểm tra độ sâu giao dịch của kết nối
(được dẫn động bởi mọi tín hiệu tương đương `ReadyForQuery` phía máy chủ)
và từ chối thực thi nếu vẫn còn savepoint bị bỏ lửng — báo lỗi
`DbMisuse(...)` thay vì làm hỏng trạng thái giao dịch.

### Giao dịch theo phạm vi {#scoped-transactions}

`Database.with_transaction(work)` nhận quyền sở hữu một kết nối đang mở và
trả lại kết nối đó cùng với kết quả. Nó khởi tạo một giao dịch trì hoãn
(deferred). `with_transaction_immediate(work)` khởi tạo một giao dịch tức
thời (immediate). Nếu đã có một giao dịch đang mở, bên gọi nhận lại chính
kết nối đó và một lỗi `DbMisuse`. Giao dịch đang mở trước đó vẫn tiếp tục
hoạt động.

Triển khai giao thức `SqliteTransactionWork`, khai báo kiểu liên kết
`Output`, và triển khai
`run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`.
Kết quả có thể mang theo dữ liệu thuộc sở hữu hoặc một tham chiếu do bên gọi
cung cấp có vòng đời dài hơn giao dịch.

Trong `run`, `session.execute(&sql)` thực thi SQL trên kết nối gốc.
`session.query_all(&sql)` đọc các hàng thuộc sở hữu, và
`session.inspect(observer)` cho phép một bộ quan sát đồng bộ mượn cơ sở dữ
liệu với kiểu trả về `Result<(), SqliteApiDbError>`. Thao tác bao ngoài nắm
quyền kiểm soát giao dịch. Việc phát hành `BEGIN`, `COMMIT`, `ROLLBACK`,
`SAVEPOINT` hoặc `RELEASE` thông qua `session.execute` sẽ trả về `DbMisuse`.

Một phiên giao dịch đóng lại trước khi kết nối được trả về. Một phiên bị
giữ lại sẽ trả về `DbMisuse` khi dùng về sau. Kết quả `Ok` sẽ commit các
hàng đã thay đổi. Lỗi commit được trả về cho bên gọi. Kết quả `Err` sẽ
rollback các thay đổi ở cấp độ hàng và giữ nguyên lỗi từ thao tác. Các thay
đổi lược đồ như `CREATE TABLE` vẫn tồn tại sau rollback trong danh mục
trên bộ nhớ (in-memory catalog) của kết nối thuần Verum.

Hàm gọi lại này tạo một bảng và ghi một khoản thanh toán. Bên gọi sử dụng
kết nối được trả về để đọc số tiền đã commit là `41`.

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

### Sao lưu trực tuyến {#online-backup}

`backup_to_path_in_one_go` sao chép các trang SQLite đã commit, đóng tệp
đích và mở lại tệp đã hoàn tất. Hàm trả về một `Database` đang mở hoặc lỗi
từ quá trình sao chép, hoàn tất, đóng hoặc mở lại.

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

Đối với sao chép có giới hạn từng bước, `backup_init_to_path(&source, path)`
mở tệp đích. `backup_init_into(&source, destination)` nhận một cơ sở dữ liệu
có thể ghi sẵn có. `BackupSession` affine trả về sở hữu đích đó. Truyền
cùng kết nối nguồn cho mọi lời gọi `backup_step`. Dùng `from_n_pages(n)` để
yêu cầu một lô. Giá trị 0 không yêu cầu thao tác nào và giá trị âm yêu cầu
toàn bộ các trang còn lại. `session.page_count()` và `session.remaining()`
báo cáo tiến độ tính theo số trang.

Bước cuối cùng thành công sẽ ghi các trang đã chuẩn bị, đổi kích thước tệp
đích khớp với phạm vi của nguồn, kiểm tra kích thước vật lý và áp dụng chính
sách đồng bộ hóa đã cấu hình của đích. Nó trả về `BoDone` sau các thao tác
đó. Lỗi I/O trả về `BoFailed`. Cả `backup_finish` và `backup_abandon` đều
chuyển quyền sở hữu đích về cho bên gọi. Một phiên bị gián đoạn có thể chứa
các trang ghi dở. Tệp đích của nó vẫn bị khóa độc quyền cho đến khi kết nối
đích trả về được đóng. `Database.close()` xả các trang đang chờ và giải
phóng tay cầm bên dưới. Hàm này trả về unit. Lỗi I/O trong quá trình hoàn
tất có thể để lại tệp đích ở trạng thái ghi dở dang.

Các hàm trợ giúp mở tệp sử dụng trang 4096 byte. Nguồn phải dùng chế độ ghi
nhật ký khôi phục (rollback journaling) và kích thước trang trong tiêu đề
phải khớp với pager. Sử dụng cùng một đường dẫn mà SQLite dùng cho mỗi cơ sở
dữ liệu và các tệp nhật ký của nó. Một lô giữ khóa SQLite dùng chung trên
nguồn. Giữa các lô, nếu số trang hoặc bộ đếm thay đổi trong tiêu đề SQLite
thay đổi, quá trình sao chép sẽ khởi động lại, kể cả khi một commit giữ
nguyên kích thước tệp. Đích giữ khóa SQLite độc quyền từ lúc khởi tạo cho
đến bước đồng bộ cuối cùng. Khóa xung đột, giao dịch nguồn đang hoạt động
hoặc pager đang bẩn sẽ trả về `DbBusy` khi khởi tạo.

Thao tác này từ chối nguồn hoặc đích có tệp `-journal` hoặc `-wal` liền kề,
bao gồm cả các nhật ký còn sót lại sau sự cố. Hãy hoàn tất khôi phục bằng
SQLite trước khi sao chép. Nguồn WAL và các thay đổi SQL đang nằm trong
danh mục bộ nhớ hoặc kho lưu trữ hàng của kết nối cũng trả về
`DbUnsupported`. Sao chép mà nguồn và đích trỏ tới cùng một tệp sẽ trả về
`DbMisuse`.

### Các hook cấp kết nối {#connection-level-hooks}

Tám bề mặt quan sát (`commit` / `rollback` / `update` / `pre_update` /
`authorizer` / `busy` / `progress` / `trace`) được gắn vào thông qua các hàm
tự do trong `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`,
`set_authorizer`, `set_busy_handler`, `set_progress_handler`,
`set_trace_hook`). Bên đăng ký sau cùng sẽ ghi đè.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` kích hoạt *trước khi* kết nối hoàn tất lệnh COMMIT;
`CdAbort(msg)` biến thao tác đó thành ROLLBACK bắt buộc. `update_hook` kích
hoạt từ các opcode Insert / Update / Delete ở tầng L4 VDBE — nhật ký đột
biến được ghi lại theo từng lần chạy chương trình và được phát lại bởi cầu
nối ghi lại (writeback bridge) ở L6 để bên đăng ký nhận được các bộ
`(op, schema, table, rowid)` cho mọi đột biến hàng đã commit.

### Bề mặt PRAGMA định kiểu {#typed-pragma-surface}

`db.execute("PRAGMA cache_size = 1000")` dạng thô vẫn hoạt động nhưng mất
tính an toàn kiểu — tên bị gõ sai (`cach_size`) âm thầm không làm gì trong
SQLite C. Bề mặt định kiểu sử dụng enum `PragmaKind` để mọi lỗi chính tả
đều trở thành *lỗi biên dịch*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Bề mặt tổng quát (`pragma_get` / `pragma_set`) trả về / nhận vào
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }` cho
những bên gọi cần giữ giá trị một cách trừu tượng (trình điều khiển CLI,
REPL, phát lại nhật ký kiểm toán).

`pragmas.dispatch.execute` cũng chấp nhận một `PragmaConfig` trong bộ nhớ.
Hàm này phân giải tên không phân biệt chữ hoa/thường và nhận thanh ghi được
gán hoặc đối số trong dấu ngoặc đơn. Đọc `pragma_list` sẽ trả về các tên
trong cùng danh mục dùng để tra cứu. Giá trị không hợp lệ trả về `PrError` và
giữ nguyên thiết lập trước đó. Ví dụ, `page_size` chấp nhận lũy thừa của 2
từ 512 đến 65536. Các thao tác cần dữ liệu trang hoặc lược đồ, bao gồm
`integrity_check`, trả về `PrError` tại điểm nhập này.

### I/O BLOB tăng dần {#incremental-blob-i-o}

Mở một tay cầm trên ô BLOB hoặc TEXT trong bảng có rowid. Thao tác đọc sao
chép dải byte được yêu cầu. Thao tác ghi bảo toàn kiểu lưu trữ và độ dài
byte ban đầu. Thao tác ghi TEXT có thể tạo ra UTF-8 không hợp lệ sẽ trả về
`DbDataTypeMismatch` và giữ nguyên ô dữ liệu.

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

`blob_bytes` trả về kích thước được ghi nhận lúc mở. Một thao tác rỗng vẫn
kiểm tra tay cầm, độ lệch (offset) và quyền ghi. `blob_reopen` thất bại sẽ
làm tay cầm mất hiệu lực. Kho lưu trữ hàng thuần Verum định danh hàng theo
vị trí, vì vậy hãy đóng các tay cầm trước khi xóa hoặc sắp xếp lại hàng trong
bảng.

### Lưu đệm ID câu lệnh đã biên dịch {#caching-compiled-statement-ids}

Mô-đun `core.database.sqlite.native.stmt_cache.cache` cung cấp
`StatementCache<P>` cho các bên gọi gán ID số nguyên cho câu lệnh đã biên
dịch. Tạo một bộ đệm bằng `cache_new(capacity, lru())`, `lfu()` hoặc
`fifo()` từ mô-đun `policy` cùng cấp. Bộ đệm sở hữu chính sách được truyền
vào. Để chọn chính sách tại thời điểm chạy, hãy truyền
`borrow_policy(policy)` với một `&dyn EvictionPolicy` đang sống.

`insert` và `lookup` nhận văn bản SQL và dấu thời gian đơn điệu tính bằng
nano-giây. Khi trúng đệm (hit), dấu thời gian và bộ đếm tái sử dụng của mục
được cập nhật. Chèn một khóa tương đương sẽ thay thế ID chương trình của
mục đó và ghi nhận một lần tái sử dụng. LRU đẩy mục có dấu thời gian cũ
nhất. LFU đẩy mục ít được sử dụng nhất và phân xử hòa bằng dấu thời gian.
FIFO chọn theo thứ tự chèn. Một chính sách tùy chỉnh có thể kiểm tra
`evictable()`, `use_count()` và `last_used_ns()` trên từng ứng viên. Bộ đệm
đầy trả về `CeNoSpace` nếu chính sách từ chối đẩy hoặc chọn một mục đã ghim
hoặc nằm ngoài phạm vi.

`pin` bảo vệ một mục xuyên suốt các lần đẩy và lệnh `clear_unpinned()`.
`stats_snapshot()` báo cáo số lần trúng, trượt, đẩy, số mục đã ghim và sức
chứa. `CacheKey.positional_parameter_count()` và
`named_parameter_count()` báo cáo số lần xuất hiện placeholder vô danh và số
tham số có tên phân biệt.

### Đọc các posting của FTS5 {#reading-fts5-postings}

Mô-đun `core.database.sqlite.native.fts5.index` tiếp nhận các lần xuất hiện
thông qua `InvertedIndex.add_posting(term, posting(rowid, column, position))`.
`flush()` chuyển từ điển thuật ngữ hiện tại vào một phân đoạn L0. Lời gọi
`lookup(&term)` sau đó hợp nhất các lần xuất hiện khớp từ mọi phân đoạn và
bộ đệm trực tiếp theo thứ tự tăng dần của row ID, cột và vị trí token.
`PostingList.get(index)` trả về một lần xuất hiện tùy chọn với ba tọa độ đó.
`term_frequency()` đếm số lần xuất hiện và `unique_rowids()` đếm số row ID
có dấu phân biệt.

Các mô-đun anh em hoàn thiện đường ống FTS5 trong bộ nhớ: `fts5.tokenizer`
cung cấp các bộ tách token `simple`, `unicode61`, `porter` và `trigram`;
`fts5.query.{ast, parser, executor, ranker}` phân tích cú pháp các truy vấn
boolean (`AND`/`OR`/`NOT`), cụm từ trong dấu ngoặc kép và `NEAR`, thực thi
chúng trên một `InvertedIndex` và xếp hạng các hàng khớp bằng BM25
(`bm25_default()` dùng `k1 = 1.2`, `b = 0.75`); `fts5.merger` tính toán các
quyết định nén LSM trên các mức `L0`–`L3`; và `fts5.helpers` cung cấp định
dạng văn bản `highlight` và `snippet`.

### Mặt tiền bộ điều hợp Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` điều hợp các tay cầm giao dịch tường
minh, sao lưu trực tuyến (`backup_init` / `backup_step` / `backup_finish` /
`backup_to_path`), hook và PRAGMA sang `core.database.common.error.DbError`.
Dùng `begin_tx`, `commit_tx` và `rollback_tx` trên bộ điều hợp, và dùng
trực tiếp `core.database.sqlite.native.l7_api.Database` cho các tác vụ giao
dịch theo phạm vi cũng như các thao tác BLOB tăng dần (`blob_*`).

### Pool kết nối và giải phóng {#connection-pools-and-release}

`SqlitePool`, `PgPool` và `MysqlPool` sở hữu cấu hình bộ điều hợp của chúng.
`launch` kiểm tra các giới hạn và mở số lượng kết nối tối thiểu đã cấu hình.
Giá trị tối thiểu bằng 0 sẽ trì hoãn lần thử kết nối đầu tiên cho đến khi
gọi `acquire`. Khi bộ điều hợp trả về lỗi lúc mở, pool chuyển tiếp lỗi đó về
cho bên gọi. Một `ConnectionPool<C>` tùy chỉnh nhận vào một hàm tạo đồng bộ.

Một lần `acquire` thành công trả về một `PooledConnection<C>` affine với một
ID mượn (checkout ID) mới. Kết nối và arena của nó đi cùng nhau. Trả lại một
lượt mượn khỏe mạnh giúp chính kết nối đó sẵn sàng để tái sử dụng, bao gồm
cả các thay đổi thực hiện qua `conn_mut()`.

Cả hai phương thức giải phóng đều tiêu thụ lượt mượn. Hãy chọn hướng xử lý
trên mọi nhánh trả về, kể cả nhánh lỗi.

| Lời gọi | Hành vi sau khi chiếm khóa pool | Giới hạn |
|---|---|---|
| `release_healthy()` | Đặt lại arena kết nối, đưa kết nối và arena vào hàng đợi lại, giảm số lượt mượn, rồi đánh thức một bên đang chờ. | Bên gọi cung cấp phán quyết khỏe mạnh; lời gọi này không thực hiện kiểm tra sức khỏe. |
| `release_discard(reason)` | Hủy arena, từ bỏ giá trị kết nối, giảm số lượt mượn, rồi đánh thức một bên đang chờ. | Không có lời gọi đóng kết nối tường minh theo nhà cung cấp; việc loại bỏ giá trị không chứng minh rằng tài nguyên bên dưới đã được đóng. |

Cả hai phương thức trả về `()`. Một khóa bị nhiễm độc (poisoned lock) ngăn
hàng đợi và bộ đếm được cập nhật. Thoát phạm vi, panic và hủy bỏ có thể để
lại một lượt mượn chưa được trả. Hãy dừng các lượt mượn mới trước khi gọi
`drain`. Phương thức này chờ các lượt mượn đang chạy tối đa đến hạn chót
và hủy arena của các kết nối nhàn rỗi. Việc dọn dẹp kết nối theo nhà cung
cấp phụ thuộc vào kiểu kết nối.

`pool.stats()` trả về một `PoolStatsSnapshot`. Trường `idle` đếm số kết nối
đang đỗ. `in_use` đếm các kết nối đang được mượn và các lượt đặt chỗ mà hàm
tạo vẫn đang mở kết nối. `total` là tổng của hai giá trị trên.
`total_acquired` đếm các lượt mượn thành công, `total_timeouts` đếm số lần
hết thời gian chờ mượn, và `total_errors` đếm số lần gọi hàm tạo thất bại.
Mỗi lần giải phóng khỏe mạnh làm tăng `total_arena_resets`. Một khóa pool bị
nhiễm độc tạo ra ảnh chụp với cả bảy trường bằng 0. [Pool kết nối](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` là một biểu diễn giao thức affine
riêng biệt. Nó cung cấp hàm khởi tạo và các hàm truy cập, nhưng không có
`release`, `with_connection` hay bản triển khai `Drop`. Nó không phải tay
cầm cụ thể do các pool đồng bộ này trả về.

Các pool PostgreSQL và MySQL bất đồng bộ sử dụng các bộ bảo vệ affine khác:
`AsyncPgPoolGuard` và `AsyncMysqlPoolGuard`. Phương thức tường minh
`release().await` của chúng thử gửi qua kênh; thân `Drop` được khai báo của
chúng thử một thao tác `try_send` không chặn. Cả hai đều bỏ qua kết quả gửi,
và không cái nào nhận phán quyết khỏe mạnh hoặc hủy bỏ. Các bản triển khai
này chưa chứng minh được việc trả về thành công hay thời điểm chạy hàm hủy
chính xác trên cả trình thông dịch và thực thi mã gốc, đặc biệt khi có panic
hoặc hủy bỏ. Xem các nhánh giải phóng trong
`core/database/common/pool_impl.vr`, `core/database/postgres/async_pool.vr`
và `core/database/mysql/async_pool.vr` để biết hành vi ở mức mã nguồn.

### Quan sát truyền tải COPY {#observing-copy-transfers}

Các bộ ghi truyền tải hàng loạt PostgreSQL COPY và MySQL công bố một
`CopyMetricsSnapshot`. Các phương thức `chunks_sent()` và `bytes_sent()` đếm
số lần ghi thành công. `cancellations()` báo cáo số sự kiện hủy.
`last_write_us()` trả về thời điểm ghi cuối cùng tính bằng micro-giây kể từ
kỷ nguyên Unix, với giá trị 0 lúc khởi tạo.

`CopyMetrics.clone()` chia sẻ các bộ đếm trực tiếp. Một ảnh chụp giữ các
con số đã sao chép và giữ nguyên giá trị đó khi quá trình truyền tiếp diễn.
Mỗi bộ đếm được lấy mẫu độc lập trong các lần ghi đồng thời.
`microseconds_since_last_write()` trả về `-1` trước lần ghi đầu tiên và ghim
thời gian đã trôi qua về 0 nếu đồng hồ hệ thống lùi lại.

### Thử lại thao tác cơ sở dữ liệu {#retrying-a-database-operation}

Dùng `run_with_retry_sync(policy, body)` cho một thao tác có thể chạy lại an
toàn. Thân hàm trả về `Result<R, DbError>`. Trình chạy trả về kết quả thành
công đầu tiên, hoặc trả về lỗi gốc khi `DbError.is_retryable()` là `false`
hoặc đã hết ngân sách số lần thử. `RetryPolicy.default()` cho phép năm lần
thử tính cả lần đầu, `aggressive()` cho phép mười lần, và `disabled()` chỉ
chạy thân hàm một lần. [Chính sách thử lại](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Mỗi lần thử lại lấy một khoảng trễ từ 0 đến trần hàm mũ hiện tại.
`policy.with_seed(seed)` tái tạo cùng dãy khoảng trễ trên mỗi lần chạy. Giá
trị hạt giống 0 chọn dãy mặc định. Trình chạy đồng bộ chờ trước lần thử tiếp
theo. Phiên bản bất đồng bộ `run_with_retry` nhận cùng thân hàm và `await`
bộ định thời. Các biến thể `run_with_retry_inspect_sync` và
`run_with_retry_inspect` gọi một bộ quan sát trước mỗi lần thử lại với số
thứ tự lần thử thất bại (bắt đầu từ 1), thông điệp lỗi và độ trễ đã chọn
tính bằng mili-giây. [Trình chạy thử lại](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Điều chỉnh kích thước pool thích ứng {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` bắt đầu ở mức
một kết nối trên mỗi CPU, tối thiểu là một. Trần mặc định bằng hai lần kích
thước ban đầu, giới hạn tối đa ở `Int.MAX`. Đưa độ trễ mượn kết nối tính
bằng mili-giây vào `record_acquire_latency`. Sau khi ghi nhận một độ trễ
dương, `tick()` so sánh độ trễ đã làm mịn với độ trễ tối thiểu từng ghi
nhận. Độ chênh lệch dưới 3 ms tăng khuyến nghị lên 1 và độ chênh lệch trên
6 ms giảm đi 1. Các giá trị từ 3 đến 6 ms giữ nguyên kích thước hiện tại.
`resize_count()` đếm số lần thay đổi kích thước khuyến nghị. [Cấu hình định cỡ](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Bộ giám sát pool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Biên dịch vị từ tinh chỉnh sang SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` chuyển đổi các vị từ tinh chỉnh có cấu trúc của Verum (`RefinementPredicate`) thành phần thân mệnh đề SQL `CHECK` theo từng phương ngữ cho DDL phòng thủ theo chiều sâu trên PostgreSQL, MySQL và SQLite.

Xây dựng các vị từ bằng những hàm khởi tạo ngắn gọn (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) và hạ mức chúng bằng `to_check_sql(&pred, &col, adapter)` hoặc `to_check_sql_for_column(&pred, &col, nullable, adapter)`:

- **Chuẩn hóa**: các vị từ tầm thường (`RpTrue`, `all([])` rỗng hoặc `or_null(RpTrue)`) trả về `Maybe.None` để bên gọi bỏ qua các mệnh đề `CHECK ()` rỗng; các khoảng bị đảo ngược (`lo > hi`) và tập `one_of_*` rỗng rút gọn thành `FALSE`; `int_range(v, v)` suy biến thu gọn thành `= v`.
- **Khả năng nhận giá trị null**: `to_check_sql_for_column` bóc lớp bọc `or_null(...)` bên ngoài khi `nullable` là `false` để các cột không cho phép null không sinh ra các nhánh `IS NULL OR (...)` dư thừa.
- **Quy tắc phương ngữ**: PostgreSQL và SQLite đặt tên định danh cột trong dấu ngoặc kép (`"col"`) trong khi MySQL dùng dấu nháy ngược (`` `col` ``); hàm độ dài hạ mức thành `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL) và `length` (SQLite); vị từ biểu thức chính quy sinh ra `~` trên PostgreSQL và `REGEXP` trên MySQL (nhân đôi dấu gạch chéo ngược cho chuỗi hằng) cùng SQLite.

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

[Sinh mã CHECK](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Tay cầm pool định kiểu theo quyền năng {#capability-typed-pool-handles}

`Database<P, C>` giữ một pool dùng chung có kiểu `P`. Đánh dấu `C` của nó
chọn ra các phương thức bộ điều hợp mà một trình xử lý có thể gọi. Bộ điều
hợp mượn pool bên dưới cho lượt mượn. Ứng dụng có thể kiểm tra đánh dấu qua
`capability_name()` và các cờ thời gian chạy qua `capabilities().has(flag)`.

Dùng `SqliteConnection.query_all(&sql)` để đọc toàn bộ các hàng theo thứ tự
kết quả. `query_first(&sql)` dừng sau hàng đầu tiên và trả về danh sách rỗng
khi truy vấn không tạo ra hàng nào. Cả hai phương thức đều nhận tham chiếu
kết nối dùng chung. Chúng đọc kết quả SELECT và các PRAGMA danh mục. Một
lệnh ghi gửi qua một trong hai phương thức truy vấn này sẽ trả về SQLSTATE
`25006`. Hãy dùng `SqliteConnection.execute` cho các thay đổi.

Hãy mount các giao thức thao tác từ `core.database.sqlite` khi sử dụng một
`Database<SqlitePool, C>`. Đánh dấu `C` quyết định những thao tác nào tay
cầm có thể gọi.

| Giao thức | Quyền năng yêu cầu | Thao tác |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Một truy vấn thành công với 0 hàng trả về danh sách rỗng từ `query_rows` và
`Maybe.None` từ `query_first`. Mỗi giao dịch giữ một lượt mượn pool cho đến
khi `commit()` hoặc `rollback()` tiêu thụ `SqliteTxScope<SqlitePool>` của
nó. Một cơ sở dữ liệu SQLite trong bộ nhớ vô danh thuộc về một kết nối. Một
pool có giới hạn tối đa là 1 sẽ bảo toàn các bảng của nó qua các lần giải
phóng khỏe mạnh. Việc loại bỏ kết nối đó khiến lần mượn tiếp theo mở ra một
cơ sở dữ liệu mới. [Kết nối SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Thao tác SQLite theo pool](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Một tay cầm quản trị có thể thu hẹp xuống quyền đọc/ghi/giao dịch hoặc chỉ
đọc. Nó cũng có thể ủy quyền tường minh cho COPY. Tay cầm `DbCopy` thu được
mang các quyền READ, WRITE và COPY. Nó có thể thu hẹp xuống `DbRead`. Một
tay cầm thông báo PostgreSQL mang READ và NOTIFY. Tạo một tay cầm từ pool
bằng `notify_database_from_pool`. Máy chủ cơ sở dữ liệu thực thi đặc quyền
của vai trò đã xác thực đối với văn bản SQL được gửi bởi một phương thức. [Tay cầm cơ sở dữ liệu](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Đánh dấu quyền năng](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Ảnh chụp danh mục {#catalog-snapshots}

PostgreSQL và MySQL công bố `introspect_schema(conn, schema)` trong mô-đun
`introspect` của từng bộ điều hợp. Kết quả là một
`core.database.common.schema.SchemaSnapshot`. Dùng `snapshot.table("", name)`
để tra cứu một bảng trong lược đồ mặc định đã chụp, hoặc truyền tường minh
tên lược đồ. `schema_diff.diff(before, after)` trả về danh sách thay đổi có
thứ tự và giữ cả hai ảnh chụp đầu vào khả dụng cho bên gọi.

Các khóa ngoại tổ hợp giữ từng cột cục bộ được ghép cặp với cột tham chiếu
tương ứng của nó. Bộ điều hợp PostgreSQL đọc các cặp đó theo thứ tự ràng
buộc, kể cả khi khóa ngoại nêu tên các cột tham chiếu theo thứ tự khác với
chỉ mục duy nhất (unique index).

SQLite công bố `introspect(&conn)` (mượn `&SqliteConnection`) trong `core.database.sqlite.introspect`.
Hàm này đọc phiên bản engine từ `sqlite_version()` và kiểm tra lớp lưu trữ
cùng vị trí của các trường danh mục. Phiên bản bị thiếu, hàng sai định dạng
hoặc bảng đã biết nhưng không có siêu dữ liệu cột sẽ trả về lỗi cơ sở dữ
liệu. Engine SQL thuần Verum hiện thiếu cơ chế sinh hàng cho các PRAGMA
danh mục, do đó chưa có ảnh chụp lược đồ SQLite trực tiếp đầy đủ.

### Các mục nhật ký di trú {#migration-journal-entries}

Giao thức độc lập nhà cung cấp `MigrationStore` trong
`core.database.common.migrations.store` nhận quyền sở hữu của `JournalEntry`
được truyền cho `upsert_entry(entry)` và `execute_step(sql, entry)`. Bộ
điều hợp có thể giữ lại hàng đó trong nhật ký sau khi lời gọi hoàn tất.
Câu lệnh truyền cho `execute_step` là một `&Text` dùng chung. Trình chạy
mượn nó từ kế hoạch di trú cho cả bước tiến lên và bước rollback.

Bộ điều hợp SQLite thuần Verum báo `migration_atomicity_unavailable` trước
khi chạy một bước có giao dịch vì các thay đổi lược đồ vẫn tồn tại sau
rollback. Khi `transactional` đặt là `false`, nó thực thi SQL rồi ghi mục
nhật ký. Lỗi SQL mang mã `migration_sql` và thông tin chẩn đoán SQLite bên
dưới.

### Bề mặt tương đương Postgres + MySQL {#postgres-mysql-parity-surface}

Các mẫu kiến trúc tương tự được mở rộng sang các backend còn lại:

| Quyền năng | SQLite | Postgres | MySQL |
|---|---|---|---|
| Giao dịch affine | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Hủy truy vấn | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / luồng sao chép | `(không có tương đương)` | `listen` / `notify` / `take_notifications` | Truyền phát binlog (`BinlogConfig`, `connect_binlog_async`) |
| Nạp hàng loạt | `(lô giao dịch)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Câu lệnh chuẩn bị sẵn | `prepare` | giao thức mở rộng | `prepare` / `execute_prepared` |
| Sao lưu trực tuyến | `backup_*` | `(pg_basebackup — phía máy chủ)` | `(mysqldump — phía máy chủ)` |
| Hook | commit / rollback / update | `(sao chép logic — máy chủ)` | `(binlog — máy chủ)` |
| Pragma định kiểu | `pragma_*` | `(không có tương đương)` | `(không có tương đương)` |
| I/O BLOB | `blob_*` | giá trị bytea (chưa có large object) | BLOB phía máy chủ |

### `SqliteApiDbError` — kiểu tổng gắn thẻ theo phong cách SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Hai kiểu lỗi khác nhau tồn tại dưới mô-đun này và sự khác biệt đó rất quan
trọng tại một biểu thức `match`. Kiểu này là của loom, nằm trong
`core.database.sqlite.native.l7_api`, và có tên là **`SqliteApiDbError`**.
Kiểu `DbError` LIÊN BỘ ĐIỀU HỢP (`core/database/common/error.vr`) là một
kiểu tổng hoàn toàn khác — `ConnectionFailed`, `QueryFailed`,
`DecodeFailed`, `EncodeFailed`, `TimedOut`, `Cancelled`,
`RefinementViolated`, `PoolFailure`, `AuthFailed`, `Adapter` — và đó là kiểu
mà bộ điều hợp Postgres hoặc MySQL phát ra.

Các bộ điều hợp có thể tạo `DbError.QueryFailed` với một `SqlState` từ
`SqlState.parse`, chấp nhận năm chữ cái ASCII viết hoa hoặc chữ số.
`state.code()` mượn văn bản đã xác thực. Đối với lỗi đặc thù nhà cung cấp,
`AdapterSpecific.new(adapter, code, message, retryable)` ghi nhận mã riêng
và thông điệp chẩn đoán của bộ điều hợp. Các hàm truy cập `code()` và
`message()` của nó mượn các giá trị đó. Thông điệp nhà cung cấp có thể chứa
chi tiết từ máy chủ.

Bộ điều hợp SQLite bảo toàn thông điệp gốc cho `IOERR` và `CANTOPEN`. Cả
hai đều tạo ra một `DbError.Adapter` không thể thử lại. Tranh chấp khóa
(`BUSY` hoặc `LOCKED`) cho phép thử lại. Câu lệnh bị ngắt tạo ra
`DbError.Cancelled`, và lỗi vi phạm ràng buộc mang SQLSTATE `23000`.

Các dịch vụ có thể dùng `DbError.is_retryable()` để quyết định thử lại và
`as_constraint_violation()` để lấy thông tin vi phạm ràng buộc có cấu
trúc. Đối tượng vi phạm trả về công bố `kind()` và `detected_at()`, cùng
với `column()` và `predicate()` tùy chọn. Một kiểu tinh chỉnh phía máy khách
cung cấp cột và vị từ của nó. Một vi phạm phía máy chủ suy ra loại của nó từ
SQLSTATE và có thể cung cấp tên ràng buộc trong dấu ngoặc kép ở
`predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // tranh chấp khóa; thử lại
    | DbLocked                     // khóa đang bị giao dịch khác giữ
    | DbOutOfMemory
    | DbReadonly                   // thử ghi trên kết nối chỉ đọc
    | DbInterrupted                // người dùng hủy
    | DbIoError(Text)              // lỗi VFS bên dưới
    | DbCorrupt(Text)              // sai checksum trang / định dạng
    | DbFull                       // đầy đĩa
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // vi phạm hợp đồng API (lỗi bên gọi)
    | DbAuthDenied
    | DbBindRange(Int)             // chỉ số tham số ngoài phạm vi
    | DbNotADatabase
    | DbCompileError(CompileError) // parser / resolver / planner
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // tính năng SQL chưa được hỗ trợ
```

Việc ánh xạ từ lỗi L6 sang `SqliteApiDbError` được thực hiện trong
`db_error_from_conn` — `ConnectionError.NotWritable` của L6 trở thành
`DbReadonly`, `NotAdmin` trở thành `DbAuthDenied`, v.v. Các lỗi thực thi
VDBE ở tầng thấp hơn được bọc dưới `DbStmtError`.

### Ánh xạ `DbError` sang phản hồi HTTP (Weft) {#dberror-into-response}

`core.database.common.into_response` triển khai `core.net.weft.error.IntoResponse` cho `DbError` để các trình xử lý HTTP trả về phản hồi nhất quán, an toàn để công khai mà không để lộ văn bản SQL thô, mã nhà cung cấp hay chi tiết nội bộ của máy chủ. Các vi phạm ràng buộc từ cả kiểu tinh chỉnh phía máy khách (`RefinementViolated`) lẫn mã SQLSTATE `22xxx`/`23xxx` từ máy chủ được ưu tiên hơn bảng phân loại chung:

| Phân loại `DbError` | Trạng thái HTTP | Nội dung phản hồi |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, `QueryFailed` / `Adapter` có thể thử lại) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, `QueryFailed` / `Adapter` không thể thử lại) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Tóm tắt `DbError.message()` an toàn để công khai |

Hãy mount `core.database.common.into_response.*` cùng với `core.net.weft.error.IntoResponse` khi chuyển đổi các giá trị `DbError` qua ranh giới `IntoResponse` tổng quát. [Cầu nối phản hồi HTTP](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — hệ thống tệp ảo {#l0-virtual-filesystem}

Giao thức `VfsProtocol` trừu tượng hóa lưu trữ; mã sản xuất và mã kiểm thử
giao tiếp đồng nhất với bề mặt này.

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

Mỗi nhà cung cấp khai báo kiểu liên kết `File` của mình. Các kiểu bản ghi
dùng chung `OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` và
`ShmLockFlags` công bố các trường của chúng để nhà cung cấp đọc yêu cầu và
báo cáo quyền năng. `VfsError` công bố `kind` và `message` để bên gọi xử lý
lỗi lưu trữ. `flags_default`, `flags_rwc`, `flags_ro`, `sync_default`,
`sync_full` và `device_flags_default` cung cấp các giá trị khởi đầu tương
ứng.

| Backend | Mục đích |
|---------|----------|
| `MemDbVfs` | Thuần trên bộ nhớ cho cơ sở dữ liệu `:memory:` và các lần chạy DST |
| `MockVfs` | Tiêm lỗi — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — để kiểm thử tính tất định |
| `PosixVfs` | Backend Linux / macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + khóa tư vấn POSIX |
| `Win32Vfs` | Backend Windows (`@cfg(target_os = "windows")` trong `l0_vfs/win32_vfs.vr`); VFS dùng tay cầm tệp Windows đồng bộ tái xuất `file_vfs.{FileVfs, DatabaseFile}` |

### Khóa SQLite năm trạng thái {#five-state-sqlite-locking}

Máy trạng thái khóa cấp tệp của SQLite được mô hình hóa tại
`core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (đọc)
    Shared --> Reserved: acquire_reserved (ý định ghi)
    Reserved --> Pending: acquire_pending (chờ độc quyền)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE` khớp với các
hằng số độ lệch byte trong đặc tả định dạng tệp SQLite để bố cục trên đĩa
tương thích khứ hồi với C-SQLite.

## L1 — pager (actor) {#l1-pager-actor}

Pager sở hữu bộ nhớ đệm trang và WAL / nhật ký khôi phục. Nó chạy như một
actor được giám sát — mọi thao tác đọc / ghi / `begin_tx` / `commit` đều đi
qua hộp thư định kiểu, nghĩa là:

- Các trình đọc đồng thời chia sẻ một ảnh chụp qua WAL mà không chặn lẫn
  nhau.
- Một yêu cầu sai định dạng không bao giờ làm panic actor — các kiểm tra bất
  biến chạy trước khi đột biến được commit.
- Quá trình checkpoint chạy trên actor anh em riêng; áp suất ngược (backpressure)
  truyền qua kích thước hộp thư của actor, không dùng mutex toàn cục.

## L2 — tầng bản ghi {#l2-record-layer}

Các bản ghi mã hóa varint với quy tắc ép kiểu "type affinity" của SQLite
(`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). Collation có thể cắm thêm
thông qua struct bản ghi `Collation` (`CollationKind`, `UserCollationFn` và
`CollationRegistry`); `BINARY`, `NOCASE` và `RTRIM` được tích hợp sẵn trong
cây mã nguồn.

## L4 — VDBE {#l4-vdbe}

VDBE là một máy ảo bytecode thanh ghi-SSA — cùng cỗ máy trừu tượng mà bản
triển khai C của SQLite sử dụng. Các chương trình được biên dịch bởi L5 chạy
trên L4 qua `PreparedStatement.step()`, trả về một trong các biến thể sau:

```verum
public type StepResult is
    | Done                              // câu lệnh hoàn tất
    | Row(reg_start: Int, n_cols: Int)  // vị trí bắt đầu hàng + số cột; gọi column(i) để đọc
    | Yield                             // nhường coroutine (CTE đệ quy, trigger)
    | ExecError(code: Int, msg: Text);  // mã lỗi SQLite mở rộng + thông điệp
```

Đường ống SSA tùy chọn nâng một chương trình thanh ghi bằng
`lift_vdbe_to_ssa(&program)`. Nó trả về `Result<SsaProgram, Text>`. Một
chương trình thành công có thể được tối ưu hóa hoặc truyền vào
`lower_ssa_to_vdbe`. Tại một nhánh hoặc vòng lặp, thao tác đọc thanh ghi
sử dụng giá trị từ cạnh thực sự đi vào khối. Thao tác đọc thanh ghi trước
lần ghi đầu tiên sử dụng giá trị ban đầu từ `VdbeState`. Các trạng thái mới
khởi tạo các thanh ghi thành SQL `NULL`, và `set_reg` có thể cung cấp đầu
vào tường minh trước khi thực thi. Quá trình nâng trả về lỗi kèm địa chỉ
lệnh khi gặp một thao tác chưa được hỗ trợ, chẳng hạn liên kết tham số theo
vị trí.

### Các hàm SQL dựng sẵn và siêu dữ liệu phân phối {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` tổ chức danh mục hàm SQL dựng sẵn của SQLite đằng sau một nguồn thẩm quyền mã dây duy nhất (`builtins.registry`) và bộ điều phối (`builtins.dispatch.eval_scalar`):

| Mô-đun | Phạm vi bao phủ |
| --- | --- |
| `builtins.registry` | Song ánh mã dây `ScalarKind` (`kind_code` / `kind_from_code`), các bí danh `kind_from_name` không phân biệt hoa thường (`substring`, `power`, `ceiling`), kiểm tra số lượng đối số `Arity` và phân loại `AggregateKind` |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` định tuyến các opcode `ScalarFn` của VDBE qua các họ chuỗi, số học, toán học, siêu dữ liệu và ngày giờ (bao gồm phép đảo `KNotLike` và lỗi tràn `Int64.MIN` của `KAbs`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, `substr` đánh chỉ số từ 1, `trim`/`ltrim`/`rtrim` 1 và 2 đối số, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (kèm `ESCAPE`), `glob` và `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, hàm vô hướng `min_var`/`max_var`, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` và `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Các hàm toán học IEEE dựng sẵn (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, lượng giác, lượng giác ngược, hyperbolic, `degrees`/`radians`) với ngữ nghĩa trả về `RNull` khi gặp lỗi miền xác định |
| `builtins.aggregate_fns` & `builtins.window_fns` | Bộ tích lũy có trạng thái cho `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG` và các hàm cửa sổ theo khung (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` & `builtins.meta_fns` | Chuyển đổi lịch Gregory đón trước (`Calendar`)/Julius, phân tích ISO-8601, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, bộ điều chỉnh ngày giờ, `typeof_value`, chuỗi phiên bản và các bộ đếm DML `MetaCtx` |
| `builtins.json_fns` & `builtins.json_path` | Phân tích/xác thực/trích xuất JSON1 (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), văn phạm đường dẫn (`parse_path`), các hàm biến đổi thuần (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) và `apply_patch` theo RFC 7396 |

Siêu dữ liệu bản dựng anh em nằm dưới `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, `feature_enabled`/`feature_lookup` không phân biệt hoa thường, với `ENABLE_LOAD_EXTENSION` tắt theo mặc định) và `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — giao diện trước SQL {#l5-sql-frontend}

Đường ống kinh điển: lexer → parser → AST → resolver (gắn tên + type
affinity) → planner (mô hình chi phí không gian tìm kiếm) → codegen
(bytecode VDBE). Bề mặt SQL được hỗ trợ:

| Danh mục | Bề mặt |
|----------|--------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (join, truy vấn con, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Biểu thức | số học, so sánh, `IS NULL`, `IN (…)`, `CASE … WHEN`, các hàm vô hướng dựng sẵn |

Trình phân tích cú pháp SQL thuần Verum chấp nhận `ON CONFLICT … DO NOTHING`
và `ON CONFLICT … DO UPDATE SET …` trong `INSERT`. Nó bảo toàn thứ tự các
mệnh đề xung đột, vị từ `WHERE` của chúng và các biểu thức như
`excluded.name`. Việc thực thi bất kỳ dạng nào trong hai dạng trên qua cơ sở
dữ liệu thuần Verum sẽ trả về lỗi lập kế hoạch trước khi bất kỳ hàng nào bị
thay đổi.

Các tính năng SQL mở rộng (CTE đệ quy, `WITHIN GROUP`, `OVER (…)`, FTS,
RTree) được công bố qua các catalogue của `core.database.sqlite.native` —
engine nhận diện dạng từ khóa và trả về thông tin chẩn đoán *tính năng chưa
hỗ trợ* có cấu trúc để bên gọi có thể phát hiện và chuyển hướng dự phòng thay
vì gặp sự cố giữa chừng khi truy vấn.

## L6 — phiên làm việc {#l6-session}

`SqliteNativeConnection` nắm giữ:

- `SqliteFile` đang mở (qua L0)
- tay cầm pager (tham chiếu actor)
- một `SchemaCache` — danh mục bảng / chỉ mục / trigger trong bộ nhớ, được
  cập nhật bởi DDL
- trạng thái giao dịch (`TxState` theo dõi `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` mượn chuỗi SQL gốc từ chương trình đã biên
dịch. Nó giữ nguyên khoảng trắng và chú thích qua các lần đặt lại câu lệnh.
SQLite phân giải từng tên bảng dựa trên danh mục của kết nối khi chuẩn bị
một câu lệnh. Các thao tác đọc, chèn, cập nhật và xóa định địa chỉ tới các
hàng của bảng đó. Một truy vấn phức hợp có thể đọc nhiều bảng trên cùng một
kết nối. Mỗi câu lệnh đã chuẩn bị đọc một ảnh chụp các hàng trong bộ nhớ cho
các gốc bảng của nó. Đóng hoặc mở lại một con trỏ vẫn bảo toàn các thay đổi
của câu lệnh. Sau khi một trình ghi thủ công đạt tới `StepResult.Done`,
truyền câu lệnh cho `Database.flush_statement`. Hàm trả lại câu lệnh khi
thành công. Một câu lệnh thất bại giữ nguyên các hàng của kết nối. Nếu một
câu lệnh khác đã thay đổi cùng gốc bảng, hãy chuẩn bị lại trình ghi từ các
hàng mới nhất.

API giao dịch của kết nối khôi phục các hàng trong bộ nhớ khi rollback và
giữ lại chúng khi commit. Con trỏ trong bộ nhớ định danh hàng của bảng theo
vị trí của nó. Xóa một hàng đứng trước có thể làm thay đổi ROWID được báo
cáo của hàng đó.

### Nhà cung cấp bảng ảo {#virtual-table-providers}

Một nhà cung cấp triển khai `VirtualTable` từ
`core.database.sqlite.native.vtabs.protocol`. Các phương thức `create` và
`connect` của nó trả về một `VtabSchema` mô tả các cột, affinity của chúng
và những cột nào được ẩn. Trong `best_index`, nhà cung cấp đọc các ràng
buộc và thứ tự yêu cầu từ `IndexInfo` (sử dụng các hàm trợ giúp từ
`vtabs.index_info`: `add_constraint`, `add_order_by`, `use_constraint`,
`op_name` và `count_usable`). Đối với mỗi ràng buộc chấp nhận, nó đặt mục
`constraint_usage` tương ứng. Giá trị `arg_slot` dương gán một đối số đánh
số từ 1 cho phương thức `filter` của con trỏ. Giá trị 0 giữ nguyên ràng buộc
ở trạng thái chưa dùng. Chỉ đặt `omit` khi bản thân con trỏ tự thực thi
ràng buộc đó.

`vtabs.registry` duy trì các liên kết mô-đun theo từng kết nối
(`registry_with_builtins` đăng ký sẵn `dbstat`, `generate_series`,
`pragma_table_info`, `pragma_index_list`, `pragma_index_info`,
`pragma_foreign_key_list`, `json_each` và `json_tree`, đồng thời hỗ trợ
`find` không phân biệt hoa thường cùng `register` của người dùng). Các
triển khai bảng ảo dựng sẵn nằm dưới `core.database.sqlite.native.vtabs`:
`generate_series` (dãy số nguyên tăng dần/giảm dần với các cột ẩn
`start`/`stop`/`step`), `csv` (`parse_row_at`/`parse_all` theo RFC-4180,
`options_tsv`, `infer_schema` nhận biết dòng tiêu đề và `CsvCursor`),
`dbstat` (lược đồ và con trỏ thống kê theo từng trang), `json_each` (con
trỏ con trực tiếp `json_each` và con trỏ đệ quy `json_tree`),
`pragma_table` (các trình bao bọc lược đồ/con trỏ cho các PRAGMA tự khảo
sát), `rtree` (chỉ mục không gian N chiều trong bộ nhớ), và `fts5` (tìm
kiếm toàn văn theo chỉ mục đảo đa phân đoạn với các bộ tách token `simple`,
`porter`, `unicode61` và `trigram`, nén theo mức qua `merger`, đánh giá
truy vấn `MATCH` kèm xếp hạng BM25, thu hồi DML bằng tombstone, cùng các
hàm trợ giúp `highlight`/`snippet`/`bm25_for_row`).

### Các hệ thống con thời gian chạy, bảo trì và xác minh của Loom {#loom-subsystems}

Các hệ thống con thuần Verum độc lập bổ sung dưới `core.database.sqlite.native` bao phủ việc lập kế hoạch truy vấn, khung nhìn (view), thống kê, trigger, sao lưu trực tuyến, kiểm tra tính toàn vẹn, dọn trống (vacuum), điều phối hook, mô phỏng tất định và kiểm thử vi phân:

| Hệ thống con | Mô-đun | Bề mặt |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | Các mô hình chi phí `AccessMethod` (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, các tổ hợp tử độ chọn lọc `PredicateKind`, sắp xếp thứ tự nối `greedy`/`dp_choose`, và `ExplainBuilder` |
| **`views`** | `spec`, `store` | Siêu dữ liệu `ViewDef` (phạm vi tạm/lược đồ và bậc bí danh cột tường minh) và đăng ký `ViewStore` theo từng kết nối (`add` có xử lý `IF NOT EXISTS`, `lookup`, `names` và `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | Các bảng tiền tố trùng lặp `sqlite_stat1` (`Stat1Row`, `Stat1Table`), biểu đồ tần suất mẫu tích lũy `sqlite_stat4` (`Stat4Histogram`), máy trạng thái `AnalyzeEngine` đa bảng, và ước lượng độ chọn lọc `PredicateShape` (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (bao gồm bộ lọc cột `UPDATE OF`), tra cứu và gỡ bỏ trên `TriggerStore`, xác thực `OLD`/`NEW` của `RowBinding`, các hành động xung đột `RAISE(...)`, và bộ bảo vệ độ sâu đệ quy |
| **`backup`** | `state`, `policy`, `progress` | Máy trạng thái pha `BackupEngineHandle` (`Initialised` → `Streaming` → `Done`/`Failed`) kèm quay lui đọc lại (reread rollback), các hiện thực `ThrottlePolicy` (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`), và các ảnh chụp ETA cùng `render` một dòng của `ProgressTracker` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Phân loại `IntegrityError` gồm mười lăm biến thể chia vào năm nhóm `ErrorClass`, lọc theo `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), thống kê `IntegrityReport`, và thực thi theo pha của `IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Ma trận phân quyền `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), cắt tỉa danh sách trống kiểu LIFO với `IncrementalSession`, ánh xạ lại con trỏ trang của `Relocator`, và máy pha `Engine` cho VACUUM toàn phần |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), đăng ký tay cầm hoán đổi khe của `HooksEngine` trên sáu loại hook, và điều phối định kiểu `HookCallbacks` trên toàn bộ tám khe hook |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | `DstSeed` xoshiro256** có thể tái lập, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (ưu tiên `FaultPowerLoss`), `DstGenerator`, `Oracle` kiểm chứng tính bền vững/nguyên tử, `DstHarness`, và `bridge.drive` độc lập lưu trữ (hoạt động ở chế độ phát lại thực thi trong khi tiêm lỗi VFS cấp pager vẫn đang được hoàn thiện) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | Định nghĩa thiết lập/chế độ của `DifferentialCase`, ảnh chụp hàng và hiệu ứng phụ `RunResult`, `compare` bốn chế độ (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`), và bản tóm tắt sai lệch của `DifferentialOracle` |
| **`auth`** | `action`, `decision`, `dispatch` | Định dạng `AuthAction` và các vị từ DML/DDL/meta/đọc, thứ tự ưu tiên `AuthDecision` (`Deny > Ignore > Allow`), và `Authorizer` với các hook dựng sẵn `AllowAll`/`AuthReadOnly` |
| **`bind`** | `error`, `param`, `index`, `bindset` | Các mã SQLite của `BindError`, `TypedParam` gồm sáu biến thể (bao gồm `TpZeroBlob`), khử trùng lặp khe `ParamIndex` theo năm dạng, và thực thi ràng buộc/đặt lại/xóa trên `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | Kết xuất hằng SQL `ExportValue` và cầu nối L6 `from_sql_value`, `dump_schema` theo thứ tự phụ thuộc, các bộ phát hàng `DfInsert`/`DfCsv`/`DfJsonl`, và `RestoreEngine` nhận biết dấu nháy/chú thích |
| **`uri`** | `decode`, `params`, `parser` | `percent_decode` theo RFC 3986, hợp nhất túi tham số truy vấn `UriOpenMode`/`CacheMode`/`UriParams`, và phân tích cú pháp URI `file:` |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | Các hằng số SQLite `TextEncoding`, dò BOM UTF-8/UTF-16LE/UTF-16BE, và quy tắc phỏng đoán mã hóa bằng byte null khi không có BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | `DatetimeInstant` độ chính xác mili giây, chuyển đổi ngày Julian Fliegel–Van Flandern, phân tích cú pháp/kết xuất ISO-8601, 14 bộ điều chỉnh ngày của SQLite, và định dạng `strftime` |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | Rừng cây `QueryPlanTree`, bảng opcode `VdbeExplainTable`, và các bộ kết xuất tương thích CLI `format_query_plan`/`format_vdbe` |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Bảy ngưỡng giới hạn `LimitDimension`, các chính sách `Permissive`/`SoftWarn`/`Strict`, `BreachJournal`, và kiểm tra hạn mức `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Thoát ký tự hằng SQL, mở rộng chỗ giữ vị trí/đánh số `?` (`sqlite3_expanded_sql`), và chuẩn hóa truy vấn cho bộ đệm kế hoạch (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag`, và theo dõi `TxnEngine` theo từng lược đồ trên các cơ sở dữ liệu được đính kèm |
| **`column`** | `spec`, `value`, `coerce`, `row` | Siêu dữ liệu `ColumnSpec`/`ColumnSpecList`, `ColumnValue` năm lớp, các phép ép kiểu `to_int64`/`to_double`/`to_text`/`to_blob` của SQLite, và các bộ truy cập `ResultRow` |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Sáu biến thể `JournalMode` (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), các vị từ an toàn sự cố và đồng thời, cùng sắp xếp chuỗi bước `TransitionPlan` |
| **`lockfile`** | `region`, `state`, `transition` | Các hằng số khóa vùng byte 1 GiB của SQLite (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), hệ phân cấp `LockState` năm trạng thái, và suy dẫn tính hợp lệ/thao tác `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | Ánh xạ `SqliteLogLevel` (`notice`/`warning`/`error`), bộ lọc ngưỡng `LogSink`, và điều phối bộ đệm vòng có giới hạn `LogEngine` (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Bộ quét độ hoàn chỉnh câu lệnh SQL `sqlite3_complete_bytes` nhận biết dấu nháy, chú thích và độ sâu `CREATE TRIGGER ... BEGIN ... END;` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), bộ phát hiện chu trình DST `WaitForGraph`, `DbConnectionPool` LIFO có dấu ấn ABA, `SnapshotTable` cho WAL, và các thẻ đánh dấu `ThreadSafetyMode` |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | `NodeStatTable` theo từng nút kế hoạch, `OpStatTable` theo từng opcode, ngăn xếp thực thi `ProfileSession`, và bộ kết xuất văn bản `EXPLAIN ANALYZE` |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Bộ sinh `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`), và `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | `StatusCounter`/`CounterPair` theo ngưỡng đỉnh (high-water) và đo từ xa C-API của SQLite (`DbStatus`, `ProcessStatus`, `StmtStatus`) kèm `read_and_reset` cô lập |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | Các hàng mức sử dụng trang B-tree (`DbStatTable`), tập lược đồ `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list`, và `generate_series` dạng luồng (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | Hình học `BoundingBox` N chiều, các MBB bao phủ của `RNode` lá/nội bộ, `quadratic_split` của Guttman, chèn/tìm kiếm/xóa `RTree`, và các chế độ `RangeQuery` |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Các mã `DistinctHint` cho bảng ảo, bộ lặp `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`, `OnConflictAction`, và `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | Hệ phân loại opcode `SQLITE_CONFIG_*` và `SQLITE_DBCONFIG_*`, các phép ép kiểu định kiểu `ConfigValue`, và các cổng pha trước khởi tạo/đang chạy/tắt của `ConfigEngine` |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode` (`ro`/`rw`), các mã `BlobError`, theo dõi cận/mở lại của `BlobHandle`, và xác thực đọc/ghi của `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Suy dẫn ký hiệu mặc định `sqlite3_<stem>_init`, các công tắc `LoadExtPolicy` độc lập ở mức C/mức SQL, `AutoExtensionRegistry`, và `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Các giai đoạn `RbuStage` của Cập nhật hàng loạt có thể tiếp tục (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), bộ đếm `BpProgress` đơn điệu, kết quả, và tay cầm `Rbu` |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | Các tùy chọn `SQLITE_RECOVER_*` (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), bộ đếm `RecoveryStats`, kết quả, và tay cầm `Recover` kiểu URI/callback |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | Tuần tự hóa `WalIndexHeader` hai bản sao 48 byte, bảng ánh xạ trang sang khung `HashGroup` 8192 khe, theo dõi mốc đáy (low-water) `ReaderMarks` 5 khe, và `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | Các bộ đột biến ngữ pháp SQL, byte định dạng tệp và khung WAL (`Mutator`), `Corpus` có lão hóa, và `CrashBucket` khử trùng lặp theo chữ ký |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Bảng tên/mã dây VDBE `OpcodeKind` đóng băng, bố cục khe `OperandShape`, `Effects` thuần khiết/DML/đưa lên (hoist), và ánh xạ `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | Các mã SQLite C-API `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`), và `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Các vectơ tham chiếu định dạng dây chuẩn cho varint 1–9 byte, kiểu tuần tự bản ghi, tổng kiểm tra chạy của WAL, và các ô lá/nội bộ của B-tree |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | Các đơn vị khung cửa sổ SQL (`ROWS`/`RANGE`/`GROUPS`), cận khung, chính sách `EXCLUDE`, kiểm tra hợp lệ `is_well_formed`, và các vị từ đường nhanh toàn phân vùng |
| **`errors`** | `code`, `message`, `engine` | Đóng gói mã chính và `ExtendedCode` 32-bit (`ExtIoErrRead`/`Write`), độ lệch phân tích cú pháp/errno hệ thống của `SqlErrorMessage`, và các hàm truy cập `sqlite3_err*` |
| **`changes`** | `counter`, `engine`, `snapshot` | `ChangeCounter` theo từng kết nối (hàng trực tiếp + phụ trợ, `last_insert_rowid`), các lớp bọc `sqlite3_changes*` 32/64-bit, và sai khác `ChangeSnapshot` |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, lịch lùi lũy tiến của SQLite (`sleep_ns_for_attempt`), và thay thế trình xử lý một khe `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`), và ngữ nghĩa `SQLITE_BUSY` so với rút cạn `close_v2` của `CloseEngine` |
| **`deserialize`** | `flags`, `image`, `engine` | `FlagSet` cho `SQLITE_DESERIALIZE_*`, `DbImage` phân trang đánh số từ 1, `SerializeEngine` đệm số 0, và thứ tự ưu tiên xác thực/chỉ đọc của `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | Giới hạn heap mềm/cứng của `MemoryCounter`, các lớp bọc đặt lại `sqlite3_memory_used`/`highwater`, và theo dõi hạn mức giải phóng `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Tính tỉ lệ trang trống `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`), và lời gọi hàm gọi lại của `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Theo dõi tiến độ số trang của `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`), và `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Các thẻ con trỏ SQLite quen thuộc (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer`, và `BindPointerEngine` kiểm soát theo thẻ đánh số từ 1 |
| **`changegroup`** | `group`, `ingest`, `outcome` | Theo dõi bảng/kích thước nhận biết lược đồ của `Changegroup`, `IngestKind` (`IkBuffered`/`IkIterator`), và `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Các vị từ bảng cột `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags`, và `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Bộ kích hoạt ngưỡng trang `AutoCheckpoint` (mặc định 1000 trang), tính khung còn lại `CheckpointProgress`, và `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Các khe tay cầm theo từng đối số `AuxRegistry`, các biến thể `FnResult`, và `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | Bộ mô tả UTF-8/UTF-16/lười `CollationSpec`, `NeededHook`/`NeededOutcome`, và kiểm tra bảng mã `validate` |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec`, và kiểm tra `validate_n_arg` (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), siêu dữ liệu cột/đệ quy `CteDefinition`, và tra cứu/kiểm tra trùng lặp `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), các bản ghi định kiểu `ExecRow`/`ExecColumn`, và `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | Các mã/khả năng ghi `FileCtrlOp` (`SQLITE_FCNTL_*`), `FileCtrlRequest`, và lan truyền theo chuỗi VFS của `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Suy dẫn tệp phụ (sidecar) của `FilenameHandle` (`-journal`, `-wal`, `-mj`), `UriParameters` có thứ tự, và các bộ truy cập `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Quy tắc bảo toàn ràng buộc của `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) và gom gọn lỗi bước cuối dính (sticky-last-step) của `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | Các giá trị canh gác NULL của `OpaqueHandle` và `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) kèm bảo toàn tay cầm khi gặp OOM theo giới hạn cứng |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), dung lượng trang gốc (trunk) với phần đầu 8 byte / khe 4 byte (`max_leaves_in_trunk`), và hình học `TrunkHeader` |
| **`fts5_api`** | `api`, `registration` | Cổng kiểm soát phiên bản vtable `Fts5Api` (`iVersion >= 3` cho tokenizer v2) và bảng đăng ký tokenizer/hàm phụ trợ `Fts5Registry` có kiểm tra trùng lặp |
| **`fts5_ranking_api`** | `params`, `score` | Xác thực `Bm25Params` (`k1=1.2`, `b=0.75`) và chấm điểm BM25 qua `idf_rank`, `term_score`, `accumulate` cùng cực tính đảo ngược `sqlite_polarity` |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Các cổng bảo toàn/đổi thứ tự `JoinKind`, bộ dựng ON/NATURAL `JoinAliasPair`, và `JoinStrategy` (`JsLeftThenRightFillup` cho FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (`VIRTUAL` mặc định so với `STORED` tiêu thụ đĩa) và điều kiện đủ cho ràng buộc của `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Lưu trữ tiêu đề/hàng `ResultMatrix` (các ô trải phẳng `(nRow + 1) * nColumn`) và xác thực bậc (arity) của `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | Phân loại `ExprRefKind` và `HavingClauseVerdict` (`classify`) từ chối các cột trần và mệnh đề HAVING phi tổng hợp thiếu GROUP BY |
| **`hot_journal_detector`** | `signal`, `verdict` | Các thăm dò `HotJournalSignal` và quyết định phát lại `HotJournalVerdict` năm trạng thái (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) |
| **`identifier_quote_api`** | `style`, `classify` | Quy tắc thoát ký tự `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), `classify` dấu phân giới, và ngữ pháp định danh `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | Phân giải ASC/DESC cho `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`), `compare_null_vs_val`, và các bộ dựng sắp xếp/bộ đối chiếu `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), độ bao phủ/định dạng `IndexDescriptor`, và xếp hạng bộ lập kế hoạch `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) và khởi động hệ thống con lũy đẳng `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Các mặc định `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) và kiểm tra tràn `Int64` chính xác cho `add`/`sub`/`mul`/`div`/`neg` (bao gồm `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Tám biến thể mức độ nghiêm trọng cấu trúc/logic `FindingKind` và tích lũy dòng `PRAGMA integrity_check` của `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Máy trạng thái `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted`, và `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | `Deadline` nano giây đơn điệu (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) và bộ điều khiển nhịp `DeadlineEngine` kích hoạt một lần |
| **`io_methods`** | `method_set`, `version` | Tập năng lực `sqlite3_io_methods` v1/v2/v3 (`supports_wal`, `supports_mmap`) và xác thực tính nhất quán của `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), chốt bảo vệ trạng thái kết thúc `StmtCursor`, và bộ điều khiển `step_once`/`collect_all` |
| **`journal_header_api`** | `constants`, `header` | Chuỗi ma thuật tiêu đề nhật ký rollback 28 byte (`0xD9D505F920A163D7`), xác thực kích thước cung từ/trang là lũy thừa của hai, và giá trị canh gác độ dài chưa biết `0xFFFFFFFF` |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Năm lớp độ thuần/đầu ra `JsonFnKind` và sổ đăng ký `FnEntry` 16 hàm JSON1 của SQLite có kiểm tra bậc cố định/biến đổi |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` so với `json_tree` đệ quy), vị từ vùng chứa/vô hướng `JsonTypeName`, và siêu dữ liệu `WalkRow` 8 cột |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`) cùng tính đúng dạng, phát hiện ký tự đại diện và cổng đường dẫn cụ thể của `JsonPath` |
| **`json_subtype`** | `tag`, `dispatch` | Thẻ kiểu con `'J'` (`0x4A`), nibble 4-bit `JsonbKind` (`0x0..0xF`), và quy tắc lan truyền/loại bỏ kiểu con của `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | Phân loại nibble `JsonbElementType` 13 biến thể và bộ mã hóa/giải mã `Header` JSONB 1 byte nội tuyến / 1-2-4-8 byte mở rộng có kiểm tra tải trọng rỗng |
| **`keyword_api`** | `table`, `engine` | Bảng từ khóa SQLite chữ hoa ổn định (`keywords`, `keyword_count`) và `sqlite3_keyword_check` giới hạn độ dài không phân biệt hoa thường |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), khả năng sử dụng theo vị trí ngữ pháp, và `find` không phân biệt hoa thường |
| **`limits_api`** | `category`, `budget` | Toàn bộ 12 danh mục `SQLITE_LIMIT_*`, giới hạn cứng `default_hard_max`, và ngữ nghĩa truy vấn/hạ thấp/kẹp của `LimitBudget.sqlite3_limit` theo từng kết nối |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (mặc định 120 KB, chế độ hai kích thước, kiểm tra độ vừa khe) và theo dõi tỷ lệ trúng, cạn kiệt và đỉnh của `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Lịch trình kiểm thử ENOMEM tất định (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) và bộ đếm lỗi `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Chỉ mục `MetaSlot` trong tiêu đề cơ sở dữ liệu (`0..7`, `15`), kiểm tra định dạng lược đồ `WITHOUT ROWID`, và vị từ `SchemaRow` / chỉ mục tự động của `sqlite_schema` |
| **`math_fn_package`** | `kind`, `registry` | Bảy nhóm hàm toán học SQLite (`MathKind`) và sổ đăng ký `MathEntry` 30 mục kèm tra cứu bậc biến đổi của `log` |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Kiểm tra khả năng vận hành của `sqlite3_mem_methods` (`is_viable`/`missing_methods`), thống kê `MemMethodStats`, và `default_roundup` 8 byte |
| **`memdb_vfs_api`** | `policy`, `uri` | Giới hạn kích thước tối đa/bất biến `MemdbPolicy` (`fits`, `set_max_bytes`) và phân tích chế độ bộ nhớ đệm URI `:memory:` / `file:/memdb` của `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Kẹp mức trần `SQLITE_MAX_MMAP_SIZE` của `MmapPolicy` và hình học bao hàm/chồng lấn độ lệch/dải vùng của `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Mười một mã SQLite `MutexClass`, quy tắc quyền sở hữu nhanh so với đệ quy của `MutexState`, và `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) và kiểm tra gỡ lỗi `sqlite3_mutex_held` / `sqlite3_mutex_notheld` của `MutexAssertEngine` so với thao tác rỗng ở bản phát hành |
| **`next_stmt`** | `stmt_list`, `engine` | Sổ đăng ký câu lệnh đang sống `StmtList` theo thứ tự chèn và duyệt câu lệnh kết nối `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Bảy biến thể `Reason` rào chắn sắp xếp lại (`CROSS JOIN`, phép nối ngoài, CTE vật chất hóa) và lưới bitmap `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Xác thực `OpenV2Flags` `SQLITE_OPEN_*`, phân giải `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`), và các kết quả `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) và theo dõi lệnh gọi lũy đẳng `sqlite3_os_init` / `sqlite3_os_end` của `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | Hình học tiêu đề trang tràn 4 byte (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) và số trang `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | Căn chỉnh `round_up` 8 byte `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) và các vị từ cấp phát/khe phụ của `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Bảy bất biến khóa/đọc/ghi `PagerState` và các chuyển trạng thái `step` của `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Siêu dữ liệu vị từ/bậc `PartialIndexSpec` và phân loại ba giá trị `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Cờ ghim/bẩn/có thể loại bỏ của `PageSlot`, loại bỏ/cắt ngắn `PCache` kiểu LRU, và mặt tiền `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` |
| **`pcache_dirty_list`** | `state`, `list` | `DirtyState` bốn trạng thái (`clean`/`dirty`/`writing`/`pinned`) và `touch`, `first_evictable`, cùng bộ đếm xả đĩa của `DirtyList` kiểu MRU/LRU |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), khả năng vận hành `PcacheMethodSet` của `sqlite3_pcache_methods2`, và `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Năm lớp khả biến `PragmaCategory` và bảng PRAGMA SQLite chuẩn tắc (`all_pragmas`, `find` không phân biệt hoa thường) |
| **`prefix_like_opt`** | `pattern`, `range` | Trích xuất tiền tố hằng cho `LIKE`/`GLOB` (`extract_prefix`, `is_pure_literal`) và cận bộ lập kế hoạch `PrefixRange` nửa mở `[lo, hi)` |
| **`prepare`** | `flags`, `request`, `result` | Các cờ v3 `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), yêu cầu `PrepareApiVersion`, và các hàm trợ giúp trạng thái `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), theo dõi rowid/cột `PreupdateContext`, và bộ bảo vệ truy cập `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | Đặc tả chuyển đổi `printf` của SQLite (`%q`/`%Q`/`%w`/`%z`), định dạng `PrintfBuilder` có giới hạn, và các bộ đếm `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Khởi tạo `PrngSeed`, bộ sinh dòng khóa `Arc4State` tất định, và rút byte/int64 của `PrngEngine` kèm `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | Khoảng N-thao tác `ProgressHandler`, quyết định ngắt `ProgressTick`, và hạch toán hàm gọi lại mã lệnh VM `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Các loại truy vấn con/khung nhìn `PushdownTarget` và quy tắc bộ lập kế hoạch `PushdownEligibility` chặn `LIMIT`, hàm cửa sổ hoặc `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | Danh mục `FlatteningRule` gồm 21 quy tắc và tiền điều kiện `FlattenContext` kiểm soát việc làm phẳng truy vấn con vào truy vấn ngoài |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) và quyết định nhấc biểu thức bất biến vòng lặp `HoistPlan` |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (kiểm tra thao tác rỗng `zero`/`negative`/`positive`) và hạch toán gieo lại mầm/điền đầy `drive` của `RandomnessEngine` |
| **`rebaser`** | `config`, `handle`, `outcome` | Cấu hình tải trọng changegroup `PriorRebase`, vòng đời configure/note/release của `Rebaser`, và các mã trạng thái `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | Thuộc tính `TraversalMode` BFS/DFS và hạch toán đưa vào/lấy ra/xem trước/mức đỉnh `WorkQueue` cho các CTE đệ quy |
| **`release_memory_global`** | `request`, `engine` | Kiểm tra ngân sách byte `ReleaseRequest` và hạch toán pool có thể thu hồi `sqlite3_release_memory` của `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), các dạng tải trọng vô hướng/blob/zeroblob `ResultPayload`, và các khe kiểu con/ghi đè `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | Các phép chiếu `*`/cột/rowid/biểu thức `ReturningSpec`, các ô `ReturningRow`, và phát dòng có kiểm tra bậc của `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Khớp bậc vô hướng/bộ giá trị `RowShape`, phép toán so sánh an toàn null/thứ tự `CmpOp`, và logic ba giá trị `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Khả năng của `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) và chính sách cấp phát đơn điệu/quét lại `scheme_for` |
| **`rtree_geom`** | `verdict`, `registration` | Vị từ cắt tỉa `RtreeVerdict` (`outside`/`partial`/`inside`) và hàm gọi lại `GeomRegistry` khử trùng lặp theo `(name, kind)` |
| **`rtree_index_info`** | `bbox`, `node` | Hình học tính hợp lệ/giao nhau/phạm vi của `RtreeBBox` N chiều và ngưỡng trang phân nhánh/thiếu tải/quá tải nút R-tree |
| **`savepoint_ops_api`** | `op`, `stack` | Vị từ `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) và ngữ nghĩa tháo cuộn lồng nhau của `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | Phân loại trường `SQLITE_SCANSTAT_*`, khớp hình dạng `FetchRequest`/`ScanValue`, và đặt lại bộ đếm `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Quy tắc khóa/chuyển pha `Phase` bảy pha (`init`..`done`/`failed`) và theo dõi tiến độ dòng/chỉ mục `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), các ID ứng dụng đã biết, và `VersionEngine` chỉ đọc/có thể ghi |
| **`session_api`** | `handle`, `op`, `outcome` | Gắn bảng của `SessionHandle`, 12 bộ sinh/biến đổi `SessionOp`, và các hàm trợ giúp trạng thái `SessionOutcome` chuẩn hóa |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), điều kiện đủ của bảng rowid/ảo, và quy tắc ghi nhận `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Quy ước đặt tên bảng bóng FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) và R-tree (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Tháo dỡ năm hệ thống con theo `init_order`/`shutdown_order`, theo dõi `ShutdownPhase`, và các bước vi mô của `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | Chuyển đổi thao tác rỗng/nano giây của `SleepRequest` và hạch toán kẹp ngưỡng dưới `sqlite3_sleep` của `SleepEngine` |
| **`snapshot_api`** | `handle`, `op`, `result` | Sắp thứ tự/giải phóng `SnapshotHandle` theo mốc WAL, 6 vị từ `SnapshotOp`, và các mã `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | So sánh `SnapshotIsolationHandle` theo thế hệ/cookie WAL và các quy tắc `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Theo dõi ngưỡng đỉnh `SoftHeapLimit`, sự kiện `PressureCallback`, và thu hồi/chấp nhận giới hạn cứng của `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | `SorterState` bốn trạng thái, bộ mô tả tràn đĩa `PmaRun`, và trình điều khiển tự tràn/trộn/xả của `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Logic ngưỡng `CompressionDecision` (`too-small`/`store`/`compress`) và các hàm trợ giúp tệp/thư mục/tỉ lệ của `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Quy tắc `CallbackSlot` thường so với cửa sổ (`xStep`/`xFinal`/`xValue`/`xInverse`) và hạch toán cửa sổ đang hoạt động `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `StmtCounters` của `SQLITE_STMTSTATUS_*`, các cờ `busy`/`readonly`/`explain`, và `SqlView` cho SQL gốc/đã mở rộng/đã chuẩn hóa |
| **`stmt_param_mapping`** | `form`, `mapping` | Phân loại `StmtParamForm` (`?`/`?NNN`/`:name`/`@name`/`$name`) và cấp phát/phân giải khe `Mapping` đánh số từ 1 |
| **`strcmp_api`** | `compare`, `glob`, `like` | `sqlite3_stricmp` lặp, `sqlite3_strnicmp` có giới hạn, `sqlite3_strglob` phân biệt hoa thường, và `sqlite3_strlike` có ký tự thoát |
| **`subjournal_api`** | `mark`, `record` | Điểm hoàn tác/cắt ngắn savepoint `SubjMark` cùng độ dài trên đĩa (`4 + page_size`) và độ lệch byte của `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Siêu dữ liệu `SubProgram` cho trigger/CTE, giới hạn độ sâu/chu trình `RecursionGuard`, và vô hiệu hóa bảng `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | Tính nhất quán `ColumnInfo` cùng quy tắc `affinity_hint` của SQLite và các lớp bọc tra cứu `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Bộ bảo vệ đóng băng trước khởi tạo `PathSlot` và `TempPathEngine` khe kép (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Các vị từ an toàn vận hành cho 29 biến thể `TestCtrlOp` (`SQLITE_TESTCTRL_*`) và theo dõi lệnh gọi `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | `CoverageReport` theo phân tầng, các chế độ so sánh `DiffResult`, `StepClock`/`DstLedger`, bộ fuzz `PropertyMutator`, và các vector byte |
| **`threadsafe`** | `mode`, `engine` | Bộ mã hóa `TsMode` (`single-thread`/`multi-thread`/`serialized`) và chính sách `ThreadsafeEngine` chỉ cho phép hạ mức |
| **`token_kind_api`** | `kind`, `properties` | Phân loại `TokenClass` SQL 13 lớp (`meaningful`/`literal`/`comment`) và các hàm trợ giúp khoảng byte `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | `TokenizerMethod` FTS5 (`xCreate`/`xDelete`/`xTokenize`), các cờ chế độ `xTokenize`, và `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | Bộ dựng `SqliteTraceEvent`/`TraceMask`, bản ghi `TracePayload` định kiểu, và `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | `LegacyHookKind` đã lỗi thời của `sqlite3_trace`/`sqlite3_profile` và điều phối khe `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `TraceEventMask` cho `SQLITE_TRACE_*`, kiểm tra null của `CallbackSpec`, và hạch toán sự kiện đã gửi/bị bỏ của `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `TriggerTiming` (`BEFORE`/`AFTER`/`INSTEAD OF`), khả năng thấy `OLD`/`NEW` của `TriggerEvent`, và các bộ dựng `TriggerSpec` |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Quy tắc phục hồi `TpcPhase` bảy pha và điều phối `TpcCoordinator` đa CSDL cho commit cùng gỡ liên kết nhật ký phụ/nhật ký chính |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `BeginMode` (`DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`), `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`), và các mã `TxnOutcome` |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | Quy tắc `PRIMARY KEY`/`UNIQUE`, năm hành động tham chiếu `UniqueFkAction`, và `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | Thuộc tính `LockStyle` (`POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY`) và bộ phân giải kiểu khóa `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Đăng ký/hủy `RegistrationRequest` và từ chối bế tắc (deadlock) phát hiện chu trình của `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `SourceKind` của `UPDATE ... FROM` (`table`/`subquery`/`cte`/`vtab`) và kiểm tra tính hợp lệ tự nối (self-join) của `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), vị từ bộ phận `ConflictTarget` và các bộ dựng `UpsertClause` |
| **`utf16_codec`** | `byte_order`, `codec` | Hoán đổi cặp theo `ByteOrder` (`LE`/`BE`), `encode_u16`/`decode_u16` và các hàm trợ giúp độ dài đơn vị mã UTF-16 |
| **`vacuum_into_api`** | `mode`, `spec` | Quy tắc khóa/đồng thời `VacuumMode` (`in_place`/`into`) và xác thực CSDL gắn kèm/đích của `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), các cờ `SqliteApiValue` (`frombind`/`nochange`/`subtype`) và các hàm truy cập `sqlite3_value_*` |
| **`value_dup_api`** | `handle`, `registry` | Theo dõi vòng đời `DupHandle` và kiểm tra giải phóng kép `sqlite3_value_dup`/`sqlite3_value_free` của `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | Mã kiểu SQL `MemKind`, sơ đồ bit quyền sở hữu `MEM_*` loại trừ lẫn nhau và cơ chế bảo vệ đặt lại/nhất quán của `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Các bất biến cấu trúc thuần cho thứ tự/độ lấp đầy B-tree, bố cục tiêu đề SQLite, ngữ nghĩa nối/tổng hợp, dàn thẻ VDBE và phục hồi WAL |
| **`version_api`** | `identity`, `compile_option`, `engine` | Định dạng số/văn bản `LibVersion`, `OptionRegistry` không phân biệt chữ hoa/thường và mặt tiền `sqlite3_libversion`/`compileoption_*` |
| **`vfs_api`** | `entry`, `registry` | Đối khớp tra cứu `VfsEntry` và thăng hạng VFS mặc định khi `register`/`find`/`unregister` trong `VfsApiRegistry` |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), các vùng 32 KiB và xác thực khóa `SQLITE_SHM_*` 8 khe |
| **`view_variants_api`** | `scope`, `spec` | Quy tắc lưu trữ bền vững `ViewScope` (`main`/`temp`/`attached`) và đặc tả bí danh cột/IF NOT EXISTS của `ViewSpec` |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) và điều kiện hợp lệ `SELECT *`/PK của `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Tra cứu theo từng ràng buộc `CollationTable` và các hàm truy cập `sqlite3_vtab_collation` / dự phòng `BINARY` |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` từ `bHandle`) và trạng thái điều phối `sqlite3_vtab_in` của `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Khả năng hoạt động của các khe bắt buộc trong `VtabModuleMethodSet`, phát hiện bảng ảo đồng danh (eponymous) và kiểm tra tính nhất quán `iVersion` 1–4 |
| **`wal2_mode_api`** | `slot`, `engine` | Vai trò `WalSlot` khe kép (`wal-0`/`wal-1`) cùng luân chuyển đơn bộ ghi và chạy checkpoint của `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | Kích thước tiêu đề WAL 32B/24B, giá trị magic LE/BE, kích thước trang lũy thừa của 2, kiểm tra khung commit và đối khớp salt |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` và `CheckpointPlan` theo từng bước |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Khả năng dùng chỉ mục (sargability) của `TermOp`, quy tắc phạm vi/đẳng thức nối theo bitset con trỏ của `WhereTerm` và thống kê hạng tử của `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Số học `logest` dấu phẩy tĩnh (`from_int`/`mul`/`div`/`add`) và lựa chọn chi phí/lực lượng/tính trội của `WhereLoop` |
| **`win32_vfs_paths`** | `kind`, `prefix` | `PathKind` trên Win32 (`drive_absolute`/`unc`/`device`/...) và quyết định tiền tố `\\?\` / `\\?\UNC\` theo `MAX_PATH` (`>260`) |
| **`window_partition_api`** | `boundary`, `runner` | So sánh khóa phân vùng `BoundaryVerdict` (`first`/`continue`/`boundary`) và theo dõi dòng/phân vùng của `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) và kiểm tra tính hợp lệ ràng buộc/đẩy xuống (pushdown) của `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | `MatrixAffinity` theo SQLite §3.1 (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), quy tắc STRICT, độ ưu tiên ép kiểu và `classify` không phân biệt hoa thường |
| **`alter_table_api`** | `restriction` | Phân loại `Rejection` cho `ALTER TABLE` (`classify_add_column`/`classify_drop_column`) đối với các hạn chế PK/UNIQUE/NOT NULL/FK/khung nhìn |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, kiểm tra bí danh dành riêng `main`/`temp`, cùng giới hạn lược đồ và tra cứu không phân biệt hoa thường của `AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Chuyển đổi mã khứ hồi `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`) cùng vòng đời khe và từ chối bước chuẩn bị (prepare) của `AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | Biên 32-bit v1 / 64-bit v2 của `BindBlobSpec` cùng mã trạng thái `sqlite3_bind_blob` (`0`/`25`/`21`/`18`) và `bound_size` của `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` và tra cứu đếm/tên/chỉ mục trên `ParamTable` đánh số từ 1 |
| **`bind_text_v2`** | `spec`, `engine` | Xác thực số byte chẵn UTF-8/UTF-16 của `BindTextSpec` cùng việc gắn khe và từ chối `sqlite3_bind_text` của `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | Xác thực khoảng v1/v2 của `ZeroBlobSpec`, kẹp giá trị v1 âm về blob rỗng và `ZeroBlobBindEngine` giới hạn theo `LimitBudget` |
| **`bitvec_api`** | `node`, `bitvec` | Ngưỡng `NodeKind` 512 byte/4096 bit (`leaf`/`hash`/`internal`) cùng mật độ và thăng cấp tại 126 phần tử của `Bitvec` |
| **`bitvec_test_api`** | `bitvec`, `harness` | `PagerBitmap` làm tròn theo byte (`get`/`set`/`clear`/`reset`) và khung kiểm thử trùng lặp/trượt/mật độ `TestOp` |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | Các vị từ `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) cùng kiểm tra tràn và bất biến cấu trúc của `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | Các cờ `SQLITE_CHANGESETAPPLY_*` (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` và `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Mã dây cho `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) và `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Tiêu thụ `FrameRange` đóng đánh số từ 1 cùng các chuyển trạng thái, hàng đợi tồn đọng và tỉ lệ tiến độ của `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) cùng lượt xác minh byte dự trữ và `SQLITE_FCNTL_CKSM_FILE` của `CksmEngine` |
| **`client_data`** | `registry` | Các khe tay cầm có tên theo kết nối của `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` và `close` |
| **`collation_policy_api`** | `policy`, `compare` | Quy tắc `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) và hàm `compare` mức byte với gấp chữ hoa/thường ASCII và cắt khoảng trắng cuối |
| **`column_origin`** | `info`, `engine` | Kiểm tra biểu thức dẫn xuất `ColumnOriginInfo` và các hàm truy cập `sqlite3_column_{database,table,origin,decltype}` của `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | Số đếm byte và đơn vị mã LE/BE của `U16ColumnView` cùng các hàm truy cập `sqlite3_column_text16`/`sqlite3_column_bytes16` của `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | Máy trạng thái `CommitPhase` cùng cam kết hai pha (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), hoàn tác và đặt lại của `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) và tra cứu cờ `SQLITE_*` không phân biệt hoa thường |
| **`create_table_default_cols`** | `implicit`, `infer` | Quy tắc bí danh ngầm `rowid`/`_rowid_`/`oid` cùng suy diễn cột và khử trùng tên `_N` cho `CREATE TABLE ... AS SELECT` |
| **`cross_db_ref_api`** | `reference`, `resolver` | Kiểm tra định danh đủ/lược đồ dành riêng của `CrossDbTableRef` và phân giải `main → temp → attached` trên `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, tiêu đề/ký tự phân cách/trích dẫn) và `infer_schema` `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | Các cờ mặt nạ bit `BTREE_*` (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) và mã `CursorHint` (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Kiểm tra null/con trỏ của `FileObjectHandle` và tra cứu `sqlite3_database_file_object` theo lược đồ trên `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | Siêu dữ liệu lược đồ `main`/`temp`/đã gắn kết của `DbHandle` và các hàm truy cập `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` |
| **`db_release_memory_api`** | `lookaside`, `engine` | Cấp phát/xả khối cố định (slab) `Lookaside` và thu hồi bộ đệm lookaside+bộ đệm trang `sqlite3_db_release_memory` của `DbReleaseEngine` |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Kiểm tra trang 1/NULL của `DbPageRow` và phán quyết ghi chỉ đọc, trang 1 writable-schema, giao dịch đang hoạt động của `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | Kiểm tra dạng `CREATE` của `DeclarationText` và bộ đệm chấp nhận/từ chối `sqlite3_declare_vtab` của `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | Độ dài `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) và quy tắc hằng so với biểu thức `ADD COLUMN` của `DefaultForm` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Thời điểm kiểm tra theo câu lệnh hay khi cam kết của `FkMode` (`IMMEDIATE`/trì hoãn) và tính an toàn cam kết đang chờ/đã xử lý của `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Khứ hồi `BindDestructorKind` `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` và bộ đếm lượt gọi của `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) và hàm `resolve` phân tách định danh với chuỗi dự phòng kiểu cũ (từ chối `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | Khử trùng lặp `KeepList`, `recommended_safe_keep`, và phân hoạch giữ/gỡ `build_plan` của `DropPlan` |
| **`eqp_node_emitter`** | `node`, `render` | Truy vấn độ sâu và nút con chống vòng lặp của `EqpNode`/`EqpTree` cùng `render_line`/`render_all` thụt lề `\|--` |
| **`exec_row_callback`** | `row`, `verdict` | Kiểm tra số cột/tính hợp lệ của `ExecCallbackRow` và `CallbackVerdict` ánh xạ giá trị trả về khác 0 sang `SQLITE_ABORT` (`4`) |
| **`explain_opcode_dump`** | `row`, `formatter` | Trình dựng `ExplainOpcodeRow` tám cột (`p1`–`p5`, chú thích tùy chọn) và `format_row` dạng shell ngăn cách bằng dấu gạch đứng |
| **`expr_const_folding`** | `level`, `classify` | Dàn giao `ConstLevel` bốn tầng (`variable`..`compile_const`), giới hạn hàm tất định và đẩy ra ngoài vòng lặp hàng |
| **`expr_decorrelation`** | `position`, `eligibility` | Các dạng semi-join/anti-semi-join/vô hướng của `SubqueryPosition` và tính đủ điều kiện `classify` của `ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | Gắn thẻ `ExprKey` (`column`/`expression`) và phân loại chỉ mục thường, hỗn hợp và thuần biểu thức của `ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | Phân loại `ExprOp` gồm 32 toán tử, 11 mức độ ưu tiên SQLite (`1..11`) và tính kết hợp `left`/`right`/`non` |
| **`extended_codes`** | `state`, `engine` | Công tắc `ExtendedCodeState` và `sqlite3_extended_result_codes`/`project_code` che mặt nạ 8-bit chính so với chuyển tiếp mã đầy đủ |

#### Các danh mục cờ VFS và đơn tệp `a..c` {#vfs-flags-and-a-c-catalogues}

| Nhóm | Các danh mục được bao phủ | Bề mặt |
| --- | --- | --- |
| **Cờ VFS L0** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, các lớp kích thước ghi nguyên tử `SQLITE_IOCAP_*`, chuyển trạng thái §7.4 `SQLITE_LOCK_*`, khóa `SQLITE_SHM_*` 8 khe / làm tròn 32 KiB và các mặt nạ bit `SQLITE_SYNC_*` |
| **Hàm tổng hợp, ràng buộc và bộ lọc Bloom** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | Các khe `sqlite3_aggregate_context`, hook `xStep`/`xFinal`/`xValue`/`xInverse`, `AUTOINCREMENT` đơn điệu, xác thực tay cầm sao lưu, các API đếm/chỉ mục/tên/hàm hủy con trỏ/xóa ràng buộc tham số và heuristic FPR Bloom |
| **Cân bằng B-tree, thao tác tìm kiếm và lùi thời gian chờ khi bận** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 bất biến B-tree, lựa chọn chiến lược `balance_quick`/`deeper`/`nonroot`, phép đảo ngược tìm kiếm `EQ`/`GE`/`LE`/`GT`/`LT`, lịch thử lại khi bận 12 bước và các bộ lọc bảng ảo `carray()` |
| **Cổng kiểm soát và định cỡ PRAGMA** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | `application_id` BE tại độ lệch 68, quy tắc CSDL rỗng `auto_vacuum`, cổng bộ lập kế hoạch `automatic_index`, `cache_size` `-2000` KiB / theo trang, gập chữ hoa/thường ASCII cho `LIKE`, `SQLITE_CORRUPT` của `cell_size_check` và tính khả dụng của `compile_options` |
| **Biểu thức SQL, cột và xung đột** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | `BETWEEN`/`CHECK` ba giá trị (`275`), các dạng `CASE`, `char`/`unicode`/`hex`/`unhex`, ép kiểu số cột/decltype/nguồn gốc/kiểu, `UNION`/`INTERSECT`/`EXCEPT`, bỏ qua NULL của `concat_ws` và các hành động `ON CONFLICT` |

#### Các danh mục đơn tệp `d..j` {#d-j-single-file-catalogues}

| Nhóm | Các danh mục được bao phủ | Bề mặt |
| --- | --- | --- |
| **Tự khảo sát kết nối, lỗi và giải phóng bộ nhớ** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | Các pha `sqlite3_data_count`, `cacheflush` trang bẩn, tên tệp lược đồ và lý do chỉ đọc, giải phóng bộ nhớ theo từng kết nối, bộ bảo vệ ghi `dbpage`, 13 mã `SQLITE_DBSTATUS_*`, độ lệch byte lỗi và bảng `errstr`, cùng vòng đời `sql`/`expanded_sql`/`normalized_sql` |
| **Cổng PRAGMA, chế độ nhật ký và vacuum tăng dần** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | Phát hiện thay đổi `data_version`, cổng cam kết `foreign_keys` / `defer_foreign_keys`, khuyến nghị phân mảnh và vacuum của `freelist_count`, bộ bảo vệ bước `incremental_vacuum(N)`, sáu hồ sơ `journal_mode`, lập kế hoạch chuyển đổi khóa độc quyền và cắt ngắn `journal_size_limit` |
| **DDL/DML, khóa ngoại, khung nhìn và động từ xung đột** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | Bộ phân tích kiểu khai báo `(N, M)` có bão hòa >19 chữ số, tập giữ lại `sqlite3_drop_modules`, kiểm tra `DROP VIEW [IF EXISTS]`, thứ tự ghi trigger/FK 7 pha, các hàng `PRAGMA foreign_key_check` và động từ xung đột `INSERT OR` (`1..5`) |
| **Biểu thức, gợi ý bộ lập kế hoạch, hằng và băm định danh** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Đơn vị/bộ bổ trợ ngày giờ, ái lực biểu thức §4.2 và độ ưu tiên `COLLATE`, chiến lược vật chất hóa truy vấn con `IN`, phân loại hằng REAL so với INTEGER, `HashTable` không phân biệt hoa thường, gợi ý `INDEXED BY`/`NOT INDEXED` và mặt nạ bit gợi ý quét |
| **Hàm SQL, hàm tổng hợp JSON, FTS5 và bảng ảo** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | Đặc tả `%q`/`%Q` của `printf`/`format`, 13 hàm gọi lại phụ trợ FTS5 và kết xuất kết quả khớp `offsets()`, giá trị mặc định/chiều của `generate_series`, rút gọn khoảng tiền tố `LIKE`/`GLOB`, `iif()` ba giá trị và bộ tích lũy `json_group_array`/`json_group_object` kiểu con `'J'` |

#### Các danh mục đơn tệp `j..r` {#j-r-single-file-catalogues}

| Nhóm | Các danh mục được bao phủ | Bề mặt |
| --- | --- | --- |
| **JSON1, từ khóa, toán tử SQL và hàm trợ giúp NULL/số học** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | Quy tắc merge-patch JSON RFC 7396, trình duyệt 8 cột `json_each`/`json_tree`, 147 từ khóa SQLite, xác thực `LIKE ESCAPE`, bộ bảo vệ tràn số `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, ép kiểu ái lực NUMERIC và phân tích hằng thập phân/`0x`/`0b`/khoa học |
| **Đối chiếu, sắp xếp, độ dài byte và hàm dựng sẵn PRNG** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | Gập chữ ASCII `NOCASE` và phân tách chính sách ICU, độ rộng kiểu tuần tự của `octet_length()` (bao gồm `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` và biên chỉ số cột, luồng tự gieo/gieo lại hạt giống `sqlite3_randomness`, và kẹp giá trị `random()`/`randomblob(n)` |
| **Cổng PRAGMA, công tắc bật/tắt và chính sách độ bền vững** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | Viết lại đổi tên `legacy_alter_table`, định dạng lược đồ `1..4`, chế độ `locking_mode` WAL không dùng SHM và chuyển đổi lười, `analysis_limit`, đảo trạng thái `foreign_keys` trì hoãn, mặt nạ bit `optimize`, cổng `SQLITE_READONLY` (`8`) của `query_only`, `synchronous` `OFF`..`EXTRA` và quy tắc WAL của `read_uncommitted` |
| **Bộ nhớ, bộ đệm trang, mmap, điều nhịp sao lưu và ghi ngược** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Nhóm lookaside nhỏ/lớn tách biệt, làm tròn trang và trần `mmap_size`, điều nhịp/ETA của `sqlite3_backup_step`, định cỡ `cache_size` `-2000` KiB, kiểm tra lũy thừa của hai `page_count` (`512..65536`), và ngân sách ghi ngược bất đồng bộ theo xô token |
| **Cờ mở/chuẩn bị, mutex, nhịp tiến độ và chế độ chỉ đọc** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 lớp `SQLITE_MUTEX_*`, 11 cờ `SQLITE_OPEN_*` và kiểm tra xung đột, trình duyệt phần đuôi chú thích/khoảng trắng SQL đa câu lệnh, cờ ghim `SQLITE_PREPARE_*`, nhịp `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 mã mở rộng `SQLITE_READONLY_*`, và phân giải dự phòng `-shm` ở chế độ chỉ đọc |

#### Các danh mục đơn tệp `r..z` {#r-z-single-file-catalogues}

| Nhóm | Các danh mục được bao phủ | Bề mặt |
| --- | --- | --- |
| **Trigger, PRAGMA, độ bền vững và thiết lập temp/WAL** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Cổng độ sâu trigger đệ quy & `SQLITE_TOOBIG` (`18`), vô hiệu hóa cookie lược đồ `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), rủi ro WAL/rollback của `synchronous`, phân giải `temp_store`, di trú `user_version` tại độ lệch 60, kế hoạch cắt ngắn `VACUUM` và `wal_autocheckpoint` 1000 khung |
| **Vòng đời câu lệnh, scanstatus, đo từ xa và trạng thái giao dịch** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 mã lệnh `SQLITE_SCANSTAT_*` & 9 mã lệnh `SQLITE_STMTSTATUS_*`, phép thăm dò `stmt_busy`/`expired`/`isexplain`/`readonly`, lớp errno POSIX/Windows, bộ đếm thay đổi 64-bit có bão hòa 32-bit, mặt nạ `SQLITE_TRACE_*`, nâng cấp `txn_state` đa lược đồ và phạm vi `update_hook` |
| **Bộ lập kế hoạch, thống kê, truy vấn con, bộ sắp xếp và chương trình con VDBE** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | Ảnh trước/sau `RETURNING`, quét đảo ngược `ASC`/`DESC`, lượt tràn đĩa & trộn của bộ sắp xếp K nhánh, hàng & blob `sqlite_stat1`/`sqlite_stat4`, cân bằng nhường/tiếp tục coroutine, chiến lược làm phẳng/vật chất hóa/coroutine, yếu tố chặn cắt ngắn `DELETE`, làm phẳng `UNION ALL` và ngăn xếp chương trình con VDBE |
| **Giá trị, mã hóa, bộ dựng, hàm SQL và tham số URI** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | Hook `regexp(pat, subj)`, kiểu con `'J'`/`'B'` & `SUBTYPE_NOCHANGE`, kiểu tuần tự bản ghi `0..13+`, bộ dựng UTF-8/`TOOBIG` `sqlite3_str`, `string_agg`, phân tích `Int64` nghiêm ngặt & tham số URI, `unixepoch()`, xác thực UTF-8 theo RFC 3629, thẻ kiểm toán `frombind` và đối khớp `value_pointer` định kiểu |
| **Cấu hình C-API, ủy quyền, ảnh chụp, đồng hồ/PRNG VFS và zeroblob** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 mã hành động ủy quyền, lớp bọc bộ đệm dùng chung & heap mềm đã lỗi thời, so sánh salt ảnh chụp WAL, 20 công tắc `SQLITE_DBCONFIG_*` (`1000..1019`), định dạng phiên bản `3045002`, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep` và vùng hiện thực hóa `zeroblob` |
| **Giao thức bảng ảo, mã lệnh điều khiển tệp và rào chắn SHM** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 thao tác `SQLITE_INDEX_CONSTRAINT_*`, chế độ `DISTINCT` `0..3`, `vtab_in_first`/`_next` dạng luồng, quyết định bỏ qua `vtab_nochange`, nạp chồng `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, phân loại `xUpdate`, 40 mã lệnh `SQLITE_FCNTL_*` và rào chắn `xShmBarrier` theo `MoSeqCst` |

## Khả năng quan sát {#observability}

`core.database.sqlite.native.observability` cung cấp các thành phần nguyên thủy đo từ xa độc lập trên bốn mô-đun: `metric` (`MetricObsCounter`, `MetricObsGauge` và `MetricObsHistogram` phân nhóm độ trễ kèm số đếm tích lũy và ước lượng phân vị), `registry` (`MetricRegistry` và `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` và `SqliteOtlpExporter` qua `otlp_export`), và `span` (`TraceCtx`, `TracingSpan` và `BufferingSink`). Việc tự động phát ra các span `core.tracing` và các bộ đếm `core.metrics` xuyên suốt L0–L7 hiện chưa được đấu nối vào các đường dẫn thực thi của engine.

## Danh mục các catalogue {#catalogue-inventory}

Bên cạnh tám tầng thực thi, loom còn đi kèm một tập hợp rộng các mô-đun
*catalogue* — các định nghĩa dữ liệu thuần và vị từ cho toàn bộ bề mặt của
SQLite. Mỗi catalogue mã hóa một tính năng quen thuộc (một pragma, một điểm
vào C-API, một hàm SQL dựng sẵn, hoặc một họ opcode) dưới dạng các kiểu tổng
định kiểu, bộ phân loại và hàm trợ giúp thuần, để các tầng planner, VDBE và
API có thể trích dẫn trực tiếp và các bộ kiểm thử tuân thủ có thể ghim các
mã và giá trị mặc định cụ thể.

Các catalogue được tổ chức theo chủ đề:

| Chủ đề | Mô-đun tiêu biểu |
|--------|------------------|
| **Bề mặt C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **Các toán tử SQL và hàm dựng sẵn** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Giao diện bảng ảo** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Các phần tử gốc Planner và VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Nội bộ Pager, WAL và B-tree** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Session, changeset và RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **Phần mở rộng JSON1, FTS5 và R-tree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Mã hóa, giá trị và đối chiếu** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **Bề mặt DDL và DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Chẩn đoán và tự khảo sát** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Catalogue API và runtime bổ sung** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

Bộ dựng chuỗi SQLite đếm số byte. Nếu một thao tác nối thêm làm vượt quá
giới hạn, bộ dựng giữ lại nội dung trước đó và báo `SQLITE_TOOBIG`. Các
thao tác nối tiếp theo bảo toàn lỗi đó cho đến khi `reset`. Điều này áp dụng
cho cả thao tác nối văn bản và lặp lại từng byte đơn.

Dùng `finish_bytes` để nhận quyền sở hữu danh sách byte, bao gồm cả byte NUL
nhúng hoặc UTF-8 không hợp lệ. Dùng `finish` để đọc kết quả dạng văn bản.
Nó xác thực các byte đã tích lũy và trả về `FErr(SQLITE_MISMATCH)` khi gặp
UTF-8 không hợp lệ.

## Danh mục tệp theo từng tầng {#layer-by-layer-file-inventory}

| Tầng | Điểm nổi bật |
|------|--------------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Quy ước đặt tên {#naming-conventions}

Các tác giả catalogue tuân thủ một kỷ luật đặt tên nhỏ nhưng nghiêm ngặt để
giữ đồ thị import sạch sẽ và ngăn ngừa việc vô tình che khuất (shadowing)
các kiểu của thư viện chuẩn:

1. **Tên dành riêng — không bao giờ tái sử dụng làm kiểu của catalogue.**
   `Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, cùng với các
   hàm tạo biến thể `Ok`, `Err`, `Some`, `None`. Một `public type Result is
   | RNull | RText` bên trong một catalogue sẽ âm thầm che khuất
   `core.Result<T, E>` cho bất kỳ mô-đun anh em nào import cả hai, và thông
   báo lỗi phía hạ lưu là "Unknown variant constructor 'Ok'. Available
   variants: [RNull, RText]" — rất dễ bỏ sót. Hãy dùng tên có tiền tố dự án
   như `JournalSizeResult`, `OctetLengthResult`, `CacheflushResult`.
2. **Tên mô-đun — số ít, snake_case, ≤ 24 ký tự.** Ưu tiên
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`) khi mô-đun phản ánh một bề mặt C-API,
   hoặc `<feature>_<piece>` (`json_group_array_fn`, `wal_frame_layout`) khi
   nó phản ánh một tính năng.
3. **Biến thể — có tiền tố miền.** Một enum `Mode` có thể cùng tồn tại với
   một `Mode` khác từ mô-đun anh em sẽ có các biến thể gắn tiền tố:
   `LmNormal` / `LmExclusive` cho `locking_mode_pragma.Mode`, `JmDelete` /
   `JmWal` cho `journal_mode_pragma_api.JournalMode`.
4. **Tên mô-đun con `mod_`** khi tên tự nhiên (`mod`, `module`, `iter`,
   `next`) xung đột với từ khóa Verum hoặc giao thức của thư viện chuẩn —
   xem `concat_ws_fn.fn_`, `format_fn.spec_`.

Một rào chắn (guardrail) duyệt cây catalogue trên mỗi lần chạy CI và báo lỗi
khi bất kỳ tên dành riêng nào bị định nghĩa lại.

## Biên dịch & độ phủ {#build-coverage}

| Bề mặt | Độ phủ |
|--------|--------|
| Các catalogue / bề mặt định kiểu | Các mô-đun catalogue định kiểu trên cả 8 tầng engine được bao phủ bởi các bài kiểm tra `@test: typecheck-pass` |
| Kiểm thử tuân thủ thời gian chạy | Các kiểm tra khói (smoke check) thời gian chạy bao phủ `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, và `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Kho dữ liệu đối chiếu với C-SQLite | Các fixture SQL đối chiếu liên triển khai (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) so sánh với C-SQLite tham chiếu |
| Đo hiệu năng (benchmark) | Bộ kiểm thử hiệu năng truy vấn cơ sở dữ liệu vĩ mô |
| Kiểm chứng | `@verify` giải quyết các bất biến cân bằng B-tree và tiêu đề WAL |

## Vệ sinh bản dựng {#build-hygiene}

Hai rào chắn CI thực thi các bất biến chịu tải quan trọng nhất:

1. **Vệ sinh đặt tên.** Một rào chắn CI duyệt `core/database/sqlite/native/`
   và báo lỗi khi bất kỳ catalogue nào định nghĩa `public type X is …` cho
   bất kỳ tên nào trong
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}`
   — tất cả những tên này đều thuộc stdlib và âm thầm che khuất khi bị định
   nghĩa lại.

2. **Tính tất định của trình sinh mã VBC.** Một rào chắn CI khởi chạy hai
   tiến trình con `vtest` trên một fixture cố định và khẳng định chữ ký
   `(exit code, stderr)` giống nhau từng byte. Thiết kế hai tiến trình là có
   chủ đích — mỗi tiến trình con nhận một hạt giống bảng băm mới, nên bất kỳ
   vòng lặp không có thứ tự nào mới lọt vào đường ống sinh mã đều sẽ làm
   trượt bài kiểm thử.

## Giới hạn đã biết {#known-limitations}

* **Vòng khứ hồi pager đa trang** — `memdb_pager_roundtrip.vr` được khai
  báo là `@test: typecheck-pass` thay vì `run-*`: vòng khứ hồi đa trang
  không hoàn tất trong đối chứng đã ghi nhận. Kiểm tra kiểu mất chưa tới
  một giây, nhưng quá trình thực thi không tạo ra đầu ra trong vòng ba phút,
  kể cả lệnh `print` đầu tiên trong `main`. Nguyên nhân vẫn chưa được xác
  định; điều này không khẳng định có nút thắt cổ chai ở pager hay cơ chế mở
  rộng tập hợp.

  Một đối chứng riêng biệt gồm 512.000 phần tử `List<Byte>.push` hoàn tất
  trong vài giây một chữ số. Tái lập phép so sánh bằng:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Đây là các đối chứng đã ghi nhận, không phải cam kết hiệu năng. Đối chứng
  đơn trang `page_roundtrip.vr` đã hoàn tất; nó không thiết lập độ phủ cho
  trường hợp đa trang.

* **`PosixVfs`** — tái xuất `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` được hỗ trợ bởi `core.sys.common` và các liên kết syscall/`libSystem` theo nền tảng (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` lưu các vùng gắn thẻ đường dẫn trong bộ nhớ cục bộ của tiến trình; việc chia sẻ chỉ mục WAL bằng `mmap` dựa trên tệp của hệ điều hành giữa các tiến trình độc lập hiện chưa khả dụng.

* **Tương đương định dạng tệp với C-SQLite** — một bộ công cụ chẩn đoán có
  thể mở các tệp SQLite 3.x qua đường dẫn VFS, trong khi khả năng tương
  thích đầu-cuối đầy đủ `parse_header → schema_walker → SELECT` trên mọi tệp
  SQLite bên ngoài bất kỳ hiện mới đạt mức một phần.

* **Ép kiểu tham số `&[T]` trong trình thông dịch VBC** — khi viết các cầu
  nối syscall mức thấp ở Tầng 0, hãy ưu tiên `&Byte` kèm con trỏ độ dài tường
  minh thay cho các phép ép kiểu slice `&[Byte]` lồng nhau sâu nếu chạm giới
  hạn đệ quy.

* **Các phương thức khối `implement` liên mô-đun trong stdlib.**
  `compile_module_items_lenient` của trình sinh mã VBC (mã byte Verum) có
  thể âm thầm bỏ qua các phương thức trong khối `implement` mà thân hàm tham
  chiếu tới các hàm liên mô-đun chưa nằm trong phạm vi tại vị trí gọi. Các
  phương thức bị bỏ qua sẽ hiện cảnh báo lúc nạp mô-đun dưới dạng:

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Cách khắc phục tạm thời: thêm mô-đun bị thiếu vào danh sách `mount` của
  bên tiêu thụ (ví dụ: `mount core.database.sqlite.native.l5_sql.{parse_one}`
  cùng với `mount core.database.sqlite.native.l7_api.*`).

## Xem thêm {#see-also}

- [`Loom — Khảo sát chuyên sâu engine SQLite`](./database-sqlite-architecture) —
  phân tích từng tầng của ngăn xếp tám tầng từ L0 (VFS) đến L7 (API công
  khai), các hợp đồng thực tế mà từng ranh giới đi lên mang theo, và bề mặt
  catalogue nằm cạnh engine.
- [`core.database.postgres`](./database-postgres) — trình điều khiển
  PostgreSQL v3 thuần Verum: SCRAM-SHA-256, giao thức mở rộng,
  `PgTransaction` affine, hủy truy vấn, LISTEN/NOTIFY, truyền phát COPY.
- [`core.database.mysql`](./database-mysql) — trình điều khiển giao thức
  nhị phân MySQL 8.0 thuần Verum: `caching_sha2_password`, câu lệnh chuẩn bị
  sẵn `COM_STMT_PREPARE`, `MysqlTransaction` affine.
- [`stdlib/encoding`](/vi/docs/stdlib/encoding) — nơi chứa bộ mã hóa/giải
  mã varint.
- [`stdlib/runtime`](/vi/docs/stdlib/runtime) — các thành phần nguyên thủy
  của cây giám sát được actor pager sử dụng.
- [`stdlib/mem`](/vi/docs/stdlib/mem) — arena CBGR làm nền cho bộ nhớ đệm
  trang.
