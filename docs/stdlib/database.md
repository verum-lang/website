---
sidebar_position: 41
title: core.database — Spindle database framework & native SQLite ("loom")
description: Spindle — Verum's unified multi-backend database framework (SQLite, PostgreSQL, MySQL) with vendor-neutral protocols, affine transactions, pooling, and the pure-Verum embedded SQLite engine ("loom").
status: partial
status_detail: "Ring 5 (domain). Common arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff, and types suites plus sqlite/{error, pool, typed_database}, native SQLite L0–L7 layer suites (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) and subsystems (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api), and MySQL/PostgreSQL wire, auth, codec, pool, typed_database, row, notify, session, async connection/copy/typed-database, and logical-replication suites carry interpreter coverage in core-tests/database; live multi-backend network paths and native AOT parity remain partial."
---

# `core.database` — Spindle database framework

**Ring 5 (`domain`) — Unified multi-backend database framework and embedded SQLite engine**

`core.database` is **Spindle**, Verum's unified multi-backend database
framework. It organizes vendor-neutral protocols and three pure-Verum database
backends under one namespace:

| Module | Role | Dedicated guide |
|---|---|---|
| `core.database.common` | Vendor-neutral protocols (`Adapter`, `Connection`, affine `Transaction`, `Pool` with associated `type Mode`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — mount from submodules `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Covered below |
| `core.database.sqlite` | Pure-Verum embedded SQLite 3.x engine (codename **loom**, under `core.database.sqlite.native`) | [Loom — SQLite engine deep-dive](./database-sqlite-architecture) |
| `core.database.postgres` | Pure-Verum PostgreSQL v3 wire driver (no `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Pure-Verum MySQL 8 binary-protocol driver (no `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

This page documents both the cross-backend **Spindle** abstractions
(connection pools, capability handles, retries, migrations, and cross-vendor
parity) and the embedded **loom** (`core.database.sqlite.native`) engine API.

## Choosing a backend {#choosing-a-backend}

| Backend | Mount path | Deployment model | Error type |
|---|---|---|---|
| **SQLite ("loom")** | `core.database.sqlite` | In-process pure-Verum embedded engine (zero C / `libsqlite3`) | `SqliteApiDbError` (maps to `DbError` at Spindle boundary) |
| **PostgreSQL** | `core.database.postgres` | Networked PostgreSQL v3 wire protocol (`PgAdapter` / `PgPool`, zero `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Networked MySQL 8 binary protocol (zero `libmysqlclient`) | `DbError` |
| **Backend-agnostic code** | `core.database.common.*` | Generic over `Adapter` / `Connection` / `Pool` protocols | `DbError` |

## Quick start {#quick-start}

Open an in-memory embedded SQLite ("loom") database with DDL permissions, create a table, insert a row, and query it back:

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

## Embedded SQLite engine ("loom")

`core.database.sqlite.native` — codename **loom** — is the pure-Verum
reimplementation of SQLite 3.x within Spindle. It ships zero C code; every
layer from the virtual filesystem to the VDBE interpreter is Verum, using the
stdlib's arena allocator, asynchronous runtime, and supervision tree for
orchestration.

loom exists because SQLite's C implementation assumes a POSIX-ish
single-process world — embedding it inside the Verum runtime gives us:

- **Structured concurrency.** The pager is an actor supervised by the
  stdlib's supervisor tree; checkpointer, WAL writer, and cursor
  tasks run under the same lifetime machinery as any other Verum
  subsystem.
- **Arena-backed page cache.** Pages live in a CBGR arena with
  generational epoch tags, so a stray cursor past a pager restart
  fails safely instead of returning stale bytes.
- **Machine-checked invariants.** B-tree balance, WAL header
  checksums, and page-slot consistency carry `@verify` contracts that
  the SMT layer discharges at build time.
- **Testability.** A `MockVfs` with fault injection sits on the same
  `VfsProtocol` as the production `PosixVfs`, so deterministic
  simulation testing (DST) against real SQLite is a first-class test
  mode.

## Architecture

The codebase is layered top-to-bottom into eight strata (L0 — VFS
through L7 — public API) with one rule: each layer depends only on
the layers below it. The deep-dive at
[`Loom — SQLite engine deep-dive`](./database-sqlite-architecture)
walks the layers individually; the diagram below is the bird's-eye
view.

```mermaid
flowchart TD
    L7[L7 API: Database, PreparedStatement, DbError]
    L6[L6 Session: SqliteNativeConnection, SchemaCache, TxMode]
    L5[L5 SQL: lexer, parser, resolver, planner, codegen]
    L4[L4 VDBE: register-SSA bytecode VM]
    L3[L3 B-tree: cursors, page layout, balance]
    L2[L2 Record: varint, type affinity, collation]
    L1[L1 Pager: actor, page cache, WAL + rollback journal]
    L0[L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Orthogonal axes:

| Axis | Concern |
|------|---------|
| **S** — Supervision | Supervisor tree over pager + checkpointer; failure propagation via `core.runtime.supervisor` |
| **O** — Observability | `core.tracing` spans around every layer; `core.metrics` counters / histograms |
| **V** — Verification | `@verify` refinements + SMT-discharged B-tree / WAL invariants |
| **T** — Testing | Deterministic simulation testing (DST), fuzzing, and differential checks against C-SQLite |

## Stdlib reuse

loom is explicitly *not* a self-contained silo. It uses:

| Stdlib primitive | Where |
|------------------|-------|
| `core.encoding.varint` | SQLite varint encoding (record headers, rowids) |
| `core.collections.list`, `core.collections.map` | Owned page buffers, row storage, and page-number lookup in the pager cache |
| `core.sys.common` + platform `core.sys.{linux, darwin, windows}` | Platform file I/O, advisory locks, and `fsync` / `fdatasync` inside `l0_vfs` |
| `core.database.sqlite.native.observability` | Built-in `MetricRegistry` and JSON-lines exporter |

## Opening a database

`Database.from_connection(connection)` takes ownership of an open `SqliteNativeConnection`, preserving its access mode and any active transaction.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Three capability levels — read-only / read-write / admin (DDL).
    // DDL (`CREATE TABLE`) requires `open_admin()` (`ConnectionMode.CmAdmin`).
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

### Capability levels

| Mode | Can SELECT | Can INSERT / UPDATE / DELETE | Can CREATE / DROP / ALTER |
|------|------------|------------------------------|---------------------------|
| `ConnectionMode.CmRead` | Yes | — | — |
| `ConnectionMode.CmWrite` | Yes | Yes | — |
| `ConnectionMode.CmAdmin` | Yes | Yes | Yes |

Attempting a DDL operation (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)
without `CmAdmin` fails before VDBE execution with
`SqliteApiDbError.DbAuthDenied`; write attempts on `CmRead` connections are
rejected at writeback (`publish_rows`) with `SqliteApiDbError.DbReadonly`
before any row mutation commits.

## L7 — public API

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Affine transaction handle — see Transaction section below.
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

    public fn close(self);                                        // affine consume
}
```

### Affine `Transaction`

`SqliteTransaction` is declared `affine`: it permits **at most one consuming
use**. The declaration does not require consumption before scope exit.
`linear` or `@must_consume` expresses the stronger local consumption
obligation; these transaction handles have neither. See
[linearity](/docs/language/linearity).

Callers must explicitly finish a manually opened transaction with
`commit_tx` or `rollback_tx` and handle the returned error. This is an API
usage requirement, not a guarantee inferred from `affine`. An early return,
panic or cancellation can bypass the terminal call. Automatic rollback and
resource cleanup on those paths are not established for both execution
backends. Consuming a token also does not prove that the database operation
succeeded: a terminal call can return an error after taking ownership.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // tx-depth snapshot for sanity check
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Defence-in-depth: `commit_tx` checks the connection's tx-depth
(driven by every server-side `ReadyForQuery` equivalent) and
refuses to fire if a savepoint was left dangling — surfaces
`DbMisuse(...)` rather than corrupting tx state.

### Scoped transactions

`Database.with_transaction(work)` takes ownership of an open connection and returns it alongside the result. It starts a deferred transaction. `with_transaction_immediate(work)` starts an immediate transaction. If a transaction is already open, the caller receives the same connection and a `DbMisuse` error. The previously open transaction remains active.

Implement `SqliteTransactionWork`, declare its associated `Output`, and implement `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. The result can carry owned data or a reference supplied by the caller that outlives the transaction.

During `run`, `session.execute(&sql)` executes SQL on the original connection. `session.query_all(&sql)` reads owned rows, and `session.inspect(observer)` lends the database to a synchronous observer returning `Result<(), SqliteApiDbError>`. The enclosing operation owns transaction control. Issuing `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` or `RELEASE` through `session.execute` returns `DbMisuse`.

A transaction session closes before the connection is returned. A retained session returns `DbMisuse` on later use. An `Ok` result commits changed rows. A commit error is returned to the caller. An `Err` result rolls back row changes and preserves the error from the operation. Schema changes such as `CREATE TABLE` survive a rollback in the native connection's in-memory catalog.

This callback creates a table and writes a payment. The caller uses the returned connection to read the committed amount of `41`.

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

### Online backup

`backup_to_path_in_one_go` copies the committed SQLite pages, closes the
destination and reopens the completed file. It returns an open `Database` or
an error from the copy, finalization, close or reopen.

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

For a bounded copy, `backup_init_to_path(&source, path)` opens the destination.
`backup_init_into(&source, destination)` accepts an existing writable database.
The returned affine `BackupSession` owns that destination. Pass the same source
connection to every `backup_step`. Use `from_n_pages(n)` to request a batch.
Zero requests no work and a negative value requests all remaining pages.
`session.page_count()` and `session.remaining()` report progress in pages.

A successful final step writes the staged pages, resizes the destination to
the source extent, checks its physical size and applies the destination's
configured synchronization policy. It returns `BoDone` after those operations.
An I/O failure returns `BoFailed`. `backup_finish` and `backup_abandon` both
transfer the owned destination to the caller. An interrupted session can
contain partial pages. Its file stays exclusively locked until the returned
destination closes. `Database.close()` flushes pending pages and releases
the underlying handle. It returns unit. An I/O failure during finalization can
leave the destination partially written.

The file-opening helpers use 4096-byte pages. The source must use rollback
journaling and its header page size must match the pager. Use the same
pathname that SQLite uses for each database and its journals. A batch holds a
shared SQLite lock on the source. Between batches, a changed page count or
SQLite header change counter restarts the copy, including a commit that keeps
the file the same size. The destination holds an exclusive SQLite lock from
initialization through the final synchronization. A conflicting lock, active
source transaction or dirty pager returns `DbBusy` at initialization.

The operation refuses a source or destination with an adjacent `-journal` or
`-wal`, including journals retained after a crash. Complete recovery with
SQLite before copying. A WAL source and SQL changes held in the connection's
in-memory catalog or row store also return `DbUnsupported`. A copy whose
source and destination are the same file returns `DbMisuse`.

### Connection-level hooks

Eight observation surfaces (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) plug
in via free functions in `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`, `set_authorizer`,
`set_busy_handler`, `set_progress_handler`, `set_trace_hook`). Last subscriber wins.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` fires *before* the connection finalises the COMMIT;
`CdAbort(msg)` turns it into a forced ROLLBACK.  Update-hook
fires from the L4 VDBE Insert / Update / Delete opcodes — the
mutation log is captured per program run and replayed by the L6
writeback bridge so subscribers see (op, schema, table, rowid)
tuples for every committed row mutation.

### Typed PRAGMA surface

Raw `db.execute("PRAGMA cache_size = 1000")` works but loses
type-safety — typo-d names (`cach_size`) silently no-op in SQLite
C.  The typed surface uses `PragmaKind` enum so misspellings are
*compile errors*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Generic surface (`pragma_get` / `pragma_set`) returns / accepts
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
for callers that need to hold the value abstractly (CLI driver,
REPL, audit-log replay).

`pragmas.dispatch.execute` also accepts an in-memory `PragmaConfig`.
It resolves names case-insensitively and accepts either an assigned
register or a parenthesized argument. Reading `pragma_list` returns the
names in the same catalogue used for lookup. Invalid values return
`PrError` and preserve the previous setting. For example, `page_size`
accepts powers of two from 512 to 65536. Operations that need page or
schema data, including `integrity_check`, return `PrError` at this entry
point.

### Incremental BLOB I/O

Open a handle on a BLOB or TEXT cell in a rowid table. Reads copy the requested byte range. Writes preserve the storage type and the original byte length. A TEXT write that would produce invalid UTF-8 returns `DbDataTypeMismatch` and leaves the cell intact.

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

`blob_bytes` returns the size recorded at open. An empty operation checks the handle, offset and write permission. A failed `blob_reopen` invalidates the handle. The native row store identifies rows by position, so close handles before deleting or reordering rows in the table.

### Caching compiled statement IDs

The `core.database.sqlite.native.stmt_cache.cache` module provides
`StatementCache<P>` for callers that assign integer IDs to compiled
statements. Create one with `cache_new(capacity, lru())`, `lfu()` or `fifo()`
from the sibling `policy` module. The cache owns the supplied policy. To
choose a policy at runtime, pass `borrow_policy(policy)` with a live
`&dyn EvictionPolicy`.

`insert` and `lookup` take SQL text and a monotonic timestamp in nanoseconds.
A hit updates the entry’s timestamp and reuse count. Inserting an equivalent
key replaces its program ID and records a reuse. LRU evicts the oldest
timestamp. LFU evicts the least-used entry and breaks ties by timestamp.
FIFO selects by insertion order. A custom policy can inspect
`evictable()`, `use_count()` and `last_used_ns()` on each candidate.
A full cache returns `CeNoSpace` if the policy declines to evict or
selects a pinned or out-of-range entry.

`pin` protects an entry across evictions and `clear_unpinned()`.
`stats_snapshot()` reports hits, misses, evictions, pinned count and capacity.
`CacheKey.positional_parameter_count()` and `named_parameter_count()`
report anonymous placeholder occurrences and distinct named parameters.

### Reading FTS5 postings

The `core.database.sqlite.native.fts5.index` module accepts occurrences
through `InvertedIndex.add_posting(term, posting(rowid, column, position))`.
`flush()` moves the current term dictionary into an L0 segment. A subsequent
`lookup(&term)` merges matching occurrences from every segment and the
live buffer in ascending row ID, column and token position.
`PostingList.get(index)` returns an optional occurrence with those three
coordinates. `term_frequency()` counts occurrences and `unique_rowids()`
counts distinct signed row IDs.

Sibling modules complete the in-memory FTS5 pipeline: `fts5.tokenizer`
provides `simple`, `unicode61`, `porter`, and `trigram` tokenizers;
`fts5.query.{ast, parser, executor, ranker}` parses boolean (`AND`/`OR`/`NOT`),
quoted-phrase, and `NEAR` queries, executes them against an `InvertedIndex`,
and ranks matching rows with BM25 (`bm25_default()` uses `k1 = 1.2`,
`b = 0.75`); `fts5.merger` computes LSM compaction decisions across levels
`L0`–`L3`; and `fts5.helpers` provides `highlight` and `snippet` text
formatting.

### Spindle adapter façade

`core.database.sqlite.SqliteConnection` adapts explicit transaction handles, online backup (`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`), hooks, and PRAGMAs to `core.database.common.error.DbError`. Use `begin_tx`, `commit_tx` and `rollback_tx` on the adapter, and use `core.database.sqlite.native.l7_api.Database` directly for scoped transaction work and incremental BLOB (`blob_*`) operations.

### Connection pools and release

`SqlitePool`, `PgPool` and `MysqlPool` own their adapter configurations.
`launch` validates the limits and opens the configured minimum number of
connections. A minimum of zero defers the first connection attempt until
`acquire`. When an adapter returns an opening error, the pool forwards it to
the caller. A custom `ConnectionPool<C>` takes a synchronous factory.

A successful `acquire`
returns an affine `PooledConnection<C>` with a fresh checkout ID. Its
connection and arena travel together. Returning a healthy checkout makes
the same connection available for reuse, including changes made through
`conn_mut()`.

Both release methods consume the checkout. Choose its disposition on each
return path, including errors.

| Call | Behavior after acquiring the pool lock | Limits |
|---|---|---|
| `release_healthy()` | Resets the connection arena, requeues the connection and arena, decrements the checkout count, then notifies a waiter. | The caller supplies the healthy verdict; this call does not perform a health check. |
| `release_discard(reason)` | Destroys the arena, relinquishes the connection value, decrements the checkout count, then notifies a waiter. | There is no explicit vendor close call; discarding the value does not prove that its underlying resources were closed. |

Both methods return `()`. A poisoned lock prevents the queue and counters
from being updated. Scope exit, panic and cancellation can leave a checkout
outstanding. Stop new acquisitions before calling `drain`. It waits for
outstanding checkouts up to the deadline and destroys the arenas of idle
connections. Vendor connection cleanup depends on the connection type.

`pool.stats()` returns a `PoolStatsSnapshot`. Its `idle` field counts parked
connections. `in_use` counts checked-out connections and reservations whose
factory is still opening a connection. `total` is their sum. `total_acquired`
counts successful checkouts, `total_timeouts` counts acquisition timeouts, and
`total_errors` counts failed factory calls. Each healthy release increments
`total_arena_resets`. A poisoned pool lock produces a snapshot with all seven
fields set to zero. [Connection pool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` is a separate, affine protocol
representation. It provides a constructor and accessors, but no `release`,
`with_connection` or `Drop` implementation. It is not the concrete handle
returned by these synchronous pools.

The async PostgreSQL and MySQL pools use different affine guards:
`AsyncPgPoolGuard` and `AsyncMysqlPoolGuard`. Their explicit `release().await`
attempts a channel send; their declared `Drop` bodies attempt a non-blocking
`try_send`. Both discard the send result, and neither accepts a health or
discard verdict. These implementations do not establish successful return
or correct destructor timing across interpreter and native execution,
particularly on panic or cancellation. See the release paths in
`core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` and
`core/database/mysql/async_pool.vr` for the source-level behavior.

### Observing COPY transfers

PostgreSQL COPY and MySQL bulk transfer writers expose a `CopyMetricsSnapshot`. Its `chunks_sent()` and `bytes_sent()` methods count successful writes. `cancellations()` reports cancellation events. `last_write_us()` returns the last write time in microseconds since the Unix epoch, with zero at initialization.

`CopyMetrics.clone()` shares the live counters. A snapshot holds copied numbers and keeps its values as the transfer continues. Each counter is sampled independently during concurrent writes. `microseconds_since_last_write()` returns `-1` before the first write and clamps the elapsed time to zero if the wall clock moved backwards.

### Retrying a database operation

Use `run_with_retry_sync(policy, body)` for an operation that can safely run again. The body returns `Result<R, DbError>`. The runner returns the first success, or the original error when `DbError.is_retryable()` is false or the attempt budget is exhausted. `RetryPolicy.default()` permits five attempts including the first, `aggressive()` permits ten, and `disabled()` runs the body once. [Retry policy](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Each retry draws a delay between zero and the current exponential ceiling. `policy.with_seed(seed)` reproduces the same delays on each run. A zero seed selects the default sequence. The synchronous runner waits before the next attempt. The async `run_with_retry` accepts the same body and awaits the timer. The `run_with_retry_inspect_sync` and `run_with_retry_inspect` variants call an observer before each retry with the failed attempt number (starting at one), the error message and the selected delay in milliseconds. [Retry runners](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Adaptive pool sizing

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` starts at one connection per CPU, with a minimum of one. The default ceiling is twice the initial size, capped at `Int.MAX`. Feed acquisition latencies in milliseconds to `record_acquire_latency`. After observing a positive latency, `tick()` compares the smoothed latency with the minimum recorded latency. A difference below 3 ms grows the recommendation by one and a difference above 6 ms reduces it by one. Values from 3 through 6 ms hold the current size. `resize_count()` counts changes to the recommended size. [Sizing configuration](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Pool supervisor](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Compiling refinement predicates to SQL CHECK

`core.database.common.check_codegen` translates structured Verum refinement predicates (`RefinementPredicate`) into dialect-specific SQL `CHECK` clause bodies for defence-in-depth DDL across PostgreSQL, MySQL, and SQLite.

Build predicates with terse constructors (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) and lower them with `to_check_sql(&pred, &col, adapter)` or `to_check_sql_for_column(&pred, &col, nullable, adapter)`:

- **Normalization**: trivial predicates (`RpTrue`, empty `all([])`, or `or_null(RpTrue)`) return `Maybe.None` so callers omit empty `CHECK ()` clauses; inverted ranges (`lo > hi`) and empty `one_of_*` sets reduce to `FALSE`; degenerate `int_range(v, v)` collapses to `= v`.
- **Nullability**: `to_check_sql_for_column` strips an outer `or_null(...)` wrapper when `nullable` is `false` so non-null columns do not emit redundant `IS NULL OR (...)` branches.
- **Dialect rules**: PostgreSQL and SQLite quote column identifiers with double quotes (`"col"`) while MySQL uses backticks (`` `col` ``); length functions lower to `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL), and `length` (SQLite); regex predicates emit `~` on PostgreSQL and `REGEXP` on MySQL (doubling backslashes for string literals) and SQLite.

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

[CHECK codegen](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Capability-typed pool handles

`Database<P, C>` keeps a shared pool of type `P`. Its marker `C` selects the adapter methods a handler can call. The adapter borrows the underlying pool for checkout. Applications can inspect the marker through `capability_name()` and the runtime flags through `capabilities().has(flag)`.

Use `SqliteConnection.query_all(&sql)` to read every row in result order. `query_first(&sql)` stops after the first row and returns an empty list when the query produces none. Both methods accept a shared connection reference. They read SELECT results and catalog PRAGMAs. A write submitted through either query method returns SQLSTATE `25006`. Use `SqliteConnection.execute` for changes.

Mount the operation protocols from `core.database.sqlite` when using a
`Database<SqlitePool, C>`. The marker `C` determines which operations the
handle can call.

| Protocol | Required capability | Operations |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

A successful query with zero rows returns an empty list from `query_rows` and
`Maybe.None` from `query_first`. Each transaction holds one pool checkout
until `commit()` or `rollback()` consumes its `SqliteTxScope<SqlitePool>`.
An anonymous in-memory SQLite database belongs to one connection. A pool
with a maximum of one preserves its tables across healthy releases. Discarding
that connection makes the next checkout open a fresh database.
[SQLite connection](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Pooled SQLite operations](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

An admin handle can narrow to read/write/transaction or read-only access. It can also explicitly delegate COPY. The resulting `DbCopy` handle carries READ, WRITE and COPY. It can narrow to `DbRead`. A PostgreSQL notification handle carries READ and NOTIFY. Create one from a pool using `notify_database_from_pool`. The database server enforces the privileges of the authenticated role for the SQL text sent by a method. [Database handle](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Capability markers](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Catalog snapshots

PostgreSQL and MySQL expose `introspect_schema(conn, schema)` in each adapter's
`introspect` module. The result is a `core.database.common.schema.SchemaSnapshot`.
Use `snapshot.table("", name)` to look up a table in the captured default schema,
or pass a schema name explicitly. `schema_diff.diff(before, after)` returns an
ordered list of changes and keeps both input snapshots available to the caller.

Composite foreign keys keep each local column paired with its corresponding
referenced column. The PostgreSQL adapter reads those pairs in constraint order,
including when the foreign key names the referenced columns in a different order
from the unique index.

SQLite exposes `introspect(&conn)` (borrowing `&SqliteConnection`) in `core.database.sqlite.introspect`.
It reads the engine version from `sqlite_version()` and checks the storage class
and position of catalog fields. A missing version, a malformed row or a known
table with no column metadata returns a database error. The native SQL engine lacks row generation for catalog PRAGMAs, so a complete
live SQLite schema snapshot is unavailable.

### Migration journal entries

The vendor-neutral `MigrationStore` protocol in
`core.database.common.migrations.store` takes ownership of the
`JournalEntry` passed to `upsert_entry(entry)` and
`execute_step(sql, entry)`. An adapter can retain the row in its journal after
the call completes. The statement passed to `execute_step` is a shared
`&Text`. The runner borrows it from the migration plan for both forward and
rollback steps.

The native SQLite adapter reports `migration_atomicity_unavailable` before
running a transactional step because schema changes survive rollback. With
`transactional` set to `false`, it executes the SQL and then writes the
journal entry. An SQL failure carries the `migration_sql` code and the
underlying SQLite diagnostic.

### Postgres + MySQL parity surface

The same architectural patterns extend to the other backends:

| Capability | SQLite | Postgres | MySQL |
|---|---|---|---|
| Affine Transaction | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Query cancellation | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / replication stream | `(no equiv)` | `listen` / `notify` / `take_notifications` | Binlog streaming (`BinlogConfig`, `connect_binlog_async`) |
| Bulk ingest | `(transaction batch)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Prepared statements | `prepare` | extended protocol | `prepare` / `execute_prepared` |
| Online backup | `backup_*` | `(pg_basebackup — server-side)` | `(mysqldump — server-side)` |
| Hooks | commit / rollback / update | `(logical replication — server)` | `(binlog — server)` |
| Typed Pragma | `pragma_*` | `(no equiv)` | `(no equiv)` |
| BLOB I/O | `blob_*` | bytea values (large objects unavailable) | server BLOB |

### `SqliteApiDbError` — SQLSTATE-style tagged sum

Two different error types live under this module and the difference
matters at a `match`. This one is loom's, in
`core.database.sqlite.native.l7_api`, and it is named
**`SqliteApiDbError`**. The CROSS-ADAPTER `DbError`
(`core/database/common/error.vr`) is a different sum entirely —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — and it is what a Postgres or MySQL adapter
raises.

Adapters can construct a `DbError.QueryFailed` with a `SqlState` from
`SqlState.parse`, which accepts five uppercase ASCII letters or digits.
`state.code()` borrows the validated text. For a vendor-specific error,
`AdapterSpecific.new(adapter, code, message, retryable)` records the adapter's
own code and diagnostic message. Its `code()` and `message()` accessors borrow
those values. Vendor messages can contain server details.

The SQLite adapter preserves the native message for `IOERR` and `CANTOPEN`.
Both yield a non-retryable `DbError.Adapter`. Lock contention (`BUSY` or
`LOCKED`) permits a retry. An interrupted statement yields `DbError.Cancelled`,
and a constraint failure carries SQLSTATE `23000`.

Services can use `DbError.is_retryable()` for retry decisions and
`as_constraint_violation()` for structured constraint failures.
The returned violation exposes `kind()` and `detected_at()`, plus optional
`column()` and `predicate()`. A client-side refinement supplies its column and
predicate. A server-side violation derives its kind from SQLSTATE and can
supply a quoted constraint name in `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // lock contention; retry
    | DbLocked                     // lock held by another transaction
    | DbOutOfMemory
    | DbReadonly                   // write attempt on read-only connection
    | DbInterrupted                // user cancellation
    | DbIoError(Text)              // underlying VFS failure
    | DbCorrupt(Text)              // page checksum / format violation
    | DbFull                       // disk full
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // API contract violation (callable bug)
    | DbAuthDenied
    | DbBindRange(Int)             // parameter index out of range
    | DbNotADatabase
    | DbCompileError(CompileError) // parser / resolver / planner
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // unsupported SQL feature
```

The mapping from L6 errors to `SqliteApiDbError` is done in
`db_error_from_conn` —
L6's `ConnectionError.NotWritable` becomes `DbReadonly`, `NotAdmin`
becomes `DbAuthDenied`, and so on. Lower-level VDBE execution errors
wrap under `DbStmtError`.

### Mapping `DbError` to HTTP responses (Weft) {#dberror-into-response}

`core.database.common.into_response` implements `core.net.weft.error.IntoResponse` for `DbError` so HTTP handlers return consistent, public-safe responses without exposing raw SQL text, vendor codes, or server-internal details. Constraint violations from both client-side refinements (`RefinementViolated`) and server SQLSTATE `22xxx`/`23xxx` codes take precedence over the generic category table:

| `DbError` classification | HTTP status | Response body |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, retryable `QueryFailed` / `Adapter`) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, non-retryable `QueryFailed` / `Adapter`) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Public-safe `DbError.message()` summary |

Mount `core.database.common.into_response.*` alongside `core.net.weft.error.IntoResponse` when converting `DbError` values through generic `IntoResponse` boundaries. [HTTP response bridge](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — virtual filesystem

The `VfsProtocol` protocol abstracts storage; production and test code
talk to this surface uniformly.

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

Each provider declares its associated `File` type. The shared records
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` and `ShmLockFlags`
expose their fields so providers can read requests and report capabilities.
`VfsError` exposes `kind` and `message` for callers to handle storage failures.
`flags_default`, `flags_rwc`, `flags_ro`, `sync_default`, `sync_full` and
`device_flags_default` supply the corresponding initial values.

| Backend | Purpose |
|---------|---------|
| `MemDbVfs` | Pure in-memory for `:memory:` databases and DST runs |
| `MockVfs` | Fault injection — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — for determinism testing |
| `PosixVfs` | Linux / macOS backend (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + POSIX advisory locking |
| `Win32Vfs` | Windows backend (`@cfg(target_os = "windows")` in `l0_vfs/win32_vfs.vr`); synchronous Windows file-handle VFS re-exporting `file_vfs.{FileVfs, DatabaseFile}` |

### Five-state SQLite locking

SQLite's file-level locking state machine is modelled at `core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (read)
    Shared --> Reserved: acquire_reserved (write intent)
    Reserved --> Pending: acquire_pending (await exclusive)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE` match
the byte-offset constants in the SQLite file-format spec so the
on-disk layout round-trips with C-SQLite.

## L1 — pager (actor)

The pager owns the page cache and the WAL / rollback journal. It runs
as a supervised actor — every read / write / `begin_tx` / `commit`
goes through a typed mailbox, which means:

- Concurrent readers share a snapshot via the WAL without blocking.
- A malformed request never panics the actor — invariant checks run
  before the mutation commits.
- Checkpointing runs on its own sibling actor; backpressure travels
  via the actor's mailbox size, not a global mutex.

## L2 — record layer

Varint-encoded records with SQLite's "type affinity" coercion rules
(`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). Collation is
pluggable via the `Collation` record struct (`CollationKind`,
`UserCollationFn`, and `CollationRegistry`); `BINARY`, `NOCASE`, and
`RTRIM` ship in-tree.

## L4 — VDBE

The VDBE is a register-SSA bytecode virtual machine — the same
abstract machine SQLite's C implementation uses. Programs compiled by
L5 run on L4 via `PreparedStatement.step()`, which returns one of:

```verum
public type StepResult is
    | Done                              // statement complete
    | Row(reg_start: Int, n_cols: Int)  // row start + column count; call column(i) to read
    | Yield                             // coroutine yield (recursive CTE, triggers)
    | ExecError(code: Int, msg: Text);  // extended SQLite error code + message
```

The optional SSA pipeline lifts a register program with
`lift_vdbe_to_ssa(&program)`. It returns `Result<SsaProgram, Text>`.
A successful program can be optimized or passed to `lower_ssa_to_vdbe`.
At a branch or loop, a register read uses the value from the edge that
actually entered the block. A register read before its first write uses
its initial value from `VdbeState`. Fresh states initialize registers to
SQL `NULL`, and `set_reg` can supply an explicit input before execution.
Lifting returns an error with the instruction address when it encounters
an unsupported operation, such as a positional parameter binding.

### Built-in SQL functions and distribution metadata {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` organizes SQLite's built-in SQL function catalogue behind a single wire-code authority (`builtins.registry`) and dispatcher (`builtins.dispatch.eval_scalar`):

| Module | Coverage |
| --- | --- |
| `builtins.registry` | `ScalarKind` wire-code bijection (`kind_code` / `kind_from_code`), case-insensitive `kind_from_name` aliases (`substring`, `power`, `ceiling`), `Arity` validation, and `AggregateKind` taxonomy |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` routing VDBE `ScalarFn` opcodes across string, numeric, math, metadata, and datetime families (including `KNotLike` inversion and `KAbs` `Int64.MIN` overflow errors) |
| `builtins.string_fns` | `length`, `lower`/`upper`, 1-indexed `substr`, 1- and 2-argument `trim`/`ltrim`/`rtrim`, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (with `ESCAPE`), `glob`, and `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, scalar `min_var`/`max_var`, `iif`, `RngState` (`random`/`random_blob`), `zero_blob`, and `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | IEEE math built-ins (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, trig, inverse trig, hyperbolic, `degrees`/`radians`) with domain-error `RNull` semantics |
| `builtins.aggregate_fns` & `builtins.window_fns` | Stateful accumulators for `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG`, and frame window functions (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` & `builtins.meta_fns` | Proleptic Gregorian `Calendar`/Julian conversions, ISO-8601 parsing, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, date modifiers, `typeof_value`, version strings, and `MetaCtx` DML counters |
| `builtins.json_fns` & `builtins.json_path` | JSON1 parsing/validation/extraction (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), path grammar (`parse_path`), pure mutators (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`), and RFC 7396 `apply_patch` |

Sibling build metadata lives under `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, case-insensitive `feature_enabled`/`feature_lookup`, with `ENABLE_LOAD_EXTENSION` off by default), and `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — SQL frontend

Classic pipeline: lexer → parser → AST → resolver (name binding +
type affinity) → planner (search-space cost model) → codegen
(VDBE bytecode). Supported SQL surface:

| Category | Surface |
|----------|---------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (joins, subqueries, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Expressions | arithmetic, comparison, `IS NULL`, `IN (…)`, `CASE … WHEN`, built-in scalar fns |

The native SQL parser accepts `ON CONFLICT … DO NOTHING` and
`ON CONFLICT … DO UPDATE SET …` in an `INSERT`. It preserves the order of
conflict clauses, their `WHERE` predicates, and expressions such as
`excluded.name`. Executing either form through the native database returns
a planning error before any rows change.

Extended SQL features (recursive CTE, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) are surfaced through the `core.database.sqlite.native`
catalogue — the engine recognises the keyword shapes and returns a
structured *unsupported feature* diagnostic so callers can detect and
fall back rather than crash mid-query.

## L6 — session

`SqliteNativeConnection` holds:

- the open `SqliteFile` (via L0)
- the pager handle (actor ref)
- a `SchemaCache` — in-memory catalog of tables / indexes / triggers,
  updated by DDL
- transaction state (`TxState` tracking `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` borrows the original SQL from the compiled
program. It preserves whitespace and comments across statement resets.
SQLite resolves each table name against the connection's catalog when it
prepares a statement. Reads, inserts, updates and deletes address the rows of
that table. A compound query can read several tables on the same connection.
Each prepared statement reads a snapshot of the in-memory rows for its table
roots. Closing or reopening a cursor preserves the statement's changes.
After a manual writer reaches `StepResult.Done`, pass the statement to
`Database.flush_statement`. It returns the statement on success. A failed
statement leaves the connection's rows intact. If another statement has
changed the same root, prepare the writer again from the latest rows.

The connection's transaction API restores its in-memory rows on rollback
and retains them on commit. The in-memory cursor identifies a table row by
its position. Deleting a preceding row can change the row's reported ROWID.

### Virtual table providers

A provider implements `VirtualTable` from `core.database.sqlite.native.vtabs.protocol`.
Its `create` and `connect` methods return a `VtabSchema` describing the columns,
their affinities and which columns are hidden. In `best_index`, the provider reads
the constraints and requested ordering from `IndexInfo` (using helpers from
`vtabs.index_info`: `add_constraint`, `add_order_by`, `use_constraint`, `op_name`,
and `count_usable`). For each constraint it accepts, it sets the corresponding
`constraint_usage` entry. A positive `arg_slot` assigns a one-based argument to
the cursor's `filter` method. Zero leaves the constraint unused. Set `omit` only
when the cursor enforces the constraint itself.

`vtabs.registry` maintains per-connection module bindings (`registry_with_builtins`
pre-registers `dbstat`, `generate_series`, `pragma_table_info`,
`pragma_index_list`, `pragma_index_info`, `pragma_foreign_key_list`, `json_each`,
and `json_tree`, and supports case-insensitive `find` plus user `register`).
Built-in virtual-table implementations ship under `core.database.sqlite.native.vtabs`:
`generate_series` (ascending/descending integer sequences with hidden `start`/`stop`/`step`),
`csv` (RFC-4180 `parse_row_at`/`parse_all`, `options_tsv`, header-aware `infer_schema`,
and `CsvCursor`), `dbstat` (per-page statistics schema and cursor), `json_each`
(`json_each` immediate-child and `json_tree` recursive cursors), `pragma_table`
(schema/cursor wrappers for introspection PRAGMAs), `rtree` (in-memory N-dimensional
spatial index), and `fts5` (multi-segment inverted-index full-text search with
`simple`, `porter`, `unicode61`, and `trigram` tokenizers, level compaction via
`merger`, `MATCH` query evaluation with BM25 ranking, tombstone DML reclamation,
and `highlight`/`snippet`/`bm25_for_row` helpers).

### Loom runtime, maintenance, and verification subsystems {#loom-subsystems}

Additional standalone pure-Verum subsystems under `core.database.sqlite.native` cover query planning, views, statistics, triggers, online backup, integrity checks, vacuuming, hook dispatch, deterministic simulation, and differential testing:

| Subsystem | Modules | Surface |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | `AccessMethod` cost models (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, `PredicateKind` selectivity combinators, `greedy`/`dp_choose` join ordering, and `ExplainBuilder` |
| **`views`** | `spec`, `store` | `ViewDef` metadata (temporary/schema scope and explicit column alias arity) and per-connection `ViewStore` registration (`add` with `IF NOT EXISTS` handling, `lookup`, `names`, and `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | `sqlite_stat1` prefix-duplicate tables (`Stat1Row`, `Stat1Table`), `sqlite_stat4` cumulative sample histograms (`Stat4Histogram`), multi-table `AnalyzeEngine` state machine, and `PredicateShape` selectivity estimation (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (including `UPDATE OF` column filters), `TriggerStore` lookup and drop, `RowBinding` `OLD`/`NEW` validation, `RAISE(...)` conflict actions, and recursion depth guards |
| **`backup`** | `state`, `policy`, `progress` | `BackupEngineHandle` phase state machine (`Initialised` → `Streaming` → `Done`/`Failed`) with reread rollback, `ThrottlePolicy` implementations (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`), and `ProgressTracker` ETA snapshots and single-line `render` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Fifteen-variant `IntegrityError` taxonomy across five `ErrorClass` buckets, `CheckMode` filtering (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), `IntegrityReport` tallying, and phased `IntegrityEngine` execution |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | `AutoVacuumMode` / `VacuumOp` permission matrix (`NONE`, `FULL`, `INCREMENTAL`), LIFO `IncrementalSession` freelist trimming, `Relocator` page-pointer remapping, and full-VACUUM `Engine` phase machine |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), `HooksEngine` slot-swap handle registration across six hook kinds, and `HookCallbacks` typed dispatch across all eight hook slots |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | Reproducible xoshiro256** `DstSeed`, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (`FaultPowerLoss` precedence), `DstGenerator`, durability/atomicity `Oracle`, `DstHarness`, and storage-agnostic `bridge.drive` (execution-replay mode while pager-level VFS fault injection remains in progress) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | `DifferentialCase` setup/mode definitions, `RunResult` row and side-effect snapshots, four-mode `compare` (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`), and `DifferentialOracle` divergence summaries |
| **`auth`** | `action`, `decision`, `dispatch` | `AuthAction` formatting and DML/DDL/meta/read predicates, `AuthDecision` precedence (`Deny > Ignore > Allow`), and `Authorizer` with built-in `AllowAll`/`AuthReadOnly` hooks |
| **`bind`** | `error`, `param`, `index`, `bindset` | `BindError` SQLite codes, six-variant `TypedParam` (including `TpZeroBlob`), five-form `ParamIndex` slot deduplication, and `BindSet` bind/reset/clear enforcement |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | `ExportValue` SQL literal rendering and `from_sql_value` L6 bridge, dependency-ordered `dump_schema`, `DfInsert`/`DfCsv`/`DfJsonl` row emitters, and quote/comment-aware `RestoreEngine` |
| **`uri`** | `decode`, `params`, `parser` | RFC 3986 `percent_decode`, `UriOpenMode`/`CacheMode`/`UriParams` query-bag merging, and `file:` URI parsing |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | `TextEncoding` SQLite constants, UTF-8/UTF-16LE/UTF-16BE BOM sniffing, and BOM-less null-byte encoding heuristics |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | Millisecond `DatetimeInstant`, Fliegel–Van Flandern Julian conversions, ISO-8601 parsing/rendering, 14 SQLite date modifiers, and `strftime` formatting |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | `QueryPlanTree` forests, `VdbeExplainTable` opcode tables, and CLI-compatible `format_query_plan`/`format_vdbe` renderers |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Seven `LimitDimension` caps, `Permissive`/`SoftWarn`/`Strict` policies, `BreachJournal`, and `LimitTracker` quota checks |
| **`sql_render`** | `literal`, `expand`, `normalize` | SQL literal escaping, positional/numbered `?` placeholder expansion (`sqlite3_expanded_sql`), and plan-cache query normalization (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag`, and per-schema `TxnEngine` tracking across attached databases |
| **`column`** | `spec`, `value`, `coerce`, `row` | `ColumnSpec`/`ColumnSpecList` metadata, five-class `ColumnValue`, SQLite `to_int64`/`to_double`/`to_text`/`to_blob` coercions, and `ResultRow` accessors |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Six `JournalMode` variants (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), crash-safety and concurrency predicates, and `TransitionPlan` step sequencing |
| **`lockfile`** | `region`, `state`, `transition` | SQLite 1 GiB byte-range lock constants (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), five-state `LockState` hierarchy, and `LockTransitionPlan` legality/op derivation |
| **`log`** | `level`, `record`, `sink`, `engine` | `SqliteLogLevel` mapping (`notice`/`warning`/`error`), `LogSink` threshold filters, and `LogEngine` bounded ring-buffer dispatch (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Quote-, comment-, and `CREATE TRIGGER ... BEGIN ... END;` depth-aware `sqlite3_complete_bytes` SQL statement completeness scanner |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), DST `WaitForGraph` cycle detector, ABA-stamped LIFO `DbConnectionPool`, WAL `SnapshotTable`, and `ThreadSafetyMode` markers |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | Per-plan-node `NodeStatTable`, per-opcode `OpStatTable`, `ProfileSession` execution stack, and `EXPLAIN ANALYZE` text renderer |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | `sqlite_autoindex_<table>_<n>` generator, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`), and `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | High-water `StatusCounter`/`CounterPair` and SQLite C-API telemetry (`DbStatus`, `ProcessStatus`, `StmtStatus`) with isolated `read_and_reset` |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | B-tree page utilization rows (`DbStatTable`), `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` schema sets, and streaming `generate_series` (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | N-dimensional `BoundingBox` geometry, leaf/interior `RNode` cover MBBs, Guttman `quadratic_split`, `RTree` insert/search/delete, and `RangeQuery` modes |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Virtual-table `DistinctHint` codes, `sqlite3_vtab_in_first`/`_in_next` iterators, `NoChangeSignal`, `OnConflictAction`, and `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | `SQLITE_CONFIG_*` and `SQLITE_DBCONFIG_*` opcode taxonomies, typed `ConfigValue` coercions, and pre-init/running/shutdown `ConfigEngine` phase gates |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode` (`ro`/`rw`), `BlobError` codes, `BlobHandle` bounds/reopen tracking, and `BlobEngine` read/write validation |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Default `sqlite3_<stem>_init` symbol derivation, independent C-level/SQL-level `LoadExtPolicy` toggles, `AutoExtensionRegistry`, and `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Resumable Bulk Update `RbuStage` (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), monotonic `BpProgress` counters, outcomes, and `Rbu` handles |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | `SQLITE_RECOVER_*` options (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), `RecoveryStats` counters, outcomes, and URI/callback `Recover` handles |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | 48-byte dual-copy `WalIndexHeader` serialization, 8192-slot `HashGroup` page-to-frame tables, 5-slot `ReaderMarks` low-water tracking, and `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | SQL grammar, file-format byte, and WAL-frame mutators (`Mutator`), aging `Corpus`, and signature-deduplicating `CrashBucket` |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Frozen VDBE `OpcodeKind` wire/name table, `OperandShape` slot layouts, purity/DML/hoist `Effects`, and `OpcodeErrorCode` → `OpcodeDbError` mapping |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | SQLite C-API `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`), and `SQLITE_INDEX_CONSTRAINT_*` codes |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Canonical wire-format reference vectors for 1–9-byte varints, record serial types, WAL running checksums, and B-tree leaf/interior cells |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | SQL window frame units (`ROWS`/`RANGE`/`GROUPS`), bounds, `EXCLUDE` policies, `is_well_formed` validation, and whole-partition fast-path predicates |
| **`errors`** | `code`, `message`, `engine` | Primary and 32-bit `ExtendedCode` packing (`ExtIoErrRead`/`Write`), `SqlErrorMessage` parse offsets/system errno, and `sqlite3_err*` accessors |
| **`changes`** | `counter`, `engine`, `snapshot` | Per-connection `ChangeCounter` (direct + auxiliary rows, `last_insert_rowid`), 32/64-bit `sqlite3_changes*` wrappers, and `ChangeSnapshot` deltas |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, SQLite progressive backoff schedule (`sleep_ns_for_attempt`), and single-slot `BusyEngine` handler replacement |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`), and `CloseEngine` `SQLITE_BUSY` vs `close_v2` drain semantics |
| **`deserialize`** | `flags`, `image`, `engine` | `SQLITE_DESERIALIZE_*` `FlagSet`, 1-based page `DbImage`, zero-padding `SerializeEngine`, and `DeserializeEngine` validation/RO precedence |
| **`memory_stats`** | `counter`, `engine`, `release` | `MemoryCounter` soft/hard heap limits, `sqlite3_memory_used`/`highwater` reset wrappers, and `RelaxationAttempt` release quota tracking |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | `AutoVacuumRequest` free-fraction computation, `DecisionOutcome` (`default_policy`/`threshold_policy`), and `AutoVacuumEngine` callback invocation |
| **`backup_api`** | `handle`, `outcome`, `request` | `BackupHandle` page-count progress tracking, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`), and `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Well-known SQLite pointer tags (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer`, and 1-based tag-gated `BindPointerEngine` |
| **`changegroup`** | `group`, `ingest`, `outcome` | Schema-aware `Changegroup` table/size tracking, `IngestKind` (`IkBuffered`/`IkIterator`), and `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`) column-table predicates, `IteratorState`, `FilterVerdict`, `ApplyFlags`, and `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | `AutoCheckpoint` page-threshold triggers (1000-page default), `CheckpointProgress` remaining-frame calculation, and `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | `AuxRegistry` per-argument handle slots, `FnResult` variants, and `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | `CollationSpec` UTF-8/UTF-16/lazy descriptors, `NeededHook`/`NeededOutcome`, and `validate` encoding checks |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec`, and `validate_n_arg` (`-1..=127`) checks |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), `CteDefinition` column/recursive metadata, and `WithClause` lookup/duplicate checks |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), typed `ExecRow`/`ExecColumn` records, and `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | `FileCtrlOp` (`SQLITE_FCNTL_*`) codes/writability, `FileCtrlRequest`, and `FileCtrlResult` VFS-chain cascade (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | `FilenameHandle` sidecar derivation (`-journal`, `-wal`, `-mj`), ordered `UriParameters`, and `sqlite3_uri_{parameter,boolean,int64,key}` accessors |
| **`finalize`** | `action`, `outcome` | `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) binding-preservation rules and `FinalizeOutcome` sticky-last-step error collapsing |
| **`free_api`** | `ptr`, `engine` | `OpaqueHandle` NULL sentinels and `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) with hard-limit OOM preservation |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), 8-byte header / 4-byte slot trunk capacity (`max_leaves_in_trunk`), and `TrunkHeader` geometry |
| **`fts5_api`** | `api`, `registration` | `Fts5Api` vtable version gating (`iVersion >= 3` for v2 tokenizers) and duplicate-checked `Fts5Registry` tokenizer/auxiliary-function tables |
| **`fts5_ranking_api`** | `params`, `score` | `Bm25Params` (`k1=1.2`, `b=0.75`) validation and `idf_rank`, `term_score`, `accumulate`, and inverted `sqlite_polarity` BM25 scoring |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | `JoinKind` preservation/reorder gates, `JoinAliasPair` ON/NATURAL builders, and `JoinStrategy` (`JsLeftThenRightFillup` for FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (`VIRTUAL` default vs `STORED` disk-consuming) and `GeneratedColSpec` constraint eligibility (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | `ResultMatrix` header/row storage (`(nRow + 1) * nColumn` flattened cells) and `sqlite3_get_table` / `sqlite3_free_table` arity validation |
| **`having_clause_api`** | `reference`, `rule` | `ExprRefKind` classification and `HavingClauseVerdict` (`classify`) rejecting bare columns and GROUP BY-less non-aggregate HAVING clauses |
| **`hot_journal_detector`** | `signal`, `verdict` | `HotJournalSignal` probes and five-state `HotJournalVerdict` (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) replay decisions |
| **`identifier_quote_api`** | `style`, `classify` | `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``) escape rules, delimiter `classify`, and `bare_is_valid` identifier grammar |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`) ASC/DESC resolution, `compare_null_vs_val`, and `KeyColumn` sort/collation builders |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), `IndexDescriptor` coverage/formatting, and `CostAdjustment` planner ranking |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) and idempotent `InitEngine` / `drive_full` subsystem bring-up |
| **`integer_overflow_api`** | `policy`, `arithmetic` | `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) defaults and exact `Int64` `add`/`sub`/`mul`/`div`/`neg` overflow probes (including `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Eight-variant `FindingKind` structural/logical severity ranks and `WalkerIntegrityReport` `PRAGMA integrity_check` line accumulation |
| **`interrupt`** | `token`, `engine` | `InterruptReason`/`InterruptToken` state machine (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted`, and `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | Monotonic nanosecond `Deadline` (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) and fire-once `DeadlineEngine` tick driver |
| **`io_methods`** | `method_set`, `version` | `sqlite3_io_methods` v1/v2/v3 capability sets (`supports_wal`, `supports_mmap`) and `IoMethodsVersion` consistency validation |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), `StmtCursor` terminal guard, and `step_once`/`collect_all` drivers |
| **`journal_header_api`** | `constants`, `header` | 28-byte rollback-journal header magic (`0xD9D505F920A163D7`), power-of-two sector/page validation, and `0xFFFFFFFF` unknown-length sentinel |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Five `JsonFnKind` purity/output classes and the 16-function SQLite JSON1 `FnEntry` registry with fixed/variadic arity checks |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` vs recursive `json_tree`), `JsonTypeName` container/scalar predicates, and 8-column `WalkRow` metadata |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`) and `JsonPath` well-formedness, wildcard detection, and concrete-path gates |
| **`json_subtype`** | `tag`, `dispatch` | `'J'` (`0x4A`) subtype tag, `JsonbKind` 4-bit nibbles (`0x0..0xF`), and `FunctionFlags` subtype propagation/stripping rules |
| **`jsonb_binary_format`** | `element`, `header` | 13-variant `JsonbElementType` nibble taxonomy and 1-byte inline / 1-2-4-8-byte extended JSONB `Header` codec with empty-payload checks |
| **`keyword_api`** | `table`, `engine` | Stable uppercase SQLite keyword table (`keywords`, `keyword_count`) and case-insensitive length-bounded `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), grammar-position usability, and case-insensitive `find` |
| **`limits_api`** | `category`, `budget` | All 12 `SQLITE_LIMIT_*` categories, `default_hard_max` caps, and per-connection `LimitBudget.sqlite3_limit` query/lower/clamp semantics |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (120 KB default, two-size mode, slot fit checks) and `LookasideStats` hit-rate, exhaustion, and peak tracking |
| **`malloc_fault_injection`** | `schedule`, `engine` | Deterministic ENOMEM test schedules (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) and `FaultEngine.tick` fault counter |
| **`master_btree_meta`** | `meta`, `row` | Database header `MetaSlot` indices (`0..7`, `15`), `WITHOUT ROWID` schema-format checks, and `sqlite_schema` `SchemaRow` / autoindex predicates |
| **`math_fn_package`** | `kind`, `registry` | Seven SQLite math-function groups (`MathKind`) and the 30-entry `MathEntry` registry with variadic `log` arity lookup |
| **`mem_methods`** | `vtable`, `stats`, `engine` | `sqlite3_mem_methods` viability checks (`is_viable`/`missing_methods`), `MemMethodStats` accounting, and 8-byte `default_roundup` |
| **`memdb_vfs_api`** | `policy`, `uri` | `MemdbPolicy` max-size/immutable caps (`fits`, `set_max_bytes`) and `MemdbOpenSpec` `:memory:` / `file:/memdb` URI cache-mode parsing |
| **`mmap_region_api`** | `policy`, `region` | `MmapPolicy` `SQLITE_MAX_MMAP_SIZE` ceiling clamping and `MmapRegion` offset/range containment and overlap geometry |
| **`mutex`** | `kind`, `state`, `methods` | Eleven `MutexClass` SQLite codes, `MutexState` fast vs recursive ownership rules, and `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) and `MutexAssertEngine` `sqlite3_mutex_held` / `sqlite3_mutex_notheld` debug checks vs release no-ops |
| **`next_stmt`** | `stmt_list`, `engine` | Insertion-ordered `StmtList` live-statement registry and `sqlite3_next_stmt` / `walk_all` connection statement traversal |
| **`omit_join_ordering`** | `reason`, `lattice` | Seven reorder-barrier `Reason` variants (`CROSS JOIN`, outer joins, materialized CTEs) and bitmap lattice `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | `SQLITE_OPEN_*` `OpenV2Flags` validation, `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) resolution, and `OpenResult` outcomes |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) and `OsInitEngine` idempotent `sqlite3_os_init` / `sqlite3_os_end` call tracking |
| **`overflow_page_api`** | `layout`, `chain` | 4-byte overflow-page header geometry (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) and `OverflowCursor` page counts |
| **`page_struct`** | `extra`, `page` | `SQLITE_CONFIG_PCACHE_HDRSZ` 8-byte `round_up` alignment (`ExtraSlot`) and `PcachePage` allocation/extra-slot predicates |
| **`pager_state_machine`** | `state`, `transition` | Seven `PagerState` lock/read/write invariants and `PagerEvent` `step` transitions (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | `PartialIndexSpec` predicate/arity metadata and three-valued `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) classification |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | `PageSlot` pin/dirty/evictable flags, LRU `PCache` eviction/truncation, and `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` facade |
| **`pcache_dirty_list`** | `state`, `list` | Four-state `DirtyState` (`clean`/`dirty`/`writing`/`pinned`) and MRU/LRU `DirtyList` `touch`, `first_evictable`, and flush counting |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), `sqlite3_pcache_methods2` `PcacheMethodSet` viability, and `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Five `PragmaCategory` mutability classes and canonical SQLite PRAGMA table (`all_pragmas`, case-insensitive `find`) |
| **`prefix_like_opt`** | `pattern`, `range` | `LIKE`/`GLOB` literal-prefix extraction (`extract_prefix`, `is_pure_literal`) and half-open `[lo, hi)` `PrefixRange` planner bounds |
| **`prepare`** | `flags`, `request`, `result` | `SQLITE_PREPARE_*` v3 flags (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), `PrepareApiVersion` requests, and `PrepareResult` status helpers |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), `PreupdateContext` rowid/column tracking, and `ValueView` (`old`/`new`) access guards |
| **`printf_api`** | `conv`, `builder`, `engine` | SQLite `printf` conversion specs (`%q`/`%Q`/`%w`/`%z`), bounded `PrintfBuilder` formatting, and `PrintfEngine` counters |
| **`prng`** | `seed`, `arc4`, `engine` | `PrngSeed` initialization, deterministic `Arc4State` keystream generator, and `PrngEngine` byte/int64 draws with `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | `ProgressHandler` N-op intervals, `ProgressTick` interrupt decisions, and `ProgressEngine` VM-opcode callback accounting |
| **`pushdown_filter_api`** | `target`, `eligibility` | `PushdownTarget` subquery/view kinds and `PushdownEligibility` planner rules blocking `LIMIT`, window functions, or `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | 21-rule `FlatteningRule` catalog and `FlattenContext` preconditions gating subquery flattening into the outer query |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) and `HoistPlan` loop-invariant lifting decisions |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (`zero`/`negative`/`positive` noop checks) and `RandomnessEngine` `drive` reseed/fill accounting |
| **`rebaser`** | `config`, `handle`, `outcome` | `PriorRebase` changegroup payload config, `Rebaser` configure/note/release lifecycle, and `RebaseOutcome` status codes |
| **`recursive_cte_queue`** | `mode`, `queue` | BFS/DFS `TraversalMode` properties and `WorkQueue` enqueue/dequeue/peek/high-water accounting for recursive CTEs |
| **`release_memory_global`** | `request`, `engine` | `ReleaseRequest` byte-budget checks and `ReleaseMemoryEngine` `sqlite3_release_memory` reclaimable-pool accounting |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), `ResultPayload` scalar/blob/zeroblob kinds, and `ResultEngine` subtype/overwrite slots |
| **`returning_clause_api`** | `spec`, `row`, `engine` | `ReturningSpec` `*`/column/rowid/expression projections, `ReturningRow` cells, and `ReturningEngine` arity-checked row emission |
| **`row_value_api`** | `shape`, `compare` | `RowShape` scalar/tuple arity matching, `CmpOp` null-safe/ordering ops, and three-valued `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) logic |
| **`rowid_api`** | `kind`, `policy` | `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) capabilities and monotonic/rescan `scheme_for` allocation policies |
| **`rtree_geom`** | `verdict`, `registration` | `RtreeVerdict` (`outside`/`partial`/`inside`) pruning predicates and `(name, kind)`-deduplicated `GeomRegistry` callbacks |
| **`rtree_index_info`** | `bbox`, `node` | N-dimensional `RtreeBBox` well-formedness/intersection/extent geometry and R-tree node fanout/underfull/overfull page thresholds |
| **`savepoint_ops_api`** | `op`, `stack` | `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) predicates and `SavepointStack` nested unwinding semantics |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | `SQLITE_SCANSTAT_*` field taxonomy, `FetchRequest`/`ScanValue` shape matching, and `ResetEngine` counter resets |
| **`schema_migration_state`** | `phase`, `session` | Seven-phase `Phase` (`init`..`done`/`failed`) lock/transition rules and `MigrationSession` row/index progress tracking |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), known app-IDs, and read-only/writable `VersionEngine` |
| **`session_api`** | `handle`, `op`, `outcome` | `SessionHandle` table attachment, 12 `SessionOp` producers/mutators, and normalized `SessionOutcome` status helpers |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), rowid/virtual eligibility, and `SessionAttach` recording rules |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) and R-tree (`_node`/`_rowid`/`_parent`) shadow-table naming |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Five-subsystem `init_order`/`shutdown_order` teardown, `ShutdownPhase` tracking, and `ShutdownEngine` micro-steps |
| **`sleep_api`** | `request`, `engine` | `SleepRequest` noop/nanosecond conversion and `SleepEngine` `sqlite3_sleep` floor-clamping accounting |
| **`snapshot_api`** | `handle`, `op`, `result` | WAL-watermark `SnapshotHandle` ordering/freeing, 6 `SnapshotOp` predicates, and `SnapshotOrder`/`SnapshotResult` codes |
| **`snapshot_isolation_api`** | `handle`, `level` | WAL generation/cookie `SnapshotIsolationHandle` comparison and `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` rules |
| **`soft_heap`** | `limit`, `pressure`, `engine` | `SoftHeapLimit` high-water tracking, `PressureCallback` events, and `SoftHeapEngine` reclaim/hard-limit admission |
| **`sorter_api`** | `state`, `pma`, `engine` | Four-state `SorterState`, `PmaRun` spill descriptors, and `SorterEngine` auto-spill/merge/drain driver |
| **`sqlar_api`** | `compress`, `entry` | `CompressionDecision` (`too-small`/`store`/`compress`) threshold logic and `SqlarEntry` file/dir/ratio helpers |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Plain vs window `CallbackSlot` (`xStep`/`xFinal`/`xValue`/`xInverse`) rules and `AggState` live-window accounting |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `SQLITE_STMTSTATUS_*` `StmtCounters`, `busy`/`readonly`/`explain` flags, and `SqlView` original/expanded/normalized SQL |
| **`stmt_param_mapping`** | `form`, `mapping` | `?`/`?NNN`/`:name`/`@name`/`$name` `StmtParamForm` taxonomy and 1-based `Mapping` slot allocation/resolution |
| **`strcmp_api`** | `compare`, `glob`, `like` | Iterative `sqlite3_stricmp`, bounded `sqlite3_strnicmp`, case-sensitive `sqlite3_strglob`, and escaped `sqlite3_strlike` |
| **`subjournal_api`** | `mark`, `record` | `SubjMark` savepoint rollback/truncation points and `SubjRecord` on-disk length (`4 + page_size`) and byte offsets |
| **`subprograms`** | `program`, `recursion`, `registry` | Trigger/CTE `SubProgram` metadata, `RecursionGuard` depth/cycle limits, and `SubProgramRegistry` table invalidation |
| **`table_metadata`** | `column_info`, `query` | `ColumnInfo` consistency & SQLite `affinity_hint` rules and `TableColumnQuery`/`QueryOutcome` lookup wrappers |
| **`temp_path`** | `slot`, `engine` | `PathSlot` pre-init freeze guard and dual-slot `TempPathEngine` (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | 29-variant `TestCtrlOp` (`SQLITE_TESTCTRL_*`) production-safety predicates and `TestControlEngine` call tracking |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | Stratum `CoverageReport`, `DiffResult` comparison modes, `StepClock`/`DstLedger`, `PropertyMutator` fuzzers, and byte vectors |
| **`threadsafe`** | `mode`, `engine` | `TsMode` (`single-thread`/`multi-thread`/`serialized`) codecs and downgrade-only `ThreadsafeEngine` policy |
| **`token_kind_api`** | `kind`, `properties` | 13-class SQL `TokenClass` taxonomy (`meaningful`/`literal`/`comment`) and `TokenSpan` byte-range helpers |
| **`tokenizer_interface_api`** | `method`, `token` | FTS5 `TokenizerMethod` (`xCreate`/`xDelete`/`xTokenize`), `xTokenize` mode flags, and `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | `SqliteTraceEvent`/`TraceMask` builders, typed `TracePayload` records, and `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | Deprecated `sqlite3_trace`/`sqlite3_profile` `LegacyHookKind` and `LegacyTraceEngine` slot dispatch |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `SQLITE_TRACE_*` `TraceEventMask`, `CallbackSpec` null checks, and `TraceEngine` delivered/dropped accounting |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `BEFORE`/`AFTER`/`INSTEAD OF` `TriggerTiming`, `TriggerEvent` `OLD`/`NEW` visibility, and `TriggerSpec` builders |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Seven-phase `TpcPhase` recovery rules and multi-DB `TpcCoordinator` commit/sub-journal/master-journal unlinking |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` `BeginMode`, `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`), and `TxnOutcome` codes |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | `PRIMARY KEY`/`UNIQUE` rules, five `UniqueFkAction` referential actions, and `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` `LockStyle` properties and `FsCapabilities` lock-style resolver |
| **`unlock_notify`** | `request`, `engine` | `RegistrationRequest` registration/cancellation and `UnlockNotifyEngine` cycle-detecting deadlock rejection (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `UPDATE ... FROM` `SourceKind` (`table`/`subquery`/`cte`/`vtab`) and `UpdateFromSpec` self-join well-formedness |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), `ConflictTarget` partial predicates, and `UpsertClause` builders |
| **`utf16_codec`** | `byte_order`, `codec` | `ByteOrder` (`LE`/`BE`) pair-swapping, `encode_u16`/`decode_u16`, and UTF-16 code-unit length helpers |
| **`vacuum_into_api`** | `mode`, `spec` | `VacuumMode` (`in_place`/`into`) lock/concurrency rules and `VacuumSpec` attached-DB/target validation |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), `SqliteApiValue` flags (`frombind`/`nochange`/`subtype`), and `sqlite3_value_*` accessors |
| **`value_dup_api`** | `handle`, `registry` | `DupHandle` lifetime tracking and `DupRegistry` `sqlite3_value_dup`/`sqlite3_value_free` double-free checks |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | `MemKind` SQL type codes, mutually exclusive `MEM_*` ownership bitmaps, and `MemCell` reset/consistency guards |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Pure structural invariants for B-tree ordering/fill, SQLite header layout, join/aggregate semantics, VDBE tag lattices, and WAL recovery |
| **`version_api`** | `identity`, `compile_option`, `engine` | `LibVersion` numeric/text formatting, case-insensitive `OptionRegistry`, and `sqlite3_libversion`/`compileoption_*` facades |
| **`vfs_api`** | `entry`, `registry` | `VfsEntry` lookup matching and `VfsApiRegistry` `register`/`find`/`unregister` default-VFS promotion |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), 32 KiB regions, and 8-slot `SQLITE_SHM_*` lock validation |
| **`view_variants_api`** | `scope`, `spec` | `ViewScope` (`main`/`temp`/`attached`) persistence rules and `ViewSpec` column-alias/IF NOT EXISTS specs |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) and `VtabColumnSpec` `SELECT *`/PK eligibility |
| **`vtab_collation`** | `lookup`, `engine` | `CollationTable` per-constraint lookup and `sqlite3_vtab_collation` / `BINARY` fallback accessors |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` from `bHandle`) and `VtabInRegistry` `sqlite3_vtab_in` dispatch state |
| **`vtab_module`** | `method_set`, `version` | `VtabModuleMethodSet` mandatory-slot viability, eponymous detection, and `iVersion` 1–4 consistency checks |
| **`wal2_mode_api`** | `slot`, `engine` | Dual-slot `WalSlot` (`wal-0`/`wal-1`) roles and `Wal2Engine` single-writer rotation and checkpointing |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | WAL 32B/24B header sizes, LE/BE magics, power-of-two page sizes, commit-frame checks, and salt matching |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult`, and step-by-step `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | `TermOp` sargability, cursor-bitset `WhereTerm` scope/join-equality rules, and `WhereClause` term statistics |
| **`where_loop_cost_model`** | `logest`, `loop_` | Fixed-point `logest` arithmetic (`from_int`/`mul`/`div`/`add`) and `WhereLoop` cost/cardinality/dominance selection |
| **`win32_vfs_paths`** | `kind`, `prefix` | Win32 `PathKind` (`drive_absolute`/`unc`/`device`/...) and `MAX_PATH` (`>260`) `\\?\` / `\\?\UNC\` prefix decisions |
| **`window_partition_api`** | `boundary`, `runner` | `BoundaryVerdict` (`first`/`continue`/`boundary`) partition key comparison and `WindowRunner` row/partition tracking |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) and `FilterFrame` constraint/pushdown well-formedness checks |
| **`affinity_matrix_api`** | `affinity`, `classify` | SQLite §3.1 `MatrixAffinity` (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), STRICT rules, coercion priority, and case-insensitive `classify` |
| **`alter_table_api`** | `restriction` | `ALTER TABLE` `Rejection` taxonomy (`classify_add_column`/`classify_drop_column`) for PK/UNIQUE/NOT NULL/FK/view restrictions |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, reserved `main`/`temp` checks, and `AttachEngine` schema limits and case-insensitive lookup |
| **`authorizer_api`** | `decision`, `engine` | `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`) code round-trip and `AuthorizerEngine` slot lifecycle and prepare rejection |
| **`bind_blob_v2`** | `spec`, `engine` | `BindBlobSpec` 32-bit v1 / 64-bit v2 bounds and `BindBlobEngine` `sqlite3_bind_blob` status codes (`0`/`25`/`21`/`18`) and `bound_size` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name`, and 1-based `ParamTable` count/name/index lookups |
| **`bind_text_v2`** | `spec`, `engine` | `BindTextSpec` UTF-8/UTF-16 even-byte validation and `BindTextEngine` `sqlite3_bind_text` slot binding and rejections |
| **`bind_zeroblob`** | `spec`, `engine` | `ZeroBlobSpec` v1/v2 range validation, negative-v1 empty-blob clamping, and `LimitBudget`-bounded `ZeroBlobBindEngine` |
| **`bitvec_api`** | `node`, `bitvec` | 512-byte/4096-bit `NodeKind` (`leaf`/`hash`/`internal`) thresholds and `Bitvec` density and 126-element promotion |
| **`bitvec_test_api`** | `bitvec`, `harness` | Byte-rounded `PagerBitmap` (`get`/`set`/`clear`/`reset`) and `TestOp` duplicate/miss/population test harness |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) predicates and `ParsedCell` overflow and structural-invariant checks |
| **`changeset_apply_policy`** | `flags`, `policy` | `SQLITE_CHANGESETAPPLY_*` flags (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition`, and `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`), and `RowOp` (`INSERT`/`UPDATE`/`DELETE`) wire codes |
| **`checkpoint_frame_range`** | `range`, `session` | Inclusive 1-based `FrameRange` consumption and `CkptSession` state transitions, backlog, and progress ratio |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) and `CksmEngine` reserve-byte and `SQLITE_FCNTL_CKSM_FILE` verification passes |
| **`client_data`** | `registry` | `ClientDataRegistry` per-connection named handle slots (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear`, and `close` |
| **`collation_policy_api`** | `policy`, `compare` | `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) rules and byte-level `compare` with ASCII case-folding and trailing-space trimming |
| **`column_origin`** | `info`, `engine` | `ColumnOriginInfo` derived-expression checks and `ColumnOriginTable` `sqlite3_column_{database,table,origin,decltype}` accessors |
| **`column_text16`** | `view`, `engine` | `U16ColumnView` LE/BE byte and code-unit counts and `Text16Row` `sqlite3_column_text16`/`sqlite3_column_bytes16` accessors |
| **`commit_phasetwo`** | `phase`, `engine` | `CommitPhase` state machine and `CommitEngine` two-phase commit (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), rollback, and reset |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) and case-insensitive `SQLITE_*` flag lookup |
| **`create_table_default_cols`** | `implicit`, `infer` | Implicit `rowid`/`_rowid_`/`oid` alias rules and `CREATE TABLE ... AS SELECT` column inference and `_N` disambiguation |
| **`cross_db_ref_api`** | `reference`, `resolver` | `CrossDbTableRef` qualification/reserved-schema checks and `SchemaRegistry` `main → temp → attached` resolution |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, header/delimiter/quoting) and `infer_schema` `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | `BTREE_*` bitmask flags (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) and `CursorHint` (`RANGE`/`FLAGS`) codes |
| **`database_file_object`** | `handle`, `registry` | `FileObjectHandle` null/pointer checks and `FileObjectRegistry` per-schema `sqlite3_database_file_object` lookup |
| **`db_handle`** | `handle`, `engine` | `DbHandle` `main`/`temp`/attached schema metadata and `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` accessors |
| **`db_release_memory_api`** | `lookaside`, `engine` | `Lookaside` fixed-slab allocation/drain and `DbReleaseEngine` `sqlite3_db_release_memory` lookaside+page-cache reclamation |
| **`dbpage_vtab_api`** | `row`, `write_guard` | `DbPageRow` page-1/NULL checks and `WriteGuard` read-only, page-1 writable-schema, and active-txn write verdicts |
| **`declare_vtab_api`** | `declaration`, `engine` | `DeclarationText` `CREATE` shape checks and `DeclareVtabEngine` `sqlite3_declare_vtab` accept/reject cache |
| **`default_value_api`** | `current_marker`, `form` | `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) lengths and `DefaultForm` literal vs `ADD COLUMN` expression rules |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | `FkMode` (`IMMEDIATE`/deferrable) statement vs commit timing and `ViolationSet` pending/resolved commit safety |
| **`destructor_api`** | `kind`, `engine` | `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` `BindDestructorKind` round-trip and `DestructorEngine` invocation counts |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) and `resolve` identifier vs legacy-string fallback (rejecting `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | `KeepList` deduplication, `recommended_safe_keep`, and `DropPlan` `build_plan` keep/drop partitioning |
| **`eqp_node_emitter`** | `node`, `render` | `EqpNode`/`EqpTree` cycle-safe depth and child queries plus `\|--`-indented `render_line`/`render_all` |
| **`exec_row_callback`** | `row`, `verdict` | `ExecCallbackRow` arity/well-formedness checks and `CallbackVerdict` mapping non-zero returns to `SQLITE_ABORT` (`4`) |
| **`explain_opcode_dump`** | `row`, `formatter` | Eight-column `ExplainOpcodeRow` builders (`p1`–`p5`, optional comment) and pipe-separated shell `format_row` |
| **`expr_const_folding`** | `level`, `classify` | Four-tier `ConstLevel` meet lattice (`variable`..`compile_const`), deterministic-fn capping, and row-loop hoisting |
| **`expr_decorrelation`** | `position`, `eligibility` | `SubqueryPosition` semi-join/anti-semi-join/scalar shapes and `ExprDecorrelationVerdict` `classify` eligibility |
| **`expr_index_api`** | `expr_key`, `spec` | `ExprKey` (`column`/`expression`) tagging and `ExprIndexSpec` plain, mixed, and pure-expression index classification |
| **`expr_precedence_api`** | `op`, `level` | 32-operator `ExprOp` taxonomy, 11 SQLite precedence tiers (`1..11`), and `left`/`right`/`non` associativity |
| **`extended_codes`** | `state`, `engine` | `ExtendedCodeState` toggle and `sqlite3_extended_result_codes`/`project_code` primary 8-bit masking vs full code pass-through |

#### VFS flag and `a..c` single-file catalogues {#vfs-flags-and-a-c-catalogues}

| Group | Covered catalogues | Surface |
| --- | --- | --- |
| **L0 VFS flags** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, `SQLITE_IOCAP_*` atomic-write size classes, `SQLITE_LOCK_*` §7.4 transitions, 8-slot `SQLITE_SHM_*` / 32 KiB rounding, and `SQLITE_SYNC_*` bitmasks |
| **Aggregates, binding, and Bloom filters** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | `sqlite3_aggregate_context` slots, `xStep`/`xFinal`/`xValue`/`xInverse` hooks, monotonic `AUTOINCREMENT`, backup handle validation, parameter count/index/name/pointer-destructor/clear APIs, and Bloom FPR heuristics |
| **B-tree balance, seek ops, and busy backoff** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 B-tree invariants, `balance_quick`/`deeper`/`nonroot` strategy selection, `EQ`/`GE`/`LE`/`GT`/`LT` seek inversions, 12-step busy retry schedule, and `carray()` vtab filters |
| **PRAGMA gates and sizing** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | Offset-68 BE `application_id`, `auto_vacuum` empty-DB rule, `automatic_index` planner gate, `-2000` KiB / page `cache_size`, ASCII `LIKE` folding, `cell_size_check` `SQLITE_CORRUPT`, and `compile_options` availability |
| **SQL expressions, columns, and conflicts** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | Tri-valued `BETWEEN`/`CHECK` (`275`), `CASE` shapes, `char`/`unicode`/`hex`/`unhex`, column count/decltype/origin/type coercions, `UNION`/`INTERSECT`/`EXCEPT`, `concat_ws` NULL-skipping, and `ON CONFLICT` actions |

#### `d..j` single-file catalogues {#d-j-single-file-catalogues}

| Group | Covered catalogues | Surface |
| --- | --- | --- |
| **Connection introspection, errors, and memory release** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | `sqlite3_data_count` phases, dirty-page `cacheflush`, schema filenames & readonly reasons, per-connection memory release, `dbpage` write guards, 13 `SQLITE_DBSTATUS_*` codes, error byte offsets & `errstr` tables, and `sql`/`expanded_sql`/`normalized_sql` lifetimes |
| **PRAGMA gates, journal modes, and incremental vacuum** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | `data_version` change detection, `foreign_keys` / `defer_foreign_keys` commit gating, `freelist_count` fragmentation & vacuum advice, `incremental_vacuum(N)` step guards, six `journal_mode` profiles, exclusive-lock transition planning, and `journal_size_limit` truncation |
| **DDL/DML, foreign keys, views, and conflict verbs** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | `(N, M)` declared-type parser with >19-digit saturation, `sqlite3_drop_modules` keep-sets, `DROP VIEW [IF EXISTS]` checks, 7-phase trigger/FK write ordering, `PRAGMA foreign_key_check` rows, and `INSERT OR` conflict verbs (`1..5`) |
| **Expressions, planner hints, literals, and identifier hashing** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Datetime units/modifiers, §4.2 expression affinity & `COLLATE` precedence, `IN`-subquery materialization strategies, REAL-vs-INTEGER literal classification, case-insensitive `HashTable`, `INDEXED BY`/`NOT INDEXED` hints, and scan-hint bitmasks |
| **SQL functions, JSON aggregates, FTS5, and virtual tables** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | `printf`/`format` `%q`/`%Q` specifiers, 13 FTS5 auxiliary callbacks & `offsets()` hit rendering, `generate_series` defaults/directions, `LIKE`/`GLOB` prefix-range reductions, three-valued `iif()`, and `'J'`-subtype `json_group_array`/`json_group_object` accumulators |

#### `j..r` single-file catalogues {#j-r-single-file-catalogues}

| Group | Covered catalogues | Surface |
| --- | --- | --- |
| **JSON1, keywords, SQL operators, and NULL/numeric helpers** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | RFC 7396 JSON merge-patch rules, `json_each`/`json_tree` 8-column walker, 147 SQLite keywords, `LIKE ESCAPE` validation, `LIMIT`/`OFFSET` overflow guards, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, NUMERIC affinity coercions, and decimal/`0x`/`0b`/scientific literal parsing |
| **Collations, ordering, byte lengths, and PRNG built-ins** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | ASCII `NOCASE` folding & ICU policy split, `octet_length()` serial widths (including `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` & column-index bounds, `sqlite3_randomness` auto-seed/reseed stream, and `random()`/`randomblob(n)` clamping |
| **PRAGMA gates, toggles, and durability policies** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | `legacy_alter_table` rename rewrites, schema format `1..4`, `locking_mode` WAL-without-SHM & lazy switches, `analysis_limit`, deferred `foreign_keys` flips, `optimize` bitmasks, `query_only` `SQLITE_READONLY` (`8`) gates, `synchronous` `OFF`..`EXTRA`, and `read_uncommitted` WAL rules |
| **Memory, page cache, mmap, backup pacing, and write-back** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Split small/large lookaside pools, `mmap_size` page rounding & ceilings, `sqlite3_backup_step` pacing/ETA, `-2000` KiB `cache_size` sizing, `page_count` power-of-two checks (`512..65536`), and token-bucket async write-back budgets |
| **Open/prepare flags, mutexes, progress ticks, and readonly modes** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 `SQLITE_MUTEX_*` classes, 11 `SQLITE_OPEN_*` flags & conflict checks, multi-statement SQL comment/whitespace tail walker, `SQLITE_PREPARE_*` pinning flags, `sqlite3_progress_handler` ticks (`SQLITE_INTERRUPT = 9`), 7 `SQLITE_READONLY_*` extended codes, and readonly `-shm` fallback resolution |

#### `r..z` single-file catalogues {#r-z-single-file-catalogues}

| Group | Covered catalogues | Surface |
| --- | --- | --- |
| **Triggers, PRAGMAs, durability, and temp/WAL settings** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Recursive-trigger depth gates & `SQLITE_TOOBIG` (`18`), `u32` schema-cookie invalidation, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), `synchronous` WAL/rollback risks, `temp_store` resolution, offset-60 `user_version` migrations, `VACUUM` truncation plans, and 1000-frame `wal_autocheckpoint` |
| **Statement lifecycle, scanstatus, telemetry, and transaction state** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 `SQLITE_SCANSTAT_*` & 9 `SQLITE_STMTSTATUS_*` opcodes, `stmt_busy`/`expired`/`isexplain`/`readonly` probes, POSIX/Windows errno classes, 64-bit change counters with 32-bit saturation, `SQLITE_TRACE_*` masks, multi-schema `txn_state` upgrades, and `update_hook` scopes |
| **Planner, statistics, subqueries, sorters, and VDBE subprograms** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | `RETURNING` pre/post images, `ASC`/`DESC` reverse scans, K-way sorter spill & merge passes, `sqlite_stat1`/`sqlite_stat4` rows & blobs, coroutine yield/resume balance, flatten/materialize/coroutine strategies, `DELETE` truncate blockers, `UNION ALL` flattening, and VDBE subprogram stacks |
| **Values, encoding, builders, SQL functions, and URI parameters** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | `regexp(pat, subj)` hook, `'J'`/`'B'` subtypes & `SUBTYPE_NOCHANGE`, record serial types `0..13+`, `sqlite3_str` UTF-8/`TOOBIG` builder, `string_agg`, strict `Int64` & URI param parsing, `unixepoch()`, RFC 3629 UTF-8 validation, `frombind` audit tags, and typed `value_pointer` matching |
| **C-API config, authorization, snapshots, VFS clock/PRNG, and zeroblobs** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 authorizer action codes, deprecated shared-cache & soft-heap wrappers, WAL snapshot salt comparisons, 20 `SQLITE_DBCONFIG_*` toggles (`1000..1019`), `3045002` version formatting, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`, and `zeroblob` materialisation regions |
| **Virtual-table protocols, file-control opcodes, and SHM barriers** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 `SQLITE_INDEX_CONSTRAINT_*` ops, `DISTINCT` modes `0..3`, streaming `vtab_in_first`/`_next`, `vtab_nochange` skip decisions, `xFindFunction` overloads, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, `xUpdate` classification, 40 `SQLITE_FCNTL_*` opcodes, and `MoSeqCst` `xShmBarrier` fencing |

## Observability

`core.database.sqlite.native.observability` provides standalone telemetry primitives across four modules: `metric` (`MetricObsCounter`, `MetricObsGauge`, and latency-bucketed `MetricObsHistogram` with cumulative counts and quantile estimates), `registry` (`MetricRegistry` and `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter`, and `SqliteOtlpExporter` via `otlp_export`), and `span` (`TraceCtx`, `TracingSpan`, and `BufferingSink`). Automatic `core.tracing` span emission and `core.metrics` counters across L0–L7 are not yet wired into the engine execution paths.

## Catalogue inventory

In addition to the eight execution layers, loom includes a broad set of
*catalogue* modules — pure data and predicate definitions of SQLite's
surface area. Each catalogue encodes one well-known feature (a pragma, a
C-API entry point, a built-in SQL function, or an opcode family) as typed
sums, classifiers, and pure helpers so the planner, VDBE, and API layers
can cite them directly and conformance suites can pin concrete codes and
defaults.

Catalogues are organised by topic:

| Topic | Representative modules |
|-------|------------------------|
| **C-API surface** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMAs** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **SQL operators and built-in functions** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Virtual table interfaces** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Planner and VDBE primitives** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Pager, WAL, and B-tree internals** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Session, changeset, and RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **JSON1, FTS5, and R-tree extensions** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Encoding, values, and collations** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **DDL and DML surface** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Diagnostics and introspection** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Additional API and runtime catalogues** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

The SQLite string builder counts bytes. If an append would exceed its limit, the builder keeps the previous contents and reports `SQLITE_TOOBIG`. Further appends preserve that error until `reset`. This applies to both text appends and repeated single bytes.

Use `finish_bytes` to take ownership of the byte list, including embedded NULs or invalid UTF-8. Use `finish` to read a text result. It validates the accumulated bytes and returns `FErr(SQLITE_MISMATCH)` for invalid UTF-8.

## Layer-by-layer file inventory

| Layer | Highlights |
|-------|-----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Naming conventions

Catalogue authors follow a small but strict naming discipline that
keeps the import graph clean and prevents accidental shadowing of
stdlib types:

1. **Reserved names — never reuse as a catalogue type.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, plus the variant
   constructors `Ok`, `Err`, `Some`, `None`.  A `public type Result is
   | RNull | RText` inside a catalogue silently shadows
   `core.Result<T, E>` for any sibling that imports both, and the
   downstream error message is "Unknown variant constructor 'Ok'.
   Available variants: [RNull, RText]" — easy to miss.  Use a
   project-prefixed name such as `JournalSizeResult`,
   `OctetLengthResult`, `CacheflushResult`.
2. **Module names — singular, snake_case, ≤ 24 chars.** Prefer
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`) when the module mirrors a C-API
   surface, or `<feature>_<piece>` (`json_group_array_fn`,
   `wal_frame_layout`) when it mirrors a feature.
3. **Variants — domain-prefixed.** A `Mode` enum that may co-exist
   with another `Mode` from a sibling module gets prefixed variants:
   `LmNormal` / `LmExclusive` for `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` for `journal_mode_pragma_api.JournalMode`.
4. **Sub-module name `mod_`** when the natural name (`mod`,
   `module`, `iter`, `next`) collides with a Verum keyword or stdlib
   protocol — see `concat_ws_fn.fn_`, `format_fn.spec_`.

A guardrail walks the catalogue tree on every CI run and fails
when any reserved name is redefined.

## Build & coverage

| Surface | Coverage |
|---------|----------|
| Catalogues / typed surface | Typed catalogue modules across all 8 engine layers covered by `@test: typecheck-pass` checks |
| Runtime conformance tests | Runtime smoke checks covering `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, and `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Differential corpus vs C-SQLite | Cross-implementation SQL fixtures (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) compared against reference C-SQLite |
| Performance benchmarks | Macro database query benchmark suite |
| Verification | `@verify` discharges B-tree balance and WAL header invariants |

## Build hygiene

Two CI guardrails enforce the most load-bearing invariants:

1. **Naming hygiene.** A CI guardrail walks
   `core/database/sqlite/native/` and fails when any catalogue
   defines `public type X is …` for any name in
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}` — these all live in stdlib and silently shadow
   when redefined.

2. **VBC codegen determinism.** A CI guardrail spawns two child
   `vtest` processes on a fixed fixture and asserts byte-identical
   (exit code, stderr) signatures. The two-process design is
   deliberate — each child gets a fresh hash-table seed, so any
   newly-introduced unsorted iteration in the codegen pipeline
   trips the test.

## Known limitations

* **Multi-page pager round-trip** — `memdb_pager_roundtrip.vr` is
  declared `@test: typecheck-pass` rather than `run-*`: the multi-page
  round-trip does not finish in the recorded control. Type-checking took
  under a second, but execution produced no output within three minutes,
  including the first `print` in `main`. The cause remains unidentified;
  this does not establish a pager or collection growth bottleneck.

  A separate 512,000-element `List<Byte>.push` control completed in
  single-digit seconds. Reproduce the comparison with:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  These are recorded controls, not a performance guarantee. The single-page
  `page_roundtrip.vr` control completed; it does not establish multi-page coverage.

* **`PosixVfs`** — re-exports `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` backed by `core.sys.common` and platform syscall/`libSystem` bindings (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` retains path-tagged regions in process-local memory; OS file-backed `mmap` sharing of the WAL-index across independent processes is unavailable.

* **File-format parity with C-SQLite** — a diagnostic harness opens SQLite 3.x
  files via the VFS path, while full end-to-end
  `parse_header → schema_walker → SELECT` compatibility across arbitrary
  external SQLite files is partial.

* **VBC interpreter `&[T]` parameter coercion** — when writing low-level
  syscall bridges under Tier 0, prefer `&Byte` + explicit length pointers over
  deeply nested `&[Byte]` slice coercions if recursion limits arise.

* **Stdlib cross-module impl-block methods.** The VBC codegen's
  `compile_module_items_lenient` may silently drop impl-block
  methods whose bodies reference cross-module functions that are
  not in scope at the call site.  Dropped methods surface at
  module-load time as warnings of the form

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Workaround: add the missing module to the consumer's `mount`
  list (e.g., `mount core.database.sqlite.native.l5_sql.{parse_one}`
  alongside `mount core.database.sqlite.native.l7_api.*`).

## See also

- [`Loom — SQLite engine deep-dive`](./database-sqlite-architecture) —
  layer-by-layer dissection of the eight-stratum stack from L0 (VFS)
  through L7 (public API), the actual contracts each upward boundary
  carries, and the catalogue surface that sits beside the engine.
- [`core.database.postgres`](./database-postgres) — pure-Verum
  PostgreSQL v3 driver: SCRAM-SHA-256, extended protocol, affine
  `PgTransaction`, query cancellation, LISTEN/NOTIFY, COPY streaming.
- [`core.database.mysql`](./database-mysql) — pure-Verum MySQL 8.0
  binary-protocol driver: `caching_sha2_password`, COM_STMT_PREPARE
  prepared statements, affine `MysqlTransaction`.
- [`stdlib/encoding`](/docs/stdlib/encoding) — where the varint codec
  lives.
- [`stdlib/runtime`](/docs/stdlib/runtime) — supervisor-tree primitives
  used by the pager actor.
- [`stdlib/mem`](/docs/stdlib/mem) — CBGR arena backing the page cache.
