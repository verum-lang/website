---
sidebar_position: 41
title: "core.database — Spindle 데이터베이스 프레임워크 및 네이티브 SQLite(\"loom\")"
description: "Spindle — 벤더 중립 프로토콜, 아핀(affine) 트랜잭션, 커넥션 풀링, 그리고 순수 Verum 임베디드 SQLite 엔진(\"loom\")을 갖춘 Verum의 통합 다중 백엔드 데이터베이스 프레임워크(SQLite, PostgreSQL, MySQL)입니다."
status: partial
status_detail: "Ring 5 (도메인). 공통 arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff 및 types 스위트와 sqlite/{error, pool, typed_database}, 네이티브 SQLite L0–L7 계층 스위트(l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) 및 서브시스템(alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api), 그리고 MySQL/PostgreSQL 와이어, 인증, 코덱, 풀, typed_database, row, notify, 세션, 비동기 연결/COPY/타입화 데이터베이스 및 논리 복제 스위트는 core-tests/database에서 인터프리터 커버리지를 갖추고 있으며, 라이브 다중 백엔드 네트워크 경로와 네이티브 AOT 동등성은 여전히 부분적입니다."
locale: "ko"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/ko/docs/stdlib/database"
---

# `core.database` — Spindle 데이터베이스 프레임워크 {#core-database-spindle-database-framework}

**Ring 5 (`domain`) — 통합 다중 백엔드 데이터베이스 프레임워크 및 임베디드 SQLite 엔진**

`core.database`는 Verum의 통합 다중 백엔드 데이터베이스 프레임워크인 **Spindle**입니다. 하나의 네임스페이스 아래에 벤더 중립 프로토콜과 세 가지 순수 Verum 데이터베이스 백엔드를 체계적으로 구성합니다.

| 모듈 | 역할 | 전용 가이드 |
|---|---|---|
| `core.database.common` | 벤더 중립 프로토콜(`Adapter`, `Connection`, 아핀 `Transaction`, 연관 `type Mode`를 갖춘 `Pool`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — 하위 모듈 `protocol`, `pool`, `query`, `error`, `retry`, `capability`에서 마운트) | 아래에서 다룸 |
| `core.database.sqlite` | 순수 Verum 임베디드 SQLite 3.x 엔진(코드명 **loom**, `core.database.sqlite.native` 하위) | [Loom — SQLite 엔진 심층 분석](./database-sqlite-architecture) |
| `core.database.postgres` | 순수 Verum PostgreSQL v3 와이어 드라이버(`libpq` 미사용) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | 순수 Verum MySQL 8 바이너리 프로토콜 드라이버(`libmysqlclient` 미사용) | [`core.database.mysql`](./database-mysql) |

이 문서는 백엔드 공통 **Spindle** 추상화(커넥션 풀, 역량(capability) 핸들, 재시도, 마이그레이션, 벤더 간 동등성)와 임베디드 **loom**(`core.database.sqlite.native`) 엔진 API를 모두 설명합니다.

## 백엔드 선택하기 {#choosing-a-backend}

| 백엔드 | 마운트 경로 | 배포 모델 | 오류 타입 |
|---|---|---|---|
| **SQLite ("loom")** | `core.database.sqlite` | 인프로세스 순수 Verum 임베디드 엔진 (C / `libsqlite3` 없음) | `SqliteApiDbError` (Spindle 경계에서 `DbError`로 매핑) |
| **PostgreSQL** | `core.database.postgres` | 네트워크 기반 PostgreSQL v3 와이어 프로토콜 (`PgAdapter` / `PgPool`, `libpq` 없음) | `DbError` |
| **MySQL** | `core.database.mysql` | 네트워크 기반 MySQL 8 바이너리 프로토콜 (`libmysqlclient` 없음) | `DbError` |
| **백엔드 비의존 코드** | `core.database.common.*` | `Adapter` / `Connection` / `Pool` 프로토콜 기반 제네릭 | `DbError` |

## 빠른 시작 {#quick-start}

DDL 권한이 있는 인메모리 임베디드 SQLite("loom") 데이터베이스를 열고, 테이블을 생성한 뒤 행을 삽입하고 다시 조회합니다:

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

## 임베디드 SQLite 엔진("loom") {#embedded-sqlite-engine-loom}

`core.database.sqlite.native`(코드명 **loom**)는 Spindle 내에서 SQLite 3.x를 순수 Verum으로 재구현한 엔진입니다. C 코드를 전혀 포함하지 않으며, 가상 파일시스템부터 VDBE 인터프리터까지 모든 계층이 Verum으로 작성되어 표준 라이브러리의 아레나 할당자, 비동기 런타임, 슈퍼비전 트리를 사용해 오케스트레이션합니다.

SQLite의 C 구현은 POSIX 중심의 단일 프로세스 환경을 전제로 하기 때문에, Verum 런타임 내부에 내장된 loom은 다음과 같은 이점을 제공합니다.

- **구조화된 동시성(Structured concurrency).** 페이저(pager)는 표준 라이브러리의 슈퍼바이저 트리가 관리하는 액터(actor)이며, 체크포인터, WAL 라이터, 커서 태스크는 다른 Verum 서브시스템과 동일한 수명 관리 메커니즘 아래에서 실행됩니다.
- **아레나 기반 페이지 캐시.** 페이지는 세대 에포크(generational epoch) 태그가 부여된 CBGR(권한 기반 세대 참조) 아레나에 상주하므로, 페이저 재시작 이후 남아 있는 커서가 오래된 바이트를 반환하지 않고 안전하게 실패합니다.
- **기계 검증 불변식.** B-트리 균형, WAL 헤더 체크섬, 페이지 슬롯 일관성에는 빌드 시점에 SMT 계층이 검증하는 `@verify` 계약이 부여됩니다.
- **테스트 용이성.** 오류 주입이 가능한 `MockVfs`가 프로덕션용 `PosixVfs`와 동일한 `VfsProtocol` 위에 구현되어 있으므로, 실제 SQLite를 대상으로 하는 결정론적 시뮬레이션 테스트(DST)가 일급 테스트 모드로 동작합니다.

## 아키텍처 {#architecture}

코드베이스는 위에서 아래로 8개의 계층(L0 — VFS부터 L7 — 공개 API까지)으로 구성되며, 각 계층은 오직 자신의 하위 계층에만 의존한다는 단일 규칙을 따릅니다. [`Loom — SQLite 엔진 심층 분석`](./database-sqlite-architecture)에서는 각 계층을 개별적으로 자세히 살펴보며, 아래 다이어그램은 전체 구조를 조망합니다.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Session: SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL: 렉서, 파서, 리졸버, 플래너, 코드젠"]
    L4["L4 VDBE: 레지스터-SSA 바이트코드 VM"]
    L3["L3 B-tree: 커서, 페이지 레이아웃, 밸런스"]
    L2["L2 Record: varint, 타입 친화성, 콜레이션"]
    L1["L1 Pager: 액터, 페이지 캐시, WAL + 롤백 저널"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

직교 축(Orthogonal axes):

| 축 | 관심사 |
|------|---------|
| **S** — 슈퍼비전(Supervision) | 페이저 + 체크포인터 위의 슈퍼바이저 트리; `core.runtime.supervisor`를 통한 장애 전파 |
| **O** — 관측 가능성(Observability) | 모든 계층을 감싸는 `core.tracing` 스팬; `core.metrics` 카운터 / 히스토그램 |
| **V** — 검증(Verification) | `@verify` 정제(refinement) + SMT로 검증된 B-트리 / WAL 불변식 |
| **T** — 테스트(Testing) | 결정론적 시뮬레이션 테스트(DST), 퍼징 및 C-SQLite와의 차분(differential) 검사 |

## 표준 라이브러리 재사용 {#stdlib-reuse}

loom은 독립적인 사일로(silo)로 구현되지 않았으며, 다음 표준 라이브러리 요소를 명시적으로 재사용합니다.

| 표준 라이브러리 기본 요소 | 사용 위치 |
|------------------|-------|
| `core.encoding.varint` | SQLite varint 인코딩(레코드 헤더, rowid) |
| `core.collections.list`, `core.collections.map` | 페이저 캐시 내 소유 페이지 버퍼, 행 저장소 및 페이지 번호 조회 |
| `core.sys.common` + 플랫폼 `core.sys.{linux, darwin, windows}` | `l0_vfs` 내부의 플랫폼 파일 I/O, 권고 잠금 및 `fsync` / `fdatasync` |
| `core.database.sqlite.native.observability` | 내장 `MetricRegistry` 및 JSON-lines 내보내기 |

## 데이터베이스 열기 {#opening-a-database}

`Database.from_connection(connection)`은 열린 `SqliteNativeConnection`의 소유권을 가져오며, 해당 연결의 접근 모드와 활성 트랜잭션을 그대로 유지합니다.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // 세 가지 역량 수준 — 읽기 전용 / 읽기-쓰기 / 관리자(DDL).
    // DDL(`CREATE TABLE`)에는 `open_admin()`(`ConnectionMode.CmAdmin`)이 필요합니다.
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

### 역량 수준 {#capability-levels}

| 모드 | SELECT 가능 | INSERT / UPDATE / DELETE 가능 | CREATE / DROP / ALTER 가능 |
|------|------------|------------------------------|---------------------------|
| `ConnectionMode.CmRead` | 예 | — | — |
| `ConnectionMode.CmWrite` | 예 | 예 | — |
| `ConnectionMode.CmAdmin` | 예 | 예 | 예 |

`CmAdmin` 없이 DDL 연산(`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)을 시도하면 VDBE 실행 전에 `SqliteApiDbError.DbAuthDenied`로 실패하며, `CmRead` 연결에서의 쓰기 시도는 행 변경이 커밋되기 전에 쓰기 반영(`publish_rows`) 단계에서 `SqliteApiDbError.DbReadonly`로 거부됩니다.

## L7 — 공개 API {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // 아핀 트랜잭션 핸들 — 아래 Transaction 절을 참고하세요.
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

    public fn close(self);                                        // 아핀 소비
}
```

### 아핀 `Transaction` {#affine-transaction}

`SqliteTransaction`은 `affine`으로 선언되어 **최대 한 번의 소비적 사용**만을 허용합니다. 이 선언은 스코프 종료 전 소비를 강제하지는 않습니다. 더 강한 지역 소비 의무를 표현하는 것은 `linear` 또는 `@must_consume`이지만, 이 트랜잭션 핸들에는 둘 다 적용되어 있지 않습니다. [선형성(linearity)](/ko/docs/language/linearity)을 참고하세요.

호출자는 수동으로 연 트랜잭션을 반드시 `commit_tx` 또는 `rollback_tx`로 명시적으로 종료하고 반환된 오류를 처리해야 합니다. 이는 `affine`으로부터 추론되는 보장이 아니라 API 사용 규칙입니다. 조기 반환(early return), 패닉 또는 취소는 종료 호출을 우회할 수 있습니다. 두 실행 백엔드 모두에서 이러한 경로에 대한 자동 롤백과 리소스 정리는 확립되어 있지 않습니다. 또한 토큰을 소비했다고 해서 데이터베이스 연산이 성공했음이 증명되는 것은 아닙니다. 종료 호출은 소유권을 가져간 뒤에도 오류를 반환할 수 있습니다.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // 온전성 검사를 위한 tx-depth 스냅샷
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

심층 방어(Defence-in-depth): `commit_tx`는 커넥션의 tx-depth(서버 측의 모든 `ReadyForQuery`에 해당하는 상태로 구동됨)를 검사하여 세이브포인트가 매달린 채 남아 있으면 커밋 실행을 거부하고, 트랜잭션 상태를 손상시키는 대신 `DbMisuse(...)`를 반환합니다.

### 스코프 트랜잭션 {#scoped-transactions}

`Database.with_transaction(work)`는 열린 커넥션의 소유권을 받아 작업 결과와 함께 커넥션을 다시 반환합니다. 이 메서드는 지연(deferred) 트랜잭션을 시작합니다. `with_transaction_immediate(work)`는 즉시(immediate) 트랜잭션을 시작합니다. 이미 트랜잭션이 열려 있는 경우 호출자는 동일한 커넥션과 함께 `DbMisuse` 오류를 받으며, 기존에 열려 있던 트랜잭션은 그대로 활성 상태로 유지됩니다.

`SqliteTransactionWork`를 구현하고 연관 타입 `Output`을 선언한 뒤 `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`를 구현합니다. 결과에는 소유 데이터나 호출자가 제공하여 트랜잭션보다 오래 살아남는 참조를 담을 수 있습니다.

`run` 실행 중 `session.execute(&sql)`은 원래 커넥션에서 SQL을 실행합니다. `session.query_all(&sql)`은 소유된 행 목록을 읽고, `session.inspect(observer)`는 `Result<(), SqliteApiDbError>`를 반환하는 동기 옵저버에게 데이터베이스를 대여합니다. 트랜잭션 제어는 감싸고 있는 연산이 소유합니다. `session.execute`를 통해 `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` 또는 `RELEASE`를 실행하면 `DbMisuse`를 반환합니다.

트랜잭션 세션은 커넥션이 반환되기 전에 닫힙니다. 세션을 보관했다가 이후에 사용하면 `DbMisuse`를 반환합니다. `Ok` 결과는 변경된 행을 커밋합니다. 커밋 중 발생한 오류는 호출자에게 반환됩니다. `Err` 결과는 행 변경을 롤백하고 연산에서 발생한 오류를 보존합니다. `CREATE TABLE`과 같은 스키마 변경은 네이티브 커넥션의 인메모리 카탈로그에서 롤백 후에도 유지됩니다.

다음 콜백은 테이블을 생성하고 결제 금액을 기록합니다. 호출자는 반환된 커넥션을 사용해 커밋된 금액 `41`을 읽습니다.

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

### 온라인 백업 {#online-backup}

`backup_to_path_in_one_go`는 커밋된 SQLite 페이지를 복사하고 대상 파일을 닫은 뒤 완료된 파일을 다시 엽니다. 열린 `Database`를 반환하거나 복사, 마무리, 닫기 또는 재오픈 과정에서 발생한 오류를 반환합니다.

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

분할된(bounded) 복사를 수행하려면 `backup_init_to_path(&source, path)`로 대상을 엽니다. `backup_init_into(&source, destination)`은 기존의 쓰기 가능한 데이터베이스를 받습니다. 반환된 아핀 `BackupSession`은 해당 대상을 소유합니다. 모든 `backup_step` 호출에는 동일한 소스 커넥션을 전달해야 합니다. 배치를 요청하려면 `from_n_pages(n)`을 사용합니다. 0을 전달하면 작업을 수행하지 않고, 음수를 전달하면 남은 모든 페이지를 요청합니다. `session.page_count()`와 `session.remaining()`은 진행 상황을 페이지 단위로 보고합니다.

마지막 단계가 성공하면 스테이징된 페이지를 기록하고, 대상 파일 크기를 소스 범위로 조정하고, 물리적 크기를 확인한 뒤 대상에 설정된 동기화 정책을 적용합니다. 이 작업이 끝나면 `BoDone`을 반환합니다. I/O 실패 시에는 `BoFailed`를 반환합니다. `backup_finish`와 `backup_abandon`은 모두 소유된 대상을 호출자에게 이전합니다. 중단된 세션에는 부분 페이지가 남아 있을 수 있습니다. 해당 파일은 반환된 대상이 닫힐 때까지 배타적으로 잠긴 상태를 유지합니다. `Database.close()`는 대기 중인 페이지를 플러시하고 기반 핸들을 해제하며 유닛(`()`)을 반환합니다. 마무리 도중 I/O 실패가 발생하면 대상 파일이 부분적으로만 기록된 상태로 남을 수 있습니다.

파일 열기 헬퍼는 4096바이트 페이지를 사용합니다. 소스는 롤백 저널링을 사용해야 하며 헤더 페이지 크기가 페이저와 일치해야 합니다. 각 데이터베이스와 저널에 대해 SQLite가 사용하는 것과 동일한 경로명을 사용하세요. 배치는 소스에 대해 공유(shared) SQLite 잠금을 보유합니다. 배치 사이에 페이지 수나 SQLite 헤더 변경 카운터가 바뀌면 파일 크기가 동일하게 유지되는 커밋을 포함해 복사가 처음부터 다시 시작됩니다. 대상은 초기화부터 최종 동기화까지 배타적(exclusive) SQLite 잠금을 유지합니다. 충돌하는 잠금, 활성 소스 트랜잭션 또는 더티(dirty) 페이저가 있으면 초기화 시 `DbBusy`를 반환합니다.

이 연산은 충돌 이후 남은 저널을 포함해 인접한 `-journal` 또는 `-wal` 파일이 있는 소스나 대상을 거부합니다. 복사하기 전에 SQLite로 복구를 완료하세요. WAL 소스나 커넥션의 인메모리 카탈로그 또는 행 저장소에 보관된 SQL 변경 사항 역시 `DbUnsupported`를 반환합니다. 소스와 대상이 동일한 파일인 복사는 `DbMisuse`를 반환합니다.

### 커넥션 수준 훅 {#connection-level-hooks}

여덟 개의 관측 표면(`commit` / `rollback` / `update` / `pre_update` / `authorizer` / `busy` / `progress` / `trace`)을 `core.database.sqlite.native.l7_api`의 자유 함수(`set_commit_hook`, `set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`, `set_authorizer`, `set_busy_handler`, `set_progress_handler`, `set_trace_hook`)를 통해 연결할 수 있습니다. 가장 마지막에 등록된 구독자가 적용됩니다.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook`은 커넥션이 COMMIT을 확정하기 *전에* 실행되며, `CdAbort(msg)`를 반환하면 강제 ROLLBACK으로 전환됩니다. Update-hook은 L4 VDBE Insert / Update / Delete 옵코드에서 발생하며, 프로그램 실행마다 변경 로그를 기록한 뒤 L6 쓰기 반영(writeback) 브리지가 이를 재생하므로 구독자는 커밋된 모든 행 변경에 대해 `(op, schema, table, rowid)` 튜플을 전달받습니다.

### 타입이 지정된 PRAGMA 표면 {#typed-pragma-surface}

원시 `db.execute("PRAGMA cache_size = 1000")`도 동작하지만 타입 안전성을 잃습니다. 오타가 있는 이름(`cach_size`)은 SQLite C에서 오류 없이 무시됩니다. 타입이 지정된 표면은 `PragmaKind` 열거형을 사용하므로 철자 오류를 *컴파일 오류*로 잡아냅니다.

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

제네릭 표면(`pragma_get` / `pragma_set`)은 값을 추상적으로 보관해야 하는 호출자(CLI 드라이버, REPL, 감사 로그 재생)를 위해 `PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`를 반환하거나 받습니다.

`pragmas.dispatch.execute`는 인메모리 `PragmaConfig`도 받습니다. 대소문자를 구분하지 않고 이름을 해석하며, 대입된 레지스터나 괄호로 감싼 인수를 모두 허용합니다. `pragma_list`를 읽으면 조회에 사용된 것과 동일한 카탈로그의 이름 목록이 반환됩니다. 잘못된 값은 `PrError`를 반환하고 기존 설정을 유지합니다. 예를 들어 `page_size`는 512에서 65536 사이의 2의 거듭제곱을 허용합니다. `integrity_check`를 포함해 페이지나 스키마 데이터가 필요한 연산은 이 진입점에서 `PrError`를 반환합니다.

### 증분 BLOB I/O {#incremental-blob-i-o}

rowid 테이블의 BLOB 또는 TEXT 셀에 대한 핸들을 엽니다. 읽기는 요청된 바이트 범위를 복사합니다. 쓰기는 저장 타입과 원래 바이트 길이를 보존합니다. 잘못된 UTF-8을 생성하는 TEXT 쓰기는 `DbDataTypeMismatch`를 반환하고 셀을 그대로 유지합니다.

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

`blob_bytes`는 열 때 기록된 크기를 반환합니다. 빈 연산은 핸들, 오프셋 및 쓰기 권한을 검사합니다. 실패한 `blob_reopen`은 핸들을 무효화합니다. 네이티브 행 저장소는 위치로 행을 식별하므로 테이블의 행을 삭제하거나 재정렬하기 전에 핸들을 닫아야 합니다.

### 컴파일된 구문 ID 캐싱 {#caching-compiled-statement-ids}

`core.database.sqlite.native.stmt_cache.cache` 모듈은 컴파일된 구문에 정수 ID를 할당하는 호출자를 위해 `StatementCache<P>`를 제공합니다. 형제 모듈 `policy`의 `cache_new(capacity, lru())`, `lfu()` 또는 `fifo()`로 생성할 수 있습니다. 캐시는 전달된 정책의 소유권을 가집니다. 런타임에 정책을 선택하려면 활성 `&dyn EvictionPolicy`와 함께 `borrow_policy(policy)`를 전달하세요.

`insert`와 `lookup`은 SQL 텍스트와 나노초 단위의 단조 타임스탬프를 받습니다. 캐시 적중 시 항목의 타임스탬프와 재사용 횟수가 갱신됩니다. 동등한 키를 삽입하면 프로그램 ID를 교체하고 재사용으로 기록합니다. LRU는 가장 오래된 타임스탬프를 제거합니다. LFU는 가장 적게 사용된 항목을 제거하며 동률일 때는 타임스탬프로 결정합니다. FIFO는 삽입 순서에 따라 선택합니다. 사용자 정의 정책은 각 후보의 `evictable()`, `use_count()`, `last_used_ns()`를 검사할 수 있습니다. 정책이 제거를 거부하거나 고정된(pinned) 항목 또는 범위 밖 항목을 선택하면 가득 찬 캐시는 `CeNoSpace`를 반환합니다.

`pin`은 제거 및 `clear_unpinned()`로부터 항목을 보호합니다. `stats_snapshot()`은 적중(hits), 미스(misses), 제거(evictions), 고정 수(pinned count), 용량을 보고합니다. `CacheKey.positional_parameter_count()`와 `named_parameter_count()`는 각각 익명 플레이스홀더 출현 횟수와 고유한 이름 지정 매개변수 수를 보고합니다.

### FTS5 포스팅 읽기 {#reading-fts5-postings}

`core.database.sqlite.native.fts5.index` 모듈은 `InvertedIndex.add_posting(term, posting(rowid, column, position))`을 통해 출현 정보를 받습니다. `flush()`는 현재 용어 사전을 L0 세그먼트로 이동합니다. 이후 `lookup(&term)`을 호출하면 모든 세그먼트와 활성 버퍼에서 일치하는 출현 정보를 행 ID, 열, 토큰 위치의 오름차순으로 병합합니다. `PostingList.get(index)`는 이 세 좌표가 담긴 선택적 출현 정보를 반환합니다. `term_frequency()`는 출현 횟수를 세고, `unique_rowids()`는 고유한 부호 있는 행 ID 수를 셉니다.

형제 모듈들이 인메모리 FTS5 파이프라인을 완성합니다. `fts5.tokenizer`는 `simple`, `unicode61`, `porter`, `trigram` 토크나이저를 제공합니다. `fts5.query.{ast, parser, executor, ranker}`는 불리언(`AND`/`OR`/`NOT`), 따옴표로 묶인 구(phrase), `NEAR` 쿼리를 파싱하고 `InvertedIndex`에 대해 실행한 뒤 BM25(`bm25_default()`는 `k1 = 1.2`, `b = 0.75` 사용)로 일치하는 행의 순위를 매깁니다. `fts5.merger`는 `L0`–`L3` 계층 전반의 LSM 컴팩션 결정을 계산하며, `fts5.helpers`는 `highlight` 및 `snippet` 텍스트 서식 지정을 제공합니다.

### Spindle 어댑터 파사드 {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection`은 명시적 트랜잭션 핸들, 온라인 백업(`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`), 훅 및 PRAGMA를 `core.database.common.error.DbError`에 맞게 어댑팅합니다. 어댑터에서는 `begin_tx`, `commit_tx`, `rollback_tx`를 사용하고, 스코프 트랜잭션 작업과 증분 BLOB(`blob_*`) 연산에는 `core.database.sqlite.native.l7_api.Database`를 직접 사용하세요.

### 커넥션 풀과 해제 {#connection-pools-and-release}

`SqlitePool`, `PgPool`, `MysqlPool`은 각자의 어댑터 설정을 소유합니다. `launch`는 제한 값을 검증하고 설정된 최소 개수만큼 커넥션을 엽니다. 최소값이 0이면 첫 번째 연결 시도가 `acquire` 시점까지 지연됩니다. 어댑터가 열기 오류를 반환하면 풀은 이를 호출자에게 그대로 전달합니다. 사용자 정의 `ConnectionPool<C>`는 동기 팩토리를 받습니다.

성공적인 `acquire`는 새로운 체크아웃 ID를 가진 아핀 `PooledConnection<C>`를 반환합니다. 커넥션과 그 아레나는 함께 이동합니다. 정상 체크아웃을 반납하면 `conn_mut()`를 통해 이루어진 변경 사항을 포함해 동일한 커넥션을 재사용할 수 있게 됩니다.

두 해제 메서드는 모두 체크아웃을 소비합니다. 오류 경로를 포함한 모든 반환 경로에서 처리 방식을 선택하세요.

| 호출 | 풀 잠금 획득 후 동작 | 한계 |
|---|---|---|
| `release_healthy()` | 커넥션 아레나를 재설정하고, 커넥션과 아레나를 큐에 다시 넣은 뒤, 체크아웃 카운트를 감소시키고 대기 중인 작업에 알립니다. | 정상 여부는 호출자가 판단해 전달합니다. 이 호출 자체는 상태 검사를 수행하지 않습니다. |
| `release_discard(reason)` | 아레나를 파괴하고, 커넥션 값을 포기한 뒤, 체크아웃 카운트를 감소시키고 대기 중인 작업에 알립니다. | 명시적인 벤더 닫기 호출은 없습니다. 값을 버린다고 해서 기반 리소스가 닫혔음이 증명되지는 않습니다. |

두 메서드 모두 `()`를 반환합니다. 잠금이 오염(poisoned)되면 큐와 카운터가 갱신되지 않습니다. 스코프 종료, 패닉, 취소는 체크아웃을 미반납 상태로 남길 수 있습니다. `drain`을 호출하기 전에 새 획득을 중단하세요. `drain`은 마감 시간까지 미반납 체크아웃을 기다리고 유휴 커넥션의 아레나를 파괴합니다. 벤더 커넥션 정리는 커넥션 타입에 따라 다릅니다.

`pool.stats()`는 `PoolStatsSnapshot`을 반환합니다. `idle` 필드는 대기 중인 커넥션 수를 셉니다. `in_use`는 체크아웃된 커넥션과 팩토리가 아직 커넥션을 여는 중인 예약을 셉니다. `total`은 두 값의 합입니다. `total_acquired`는 성공한 체크아웃 수, `total_timeouts`는 획득 타임아웃 수, `total_errors`는 실패한 팩토리 호출 수를 셉니다. 정상 해제마다 `total_arena_resets`가 증가합니다. 풀 잠금이 오염되면 일곱 필드가 모두 0인 스냅샷이 생성됩니다. [커넥션 풀](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>`는 별도의 아핀 프로토콜 표현입니다. 생성자와 접근자를 제공하지만 `release`, `with_connection` 또는 `Drop` 구현이 없습니다. 이는 이러한 동기식 풀들이 반환하는 구체적 핸들이 아닙니다.

비동기 PostgreSQL 및 MySQL 풀은 서로 다른 아핀 가드인 `AsyncPgPoolGuard`와 `AsyncMysqlPoolGuard`를 사용합니다. 명시적 `release().await`는 채널 전송을 시도하며, 선언된 `Drop` 본문은 논블로킹 `try_send`를 시도합니다. 둘 다 전송 결과를 버리며 정상/폐기 판정을 받지 않습니다. 이러한 구현은 특히 패닉이나 취소 시 인터프리터와 네이티브 실행 전반에서 성공적인 반환이나 정확한 소멸자 타이밍을 보장하지 않습니다. 소스 수준의 동작은 `core/database/common/pool_impl.vr`, `core/database/postgres/async_pool.vr`, `core/database/mysql/async_pool.vr`의 해제 경로를 참고하세요.

### COPY 전송 관측 {#observing-copy-transfers}

PostgreSQL COPY 및 MySQL 대량 전송 라이터는 `CopyMetricsSnapshot`을 노출합니다. `chunks_sent()`와 `bytes_sent()` 메서드는 성공한 쓰기 횟수와 바이트 수를 셉니다. `cancellations()`는 취소 이벤트를 보고합니다. `last_write_us()`는 Unix 에포크 이후 마이크로초 단위의 마지막 쓰기 시각을 반환하며 초기화 시에는 0입니다.

`CopyMetrics.clone()`은 라이브 카운터를 공유합니다. 스냅샷은 복사된 숫자를 보관하므로 전송이 계속되더라도 값이 변하지 않습니다. 동시 쓰기 중 각 카운터는 독립적으로 샘플링됩니다. `microseconds_since_last_write()`는 첫 쓰기 전에는 `-1`을 반환하며, 시스템 시계가 뒤로 이동한 경우 경과 시간을 0으로 고정합니다.

### 데이터베이스 연산 재시도 {#retrying-a-database-operation}

안전하게 다시 실행할 수 있는 연산에는 `run_with_retry_sync(policy, body)`를 사용하세요. 본문은 `Result<R, DbError>`를 반환합니다. 러너는 첫 번째 성공 결과를 반환하거나, `DbError.is_retryable()`이 false이거나 시도 횟수 예산을 모두 소진하면 원래 오류를 반환합니다. `RetryPolicy.default()`는 첫 시도를 포함해 5회, `aggressive()`는 10회 시도를 허용하며, `disabled()`는 본문을 한 번만 실행합니다. [재시도 정책](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

각 재시도는 0과 현재 지수적 상한 사이의 지연을 선택합니다. `policy.with_seed(seed)`는 매 실행마다 동일한 지연을 재현합니다. 시드 0은 기본 시퀀스를 선택합니다. 동기 러너는 다음 시도 전에 대기합니다. 비동기 `run_with_retry`는 동일한 본문을 받아 타이머를 await합니다. `run_with_retry_inspect_sync` 및 `run_with_retry_inspect` 변형은 각 재시도 전에 실패한 시도 번호(1부터 시작), 오류 메시지, 선택된 지연 시간(밀리초)을 인자로 옵저버를 호출합니다. [재시도 러너](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### 적응형 풀 크기 조절 {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))`는 CPU당 커넥션 1개로 시작하며 최소값은 1입니다. 기본 상한은 초기 크기의 두 배이며 `Int.MAX`로 제한됩니다. 밀리초 단위의 획득 지연 시간을 `record_acquire_latency`에 전달하세요. 양수 지연 시간을 관측한 후 `tick()`은 평활화된 지연 시간을 기록된 최소 지연 시간과 비교합니다. 차이가 3 ms 미만이면 권장 크기를 1 늘리고, 6 ms 초과이면 1 줄입니다. 3 ms 이상 6 ms 이하의 값은 현재 크기를 유지합니다. `resize_count()`는 권장 크기가 변경된 횟수를 셉니다. [크기 조절 설정](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [풀 슈퍼바이저](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### 정제 술어를 SQL CHECK로 컴파일하기 {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen`은 PostgreSQL, MySQL, SQLite 전반의 심층 방어(defence-in-depth) DDL을 위해 구조화된 Verum 정제 술어(`RefinementPredicate`)를 방언별 SQL `CHECK` 절 본문으로 변환합니다.

간결한 생성자(`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`)로 술어를 구성한 뒤 `to_check_sql(&pred, &col, adapter)` 또는 `to_check_sql_for_column(&pred, &col, nullable, adapter)`로 SQL로 낮춥니다(lower).

- **정규화**: 자명한 술어(`RpTrue`, 빈 `all([])`, 또는 `or_null(RpTrue)`)는 호출자가 빈 `CHECK ()` 절을 생략할 수 있도록 `Maybe.None`을 반환합니다. 역전된 범위(`lo > hi`)와 빈 `one_of_*` 집합은 `FALSE`로 축약되며, 퇴화된 `int_range(v, v)`는 `= v`로 접힙니다.
- **Null 허용 여부**: `to_check_sql_for_column`은 `nullable`이 `false`일 때 바깥쪽 `or_null(...)` 래퍼를 제거하여, non-null 열에서 불필요한 `IS NULL OR (...)` 분기가 생성되지 않도록 합니다.
- **방언 규칙**: PostgreSQL과 SQLite는 열 식별자를 큰따옴표(`"col"`)로 감싸는 반면 MySQL은 백틱(`` `col` ``)을 사용합니다. 길이 함수는 `char_length`(PostgreSQL), `CHAR_LENGTH`(MySQL), `length`(SQLite)로 낮춰지며, 정규식 술어는 PostgreSQL에서 `~`를, MySQL(문자열 리터럴을 위해 백슬래시를 이중 이스케이프)과 SQLite에서는 `REGEXP`를 생성합니다.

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

[CHECK 코드젠](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### 역량 타입 지정 풀 핸들 {#capability-typed-pool-handles}

`Database<P, C>`는 타입 `P`의 공유 풀을 보관합니다. 마커 `C`는 핸들러가 호출할 수 있는 어댑터 메서드를 결정합니다. 어댑터는 체크아웃을 위해 기반 풀을 빌립니다. 애플리케이션은 `capability_name()`으로 마커를, `capabilities().has(flag)`로 런타임 플래그를 검사할 수 있습니다.

결과 순서대로 모든 행을 읽으려면 `SqliteConnection.query_all(&sql)`을 사용하세요. `query_first(&sql)`은 첫 번째 행 이후 중지하며 쿼리가 행을 생성하지 않으면 빈 리스트를 반환합니다. 두 메서드 모두 공유 커넥션 참조를 받으며 SELECT 결과와 카탈로그 PRAGMA를 읽습니다. 두 쿼리 메서드를 통해 쓰기를 제출하면 SQLSTATE `25006`을 반환합니다. 변경 작업에는 `SqliteConnection.execute`를 사용하세요.

`Database<SqlitePool, C>`를 사용할 때는 `core.database.sqlite`에서 연산 프로토콜을 마운트하세요. 마커 `C`가 해당 핸들로 호출 가능한 연산을 결정합니다.

| 프로토콜 | 필요한 역량 | 연산 |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

행이 0개인 성공적인 쿼리는 `query_rows`에서 빈 리스트를, `query_first`에서 `Maybe.None`을 반환합니다. 각 트랜잭션은 `commit()` 또는 `rollback()`이 `SqliteTxScope<SqlitePool>`을 소비할 때까지 풀 체크아웃 하나를 유지합니다. 익명 인메모리 SQLite 데이터베이스는 단일 커넥션에 속합니다. 최대 크기가 1인 풀은 정상 해제 간에 테이블을 유지합니다. 해당 커넥션을 폐기하면 다음 체크아웃 시 새 데이터베이스가 열립니다.
[SQLite 커넥션](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [풀링된 SQLite 연산](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

관리자 핸들은 읽기/쓰기/트랜잭션 또는 읽기 전용 접근으로 축소(narrow)할 수 있습니다. 또한 COPY 권한을 명시적으로 위임할 수도 있습니다. 결과 `DbCopy` 핸들은 READ, WRITE, COPY 권한을 가지며 `DbRead`로 축소할 수 있습니다. PostgreSQL 알림 핸들은 READ와 NOTIFY 권한을 가집니다. 풀에서 이를 생성하려면 `notify_database_from_pool`을 사용하세요. 메서드가 전송한 SQL 텍스트에 대한 실제 인증 역할의 권한은 데이터베이스 서버가 강제합니다. [데이터베이스 핸들](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [역량 마커](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### 카탈로그 스냅샷 {#catalog-snapshots}

PostgreSQL과 MySQL은 각 어댑터의 `introspect` 모듈에서 `introspect_schema(conn, schema)`를 노출합니다. 반환 결과는 `core.database.common.schema.SchemaSnapshot`입니다. 캡처된 기본 스키마에서 테이블을 조회하려면 `snapshot.table("", name)`을 사용하거나 스키마 이름을 명시적으로 전달하세요. `schema_diff.diff(before, after)`는 정렬된 변경 목록을 반환하며 호출자가 두 입력 스냅샷을 계속 사용할 수 있도록 유지합니다.

복합 외래 키는 각 로컬 열을 대응하는 참조 열과 짝지어 유지합니다. PostgreSQL 어댑터는 외래 키가 고유 인덱스와 다른 순서로 참조 열을 지정한 경우에도 제약 조건 순서대로 해당 쌍을 읽어 들입니다.

SQLite는 `core.database.sqlite.introspect`에서 `introspect(&conn)`(`&SqliteConnection`을 빌려옴)을 노출합니다. 이 함수는 `sqlite_version()`에서 엔진 버전을 읽고 카탈로그 필드의 저장 클래스와 위치를 검사합니다. 버전이 누락되었거나 행 형식이 잘못되었거나 알려진 테이블에 열 메타데이터가 없으면 데이터베이스 오류를 반환합니다. 네이티브 SQL 엔진은 카탈로그 PRAGMA용 행 생성을 지원하지 않으므로 완전한 실시간 SQLite 스키마 스냅샷은 사용할 수 없습니다.

### 마이그레이션 저널 항목 {#migration-journal-entries}

`core.database.common.migrations.store`의 벤더 중립 `MigrationStore` 프로토콜은 `upsert_entry(entry)`와 `execute_step(sql, entry)`에 전달된 `JournalEntry`의 소유권을 가져갑니다. 어댑터는 호출이 완료된 후에도 해당 행을 저널에 보존할 수 있습니다. `execute_step`에 전달되는 구문은 공유 `&Text`입니다. 러너는 정방향 및 롤백 단계 모두에서 마이그레이션 계획으로부터 이를 빌립니다.

네이티브 SQLite 어댑터는 스키마 변경이 롤백 후에도 유지되므로 트랜잭션 단계를 실행하기 전에 `migration_atomicity_unavailable`을 보고합니다. `transactional`이 `false`로 설정된 경우 SQL을 실행한 다음 저널 항목을 기록합니다. SQL 실패 시 `migration_sql` 코드와 기반 SQLite 진단 정보가 포함됩니다.

### Postgres + MySQL 동등성 표면 {#postgres-mysql-parity-surface}

동일한 아키텍처 패턴이 다른 백엔드에도 확장됩니다.

| 역량 | SQLite | Postgres | MySQL |
|---|---|---|---|
| 아핀 Transaction | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| 쿼리 취소 | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / 복제 스트림 | `(해당 없음)` | `listen` / `notify` / `take_notifications` | Binlog 스트리밍 (`BinlogConfig`, `connect_binlog_async`) |
| 대량 적재(Bulk ingest) | `(트랜잭션 배치)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| 준비된 구문(Prepared statements) | `prepare` | 확장 프로토콜 | `prepare` / `execute_prepared` |
| 온라인 백업 | `backup_*` | `(pg_basebackup — 서버 측)` | `(mysqldump — 서버 측)` |
| 훅(Hooks) | commit / rollback / update | `(논리적 복제 — 서버)` | `(binlog — 서버)` |
| 타입 지정 Pragma | `pragma_*` | `(해당 없음)` | `(해당 없음)` |
| BLOB I/O | `blob_*` | bytea 값(대용량 객체 미지원) | 서버 BLOB |

### `SqliteApiDbError` — SQLSTATE 스타일 태그드 합 타입 {#sqliteapidberror-sqlstate-style-tagged-sum}

이 모듈 아래에는 두 가지 서로 다른 오류 타입이 존재하며 `match` 시 그 차이가 중요합니다. 아래 타입은 `core.database.sqlite.native.l7_api`에 속한 loom의 오류 타입이며 이름은 **`SqliteApiDbError`**입니다. 교차 어댑터 오류인 `DbError`(`core/database/common/error.vr`)는 완전히 다른 합 타입으로 `ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`, `TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`, `AuthFailed`, `Adapter` 배리언트를 가지며 Postgres 또는 MySQL 어댑터가 발생시키는 오류입니다.

어댑터는 5개의 영문 대문자 또는 숫자를 허용하는 `SqlState.parse`로 얻은 `SqlState`를 사용해 `DbError.QueryFailed`를 생성할 수 있습니다. `state.code()`는 검증된 텍스트를 빌립니다. 벤더별 오류의 경우 `AdapterSpecific.new(adapter, code, message, retryable)`가 어댑터 고유의 코드와 진단 메시지를 기록합니다. `code()`와 `message()` 접근자는 해당 값을 빌립니다. 벤더 메시지에는 서버 세부 정보가 포함될 수 있습니다.

SQLite 어댑터는 `IOERR`와 `CANTOPEN`에 대해 네이티브 메시지를 보존합니다. 두 오류 모두 재시도 불가능한 `DbError.Adapter`를 반환합니다. 잠금 경합(`BUSY` 또는 `LOCKED`)은 재시도를 허용합니다. 중단된 구문은 `DbError.Cancelled`를 반환하며, 제약 조건 실패는 SQLSTATE `23000`을 가집니다.

서비스는 재시도 판단에 `DbError.is_retryable()`을, 구조화된 제약 조건 실패 처리에 `as_constraint_violation()`을 사용할 수 있습니다. 반환된 위반 객체는 `kind()`와 `detected_at()`, 그리고 선택적인 `column()` 및 `predicate()`를 노출합니다. 클라이언트 측 정제(refinement)는 열과 술어를 제공합니다. 서버 측 위반은 SQLSTATE에서 종류를 도출하며 `predicate()`에 따옴표로 감싼 제약 조건 이름을 제공할 수 있습니다.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // 잠금 경합; 재시도 가능
    | DbLocked                     // 다른 트랜잭션이 잠금 보유 중
    | DbOutOfMemory
    | DbReadonly                   // 읽기 전용 커넥션에 쓰기 시도
    | DbInterrupted                // 사용자 취소
    | DbIoError(Text)              // 기반 VFS 실패
    | DbCorrupt(Text)              // 페이지 체크섬 / 포맷 위반
    | DbFull                       // 디스크 가득 참
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // API 계약 위반 (호출 가능한 버그)
    | DbAuthDenied
    | DbBindRange(Int)             // 매개변수 인덱스 범위 초과
    | DbNotADatabase
    | DbCompileError(CompileError) // 파서 / 리졸버 / 플래너
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // 미지원 SQL 기능
```

L6 오류에서 `SqliteApiDbError`로의 매핑은 `db_error_from_conn`에서 수행됩니다. L6의 `ConnectionError.NotWritable`은 `DbReadonly`가 되고, `NotAdmin`은 `DbAuthDenied`가 되는 식입니다. 하위 계층 VDBE 실행 오류는 `DbStmtError`로 감싸집니다.

### `DbError`를 HTTP 응답으로 매핑하기 (Weft) {#dberror-into-response}

`core.database.common.into_response`는 `DbError`에 대해 `core.net.weft.error.IntoResponse`를 구현하여, HTTP 핸들러가 원시 SQL 텍스트, 벤더 코드 또는 서버 내부 세부 정보를 노출하지 않고 일관되며 외부 공개에 안전한 응답을 반환하도록 합니다. 클라이언트 측 정제(`RefinementViolated`)와 서버 SQLSTATE `22xxx`/`23xxx` 코드에서 발생한 제약 조건 위반은 일반 범주 표보다 우선합니다.

| `DbError` 분류 | HTTP 상태 | 응답 본문 |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, 재시도 가능한 `QueryFailed` / `Adapter`) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, 재시도 불가능한 `QueryFailed` / `Adapter`) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | 외부 공개에 안전한 `DbError.message()` 요약 |

제네릭 `IntoResponse` 경계를 통해 `DbError` 값을 변환할 때는 `core.net.weft.error.IntoResponse`와 함께 `core.database.common.into_response.*`를 마운트하세요. [HTTP 응답 브리지](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — 가상 파일시스템 {#l0-virtual-filesystem}

`VfsProtocol` 프로토콜은 스토리지를 추상화하며, 프로덕션 코드와 테스트 코드 모두 이 표면을 균일하게 사용합니다.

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

각 프로바이더는 연관 타입 `File`을 선언합니다. 공유 레코드인 `OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp`, `ShmLockFlags`는 프로바이더가 요청을 읽고 역량을 보고할 수 있도록 필드를 노출합니다. `VfsError`는 호출자가 스토리지 실패를 처리할 수 있도록 `kind`와 `message`를 노출합니다. `flags_default`, `flags_rwc`, `flags_ro`, `sync_default`, `sync_full`, `device_flags_default`는 각각에 해당하는 초기값을 제공합니다.

| 백엔드 | 용도 |
|---------|---------|
| `MemDbVfs` | `:memory:` 데이터베이스와 DST 실행을 위한 순수 인메모리 VFS |
| `MockVfs` | 결정론 테스트를 위한 오류 주입(`inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()`) 지원 |
| `PosixVfs` | Linux / macOS 백엔드(`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + POSIX 권고 잠금(advisory locking) |
| `Win32Vfs` | Windows 백엔드(`@cfg(target_os = "windows")`, `l0_vfs/win32_vfs.vr`); `file_vfs.{FileVfs, DatabaseFile}`을 재내보내는 동기식 Windows 파일 핸들 VFS |

### 5상태 SQLite 잠금 {#five-state-sqlite-locking}

SQLite의 파일 수준 잠금 상태 머신은 `core.database.sqlite.native.l0_vfs.locking`에 모델링되어 있습니다.

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (읽기)
    Shared --> Reserved: acquire_reserved (쓰기 의도)
    Reserved --> Pending: acquire_pending (배타 잠금 대기)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE`는 SQLite 파일 포맷 명세의 바이트 오프셋 상수와 일치하므로 디스크 상의 레이아웃이 C-SQLite와 호환(round-trip)됩니다.

## L1 — 페이저(액터) {#l1-pager-actor}

페이저(pager)는 페이지 캐시와 WAL / 롤백 저널을 소유합니다. 슈퍼비전 대상 액터(actor)로 실행되며, 모든 읽기 / 쓰기 / `begin_tx` / `commit` 요청은 타입이 지정된 메일박스를 거칩니다. 이는 다음을 의미합니다.

- 동시 읽기 작업은 블로킹 없이 WAL을 통해 스냅샷을 공유합니다.
- 잘못된 요청이 들어와도 액터가 패닉에 빠지지 않으며, 변경이 커밋되기 전에 불변식 검사가 실행됩니다.
- 체크포인팅(checkpointing)은 별도의 형제 액터에서 실행되며, 역압(backpressure)은 전역 뮤텍스가 아니라 액터의 메일박스 크기를 통해 전달됩니다.

## L2 — 레코드 계층 {#l2-record-layer}

SQLite의 "타입 친화성(type affinity)" 강제 변환 규칙(`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`)을 따르는 varint 인코딩 레코드입니다. 콜레이션(collation)은 `Collation` 레코드 구조체(`CollationKind`, `UserCollationFn`, `CollationRegistry`)를 통해 확장 가능하며, `BINARY`, `NOCASE`, `RTRIM`이 기본 내장되어 있습니다.

## L4 — VDBE {#l4-vdbe}

VDBE는 레지스터-SSA 바이트코드 가상 머신으로, SQLite의 C 구현이 사용하는 것과 동일한 추상 머신입니다. L5에서 컴파일된 프로그램은 L4에서 `PreparedStatement.step()`을 통해 실행되며 다음 중 하나를 반환합니다.

```verum
public type StepResult is
    | Done                              // 구문 완료
    | Row(reg_start: Int, n_cols: Int)  // 행 시작 + 열 개수; 읽으려면 column(i) 호출
    | Yield                             // 코루틴 양보 (재귀 CTE, 트리거)
    | ExecError(code: Int, msg: Text);  // 확장 SQLite 오류 코드 + 메시지
```

선택적 SSA 파이프라인은 `lift_vdbe_to_ssa(&program)`으로 레지스터 프로그램을 리프팅(lift)하며 `Result<SsaProgram, Text>`를 반환합니다. 성공한 프로그램은 최적화하거나 `lower_ssa_to_vdbe`에 전달할 수 있습니다. 분기나 루프에서 레지스터 읽기는 실제로 블록에 진입한 간선(edge)의 값을 사용합니다. 첫 쓰기 전에 레지스터를 읽으면 `VdbeState`의 초기값을 사용합니다. 새 상태는 레지스터를 SQL `NULL`로 초기화하며, 실행 전에 `set_reg`로 명시적 입력을 제공할 수 있습니다. 위치 매개변수 바인딩처럼 지원되지 않는 연산을 만나면 리프팅은 명령어 주소와 함께 오류를 반환합니다.

### 내장 SQL 함수 및 배포 메타데이터 {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins`는 단일 와이어 코드 권한(`builtins.registry`)과 디스패처(`builtins.dispatch.eval_scalar`) 뒤에 SQLite의 내장 SQL 함수 카탈로그를 체계적으로 구성합니다.

| 모듈 | 커버리지 |
| --- | --- |
| `builtins.registry` | `ScalarKind` 와이어 코드 일대일 대응(`kind_code` / `kind_from_code`), 대소문자를 구분하지 않는 `kind_from_name` 별칭(`substring`, `power`, `ceiling`), `Arity` 검증 및 `AggregateKind` 분류 체계 |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` — VDBE `ScalarFn` 옵코드를 문자열, 수치, 수학, 메타데이터 및 날짜/시간 계열로 라우팅(`KNotLike` 반전 및 `KAbs` `Int64.MIN` 오버플로 오류 포함) |
| `builtins.string_fns` | `length`, `lower`/`upper`, 1-인덱스 `substr`, 1인수 및 2인수 `trim`/`ltrim`/`rtrim`, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like`(`ESCAPE` 지원), `glob` 및 `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, 스칼라 `min_var`/`max_var`, `iif`, `RngState`(`random`/`random_blob`), `zero_blob` 및 `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | 정의역 오류 시 `RNull` 시맨틱을 따르는 IEEE 수학 내장 함수(`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, 삼각 함수, 역삼각 함수, 쌍곡선 함수, `degrees`/`radians`) |
| `builtins.aggregate_fns` 및 `builtins.window_fns` | `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG`용 상태 보유 누산기 및 프레임 윈도우 함수(`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` 및 `builtins.meta_fns` | 역산 그레고리력 `Calendar`/율리우스일 변환, ISO-8601 파싱, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, 날짜 수정자, `typeof_value`, 버전 문자열 및 `MetaCtx` DML 카운터 |
| `builtins.json_fns` 및 `builtins.json_path` | JSON1 파싱/검증/추출(`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), 경로 문법(`parse_path`), 순수 변경기(`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) 및 RFC 7396 `apply_patch` |

형제 빌드 메타데이터는 `core.database.sqlite.native.distribution` 아래에 위치합니다: `version`(`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features`(`FeatureFlag`, `loom_features`, `enabled_features`, 대소문자를 구분하지 않는 `feature_enabled`/`feature_lookup`, `ENABLE_LOAD_EXTENSION`은 기본 비활성화), `manifest`(`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — SQL 프론트엔드 {#l5-sql-frontend}

고전적인 파이프라인(렉서 → 파서 → AST → 리졸버(이름 바인딩 + 타입 친화성) → 플래너(탐색 공간 비용 모델) → 코드젠(VDBE 바이트코드))으로 구성됩니다. 지원되는 SQL 표면은 다음과 같습니다.

| 분류 | 표면 |
|----------|---------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT`(조인, 서브쿼리, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| 표현식 | 산술, 비교, `IS NULL`, `IN (…)`, `CASE … WHEN`, 내장 스칼라 함수 |

네이티브 SQL 파서는 `INSERT` 문에서 `ON CONFLICT … DO NOTHING` 및 `ON CONFLICT … DO UPDATE SET …` 구문을 허용합니다. 충돌 절의 순서, `WHERE` 술어, `excluded.name`과 같은 표현식을 보존합니다. 그러나 네이티브 데이터베이스를 통해 두 형태 중 하나를 실행하면 행이 변경되기 전에 계획(planning) 오류를 반환합니다.

확장 SQL 기능(재귀 CTE, `WITHIN GROUP`, `OVER (…)`, FTS, RTree)은 `core.database.sqlite.native` 카탈로그를 통해 노출됩니다. 엔진은 해당 키워드 형태를 인식하고 구조화된 *미지원 기능(unsupported feature)* 진단을 반환하므로 호출자가 쿼리 도중 충돌하는 대신 이를 감지하고 폴백할 수 있습니다.

## L6 — 세션 {#l6-session}

`SqliteNativeConnection`은 다음 항목을 보관합니다.

- 열린 `SqliteFile`(L0 경유)
- 페이저 핸들(액터 참조)
- `SchemaCache` — DDL로 갱신되는 테이블 / 인덱스 / 트리거의 인메모리 카탈로그
- 트랜잭션 상태(`TxMode.TmAutocommit` / `TmDeferred` / `TmImmediate` / `TmExclusive`를 추적하는 `TxState`)

`PreparedStatement.sql_text()`는 컴파일된 프로그램에서 원본 SQL을 빌립니다. 구문을 재설정(reset)하더라도 공백과 주석을 그대로 유지합니다. SQLite는 구문을 준비(prepare)할 때 커넥션 카탈로그를 기준으로 각 테이블 이름을 해석합니다. 읽기, 삽입, 갱신, 삭제는 해당 테이블의 행을 대상으로 합니다. 복합 쿼리는 동일한 커넥션의 여러 테이블을 읽을 수 있습니다. 각 준비된 구문은 자신의 테이블 루트에 있는 인메모리 행의 스냅샷을 읽습니다. 커서를 닫거나 다시 열어도 구문의 변경 사항은 보존됩니다. 수동 라이터가 `StepResult.Done`에 도달한 후에는 구문을 `Database.flush_statement`에 전달하세요. 성공하면 구문을 반환합니다. 실패한 구문은 커넥션의 행을 그대로 유지합니다. 다른 구문이 동일한 루트를 변경한 경우에는 최신 행으로부터 라이터를 다시 준비해야 합니다.

커넥션의 트랜잭션 API는 롤백 시 인메모리 행을 복원하고 커밋 시 유지합니다. 인메모리 커서는 테이블 행을 위치로 식별합니다. 선행 행을 삭제하면 해당 행에 보고되는 ROWID가 바뀔 수 있습니다.

### 가상 테이블 프로바이더 {#virtual-table-providers}

프로바이더는 `core.database.sqlite.native.vtabs.protocol`의 `VirtualTable`을 구현합니다. `create`와 `connect` 메서드는 열, 열 친화성, 그리고 숨겨진 열 여부를 설명하는 `VtabSchema`를 반환합니다. `best_index`에서 프로바이더는 `IndexInfo`로부터 제약 조건과 요청된 정렬 순서를 읽습니다(`vtabs.index_info`의 헬퍼 `add_constraint`, `add_order_by`, `use_constraint`, `op_name`, `count_usable` 사용). 수락하는 각 제약 조건에 대해 해당하는 `constraint_usage` 항목을 설정합니다. 양수 `arg_slot`은 커서의 `filter` 메서드에 1부터 시작하는 인수를 할당하며, 0은 해당 제약 조건을 미사용 상태로 둡니다. 커서가 자체적으로 제약 조건을 강제하는 경우에만 `omit`을 설정하세요.

`vtabs.registry`는 커넥션별 모듈 바인딩을 유지합니다(`registry_with_builtins`는 `dbstat`, `generate_series`, `pragma_table_info`, `pragma_index_list`, `pragma_index_info`, `pragma_foreign_key_list`, `json_each`, `json_tree`를 사전 등록하며 대소문자를 구분하지 않는 `find`와 사용자 `register`를 지원합니다). 내장 가상 테이블 구현은 `core.database.sqlite.native.vtabs` 아래에 제공됩니다: `generate_series`(숨겨진 `start`/`stop`/`step` 열을 가진 오름차순/내림차순 정수 시퀀스), `csv`(RFC-4180 `parse_row_at`/`parse_all`, `options_tsv`, 헤더 인식 `infer_schema` 및 `CsvCursor`), `dbstat`(페이지별 통계 스키마 및 커서), `json_each`(`json_each` 직계 자식 커서 및 `json_tree` 재귀 커서), `pragma_table`(인트로스펙션 PRAGMA용 스키마/커서 래퍼), `rtree`(인메모리 N차원 공간 인덱스), `fts5`(`simple`, `porter`, `unicode61`, `trigram` 토크나이저, `merger`를 통한 계층 컴팩션, BM25 순위 지정을 지원하는 `MATCH` 쿼리 평가, 툼스톤 DML 회수, 그리고 `highlight`/`snippet`/`bm25_for_row` 헬퍼를 갖춘 다중 세그먼트 역인덱스 전문 검색).

### Loom 런타임, 유지 관리 및 검증 서브시스템 {#loom-subsystems}

`core.database.sqlite.native` 하위의 추가 독립형 순수 Verum 서브시스템은 쿼리 계획, 뷰, 통계, 트리거, 온라인 백업, 무결성 검사, 배큠(vacuum), 훅 디스패치, 결정론적 시뮬레이션 및 차분 테스트를 다룹니다.

| 서브시스템 | 모듈 | 표면 |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | `AccessMethod` 비용 모델(`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, `PredicateKind` 선택도 콤비네이터, `greedy`/`dp_choose` 조인 순서 결정, `ExplainBuilder` |
| **`views`** | `spec`, `store` | `ViewDef` 메타데이터(임시/스키마 범위 및 명시적 열 별칭 개수) 및 커넥션별 `ViewStore` 등록(`IF NOT EXISTS` 처리를 지원하는 `add`, `lookup`, `names`, `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | `sqlite_stat1` 접두사 중복 테이블(`Stat1Row`, `Stat1Table`), `sqlite_stat4` 누적 샘플 히스토그램(`Stat4Histogram`), 다중 테이블 `AnalyzeEngine` 상태 머신, `PredicateShape` 선택도 추정(`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent`(`UPDATE OF` 열 필터 포함), `TriggerStore` 조회 및 삭제, `RowBinding` `OLD`/`NEW` 검증, `RAISE(...)` 충돌 동작, 재귀 깊이 가드 |
| **`backup`** | `state`, `policy`, `progress` | 재읽기 롤백을 지원하는 `BackupEngineHandle` 단계 상태 머신(`Initialised` → `Streaming` → `Done`/`Failed`), `ThrottlePolicy` 구현(`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`), `ProgressTracker` ETA 스냅샷 및 한 줄 `render` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | 다섯 개 `ErrorClass` 버킷으로 분류된 15개 배리언트 `IntegrityError` 분류 체계, `CheckMode` 필터링(`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), `IntegrityReport` 집계, 단계별 `IntegrityEngine` 실행 |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | `AutoVacuumMode` / `VacuumOp` 권한 매트릭스(`NONE`, `FULL`, `INCREMENTAL`), LIFO `IncrementalSession` 자유 목록 축소, `Relocator` 페이지 포인터 재매핑, 전체 VACUUM `Engine` 단계 상태 머신 |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp`(`SQLITE_INSERT`/`UPDATE`/`DELETE`), 6종 훅 전반의 `HooksEngine` 슬롯 교체 핸들 등록, 8개 훅 슬롯 전체에 대한 `HookCallbacks` 타입 지정 디스패치 |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | 재현 가능한 xoshiro256** `DstSeed`, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule`(`FaultPowerLoss` 우선), `DstGenerator`, 내구성/원자성 `Oracle`, `DstHarness`, 스토리지 비의존 `bridge.drive`(페이저 수준 VFS 오류 주입이 진행 중인 동안 실행 재현 모드로 동작) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | `DifferentialCase` 설정/모드 정의, `RunResult` 행 및 부수 효과 스냅샷, 4가지 모드 `compare`(`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`), `DifferentialOracle` 불일치 요약 |
| **`auth`** | `action`, `decision`, `dispatch` | `AuthAction` 포맷팅 및 DML/DDL/메타/읽기 술어, `AuthDecision` 우선순위(`Deny > Ignore > Allow`), 내장 `AllowAll`/`AuthReadOnly` 훅을 갖춘 `Authorizer` |
| **`bind`** | `error`, `param`, `index`, `bindset` | `BindError` SQLite 코드, 6개 배리언트 `TypedParam`(`TpZeroBlob` 포함), 5가지 형식의 `ParamIndex` 슬롯 중복 제거, `BindSet` 바인딩/재설정/초기화 적용 |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | `ExportValue` SQL 리터럴 렌더링 및 `from_sql_value` L6 브리지, 의존성 순서 `dump_schema`, `DfInsert`/`DfCsv`/`DfJsonl` 행 방출기, 따옴표/주석 인식 `RestoreEngine` |
| **`uri`** | `decode`, `params`, `parser` | RFC 3986 `percent_decode`, `UriOpenMode`/`CacheMode`/`UriParams` 쿼리 파라미터 병합, `file:` URI 파싱 |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | `TextEncoding` SQLite 상수, UTF-8/UTF-16LE/UTF-16BE BOM 스니핑, BOM 없는 널 바이트 인코딩 휴리스틱 |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | 밀리초 단위 `DatetimeInstant`, Fliegel–Van Flandern 율리우스일 변환, ISO-8601 파싱/렌더링, 14개 SQLite 날짜 수정자, `strftime` 포맷팅 |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | `QueryPlanTree` 포레스트, `VdbeExplainTable` 옵코드 테이블, CLI 호환 `format_query_plan`/`format_vdbe` 렌더러 |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | 7개 `LimitDimension` 상한, `Permissive`/`SoftWarn`/`Strict` 정책, `BreachJournal`, `LimitTracker` 할당량 검사 |
| **`sql_render`** | `literal`, `expand`, `normalize` | SQL 리터럴 이스케이프, 위치/번호 기반 `?` 플레이스홀더 확장(`sqlite3_expanded_sql`), 플랜 캐시 쿼리 정규화(`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState`(`NONE`/`READ`/`WRITE`), `AutocommitFlag`, 첨부된 데이터베이스 전반의 스키마별 `TxnEngine` 추적 |
| **`column`** | `spec`, `value`, `coerce`, `row` | `ColumnSpec`/`ColumnSpecList` 메타데이터, 5가지 저장 클래스 `ColumnValue`, SQLite `to_int64`/`to_double`/`to_text`/`to_blob` 강제 변환, `ResultRow` 접근자 |
| **`journal_mode`** | `mode`, `semantics`, `transition` | 6개 `JournalMode` 배리언트(`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), 충돌 안전성 및 동시성 술어, `TransitionPlan` 단계 시퀀싱 |
| **`lockfile`** | `region`, `state`, `transition` | SQLite 1 GiB 바이트 범위 잠금 상수(`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), 5상태 `LockState` 계층 구조, `LockTransitionPlan` 적법성/연산 도출 |
| **`log`** | `level`, `record`, `sink`, `engine` | `SqliteLogLevel` 매핑(`notice`/`warning`/`error`), `LogSink` 임계값 필터, `LogEngine` 제한된 링 버퍼 디스패치(`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | 따옴표, 주석, `CREATE TRIGGER ... BEGIN ... END;` 중첩 깊이를 인식하는 `sqlite3_complete_bytes` SQL 구문 완전성 스캐너 |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy`(`NoRetry`, `ConstantRetry`, `ExponentialRetry`), DST `WaitForGraph` 사이클 감지기, ABA 스탬프 기반 LIFO `DbConnectionPool`, WAL `SnapshotTable`, `ThreadSafetyMode` 마커 |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | 플랜 노드별 `NodeStatTable`, 옵코드별 `OpStatTable`, `ProfileSession` 실행 스택, `EXPLAIN ANALYZE` 텍스트 렌더러 |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | `sqlite_autoindex_<table>_<n>` 생성기, `MasterTable`(`sqlite_master`), `SequenceTable`(`sqlite_sequence` `AUTOINCREMENT`), `TempMasterTable`(`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | 최고치(high-water) `StatusCounter`/`CounterPair` 및 격리된 `read_and_reset`을 지원하는 SQLite C-API 텔레메트리(`DbStatus`, `ProcessStatus`, `StmtStatus`) |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | B-트리 페이지 사용률 행(`DbStatTable`), `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` 스키마 집합, 스트리밍 `generate_series`(`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | N차원 `BoundingBox` 기하 구조, 리프/내부 `RNode` 커버 MBB, Guttman `quadratic_split`, `RTree` 삽입/검색/삭제, `RangeQuery` 모드 |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | 가상 테이블 `DistinctHint` 코드, `sqlite3_vtab_in_first`/`_in_next` 반복자, `NoChangeSignal`, `OnConflictAction`, `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | `SQLITE_CONFIG_*` 및 `SQLITE_DBCONFIG_*` 옵코드 분류 체계, 타입 지정 `ConfigValue` 강제 변환, 초기화 전/실행 중/종료 단계 `ConfigEngine` 게이트 |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode`(`ro`/`rw`), `BlobError` 코드, `BlobHandle` 범위/재오픈 추적, `BlobEngine` 읽기/쓰기 검증 |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | 기본 `sqlite3_<stem>_init` 심볼 도출, 독립적인 C 수준/SQL 수준 `LoadExtPolicy` 토글, `AutoExtensionRegistry`, `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | 재개 가능한 대량 갱신(RBU) `RbuStage`(`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), 단조 `BpProgress` 카운터, 결과, `Rbu` 핸들 |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | `SQLITE_RECOVER_*` 옵션(`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), `RecoveryStats` 카운터, 결과, URI/콜백 `Recover` 핸들 |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | 48바이트 이중 복사본 `WalIndexHeader` 직렬화, 8192슬롯 `HashGroup` 페이지-프레임 테이블, 5슬롯 `ReaderMarks` 저수위 추적, `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | SQL 문법, 파일 포맷 바이트 및 WAL 프레임 변이기(`Mutator`), 에이징 `Corpus`, 시그니처 중복 제거 `CrashBucket` |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | 동결된 VDBE `OpcodeKind` 와이어/이름 테이블, `OperandShape` 슬롯 레이아웃, 순수성/DML/호이스트 `Effects`, `OpcodeErrorCode` → `OpcodeDbError` 매핑 |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | SQLite C-API `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits`(`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`), `SQLITE_INDEX_CONSTRAINT_*` 코드 |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | 1–9바이트 varint, 레코드 직렬 타입, WAL 누적 체크섬, B-트리 리프/내부 셀을 위한 표준 와이어 포맷 참조 테스트 벡터 |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | SQL 윈도우 프레임 단위(`ROWS`/`RANGE`/`GROUPS`), 경계, `EXCLUDE` 정책, `is_well_formed` 검증, 전체 파티션 빠른 경로 술어 |
| **`errors`** | `code`, `message`, `engine` | 기본 및 32비트 `ExtendedCode` 패킹(`ExtIoErrRead`/`Write`), `SqlErrorMessage` 파싱 오프셋/시스템 errno, `sqlite3_err*` 접근자 |
| **`changes`** | `counter`, `engine`, `snapshot` | 커넥션별 `ChangeCounter`(직접 + 보조 행, `last_insert_rowid`), 32/64비트 `sqlite3_changes*` 래퍼, `ChangeSnapshot` 델타 |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, SQLite 점진적 백오프 스케줄(`sleep_ns_for_attempt`), 단일 슬롯 `BusyEngine` 핸들러 교체 |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode`(`CmStrict`/`CmDeferred`), `ConnectionState`(`CsLive`/`CsZombie`/`CsClosed`), `CloseEngine` `SQLITE_BUSY` 대 `close_v2` 드레인(drain) 시맨틱 |
| **`deserialize`** | `flags`, `image`, `engine` | `SQLITE_DESERIALIZE_*` `FlagSet`, 1 기반 페이지 `DbImage`, 제로 패딩 `SerializeEngine`, `DeserializeEngine` 검증/읽기 전용 우선순위 |
| **`memory_stats`** | `counter`, `engine`, `release` | `MemoryCounter` 소프트/하드 힙 제한, `sqlite3_memory_used`/`highwater` 재설정 래퍼, `RelaxationAttempt` 해제 할당량 추적 |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | `AutoVacuumRequest` 유휴 페이지 비율 계산, `DecisionOutcome`(`default_policy`/`threshold_policy`), `AutoVacuumEngine` 콜백 호출 |
| **`backup_api`** | `handle`, `outcome`, `request` | `BackupHandle` 페이지 수 진행률 추적, `BackupOutcome`(`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`), `BackupStepRequest`(`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | 잘 알려진 SQLite 포인터 태그(`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer`, 1 기반 태그 게이트 `BindPointerEngine` |
| **`changegroup`** | `group`, `ingest`, `outcome` | 스키마 인식 `Changegroup` 테이블/크기 추적, `IngestKind`(`IkBuffered`/`IkIterator`), `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | `ChangeOp`(`INSERT`/`UPDATE`/`DELETE`) 컬럼 테이블 술어, `IteratorState`, `FilterVerdict`, `ApplyFlags`, `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | `AutoCheckpoint` 페이지 임계값 트리거(기본 1000페이지), `CheckpointProgress` 잔여 프레임 계산, `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | `AuxRegistry` 인자별 핸들 슬롯, `FnResult` 배리언트, `FunctionContext`(`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | `CollationSpec` UTF-8/UTF-16/지연 디스크립터, `NeededHook`/`NeededOutcome`, `validate` 인코딩 검사 |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind`(`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec`, `validate_n_arg`(`-1..=127`) 검사 |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint`(`MATERIALIZED`/`NOT MATERIALIZED`), `CteDefinition` 컬럼/재귀 메타데이터, `WithClause` 조회/중복 검사 |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision`(`CdContinue`/`CdAbort`), 타입 지정 `ExecRow`/`ExecColumn` 레코드, `ExecOutcome`(`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | `FileCtrlOp`(`SQLITE_FCNTL_*`) 코드/쓰기 가능 여부, `FileCtrlRequest`, `FileCtrlResult` VFS 체인 연쇄 전달(`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | `FilenameHandle` 사이드카 파생(`-journal`, `-wal`, `-mj`), 순서 있는 `UriParameters` 및 `sqlite3_uri_{parameter,boolean,int64,key}` 접근자 |
| **`finalize`** | `action`, `outcome` | `FinalizeAction`(`FaFinalize`/`FaReset`/`FaClearBindings`) 바인딩 보존 규칙 및 `FinalizeOutcome` 고정(sticky) 최종 스텝 오류 축약 |
| **`free_api`** | `ptr`, `engine` | `OpaqueHandle` NULL 센티널 및 하드 제한 OOM 보존을 갖춘 `FreeEngine`(`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind`(`FkTrunk`/`FkLeaf`), 8바이트 헤더 / 4바이트 슬롯 트렁크 용량(`max_leaves_in_trunk`) 및 `TrunkHeader` 기하 구조 |
| **`fts5_api`** | `api`, `registration` | `Fts5Api` 가상 테이블 버전 게이팅(v2 토크나이저는 `iVersion >= 3`) 및 중복 검사 기반 `Fts5Registry` 토크나이저/보조 함수 테이블 |
| **`fts5_ranking_api`** | `params`, `score` | `Bm25Params`(`k1=1.2`, `b=0.75`) 검증과 `idf_rank`, `term_score`, `accumulate` 및 반전된 `sqlite_polarity` BM25 점수 계산 |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | `JoinKind` 보존/재정렬 게이트, `JoinAliasPair` ON/NATURAL 빌더 및 `JoinStrategy`(FULL OUTER JOIN용 `JsLeftThenRightFillup`) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage`(기본 `VIRTUAL` 대 디스크 점유 `STORED`) 및 `GeneratedColSpec` 제약 조건 적격성(`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | `ResultMatrix` 헤더/행 저장(`(nRow + 1) * nColumn` 평탄화 셀) 및 `sqlite3_get_table` / `sqlite3_free_table` 항수 검증 |
| **`having_clause_api`** | `reference`, `rule` | `ExprRefKind` 분류 및 단독 컬럼과 GROUP BY 없는 비집계 HAVING 절을 거부하는 `HavingClauseVerdict`(`classify`) |
| **`hot_journal_detector`** | `signal`, `verdict` | `HotJournalSignal` 프로브 및 5상태 `HotJournalVerdict`(`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) 재생 결정 |
| **`identifier_quote_api`** | `style`, `classify` | `QuoteStyle`(SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``) 이스케이프 규칙, 구분자 `classify` 및 `bare_is_valid` 식별자 문법 |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | `NullsPolicy`(`NULLS FIRST`/`LAST`/`DEFAULT`) ASC/DESC 해석, `compare_null_vs_val` 및 `KeyColumn` 정렬/콜레이션 빌더 |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind`(`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), `IndexDescriptor` 커버리지/포매팅 및 `CostAdjustment` 플래너 순위 |
| **`initialize`** | `phase`, `engine` | `InitPhase`(`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) 및 멱등 `InitEngine` / `drive_full` 서브시스템 기동 |
| **`integer_overflow_api`** | `policy`, `arithmetic` | `OverflowPolicy`(`OpPromoteReal`/`OpWrap`/`OpError`) 기본값 및 정밀 `Int64` `add`/`sub`/`mul`/`div`/`neg` 오버플로 프로브(`INT64_MIN` 포함) |
| **`integrity_walker_api`** | `finding`, `walker` | 8개 배리언트 `FindingKind` 구조적/논리적 심각도 등급 및 `WalkerIntegrityReport` `PRAGMA integrity_check` 결과 행 누적 |
| **`interrupt`** | `token`, `engine` | `InterruptReason`/`InterruptToken` 상태 머신(`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` 및 `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | 단조 나노초 `Deadline`(`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) 및 단발성 `DeadlineEngine` 틱 드라이버 |
| **`io_methods`** | `method_set`, `version` | `sqlite3_io_methods` v1/v2/v3 기능 집합(`supports_wal`, `supports_mmap`) 및 `IoMethodsVersion` 일관성 검증 |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome`(`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), `StmtCursor` 종료 상태 가드 및 `step_once`/`collect_all` 드라이버 |
| **`journal_header_api`** | `constants`, `header` | 28바이트 롤백 저널 헤더 매직(`0xD9D505F920A163D7`), 2의 거듭제곱 섹터/페이지 검증 및 `0xFFFFFFFF` 미지 길이 센티널 |
| **`json1_fn_taxonomy`** | `kind`, `entry` | 5개 `JsonFnKind` 순수성/출력 분류 및 고정/가변 항수 검사를 갖춘 16개 함수 SQLite JSON1 `FnEntry` 레지스트리 |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode`(`json_each` 대 재귀 `json_tree`), `JsonTypeName` 컨테이너/스칼라 술어 및 8개 컬럼 `WalkRow` 메타데이터 |
| **`json_path_api`** | `segment`, `path` | `PathSegment`(`$`, `.key`, `[n]`, `[#-n]`, `.**`) 및 `JsonPath` 적격성, 와일드카드 감지 및 구체 경로 게이트 |
| **`json_subtype`** | `tag`, `dispatch` | `'J'`(`0x4A`) 서브타입 태그, `JsonbKind` 4비트 니블(`0x0..0xF`) 및 `FunctionFlags` 서브타입 전파/제거 규칙 |
| **`jsonb_binary_format`** | `element`, `header` | 13개 배리언트 `JsonbElementType` 니블 분류 체계 및 빈 페이로드 검사를 갖춘 1바이트 인라인 / 1-2-4-8바이트 확장 JSONB `Header` 코덱 |
| **`keyword_api`** | `table`, `engine` | 안정적인 대문자 SQLite 키워드 테이블(`keywords`, `keyword_count`) 및 대소문자를 구분하지 않는 길이 제한 `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass`(`KcFullReserved`/`KcContextReserved`/`KcFallback`), 문법 위치 사용 가능 여부 및 대소문자 미구분 `find` |
| **`limits_api`** | `category`, `budget` | 12개 전체 `SQLITE_LIMIT_*` 범주, `default_hard_max` 상한 및 커넥션별 `LimitBudget.sqlite3_limit` 조회/하향/클램핑 시맨틱 |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig`(기본 120 KB, 2크기 모드, 슬롯 적합성 검사) 및 `LookasideStats` 히트율, 소진 및 피크 추적 |
| **`malloc_fault_injection`** | `schedule`, `engine` | 결정론적 ENOMEM 테스트 스케줄(`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) 및 `FaultEngine.tick` 오류 카운터 |
| **`master_btree_meta`** | `meta`, `row` | 데이터베이스 헤더 `MetaSlot` 인덱스(`0..7`, `15`), `WITHOUT ROWID` 스키마 형식 검사 및 `sqlite_schema` `SchemaRow` / 자동 인덱스 술어 |
| **`math_fn_package`** | `kind`, `registry` | 7개 SQLite 수학 함수 그룹(`MathKind`) 및 가변 인자 `log` 항수 조회를 지원하는 30개 항목 `MathEntry` 레지스트리 |
| **`mem_methods`** | `vtable`, `stats`, `engine` | `sqlite3_mem_methods` 유효성 검사(`is_viable`/`missing_methods`), `MemMethodStats` 회계 및 8바이트 `default_roundup` |
| **`memdb_vfs_api`** | `policy`, `uri` | `MemdbPolicy` 최대 크기/불변 상한(`fits`, `set_max_bytes`) 및 `MemdbOpenSpec` `:memory:` / `file:/memdb` URI 캐시 모드 파싱 |
| **`mmap_region_api`** | `policy`, `region` | `MmapPolicy` `SQLITE_MAX_MMAP_SIZE` 상한 클램핑 및 `MmapRegion` 오프셋/범위 포함 및 중첩 기하 구조 |
| **`mutex`** | `kind`, `state`, `methods` | 11개 `MutexClass` SQLite 코드, `MutexState` 고속 대 재귀 소유권 규칙 및 `MutexMethods`(`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode`(`BmDebug`/`BmRelease`) 및 `MutexAssertEngine`의 `sqlite3_mutex_held` / `sqlite3_mutex_notheld` 디버그 검사 대 릴리스 무연산(no-op) |
| **`next_stmt`** | `stmt_list`, `engine` | 삽입 순서를 유지하는 `StmtList` 활성 구문 레지스트리 및 `sqlite3_next_stmt` / `walk_all` 연결 구문 순회 |
| **`omit_join_ordering`** | `reason`, `lattice` | 7개 재정렬 장벽 `Reason` 배리언트(`CROSS JOIN`, 외부 조인, 구체화된 CTE) 및 비트맵 격자 `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | `SQLITE_OPEN_*` `OpenV2Flags` 검증, `OpenTarget`(`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) 해석 및 `OpenResult` 결과 |
| **`os_init_api`** | `phase`, `engine` | `OsPhase`(`OsFresh`/`OsInitialised`/`OsTornDown`) 및 `OsInitEngine` 멱등 `sqlite3_os_init` / `sqlite3_os_end` 호출 추적 |
| **`overflow_page_api`** | `layout`, `chain` | 4바이트 오버플로 페이지 헤더 기하 구조(`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) 및 `OverflowCursor` 페이지 수 계산 |
| **`page_struct`** | `extra`, `page` | `SQLITE_CONFIG_PCACHE_HDRSZ` 8바이트 `round_up` 정렬(`ExtraSlot`) 및 `PcachePage` 할당/추가 슬롯 술어 |
| **`pager_state_machine`** | `state`, `transition` | 7개 `PagerState` 잠금/읽기/쓰기 불변성 및 `PagerEvent` `step` 전이(`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | `PartialIndexSpec` 술어/항수 메타데이터 및 3치 `Applicability`(`AppUsable`/`AppUnusable`/`AppInconclusive`) 분류 |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | `PageSlot` 고정(pin)/더티/축출 가능 플래그, LRU `PCache` 축출/절단 및 `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` 파사드 |
| **`pcache_dirty_list`** | `state`, `list` | 4상태 `DirtyState`(`clean`/`dirty`/`writing`/`pinned`) 및 MRU/LRU `DirtyList` `touch`, `first_evictable` 및 플러시 집계 |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand`(`0`/`1`/`2`), `sqlite3_pcache_methods2` `PcacheMethodSet` 유효성 및 `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | 5개 `PragmaCategory` 가변성 클래스 및 표준 SQLite PRAGMA 테이블(`all_pragmas`, 대소문자 미구분 `find`) |
| **`prefix_like_opt`** | `pattern`, `range` | `LIKE`/`GLOB` 리터럴 접두사 추출(`extract_prefix`, `is_pure_literal`) 및 반개방 `[lo, hi)` `PrefixRange` 플래너 스캔 경계 |
| **`prepare`** | `flags`, `request`, `result` | `SQLITE_PREPARE_*` v3 플래그(`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), `PrepareApiVersion` 요청 및 `PrepareResult` 상태 도우미 |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp`(`INSERT`/`DELETE`/`UPDATE`), `PreupdateContext` rowid/컬럼 추적 및 `ValueView`(`old`/`new`) 접근 가드 |
| **`printf_api`** | `conv`, `builder`, `engine` | SQLite `printf` 변환 지정자(`%q`/`%Q`/`%w`/`%z`), 유계 `PrintfBuilder` 포매팅 및 `PrintfEngine` 카운터 |
| **`prng`** | `seed`, `arc4`, `engine` | `PrngSeed` 초기화, 결정론적 `Arc4State` 키스트림 생성기 및 `reset_prng`를 지원하는 `PrngEngine` 바이트/int64 추출 |
| **`progress`** | `handler`, `tick`, `engine` | `ProgressHandler` N-옵코드 간격, `ProgressTick` 인터럽트 결정 및 `ProgressEngine` VM 옵코드 콜백 회계 |
| **`pushdown_filter_api`** | `target`, `eligibility` | `PushdownTarget` 서브쿼리/뷰 종류 및 `LIMIT`, 윈도우 함수 또는 `DISTINCT`를 차단하는 `PushdownEligibility` 플래너 규칙 |
| **`query_flattening_rule`** | `rule`, `context` | 21개 규칙 `FlatteningRule` 카탈로그 및 외부 쿼리로의 서브쿼리 평탄화를 게이팅하는 `FlattenContext` 사전 조건 |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency`(`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) 및 `HoistPlan` 루프 불변 호이스팅 결정 |
| **`randomness_api`** | `request`, `engine` | `RandomRequest`(`zero`/`negative`/`positive` 무연산 검사) 및 `RandomnessEngine` `drive` 재시드/채우기 회계 |
| **`rebaser`** | `config`, `handle`, `outcome` | `PriorRebase` 체인지그룹 페이로드 구성, `Rebaser` 구성/기록/해제 수명 주기 및 `RebaseOutcome` 상태 코드 |
| **`recursive_cte_queue`** | `mode`, `queue` | BFS/DFS `TraversalMode` 속성 및 재귀 CTE용 `WorkQueue` 삽입/제거/조회/최고치(high-water) 회계 |
| **`release_memory_global`** | `request`, `engine` | `ReleaseRequest` 바이트 예산 검사 및 `ReleaseMemoryEngine` `sqlite3_release_memory` 회수 가능 풀 회계 |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError`(`SQLITE_NOMEM`/`SQLITE_TOOBIG`), `ResultPayload` 스칼라/blob/zeroblob 종류 및 `ResultEngine` 서브타입/덮어쓰기 슬롯 |
| **`returning_clause_api`** | `spec`, `row`, `engine` | `ReturningSpec` `*`/컬럼/rowid/표현식 프로젝션, `ReturningRow` 셀 및 `ReturningEngine` 항수 검증 행 방출 |
| **`row_value_api`** | `shape`, `compare` | `RowShape` 스칼라/튜플 항수 일치, `CmpOp` NULL 안전/정렬 연산 및 3치 `Tri`(`TRUE`/`FALSE`/`UNKNOWN`) 논리 |
| **`rowid_api`** | `kind`, `policy` | `RowidKind`(`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) 기능 및 단조/재스캔 `scheme_for` 할당 정책 |
| **`rtree_geom`** | `verdict`, `registration` | `RtreeVerdict`(`outside`/`partial`/`inside`) 가지치기 술어 및 `(name, kind)` 중복 제거 `GeomRegistry` 콜백 |
| **`rtree_index_info`** | `bbox`, `node` | N차원 `RtreeBBox` 적격성/교차/범위 기하 구조 및 R-트리 노드 팬아웃/과소/과밀 페이지 임계값 |
| **`savepoint_ops_api`** | `op`, `stack` | `SavepointOp`(`BEGIN`/`RELEASE`/`ROLLBACK_TO`) 술어 및 `SavepointStack` 중첩 되감기 시맨틱 |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | `SQLITE_SCANSTAT_*` 필드 분류 체계, `FetchRequest`/`ScanValue` 형태 일치 및 `ResetEngine` 카운터 초기화 |
| **`schema_migration_state`** | `phase`, `session` | 7단계 `Phase`(`init`..`done`/`failed`) 잠금/전이 규칙 및 `MigrationSession` 행/인덱스 진행률 추적 |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters`(`schema_version`/`user_version`/`application_id`), 알려진 앱 ID 및 읽기 전용/쓰기 가능 `VersionEngine` |
| **`session_api`** | `handle`, `op`, `outcome` | `SessionHandle` 테이블 첨부, 12개 `SessionOp` 생성기/변경자 및 정규화된 `SessionOutcome` 상태 도우미 |
| **`session_attach_api`** | `mode`, `session` | `AttachMode`(`all`/`specific`/`filter`), rowid/가상 테이블 적격성 및 `SessionAttach` 기록 규칙 |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | FTS5(`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) 및 R-트리(`_node`/`_rowid`/`_parent`) 섀도 테이블 명명 |
| **`shutdown`** | `subsystem`, `phase`, `engine` | 5개 서브시스템 `init_order`/`shutdown_order` 해제, `ShutdownPhase` 추적 및 `ShutdownEngine` 미세 단계 |
| **`sleep_api`** | `request`, `engine` | `SleepRequest` 무연산/나노초 변환 및 `SleepEngine` `sqlite3_sleep` 하한 클램핑 회계 |
| **`snapshot_api`** | `handle`, `op`, `result` | WAL 워터마크 `SnapshotHandle` 순서 지정/해제, 6개 `SnapshotOp` 술어 및 `SnapshotOrder`/`SnapshotResult` 코드 |
| **`snapshot_isolation_api`** | `handle`, `level` | WAL 세대/쿠키 `SnapshotIsolationHandle` 비교 및 `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` 규칙 |
| **`soft_heap`** | `limit`, `pressure`, `engine` | `SoftHeapLimit` 최고치 추적, `PressureCallback` 이벤트 및 `SoftHeapEngine` 회수/하드 한도 허용 |
| **`sorter_api`** | `state`, `pma`, `engine` | 4상태 `SorterState`, `PmaRun` 스필 기술자 및 `SorterEngine` 자동 스필/병합/배출 드라이버 |
| **`sqlar_api`** | `compress`, `entry` | `CompressionDecision`(`too-small`/`store`/`compress`) 임계값 로직 및 `SqlarEntry` 파일/디렉터리/비율 도우미 |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | 일반 대 윈도우 `CallbackSlot`(`xStep`/`xFinal`/`xValue`/`xInverse`) 규칙 및 `AggState` 활성 윈도우 회계 |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `SQLITE_STMTSTATUS_*` `StmtCounters`, `busy`/`readonly`/`explain` 플래그 및 `SqlView` 원본/확장/정규화 SQL |
| **`stmt_param_mapping`** | `form`, `mapping` | `?`/`?NNN`/`:name`/`@name`/`$name` `StmtParamForm` 분류 체계 및 1기반 `Mapping` 슬롯 할당/해석 |
| **`strcmp_api`** | `compare`, `glob`, `like` | 반복형 `sqlite3_stricmp`, 유계 `sqlite3_strnicmp`, 대소문자 구분 `sqlite3_strglob` 및 이스케이프 처리된 `sqlite3_strlike` |
| **`subjournal_api`** | `mark`, `record` | `SubjMark` 세이브포인트 롤백/절단 지점 및 `SubjRecord` 디스크상 길이(`4 + page_size`) 및 바이트 오프셋 |
| **`subprograms`** | `program`, `recursion`, `registry` | 트리거/CTE `SubProgram` 메타데이터, `RecursionGuard` 깊이/순환 제한 및 `SubProgramRegistry` 테이블 무효화 |
| **`table_metadata`** | `column_info`, `query` | `ColumnInfo` 일관성 및 SQLite `affinity_hint` 규칙, `TableColumnQuery`/`QueryOutcome` 조회 래퍼 |
| **`temp_path`** | `slot`, `engine` | `PathSlot` 초기화 전 동결 가드 및 이중 슬롯 `TempPathEngine`(`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | 29개 배리언트 `TestCtrlOp`(`SQLITE_TESTCTRL_*`) 운영 안전성 술어 및 `TestControlEngine` 호출 추적 |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | 계층 `CoverageReport`, `DiffResult` 비교 모드, `StepClock`/`DstLedger`, `PropertyMutator` 퍼저 및 바이트 벡터 |
| **`threadsafe`** | `mode`, `engine` | `TsMode`(`single-thread`/`multi-thread`/`serialized`) 코덱 및 하향 전환 전용 `ThreadsafeEngine` 정책 |
| **`token_kind_api`** | `kind`, `properties` | 13개 클래스 SQL `TokenClass` 분류 체계(`meaningful`/`literal`/`comment`) 및 `TokenSpan` 바이트 범위 도우미 |
| **`tokenizer_interface_api`** | `method`, `token` | FTS5 `TokenizerMethod`(`xCreate`/`xDelete`/`xTokenize`), `xTokenize` 모드 플래그 및 `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | `SqliteTraceEvent`/`TraceMask` 빌더, 타입 지정 `TracePayload` 레코드 및 `TraceHandler`(`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | 폐기된 `sqlite3_trace`/`sqlite3_profile` `LegacyHookKind` 및 `LegacyTraceEngine` 슬롯 디스패치 |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `SQLITE_TRACE_*` `TraceEventMask`, `CallbackSpec` null 검사 및 `TraceEngine` 전달/폐기 이벤트 회계 |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `BEFORE`/`AFTER`/`INSTEAD OF` `TriggerTiming`, `TriggerEvent` `OLD`/`NEW` 가시성 및 `TriggerSpec` 빌더 |
| **`two_phase_commit_api`** | `phase`, `coordinator` | 7단계 `TpcPhase` 복구 규칙 및 다중 DB `TpcCoordinator` 커밋/서브저널/마스터 저널 언링크 |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` `BeginMode`, `TxnOp`(`BEGIN`/`COMMIT`/`ROLLBACK`) 및 `TxnOutcome` 코드 |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | `PRIMARY KEY`/`UNIQUE` 규칙, 5가지 `UniqueFkAction` 참조 동작 및 `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` `LockStyle` 속성 및 `FsCapabilities` 잠금 스타일 리졸버 |
| **`unlock_notify`** | `request`, `engine` | `RegistrationRequest` 등록/취소 및 `UnlockNotifyEngine` 순환 탐지 교착 상태 거부(`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `UPDATE ... FROM` `SourceKind`(`table`/`subquery`/`cte`/`vtab`) 및 `UpdateFromSpec` 자기 조인 적격성 |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction`(`DO NOTHING`/`DO UPDATE`), `ConflictTarget` 부분 술어 및 `UpsertClause` 빌더 |
| **`utf16_codec`** | `byte_order`, `codec` | `ByteOrder`(`LE`/`BE`) 쌍 스왑, `encode_u16`/`decode_u16` 및 UTF-16 코드 단위 길이 도우미 |
| **`vacuum_into_api`** | `mode`, `spec` | `VacuumMode`(`in_place`/`into`) 잠금/동시성 규칙 및 `VacuumSpec` 첨부 DB/대상 검증 |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype`(`INTEGER`..`NULL`), `SqliteApiValue` 플래그(`frombind`/`nochange`/`subtype`) 및 `sqlite3_value_*` 접근자 |
| **`value_dup_api`** | `handle`, `registry` | `DupHandle` 수명 추적 및 `DupRegistry` `sqlite3_value_dup`/`sqlite3_value_free` 이중 해제 검사 |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | `MemKind` SQL 타입 코드, 상호 배타적 `MEM_*` 소유권 비트맵 및 `MemCell` 초기화/일관성 가드 |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | B-트리 정렬/채움, SQLite 헤더 레이아웃, 조인/집계 시맨틱, VDBE 태그 격자 및 WAL 복구를 위한 순수 구조 불변량 |
| **`version_api`** | `identity`, `compile_option`, `engine` | `LibVersion` 숫자/텍스트 포맷팅, 대소문자 비구분 `OptionRegistry` 및 `sqlite3_libversion`/`compileoption_*` 퍼사드 |
| **`vfs_api`** | `entry`, `registry` | `VfsEntry` 조회 매칭 및 `VfsApiRegistry` `register`/`find`/`unregister` 기본 VFS 승격 |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod`(`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), 32 KiB 영역 및 8슬롯 `SQLITE_SHM_*` 잠금 검증 |
| **`view_variants_api`** | `scope`, `spec` | `ViewScope`(`main`/`temp`/`attached`) 영속성 규칙 및 `ViewSpec` 열 별칭/IF NOT EXISTS 명세 |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind`(`normal`/`hidden`/`generated_virtual`/`generated_stored`) 및 `VtabColumnSpec` `SELECT *`/PK 자격 |
| **`vtab_collation`** | `lookup`, `engine` | `CollationTable` 제약별 조회 및 `sqlite3_vtab_collation` / `BINARY` 폴백 접근자 |
| **`vtab_in`** | `mode`, `registry` | `RequestMode`(`bHandle`에서 유도된 `query`/`commit`/`revert`) 및 `VtabInRegistry` `sqlite3_vtab_in` 디스패치 상태 |
| **`vtab_module`** | `method_set`, `version` | `VtabModuleMethodSet` 필수 슬롯 유효성, 동명(eponymous) 탐지 및 `iVersion` 1–4 일관성 검사 |
| **`wal2_mode_api`** | `slot`, `engine` | 이중 슬롯 `WalSlot`(`wal-0`/`wal-1`) 역할 및 `Wal2Engine` 단일 라이터 순환 및 체크포인트 |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | WAL 32B/24B 헤더 크기, LE/BE 매직, 2의 거듭제곱 페이지 크기, 커밋 프레임 검사 및 솔트 매칭 |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*`(`passive`/`full`/`restart`/`truncate`), `CheckpointResult` 및 단계별 `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | `TermOp` 인덱스 활용 가능성(sargability), 커서 비트셋 `WhereTerm` 범위/조인 등식 규칙 및 `WhereClause` 항 통계 |
| **`where_loop_cost_model`** | `logest`, `loop_` | 고정 소수점 `logest` 산술(`from_int`/`mul`/`div`/`add`) 및 `WhereLoop` 비용/카디널리티/지배 선택 |
| **`win32_vfs_paths`** | `kind`, `prefix` | Win32 `PathKind`(`drive_absolute`/`unc`/`device`/...) 및 `MAX_PATH`(`>260`) `\\?\` / `\\?\UNC\` 접두사 결정 |
| **`window_partition_api`** | `boundary`, `runner` | `BoundaryVerdict`(`first`/`continue`/`boundary`) 파티션 키 비교 및 `WindowRunner` 행/파티션 추적 |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource`(`constraint`/`rowid`/`limit`/`offset`) 및 `FilterFrame` 제약/푸시다운 적격성 검사 |
| **`affinity_matrix_api`** | `affinity`, `classify` | SQLite §3.1 `MatrixAffinity`(`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), STRICT 규칙, 강제 변환 우선순위 및 대소문자 비구분 `classify` |
| **`alter_table_api`** | `restriction` | PK/UNIQUE/NOT NULL/FK/뷰 제한을 위한 `ALTER TABLE` `Rejection` 분류 체계(`classify_add_column`/`classify_drop_column`) |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, 예약된 `main`/`temp` 검사 및 `AttachEngine` 스키마 제한과 대소문자 비구분 조회 |
| **`authorizer_api`** | `decision`, `engine` | `Decision`(`SQLITE_OK`/`DENY`/`IGNORE`) 코드 왕복 변환 및 `AuthorizerEngine` 슬롯 수명 주기와 prepare 거부 |
| **`bind_blob_v2`** | `spec`, `engine` | `BindBlobSpec` 32비트 v1 / 64비트 v2 경계 및 `BindBlobEngine` `sqlite3_bind_blob` 상태 코드(`0`/`25`/`21`/`18`)와 `bound_size` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind`(`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` 및 1기반 `ParamTable` 개수/이름/인덱스 조회 |
| **`bind_text_v2`** | `spec`, `engine` | `BindTextSpec` UTF-8/UTF-16 짝수 바이트 검증 및 `BindTextEngine` `sqlite3_bind_text` 슬롯 바인딩과 거부 |
| **`bind_zeroblob`** | `spec`, `engine` | `ZeroBlobSpec` v1/v2 범위 검증, 음수 v1 빈 블롭 클램핑 및 `LimitBudget` 제한이 적용된 `ZeroBlobBindEngine` |
| **`bitvec_api`** | `node`, `bitvec` | 512바이트/4096비트 `NodeKind`(`leaf`/`hash`/`internal`) 임계값 및 `Bitvec` 밀도와 126개 요소 승격 |
| **`bitvec_test_api`** | `bitvec`, `harness` | 바이트 올림 `PagerBitmap`(`get`/`set`/`clear`/`reset`) 및 `TestOp` 중복/미스/개체 수 테스트 하네스 |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | `CellKind`(`0x0D`/`0x05`/`0x0A`/`0x02`) 술어 및 `ParsedCell` 오버플로와 구조 불변량 검사 |
| **`changeset_apply_policy`** | `flags`, `policy` | `SQLITE_CHANGESETAPPLY_*` 플래그(`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` 및 `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | `ConflictReason`(1–5), `Disposition`(`OMIT`/`REPLACE`/`ABORT`) 및 `RowOp`(`INSERT`/`UPDATE`/`DELETE`) 와이어 코드 |
| **`checkpoint_frame_range`** | `range`, `session` | 양 끝 포함 1기반 `FrameRange` 소비 및 `CkptSession` 상태 전이, 백로그와 진행률 비율 |
| **`cksm_file`** | `status`, `engine` | `CksmStatus`(`not-checked`/`verified`/`corrupted`) 및 `CksmEngine` 예약 바이트와 `SQLITE_FCNTL_CKSM_FILE` 검증 패스 |
| **`client_data`** | `registry` | `ClientDataRegistry` 연결별 명명된 핸들 슬롯(`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` 및 `close` |
| **`collation_policy_api`** | `policy`, `compare` | `CollationPolicy`(`BINARY`/`NOCASE`/`RTRIM`) 규칙 및 ASCII 대소문자 폴딩과 후행 공백 제거를 갖춘 바이트 수준 `compare` |
| **`column_origin`** | `info`, `engine` | `ColumnOriginInfo` 파생 표현식 검사 및 `ColumnOriginTable` `sqlite3_column_{database,table,origin,decltype}` 접근자 |
| **`column_text16`** | `view`, `engine` | `U16ColumnView` LE/BE 바이트 및 코드 단위 개수와 `Text16Row` `sqlite3_column_text16`/`sqlite3_column_bytes16` 접근자 |
| **`commit_phasetwo`** | `phase`, `engine` | `CommitPhase` 상태 머신 및 `CommitEngine` 2단계 커밋(`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), 롤백과 재설정 |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory`(`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) 및 대소문자 비구분 `SQLITE_*` 플래그 조회 |
| **`create_table_default_cols`** | `implicit`, `infer` | 암시적 `rowid`/`_rowid_`/`oid` 별칭 규칙 및 `CREATE TABLE ... AS SELECT` 컬럼 추론과 `_N` 충돌 해소 |
| **`cross_db_ref_api`** | `reference`, `resolver` | `CrossDbTableRef` 한정 이름/예약 스키마 검사 및 `SchemaRegistry`의 `main → temp → attached` 순서 해석 |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions`(`DsFilename`/`DsInline`, 헤더/구분자/인용 옵션) 및 `infer_schema` `CREATE TABLE x(c0 TEXT, ...)` 추론 |
| **`cursor_hint_codes`** | `flag`, `hint` | `BTREE_*` 비트마스크 플래그(`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) 및 `CursorHint`(`RANGE`/`FLAGS`) 코드 |
| **`database_file_object`** | `handle`, `registry` | `FileObjectHandle` 널/포인터 검사 및 `FileObjectRegistry`의 스키마별 `sqlite3_database_file_object` 조회 |
| **`db_handle`** | `handle`, `engine` | `DbHandle` `main`/`temp`/첨부 스키마 메타데이터 및 `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` 접근자 |
| **`db_release_memory_api`** | `lookaside`, `engine` | `Lookaside` 고정 슬랩 할당/배출 및 `DbReleaseEngine` `sqlite3_db_release_memory` 룩어사이드+페이지 캐시 회수 |
| **`dbpage_vtab_api`** | `row`, `write_guard` | `DbPageRow` 1페이지/NULL 검사 및 `WriteGuard` 읽기 전용, 1페이지 `writable_schema` 및 활성 트랜잭션 쓰기 판정 |
| **`declare_vtab_api`** | `declaration`, `engine` | `DeclarationText` `CREATE` 구문 형태 검사 및 `DeclareVtabEngine` `sqlite3_declare_vtab` 수락/거부 캐시 |
| **`default_value_api`** | `current_marker`, `form` | `CurrentMarker`(`CURRENT_DATE`/`TIME`/`TIMESTAMP`) 길이 및 `DefaultForm` 리터럴 대 `ADD COLUMN` 표현식 규칙 |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | `FkMode`(`IMMEDIATE`/지연 가능) 구문 대 커밋 시점 적용 및 `ViolationSet` 미해결/해결 커밋 안전성 |
| **`destructor_api`** | `kind`, `engine` | `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` `BindDestructorKind` 왕복 변환 및 `DestructorEngine` 호출 횟수 |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig`(`defensive`/`legacy`/`permissive`) 및 `resolve` 식별자 대 레거시 문자열 폴백(`PRAGMA` 거부) |
| **`drop_modules`** | `keep_list`, `plan` | `KeepList` 중복 제거, `recommended_safe_keep` 및 `DropPlan` `build_plan` 유지/제거 분할 |
| **`eqp_node_emitter`** | `node`, `render` | `EqpNode`/`EqpTree` 순환 안전 깊이 및 자식 조회와 `\|--` 들여쓰기 `render_line`/`render_all` |
| **`exec_row_callback`** | `row`, `verdict` | `ExecCallbackRow` 항수/적격성 검사 및 0이 아닌 반환값을 `SQLITE_ABORT`(`4`)로 매핑하는 `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`, `formatter` | 8열 `ExplainOpcodeRow` 빌더(`p1`–`p5`, 선택적 주석) 및 파이프 구분 셸 `format_row` |
| **`expr_const_folding`** | `level`, `classify` | 4계층 `ConstLevel` 만남 격자(`variable`..`compile_const`), 결정적 함수 상한 제한 및 행 루프 호이스팅 |
| **`expr_decorrelation`** | `position`, `eligibility` | `SubqueryPosition` 세미 조인/안티 세미 조인/스칼라 형태 및 `ExprDecorrelationVerdict` `classify` 비상관화 적격성 |
| **`expr_index_api`** | `expr_key`, `spec` | `ExprKey`(`column`/`expression`) 태깅 및 `ExprIndexSpec` 일반, 혼합, 순수 표현식 인덱스 분류 |
| **`expr_precedence_api`** | `op`, `level` | 32개 연산자 `ExprOp` 분류 체계, 11개 SQLite 우선순위 단계(`1..11`) 및 `left`/`right`/`non` 결합성 |
| **`extended_codes`** | `state`, `engine` | `ExtendedCodeState` 전환 및 `sqlite3_extended_result_codes`/`project_code` 기본 8비트 마스킹 대 전체 코드 통과 |

#### VFS 플래그 및 `a..c` 단일 파일 카탈로그 {#vfs-flags-and-a-c-catalogues}

| 그룹 | 포함 카탈로그 | 표면 |
| --- | --- | --- |
| **L0 VFS 플래그** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, `SQLITE_IOCAP_*` 원자적 쓰기 크기 등급, `SQLITE_LOCK_*` §7.4 전이, 8슬롯 `SQLITE_SHM_*` / 32 KiB 반올림 및 `SQLITE_SYNC_*` 비트마스크 |
| **집계, 바인딩 및 블룸 필터** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | `sqlite3_aggregate_context` 슬롯, `xStep`/`xFinal`/`xValue`/`xInverse` 훅, 단조 `AUTOINCREMENT`, 백업 핸들 검증, 파라미터 개수/인덱스/이름/포인터 소멸자/초기화 API 및 블룸 FPR 휴리스틱 |
| **B-트리 균형, 탐색 연산 및 비지 백오프** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7가지 B-트리 불변량, `balance_quick`/`deeper`/`nonroot` 전략 선택, `EQ`/`GE`/`LE`/`GT`/`LT` 탐색 반전, 12단계 비지 재시도 스케줄 및 `carray()` 가상 테이블 필터 |
| **PRAGMA 게이트 및 크기 설정** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | 오프셋 68 빅엔디안 `application_id`, `auto_vacuum` 빈 DB 규칙, `automatic_index` 플래너 게이트, `-2000` KiB / 페이지 `cache_size`, ASCII `LIKE` 폴딩, `cell_size_check` `SQLITE_CORRUPT` 및 `compile_options` 가용성 |
| **SQL 표현식, 컬럼 및 충돌 동작** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | 3치 `BETWEEN`/`CHECK`(`275`), `CASE` 형태, `char`/`unicode`/`hex`/`unhex`, 컬럼 개수/선언 타입/출처/타입 강제 변환, `UNION`/`INTERSECT`/`EXCEPT`, `concat_ws` NULL 건너뛰기 및 `ON CONFLICT` 동작 |

#### `d..j` 단일 파일 카탈로그 {#d-j-single-file-catalogues}

| 그룹 | 포함 카탈로그 | 표면 |
| --- | --- | --- |
| **연결 인트로스펙션, 오류 및 메모리 해제** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | `sqlite3_data_count` 단계, 더티 페이지 `cacheflush`, 스키마 파일명 및 읽기 전용 사유, 연결별 메모리 해제, `dbpage` 쓰기 가드, 13개 `SQLITE_DBSTATUS_*` 코드, 오류 바이트 오프셋 및 `errstr` 테이블, `sql`/`expanded_sql`/`normalized_sql` 수명 |
| **PRAGMA 게이트, 저널 모드 및 증분 배큠** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | `data_version` 변경 감지, `foreign_keys` / `defer_foreign_keys` 커밋 게이팅, `freelist_count` 단편화 및 배큠 권고, `incremental_vacuum(N)` 단계 가드, 6가지 `journal_mode` 프로필, 배타적 잠금 전이 계획 및 `journal_size_limit` 절단 |
| **DDL/DML, 외래 키, 뷰 및 충돌 동사** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | 19자리 초과 포화 처리가 적용된 `(N, M)` 선언 타입 파서, `sqlite3_drop_modules` 유지 집합, `DROP VIEW [IF EXISTS]` 검사, 7단계 트리거/외래 키 쓰기 순서, `PRAGMA foreign_key_check` 행 및 `INSERT OR` 충돌 동사(`1..5`) |
| **표현식, 플래너 힌트, 리터럴 및 식별자 해싱** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | 날짜/시간 단위 및 수정자, §4.2 표현식 친화도 및 `COLLATE` 우선순위, `IN` 서브쿼리 구체화 전략, REAL 대 INTEGER 리터럴 분류, 대소문자 비구분 `HashTable`, `INDEXED BY`/`NOT INDEXED` 힌트 및 스캔 힌트 비트마스크 |
| **SQL 함수, JSON 집계, FTS5 및 가상 테이블** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | `printf`/`format` `%q`/`%Q` 지정자, 13개 FTS5 보조 콜백 및 `offsets()` 적중 렌더링, `generate_series` 기본값/방향, `LIKE`/`GLOB` 접두사 범위 축약, 3치 `iif()` 및 `'J'` 서브타입 `json_group_array`/`json_group_object` 누적기 |

#### `j..r` 단일 파일 카탈로그 {#j-r-single-file-catalogues}

| 그룹 | 포함 카탈로그 | 표면 |
| --- | --- | --- |
| **JSON1, 키워드, SQL 연산자 및 NULL/수치 헬퍼** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | RFC 7396 JSON 병합 패치 규칙, `json_each`/`json_tree` 8컬럼 순회기, 147개 SQLite 키워드, `LIKE ESCAPE` 검증, `LIMIT`/`OFFSET` 오버플로 가드, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, NUMERIC 친화도 강제 변환 및 10진수/`0x`/`0b`/과학적 표기 리터럴 파싱 |
| **콜레이션, 정렬, 바이트 길이 및 PRNG 내장 함수** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | ASCII `NOCASE` 폴딩 및 ICU 정책 분리, `octet_length()` 직렬 너비(`Int64.MIN` 포함), `ORDER BY` `NULLS FIRST`/`LAST` 및 컬럼 인덱스 경계, `sqlite3_randomness` 자동 시드/재시드 스트림 및 `random()`/`randomblob(n)` 클램핑 |
| **PRAGMA 게이트, 토글 및 내구성 정책** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | `legacy_alter_table` 이름 변경 재작성, 스키마 포맷 `1..4`, `locking_mode` SHM 없는 WAL 및 지연 전환, `analysis_limit`, 지연 `foreign_keys` 전환, `optimize` 비트마스크, `query_only` `SQLITE_READONLY`(`8`) 게이트, `synchronous` `OFF`..`EXTRA` 및 `read_uncommitted` WAL 규칙 |
| **메모리, 페이지 캐시, mmap, 백업 속도 제어 및 라이트백** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | 소형/대형 분할 룩어사이드 풀, `mmap_size` 페이지 반올림 및 상한, `sqlite3_backup_step` 속도 제어/ETA, `-2000` KiB `cache_size` 크기 산정, `page_count` 2의 거듭제곱 검사(`512..65536`) 및 토큰 버킷 비동기 라이트백 예산 |
| **열기/준비 플래그, 뮤텍스, 진행률 틱 및 읽기 전용 모드** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14개 `SQLITE_MUTEX_*` 클래스, 11개 `SQLITE_OPEN_*` 플래그 및 충돌 검사, 다중 구문 SQL 주석/공백 꼬리 순회기, `SQLITE_PREPARE_*` 고정 플래그, `sqlite3_progress_handler` 틱(`SQLITE_INTERRUPT = 9`), 7개 `SQLITE_READONLY_*` 확장 코드 및 읽기 전용 `-shm` 폴백 해석 |

#### `r..z` 단일 파일 카탈로그 {#r-z-single-file-catalogues}

| 그룹 | 포함 카탈로그 | 표면 |
| --- | --- | --- |
| **트리거, PRAGMA, 내구성 및 임시/WAL 설정** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | 재귀 트리거 깊이 게이트 및 `SQLITE_TOOBIG`(`18`), `u32` 스키마 쿠키 무효화, `secure_delete` `OFF`/`ON`/`FAST`(`3.31.0`), `synchronous` WAL/롤백 위험, `temp_store` 해석, 오프셋 60 `user_version` 마이그레이션, `VACUUM` 절단 계획 및 1000프레임 `wal_autocheckpoint` |
| **구문 수명 주기, scanstatus, 텔레메트리 및 트랜잭션 상태** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8개 `SQLITE_SCANSTAT_*` 및 9개 `SQLITE_STMTSTATUS_*` 옵코드, `stmt_busy`/`expired`/`isexplain`/`readonly` 프로브, POSIX/Windows errno 클래스, 32비트 포화 처리가 적용된 64비트 변경 카운터, `SQLITE_TRACE_*` 마스크, 다중 스키마 `txn_state` 업그레이드 및 `update_hook` 범위 |
| **플래너, 통계, 서브쿼리, 정렬기 및 VDBE 서브프로그램** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | `RETURNING` 사전/사후 이미지, `ASC`/`DESC` 역방향 스캔, K-way 정렬기 스필 및 병합 패스, `sqlite_stat1`/`sqlite_stat4` 행 및 블롭, 코루틴 양보/재개 균형, 평탄화/구체화/코루틴 전략, `DELETE` 절단 차단 조건, `UNION ALL` 평탄화 및 VDBE 서브프로그램 스택 |
| **값, 인코딩, 빌더, SQL 함수 및 URI 파라미터** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | `regexp(pat, subj)` 훅, `'J'`/`'B'` 서브타입 및 `SUBTYPE_NOCHANGE`, 레코드 직렬 타입 `0..13+`, `sqlite3_str` UTF-8/`TOOBIG` 빌더, `string_agg`, 엄격한 `Int64` 및 URI 파라미터 파싱, `unixepoch()`, RFC 3629 UTF-8 검증, `frombind` 감사 태그 및 타입 지정 `value_pointer` 매칭 |
| **C-API 구성, 인가, 스냅샷, VFS 시계/PRNG 및 제로블롭** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33개 인가기(authorizer) 동작 코드, 폐기된 공유 캐시 및 소프트 힙 래퍼, WAL 스냅샷 솔트 비교, 20개 `SQLITE_DBCONFIG_*` 토글(`1000..1019`), `3045002` 버전 포매팅, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep` 및 `zeroblob` 구체화 영역 |
| **가상 테이블 프로토콜, 파일 제어 옵코드 및 SHM 배리어** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16개 `SQLITE_INDEX_CONSTRAINT_*` 연산, `DISTINCT` 모드 `0..3`, 스트리밍 `vtab_in_first`/`_next`, `vtab_nochange` 건너뛰기 결정, `xFindFunction` 오버로드, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, `xUpdate` 분류, 40개 `SQLITE_FCNTL_*` 옵코드 및 `MoSeqCst` `xShmBarrier` 펜싱 |

## 관측 가능성 {#observability}

`core.database.sqlite.native.observability`는 네 개의 모듈에 걸쳐 독립 실행형 텔레메트리 프리미티브를 제공합니다: `metric`(`MetricObsCounter`, `MetricObsGauge`, 그리고 누적 카운트와 분위수 추정치를 지원하는 지연 시간 버킷 기반 `MetricObsHistogram`), `registry`(`MetricRegistry` 및 `register_defaults`), `exporter`(`PrometheusExporter`, `JsonLineExporter`, 그리고 `otlp_export`를 통한 `SqliteOtlpExporter`), `span`(`TraceCtx`, `TracingSpan` 및 `BufferingSink`). L0–L7 전반에 걸친 자동 `core.tracing` 스팬 방출과 `core.metrics` 카운터는 아직 엔진 실행 경로에 연결되어 있지 않습니다.

## 카탈로그 목록 {#catalogue-inventory}

8개의 실행 계층 외에도 loom은 SQLite 표면 영역을 순수 데이터 및 술어 정의로 담은 방대한 *카탈로그(catalogue)* 모듈 집합을 포함합니다. 각 카탈로그는 잘 알려진 하나의 기능(pragma, C-API 진입점, 내장 SQL 함수 또는 옵코드 계열)을 타입이 지정된 합 타입, 분류기, 순수 헬퍼로 인코딩하므로, 플래너, VDBE, API 계층이 이를 직접 참조할 수 있고 적합성(conformance) 스위트가 구체적인 코드와 기본값을 고정할 수 있습니다.

카탈로그는 주제별로 다음과 같이 구성됩니다.

| 주제 | 대표 모듈 |
|-------|-----------|
| **C-API 표면** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **SQL 연산자 및 내장 함수** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **가상 테이블 인터페이스** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **플래너 및 VDBE 프리미티브** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **페이저, WAL 및 B-트리 내부** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **세션, 변경 집합 및 RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **JSON1, FTS5 및 R-트리 확장** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **인코딩, 값 및 콜레이션** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **DDL 및 DML 표면** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **진단 및 인트로스펙션** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **추가 API 및 런타임 카탈로그** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

SQLite 문자열 빌더는 바이트 수를 셉니다. 추가(append)가 제한을 초과하면 빌더는 이전 내용을 유지하고 `SQLITE_TOOBIG`를 보고합니다. 이후 추가 호출은 `reset` 전까지 이 오류를 보존합니다. 이는 텍스트 추가와 단일 바이트 반복 추가 모두에 적용됩니다.

내장된 NUL이나 잘못된 UTF-8을 포함한 바이트 리스트의 소유권을 가져오려면 `finish_bytes`를 사용하세요. 텍스트 결과를 읽으려면 `finish`를 사용하세요. 이 메서드는 누적된 바이트를 검증하며 잘못된 UTF-8에 대해 `FErr(SQLITE_MISMATCH)`를 반환합니다.

## 계층별 파일 목록 {#layer-by-layer-file-inventory}

| 계층 | 주요 파일 |
|-------|-----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## 명명 규칙 {#naming-conventions}

카탈로그 작성자는 임포트 그래프를 깔끔하게 유지하고 표준 라이브러리 타입의 우발적 섀도잉(shadowing)을 방지하기 위해 작지만 엄격한 명명 규칙을 따릅니다.

1. **예약된 이름 — 카탈로그 타입으로 재사용 금지.** `Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator` 및 배리언트 생성자 `Ok`, `Err`, `Some`, `None`. 카탈로그 내부에 `public type Result is | RNull | RText`를 선언하면 두 모듈을 함께 임포트하는 형제 모듈에서 `core.Result<T, E>`를 조용히 가려버리며, 하위 오류 메시지는 "Unknown variant constructor 'Ok'. Available variants: [RNull, RText]"처럼 원인을 놓치기 쉽게 나옵니다. 대신 `JournalSizeResult`, `OctetLengthResult`, `CacheflushResult`처럼 프로젝트 접두사가 붙은 이름을 사용하세요.
2. **모듈 이름 — 단수형, snake_case, 24자 이하.** 모듈이 C-API 표면을 반영할 때는 `<domain>_<aspect>_api`(`prepare_v3_flags_api`, `db_release_memory_per_conn_api`)를, 기능을 반영할 때는 `<feature>_<piece>`(`json_group_array_fn`, `wal_frame_layout`)를 권장합니다.
3. **배리언트 — 도메인 접두사 부여.** 형제 모듈의 `Mode`와 공존할 수 있는 `Mode` 열거형에는 접두사가 붙은 배리언트를 사용합니다. 예: `locking_mode_pragma.Mode`의 `LmNormal` / `LmExclusive`, `journal_mode_pragma_api.JournalMode`의 `JmDelete` / `JmWal`.
4. **하위 모듈 이름 `mod_`** — 자연스러운 이름(`mod`, `module`, `iter`, `next`)이 Verum 키워드 또는 표준 라이브러리 프로토콜과 충돌할 때 사용합니다(`concat_ws_fn.fn_`, `format_fn.spec_` 참고).

가드레일이 모든 CI 실행마다 카탈로그 트리를 순회하며 예약된 이름이 재정의될 경우 실패 처리합니다.

## 빌드 및 커버리지 {#build-coverage}

| 표면 | 커버리지 |
|---------|----------|
| 카탈로그 / 타입 지정 표면 | `@test: typecheck-pass` 검사로 검증되는 8개 엔진 계층 전반의 타입 지정 카탈로그 모듈 |
| 런타임 적합성 테스트 | `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, `_codegen_regressions/result_match_stdlib_l6_open_memory.vr`를 다루는 런타임 스모크 검사 |
| C-SQLite 대비 차분 코퍼스 | 참조 C-SQLite와 비교하는 교차 구현 SQL 픽스처(`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) |
| 성능 벤치마크 | 매크로 데이터베이스 쿼리 벤치마크 스위트 |
| 검증 | `@verify`로 B-트리 균형과 WAL 헤더 불변식 검증 |

## 빌드 위생 {#build-hygiene}

두 개의 CI 가드레일이 가장 핵심적인 불변식을 강제합니다.

1. **명명 위생.** CI 가드레일이 `core/database/sqlite/native/`를 순회하여 `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}` 중 어떤 이름이라도 `public type X is …` 형태로 정의한 카탈로그가 있으면 실패합니다. 이들은 모두 표준 라이브러리에 존재하며 재정의 시 조용히 섀도잉됩니다.

2. **VBC 코드젠 결정론.** CI 가드레일이 고정된 픽스처에 대해 두 개의 자식 `vtest` 프로세스를 실행하고 바이트 단위로 동일한 `(exit code, stderr)` 시그니처를 단언(assert)합니다. 두 프로세스 설계는 의도적인 것으로, 각 자식 프로세스는 서로 다른 해시 테이블 시드를 받기 때문에 코드젠 파이프라인에 새로 도입된 정렬되지 않은 순회가 있으면 즉시 테스트에 걸립니다.

## 알려진 제한 사항 {#known-limitations}

* **다중 페이지 페이저 왕복(round-trip)** — `memdb_pager_roundtrip.vr`은 `run-*` 대신 `@test: typecheck-pass`로 선언되어 있습니다. 기록된 대조군에서 다중 페이지 왕복이 완료되지 않았기 때문입니다. 타입 검사는 1초 미만으로 완료되었으나 실행 시 3분 이내에 `main`의 첫 번째 `print`를 포함해 어떠한 출력도 생성하지 않았습니다. 원인은 아직 규명되지 않았으며, 이것이 페이저나 컬렉션 증가 병목을 입증하는 것은 아닙니다.

  별도의 512,000개 요소 `List<Byte>.push` 대조군은 한 자릿수 초 만에 완료되었습니다. 다음 명령으로 비교를 재현할 수 있습니다.

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  이는 기록된 대조군일 뿐 성능 보장이 아닙니다. 단일 페이지 `page_roundtrip.vr` 대조군은 완료되었으나 다중 페이지 커버리지를 입증하지는 않습니다.

* **`PosixVfs`** — `core.sys.common`과 플랫폼 시스템 호출/`libSystem` 바인딩(`random_bytes`, `current_time`, `file_size`, `truncate`, `access`)이 뒷받침하는 `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}`를 재내보냅니다. `MappedFileShm`은 경로 태그가 지정된 영역을 프로세스 로컬 메모리에 보관하며, 독립 프로세스 간 WAL-index의 OS 파일 기반 `mmap` 공유는 지원되지 않습니다.

* **C-SQLite와의 파일 포맷 동등성** — 진단 하네스가 VFS 경로를 통해 SQLite 3.x 파일을 열 수 있지만, 임의의 외부 SQLite 파일 전반에 걸친 완전한 종단 간 `parse_header → schema_walker → SELECT` 호환성은 부분적으로만 지원됩니다.

* **VBC(Verum 바이트코드) 인터프리터 `&[T]` 매개변수 강제 변환** — Tier-0 환경에서 저수준 시스템 호출 브리지를 작성할 때 재귀 한계가 발생하면 깊이 중첩된 `&[Byte]` 슬라이스 강제 변환 대신 `&Byte`와 명시적 길이 포인터를 사용하세요.

* **표준 라이브러리 모듈 간 impl 블록 메서드.** VBC 코드젠의 `compile_module_items_lenient`는 호출 지점 스코프에 없는 교차 모듈 함수를 본문에서 참조하는 impl 블록 메서드를 조용히 제외할 수 있습니다. 제외된 메서드는 모듈 로드 시 다음과 같은 형식의 경고로 나타납니다.

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  우회 방법: 소비자의 `mount` 목록에 누락된 모듈을 추가하세요(예: `mount core.database.sqlite.native.l7_api.*`와 함께 `mount core.database.sqlite.native.l5_sql.{parse_one}` 추가).

## 함께 보기 {#see-also}

- [`Loom — SQLite 엔진 심층 분석`](./database-sqlite-architecture) — L0(VFS)부터 L7(공개 API)까지 8개 계층 스택의 계층별 해부, 각 상위 경계가 전달하는 실제 계약, 엔진 옆에 자리한 카탈로그 표면을 다룹니다.
- [`core.database.postgres`](./database-postgres) — 순수 Verum PostgreSQL v3 드라이버: SCRAM-SHA-256, 확장 프로토콜, 아핀 `PgTransaction`, 쿼리 취소, LISTEN/NOTIFY, COPY 스트리밍.
- [`core.database.mysql`](./database-mysql) — 순수 Verum MySQL 8.0 바이너리 프로토콜 드라이버: `caching_sha2_password`, `COM_STMT_PREPARE` 준비된 구문, 아핀 `MysqlTransaction`.
- [`stdlib/encoding`](/ko/docs/stdlib/encoding) — varint 코덱이 위치한 모듈입니다.
- [`stdlib/runtime`](/ko/docs/stdlib/runtime) — 페이저 액터가 사용하는 슈퍼바이저 트리 기본 요소입니다.
- [`stdlib/mem`](/ko/docs/stdlib/mem) — 페이지 캐시를 뒷받침하는 CBGR(권한 기반 세대 참조) 아레나입니다.
