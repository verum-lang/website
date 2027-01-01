---
title: "Loom — SQLite 엔진 심층 분석"
description: "VFS에서 공개 API까지 core.database.sqlite.native의 계층별 아키텍처 — 모듈 단위 구성, 데이터 흐름 및 계층 불변성을 제공합니다."
status: partial
status_detail: "Ring 5 (domain). 네이티브 SQLite L0부터 L7까지의 계층은 l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection}, 그리고 서브시스템 alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} 및 window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit} 전반에 걸쳐 인터프리터 적합성 커버리지를 갖추고 있습니다. 전체 다중 페이지 페이저 영속성, 라이브 디스크 복구 및 엔진 간 SQL 차분 검증은 부분적입니다."
sidebar_position: 2
locale: "ko"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/ko/docs/stdlib/database-sqlite-architecture"
---

# Loom — SQLite 엔진 심층 분석 {#loom-sqlite-engine-deep-dive}

이 문서는 [`core.database`](./database)의 상위 수준 개요를 보완하여
`core/database/sqlite/native/l*` 아래의 모든 모듈을 계층별로 상세히
해부합니다. 카탈로그 표면이 아니라 엔진 자체를 익힐 때 읽기 순서로
활용하시기 바랍니다.

설계는 L0부터 L7까지 여덟 개의 계층으로 나뉘며, 두 가지 확고한 규칙을
따릅니다. 각 계층은 오직 자신의 하위 계층에만 의존하며, 각 계층은 정확히
하나의 안정적인 상향 경계를 가집니다. 카탈로그는 엔진 *옆에* 위치합니다.
즉, 호출 체인의 일부가 아니라 해당 기능을 소유하는 계층이 소비하는
타입화된 명세입니다.

계층 구분은 다음과 같습니다(외부 참조 없이도 확인할 수 있도록 여기에
다시 요약합니다):

| 계층 | 책임 | 상위 계층에 대한 상향 계약 |
|-------|----------------|--------------------------------|
| L0 | VFS — 파일 열기 / pread / pwrite / fsync / 잠금 | 가상 파일에서의 바이트 수준 페이지 I/O |
| L1 | 페이저 — 페이지 캐시, 저널 모드(롤백 또는 WAL), CRC | 체크섬이 보장되는 타입화된 `PageFrame` 핸들 |
| L2 | 레코드 코덱 — varint, 컬럼 레이아웃, 타입 친화도(type affinity) | `SerialType` 헤더 코덱 + 친화도/콜레이션 규칙 |
| L3 | B-트리 — 인덱스 페이지, 밸런싱, 범위 스캔 | `Btree` + `BtreeCursor` + 셀/페이지 레이아웃 헬퍼 |
| L4 | VDBE — 바이트코드 인터프리터, 레지스터 파일 | `Opcode` 스트림(`VdbeProgram`) → 행 스트림 |
| L5 | 컴파일러 — SQL → VDBE 프로그램 | SQL `Text`로부터 생성된 `VdbeProgram` |
| L6 | 세션 — 다중 구문 상태, 세이브포인트, 훅 | 세션 범위의 `SqliteNativeConnection` 뷰 |
| L7 | 공개 API — `Database`, `PreparedStatement` | 모든 사용자가 바인딩하는 표면 |

## 전체 조감도 {#bird-s-eye}

```text
                ┌──────────────────────────┐
                │  L7  공개 API            │  Database, PreparedStatement
                │     (퍼사드)             │  open_*, query_*, transaction
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L6  세션                │  SqliteNativeConnection, SchemaCache,
                │     (연결별 상태)        │  L4 커서와의 양방향 브리지
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L5  SQL 프런트엔드      │  lexer→parser→AST→resolver
                │     (텍스트 → 바이트코드)│  →planner→codegen
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L4  VDBE                │  VdbeProgram, Register,
                │     (바이트코드 VM)      │  Cursor 테이블
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L3  B-트리              │  Cursor, Page, Balance,
                │     (키 기반 페이지)     │  오버플로 체인
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L2  레코드              │  Varint, 타입 친화도,
                │     (행 코덱)            │  콜레이션, 엄격 모드
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L1  페이저              │  Actor, 페이지 캐시,
                │     (내구성 페이지)      │  WAL + 롤백 저널
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L0  VFS                 │  VfsProtocol, MemDb,
                │     (원시 바이트)        │  Posix, Mock, locking, shm
                └──────────────────────────┘
```

공개 표면이 무엇인지 파악하려면 위에서 아래로(top-down) 읽고,
INSERT가 실제로 어떤 동작을 수행하는지 파악하려면 아래에서 위로(bottom-up)
읽으시기 바랍니다. 이 문서의 나머지 부분은 보장이 합성되는 순서에 따라
계층을 아래에서 위로 살펴봅니다.

## 빠른 시작 {#quick-start}

L0 인메모리 VFS(`memdb_vfs`)와 함께 L2 varint 인코딩(`varint`) 및 SQLite §3.1 타입 친화도 추론(`affinity`)을 직접 실행해 봅니다:

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: 64비트 rowid varint를 인코딩하고 SQLite 컬럼 친화도를 추론합니다.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: 인코딩된 varint를 인메모리 VFS 파일에 기록한 뒤 다시 읽어옵니다.
    let mut file = open_memory_rwc("loom_demo").unwrap();
    memdb_write(&mut file, wire.as_slice(), 0).unwrap();
    assert_eq(memdb_size(&file).unwrap(), wire.len());

    let mut back: List<Byte> = [0_u8, 0_u8, 0_u8].to_list();
    memdb_read(&file, &mut back, 0).unwrap();
    let (roundtrip, _) = decode(back.as_slice(), 0).unwrap();
    assert_eq(roundtrip, 16384_i64);
    memdb_close(&mut file).unwrap();
    print(f"loom quick start ok: rowid={roundtrip}\n");
}
```

## L0 — 가상 파일 시스템 {#l0-virtual-filesystem}

**책임.** 최소한의 내구성 있는 바이트 저장소 프로토콜 뒤에 운영체제를
숨깁니다. L0 위의 모든 계층은 오직 `VfsProtocol`과만 통신합니다. 이
계층은 페이지, 트랜잭션 또는 SQL에 대해 알지 못하며 오직 파일과 바이트만
다룹니다.

**`core/database/sqlite/native/l0_vfs/`의 모듈**

| 파일 | 목적 |
|------|---------|
| `vfs_protocol.vr` | `VfsProtocol` 프로토콜 정의(`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) 및 `OpenFlags` 비트 필드, `AccessKind` 열거형, `VfsError` |
| `file_vfs.vr` | 플랫폼 어댑터를 뒷받침하는 공유 동기식 파일 기반 VFS 구현 |
| `posix_vfs.vr` | Linux 및 macOS 백엔드(`@cfg(any(target_os = "linux", target_os = "macos"))`); `core.sys.common` 및 플랫폼 시스템 호출/`libSystem` 모듈 위에서 `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` 재내보내기 |
| `win32_vfs.vr` | Windows 백엔드(`@cfg(target_os = "windows")`); `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` 재내보내기 |
| `memdb_vfs.vr` | `:memory:` 데이터베이스와 DST 실행을 위한 순수 RAM 구현. 페이지 정렬 청크 저장소; 결정론적임 |
| `mock_vfs.vr` | 결함 주입 백엔드(`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — 결정론적 시뮬레이션 테스트에 사용됨 |
| `locking.vr` | SQLite의 5상태 파일 수준 잠금 상태 머신(UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE)과 잘 알려진 바이트 오프셋 `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | 리전 매핑 및 권고 잠금을 갖춘 프로세스 로컬 WAL-인덱스 세그먼트 |
| `clock.vr` | `xCurrentTime` / `xCurrentTimeInt64` 표면; 카탈로그 `vfs_xcurrenttime_api` 참조 |
| `registry.vr` | 명명된 VFS 레지스트리(`sqlite3_vfs_register`); 열기 시점에 VFS 체인을 해석함 |
| `mod.vr` | 공개 재내보내기 |

`ShmSegment.map(index, size, extend)`는 32 KiB 리전의 가변 슬라이스를
반환합니다. 새 리전은 0으로 채워집니다. 슬라이스가 스코프를 벗어나면
동일한 인덱스를 다시 매핑할 때 이를 통해 기록된 바이트가 드러납니다.
`extend=false`일 때 누락된 인덱스는 `NotFound`를 반환합니다. 두 세그먼트
구현 모두 리전을 프로세스 메모리에 유지합니다. `MappedFileShm`은 VFS
경로도 함께 기록합니다.

**상향 경계.** `SqliteFile`(열린 파일 핸들)과 `VfsProtocol`
인스턴스입니다. L1은 연결을 열 때 둘을 모두 획득하여 연결의 수명 동안
유지합니다.

**불변성.**
- 파일 핸들은 해당 VFS 인스턴스보다 오래 살 수 없습니다.
- 잠금 전이는 `locking.vr`의 선형 순서를 따릅니다. 잘못된 도약(예:
  `SHARED → EXCLUSIVE`로 직접 전이)은
  `Result.Err(VfsError { kind: InvalidArgument, ... })`를 반환합니다.
- `xRandomness`는 프로덕션 사용을 위해 비결정론적 바이트를 생성해야 합니다.
  카탈로그 `vfs_xrandomness_api`는 소스를 품질별로 분류하여 프로덕션
  `PosixVfs`가 모의(mock) 또는 저품질 엔트로피를 거부하도록 합니다.

**런타임 스모크 검사.**
- `memdb_open_write_read` — 인메모리 파일을 열고 오프셋 0과 오프셋 4096에
  128바이트를 쓴 뒤 둘 다 바이트 단위로 다시 읽고 닫습니다.

## L1 — 페이저(액터) {#l1-pager-actor}

**책임.** 원시 바이트 저장소를 내구성 있는 트랜잭션 *페이지*로
변환합니다. 페이지 캐시, WAL 또는 롤백 저널, 그리고 체크포인트 루프를
소유합니다. L1 위의 모든 계층은 바이트가 아니라 페이지만 봅니다.

**`core/database/sqlite/native/l1_pager/`의 모듈**

| 파일 | 목적 |
|------|---------|
| `pager.vr` | 공개 표면 — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | 페이저는 감독(supervised) 액터로 실행됩니다. 동시 읽기 작업은 스냅샷을 공유하며, 쓰기 작업은 메일박스를 통해 직렬화됩니다 |
| `page_cache.vr` | 소유된 페이지 버퍼의 LRU 캐시. 세대 스탬프가 오래된 항목을 무효화합니다. 고정된(pinned) 페이지와 현재 더티 페이지는 해제될 수 있을 때까지 상주합니다. |
| `db_header.vr` | 100바이트 SQLite 데이터베이스 파일 헤더(`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, 오프셋 68의 `application_id`, 오프셋 60의 `user_version` 등). 오프셋은 카탈로그 `application_id_pragma` 및 `user_version_pragma`에 고정됩니다 |
| `recovery.vr` | 연결 열기 시 핫 저널(hot-journal) 탐지 및 롤백. `hot_journal_detector` 카탈로그 참조 |
| `checkpointer.vr` | WAL 모드 체크포인트 루프. 메일박스 깊이를 통한 배압을 갖춘 형제 액터로 실행됩니다 |
| `savepoint.vr` | 페이저 내부의 SAVEPOINT / RELEASE / ROLLBACK TO 부기 |
| `snapshot.vr` | sqlite3_snapshot_get / _open 구현; `snapshot_get_open_api`에 연결됨 |
| `wal_index.vr` | 인메모리 `.shm` WAL-인덱스 해시 섹션, 이중 사본 헤더, 리더 마크 및 유계 백필(backfill) 추적 |
| `wal_page_arena.vr` | WAL 페이지 버퍼를 위한 세대 태그 기반 `PageSlab` 아레나 및 `PageHandleMap` |
| `wal_reader.vr` | 스냅샷 범위로 제한된 WAL 프레임 조회 및 체크섬 검증 |
| `wal_state.vr` | WAL 프레임 수, 솔트(salt) 및 백필 상태 전이 |
| `wal_writer.vr` | WAL 프레임 추가, `WalIndex`로의 커밋 게시, 솔트 순환 재설정 및 절단(truncation) |
| `wal_pager.vr` | 쓰기 후 읽기(read-your-writes) 버퍼링, 동결된 리더 스냅샷, 그리고 기본 페이저로의 `CheckpointMode` 드레이닝을 결합한 WAL 기반 페이저 |
| `wal_actor_bridge.vr` | 페이저 액터 프로토콜 아래에 `WalPager`를 노출하는 `WalPagerActor` 메시지 브리지(`wal_pager_apply`, `wal_pager_apply_batch`) |
| `dst_wrapped_pager.vr` | `DstWrappedPager` 스케줄 기반 결함 주입기(`FaultDiskFull`, 종단 `FaultPowerLoss`) 및 충돌 후 재오픈 훅 |
| `vfs_injection.vr` | 페이저 열기 시점에 백킹 VFS를 선택하기 위한 `VfsInjection` 팩토리(`ViMemory`, `ViPosixFile`, `ViDstWrapped`) |
| `journal/wal.vr` | WAL 체크섬 및 와이어 포맷. 32바이트 파일 헤더 뒤에 프레임들이 이어지며, 각 프레임은 24바이트 헤더와 한 페이지의 데이터를 가집니다. |
| `journal/rollback.vr` | 롤백 저널 레이아웃 — `journal_header_api`에 따라 인코딩됨 |
| `mod.vr` | 공개 재내보내기 |

`native.encryption.cipher`의 페이지 암호화기는 32바이트 키를 사용합니다.
AES-256-GCM과 ChaCha20-Poly1305는 12바이트 논스(nonce), 암호화된 페이지
바이트 및 16바이트 인증 태그를 인코딩합니다. 복호화는 키가 틀리거나 태그가
변조된 경우 `CeAuthFailure`를 반환하고, 프레임이 논스와 태그를 담기에 너무
짧은 경우 `CeMalformedPage`를 반환합니다. 암호화는 페이지 번호로부터
논스를 파생시킵니다. 동일한 키로 같은 페이지를 다시 쓰면 해당 논스가
재사용되므로, 이러한 생성자는 재쓰기 시 새 키를 요구합니다.

**페이지 접근.** `pager_read`는 소유된 `PageFrame`을 반환합니다.
프레임을 검사하려면 `page_number()`, `bytes()`, `is_dirty()`를 사용하십시오.
페이지를 교체하려면 `PageFrame.new(number, data)`를 `pager_write`에
전달하십시오. 쓰기는 `pager_flush` 또는 `pager_commit` 중에 데이터베이스
파일에 도달합니다.

**불변성.**
- 읽기에서 반환된 프레임은 자신의 페이지 이미지를 소유합니다. 이후의 캐시
  교체와 체크포인트는 해당 프레임의 바이트를 보존합니다.
- WAL 매직 값은 두 개의 롤링 32비트 합계에 대해 리틀 엔디안 또는
  빅 엔디안 입력 워드를 선택합니다. 복구는 파일 헤더의 처음 24바이트를
  검사한 다음, 모든 프레임 헤더의 처음 8바이트와 해당 페이지 내용을
  검사합니다. 다시 열린 기록기(writer)는 마지막으로 검증된 커밋에서
  재개합니다. [SQLite WAL 파일 포맷](https://www.sqlite.org/fileformat2.html#walformat)
- 핫 저널 탐지는 모든 열기에서 첫 번째 읽기 전에 실행됩니다.

**동작을 고정하는 카탈로그.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — 레코드 코덱 {#l2-record-codec}

**책임.** SQLite의 행 레코드 포맷을 인코딩/디코딩합니다. 바이트
시퀀스를 읽어 타입화된 레지스터 값의 목록을 생성하고, 다시 기록합니다.

**`core/database/sqlite/native/l2_record/`의 모듈**

| 파일 | 목적 |
|------|---------|
| `record.vr` | 레코드 헤더 파서/빌더; varint 접두사가 붙은 타입 코드와 그 뒤를 잇는 원시 페이로드 바이트 |
| `varint.vr` | SQLite varint 코덱(1..9바이트; 상위 비트 연속). `varint_roundtrip.vr`에서 C-SQLite 벡터와 왕복 테스트 완료 |
| `affinity.vr` | 타입 친화도 분류기(TEXT / NUMERIC / INTEGER / REAL / BLOB); 카탈로그 `affinity_matrix_api`를 미러링함 |
| `type_coercion.vr` | 친화도 기반 암시적 변환(산술 연산을 위한 TEXT→NUMERIC; 연결을 위한 INTEGER→TEXT); 7방향 분류기 |
| `collation.vr` | `Collation` 레코드 구조체(`CollationKind`, `UserCollationFn`, `CollationRegistry`); 트리 내에 BINARY, NOCASE, RTRIM 포함 |
| `strict.vr` | STRICT 테이블 컬럼 타입 강제; 선언된 타입과 일치하지 않는 값을 거부함 |
| `mod.vr` | 공개 재내보내기 |

**상향 경계.** `SerialType`, `RecordError`, `encode_record_header`,
`decode_record_header`(및 varint, 친화도, 콜레이션, 엄격 타입 분류기) —
L3과 L4는 B-트리 셀 내부에 레코드 페이로드를 저장하고 디코딩합니다.

**불변성.**
- 왕복: 유효한 모든 `List<SerialType>`에 대해
  `decode_record_header(encode_record_header(ts))`가 `ts`를 복원합니다(L2
  레코드 속성 스위트에서 다룹니다).
- Varint는 결코 9바이트보다 긴 인코딩을 생성하지 않으며, 정식 최소
  길이보다 짧은 인코딩도 생성하지 않습니다.
- 엄격 모드는 친화도 강제 변환이 값을 변경했을 경우에 한하여 값을
  거부합니다.

**동작을 고정하는 카탈로그.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-트리 {#l3-b-tree}

**책임.** 페이지들을 정렬된 키 기반 구조로 배열합니다. 앞으로/뒤로
스캔하거나 키로 탐색하는 커서와, 삽입/삭제 시 페이지를 분할하고 병합하는
밸런스 알고리즘을 소유합니다.

`core/database/sqlite/native/l3_btree/`의 주요 모듈

| 파일 | 목적 |
|------|---------|
| `comparator.vr` | 부호 있는 64비트 rowid를 비교하고 한 페이지에서 키 또는 삽입 위치를 찾습니다 |
| `btree.vr` | 공개 비제네릭 `Btree` 표면 — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | 구체화된 `PageStore` 페이지를 대상으로 하는 고수준 `btree_seek`, `btree_insert_at_cursor` 및 `btree_delete_at_cursor` 연산 |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (행 읽기/쓰기 브리지 `op_insert`/`op_delete`/`op_column`/`op_rowid`는 `l4_vdbe/cursor_btree_bridge.vr`에 위치) |
| `cursor_seek.vr` | 루트에서 리프로의 하강, 이진 셀 탐색 및 페이지 트리 전방/후방 이동 |
| `page_layout.vr` | 4종류의 셀 페이지 포맷: leaf-table(0x0D), interior-table(0x05), leaf-index(0x0A), interior-index(0x02) |
| `balance.vr` | `btree_balance_strategy`에 따른 3가지 전략 밸런서(Quick / Deeper / Nonroot) |
| `overflow.vr` | 셀 페이로드 오버플로 체인. 최소/최대 로컬 임계값은 명세 수식과 일치합니다 |
| `record_compare.vr` | SQLite 저장소 클래스 순서를 따르는 Binary, NOCASE, RTRIM 및 DESC 레코드 비교기 |
| `integrity.vr` | B-트리 페이지에 대한 구조적 검사 및 별도의 자유 목록 체인 검사 |
| `mod.vr` | 공개 재내보내기 |

`check_page(page_no, page_bytes, page_start)`는 헤더나 포인터 배열이
잘렸거나, 헤더 오프셋이 유효하지 않거나, 셀 포인터가 선언된 콘텐츠 영역
밖에 있는 경우 페이지 번호를 보고합니다. 알 수 없는 페이지 타입은 원시
바이트를 유지합니다. 포인터 배열은 키 순서로 되어 있으므로 물리적 오프셋은
증가할 수도 있고 감소할 수도 있습니다. `check_tree`는 전달된 루트 페이지를
검사합니다. `check_freelist`는 자유 목록 트렁크 체인을 따라가며 개수를
선언된 길이와 비교합니다.

**상향 경계.** `BtreeCursor` — B-트리 내부의 상태 유지 위치이며, 커서
헬퍼 함수와 L4 브리지를 통해서만 VDBE에 노출되는 불투명 객체입니다.

`binary_search_cells`는 정렬된 페이지의 셀 개수, 대상, 그리고
인덱스에서 셀 키를 읽는 콜백을 받습니다. 일치하면 해당 인덱스와
`Equal`을 반환합니다. 일치하지 않으면 첫 번째 더 큰 셀의 인덱스와
`Greater`를 반환하거나, 커서가 끝을 지나쳐야 하는 경우 셀 개수와
`Less`를 반환합니다. 빈 페이지는 인덱스 0과 `Less`를 반환합니다.

`materialize_page(bytes, db_header_offset, budget)`는 하나의 B-트리
페이지에 있는 셀들을 읽습니다. 데이터베이스 헤더 값을 사용하여
`compute_local_payload_budget(page_size, reserved)`로 `budget`을
구성하십시오. 1번 페이지에는 오프셋 100을 사용하고 다른 페이지에는 0을
사용하십시오. 코덱은 전달된 지오메트리를 검사하고 각 물리 페이지의
끝부분에 예약된 바이트를 유지합니다.

`op_column`은 커서의 페이지 저장소를 통해 선택된 테이블 또는 인덱스
레코드를 읽습니다. 오버플로 페이지를 따라가고, 예약된 트레일러 바이트를
준수하며, 데이터베이스 헤더의 UTF-8, UTF-16LE 또는 UTF-16BE 인코딩으로
텍스트를 디코딩합니다. 저장된 SQL `NULL`은 모든 컬럼에서 null로
유지됩니다. 테이블 셀의 부호 있는 행 식별자를 읽으려면 `op_rowid`를
사용하십시오. 누락된 페이지, 잘못된 레코드 및 유효하지 않은 커서 위치는
커서 오류를 반환합니다.

`serialize_page`는 구체화된 페이지를 원래 페이지 크기로 다시
패킹합니다. 오버플로 페이로드가 있는 셀의 경우, 구체화된 셀에는 해당
페이지에 저장된 바이트와 첫 번째 오버플로 페이지를 가리키는 4바이트
포인터가 포함됩니다. 레코드의 나머지 부분을 읽으려면 오버플로 체인을
따라가야 합니다. 로컬 페이로드 길이의 선택은 B-트리 페이지 타입과 사용
가능한 페이지 크기 모두에 따라 달라집니다.
[SQLite B-트리 페이지 포맷](https://www.sqlite.org/fileformat2.html#b_tree_pages)

루트는 높이가 변하더라도 기존 페이지 번호에 그대로 유지됩니다.
`apply_balance_decision`은 성장 시 B-트리 내용을 할당된 자식으로
이동합니다. 데이터베이스가 예약 공간을 사용하는 경우 대상 페이지 버퍼를
제공하십시오. 축소 시 이 연산은 루트의 유일한 자식을 따라갑니다. 그
내용이 루트에 들어가면 결과에는 교체된 루트와 회수할 자식 페이지 번호가
포함됩니다. 들어가지 않으면 결과에 페이지 변경이 포함되지 않습니다.
반환된 쓰기와 회수는 페이저 트랜잭션 내에서 함께 적용되어야 합니다. 1번
페이지의 데이터베이스 헤더와 기존 페이지 트레일러는 물리적 위치에 그대로
유지됩니다. 체크섬이나 인증된 트레일러를 유지하는 VFS 확장이 그러한
트레일러에 필요한 모든 변경을 소유합니다.

VDBE 커서 연산 `op_insert`와 `op_delete`는 구체화된 리프의 인코딩된
셀을 기록합니다. 삽입에는 SQLite의 온페이지(on-page) 포맷으로 된 완전한
셀이 필요합니다. 페이지를 교체하기 전에 기록기는 지오메트리, 커서 위치 및
결과를 담을 공간을 검증합니다. 1번 페이지는 데이터베이스 헤더를 유지하고
모든 페이지는 예약된 트레일러를 유지합니다. 분할, 형제 페이지, 부모
구분자 갱신 또는 오버플로 체인 변경이 필요한 연산은 오류를 반환하고
저장된 페이지를 그대로 둡니다.

B-트리 설계에는 다음과 같은 불변성이 있습니다.
- B-트리 깊이는 결코 `log_minfanout(table_size)`를 초과하지 않습니다.
- `balance()` 이후, 모든 리프 페이지는 최소 로컬(min-local) 채움 비율
  이상이거나 루트입니다.
- 오버플로 체인은 비순환적입니다(`l3_btree/overflow.vr`에서 검사).
- 셀 순서는 전순서입니다: 페이지의 콜레이션에 따라
  `key(cell[i]) < key(cell[i+1])`입니다.

**동작을 고정하는 카탈로그.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**책임.** L5가 방출한 바이트코드 프로그램을 실행합니다. 이는 레지스터-SSA
가상 머신이며, `core/database/sqlite/native/l4_vdbe/opcode.vr`이
명령어 집합을 정의합니다.

**`core/database/sqlite/native/l4_vdbe/`의 모듈**

| 파일 | 목적 |
|------|---------|
| `program.vr` | 컴파일된 `VdbeProgram` 컨테이너 — 옵코드 배열, 상수 풀, 매개변수 맵, 커서 서술자 |
| `opcode.vr` | `Opcode` 열거형. 각 배리언트는 피연산자 레지스터/점프 대상을 인라인으로 인코딩하여 지님 |
| `register.vr` | `Register` 값 타입 — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | 구문별 커서 테이블 — `cur_idx`로 인덱싱되는 N개의 슬롯; `cursor_table.vr`을 통해 L3 커서로 브리지됨 |
| `cursor_btree_bridge.vr` | L3 `PageStore` 위의 페이지 기반 VDBE 커서 연산(`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) |
| `cursor_btree_dispatch.vr` | `CskBtree`를 `PageStore`로, `CskEphemeral`을 행 저장소로 라우팅하는 이중 백엔드 커서 디스패처(`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) |
| `interpreter.vr` | 단계 기반 가져오기-디코드-실행 루프. `step(&mut VdbeState) → StepResult`는 `Done` / `Row` / `Yield` / `ExecError`를 반환함 |
| `optimizer.vr` | 바이트코드 수준 피프홀 최적화; 현재는 비활성 상태 |
| `mod.vr` | 공개 재내보내기 |

`ABS`는 정수 및 실수 인자의 저장소 클래스를 보존합니다. 텍스트와 블롭에
대해서는 십진 접두사를 읽어 실수를 반환합니다. 숫자 접두사가 없는 인자는
`0.0`을 반환합니다. SQL NULL은 NULL을 생성합니다.
`-9223372036854775808`의 크기는 부호 있는 정수 범위를 초과하므로 구문은
`integer overflow`를 보고합니다.

스칼라 형태의 `min`과 `max`는 인자 중 하나라도 NULL이면 NULL을
반환합니다. 이들은 SQLite 저장소 클래스 순서로 숫자, 텍스트, 블롭을
비교합니다. 정수 및 실수 비교는 64비트 정수의 모든 비트를 유지합니다. 값이
같다고 비교될 때 `min`은 마지막 인자를 취하고 `max`는 첫 번째 인자를
취합니다. 예를 들어, `min(7, 7.0)`은 실수를 반환하고 `max(7, 7.0)`은
정수를 반환합니다.

`builtins.string_fns`의 스칼라 함수들은 전체 부호 있는 64비트 범위를
보존합니다. `-9223372036854775808`이 담긴 정수 레지스터에 대해
`sql_quote`는 십진 텍스트를 반환하고 `length`는 마이너스 부호를 포함하여
20을 반환합니다. `builtins.datetime_fns`에서 `date_fn`은 0년 이전의 해를
`-0001`로 렌더링합니다. `strftime`의 `%Y` 포맷은 4문자 너비 내에 부호를
포함시켜 해당 연도를 `-001`로 렌더링합니다. `%s`와 `unixepoch` 모두
`1969-12-31 23:59:59.750`에 대해 `-1`을 반환합니다.

독립 실행형 `ssa.builder` 모듈은 타입화된 명령어로부터 제어 흐름 그래프를
구축합니다. 값 ID 0은 예약되어 있으며 첫 번째 새 값의 ID는 1입니다. 값은
`id()`와 `kind()`를 통해 ID와 선언된 종류를 노출합니다.
`SsaProgram.value_count()`는 다음 값 ID를 제공합니다. 블록은 진입 시점에
phi 명령어를, 본문에 일반 명령어를, 그리고 하나의 종결자를 허용하므로 빈
블록도 `total_instr_count()`에 1개의 명령어로 기여합니다.

`Cfg.try_get_mut(id)`는 그래프 밖의 블록에 대해 `None`을 반환합니다.
`get(&id)`와 `get_mut(&id)`는 존재하는 블록을 요구합니다. 빌더를
마무리하면 각 후속 블록을 검사하고 선행 목록을 계산합니다. 이는
`prog.graph().get(&id).predecessor_count()`와 `predecessor_at(index)`를
통해 읽습니다.

`ssa.dominator.build_dom_tree(prog.graph())`는 현재 종결자를 읽고
진입점에서 후속 간선을 따라갑니다. 도달 가능한 블록은 자기 자신을
지배합니다. `immediate_dominator(&id)`는 진입점, 도달 불가능한 블록 또는
알 수 없는 ID에 대해 `None`을 반환합니다. `id`가 블록의 도달 가능한 선행
블록 중 하나를 지배하면서 블록 자체는 엄격히 지배하지 않을 때 해당 블록은
`frontier_of(&id)`에 나타납니다. 역방향 간선은 루프 헤더를 자기 자신의
프론티어에 둘 수 있습니다. 도달 불가능한 블록과 알 수 없는 ID는 빈
프론티어를 가지며 어떤 블록도 지배하지 않습니다.

독립 실행형 SSA 최적화기 `ssa.optimizer.optimize_ssa(&mut prog)`는 두
패스 모두 편집 횟수 0을 보고할 때까지 죽은 코드 제거와 점프 스레딩을
반복합니다. 결과 행, 콜백, 분기 조건 및 반환 주소에 사용되는 값은 루프
전달(loop-carried) phi 입력을 포함하여 전이적 정의를 활성 상태로
유지합니다.

점프 스레딩은 정수 조건을 0에 대해서는 거짓 분기로, 다른 모든 값에 대해서는
참 분기로 폴딩합니다. null 조건은 거짓 분기를 택합니다. 간선을 제거하면
대상 블록의 각 phi에서도 해당 입력이 제거됩니다. 두 분기가 모두 같은
블록을 대상으로 하는 경우 공유된 입력은 유지됩니다. 빈 점프 체인을
스레딩할 때는 각 phi 값을 공급하는 선행 블록을 보존합니다.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)`는 SSA 정의에 레지스터를
할당하고 분기의 양쪽 팔에 명시적 대상을 방출합니다. phi 입력은 두 값을
맞바꾸는 역방향 간선을 포함하여 들어오는 간선이 실행될 때 함께 복사됩니다.
정의되지 않은 피연산자나 누락된 phi 입력은 로어링을 중단시킵니다. 또한
변환기는 커서 측면 탈출, 집계 연산 및 서브루틴 반환을 포함해 자신이
실행할 수 없는 명령어를 거부합니다.

**상향 경계.** `VdbeState`(프로그램 카운터 + 레지스터 파일 + 커서
테이블)와 `step()` 드라이버입니다. L6은 `step()`을 호출하여 각 결과
행마다 `Row(reg_start, n_cols)`를 얻습니다.

**StepResult 형태** (카탈로그 `stmt_busy_api`에 미러링됨):

```verum
public type StepResult is
    | Done                       // OP_Halt(0) 도달
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // 코루틴 경계; 호출자가 재진입
    | ExecError(code: Int, msg: Text);
```

**불변성.**
- 인터프리터는 잘못된 형식의 프로그램에서 결코 패닉하지 않습니다 —
  유효하지 않은 레지스터 참조나 범위를 벗어난 점프는 `ExecError`를
  반환합니다.
- 오류와 함께 정지(Halt-with-error)하면 항상 활성 트랜잭션을
  롤백합니다(이 불변성은 L1의 액터 프로토콜에 존재합니다).

**동작을 고정하는 카탈로그.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — SQL 프런트엔드 {#l5-sql-frontend}

**책임.** SQL 텍스트를 VDBE 프로그램으로 변환합니다. 고전적인 6단계
패스 파이프라인입니다: **lexer → parser → AST → resolver → planner →
codegen**.

**`core/database/sqlite/native/l5_sql/`의 모듈**

| 파일 | 목적 |
|------|---------|
| `lexer.vr` | 수기 작성된 DFA 토크나이저; 스팬이 포함된 `Token` 생성; 키워드, 식별자, 숫자 리터럴, 작은따옴표 문자열, 큰따옴표 식별자, 대괄호, 매개변수(`?`, `?N`, `:name`, `@name`, `$name`) 인식 |
| `ast.vr` | 전체 AST: `SqlStatement`(23개 배리언트: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA 등), `Expr`(19개 배리언트), `JoinClause` |
| `parser/stmt.vr` | 최상위 구문 디스패치 |
| `parser/ddl.vr` | CREATE / DROP / ALTER (테이블, 인덱스, 뷰, 트리거) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, 복합 질의) |
| `parser/expr.vr` | 표현식용 Pratt 파서; 우선순위 테이블은 `expr_precedence_api`를 미러링함 |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | 선행 탐색 토큰 커서 |
| `resolver.vr` | 이름 해석: 컬럼 참조, 테이블 별칭, 스키마 조회; 친화도와 컬럼 타입이 포함된 완전히 해석된 AST 생성 |
| `planner.vr` | 비용 기반 플래너. 인덱스 대 스캔, 조인 순서, 구체화 전략을 선택함. 카탈로그 `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma`를 미러링함 |
| `access_planning.vr` | 순수 술어-대-`AccessPlan` 분석기(`plan_access`, `full_scan_plan`, `RangeOp`) — 재결합된 잔여 술어와 함께 rowid 조회, 인덱스 탐색(seek), 범위 스캔, 커버링 스캔 또는 전체 스캔을 선택함 |
| `plan_passes.vr` | 내장 `PlanNode` 재작성(`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) 및 고정점 파이프라인 실행기 |
| `cost_annotated.vr` | `PlanNode` 트리에 선택도와 행 수 추정치를 부착하는 비용 주석 플랜 래퍼 |
| `codegen.vr` | 코드 방출기. 해석된 AST를 순회하며 재배치 가능한 점프 대상을 가진 옵코드를 방출함 |
| `compile.vr` | 최상위 파이프라인 드라이버 — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | 공개 재내보내기 |

`run_plan_passes(plan, standard_pipeline(), max_iter)`는 소유된
`PlanNode`에 대해 4개의 내장 재작성을 실행합니다. 결과 플랜과
`PlanPassReport`를 반환합니다. 보고서는 완료된 스윕(`iterations`),
개별 패스 호출(`passes_run`), 보고된 편집(`total_edits`)을 집계합니다.
편집이 0건인 스윕이 나오면 실행이 종료됩니다. `max_iter`가 0 이하인 경우
제한은 기본값인 8회 스윕으로 설정됩니다. 예를 들어, 행 너비가 같은 두
개의 인접한 `DISTINCT` 노드는 하나로 합쳐집니다. `DISTINCT` 위의
`LIMIT`는 그 위에 머물며, 제한이 적용되기 전에 어떤 행이 조건을
충족하는지를 보존합니다.

`standard_pipeline()`은 `List<PlanPass>`를 반환합니다. `PlanPass`
배리언트는 각 내장 재작성의 이름을 지정하며, `PlanPass.Custom`은 동기식
`PlanPassFn`을 받습니다. `PlanPassSequence`의 두 표준 구현은
`List<PlanPass>` 또는 `List<PlanPassFn>`을 받습니다. 각 패스는 현재
`PlanNode`를 소비하고 편집 횟수와 함께 다음 플랜을 반환합니다.

함수 목록의 경우, 목록을 구성하기 전에 콜백에 `PlanPassFn` 타입을
부여하십시오. 이 패스는 매 호출마다 7건의 편집을 보고하므로, 2회 스윕
제한으로 총 14건의 편집이 보고됩니다.

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l5_sql.{PlanNode, PlanPassFn, run_plan_passes};

fn count_edit(plan: PlanNode) -> (PlanNode, Int) { (plan, 7) }

fn main() {
    let callback: PlanPassFn = count_edit;
    let passes: List<PlanPassFn> = List.from([callback]);
    let (plan, report) = run_plan_passes(PlanNode.PnNoop, passes, 2);
    assert(plan is PlanNode.PnNoop);
    assert(report.total_edits + 0 == 14);
}
```

공유 참조를 통해 `Expr.ELit(SqlLiteral.LInt(value))`를 매칭할 때,
`value`는 정수 페이로드를 가리킵니다. 이를 읽으려면 `*value`를
사용하십시오. 예를 들어, 행 `3`과 `8`을 가진 플랜은 중복 `DISTINCT` 제거
후 두 번째 행에 `8`을 유지합니다. 네이티브 macOS에서는 `value + 0`과 같은
산술 연산에 참조를 직접 사용하면 잘못된 결과가 생성될 수 있습니다.

`planner_cost` API는 개별 컬럼에 대한 관측값을 받습니다.
`table_stats_default(table_name, row_count)`로 `TableStats`를 생성한 다음
`record_column_distribution(column_name, distinct, null_rows)`를
호출하십시오. 두 카운트 모두 음이 아니어야 합니다. NULL 개수는 테이블의
행 수까지 도달할 수 있고, 고유 개수는 비-NULL 행의 수까지 도달할 수
있습니다. 유효하지 않은 카운트는 `false`를 반환하고 이전 측정값을
보존합니다. 등치 추정은 양수인 고유 카운트의 역수를 사용합니다. 고유
카운트가 누락되었거나 0이면 기본 추정치 0.1을 사용합니다. `planner_cost`
하위의 형제 모듈들은 `AccessMethod` 비용 추정기(`cost`: 전체 스캔, rowid
조회, 인덱스 탐색, 인덱스 범위, 커버링 인덱스), 술어 선택도 콤비네이터
(`selectivity`: `estimate`, `and_select`, `or_select`, `not_select`,
`estimate_conjunction`), 탐욕적 및 소규모 N 동적 프로그래밍 조인 순서
결정기(`join_order`: `greedy`, `dp_choose`), 그리고 구조화된 쿼리 플랜
트리(`explain`: `ExplainBuilder`)를 제공합니다. 현재 SQL
컴파일러는 각 컴파일마다 빈 통계 카탈로그를 생성합니다.

정렬된 STAT4 샘플의 경우, `Stat4Histogram.estimate_lt(key)`는 정확한
샘플 키보다 엄격하게 작은 행의 기록된 개수를 반환합니다. 두 샘플
사이에서는 이전 샘플 이하의 행 수를 사용합니다. `estimate_range(lo, hi)`는
하한을 포함하고 상한을 제외합니다.

rowid 테이블에서 가려지지 않은 `rowid`, `_rowid_`, 또는 `oid`에 대한
등치 조건은 rowid 조회를 사용할 수 있습니다. 단일
`INTEGER PRIMARY KEY` 컬럼도 rowid의 별칭 역할을 합니다. SQLite는 이러한
식별자를 ASCII 대소문자를 구분하지 않고 일치시킵니다. 인덱스가 `WHERE`
조건의 일부를 제공하는 경우, 접근 플래너는 연산자, 한정된 컬럼 이름 및
서브쿼리를 포함하여 나머지 SQL 표현식을 소스 순서대로 유지합니다.

**상향 경계.** `VdbeProgram`(완전한 VDBE 프로그램) 및
`CompileError`(구조화된 진단 정보).

**동작을 고정하는 카탈로그.** `numeric_literal_parser_api`,
`keyword_check_api`, `identifier_quote_api`,
`expr_precedence_api`, `expr_affinity_resolver`,
`expr_const_folding`, `expr_decorrelation`,
`expr_in_subquery_api`, `union_all_flatten_api`,
`subquery_materialization_api`, `pushdown_filter_api`,
`prefix_like_opt`, `compound_select_api`,
`window_frame_api`, `window_partition_api`,
`cte_api`, `recursive_cte_queue`,
`upsert_api`, `returning_clause_api`,
`generated_col_api`, `virtual_column_api`,
`partial_index_api`, `expr_index_api`,
`alter_table_api`, `view_variants_api`,
`trigger_action_api`, `conflict_clause_api`,
`limit_clause_validator`, `order_by_term_api`,
`like_escape_clause_api`, `null_safe_compare_op_api`,
`between_op_api`, `null_op_api`,
`glob_pattern_api`, `regexp_fn_api`,
`iif_three_arg_fn`, `format_fn`.

### 제약 조건 서술자 {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec`은 CHECK, NOT NULL, UNIQUE,
PRIMARY KEY, FOREIGN KEY 및 생성된 컬럼에 대한 스키마 레코드를
정의합니다. 이들의 필드는 공개(public)입니다. 빈 제약 조건 목록과
부재한 기본 키로 시작하려면 `constraint_set_new()`를 사용하십시오.
생성자로 만든 CHECK, NOT NULL, UNIQUE 또는 PRIMARY KEY 서술자는
`OcAbort`로 시작합니다. 다른 정책을 선택하려면 `on_conflict` 필드를
설정하십시오.

`constraints.conflict` 모듈은 대소문자를 구분하지 않고 5가지 ASCII
정책 이름을 파싱합니다. 알 수 없는 이름은 `Maybe.None`을 생성합니다.
`decision_for`는 ABORT와 FAIL을 구문 오류로, IGNORE를 행 건너뛰기로,
REPLACE를 교체로, ROLLBACK을 트랜잭션 롤백으로 매핑합니다. 형제
`constraints.enforce` 모듈은 `enforce_check`, `enforce_not_null`,
`enforce_unique`, `enforce_primary_key`, `enforce_foreign_key`를 노출하며,
조건이 충족되면 `Maybe.None`을 반환하고 그렇지 않으면 서술자의
`OnConflict` 정책(외래 키의 경우 `OcAbort`)을 거쳐 라우팅된
`Maybe.Some(ViolationDecision)`을 반환합니다.

### ALTER TABLE 연산 {#alter-table-operations}

`core.database.sqlite.native.alter`는 스키마 검증과 실행을 분리합니다.
`validator.snapshot_new()`, `column_shape`, `table_shape`으로 검증
스냅샷을 구축하십시오. 채워진 테이블에는 `mark_non_empty()`를 표시하여
기본값 없이 추가된 `NOT NULL` 컬럼을 검증 단계에서 거부할 수 있도록
하십시오.

`op`의 연산을 `engine.engine_new`에 전달하십시오. 각 `step`에서
스냅샷과 SQL 실행기를 제공하십시오. 엔진은 테이블과 컬럼 이름을
따옴표로 감싸며, 내부에 포함된 따옴표는 이중으로 표기합니다. 실행기는
성공 시 `Maybe.None`을, 실패 시 `Maybe.Some(message)`를 반환합니다.
실행에 성공하면 스키마 델타가 생성됩니다. 검증에 실패하면 실행을
건너뛰며, 종료된 엔진은 이후의 스텝을 무시합니다. 데이터베이스가 어떤
SQL 구문을 허용할지는 실행기가 결정합니다.

영향 보고서를 얻으려면 델타와 `delta.dependent_object` 값의 목록을
`delta.report_for`에 전달하십시오. 보고서는 영향을 받는 객체 수를
노출하며, `add_hint` 및 `rewrite_hint_count`를 통해 재작성 제안을
기록합니다.

### R-트리 범위 질의 {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree`는 독립 실행형 인메모리 공간
인덱스를 제공합니다. 1~5차원에 대해 `tree.rtree_new(dimensions)`로 트리를
생성하십시오. 동일한 차원의 박스와 함께 행 ID를 삽입하십시오. 차원이
일치하지 않거나 빈 박스를 삽입하면 트리가 변경되기 전에 실패합니다.

`search(&box)`는 경계에 접하는 박스를 포함하여 프로브와 겹치는 박스의 행
ID를 반환합니다. 인덱스는 노드가 분할되거나 행이 삭제될 때 각 자식의
경계 박스를 유지합니다. 좌표 술어로 구성된 질의는 후보를 제공합니다.
예를 들어, 1 이하에서 시작하여 10 이상에서 끝나야 하는 행은 반드시 1을
포함해야 합니다. 1에서의 프로브는 후보를 찾으며, 호출자는 행을 수락하기
전에 양쪽 끝점을 모두 확인합니다. 동일한 끝점에 호환되지 않는 경계가
주어지면 빈 결과가 생성됩니다.

### FTS5 역인덱스 가상 테이블 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5`는 일곱 개의 모듈에 걸쳐 가상 테이블 전문 검색 스택을 구현합니다.

- **`tokenizer`** — `Fts5VtabTokenizer` 프로토콜과 네 가지 내장 토크나이저: `simple_tokenizer`(ASCII 구두점 분리 + 대소문자 접기), `porter_tokenizer`(접미사 어간 추출), `unicode61_tokenizer`(선택적 발음 구별 기호 제거를 지원하는 UTF-8 인식 토크나이저), `trigram_tokenizer`(부분 문자열 검색을 위한 중첩 3-gram).
- **`segment`, `index`, `merger`** — `Fts5Index`(`add_document`, 세그먼트 간 `lookup`) 내부에 계층별로 구성되는 불변 정렬 `(term → posting_list)` 세그먼트(`segment_from_tokens`, `segment_lookup`, `segment_merge`)이며, `compact_step`과 `compact_to_fixpoint`가 가득 찬 계층을 승격시켜 조회 팬아웃(fan-out)을 제한합니다.
- **`query`, `dml`, `functions`** — BM25 관련도 점수 계산(`rank_bm25`, `bm25_for_row`), `highlight` / `snippet` 발췌, 그리고 `delete_row`와 `optimize`를 통한 `TombstoneSet` 회수를 지원하는 재귀 하향 `MATCH` 파서 및 실행기(`term`, 따옴표 구, `AND`, `OR`, `NOT`, `NEAR(N)`).

## L6 — 세션 {#l6-session}

**책임.** 연결별 상태 — 열린 VFS 파일, 페이저 핸들, 스키마 캐시,
트랜잭션 상태, 준비된 구문 캐시.

**`core/database/sqlite/native/l6_session/`의 주요 파일**

| 파일 | 목적 |
|------|---------|
| `connection.vr` | `SqliteNativeConnection` 집합체: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + 연결별 pragma 모음 |
| `statement.vr` | `PreparedStatement`는 컴파일된 프로그램, 실행 상태 및 매개변수 바인딩을 소유합니다 |
| `statement_lifecycle.vr` | 값 바인딩, 행 단계 실행, 컬럼 검사, 구문 재설정 또는 종료 |
| `sql_value.vr` | 일급 `SqlValue` 저장소 클래스 값, `ColumnType` 태그, SQLite 타입 강제 변환 및 UTF-16 헬퍼 |
| `sqlite_schema_parser.vr` | 5개 컬럼으로 된 `sqlite_schema` 행을 `TableMeta` 및 `IndexMeta` 카탈로그 항목으로 디코딩함 |
| `statement_cache.vr` | SQL 텍스트를 키로 사용하고 `SchemaCache` 세대에 따라 무효화되는 유계 LRU 준비된 구문 캐시 |
| `schema_cache.vr` | 테이블 / 인덱스 / 트리거 / 뷰의 인메모리 카탈로그; DDL 시 재구축됨; 트랜잭션별 스냅샷 |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — 다중 구문 트랜잭션 전반에 걸쳐 커서 위치를 동기화함 |
| `mod.vr` | 공개 재내보내기 |

각 연결은 자신의 트랜잭션 콜백과 행 콜백을 소유합니다. 커밋 훅은
`CdAbort(reason)`을 반환할 수 있습니다. 그러면 연결은 롤백하고 롤백
훅을 한 번 호출한 뒤 호출자에게 `IoFailure(reason)`을 반환합니다. 커밋
슬롯이 비어 있는 연결은 커밋을 계속 진행합니다.

`UpdateHook.on_update(op, db, table, rowid)`는 데이터베이스 이름과
테이블 이름의 소유권을 가져갑니다. L6 브리지는 완료된 구문이 자신의 행을
게시할 때 기록된 변경 사항을 전달합니다. `hooks_api.engine.HooksEngine`의
불투명 등록은 숫자형 사용자 데이터 핸들을 저장합니다. `install`은 해당
이벤트 종류에 대한 이전 핸들을 반환합니다. 디스패처는 실행 가능한 콜백
객체를 담은 `HookCallbacks` 레지스트리를 받습니다.

각 연결에는 확장 데이터를 위한 대소문자 구분 레지스트리가 있습니다.
`connection.registry_mut().client_data_mut()`를 사용하여
`sqlite3_set_clientdata(name, handle, destructor)`로 명명된 `Int64`
핸들을 등록하십시오. 소멸자는 선택적 `fn(Int64)`입니다. 핸들을
교체하거나 이름을 지우거나 연결을 드롭하면 해제된 핸들을 인자로 하여
해당 소멸자가 한 번 호출됩니다. 0을 전달하면 이름이 지워집니다.
`sqlite3_get_clientdata`는 누락된 이름에 대해 0을 반환합니다. 새 등록은
할당 오류를 호출자에게 보고합니다.

`load_schema_from_rows`는 5개 컬럼으로 된 `sqlite_schema` 행에서 테이블
및 뷰 항목을 로드합니다. 저장된 CREATE 구문을 파싱하고 객체 이름과
종류를 확인하며, 테이블에는 양의 루트 페이지를, 뷰에는 0을 요구합니다.
테이블은 제공된 스키마 이름 아래에 파싱된 컬럼, 기본 키 및 DDL을
유지합니다. 잘못된 형식의 구문이나 일관되지 않은 카탈로그 항목은
보고서의 파싱 오류 카운트를 증가시킵니다.

위치 기반 바인딩은 1부터 시작합니다. 행을 사용할 수 있으면 `step_one`은
`SoRowReady`를 반환합니다. 다음 스텝 전에 0 기반 컬럼을 읽으십시오.
`column_value`는 해당 구간 밖이나 유효하지 않은 인덱스에 대해 null
레지스터를 반환합니다. 컬럼 이름과 선언된 타입은 스텝 실행 전에도
사용할 수 있습니다. 유효하지 않은 메타데이터 인덱스는 빈 텍스트를
반환합니다.

`reset(&mut stmt, false)`는 실행을 되감고 바인딩된 값을 유지합니다.
`reset(&mut stmt, true)`는 이를 SQL NULL로 지웁니다. `finalize`는 실행
상태와 바인딩을 해제합니다. 이후의 바인딩, 재설정 및 종료 연산은
`LeAlreadyFinalized`를 반환하고 `step_one`은 `SoErrored`를 반환합니다.

`next_stmt.StmtList`는 활성 구문 핸들을 등록 순서대로 추적합니다. 0은
예약되어 있습니다. `sqlite3_next_stmt(&list, 0)`은 첫 번째 핸들을
반환하며, 마지막 핸들이나 알 수 없는 핸들을 전달하면 0을 반환합니다.
하나의 핸들을 종료하더라도 나머지 핸들의 순서는 보존됩니다.
`walk_all`은 각 활성 핸들을 한 번씩 방문합니다.

`iter.collect_all`은 구문 핸들을 행 콜백에 전달하고
`rows_yielded()`, `steps_taken()`, `busy_count()`를 통해 카운터를
반환합니다. 바쁨(busy) 결과는 해당 수집 시도를 종료합니다. 종료 상태의
`StmtCursor`를 스텝 실행하면 호스트를 다시 호출하지 않고 `RawMisuse`를
반환합니다.

`ViewStore.lookup`은 소유된 뷰 정의를 반환합니다. 그 별칭을
편집하더라도 저장된 정의는 그대로 유지됩니다. `if_not_exists`는 중복 시
첫 번째 정의를 보존하며, `names()`는 삽입 순서대로 뷰를 나열합니다.
`BuildManifest.has_feature`는 매니페스트에 기록된 정확한 기능 이름을
확인합니다. `core.database.sqlite.native.distribution.features.feature_lookup`은
ASCII 대소문자 변형을 허용합니다.

`limits` 모듈은 사용량을 보고하는 호출자를 위한 할당량 추적기를
제공합니다. `policy_config`에 차원, 상한, 정책을 전달한 다음
`LimitTracker.configure`로 구성을 등록하십시오. 상한과 같은 값은
허용됩니다. 상한을 초과하면 허용(permissive) 정책은 각 위반을 기록하고
허용하며, 엄격(strict) 정책은 이를 거부하고, 소프트 경고(soft-warning)
정책은 한 번 경고한 뒤 해당 차원의 추가 위반을 거부합니다. 재구성은
현재 값과 위반 카운트를 보존합니다. `reset_running_values`는 사용량
합계를 지웁니다. `rearm_soft_warn`은 소프트 경고 차원의 위반 카운트를
지웁니다. 두 연산 모두 위반 저널을 보존합니다.

`attach_detach_api` 카탈로그는 메모리에서 보조 스키마를 추적합니다.
소유된 지시어를 `AttachEngine.attach`에 전달하십시오. `get`을 통한
조회와 `detach`를 통한 제거는 동일한 ASCII 대소문자 비구분 비교를
사용합니다. 조회에 성공하면 원래 별칭, 파일 이름 및 URI 플래그를
빌려옵니다. `main`과 `temp`라는 이름은 예약되어 있습니다. 거부된 연산은
카탈로그와 해당 카운터를 보존합니다.

`hash_api.table` 모듈은 식별자 이름을 `Int64` 핸들에 매핑합니다. 각
맵 연산 전에 ASCII 문자 A–Z를 소문자로 접고 다른 모든 문자는
보존합니다. `find_value`와 `remove`는 `Maybe<Int64>`를 반환하므로 저장된
0과 부재한 키를 구별할 수 있습니다. 핸들을 교체해도 삽입 카운트는
변경되지 않습니다. 제거에 성공하면 제거 카운트가 한 번 증가합니다.

**트랜잭션 모드.** `TxState`는 `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`를 추적합니다.
전이는 SQLite의 고전적인 시맨틱과 일치합니다:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (쓰기 잠금 예약)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (배타적 잠금 획득)
Deferred    ──첫 쓰기───────▶ Immediate
Immediate   ──스키마 변경────▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**동작을 고정하는 카탈로그.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — 공개 API {#l7-public-api}

**책임.** 애플리케이션이 보는 얇은 퍼사드입니다. L6 오류를 사용자 대면
`DbError`로 매핑하고, 권한 게이트(`CmRead` / `CmWrite` / `CmAdmin`)를
유지하며, prepare-step-finalize 주기 위에 인체공학적인 `execute` /
`query_first_row` / `query_all` 단축 메서드를 제공합니다.

**파일.** `core/database/sqlite/native/l7_api/`.

| 파일 | 목적 |
|------|---------|
| `database.vr` | `Database` 집합체; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; 상위 수준 표면 |
| `transaction.vr` | 아핀(affine) `SqliteTransaction` 핸들과 `TxKind`. 스코프가 지정된 `Database.with_transaction` 연산과 그 세션은 `database.vr`에 있습니다. |
| `backup.vr` | 온라인 백업 — 아핀 `BackupSession`, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook`, 및 `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }` 위의 타입화된 `pragma_get` / `pragma_set`; 형태화된 래퍼 `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | 증분 BLOB I/O — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, 인메모리 및 파일 백업 생성자, 권한 축소(capability narrowing) |
| `hook_registry.vr` | 이벤트당 다중 구독자를 지원하는 독립 콜백 레지스트리 |
| `capability.vr` | `ReadCap`, `WriteCap`, `AdminCap` |
| `mod.vr` | 공개 재내보내기 |

`hook_handle_registry_new()`는 독립적인 레지스트리를 생성합니다. 각
등록은 해당 레지스트리 범위의 핸들을 반환합니다. `is_live`와
`unregister`는 두 레지스트리가 동일한 이벤트에 대해 동일한 슬롯 번호를
발급했더라도 다른 레지스트리의 핸들을 거부합니다. 구독자를 제거하더라도
다른 핸들은 유효한 상태로 유지됩니다. 커밋 콜백은 등록 순서대로
실행되며, 어떤 거부권이라도 발생하면 결합된 결정이 중단됩니다.

`open_memory_readonly()`, `open_memory_readwrite()`,
`open_memory_admin()`은 각각 읽기, 쓰기, 관리 접근 권한을 가진
타입화된 연결을 반환합니다. 이에 대응하는 파일 백업 생성자는
`l7_api`의 `open_typed_readonly(path)`, `open_typed_readwrite(path)`,
`open_typed_admin(path)`입니다. 관리자는 `demote_to_write()` 또는
`demote_to_read()`를 호출할 수 있습니다. 기록기(writer)는
`demote_to_read()`를 호출할 수 있습니다. 각 호출은 연결을 소비하고 더
좁은 모드로 세션을 보존합니다. 공유 `as_untyped()` 대여(borrow)는
동일한 모드를 `ensure_writable()` 및 `ensure_admin()`에 노출합니다. 읽기
연결은 이러한 가드에서 `NotWritable`과 `NotAdmin`을 반환합니다. 쓰기
연결은 쓰기 가드를 통과하고 관리 가드에서 `NotAdmin`을 반환합니다.

**상향 경계.** `Database`, `PreparedStatement`, `SqliteTransaction`(`core.database.sqlite`에서 `Transaction`으로 재내보냄),
`BackupSession`, `PragmaValue`, `SqliteApiDbError`; 8개의 훅 프로토콜(`CommitHook`
/ `RollbackHook` / `UpdateHook` / `PreUpdateHook` / `AuthorizerHook` /
`BusyHandler` / `ProgressHandler` / `TraceHook`)은 `core.database.sqlite.native.ext.hooks`에 있습니다.

`open_v2.target.parse_target(filename, uri_enabled)` 카탈로그는 빈 이름을
임시(temporary)로, 정확한 이름 `:memory:`를 인메모리(in-memory)로
분류합니다. URI 처리가 활성화된 경우 소문자 `file:` 접두사가 URI를
선택합니다. 반환된 대상은 이스케이프와 쿼리 매개변수를 포함하여 원래
UTF-8 텍스트를 유지합니다. `filename_api.filename.new_handle(path)`는
관례적인 사이드카 이름을 생성합니다. `filename_api.engine`의
`sqlite3_filename_*` 접근자는 핸들이 스코프를 벗어난 후에도 사용 가능한
소유 텍스트를 반환합니다.
[SQLite URI 파일 이름](https://www.sqlite.org/uri.html) · [열기 대상](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)`는 세 가지 SQLite 접근 모드
`SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE`,
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`를 인식합니다. 이 세 비트의
다른 조합은 `AmInvalid`를 반환합니다. `open_v2.flags.is_valid`는 상호
배타적인 뮤텍스 또는 캐시 옵션도 거부합니다. `OpenResult.OrOpened`는
`handle` 및 `target` 필드를 노출합니다. `OpenResult.OrFailed`는 확장
코드 `code`와 `reason`을 노출합니다. `result_extended_code`는 성공 시
0을, 실패 시 숫자 확장 코드를 반환합니다.
[SQLite 열기 플래그](https://www.sqlite.org/c3ref/open.html)

`filename_api.engine.sqlite3_uri_boolean`과 `sqlite3_uri_int64`
접근자는 누락된 키에 대해 호출자의 기본값을 반환합니다. 정수 접근자는
`Int64` 양쪽 한계까지의 부호 있는 십진수 값과
`0xffffffffffffffff`(−1) 같은 16진수 워드를 허용합니다. 유효하지 않거나
오버플로되는 값은 기본값을 반환합니다. 불리언 접근자는 ASCII 대소문자와
무관하게 `yes`, `true`, `on`, `no`, `false`, `off`를 인식합니다. 텍스트가
숫자로 시작하는 경우, 카탈로그는 SQLite 3.45.0 호환성 대상을 따라
`Int32`에 맞는 음이 아닌 정수 접두사의 하위 바이트를 테스트합니다.
오버플로되는 숫자 접두사는 false를 반환합니다. 예를 들어 `22tail`은
true이고 `256`은 false입니다. 독립 실행형
`uri_param_decode_api.decoder`도 동일한 변환을 사용합니다.
[SQLite URI 매개변수 값](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry`는 스키마 이름을
호출자가 제공한 불투명 파일 주소에 매핑합니다. 중복 등록은 원래 주소를
보존합니다. 조회는 알 수 없는 스키마나 등록된 0 주소에 대해 `file_ptr()`이
0인 소유 핸들을 반환합니다. 등록을 제거하더라도 이전에 반환된 핸들 값은
그대로 유지됩니다. VFS가 기반 파일 객체의 수명을 제어합니다.
[파일 객체 레지스트리](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

`schema_version_api.engine.VersionEngine` 카탈로그는 스키마 쿠키,
사용자 버전, 애플리케이션 ID를 부호 있는 32비트 헤더 워드로
모델링합니다. `bump_schema_version()`은 쓰기 가능한 스키마 변경을
`ddl_commits()`에 계산합니다. 쿠키는 2147483647에서 −2147483648로
래핑됩니다. 읽기 전용 엔진은 세 워드를 모두 보존하고 두 설정자 모두에서
`SoReadOnly`를 반환합니다. 쓰기 가능 모드에서 `set_user_version` 또는
`set_application_id`에 범위를 벗어난 정수를 전달하면 SQLite의 십진
PRAGMA 할당과 일치하게 0을 저장합니다.
[SQLite 데이터베이스 헤더](https://www.sqlite.org/fileformat2.html#the_database_header)

독립 실행형 `bind_blob_v2.engine`과 `bind_text_v2.engine`은 각 1 기반
매개변수 슬롯에 등록된 명세를 추적합니다. 두 엔진 모두에서
`bound_size(index)`는 바인딩된 길이가 0인 값에 대해 `Some(0)`을
반환하고, 비어 있거나 범위를 벗어난 슬롯에 대해 `None`을 반환합니다.
텍스트의 경우 등록된 길이 `-1`은 NUL 종결을 요청합니다. 다시 바인딩하면
해당 슬롯이 교체되며, `clear(index)`는 해당 슬롯만 지웁니다. 거부된
바인딩은 `rejection_count()`를 증가시키고 이전 바인딩을 보존합니다.

독립 실행형 `bind_zeroblob.engine`은 1 기반 매개변수 인덱스별로 0으로
채워진 BLOB의 크기를 저장합니다. `bound_size(index)`는 빈 BLOB에 대해
`Some(0)`을 반환하고, 해당 매개변수를 지운 후에는 `None`을 반환합니다.
음수인 부호 있는 32비트 크기는 빈 BLOB을 바인딩합니다. 64비트 크기의
경우, `bind_with_budget`은 바인딩을 교체하기 전에 연결의 현재 길이
제한을 확인합니다. 크기를 초과하는 요청은 `SQLITE_TOOBIG`를 반환하고
이전 값을 보존합니다.

`core.database.sqlite.native.unlock_notify`의 독립 실행형 큐는 각
차단자(blocker)를 기다리는 연결이 무엇인지 추적합니다.
`UnlockNotifyEngine.sqlite3_unlock_notify`로 요청을 등록하십시오.
성공하면 0을 반환하고, 요청이 대기 사이클을 생성하면 6(`SQLITE_LOCKED`)을
반환합니다. `cancel_request(blocked)`를 호출하면 해당 연결의 등록이
제거됩니다. `blocker_released`는 해당 차단자에 대한 모든 등록을 제거하고
그 개수를 반환합니다. 다른 차단자에 대한 등록은 큐에 남아 있습니다.

macOS에서 네이티브 코드는 정수 값에 서브타입과 바인딩 플래그를 설정한 후
잘못된 `sqlite3_value_int64`를 반환할 수 있습니다. 독립 실행형
`DbHandle`에서 스키마 이름, 파일 이름 및 읽기 전용 질의를 연속으로
실행하면 네이티브 프로그램이 종료될 수도 있습니다. 인터프리터는 정수
페이로드를 반환하고 이러한 스키마 질의를 완료합니다.

`core.database.sqlite.native.changes.counter`의 독립 실행형 연결 카운터는
`record_statement(direct_rows)`로 완료된 쓰기를 기록합니다. 합계에 트리거
및 외래 키 쓰기를 포함하려면
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)`를
사용하십시오. 읽기는 마지막으로 완료된 구문 카운트를 그대로 둡니다. 0개의
행에 영향을 미치는 후속 업데이트는 이를 0으로 설정합니다. 부호 있는 32비트
범위를 초과하는 카운트에는 형제 `engine` 모듈의 `sqlite3_changes64`와
`sqlite3_total_changes64`를 사용하십시오. `snapshot_of`는 구문 카운트,
합계 및 마지막 삽입 rowid를 함께 캡처합니다.
[SQLite 구문 카운트](https://www.sqlite.org/c3ref/changes.html) 및
[연결 합계](https://www.sqlite.org/c3ref/total_changes.html).

`core.database.sqlite.native.status`의 독립 실행형 수집기는 호출자로부터
이벤트와 측정값을 받습니다. `ProcessStatus.note_allocation`은 요청된
크기와 할당자가 청구한 크기를 받습니다. 해당 할당을 해제하면 사용 중인
바이트와 미해제 카운트가 모두 감소합니다. 프로세스 카운터를 읽고
재설정하면 이전 피크를 반환하고 다음 구간을 현재 값에서 시작합니다. 할당
요청 및 파서 깊이 피크는 다음 구간을 0에서 시작합니다.
[SQLite 프로세스 카운터](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

`core.database.sqlite.native.free_api`의 할당 모델은 불투명 핸들을
반환합니다. `FreeEngine.sqlite3_msize`는 핸들의 요청된 크기를 읽습니다.
`FreeEngine.snapshot()`은 미해제 바이트, 성공한 할당, 해제 및 크기 조정을
이 순서대로 반환합니다. 구성된 하드 제한을 초과하는 크기 조정은 원래
핸들과 그 회계를 보존합니다.

`core.database.sqlite.native.db_release_memory_api`의 연결별 모델은
점유된 lookaside 슬롯과 해제 가능한 페이지 캐시 바이트를 모두
계산합니다. `DbReleaseEngine.sqlite3_db_release_memory()`는 둘 다
비웁니다. 누적 바이트 카운트는 `released_bytes()`로 읽습니다. 두 번째
비우기 호출은 더 많은 메모리가 사용 가능해질 때까지 카운트를 변경하지
않습니다.

`cksm_file` 검증 모델은 페이지 검사 결과를 기록합니다.
`CksmEngine.verification_status()`는 최신 상태를 빌려옵니다. 결과를
확인하려면 이를 `status.is_ok` 또는 `status.corrupt_count`에 전달하십시오.
손상된 페이지가 있는 보고서는 `SQLITE_CORRUPT`(11)를 반환하고 해당
페이지들을 기록합니다.

독립 실행형 `deserialize` 엔진은 빈 이미지나 양수가 아닌 페이지 크기를
거부합니다. 양수 페이지 크기를 가진 비어 있지 않은 이미지에서는 읽기 전용
플래그가 크기 조정 가능 플래그보다 우선합니다.

`core.database.sqlite.native.soft_heap`의 힙 정책은 미해제 바이트를 한 번
추적합니다. 소프트 임계값은 회수 콜백을 트리거합니다. 콜백이 아무것도
해제하지 않더라도 할당은 여전히 성공할 수 있습니다. 하드 임계값은 회수
후에도 이를 초과하게 될 할당을 거부합니다. 거부 시 미해제 사용량은
실제로 회수된 바이트 수만큼 감소합니다.

`memory_stats.engine`에서 `sqlite3_memory_highwater(&mut counter, true)`는
이전 피크를 반환하고 이를 현재 사용량으로 재설정합니다. 두 힙 제한
설정자 중 어느 쪽에든 음수 인자를 전달하면 현재 제한을 읽습니다.
[SQLite 힙 제한](https://www.sqlite.org/c3ref/hard_heap_limit64.html) 및
[할당자 통계](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global`은 호출자가 제공한
바이트 예산을 추적합니다. `engine.new_engine()`으로 `ReleaseEngine`을
생성하고 `set_reclaimable`로 사용 가능한 바이트를 설정하십시오. 음수
예산은 0이 됩니다. `request.from_int`는 요청을 생성하며 양수가 아닌 값을
0으로 취급합니다. `sqlite3_release_memory(&request)`는 요청된 바이트
수와 사용 가능한 바이트 수 중 더 작은 값을 반환하고 예산에서 해당 금액을
차감합니다. `released_bytes()`는 누적 해제 바이트를 보고합니다.
`call_count()`는 0바이트를 해제한 요청도 포함합니다.

50바이트가 사용 가능할 때 0 요청은 0바이트를 해제합니다. 이어지는
20바이트 요청은 20바이트를 해제하고 30바이트를 사용 가능한 상태로
남깁니다.

`DbStatus.read`는 쌍을 반환합니다. lookaside 할당 적중과 두 가지 미스
원인은 두 번째 구성 요소에 나타납니다. 페이저 캐시 적중, 미스 및 쓰기는
첫 번째 구성 요소에 나타납니다. `read_and_reset`은 선택된 이벤트
카운트를 지우고 이전 값을 반환합니다. 메모리 측정값은 계속해서 실시간
바이트 카운트를 보고합니다. `StmtStatus`의 8개 이벤트 선택자 모두에 대해
두 메서드 모두 단일 카운트를 반환합니다. 정렬 카운트를 재설정하더라도
실행 카운트는 그대로 유지됩니다.
[SQLite 연결 카운터](https://www.sqlite.org/c3ref/c_dbstatus_options.html) 및
[준비된 구문 카운터](https://www.sqlite.org/c3ref/stmt_status.html).

`core.database.sqlite.native.session.recorder`의 인메모리 기록기는
`take_changeset()`에서 `ChangeSet`을 반환하고 새 집합을 시작합니다.
`entries()`는 기록된 이벤트를 순서대로 빌려옵니다. 각 `Change`는 연산,
테이블 이름, 기본 키, 그리고 이전 및 새 컬럼 값을 노출합니다. `iter()`는
독립적으로 소유된 이벤트 목록을 반환합니다.

변경 집합을 처리하려면 가변 충돌 해결기를 `session.apply.apply`에
전달하십시오. 저장소 콜백과 해결기는 각 이벤트를 기록 순서대로
빌려옵니다. 상태를 유지하는 해결기는 테이블 이름이나 소유된 스냅샷을
보유했다가 변경 집합이 스코프를 벗어난 후에도 이를 검사할 수 있습니다.
보고서는 적용됨, 건너뜀 및 교체됨 이벤트를 집계합니다. 각 결정은 생략을
포함하여 해당 이벤트에 일어난 일을 기록합니다. 중단은 다음 이벤트 전에
멈춥니다.

복제 생산자는 등록된 각 복제본에 대해 별도의 아웃박스를 유지합니다.
큐에 대기 중인 위치를 확인 응답하면 해당 아웃박스에서 그 접두사가
제거됩니다. 미래의 위치는 거부됩니다. 하나의 복제본을 비우더라도 다른
복제본들은 각자의 소비자가 사용할 수 있도록 유지됩니다. 소비자는 제공된
페이지 적용기가 성공한 후에 위치와 에포크를 기록하므로, 실패한 쓰기는
다시 시도할 수 있습니다. 형제 복제 모듈들은 `ReplicationRole` 승격
전이(`Primary ↔ Standby`, `Replica → Primary`,
`Standby → Primary | Replica`, `Witness`는 잠금 상태), 핸드셰이크
검증(`protocol.validate_hello`), 그리고 프레임/시간 지연 심각도
추적(`lag.LagTracker`)을 정의합니다.

세션의 `patch.from_changeset`은 업데이트된 컬럼을 패치 셀로 투영합니다.
`None`을 포함하는 셀은 저장된 값을 보존합니다.
`Some(Register.RNull)`을 포함하는 셀은 SQL NULL을 기록합니다.
`session.combinator`에서 `invert`는 이벤트 순서를 뒤집고 이전 행 값과
새 행 값을 서로 바꾸며, `concat`, `strip_table`, `filter`는 메모리
내에서 변경 집합을 합성, 가지치기 및 술어 필터링합니다.

사용자 정의 SQL 함수와 로드 가능한 cog 확장은
`core.database.sqlite.native.ext` 아래에 위치합니다. `fn_flags`는
`flags_default`, `flags_pure`(결정론적 + 무해), `flags_random`(직접
호출 전용)을 제공합니다. `scalar`는 `ScalarFn`과 `ClosureScalar`를
정의하고, `aggregate`는 연관 `type State`를 갖춘
`AggregateFn`(`CountAll`, `SumInt`, `MaxInt`, `Concat`)을 정의하며,
`window`는 프레임 인식 `WindowFn`(`RowNumber`와 `step_forward` 및
`step_back`을 지원하는 슬라이딩 `WSum`)을 정의합니다.
`loadable.LoadGate`는 Verum-cog 확장 진입점을 명시적 옵트인 스위치
뒤에서 제어합니다.

내장 SQL 함수는 L4/L5와 나란히 `core.database.sqlite.native.builtins`
아래에 위치합니다. `registry`가 단일 와이어 코드 권한(`ScalarKind`,
`kind_code`/`kind_from_code`, `kind_from_name`, `Arity`, `AggregateKind`)을
담당하며, `dispatch.eval_scalar`는 VDBE `ScalarFn` 옵코드를 정규화된
호출을 통해 `string_fns`, `numeric_fns`, `math_fns`, `meta_fns`,
`datetime_fns`로 라우팅하고 `aggregate_fns`, `window_fns`,
`json_fns`/`json_path`와 함께 동작합니다. 빌드 타임 기능 토글과 버전
메타데이터는 `distribution/{version, features, manifest}` 아래에 위치하며
(`ENABLE_LOAD_EXTENSION`은 기본 비활성화), 내장 가상 테이블(`vtabs/{protocol,
index_info, registry, generate_series, csv, dbstat, json_each, pragma_table,
rtree}`)은 `Register` 위에서 동기 커서 프로토콜을 구현합니다.

애플리케이션은 `core.database.sqlite.native.observability.registry`의
`MetricRegistry`에 측정값을 기록할 수도 있습니다(`metric`의
`MetricObsCounter`, `MetricObsGauge`, 지연 시간 버킷 기반
`MetricObsHistogram` 사용). 형제 `exporter` 모듈은
`prometheus()`(Prometheus 텍스트 노출 포맷), `json_lines()`(따옴표,
백슬래시, 제어 문자, 유니코드를 보존하는 메트릭당 하나의 JSON 객체),
그리고 `otlp()` / `otlp_export`(구조화된 `OtlpDataPoint` 레코드)를
제공합니다. 스팬 상관관계 추적을 위해 `observability.span`은 `TraceCtx`,
`TracingSpan`, `BufferingSink`를 제공합니다.

### 트리거, 온라인 백업 및 결정론적 시뮬레이션 {#triggers-backup-dst}

핵심 L0–L7 스택 옆에서 세 개의 추가 서브시스템이 런타임 수명 주기 정책을 모델링합니다.

- **트리거(`core.database.sqlite.native.triggers`)** — `spec`은 `has_old_row` / `has_new_row` 술어와 함께 `TriggerTiming`(`BEFORE` / `AFTER` / `INSTEAD OF`) 및 `TriggerEvent`(`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`)을 모델링합니다. `store.TriggerStore`는 테이블별로 대소문자를 구분하지 않고 트리거를 인덱싱하고 삭제하며, `fire`는 `RowBinding` OLD/NEW 조회 규칙, `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` 충돌 시맨틱, 그리고 재귀 깊이 제한(`check_fire`)을 강제합니다.
- **온라인 백업(`core.database.sqlite.native.backup`)** — `state.BackupEngineHandle`은 `BpInitialised → BpStreaming → BpDone | BpFailed` 페이지 복사 전이를 추적하며, 동시 쓰기가 이미 복사된 페이지를 더럽힐 때 `record_reread()` 롤백을 수행합니다. `policy`는 `UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle` 속도 조절 전략을 제공하며, `progress.ProgressTracker`는 처리량/ETA 스냅샷과 한 줄 `render` 요약을 방출합니다.
- **결정론적 시뮬레이션(`core.database.sqlite.native.dst`)** — `seed.DstSeed`(SplitMix64 시드 기반 xoshiro256**), `op.DbOp` / `DstOpStream`, `fault.FaultSchedule`(`FaultPowerLoss` 우선순위를 갖춘 이진 탐색 결함 지점), `generator.DstGenerator`, 내구성/원자성 `oracle.Oracle`(`oracle_replay`), `harness.DstHarness`(내구성 절단 지점 계산 및 충돌 절단), 그리고 `bridge.drive`(`op_to_sql` 및 스토리지 비의존 재현 드라이버)로 구성됩니다. 페이저 수준 VFS 결함 주입과 파일 기반 전원 주기(power-cycling)가 구현될 때까지 `dst.bridge`는 완전한 디스크 상 충돌 복구 검증 대신 실행 재현(execution-replay) 모드로 동작합니다.

### 뷰, 통계, 무결성, 배큠 및 차분 오라클 {#maintenance-and-differential-subsystems}

다섯 개의 추가 순수 Verum 서브시스템이 스키마 뷰, 쿼리 플래너 통계, 데이터베이스 유지 관리 및 엔진 간 테스트를 지원합니다.

- **뷰(`core.database.sqlite.native.views`)** — `spec.ViewDef`는 뷰 SQL, 임시/스키마 범위, 선택적 열 별칭 개수를 기록합니다. `store.ViewStore`는 중복 거부(`VseDuplicateName`) 또는 `IF NOT EXISTS` 멱등성을 갖춘 커넥션별 등록, 조회, 이름 목록 조회 및 삭제 시맨틱을 제공합니다.
- **플래너 통계(`core.database.sqlite.native.statistics`)** — `stat1`은 `sqlite_stat1` 접두사 중복 테이블(`Stat1Row.distinct_keys`, `is_unique_prefix`, `Stat1Table` 조회)을 모델링합니다. `histogram`은 `sqlite_stat4` 누적 샘플 히스토그램(`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`)을 구현하며, `analyze.AnalyzeEngine`은 테이블별 `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone` 상태 머신을 구동합니다. `selectivity`는 `PredicateShape` 술어를 `[0.0, 1.0]` 범위로 고정된 비율로 변환하고 `combine_and`/`combine_or`를 제공합니다.
- **무결성 검사(`core.database.sqlite.native.integrity`)** — `error`는 다섯 개의 `ErrorClass` 버킷(`EcStructural`, `EcBtree`, `EcRecord`, `EcForeignKey`, `EcIndex`)으로 묶인 15개 배리언트 `IntegrityError` 분류 체계를 정의합니다. `mode`는 `CheckMode`(`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`)에 따라 오류를 필터링하고, `report.IntegrityReport`는 방문한 페이지, 행, 경과 시간 및 클래스별 개수를 집계하며, `engine.IntegrityEngine`은 `CmIntegrity`에 대해 전체 6단계 시퀀스를, `CmQuick`과 `CmCellSize`에 대해 단축된 페이지/B-트리 패스를 실행합니다.
- **배큠 및 자유 목록 축소(`core.database.sqlite.native.vacuum`)** — `mode`는 `AutoVacuumMode`(`NONE`, `FULL`, `INCREMENTAL`)와 `VacuumOp` 동작 전반의 `mode_permits` 권한 검사를 인코딩합니다. `incremental.IncrementalSession`은 제한된 할당량 내에서 SQLite LIFO 순서로 자유 목록 페이지를 회수하며, `relocator.Relocator`는 부모 포인터 재작성을 위해 멱등적인 `(src → dst)` 페이지 매핑과 삭제된 페이지 기록을 유지합니다. `engine.Engine`은 `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`을 거쳐 전체 VACUUM을 구동합니다.
- **차분 오라클(`core.database.sqlite.native.differential`)** — `case`와 `result`는 `DifferentialCase` 설정 동작, `CaseMode` 엄격도 모드, `RunResult` 행/부수 효과 스냅샷을 정의합니다. `compare`는 `CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect` 전반에서 Loom과 참조 C-SQLite의 관측 결과를 짝지어 비교하며, `oracle.DifferentialOracle`은 `CaseReport` 결과를 기록하고 `first_mismatch()`를 추적하며 한 줄 CI 요약을 포맷합니다.

### 인가, 바인딩, 내보내기, 제한, SQL 렌더링 및 트랜잭션 {#operational-and-wire-subsystems}

열 개의 운영 서브시스템이 구문 바인딩, 컴파일 타임 인가, URI 및 인코딩 파싱, 날짜/시간 산술, EXPLAIN 렌더링, 리소스 할당량, SQL 확장/정규화, 덤프/복원, 그리고 스키마별 트랜잭션을 담당합니다.

- **인가기(`core.database.sqlite.native.auth`)** — `action`은 21개 `AuthAction` 배리언트 전체를 렌더링하고 분류합니다(`is_dml`/`is_ddl`/`is_meta`/`is_read`). `decision`은 SQLite의 `Deny > Ignore > Allow` 우선순위를 적용하며, `dispatch`는 내장 `AllowAll` 및 `AuthReadOnly` 훅이 포함된 `Authorizer`를 제공합니다.
- **매개변수 바인딩(`core.database.sqlite.native.bind`)** — `error`는 다섯 개의 `BindError` 배리언트를 SQLite 상태 코드(`25`/`21`/`18`/`5`)에 매핑합니다. `param`은 지연 `TpZeroBlob(n)`을 포함한 `TypedParam`을 모델링하고, `index.ParamIndex`는 익명(`?`), 번호 지정(`?N`), 이름 지정(`:x`/`$x`/`@x`) 슬롯의 중복을 제거하며, `bindset.BindSet`은 1 기반 범위 검사, 사용 중인 구문 가드, 페이로드 제한, 그리고 SQLite의 `reset` 대 `clear` 시맨틱을 강제합니다.
- **덤프 및 복원(`core.database.sqlite.native.export`)** — `value`는 SQL 리터럴을 렌더링하고 `from_sql_value`를 통해 L6 `SqlValue`를 끌어올립니다. `schema_dump`는 기본적으로 내부 `sqlite_*` 테이블을 제외하면서 의존성 순서(`TABLE → INDEX → VIEW → TRIGGER`)로 DDL을 방출하며, `data_dump`는 `DfInsert`, RFC-4180 `DfCsv`, 이스케이프된 `DfJsonl`을 렌더링하고, `restore.RestoreEngine`은 엄격 또는 관대한 재실행을 위해 따옴표와 주석을 가로질러 구문을 분할합니다.
- **URI 파일명 및 텍스트 인코딩(`uri`, `text_encoding`)** — `uri/{decode, params, parser}`는 `file:` URI를 퍼센트 디코딩하고 인식된 키(`vfs`, `mode`, `cache`, `psow`, `nolock`, `immutable`)를 `UriParams`로 병합합니다. `text_encoding/{kind, bom, detect_encoding}`은 UTF-8/UTF-16LE/UTF-16BE BOM을 감지하고 BOM이 없는 경우 널 바이트 휴리스틱으로 폴백합니다.
- **날짜/시간, EXPLAIN, 할당량, SQL 렌더링 및 트랜잭션(`datetime`, `explain`, `limits`, `sql_render`, `txn`)** — `datetime`은 밀리초 단위 `DatetimeInstant`, 율리우스일 변환, 오프셋을 포함한 ISO-8601 파싱, 14개 수정자 및 `strftime`을 제공합니다. `explain`은 VDBE 옵코드 테이블과 들여쓰기된 쿼리 플랜 트리를 포맷하며, `limits.LimitTracker`는 `BreachJournal`과 함께 `Permissive`/`SoftWarn`/`Strict` 정책 아래 일곱 개의 `LimitDimension` 상한을 적용합니다. `sql_render`는 리터럴 렌더링, 플레이스홀더 확장 및 플랜 캐시 정규화를 구현하며, `txn.TxnEngine`은 스키마별 `TxNone`/`TxRead`/`TxWrite` 상태와 최상위 `autocommit`을 추적합니다.

### 동시성, 잠금, 로깅, 프로파일링, 섀도 테이블 및 상태 {#concurrency-logging-and-introspection-subsystems}

아홉 개의 추가 런타임 서브시스템이 행 접근, 저널/잠금 프로토콜, 동시성 프리미티브, 섀도 카탈로그 및 텔레메트리를 모델링합니다.

- **열 접근, SQL 완전성 및 로깅(`column`, `complete`, `log`)** — `column/{spec, value, coerce, row}`는 `ColumnSpecList`, SQLite의 다섯 가지 저장 클래스, 최선형(best-effort) `to_int64`/`to_double`/`to_text`/`to_blob` 강제 변환, 그리고 `ResultRow`를 모델링합니다. `complete/{state, scanner, engine}`은 따옴표, 주석, `CREATE TRIGGER ... BEGIN ... END;` 중첩을 가로질러 `sqlite3_complete_bytes`를 구현하며, `log/{level, record, sink, engine}`은 임계값 필터링이 적용된 제한된 링 버퍼를 통해 `sqlite3_log` 알림, 경고 및 오류를 라우팅합니다.
- **저널 모드 및 바이트 범위 잠금 파일 프로토콜(`journal_mode`, `lockfile`)** — `journal_mode/{mode, semantics, transition}`은 여섯 가지 SQLite 저널 모드(`delete`, `truncate`, `persist`, `memory`, `wal`, `off`) 전체를 분류하고 WAL 진입/종료를 위한 배타적 잠금 `TransitionPlan` 단계를 도출합니다. `lockfile/{region, state, transition}`은 SQLite의 1 GiB 바이트 범위 잠금 오프셋(`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), 5상태 잠금 등급 격자(lattice), 그리고 유효한 VFS 바이트 범위 전이 계획을 정의합니다.
- **동시성 제어(`core.database.sqlite.native.concurrency`)** — `busy`는 `BusyPolicy`(`NoRetry`, `ConstantRetry`, `ExponentialRetry`)를 구현합니다. `deadlock.WaitForGraph`는 DST 실행을 위해 대기 사이클을 반복적으로 감지하며, `pool.DbConnectionPool`은 ABA 시퀀스 카운터로 LIFO 임대(lease)를 관리하고, `snapshot.SnapshotTable`은 WAL 워터마크와 스키마 쿠키 호환성을 추적하며, `thread_safety`는 커넥션을 `SingleThread`, `MultiThread` 또는 `Serialized`로 태깅합니다.
- **프로파일러, 섀도 카탈로그 및 상태 카운터(`profiler`, `shadow_tables`, `status`)** — `profiler/{nodestat, opstat, session, report}`는 `EXPLAIN ANALYZE` 보고서를 위해 플랜 노드별 및 옵코드별 지연 시간을 기록합니다. `shadow_tables/{autoindex, master, sequence, temp}`는 `sqlite_master`, `sqlite_temp_master`, `sqlite_sequence`, `sqlite_autoindex_<table>_<n>` 생성을 미러링하며, `status/{kind, counter, database, process, stmt}`는 SQLite의 프로세스별, 커넥션별, 구문별 최고치(high-water) 상태 API를 구현합니다.

### 구성, 공간 인덱싱, 증분 I/O, 복구 및 WAL 인덱스 {#spatial-blob-recovery-and-config-subsystems}

아홉 개의 추가 서브시스템이 인트로스펙션 가상 테이블, 공간 인덱싱, 구성 게이트, 증분 BLOB I/O, 확장 로딩, 대량 복구 및 공유 메모리 WAL 인덱스 부기를 모델링합니다.

- **스키마 인트로스펙션 및 가상 테이블 헬퍼(`dbstat`, `vtab_helpers`)** — `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}`는 페이지별 채움 비율과 오버헤드(`DbStatTable`), `pragma_table_info`, `pragma_index_list`/`pragma_index_info`, `pragma_foreign_key_list` 복합 외래 키 그룹, 그리고 행 수 추정을 지원하는 스트리밍 `generate_series` 커서를 모델링합니다. `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}`는 `DistinctHint`, `sqlite3_vtab_in_first`/`_in_next` 반복자, `NoChangeSignal`, `OnConflictAction`, 그리고 정확한/가변 인자 스칼라 `OverloadRegistry` 선언을 제공합니다.
- **독립형 R-트리 기하 구조 및 엔진 구성(`rtree`, `config`)** — `rtree/{bbox, node, split, tree, query}`는 N차원 `BoundingBox` 술어, 리프/내부 `RNode` 커버 MBB, Guttman `quadratic_split`, 인메모리 `RTree` 삽입/검색/삭제, 그리고 `QmIntersect`/`QmCovers`/`QmContainedIn` 범위 쿼리를 제공합니다. `config/{global_op, db_op, value, engine}`은 `SQLITE_CONFIG_*` 및 `SQLITE_DBCONFIG_*` 옵코드, 타입 지정 `ConfigValue` 강제 변환, 그리고 `ConfigEngine`의 초기화 전/실행 중/종료 단계 게이트를 인코딩합니다.
- **증분 BLOB 및 확장 로딩(`incrblob`, `load_extension`)** — `incrblob/{flags, error, handle, engine}`은 `ro`/`rw` 핸들, `(offset, length)` 범위 검사, `reopen`, 그리고 SQLite 오류 매핑을 관리합니다. `load_extension/{entry_point, policy, request, engine}`은 기본 `sqlite3_<stem>_init` 심볼을 도출하고, C 수준과 SQL 수준의 `LoadExtPolicy` 토글을 분리하며, `AutoExtensionRegistry`를 추적하고, `LoadEngine`을 통해 요청을 제어합니다.
- **RBU, 데이터베이스 복구 및 WAL 인덱스 상태(`rbu`, `recover`, `wal_index`)** — `rbu/{stage, progress, outcome, handle}`은 재개 가능한 대량 갱신(Resumable Bulk Update) 단계(`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`)와 단조 `BpProgress` 카운터를 추적합니다. `recover/{config, stats, outcome, handle}`은 `SQLITE_RECOVER_*` 옵션, `RecoveryStats`, 그리고 URI/SQL 콜백 복구 핸들을 모델링하며, `wal_index/{header, hash, reader, state}`는 48바이트 이중 복사본 `WalIndexHeader` 직렬화, 8192슬롯 `HashGroup` 페이지-프레임 테이블, 5슬롯 `ReaderMarks` 체크포인트 저수위 마크, 그리고 다중 그룹 `WalIndexState` 역방향 조회를 구현합니다.

### C-API 수명 주기, 오류/결과 카탈로그, 윈도우 프레임 및 퍼징 {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

열한 개의 추가 서브시스템이 SQLite C-API 수명 주기 규칙, 와이어 포맷 카탈로그, 윈도우 프레임 시맨틱 및 퍼징 하네스를 고정합니다.

- **오류, 행 변경 및 busy/close 수명 주기(`errors`, `changes`, `busy_timeout`, `close_api`)** — `errors/{code, message, engine}`은 기본 및 32비트 확장 SQLite 오류 코드, 파싱 바이트 오프셋, 시스템 errno 및 `sqlite3_err*` 헬퍼를 모델링합니다. `changes/{counter, engine, snapshot}`은 직접/보조 행 변경, 32/64비트 변경 횟수 및 `ChangeSnapshot` 델타를 추적하며, `busy_timeout/{handler, timeout, engine}`은 SQLite의 점진적 재시도 스케줄과 단일 슬롯 busy 핸들러 교체를 구현하고, `close_api/{mode, state, engine}`은 `sqlite3_close`(`SQLITE_BUSY`) 대 `sqlite3_close_v2`의 좀비 상태에서 `CsClosed`로의 드레인(drain) 시맨틱을 모델링합니다.
- **인메모리 이미지 및 힙 통계(`deserialize`, `memory_stats`)** — `deserialize/{flags, image, engine}`은 `SQLITE_DESERIALIZE_*` 비트셋, 1 기반 `DbImage` 페이징, 제로 패딩 `SerializeEngine` 및 읽기 전용 우선 `DeserializeEngine` 우선순위를 관리합니다. `memory_stats/{counter, engine, release}`는 소프트/하드 힙 제한, `sqlite3_memory_highwater` 재설정 시맨틱 및 `RelaxationAttempt` 해제 할당량을 노출합니다.
- **VDBE 옵코드/결과 카탈로그 및 윈도우 프레임(`opcode_catalog`, `result_codes`, `window_frame_api`)** — `opcode_catalog/{metadata, operand_shape, effects, error_codes}`는 와이어 코드, 슬롯 레이아웃, 순수성/DML/호이스트 효과 및 `OpcodeDbError` 매핑을 동결합니다. `result_codes/{changeset, checkpoint, function, vtab}`은 C-API 충돌, 체크포인트, 함수 플래그 및 가상 테이블 제약 조건 상수를 수집하며, `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`은 `ROWS`/`RANGE`/`GROUPS` 프레임, 경계 및 `EXCLUDE` 절을 검증합니다.
- **퍼징 하네스 및 표준 테스트 벡터(`fuzz`, `test_vectors`)** — `fuzz/{mutation, corpus, crash, grammar, format, wal}`은 에이징 `Corpus` 및 시그니처 중복 제거 `CrashBucket`과 함께 `DstSeed` 위에서 결정론적 SQL 문법, 파일 포맷 바이트 및 WAL 프레임 변이기를 제공합니다. `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}`은 varint, 레코드, WAL 체크섬 및 B-트리 셀 전반에 걸친 표준 와이어 포맷 테스트 벡터를 제공합니다.

### C-API 백업, 세션 스트리밍, 확장, CTE 및 VFS 제어 {#capi-session-extensions-and-vfs-control-subsystems}

열두 개의 추가 C-API 서브시스템이 증분 유지 관리, 타입 지정 포인터 바인딩, 변경 집합 순회, 사용자 함수/콜레이션 등록, CTE, 콜백 실행 및 VFS 파일 제어를 모델링합니다.

- **유지 관리 및 WAL 체크포인트 C-API(`autovacuum_pages_api`, `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`은 유휴 페이지 비율을 계산하고 회수 정책을 호출합니다. `backup_api/{handle, outcome, request}`는 `sqlite3_backup_step` 페이지 예산, 진행률 백분율 및 재시도 가능/종료 상태 `BackupOutcome` 값을 모델링하며, `checkpoint_api/{autoconfig, progress, request}`는 `sqlite3_wal_autocheckpoint` 임계값과 잔여 WAL 백필 프레임을 추적합니다.
- **타입 지정 포인터 바인딩 및 세션 스트리밍(`bind_pointer`, `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`은 1 기반 태그 게이트 `sqlite3_bind_pointer` / `sqlite3_value_pointer` 격리를 강제합니다. `changegroup/{group, ingest, outcome}`은 스키마가 연결된 변경 집합 병합 입력과 결과를 추적하며, `changeset_iter/{op, iter_state, apply}`는 `INSERT`/`UPDATE`/`DELETE` 컬럼 테이블, `SQLITE_ROW`/`SQLITE_DONE` 반복자 상태, `FilterVerdict` 및 `ApplyFlags`를 모델링합니다.
- **사용자 함수, 콜레이션 및 실행 컨텍스트(`context_api`, `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`는 인자별 `AuxRegistry` 슬롯, `FnResult` 값 및 단발성 `sqlite3_aggregate_context` 크기 지정을 관리합니다. `create_collation/{spec, needed, outcome}`은 인코딩과 `sqlite3_collation_needed` 훅을 검증하며, `create_function/{kind, spec, outcome}`은 스칼라/집계/윈도우 콜백을 분류하고 `n_arg` 범위(`-1..=127`)를 검사합니다.
- **CTE, `sqlite3_exec` 및 VFS 파일 제어(`cte_api`, `exec`, `file_control`)** — `cte_api/{materialization, definition, clause}`는 `MATERIALIZED` / `NOT MATERIALIZED` 힌트, 명시적 컬럼 개수 및 중복 CTE 감지를 추적합니다. `exec/{callback, row, engine}`은 `CallbackDecision`, 타입 지정 `ExecRow` 컬럼 및 `ExecOutcome`을 모델링하며, `file_control/{opcode, request, result}`는 `SQLITE_FCNTL_*` 코드, 쓰기 가능 여부 및 `SQLITE_NOTFOUND` VFS 체인 연쇄 전달을 매핑합니다.

### C-API 수명 주기, FTS5, 쿼리 계획, 산술 및 무결성 서브시스템 {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

열일곱 개의 추가 순수 Verum 서브시스템이 C-API 파일 이름 및 수명 주기, 프리리스트 및 핫 저널 스토리지 검사, FTS5 확장/순위 지정 표면, SQL 플래너/인덱스/DDL 모델, 그리고 검사된 정수 오버플로 및 무결성 순회를 다룹니다.

- **파일 이름, 구문/할당기 수명 주기 및 런타임 초기화(`filename_api`, `finalize`, `free_api`, `get_table_api`, `initialize`)** — `filename_api/{filename, uri, engine}`은 `-journal`/`-wal`/`-mj` 사이드카를 파생하고 `sqlite3_uri_{parameter,boolean,int64,key}`를 구현합니다. `finalize/{action, outcome}`은 `finalize`/`reset`/`clear_bindings`와 고정(sticky) 최종 스텝 오류 축약을 모델링합니다. `free_api/{ptr, engine}`은 OOM 핸들 보존을 갖춘 `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` 추적을 제공합니다. `get_table_api/{matrix, engine}`은 `(nRow + 1) * nColumn` `ResultMatrix` 테이블을 구성하며, `initialize/{phase, engine}`은 멱등 `sqlite3_initialize` 서브시스템 기동을 구동합니다.
- **FTS5 가상 테이블 등록 및 BM25 순위 지정(`fts5_api`, `fts5_ranking_api`)** — `fts5_api/{api, registration}`은 `Fts5Api` `iVersion` 게이팅(v2 토크나이저는 `>= 3`)과 중복 검사 기반 토크나이저 및 보조 함수 레지스트리를 인코딩합니다. `fts5_ranking_api/{params, score}`는 `Bm25Params`(`k1=1.2`, `b=0.75`), 단조 `idf_rank`, 길이 정규화 `term_score` 및 반전된 SQLite `bm25()` 극성을 모델링합니다.
- **쿼리 계획, 조인, DDL 및 인덱스 메타데이터(`full_outer_join_api`, `generated_col_api`, `having_clause_api`, `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** — `full_outer_join_api/{join_kind, pair, plan}`은 `FULL OUTER JOIN`에 대해 `JsLeftThenRightFillup`을 선택하고 외부/CROSS 재정렬 게이트를 고정합니다. `generated_col_api/{storage, spec}`은 `VIRTUAL`과 디스크를 소비하는 `STORED` 생성 컬럼을 구분합니다. `having_clause_api/{reference, rule}`은 `GROUP BY` 및 집계 적법성을 강제합니다. `identifier_quote_api/{style, classify}`는 SQL-92, MSSQL 및 MySQL 식별자 구분자를 분류하며, `index_key_sort_api/{nulls_policy, key_column}`와 `index_variants/{kind, descriptor, estimator}`는 `NULLS FIRST`/`LAST` 해석, 인덱스 컬럼 커버리지 및 종류별 비용 조정을 모델링합니다.
- **프리리스트 기하 구조, 핫 저널 감지, 오버플로 산술 및 무결성 순회(`freelist_api`, `hot_journal_detector`, `integer_overflow_api`, `integrity_walker_api`)** — `freelist_api/{kind, trunk}`는 8바이트 헤더 / 4바이트 리프 슬롯 트렁크 용량을 계산합니다. `hot_journal_detector/{signal, verdict}`는 읽기/재생 전에 다섯 가지 저널 상태를 분류합니다. `integer_overflow_api/{policy, arithmetic}`은 `OpPromoteReal`/`OpWrap`/`OpError` 기본값을 `INT64_MIN`을 포함한 정밀 `Int64` 오버플로 프로브와 결합하며, `integrity_walker_api/{finding, walker}`는 구조적/논리적 발견 항목의 등급을 매기고 `PRAGMA integrity_check` 보고서 개수를 포매팅합니다.

### 인터럽트, I/O vtable, JSON1/JSONB, 키워드, 제한 및 할당기 서브시스템 {#interrupt-json-keyword-and-allocator-subsystems}

열여덟 개의 추가 순수 Verum 서브시스템이 협력적 취소, 구문 커서 및 VFS I/O vtable, JSON1/JSONB 명세 표면, SQLite 키워드 및 스키마 메타데이터, 런타임 제한, 수학 함수 레지스트리, 그리고 사용자 지정 할당기 / 오류 주입 훅을 다룹니다.

- **취소, I/O vtable, 구문 순회 및 저널 헤더(`interrupt`, `interrupt_deadline`, `io_methods`, `iter`, `journal_header_api`)** — `interrupt/{token, engine}`은 `ItArmed` → `ItFiring` → `ItServed` 취소 수명 주기와 VDBE 틱 주기를 구동합니다. `interrupt_deadline/{deadline, engine}`은 단발성 나노초 마감 기한을 추가합니다. `io_methods/{method_set, version}`은 v1/v2/v3 `sqlite3_io_methods` WAL 및 mmap 기능을 검증합니다. `iter/{outcome, cursor, collect}`는 `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` 결과를 종료 상태에 안전한 `StmtCursor`와 `collect_all` 루프로 감싸며, `journal_header_api/{constants, header}`는 28바이트 롤백 저널 매직, 2의 거듭제곱 페이지/섹터 크기 및 `0xFFFFFFFF` 사전 동기화 길이를 검증합니다.
- **JSON1 및 JSONB 명세 표면(`json1_fn_taxonomy`, `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** — `json1_fn_taxonomy/{kind, entry}`는 16개 JSON1 함수 전체와 항수 경계를 카탈로그화합니다. `json_each_api/{mode, row_shape}`는 `json_each`/`json_tree`의 8개 컬럼 출력을 모델링합니다. `json_path_api/{segment, path}`는 `$` 루트 전용 적격성과 구체 경로 대 와일드카드 경로 규칙을 강제합니다. `json_subtype/{tag, dispatch}`는 `'J'`(`0x4A`) 서브타입 전파를 관리하며, `jsonb_binary_format/{element, header}`는 13개 JSONB 요소 니블과 1바이트 인라인 또는 1/2/4/8바이트 확장 길이 헤더를 인코딩/디코딩합니다.
- **키워드, 스키마 메타데이터 및 수학 레지스트리(`keyword_api`, `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** — `keyword_api/{table, engine}`은 표준 SQLite 키워드 목록에 대해 `sqlite3_keyword_{count,name,check}`를 노출합니다. `keyword_conflict_table/{class_, entry}`는 문법 위치별로 완전 예약, 문맥 예약 및 폴백 키워드를 분류합니다. `master_btree_meta/{meta, row}`는 헤더 `MetaSlot` 인덱스(`0..7`, `15`)와 `sqlite_schema` 행 / 내부 자동 인덱스를 매핑하며, `math_fn_package/{kind, registry}`는 SQLite의 30개 내장 수학 함수를 7개 그룹에 걸쳐 등록합니다.
- **제한, lookaside, 사용자 지정 메모리 vtable 및 malloc 오류 주입(`limits_api`, `lookaside_allocator_api`, `mem_methods`, `malloc_fault_injection`)** — `limits_api/{category, budget}`는 `sqlite3_limit` 조회/하향/클램핑 시맨틱으로 12개 전체 `SQLITE_LIMIT_*` 하드 상한을 강제합니다. `lookaside_allocator_api/{config, stats}`는 120 KB lookaside 슬롯, 히트율 및 소진을 모델링합니다. `mem_methods/{vtable, stats, engine}`은 `sqlite3_mem_methods` 유효성과 8바이트 `default_roundup`을 검사하며, `malloc_fault_injection/{schedule, engine}`은 결정론적 `FsAfterNth`/`FsEveryNth`/`FsAlways` ENOMEM 스케줄을 구동합니다.

### VFS/mmap, 뮤텍스, 페이저/pcache, 플래너 힌트 및 prepare 서브시스템 {#vfs-mutex-pager-pcache-and-prepare-subsystems}

열여덟 개의 추가 순수 Verum 서브시스템이 인메모리/mmap VFS 정책, OS 및 뮤텍스 추상화, 페이저/pcache 상태 머신, SQL 플래너 장벽 및 접두사 최적화, PRAGMA 목록, 그리고 `sqlite3_prepare` / `open_v2` 연결 설정을 다룹니다.

- **VFS 메모리/mmap 정책, OS 초기화 및 `open_v2`(`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** — `memdb_vfs_api/{policy, uri}`는 최대 크기/불변 memdb 상한과 `:memory:` / `file:/memdb` URI를 추적합니다. `mmap_region_api/{policy, region}`은 `SQLITE_MAX_MMAP_SIZE` 상한과 영역 포함/중첩을 강제합니다. `os_init_api/{phase, engine}`은 `sqlite3_os_init` / `sqlite3_os_end`를 구동하며, `open_v2/{flags, target, result}`는 `SQLITE_OPEN_*` 플래그를 검증하고 대상 타입을 해석하여 결과를 감쌉니다.
- **뮤텍스 추상화 및 구문 레지스트리(`mutex`, `mutex_assertions`, `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`는 SQLite의 11개 `MutexClass` 코드, 고속/재귀 소유권 상태 및 `NoopMethods`/`TrackingMethods`를 구현합니다. `mutex_assertions/{mode, engine}`은 디버그 `sqlite3_mutex_held`/`notheld` 단언 대 릴리스 무연산(no-op)을 모델링합니다. `next_stmt/{stmt_list, engine}`은 활성 연결 구문을 순회합니다. `prepare/{flags, request, result}`는 `sqlite3_prepare[_v2|_v3]` 플래그와 결과를 캡처하며, `pragma_op_list/{category, names}`는 SQLite의 표준 PRAGMA 분류 체계를 인덱싱합니다.
- **페이저 상태 머신, 오버플로 페이지 및 전체 pcache 스택(`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`, `pcache_dirty_list`, `pcache_methods`)** — `pager_state_machine/{state, transition}`은 7개 페이저 상태 전체에서 잠금/쓰기 불변성을 검증합니다. `overflow_page_api/{layout, chain}`은 인라인 대 오버플로 페이로드 분할과 체인 개수를 계산합니다. `page_struct/{extra, page}`는 `PCACHE_HDRSZ` 정렬을 모델링합니다. `pcache_api/{page_slot, cache, engine}`은 LRU 고정, 더티 추적 및 절단을 구현합니다. `pcache_dirty_list/{state, list}`는 MRU/LRU 더티 축출을 관리하며, `pcache_methods/{flags, vtable, engine}`은 `sqlite3_pcache_methods2` 할당 요구를 게이팅합니다.
- **조인 순서 장벽, 부분 인덱스 및 LIKE/GLOB 접두사 최적화(`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** — `omit_join_ordering/{reason, lattice}`는 비트맵 격자에서 강성 장벽과 선호 조인 장벽을 결합합니다. `partial_index_api/{spec, applicability}`는 부분 인덱스 함의(`usable`/`unusable`/`inconclusive`)를 분류하며, `prefix_like_opt/{pattern, range}`는 와일드카드 없는 접두사를 추출하고 반개방 `[lo, hi)` 플래너 스캔 경계를 계산합니다.

### 사전 갱신, 포매팅/PRNG, 플래너 규칙, 결과/RETURNING, R-트리 및 세이브포인트 서브시스템 {#preupdate-planner-result-returning-and-savepoint-subsystems}

열여덟 개의 추가 순수 Verum 서브시스템이 사전 갱신(preupdate) 훅, SQLite `printf`/PRNG/난수, VM 진행률 콜백, 서브쿼리 플래너 변환, 세션 리베이스, 재귀 CTE, 메모리 해제, 함수 결과/`RETURNING` API, 행 값 및 rowid, R-트리 기하/인덱스 메타데이터, 그리고 세이브포인트 스택을 다룹니다.

- **사전 갱신 훅, 진행률 콜백, 전역 메모리 해제 및 리베이스(`preupdate_api`, `progress`, `release_memory_global`, `rebaser`)** — `preupdate_api/{context, value_view}`는 `INSERT`/`DELETE`/`UPDATE` rowid/컬럼 사전 갱신 컨텍스트와 `old`/`new` 값 뷰 접근 가드를 모델링합니다. `progress/{handler, tick, engine}`은 주기적인 VM 옵코드 진행률 콜백과 인터럽트 결정을 실행합니다. `release_memory_global/{request, engine}`은 `sqlite3_release_memory` 회수 가능 풀 회계를 구동하며, `rebaser/{config, handle, outcome}`은 세션 충돌 리베이스 구성, 핸들 및 결과를 관리합니다.
- **SQLite `printf`, ARC4 PRNG 및 난수 API(`printf_api`, `prng`, `randomness_api`)** — `printf_api/{conv, builder, engine}`은 유계 빌더와 회계를 갖추어 SQLite 변환 지정자(`%q`/`%Q`/`%w`/`%z`)를 처리합니다. `prng/{seed, arc4, engine}`은 결정론적 ARC4 키스트림 추출 및 `reset_prng`를 제공하며, `randomness_api/{request, engine}`은 `sqlite3_randomness`의 무연산, 재시드 및 채우기 전이를 추적합니다.
- **서브쿼리 플래너 변환 및 재귀 CTE 큐(`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`, `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}`는 `LIMIT`/윈도우/`DISTINCT` 장벽을 가로지르는 `WHERE` 푸시다운을 게이팅합니다. `query_flattening_rule/{rule, context}`은 SQLite의 21개 서브쿼리 평탄화 조건을 평가합니다. `query_invariant_hoist/{dependency, plan}`은 호이스팅을 위해 루프 불변 표현식과 휘발성 표현식을 분리하며, `recursive_cte_queue/{mode, queue}`는 BFS/DFS 작업 큐와 최대 깊이를 추적합니다.
- **함수 결과, `RETURNING`, 행 값 및 rowid(`result_api`, `returning_clause_api`, `row_value_api`, `rowid_api`)** — `result_api/{error, payload, engine}`은 `sqlite3_result_*` 페이로드, 서브타입 및 오류 초기화 덮어쓰기를 처리합니다. `returning_clause_api/{spec, row, engine}`은 `RETURNING` 프로젝션(`*`/컬럼/rowid/표현식)을 확장하고 방출된 행의 항수를 검증합니다. `row_value_api/{shape, compare}`는 튜플 항수 검사, NULL 안전 비교 및 3치 `Tri` 논리를 구현하며, `rowid_api/{kind, policy}`는 일반 테이블, `INTEGER PRIMARY KEY`, `AUTOINCREMENT` 및 `WITHOUT ROWID` 테이블과 할당 방식을 분류합니다.
- **R-트리 기하/인덱스 메타데이터 및 세이브포인트 스택(`rtree_geom`, `rtree_index_info`, `savepoint_ops_api`)** — `rtree_geom/{verdict, registration}`은 `outside`/`partial`/`inside` 서브트리 가지치기와 `(name, kind)` 중복 제거 기하 콜백 레지스트리를 인코딩합니다. `rtree_index_info/{bbox, node}`는 N차원 경계 상자 교차/범위 및 페이지 팬아웃 임계값을 계산하며, `savepoint_ops_api/{op, stack}`은 중첩된 세이브포인트 스택에서 `BEGIN`, `ROLLBACK TO` 및 `RELEASE` 되감기를 적용합니다.

### Scanstatus, 스키마/세션, 종료, 스냅샷, 정렬기/힙 및 구문 서브시스템 {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

열여덟 개의 추가 순수 Verum 서브시스템이 `scanstatus_v2` 프로파일링, 스키마 마이그레이션 및 헤더 버전 카운터, 세션 첨부 및 섀도 가상 테이블 명명, 질서 있는 엔진 종료 및 슬립 클램핑, WAL 스냅샷 및 격리 수준, 소프트 힙 압력 및 외부 정렬, SQLAR 아카이브, 집계/구문 인트로스펙션, 파라미터 매핑, 문자열 매칭, 그리고 서브저널 레코드를 다룹니다.

- **Scanstatus 프로파일링, 스키마 마이그레이션 및 헤더 버전 카운터(`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** — `scanstatus_v2/{flags, fetch, reset}`은 `SQLITE_SCANSTAT_*` 필드, 복합 패치 요청, 값 형태 검사 및 카운터 초기화를 모델링합니다. `schema_migration_state/{phase, session}`은 7단계 스키마 재구축, 쓰기 잠금 단계 및 행/인덱스 진행률을 추적하며, `schema_version_api/{counters, engine}`은 `schema_version`, `user_version`, `application_id` 매직 넘버 및 읽기 전용/쓰기 가능 가드를 관리합니다.
- **세션 핸들, 첨부 규칙 및 가상 테이블 섀도 메타데이터(`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** — `session_api/{handle, op, outcome}`은 테이블 첨부, 12개 세션 API 연산 및 정규화된 결과를 구동합니다. `session_attach_api/{mode, session}`은 명시적/전체/필터 첨부를 강제하고 가상 테이블과 WITHOUT ROWID 테이블을 건너뛰며, `shadow_vtab_meta_api/{fts5_family, rtree_family}`는 FTS5 및 R-트리 섀도 테이블 접미사와 생성 규칙을 열거합니다.
- **질서 있는 종료, 슬립 클램핑 및 WAL 스냅샷/격리 API(`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** — `shutdown/{subsystem, phase, engine}`은 배출/닫기 미세 단계를 거쳐 5개 서브시스템을 초기화의 역순으로 해제합니다. `sleep_api/{request, engine}`은 무연산 요청과 최소 입도 하한 클램핑을 처리합니다. `snapshot_api/{handle, op, result}`는 WAL 워터마크를 정렬하고 `sqlite3_snapshot_*` 연산을 정규화하며, `snapshot_isolation_api/{handle, level}`은 `READ COMMITTED`, `REPEATABLE READ` 및 `SERIALIZABLE` 읽기 이상 현상과 스냅샷 식별자를 분류합니다.
- **소프트 힙 압력, 외부 PMA 정렬, SQLAR 아카이브 및 서브저널(`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** — `soft_heap/{limit, pressure, engine}`은 최고치 사용량, 압력 콜백 및 회수/하드 한도 허용을 추적합니다. `sorter_api/{state, pma, engine}`은 자동 스필 PMA 런과 병합 배출을 관리합니다. `sqlar_api/{compress, entry}`는 압축 임계값과 파일/디렉터리 아카이브 비율을 결정하며, `subjournal_api/{mark, record}`는 세이브포인트 롤백 횟수, 절단 표시 및 디스크상 서브저널 레코드 오프셋을 계산합니다.
- **집계 콜백, 구문 인트로스펙션, 파라미터 슬롯 및 문자열 매칭(`stmt_aggregate_api`, `stmt_introspect`, `stmt_param_mapping`, `strcmp_api`)** — `stmt_aggregate_api/{callback, lifecycle}`은 일반 대 윈도우 `xStep`/`xFinal`/`xValue`/`xInverse` 콜백 및 활성 윈도우 행을 추적합니다. `stmt_introspect/{counter, flags, sql_view}`는 `SQLITE_STMTSTATUS_*` 카운터, `busy`/`readonly`/`explain` 플래그 및 원본/확장/정규화 SQL 뷰를 노출합니다. `stmt_param_mapping/{form, mapping}`은 `?`/`?NNN`/`:name`/`@name`/`$name` 플레이스홀더를 1기반 슬롯에 매핑하며, `strcmp_api/{compare, glob, like}`는 반복형 `stricmp`/`strnicmp`, `strglob` 및 이스케이프 처리된 `strlike` 매칭을 제공합니다.

### 서브프로그램, 테스트 하네스, 트레이싱, 트리거, 2PC 및 언락 알림 서브시스템 {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

열여덟 개의 추가 순수 Verum 서브시스템이 VDBE 서브프로그램, 테이블 리플렉션, 임시/데이터 디렉터리 슬롯, 테스트 제어 옵코드, 통합 테스트 하네스, 스레드 안전 모드 하향 전환 규칙, SQL/FTS5 토큰화, 트레이스 v1/v2 콜백, 트리거 명세, 2단계 커밋, 트랜잭션 롤백 연산, 고유성/외래 키 제약, Unix VFS 잠금 스타일, 언락 알림 교착 상태 탐지 및 `UPDATE ... FROM` 검증을 다룹니다.

- **VDBE 서브프로그램, 테이블 리플렉션, 임시 경로 및 스레드 안전성(`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** — `subprograms/{program, recursion, registry}`는 트리거/CTE 서브프로그램, 유계 `RecursionGuard` 순환 탐지 및 `DROP TABLE` 무효화를 추적합니다. `table_metadata/{column_info, query}`는 자동 증가 일관성을 검사하고 SQLite 타입 친화도를 유도합니다. `temp_path/{slot, engine}`은 임시/데이터 슬롯에 대해 `sqlite3_initialize` 이후 동결을 강제하며, `threadsafe/{mode, engine}`은 SQLite의 하향 전환 전용 스레딩 모델을 강제합니다.
- **테스트 제어 옵코드, 통합 테스트 하네스 및 토크나이저(`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** — `test_control/{opcode, engine}`은 운영 안전성 기준으로 29개 `SQLITE_TESTCTRL_*` 옵코드를 분류합니다. `testing/{coverage, differential, dst, fuzz, test_vectors}`는 단계별 커버리지 할당량, 행 집합/오류 차분 비교기, 결정적 시계/스케줄러/원장, `PropertyMutator` 퍼저 및 바이트 벡터를 통합합니다. `token_kind_api/{kind, properties}`는 13개 SQL 렉서 토큰 클래스와 바이트 범위를 분류하며, `tokenizer_interface_api/{method, token}`은 FTS5 `xTokenize` 모드와 동일 위치(colocated) 토큰 스트림을 모델링합니다.
- **트레이싱 v1/v2 표면(`trace`, `trace_v1_legacy`, `trace_v2_api`)** — `trace/{event, payload, handler}`는 `TraceMask` 비트셋, 타입 지정 구문/프로파일/행/종료 페이로드 및 `TraceHandler` 옵저버를 조합합니다. `trace_v1_legacy/{kind, engine}`는 폐기된 `sqlite3_trace` / `sqlite3_profile` 훅을 유지하며, `trace_v2_api/{mask, callback, engine}`는 `sqlite3_trace_v2` 활성화/비활성화 전이와 전달 대 폐기 이벤트 카운터를 추적합니다.
- **트리거, 2PC, 롤백 연산 및 고유성/외래 키 제약(`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`, `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`은 뷰 대 테이블의 `BEFORE`/`AFTER`/`INSTEAD OF` 제약과 `OLD`/`NEW` 가시성을 모델링합니다. `two_phase_commit_api/{phase, coordinator}`는 다중 DB 마스터/서브저널 커밋 및 충돌 복구 단계를 구동합니다. `txn_rollback_ops/{mode, op, outcome}`는 `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` 잠금과 트랜잭션 결과를 인코딩하며, `unique_constraint_api/{kind, fk_action, constraint}`는 `PRIMARY KEY`/`UNIQUE` 시맨틱, 5가지 참조 동작 및 복합 외래 키 항수 검사를 포착합니다.
- **Unix VFS 잠금 스타일, 언락 알림 교착 상태 검사 및 `UPDATE ... FROM`(`unix_vfs_lock_style`, `unlock_notify`, `update_from_api`)** — `unix_vfs_lock_style/{style, decision}`은 파일 시스템 기능과 `unix-none` 재정의로부터 `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` 잠금을 해석합니다. `unlock_notify/{request, engine}`은 대기 그래프(waits-for graph)를 추적하고 자체/이행적 순환을 `SQLITE_LOCKED`(`6`)으로 거부하며 차단 해제 시 대기자를 배출합니다. `update_from_api/{source, spec}`는 소스 종류를 검사하고 자기 조인 대상 업데이트를 거부합니다.

### Upsert, 값/VDBE 모델, 불변량, VFS/가상 테이블, WAL2/체크포인트 및 WHERE/윈도우 서브시스템 {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

스물세 개의 추가 순수 Verum 서브시스템이 UPSERT, UTF-16, VACUUM INTO, `sqlite3_value` 및 레지스터 모델, 순수 구조 불변량, 버전/VFS/SHM API, 뷰/가상 테이블 메타데이터, WAL2/WAL 프레임/체크포인트 계획, WHERE 비용 모델링, Win32 VFS 경로, 윈도우 파티션 및 `xFilter` argv 프레임 전반에 걸쳐 `u..z` 카탈로그 표면을 완성합니다.

- **UPSERT, UTF-16, `VACUUM INTO` 및 `sqlite3_value` / VDBE 레지스터 모델(`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`, `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`는 `ON CONFLICT` 대상과 동작을 모델링합니다. `utf16_codec/{byte_order, codec}`는 LE/BE `u16` 단위를 인코딩/디코딩하고 쌍을 스왑합니다. `vacuum_into_api/{mode, spec}`는 독점 제자리 재구축과 동시 `VACUUM INTO`를 구분합니다. `value_api/{datatype, value, engine}` 및 `value_dup_api/{handle, registry}`는 `sqlite3_value_*` 접근자와 이중 해제에 안전한 복제를 노출하며, `vdbe_register_model/{kind, flags, cell}`은 상호 배타적 `MEM_*` 버퍼 소유권 비트를 강제합니다.
- **구조 불변량 및 버전/VFS/SHM 레지스트리(`verify`, `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** — `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`는 B-트리 정렬/채움, 파일 헤더 유효성, 조인/집계 경계, VDBE 태그 격자 및 WAL 복구 불변량을 고정합니다. `version_api/{identity, compile_option, engine}`은 `sqlite3_libversion`과 대소문자를 구분하지 않는 `SQLITE_*` 컴파일 옵션을 제공합니다. `vfs_api/{entry, registry}`는 VFS 등록과 기본 승격을 관리합니다. `vfs_xshm_methods/{method, lock_op}`는 8슬롯 `SQLITE_SHM_*` 잠금 범위를 검증하며, `win32_vfs_paths/{kind, prefix}`는 Win32 `MAX_PATH` 긴 경로(`\\?\` / `\\?\UNC\`) 접두사 처리를 담당합니다.
- **뷰 변형 및 가상 테이블 메타데이터/디스패치(`view_variants_api`, `virtual_column_api`, `vtab_collation`, `vtab_in`, `vtab_module`, `xfilter_argv_api`)** — `view_variants_api/{scope, spec}`는 `main`/`temp`/첨부 뷰 범위를 추적합니다. `virtual_column_api/{kind, spec}`는 일반, `HIDDEN`, `VIRTUAL`/`STORED` 생성 열을 구분합니다. `vtab_collation/{lookup, engine}`은 `BINARY` 폴백을 포함해 제약별 콜레이션을 해석합니다. `vtab_in/{mode, registry}`는 `sqlite3_vtab_in` 조회/커밋/복원 상태를 추적합니다. `vtab_module/{method_set, version}`은 필수 가상 테이블 슬롯과 `iVersion` 1–4 일관성을 검증하며, `xfilter_argv_api/{slot, frame}`은 `LIMIT`/`OFFSET` 푸시다운 프레임을 검사합니다.
- **WAL2 이중 슬롯 모드, WAL 프레임 레이아웃 및 체크포인트 계획(`wal2_mode_api`, `wal_frame_layout`, `walblock`)** — `wal2_mode_api/{slot, engine}`은 단일 라이터 `wal-0`/`wal-1` 순환과 체크포인트 배출을 조율합니다. `wal_frame_layout/{constants, file_header, frame_header}`는 32바이트 파일 헤더, 24바이트 프레임 헤더, 매직, 페이지 크기 및 솔트를 검증하며, `walblock/{mode, result, engine}`은 `PASSIVE`, `FULL`, `RESTART`, `TRUNCATE` 체크포인트의 단계별 계획을 구성합니다.
- **WHERE 플래너 항, log-est 비용 모델링 및 윈도우 파티션(`where_clause_term_api`, `where_loop_cost_model`, `window_partition_api`)** — `where_clause_term_api/{operator, term, clause}`는 인덱스 활용 가능(sargable) 항, 커서 범위 및 조인 등식을 분류합니다. `where_loop_cost_model/{logest, loop_}`는 고정 소수점 로그 추정 비용과 루프 지배 관계를 계산하며, `window_partition_api/{boundary, runner}`는 파티션 경계를 탐지하고 파티션별 행 수를 추적합니다.

### 친화도, 바인딩, 비트벡터, B-트리 셀, 변경 집합, 체크포인트, 콜레이션 및 커밋 서브시스템 {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

`a..c` 카탈로그 하위의 스물두 개의 추가 순수 Verum 서브시스템이 SQLite 타입 친화도, `ALTER TABLE` 제한, `ATTACH`/`DETACH` 및 권한 부여(authorizer) 훅, 파라미터/블롭/텍스트/제로블롭 바인딩, 페이저 비트벡터 및 B-트리 셀 헤더, 변경 집합 적용 정책 및 연산 코드, 체크포인트 프레임 범위, 파일 체크섬, 클라이언트 데이터 슬롯, 콜레이션, 컬럼 출처/UTF-16 접근자, 2단계 커밋 알림, 컴파일 옵션 카탈로그 및 `CREATE TABLE` 컬럼 추론을 다룹니다.

- **친화도, 스키마 변경, `ATTACH`/`DETACH` 및 권한 부여 훅(`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`, `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}`는 SQLite §3.1 대소문자 비구분 친화도 규칙, STRICT 호환성 및 강제 변환 우선순위를 구현합니다. `alter_table_api/restriction`은 `ADD COLUMN` 및 `DROP COLUMN` 스키마 거부를 분류합니다. `attach_detach_api/{directive, engine}`은 예약된 `main`/`temp` 별칭, 연결 상한 및 대소문자 비구분 조회를 강제하며, `authorizer_api/{decision, engine}`은 `SQLITE_OK`/`DENY`/`IGNORE` prepare 차단 판정 및 슬롯 상태를 모델링합니다.
- **파라미터, 블롭, 텍스트 및 제로블롭 바인딩(`bind_blob_v2`, `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** — `bind_blob_v2/{spec, engine}`은 32비트 v1(`INT32_MAX`) 및 64비트 v2 블롭 크기를 검증하고 위반을 `SQLITE_RANGE`/`MISUSE`/`TOOBIG`으로 매핑합니다. `bind_parameter_api/{descriptor, table}`은 `?`/`?NNN`/`:name`/`@name`/`$name` 파라미터를 1기반 슬롯에 매핑합니다. `bind_text_v2/{spec, engine}`은 UTF-16 바인딩에 대해 짝수 바이트 수를 강제하며, `bind_zeroblob/{spec, engine}`은 음수 v1 크기를 길이 0 블롭으로 클램핑하고 v2 바인딩에 연결 `LimitBudget` 경계를 적용합니다.
- **비트벡터 및 B-트리 셀 파싱(`bitvec_api`, `bitvec_test_api`, `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}`은 512바이트(4096비트) 리프, 125개 항목 해시 노드 및 126개 요소의 내부 노드 승격을 모델링합니다. `bitvec_test_api/{bitvec, harness}`는 중복/미스 카운터와 함께 바이트 올림 `PagerBitmap` 설정/해제/재설정 스케줄을 구동하며, `btree_cell_parse_api/{cell_kind, parsed}`는 페이지 타입 바이트(`0x0D`/`0x05`/`0x0A`/`0x02`), 오버플로 체인 및 구조 불변량을 검증합니다.
- **변경 집합 정책/연산 코드, 체크포인트, 체크섬 및 클라이언트 데이터(`changeset_apply_policy`, `changeset_op_codes`, `checkpoint_frame_range`, `cksm_file`, `client_data`)** — `changeset_apply_policy/{flags, policy}`는 `SQLITE_CHANGESETAPPLY_*` 비트와 충돌별 결과를 추적합니다. `changeset_op_codes/{conflict, row_op}`는 충돌 원인(1–5), 처리 방식(`OMIT`/`REPLACE`/`ABORT`) 및 행 연산(`INSERT`/`UPDATE`/`DELETE`)을 매핑합니다. `checkpoint_frame_range/{range, session}`은 복사/동기화/절단/완료 단계를 거쳐 양 끝 포함 1기반 프레임 범위를 배출합니다. `cksm_file/{status, engine}`은 `SQLITE_FCNTL_CKSM_FILE` 예약 바이트 및 손상 검증 패스를 구동하며, `client_data/registry`는 해제 소멸자와 함께 연결별 명명된 핸들 슬롯을 저장합니다.
- **콜레이션, 컬럼 메타데이터/UTF-16, 2단계 커밋, 컴파일 옵션 및 `CREATE TABLE` 기본 컬럼(`collation_policy_api`, `column_origin`, `column_text16`, `commit_phasetwo`, `compile_option_detail`, `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`는 `BINARY`, ASCII 폴딩 기반 `NOCASE` 및 후행 공백을 제거하는 `RTRIM`을 구현합니다. `column_origin/{info, engine}` 및 `column_text16/{view, engine}`은 컬럼 출처 메타데이터와 UTF-16 바이트/코드 단위 접근자를 노출합니다. `commit_phasetwo/{phase, engine}`은 `SQLITE_FCNTL_COMMIT_PHASETWO`(`22`) 상태 전이를 추적합니다. `compile_option_detail/{category, flags}`는 잘 알려진 `SQLITE_*` 빌드 플래그를 대소문자 비구분으로 인덱싱하며, `create_table_default_cols/{implicit, infer}`는 `rowid`/`_rowid_`/`oid` 별칭 및 `CREATE TABLE ... AS SELECT`의 `_N` 충돌 해소를 처리합니다.

### 교차 DB 참조, CSV/dbpage/declare 가상 테이블, DB 핸들, DQS, EQP/EXPLAIN, 표현식 플래너 및 확장 코드 서브시스템 {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

스물한 개의 추가 순수 Verum 서브시스템이 교차 데이터베이스 스키마 해석, CSV/`sqlite_dbpage`/가상 테이블 선언, 커서 힌트, 파일 객체 및 DB 핸들 메타데이터, 룩어사이드 메모리 해제, 기본값, 지연 외래 키, 바인딩 소멸자, 큰따옴표 문자열, 모듈 제거 계획, `EXPLAIN`/`EXPLAIN QUERY PLAN` 포매팅, 실행 행 콜백, 표현식 상수 폴딩/비상관화/인덱싱/우선순위 및 확장 결과 코드 투영 전반에 걸쳐 다중 파일 `c..e` 카탈로그를 완성합니다.

- **교차 DB 참조, 커서 힌트, DB 핸들, 파일 객체 및 메모리 해제(`cross_db_ref_api`, `cursor_hint_codes`, `database_file_object`, `db_handle`, `db_release_memory_api`)** — `cross_db_ref_api/{reference, resolver}`는 한정 및 비한정 테이블을 `main → temp → attached` 순서로 해석합니다. `cursor_hint_codes/{flag, hint}`는 `BTREE_*` 탐색/대량 로드 비트와 범위/플래그 힌트를 인코딩합니다. `database_file_object/{handle, registry}` 및 `db_handle/{handle, engine}`은 스키마-파일 매핑과 `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` 접근자를 노출하며, `db_release_memory_api/{lookaside, engine}`은 해제 가능한 페이지 캐시 바이트와 함께 고정 크기 룩어사이드 슬랩을 배출합니다.
- **가상 테이블 옵션/가드/선언 및 모듈 제거 계획(`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`, `drop_modules`)** — `csv_vtab_api/{options, schema}`는 CSV 구분자/인용 옵션 및 `CREATE TABLE x(c0 TEXT, ...)` 추론을 모델링합니다. `dbpage_vtab_api/{row, write_guard}`는 읽기 전용, 1페이지 `writable_schema` 및 활성 트랜잭션 쓰기 가드를 강제합니다. `declare_vtab_api/{declaration, engine}`은 `CREATE` 가상 테이블 선언을 검증하며, `drop_modules/{keep_list, plan}`은 `recommended_safe_keep`을 기준으로 등록된 모듈을 유지 집합과 제거 집합으로 분할합니다.
- **기본값, 지연 외래 키, 소멸자 및 큰따옴표 문자열(`default_value_api`, `deferred_fk_api`, `destructor_api`, `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`은 `CURRENT_*` 런타임 상수, 리터럴 및 `ADD COLUMN`에서 허용되지 않는 표현식을 구분합니다. `deferred_fk_api/{constraint_mode, violation_set}`은 구문 시점 대 커밋 시점 외래 키 적용과 미해결 위반 횟수를 추적합니다. `destructor_api/{kind, engine}`은 `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` 포인터와 호출 횟수 집계를 모델링하며, `double_quoted_string_api/{context, resolver}`는 `PRAGMA`에서 레거시 DQS를 거부하면서 방어적/레거시 DQS 폴백 규칙을 강제합니다.
- **쿼리 플랜/옵코드 출력, 실행 콜백 및 확장 결과 코드(`eqp_node_emitter`, `exec_row_callback`, `explain_opcode_dump`, `extended_codes`)** — `eqp_node_emitter/{node, render}`는 순환 안전한 `EXPLAIN QUERY PLAN` 노드 깊이를 추적하고 `|--`로 들여쓴 트리를 렌더링합니다. `exec_row_callback/{row, verdict}`는 콜백 행 항수를 검사하고 0이 아닌 반환값을 `SQLITE_ABORT`(`4`)로 매핑합니다. `explain_opcode_dump/{row, formatter}`는 8열 파이프 구분 `EXPLAIN` 행을 포매팅하며, `extended_codes/{state, engine}`은 확장 오류 코드를 투영하거나 비활성화 시 기본 8비트 코드로 마스킹합니다.
- **표현식 상수 폴딩, 비상관화, 표현식 인덱스 및 연산자 우선순위(`expr_const_folding`, `expr_decorrelation`, `expr_index_api`, `expr_precedence_api`)** — `expr_const_folding/{level, classify}`는 4계층 상수 폴딩 만남 격자와 행 루프 호이스팅 적격성을 평가합니다. `expr_decorrelation/{position, eligibility}`는 세미 조인, 안티 세미 조인, 스칼라 및 `FROM` 서브쿼리 비상관화 판정을 분류합니다. `expr_index_api/{expr_key, spec}`는 일반, 혼합, 순수 표현식 인덱스를 구분하며, `expr_precedence_api/{op, level}`은 11개 우선순위 단계와 좌/우/비결합성에 걸쳐 SQLite의 32개 표현식 연산자를 인코딩합니다.

### VFS 플래그 및 `a..c` 단일 파일 카탈로그 {#vfs-flags-and-a-c-catalogue-subsystems}

다섯 개의 L0 VFS 플래그 카탈로그와 서른네 개의 `a..c` 단일 파일 카탈로그가 SQLite의 C-API 비트마스크, PRAGMA 게이트, B-트리 균형/탐색 규칙, 파라미터/컬럼 접근자 및 SQL 표현식 평가기 전반으로 인터프리터 적합성 커버리지를 확장합니다.

- **L0 VFS 플래그 카탈로그(`access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags`)** — `SQLITE_ACCESS_*`, `SQLITE_IOCAP_*` 원자적 쓰기 크기 등급, §7.4 `SQLITE_LOCK_*` 업그레이드 전이, 8슬롯 `SQLITE_SHM_*` / 32 KiB 영역 반올림 및 `SQLITE_SYNC_*` 비트마스크를 인코딩합니다.
- **집계, 바인딩, 백업, 자동 증가 및 블룸 카탈로그(`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`, `autoincrement_register_api/register_`, `backup_attach_api/init_spec`, `bind_clear_api/engine`, `bind_parameter_count_api/count`, `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`, `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`, `clear_bindings_api/clear`)** — 집계 슬롯 할당, 윈도우 함수 `xStep`/`xFinal`/`xValue`/`xInverse` 디스패치, 단조 `AUTOINCREMENT` 상한, 백업 초기화 핸들 검사, 파라미터 개수/인덱스/이름/초기화/포인터 소멸자 규칙 및 블룸 필터 FPR 휴리스틱을 고정합니다.
- **B-트리 균형/탐색, 비지 백오프 및 `carray()` 가상 테이블(`btree_balance_invariant/invariant_`, `btree_balance_strategy/strategy`, `btree_seek_op_codes/op`, `busy_retry_policy/schedule`, `carray_vtab_api/vtab`)** — 7가지 B-트리 불변량, `balance_quick`/`deeper`/`nonroot` 전략 선택, `EQ`/`GE`/`LE`/`GT`/`LT` 탐색 반전, 12단계 기본 비지 핸들러 스케줄 및 `carray()` 요소 타입과 필터 검사를 수행합니다.
- **PRAGMA 게이트 및 크기 설정(`application_id_pragma/field`, `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`, `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`, `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — 오프셋 68 빅엔디안 `application_id` ASCII 매직, 빈 DB `auto_vacuum`, 플래너 `automatic_index` 경고, 페이지/KiB `cache_size` 계산, ASCII `LIKE` 대소문자 폴딩, `cell_size_check` `SQLITE_CORRUPT`(`11`) 및 `compile_options` 가용성 해석을 다룹니다.
- **SQL 표현식, 컬럼 접근자, 복합 SELECT 및 충돌 동작(`between_op_api/rewrite`, `case_when_api/shape`, `char_fn_api/fn_`, `check_tri_valued_api/verdict`, `column_count_api/count`, `column_decltype_api/decltype`, `column_origin_name_api/trace`, `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`, `conflict_clause_api/action`)** — 3치 `BETWEEN`/`CHECK`(`275`), `CASE` 널 허용성, `char`/`unicode`/`hex`/`unhex` 항수, 컬럼 개수/선언 타입/출처/타입 강제 변환, `UNION`/`INTERSECT`/`EXCEPT` 체이닝, `concat_ws` NULL 건너뛰기 및 `ON CONFLICT`(`ROLLBACK`..`REPLACE`) 코드를 다룹니다.

### `d..j` 단일 파일 카탈로그 {#d-j-single-file-catalogue-subsystems}

마흔 개의 `d..j` 단일 파일 카탈로그가 연결 인트로스펙션, PRAGMA 및 저널 모드 상태 머신, DDL/외래 키 검증, 플래너 표현식/힌트 규칙 및 SQL/FTS5/JSON1 내장 함수 전반으로 인터프리터 적합성 커버리지를 확장합니다.

- **연결 인트로스펙션, 오류 및 메모리 해제(`data_count_api/probe`, `db_cacheflush_api/flush`, `db_filename_api/lookup`, `db_readonly_api/check`, `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`, `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`, `expanded_sql_api/forms`)** — `sqlite3_data_count` 단계, 더티 페이지 `cacheflush`, 스키마 파일명 및 읽기 전용 사유, 연결별 캐시 해제 임계값, `dbpage` 쓰기 가드, 13개 `SQLITE_DBSTATUS_*` 옵코드, SQL 오류 바이트 오프셋과 기본/확장 `errstr` 조회, 그리고 `sql`/`expanded_sql`/`normalized_sql` 포인터 수명을 고정합니다.
- **PRAGMA 게이트, 저널 모드 및 증분 배큠(`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`, `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`, `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`, `journal_mode_transition/action`, `journal_size_limit_api/limit`)** — 외부 커밋 감지, `foreign_keys` 및 트랜잭션 범위 `defer_foreign_keys` 게이팅, 프리리스트 단편화 권고, `incremental_vacuum(N)` 단계 클램핑, 6가지 `journal_mode` 프로필, WAL/롤백 배타적 잠금 전이 계획 및 커밋 후 `journal_size_limit` 절단을 다룹니다.
- **DDL/DML, 외래 키, 뷰 및 충돌 동사(`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`, `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`, `insert_on_conflict_api/verb`)** — 오버플로 포화 처리가 적용된 `(N, M)` 선언 타입 파싱, `sqlite3_drop_modules` 유지 집합 분할, `DROP VIEW [IF EXISTS]` 검사, 7단계 트리거/외래 키 쓰기 순서, `PRAGMA foreign_key_check` 행 및 `INSERT OR` 충돌 동사(`1..5`)를 테스트합니다.
- **표현식, 플래너 힌트, 리터럴 및 식별자 해싱(`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`, `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`, `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`, `index_scan_hint_api/flag`)** — 날짜/시간 단위 및 수정자, §4.2 표현식 친화도 및 `COLLATE` 전달 우선순위, `IN` 서브쿼리 구체화 전략, REAL 대 INTEGER 저장소 클래스 가드, ASCII 대소문자 비구분 `HashTable`, `INDEXED BY`/`NOT INDEXED` 힌트 및 스캔 힌트 비트마스크를 검증합니다.
- **SQL 함수, JSON 집계, FTS5 및 가상 테이블(`format_fn/spec_`, `fts5_auxiliary_api/method`, `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`, `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`, `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — `printf`/`format` `%q`/`%Q` 지정자, 13개 FTS5 보조 콜백 및 `offsets()` 적중 렌더링, `generate_series` 기본값과 방향, `LIKE`/`GLOB` 인덱스 범위 축약, 3치 `iif()` 및 `'J'` 서브타입(`0x4A`) `json_group_array`/`json_group_object` 누적기를 다룹니다.

### `j..r` 단일 파일 카탈로그 {#j-r-single-file-catalogue-subsystems}

마흔 개의 `j..r` 단일 파일 카탈로그가 JSON1 병합/순회기 시맨틱, SQL NULL/수치/정렬 규칙, PRAGMA 내구성 및 격리 토글, 페이저/캐시/mmap 예산, 그리고 열기/준비/읽기 전용 C-API 계약 전반으로 인터프리터 적합성 커버리지를 확장합니다.

- **JSON1, 키워드, SQL 연산자 및 NULL/수치 헬퍼(`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`, `keyword_check_api/table`, `like_escape_clause_api/clause`, `limit_clause_validator/clause`, `null_op_api/ops`, `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`, `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)** — RFC 7396 병합 패치 판정, `json_each`/`json_tree` 8컬럼 순회기, 147개 SQLite 키워드와 인용 권고, `LIKE ESCAPE` 검증, `LIMIT`/`OFFSET` 오버플로 가드, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL` 평가, NUMERIC 친화도 강제 변환 및 10진수/`0x`/`0b`/과학적 표기 리터럴 파싱을 다룹니다.
- **콜레이션, 정렬, 바이트 길이 및 PRNG 내장 함수(`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`, `octet_length_fn/fn_`, `order_by_term_api/term`, `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — ASCII `NOCASE` 바이트 폴딩 대 ICU 로캘 정책, `octet_length()` 직렬 타입 너비(`Int64.MIN` 8바이트 경계 포함), `ORDER BY` `NULLS FIRST`/`LAST` 및 컬럼 인덱스 검사, `sqlite3_randomness` 시드/재시드 임계값 및 `random()`/`randomblob(n)` 클램핑을 검증합니다.
- **PRAGMA 게이트, 토글 및 내구성 정책(`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`, `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`, `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`, `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`, `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — `legacy_alter_table` 재작성, 스키마 포맷 버전 `1..4`, `locking_mode` SHM 없는 WAL 및 지연 전환, `analysis_limit` 샘플 상한, 트랜잭션 경계로 지연되는 `foreign_keys` 전환, `optimize` 비트마스크, `query_only` `SQLITE_READONLY`(`8`) 게이트, `synchronous` `OFF`..`EXTRA` 내구성 등급 및 `read_uncommitted` 공유 캐시/WAL 규칙을 테스트합니다.
- **메모리, 페이지 캐시, mmap, 백업 속도 제어 및 라이트백(`lookaside_two_size_api/pool`, `mmap_size_pragma/size`, `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`, `page_count_pragma/reading`, `page_write_back_budget_api/budget`, `pragma_mmap_size_api/setting`)** — 소형/대형 분할 룩어사이드 라우팅, `mmap_size` 페이지 크기 반올림 및 상한, `sqlite3_backup_step` 속도 제어 및 ETA 계산, `-2000` KiB `cache_size` 페이지 수, 2의 거듭제곱 `page_count` 검증(`512..65536`) 및 토큰 버킷 라이트백 예산을 고정합니다.
- **열기/준비 플래그, 뮤텍스, 진행률 틱 및 읽기 전용 모드(`mutex_class_api/classes`, `open_v2_flags_api/flags`, `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`, `progress_handler_api/handler`, `readonly_db_detect/reason`, `readonly_shm_mode_api/mode`)** — 14개 `SQLITE_MUTEX_*` 클래스, 11개 `SQLITE_OPEN_*` 플래그 및 모드 충돌 검사, 주석/공백 SQL 꼬리 순회, `SQLITE_PREPARE_*` 고정 플래그, `sqlite3_progress_handler` 틱(`SQLITE_INTERRUPT = 9`), 7개 `SQLITE_READONLY_*` 확장 코드 및 읽기 전용 `-shm` 폴백 해석을 다룹니다.

### `r..z` 단일 파일 카탈로그 {#r-z-single-file-catalogue-subsystems}

마지막 예순네 개의 `r..z` 단일 파일 카탈로그가 `core.database.sqlite.native` 카탈로그 표면 전체에 걸친 인터프리터 적합성 커버리지를 완성합니다.

- **트리거, PRAGMA, 내구성 및 임시/WAL 설정(`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`, `secure_delete_api/mode`, `secure_delete_pragma/gate`, `synchronous_pragma/level`, `temp_store_policy/store`, `temp_store_pragma/store`, `trigger_recursion_limit/gate`, `user_version_pragma/field`, `vacuum_truncate_api/plan`, `wal_autocheckpoint_pragma/setting`)** — 재귀 트리거 깊이 제한(`SQLITE_TOOBIG = 18`), `u32` 스키마 쿠키 무효화, `secure_delete` `OFF`/`ON`/`FAST`(`3.31.0`), `synchronous` WAL/롤백 위험, `temp_store` 백킹 해석, 오프셋 60 `user_version` 마이그레이션, `VACUUM` 절단 절감량 및 1000프레임 `wal_autocheckpoint` 재설정을 고정합니다.
- **구문 수명 주기, scanstatus, 텔레메트리 및 트랜잭션 상태(`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`, `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`, `stmt_status_op_codes/op`, `system_errno_api/probe`, `total_changes64_api/counters`, `trace_v2_payload_api/payload`, `txn_state_api/state`, `update_hook_payload/event`)** — 8개 `SQLITE_SCANSTAT_*` 및 9개 `SQLITE_STMTSTATUS_*` 옵코드, 구문 사용 중/만료/EXPLAIN/읽기 전용 프로브, POSIX 및 Windows errno 분류기, 32비트 포화 처리가 적용된 64비트 행 변경 카운터, `SQLITE_TRACE_*` 마스크, 다중 스키마 `txn_state` 업그레이드 및 `update_hook` 데이터베이스 범위를 테스트합니다.
- **플래너, 통계, 서브쿼리, 정렬기 및 VDBE 서브프로그램(`returning_clause_shape/output`, `scan_direction_api/direction`, `sorter_config_api/config`, `stat1_schema_api/row`, `stat4_sample_api/sample`, `stat4_sample_blob/shape`, `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`, `truncate_optimization/eligibility`, `union_all_flatten_api/rule`, `vdbe_subprogram_api/frame`)** — `RETURNING` 사전/사후 스냅샷, 역방향 인덱스 스캔, K-way 정렬기 스필 및 병합 패스, `sqlite_stat1`/`sqlite_stat4` 행 및 샘플 블롭, 코루틴 양보/재개 균형, 서브쿼리 평탄화/구체화/코루틴 전략, `DELETE` 절단 차단 조건, `UNION ALL` 평탄화 및 VDBE 서브프로그램 호출 스택을 검증합니다.
- **값, 인코딩, 빌더, SQL 함수 및 URI 파라미터(`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`, `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`, `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`, `uri_param_decode_api/decoder`, `utf8_validator/validator`, `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — `regexp(pattern, subject)` 조회, `'J'`/`'B'` 서브타입 및 `SUBTYPE_NOCHANGE`, 레코드 직렬 타입 `0..13+`, `sqlite3_str` UTF-8 및 `TOOBIG`(`18`) 시맨틱, `string_agg`, 엄격한 `Int64` 및 URI 파라미터 디코더, `unixepoch()`, RFC 3629 UTF-8 검증, `frombind` 감사 태그 및 타입 지정 `value_pointer` 매칭을 다룹니다.
- **C-API 구성, 인가, 스냅샷, VFS 시계/PRNG 및 제로블롭(`set_authorizer_codes/codes`, `shared_cache_api/state`, `snapshot_get_open_api/snap`, `soft_int_api/engine`, `sqlite_db_config_op/op`, `sqlite_version_fmt/version`, `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`, `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — 33개 인가기 동작 코드, 폐기된 공유 캐시 및 소프트 힙 래퍼, WAL 스냅샷 솔트 비교, 20개 `SQLITE_DBCONFIG_*` 토글(`1000..1019`), `3045002` 버전 포매팅, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep` 및 `zeroblob` 구체화 영역을 고정합니다.
- **가상 테이블 프로토콜, 파일 제어 옵코드 및 SHM 배리어(`vtab_constraint_ops/op`, `vtab_distinct_api/mode`, `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`, `vtab_overload_function_api/request`, `vtab_rename_api/outcome`, `vtab_savepoint_methods/methods`, `vtab_update_api/op`, `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — 16개 `SQLITE_INDEX_CONSTRAINT_*` 옵코드, `DISTINCT` 모드 `0..3`, 스트리밍 `vtab_in_first`/`_next`, `vtab_nochange` 건너뛰기 동작, `xFindFunction` 오버로드, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, `xUpdate` 분류, 40개 `SQLITE_FCNTL_*` 옵코드 및 `MoSeqCst` `xShmBarrier` 이중 검사 펜싱을 검증합니다.

## INSERT 흐름 (상향식) {#how-an-insert-flows-bottom-up}

"엔진이 실제로 무엇을 하는지"를 분명히 하기 위해 정리하면 다음과 같습니다:

1. **L7**이 `db.execute("INSERT INTO t VALUES (1)")`를 받습니다. 권한
   게이트는 연결이 `CmWrite` 또는 `CmAdmin`인지 확인합니다.
2. **L6**은 준비된 구문 캐시를 획득하며, SQL이 캐시되어 있지 않으면
   **L5**에서 `compile(sql)`을 호출합니다.
3. **L5.lexer**가 `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`, `)`를
   토큰화합니다.
4. **L5.parser**가 `SqlStatement.SInsert(InsertStmt { … })`를 AST로 조립합니다.
5. **L5.resolver**가 `t`를 스키마 캐시된 테이블 ID에 바인딩하고, 컬럼
   타입을 해석하며, 리터럴 `1`에 친화도를 적용합니다.
6. **L5.planner**가 "rowid 경로"(단일 리터럴 값 삽입이므로 인덱스 불필요)를
   선택하고 작은 플랜을 생성합니다.
7. **L5.codegen**이 `Init` / `Transaction` / `Integer(1, r0)` /
   `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`를
   포함한 옵코드로 구성된 `VdbeProgram`을 방출합니다.
8. **L6.bridge**가 연결로부터 커서를 시드하고, **L4.interpreter**가
   `Done` 또는 `ExecError`가 될 때까지 `step()`을 실행합니다.
9. **L4.opcodes**(`Insert`)가 커서의 행 저장소에 기록하거나, 페이지 기반
   커서의 경우 `cursor_btree_bridge`를 통해 구체화된 리프 페이지에서
   `op_insert`를 호출합니다(리프가 오버플로될 경우 분할하는 대신 오류를
   반환합니다).
10. 디스크에 영속화할 때, 커밋 시 더티 페이지는 **L1.page_cache**,
    **L1.pager**(WAL 프레임 또는 롤백 저널) 및 **L0.posix_vfs**(`pwrite` +
    `fsync`)를 거쳐 기록됩니다.
11. **L4**가 **L6**에 `Done`을 반환하고, **L6**은 커서 위치와 대기 중인
    행 쓰기를 연결에 다시 기록합니다.
12. **L7**이 `Done`을 `Result.Ok(())`로 매핑합니다.

L1..L4에서 무언가 실패하면 오류는 `ExecError(code, msg)`로 전파되어
올라가고, L6에서 `StmtError`로 래핑되며, L7은 이를
`SqliteApiDbError.DbStmtError(_)`(또는 코드가 잘 알려진 클래스와 일치하는
경우 더 구체적인 L7 배리언트 중 하나 — `SqliteApiDbError.DbConstraint`,
`SqliteApiDbError.DbBusy`, `SqliteApiDbError.DbReadonly`)로 표면화합니다.
`core.database.sqlite.error`의 어댑터 계층은 이러한 내부 L7 배리언트를
Spindle의 공통 `DbError.Adapter` 및 `DbError.QueryFailed` 배리언트로
매핑합니다.

### 암호화 키 유도 기능 {#encryption-kdf-capabilities}

`core.database.sqlite.native.encryption.kdf` 하위의 페이지 수준 암호화는 **의미론적 KDF 기능**을 아카이브 완결성과 분리합니다:

| 알고리즘 | 생성자 | `capability()` | `derive(...)` 동작 |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | `params.key_len()`과 일치하는 호출자 제공 키를 복사합니다 |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | RFC 8018 PBKDF2-HMAC-SHA256(`cost >= 1000`)을 통해 키를 유도합니다 |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | 매개변수 경계를 검증하고 암묵적 폴백 없이 `KdfError.KeUnsupported(...)`를 반환합니다 |

호출자에게 KDF 선택지를 제시할 때는 암호화된 데이터베이스를 열기 전에 `supported_kdf_names()` 또는 `kdf_capability_by_name(&name)`을 조회하십시오:

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.encryption.kdf.{
    KdfCapability, KdfError, KeyDerivation,
    kdf_capability_by_name, params_default, pbkdf2_sha256, raw_key,
    scrypt_simple, supported_kdf_names,
};

fn main() {
    assert(raw_key().is_supported());
    assert(pbkdf2_sha256().is_supported());
    assert(!scrypt_simple().is_supported());
    assert_eq(supported_kdf_names().len(), 2);
    assert_eq(kdf_capability_by_name(&"pbkdf2-sha256"), KdfCapability.Supported);
    assert(kdf_capability_by_name(&"scrypt") is KdfCapability.Unsupported(_));

    let mut secret: List<Byte> = List.new();
    let mut i = 0;
    while i < 32 { secret.push((i + 1) as Byte); i = i + 1; }
    let params = params_default().with_cost(16384).with_key_len(32);
    assert(scrypt_simple().derive(&secret, &params) is Result.Err(KdfError.KeUnsupported(_)));
}
```

`core.database.sqlite.native.encryption` 하위의 형제 모듈들은 페이지 선택, 키 순환(rotation) 및 AEAD 프레이밍을 다룹니다:

- **`encryption.policy`** — `EncryptionPolicy`는 `should_encrypt`를 통해 모든 페이지를 암호화할지(`EpEncryptAll`), 1번 페이지의 SQLite 헤더를 읽을 수 있게 남겨 두고 `>= 2`인 사용자 페이지만 암호화할지(`EpUserPagesOnly`), 아니면 어떤 페이지도 암호화하지 않을지(`EpNone`) 선택합니다.
- **`encryption.key_ring`** — `KeyRing`은 키 순환 전반에 걸쳐 활성 키 및 이전 키 자료를 추적합니다: `install`은 이전 활성 키의 유효 구간을 닫고 단조 증가하는 `key_id`를 반환하며, `lookup`은 순환 중 복호화를 위해 이전 키를 조회하고, `retire`는 현재 활성 키의 폐기를 거부하면서 이전 키만 제거합니다.
- **`encryption.cipher`** — `PageCipher` 구현에는 `null_cipher()`(0바이트 오버헤드 패스스루), `aes_gcm_cipher(key)`(AES-256-GCM), `chacha20_cipher(key)`(ChaCha20-Poly1305)가 포함되며, 뒤의 두 구현은 모두 페이지를 `nonce (12B) || ciphertext || tag (16B)` 형식으로 프레이밍하고 잘못된 키나 변조된 바이트에 대해 `CeAuthFailure`를, 잘린 프레임에 대해 `CeMalformedPage`를 보고합니다.

## 계층별 테스트 전략 {#testing-strategy-per-layer}

| 계층 | 스모크(타입 체크 통과) | 실행 테스트(Run-tests) | 속성 테스트 | C-SQLite 대비 차분 테스트 |
|-------|-----------------------|-----------|----------------|--------------------------|
| L0 | ✓ (VFS 메서드별 카탈로그) | ✓ `memdb_open_write_read.vr` | 스캐폴딩됨, 하네스 아직 없음 | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (단일 페이지); 다중 페이지는 타입 체크 통과로 하향 조정됨(인터프리터 성능) | 저널 리플레이 벡터 | — |
| L2 | ✓ (varint, 친화도, 콜레이션, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | varint 왕복 | C 대비 바이트 벡터 |
| L3 | ✓ | — | 스캐폴딩됨 | — |
| L4 | ✓ (옵코드별) | — | — | — |
| L5 | ✓ (SQL 기능별) | — | — | C-SQLite 대비 크로스 구현 SQL 차분 픽스처 |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### 관측 결과 비교 {#comparing-observed-results}

차분 비교기는 두 개의 `RunResult` 값과 하나의 비교 모드를 받습니다.
정확한 행(Exact rows)은 순서를 보존합니다. 행 집합 동치(Rowset
equivalence)는 순서 재정렬을 허용하며 모든 행에 대해 동일한 중복도를
요구합니다. 오류 클래스 비교는 두 실행 모두 예상된 오류 클래스를
보고할 것을 요구합니다.

부수 효과 비교의 경우 `side_effect(changes, last_insert_rowid, pragmas_after)`로
관측값을 구축하십시오. 각 `pragma_state(name, value)`는 하나의 관측된
설정을 기록합니다. 비교기는 반복된 관측을 포함하여 두 카운터와 관측된
이름 및 값을 모두 확인합니다. 관측 횟수가 동일하게 유지되더라도 하나의
설정이 변경되면 불일치가 발생합니다.

### 라이브러리 빌드 {#building-the-library}

표준 라이브러리 프리컴파일러는 선택된 소스 모듈을 검사하고 엄격한
VBC(Verum 바이트코드) 정책 아래에서 메서드 본문을 로어링합니다.
라이브러리 메서드에서 해석되지 않은 참조는 해당 호출을 선언하는
모듈에서 수정되어야 합니다. 의미론적 검사에 실패하면 라이브러리
아카이브의 배포가 차단됩니다.

## 참고 자료 {#see-also}

- [`core.database`](./database) — Spindle 프레임워크 개요, 권한 수준, 연결 풀링 및 공개 SQLite API.
- [`core.database.postgres`](./database-postgres) — 순수 Verum PostgreSQL 드라이버.
- [`core.database.mysql`](./database-mysql) — 순수 Verum MySQL 8 드라이버.
- 카탈로그 명명 가드레일 — 매 실행마다 `core/database/sqlite/native/`를
  순회하며 카탈로그 내부에서 표준 라이브러리 이름 섀도잉(`Result`,
  `Maybe`, `List`, `Map`, `Set`, `Bytes`, …)을 방지하는 CI 테스트.
