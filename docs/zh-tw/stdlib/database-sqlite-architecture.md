---
title: "Loom — SQLite 引擎深度解析"
description: "core.database.sqlite.native 的分層架構——從 VFS 到公開 API，包含模組級拆解、資料流與分層不變量。"
status: partial
status_detail: "Ring 5（領域層）。原生 SQLite 的 L0 至 L7 層在 l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}、l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}、l2_record/{affinity, collation, record, strict, type_coercion, varint}、l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}、l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}、l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}、l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}、l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} 以及子系統 alter/{delta, engine, op, validator}、auth/{action, decision, dispatch}、autovacuum_pages_api/{decision, engine, request}、backup/{policy, progress, state}、backup_api/{handle, outcome, request}、bind/{bindset, error, index, param}、bind_pointer/{engine, handle, tag}、builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}、busy_timeout/{engine, handler, timeout}、changegroup/{group, ingest, outcome}、changes/{counter, engine, snapshot}、changeset_iter/{apply, iter_state, op}、checkpoint_api/{autoconfig, progress, request}、close_api/{engine, mode, state}、column/{coerce, row, spec, value}、complete/{engine, scanner, state}、concurrency/{busy, deadlock, pool, snapshot, thread_safety}、config/{db_op, engine, global_op, value}、constraints/{conflict, enforce, spec}、context_api/{auxdata, context, result}、create_collation/{needed, outcome, spec}、create_function/{kind, outcome, spec}、cte_api/{clause, definition, materialization}、datetime/{format, instant, iso, julian, modifier}、dbstat/{foreign_key_info, index_info, page_stat, series, table_info}、deserialize/{engine, flags, image}、differential/{case, compare, oracle, result}、distribution/{features, manifest, version}、dst/{bridge, fault, generator, harness, op, oracle, seed}、encryption/{cipher, kdf, key_ring, policy}、errors/{code, engine, message}、exec/{callback, engine, row}、explain/{formatter, query_plan, vdbe_row}、export/{data_dump, restore, schema_dump, value}、ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}、file_control/{opcode, request, result}、filename_api/{engine, filename, uri}、finalize/{action, outcome}、free_api/{engine, ptr}、freelist_api/{kind, trunk}、fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}、fts5_api/{api, registration}、fts5_ranking_api/{params, score}、full_outer_join_api/{join_kind, pair, plan}、fuzz/{corpus, crash, format, grammar, mutation, wal}、generated_col_api/{spec, storage}、get_table_api/{engine, matrix}、having_clause_api/{reference, rule}、hooks_api/{callback_registry, dispatcher, engine, op, registration}、hot_journal_detector/{signal, verdict}、identifier_quote_api/{classify, style}、incrblob/{engine, error, flags, handle}、index_key_sort_api/{key_column, nulls_policy}、index_variants/{descriptor, estimator, kind}、initialize/{engine, phase}、integer_overflow_api/{arithmetic, policy}、integrity/{engine, error, mode, report}、integrity_walker_api/{finding, walker}、interrupt/{engine, token}、interrupt_deadline/{deadline, engine}、io_methods/{method_set, version}、iter/{collect, cursor, outcome}、journal_header_api/{constants, header}、journal_mode/{mode, semantics, transition}、json1_fn_taxonomy/{entry, kind}、json_each_api/{mode, row_shape}、json_path_api/{path, segment}、json_subtype/{dispatch, tag}、jsonb_binary_format/{element, header}、keyword_api/{engine, table}、keyword_conflict_table/{class_, entry}、limits/{breach, dimension, policy, tracker}、limits_api/{budget, category}、load_extension/{engine, entry_point, policy, request}、lockfile/{region, state, transition}、log/{engine, level, record, sink}、lookaside_allocator_api/{config, stats}、malloc_fault_injection/{engine, schedule}、master_btree_meta/{meta, row}、math_fn_package/{kind, registry}、mem_methods/{engine, stats, vtable}、memdb_vfs_api/{policy, uri}、memory_stats/{counter, engine, release}、mmap_region_api/{policy, region}、mutex/{kind, methods, state}、mutex_assertions/{engine, mode}、next_stmt/{engine, stmt_list}、observability/{exporter, metric, registry, span}、omit_join_ordering/{lattice, reason}、opcode_catalog/{effects, error_codes, metadata, operand_shape}、open_v2/{flags, result, target}、os_init_api/{engine, phase}、overflow_page_api/{chain, layout}、page_struct/{extra, page}、pager_state_machine/{state, transition}、partial_index_api/{applicability, spec}、pcache_api/{cache, engine, page_slot}、pcache_dirty_list/{list, state}、pcache_methods/{engine, flags, vtable}、planner_cost/{cost, explain, join_order, selectivity, stats}、pragma_op_list/{category, names}、pragmas/{config, dispatch, extended, registry}、prefix_like_opt/{pattern, range}、prepare/{flags, request, result}、preupdate_api/{context, value_view}、printf_api/{builder, conv, engine}、prng/{arc4, engine, seed}、progress/{engine, handler, tick}、pushdown_filter_api/{eligibility, target}、query_flattening_rule/{context, rule}、query_invariant_hoist/{dependency, plan}、randomness_api/{engine, request}、rebaser/{config, handle, outcome}、recursive_cte_queue/{mode, queue}、release_memory_global/{engine, request}、result_api/{engine, error, payload}、returning_clause_api/{engine, row, spec}、row_value_api/{compare, shape}、rowid_api/{kind, policy}、rtree_geom/{registration, verdict}、rtree_index_info/{bbox, node}、savepoint_ops_api/{op, stack}、scanstatus_v2/{fetch, flags, reset}、schema_migration_state/{phase, session}、schema_version_api/{counters, engine}、session_api/{handle, op, outcome}、session_attach_api/{mode, session}、shadow_vtab_meta_api/{fts5_family, rtree_family}、shutdown/{engine, phase, subsystem}、sleep_api/{engine, request}、snapshot_api/{handle, op, result}、snapshot_isolation_api/{handle, level}、soft_heap/{engine, limit, pressure}、sorter_api/{engine, pma, state}、sqlar_api/{compress, entry}、stmt_aggregate_api/{callback, lifecycle}、stmt_introspect/{counter, flags, sql_view}、stmt_param_mapping/{form, mapping}、strcmp_api/{compare, glob, like}、subjournal_api/{mark, record}、subprograms/{program, recursion, registry}、table_metadata/{column_info, query}、temp_path/{engine, slot}、test_control/{engine, opcode}、testing/{coverage, differential, dst, fuzz, test_vectors}、threadsafe/{engine, mode}、token_kind_api/{kind, properties}、tokenizer_interface_api/{method, token}、trace/{event, handler, payload}、trace_v1_legacy/{engine, kind}、trace_v2_api/{callback, engine, mask}、trigger_action_api/{event, spec, timing}、two_phase_commit_api/{coordinator, phase}、txn_rollback_ops/{mode, op, outcome}、unique_constraint_api/{constraint, fk_action, kind}、unix_vfs_lock_style/{decision, style}、unlock_notify/{engine, request}、update_from_api/{source, spec}、upsert_api/{action, clause, target}、utf16_codec/{byte_order, codec}、vacuum_into_api/{mode, spec}、value_api/{datatype, engine, value}、value_dup_api/{handle, registry}、vdbe_register_model/{cell, flags, kind}、verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}、version_api/{compile_option, engine, identity}、vfs_api/{entry, registry}、vfs_xshm_methods/{lock_op, method}、view_variants_api/{scope, spec}、virtual_column_api/{kind, spec}、vtab_collation/{engine, lookup}、vtab_in/{mode, registry}、vtab_module/{method_set, version}、wal2_mode_api/{engine, slot}、wal_frame_layout/{constants, file_header, frame_header}、walblock/{engine, mode, result}、where_clause_term_api/{clause, operator, term}、where_loop_cost_model/{logest, loop_}、win32_vfs_paths/{kind, prefix}、window_partition_api/{boundary, runner}、xfilter_argv_api/{frame, slot}、affinity_matrix_api/{affinity, classify}、alter_table_api/restriction、attach_detach_api/{directive, engine}、authorizer_api/{decision, engine}、bind_blob_v2/{engine, spec}、bind_parameter_api/{descriptor, table}、bind_text_v2/{engine, spec}、bind_zeroblob/{engine, spec}、bitvec_api/{bitvec, node}、bitvec_test_api/{bitvec, harness}、btree_cell_parse_api/{cell_kind, parsed}、changeset_apply_policy/{flags, policy}、changeset_op_codes/{conflict, row_op}、checkpoint_frame_range/{range, session}、cksm_file/{engine, status}、client_data/registry、collation_policy_api/{compare, policy}、column_origin/{engine, info}、column_text16/{engine, view}、commit_phasetwo/{engine, phase}、compile_option_detail/{category, flags}、create_table_default_cols/{implicit, infer}、cross_db_ref_api/{reference, resolver}、csv_vtab_api/{options, schema}、cursor_hint_codes/{flag, hint}、database_file_object/{handle, registry}、db_handle/{engine, handle}、db_release_memory_api/{engine, lookaside}、dbpage_vtab_api/{row, write_guard}、declare_vtab_api/{declaration, engine}、default_value_api/{current_marker, form}、deferred_fk_api/{constraint_mode, violation_set}、destructor_api/{engine, kind}、double_quoted_string_api/{context, resolver}、drop_modules/{keep_list, plan}、eqp_node_emitter/{node, render}、exec_row_callback/{row, verdict}、explain_opcode_dump/{formatter, row}、expr_const_folding/{classify, level}、expr_decorrelation/{eligibility, position}、expr_index_api/{expr_key, spec}、expr_precedence_api/{level, op}、extended_codes/{engine, state}、access_flags、iocap_flags、lock_modes、shm_flags、sync_flags、aggregate_context_api/slot、aggregate_window_fn_api/hook、application_id_pragma/field、auto_vacuum_pragma/mode、autoincrement_register_api/register_、automatic_index_pragma/gate、backup_attach_api/init_spec、between_op_api/rewrite、bind_clear_api/engine、bind_parameter_count_api/count、bind_parameter_index_api/lookup、bind_parameter_name_api/reverse、bind_pointer_destructor_api/slot、bloom_filter_api/spec、btree_balance_invariant/invariant_、btree_balance_strategy/strategy、btree_seek_op_codes/op、busy_retry_policy/schedule、cache_size_pragma/size、carray_vtab_api/vtab、case_sensitive_like_pragma/pragma_、case_when_api/shape、cell_size_check_pragma/gate、char_fn_api/fn_、check_tri_valued_api/verdict、clear_bindings_api/clear、column_count_api/count、column_decltype_api/decltype、column_origin_name_api/trace、column_type_api/type_、compile_options_pragma/flags、compound_select_api/op、concat_ws_fn/fn_、conflict_clause_api/action、data_count_api/probe、data_version_pragma/reading、date_modifier_grammar/modifier、db_cacheflush_api/flush、db_filename_api/lookup、db_readonly_api/check、db_release_memory_per_conn_api/release、dbpage_writeguard_api/guard、dbstatus_op_codes/op、declared_type_parser_api/parsed、defer_foreign_keys_pragma/gate、drop_modules_keepset_api/keepset、drop_view_api/spec、error_offset_api/offset、error_str_api/table、expanded_sql_api/forms、expr_affinity_resolver/node、expr_collation_carry/rule、expr_in_subquery_api/strategy、fk_trigger_interaction/phase、fkey_check_api/row、float_literal_guard/guard、foreign_keys_pragma/gate、format_fn/spec_、freelist_count_pragma/reading、fts5_auxiliary_api/method、fts5_offsets_fn_api/auxdata、generate_series_vtab/series、glob_pattern_api/pattern、hash_api/table、iif_three_arg_fn/fn_、incremental_vacuum_api/step、index_hint_api/hint、index_scan_hint_api/flag、insert_on_conflict_api/verb、journal_mode_pragma_api/mode_、journal_mode_transition/action、journal_size_limit_api/limit、json_group_array_fn/agg、json_group_object_fn/agg、json_patch_merge_api/rule、json_tree_vtab_api/walker、keyword_check_api/table、legacy_alter_table_pragma/gate、legacy_file_format_pragma/gate、like_escape_clause_api/clause、limit_clause_validator/clause、locking_mode_pragma/gate、lookaside_two_size_api/pool、mmap_size_pragma/size、mutex_class_api/classes、nocase_ascii_fold/fold、nocase_icu_compat_api/policy、null_op_api/ops、null_safe_compare_op_api/ops、nullif_coalesce_api/fn_、numeric_affinity_coerce_api/coerce、numeric_literal_parser_api/literal、octet_length_fn/fn_、online_backup_rate/pacing、open_v2_flags_api/flags、order_by_term_api/term、page_cache_sizing_api/cache_size、page_count_pragma/reading、page_write_back_budget_api/budget、pragma_analysis_limit_api/limit、pragma_foreign_keys_toggle/toggle、pragma_mmap_size_api/setting、pragma_optimize_api/mask、pragma_query_only_api/toggle、pragma_synchronous_mode/mode、prepare_tail_api/walker、prepare_v3_flags_api/flags、progress_handler_api/handler、query_only_pragma/gate、random_bytes_stream_api/stream、random_vtab_api/fn_、read_uncommitted_pragma/gate、readonly_db_detect/reason、readonly_shm_mode_api/mode、recursive_trigger_pragma/gate、regexp_fn_api/hook、result_subtype_api/subtype、returning_clause_shape/output、scan_direction_api/direction、scanstatus_v2_op_codes/op、schema_cookie_api/cookie、secure_delete_api/mode、secure_delete_pragma/gate、serial_type_api/kind、set_authorizer_codes/codes、shared_cache_api/state、snapshot_get_open_api/snap、soft_int_api/engine、sorter_config_api/config、sqlite3_str_builder_api/builder、sqlite_db_config_op/op、sqlite_version_fmt/version、stat1_schema_api/row、stat4_sample_api/sample、stat4_sample_blob/shape、stmt_busy_api/state、stmt_expired/engine、stmt_isexplain_api/probe、stmt_readonly_api/classify、stmt_status_op_codes/op、string_agg_fn/agg、subquery_coroutine_api/coroutine、subquery_materialization_api/strategy、synchronous_pragma/level、system_errno_api/probe、temp_store_policy/store、temp_store_pragma/store、text_to_int_strict_api/parse_、total_changes64_api/counters、trace_v2_payload_api/payload、trigger_recursion_limit/gate、truncate_optimization/eligibility、txn_state_api/state、union_all_flatten_api/rule、unixepoch_fn/fn_、update_hook_payload/event、uri_param_decode_api/decoder、user_version_pragma/field、utf8_validator/validator、vacuum_truncate_api/plan、value_frombind_api/probe、value_pointer_type_api/retrieve、vdbe_subprogram_api/frame、vfs_xcurrenttime_api/clock、vfs_xrandomness_api/method、vfs_xsleep_api/request、vtab_constraint_ops/op、vtab_distinct_api/mode、vtab_in_first_next_api/iter、vtab_nochange_api/detect、vtab_overload_function_api/request、vtab_rename_api/outcome、vtab_savepoint_methods/methods、vtab_update_api/op、wal_autocheckpoint_pragma/setting、xfilecontrol_opcodes/op、xshm_barrier_doc/memory_order、zeroblob_fill_api/region、profiler/{nodestat, opstat, report, session}、rbu/{handle, outcome, progress, stage}、recover/{config, handle, outcome, stats}、replication/{frame, lag, protocol, role, stream}、result_codes/{changeset, checkpoint, function, vtab}、rtree/{bbox, node, query, split, tree}、session/{apply, change, combinator, patch, recorder}、shadow_tables/{autoindex, master, sequence, temp}、sql_render/{expand, literal, normalize}、statistics/{analyze, histogram, selectivity, stat1}、status/{counter, database, kind, process, stmt}、stmt_cache/{cache, entry, key, policy}、test_vectors/{btree_cell, record_encoding, varint, wal_checksum}、text_encoding/{bom, detect_encoding, kind}、triggers/{fire, spec, store}、txn/{autocommit, engine, state}、uri/{decode, params, parser}、vacuum/{engine, incremental, mode, relocator}、views/{spec, store}、vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}、vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}、wal_index/{hash, header, reader, state} 與 window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit} 上具備直譯器一致性涵蓋；完整的多頁分頁器持久化、即時磁碟復原與跨引擎 SQL 差異驗證仍屬部分支援。"
sidebar_position: 2
locale: "zh-tw"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/zh-tw/docs/stdlib/database-sqlite-architecture"
---

# Loom — SQLite 引擎深度解析 {#loom-sqlite-engine-deep-dive}

本頁補充 [`core.database`](./database) 中的高階概覽，針對
`core/database/sqlite/native/l*` 底下的每一個模組進行逐層剖析。當你需要
深入熟悉引擎本身（而非僅是目錄介面）時，可將本頁作為閱讀順序指南。

此設計切分為八個層級（L0 至 L7），並遵循兩項明確原則：每一層僅依賴其下方
的層級，且每一層對上層僅暴露一個穩定的邊界介面。各目錄（catalogue）則位
於引擎**旁側**——它們是由擁有對應功能的層級所取用的具型別規格，並非呼叫鏈
的一部分。

分層架構如下（在此重述以便無需查閱任何外部參考資料）：

| 層級 | 職責 | 對上層的契約 |
|-------|----------------|--------------------------------|
| L0 | VFS —— 檔案開啟 / pread / pwrite / fsync / 鎖定 | 虛擬檔案上的位元組級分頁 I/O |
| L1 | 分頁器（Pager）—— 分頁快取、日誌模式（rollback 或 WAL）、CRC | 具校驗和保證的具型別 `PageFrame` 控點 |
| L2 | 記錄編解碼器 —— varint、欄狀配置、型別親和性 | `SerialType` 標頭編解碼器 + 親和性／定序規則 |
| L3 | B-tree —— 索引頁、平衡演算法、範圍掃描 | `Btree` + `BtreeCursor` + 單元格／分頁配置輔助函式 |
| L4 | VDBE —— 位元組碼直譯器、暫存器檔案 | `Opcode` 串流（`VdbeProgram`）→ 資料列串流 |
| L5 | 編譯器 —— SQL → VDBE 程式 | 從 SQL `Text` 產生 `VdbeProgram` |
| L6 | 工作階段（Session）—— 多陳述式狀態、儲存點、掛鉤 | 工作階段作用域的 `SqliteNativeConnection` 檢視 |
| L7 | 公開 API —— `Database`、`PreparedStatement` | 每位使用者實際綁定的介面 |

## 全景概覽 {#bird-s-eye}

```text
                ┌──────────────────────┐
                │  L7  公開 API        │  Database, PreparedStatement
                │     （外觀介面）     │  open_*, query_*, transaction
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L6  工作階段        │  SqliteNativeConnection, SchemaCache,
                │     （每連線狀態）   │  與 L4 游標的橋接
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L5  SQL 前端        │  lexer→parser→AST→resolver
                │     （文字→位元組碼）│  →planner→codegen
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L4  VDBE            │  VdbeProgram、Register、
                │     （位元組碼 VM）  │  游標表
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L3  B-tree          │  Cursor, Page, Balance,
                │     （鍵控分頁）     │  溢位鏈
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L2  Record          │  Varint、型別親和性、
                │     （資料列編解碼） │  定序規則、嚴格模式
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L1  分頁器          │  Actor、分頁快取、
                │     （持久化分頁）   │  WAL + 回滾日誌
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L0  VFS             │  VfsProtocol, MemDb,
                │     （原始位元組）   │  Posix, Mock, locking, shm
                └──────────────────────┘
```

由上往下讀可了解「公開介面包含什麼」，由下往上讀則可了解「一個 INSERT 實
際上做了什麼」。本文件其餘部分將由下往上介紹各層，因為這正是保證
（guarantee）逐層組合的順序。

## 快速開始 {#quick-start}

直接演練 L0 記憶體內 VFS（`memdb_vfs`），搭配 L2 varint 編碼（`varint`）與 SQLite §3.1 型別親和性推斷（`affinity`）：

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2：編碼 64 位元 rowid varint 並推斷 SQLite 欄位親和性。
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0：將編碼後的 varint 寫入記憶體內 VFS 檔案並讀回。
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

## L0 — 虛擬檔案系統 {#l0-virtual-filesystem}

**職責。** 將作業系統隱藏在極簡的持久化位元組儲存協定之後。L0 以上的任何
模組都只會與 `VfsProtocol` 對話。此層並**不知曉**分頁、交易或 SQL——它只
認識檔案與位元組。

**`core/database/sqlite/native/l0_vfs/` 中的模組**

| 檔案 | 用途 |
|------|---------|
| `vfs_protocol.vr` | `VfsProtocol` 協定定義（`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`），以及 `OpenFlags` 位元欄、`AccessKind` 列舉、`VfsError` |
| `file_vfs.vr` | 支援各平台配接器的共用同步檔案型 VFS 實作 |
| `posix_vfs.vr` | Linux 與 macOS 後端（`@cfg(any(target_os = "linux", target_os = "macos"))`）；透過 `core.sys.common` 與平台系統呼叫／`libSystem` 模組重新匯出 `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` |
| `win32_vfs.vr` | Windows 後端（`@cfg(target_os = "windows")`）；重新匯出 `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | 用於 `:memory:` 資料庫與確定性模擬測試（DST）執行的純記憶體實作。分頁對齊的區塊儲存；具確定性 |
| `mock_vfs.vr` | 錯誤注入後端（`inject_crash_after_fsync`、`inject_partial_write`、`set_disk_full_after`、`power_cycle`、`num_blobs`）——用於確定性模擬測試 |
| `locking.vr` | SQLite 的五狀態檔案層級鎖定狀態機（UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE），以及知名位元組偏移量 `PENDING_BYTE = 0x40000000`、`RESERVED_BYTE = 0x40000001`、`SHARED_FIRST = 0x40000002`、`SHARED_SIZE = 510` |
| `shm.vr` | 行程內（process-local）WAL 索引區段，支援區域映射與建議性鎖定 |
| `clock.vr` | `xCurrentTime` / `xCurrentTimeInt64` 介面；見目錄 `vfs_xcurrenttime_api` |
| `registry.vr` | 具名 VFS 登錄表（`sqlite3_vfs_register`）；在開啟時解析 VFS 鏈 |
| `mod.vr` | 公開重新匯出 |

`ShmSegment.map(index, size, extend)` 會傳回一個 32 KiB 區域的可變切片。
新區域會以零填滿。一旦該切片離開作用域，再次映射相同索引時就會看到透過它
寫入的位元組。若在 `extend=false` 時指定不存在的索引，則會傳回
`NotFound`。兩種區段實作都將其區域保存在行程記憶體中；`MappedFileShm` 還
會額外記錄 VFS 路徑。

**對上層邊界。** `SqliteFile`（已開啟檔案的控點）與 `VfsProtocol` 執行個
體。L1 會在開啟連線時取得兩者，並在整個連線生命週期內保留它們。

**不變量。**
- 檔案控點的生命週期絕不會超過其所屬的 VFS 執行個體。
- 鎖定狀態轉換遵循 `locking.vr` 中的線性順序；非法跳躍（例如直接從
  `SHARED → EXCLUSIVE`）會傳回
  `Result.Err(VfsError { kind: InvalidArgument, ... })`。
- `xRandomness` 在正式環境中必須產生非確定性的位元組；目錄
  `vfs_xrandomness_api` 會依品質對來源分類，使正式環境的 `PosixVfs` 得以
  拒絕模擬或低品質的熵來源。

**執行期冒煙測試。**
- `memdb_open_write_read` —— 開啟記憶體內檔案，在偏移量 0 與偏移量 4096 處寫入 128 位元組，逐位元組讀回驗證後關閉。

## L1 — 分頁器（Actor） {#l1-pager-actor}

**職責。** 將原始位元組儲存轉換為可持久化、具交易語意的**分頁（pages）**。
負責管理分頁快取、WAL 或回滾日誌，以及檢查點（checkpoint）迴圈。L1 以上
的任何模組都只看到分頁——而不會看到位元組。

**`core/database/sqlite/native/l1_pager/` 中的模組**

| 檔案 | 用途 |
|------|---------|
| `pager.vr` | 公開介面——`PageFrame`、`pager_read`、`pager_write`、`pager_flush`、`pager_commit`、`pager_write_sync`、`pager_close` |
| `actor.vr` | 分頁器以受監督的 actor 形式執行。並行讀取者共享一個快照；寫入則透過信箱（mailbox）序列化 |
| `page_cache.vr` | 持有所有權之分頁緩衝區的 LRU 快取。世代戳記會使過時項目失效。已釘選（pinned）的分頁與目前的髒分頁（dirty pages）會常駐記憶體直到可被釋放。 |
| `db_header.vr` | 100 位元組的 SQLite 資料庫檔案標頭（`magic`、`page_size`、`file_change_counter`、`database_size`、`freelist_trunk`、位於偏移量 68 的 `application_id`、位於偏移量 60 的 `user_version` 等）。各偏移量對齊至目錄 `application_id_pragma` 與 `user_version_pragma` |
| `recovery.vr` | 在開啟連線時偵測熱日誌（hot-journal）並執行回滾。見 `hot_journal_detector` 目錄 |
| `checkpointer.vr` | WAL 模式檢查點迴圈。以兄弟 actor 形式執行，並透過信箱深度提供背壓（backpressure） |
| `savepoint.vr` | 分頁器內部的 SAVEPOINT / RELEASE / ROLLBACK TO 記錄管理 |
| `snapshot.vr` | sqlite3_snapshot_get / _open 實作；銜接至 `snapshot_get_open_api` |
| `wal_index.vr` | 記憶體內 `.shm` WAL 索引雜湊區段、雙副本標頭、讀取者標記與有界回填追蹤 |
| `wal_page_arena.vr` | 用於 WAL 分頁緩衝區的附世代標記 `PageSlab` 配置區（arena）與 `PageHandleMap` |
| `wal_reader.vr` | 受快照界定的 WAL 訊框查找與校驗和驗證 |
| `wal_state.vr` | WAL 訊框計數、鹽值（salt）與回填狀態轉換 |
| `wal_writer.vr` | WAL 訊框附加、提交發佈至 `WalIndex`、鹽值輪換重設與截斷 |
| `wal_pager.vr` | 基於 WAL 的分頁器，結合讀己所寫（read-your-writes）緩衝、凍結讀取者快照以及透過 `CheckpointMode` 排空至基礎分頁器 |
| `wal_actor_bridge.vr` | `WalPagerActor` 訊息橋接（`wal_pager_apply`、`wal_pager_apply_batch`），在分頁器 actor 協定下公開 `WalPager` |
| `dst_wrapped_pager.vr` | `DstWrappedPager` 排程驅動錯誤注入器（`FaultDiskFull`、終止性 `FaultPowerLoss`）與當機後重新開啟掛鉤 |
| `vfs_injection.vr` | `VfsInjection` 工廠（`ViMemory`、`ViPosixFile`、`ViDstWrapped`），用於在開啟分頁器時選取底層 VFS |
| `journal/wal.vr` | WAL 校驗和與傳輸格式（wire format）。32 位元組檔案標頭之後緊接多個訊框（frame），每個訊框包含一個 24 位元組標頭與一頁資料。 |
| `journal/rollback.vr` | 回滾日誌配置——依據 `journal_header_api` 進行編碼 |
| `mod.vr` | 公開重新匯出 |

`native.encryption.cipher` 中的分頁加密器使用 32 位元組金鑰。AES-256-GCM
與 ChaCha20-Poly1305 會編碼一個 12 位元組 nonce、加密後的分頁位元組以及
一個 16 位元組驗證標籤（authentication tag）。若金鑰錯誤或標籤遭到竄改，
解密會傳回 `CeAuthFailure`；若訊框長度不足以容納 nonce 與標籤，則傳回
`CeMalformedPage`。加密會從分頁編號推導出 nonce。在相同金鑰下重寫同一分
頁會重複使用該 nonce，因此這些建構函式在進行此類重寫時要求使用全新的金鑰。

**分頁存取。** `pager_read` 會傳回一個具所有權的 `PageFrame`。請使用
`page_number()`、`bytes()` 與 `is_dirty()` 來檢視訊框。若要替換分頁，請
將 `PageFrame.new(number, data)` 傳遞給 `pager_write`。寫入的資料會在
`pager_flush` 或 `pager_commit` 期間送達資料庫檔案。

**不變量。**
- 讀取所傳回的訊框擁有其分頁影像（page image）。後續的快取替換與檢查點操
  作都會保留該訊框中的位元組。
- WAL 魔術數字（magic）會為兩個滾動 32 位元總和選擇小端序或大端序輸入字
  組。復原程序會先檢查檔案標頭的前 24 個位元組，再檢查每個訊框標頭的前 8
  個位元組及其分頁內容。重新開啟的寫入者會從最後一個已驗證的提交處繼續。
  參閱
  [SQLite WAL 檔案格式](https://www.sqlite.org/fileformat2.html#walformat)
- 熱日誌偵測會在每次開啟後的第一次讀取之前執行。

**規範行為的目錄。** `pager_state_machine`、`mmap_region_api`、
`checkpoint_frame_range`、`journal_mode_pragma_api`、`wal_index`、
`walblock`、`subjournal_api`。

## L2 — 記錄編解碼器 {#l2-record-codec}

**職責。** 編碼與解碼 SQLite 的資料列記錄格式。讀取一段位元組序列並產生
具型別暫存器值的清單；並將其寫回位元組。

**`core/database/sqlite/native/l2_record/` 中的模組**

| 檔案 | 用途 |
|------|---------|
| `record.vr` | 記錄標頭解析器／建構器；以 varint 為前綴的型別代碼後接原始酬載位元組 |
| `varint.vr` | SQLite varint 編解碼器（1..9 位元組；高位元延續）。已在 `varint_roundtrip.vr` 中針對 C-SQLite 測試向量進行來回測試 |
| `affinity.vr` | 型別親和性分類器（TEXT / NUMERIC / INTEGER / REAL / BLOB）；對應目錄 `affinity_matrix_api` |
| `type_coercion.vr` | 親和性驅動的隱式轉換（算術運算的 TEXT→NUMERIC；串接運算的 INTEGER→TEXT）；七向分類器 |
| `collation.vr` | `Collation` 記錄結構（`CollationKind`、`UserCollationFn`、`CollationRegistry`）；於程式碼樹內建提供 BINARY、NOCASE、RTRIM |
| `strict.vr` | STRICT 資料表的欄位型別強制執行；拒絕與宣告型別不相符的值 |
| `mod.vr` | 公開重新匯出 |

**對上層邊界。** `SerialType`、`RecordError`、`encode_record_header` 與
`decode_record_header`（以及 varint、親和性、定序與嚴格型別分類器）——
L3 與 L4 在 B-tree 單元格內儲存並解碼記錄酬載。

**不變量。**
- 來回一致性：對每個有效的 `List<SerialType>`，
  `decode_record_header(encode_record_header(ts))` 皆可還原出 `ts`
  （由 L2 記錄性質測試套件涵蓋）。
- Varint 絕不會產生超過 9 位元組的編碼；亦絕不會短於正規最小長度。
- 嚴格模式拒絕某個值的條件，若且唯若親和性強制轉換原本會改變該值。

**規範行為的目錄。** `serial_type_api`、
`affinity_matrix_api`、`numeric_affinity_coerce_api`、
`collation_policy_api`、`text_to_int_strict_api`。

## L3 — B-tree {#l3-b-tree}

**職責。** 將分頁組織為有序的鍵控結構。負責管理可進行向前掃描／向後掃描
／依鍵搜尋的游標，以及在插入／刪除時分裂與合併分頁的平衡演算法。

`core/database/sqlite/native/l3_btree/` 中的精選模組

| 檔案 | 用途 |
|------|---------|
| `comparator.vr` | 比較有號 64 位元 rowid，並在單一分頁上定位鍵或其插入位置 |
| `btree.vr` | 公開的非泛型 `Btree` 介面——`btree_new`、`btree_root_page` |
| `btree_ops.vr` | 針對已具體化 `PageStore` 分頁的高階 `btree_seek`、`btree_insert_at_cursor` 與 `btree_delete_at_cursor` 操作 |
| `cursor.vr` | `BtreeCursor` —— `cursor_new`、`cursor_root`、`cursor_is_valid`、`cursor_is_at_end`、`cursor_depth`、`cursor_current_page`、`cursor_current_cell`（資料列讀寫橋接 `op_insert`/`op_delete`/`op_column`/`op_rowid` 位於 `l4_vdbe/cursor_btree_bridge.vr`） |
| `cursor_seek.vr` | 由根至葉的下探、二元單元格搜尋與分頁樹的向前／向後導覽 |
| `page_layout.vr` | 四種單元格種類的分頁格式：leaf-table (0x0D)、interior-table (0x05)、leaf-index (0x0A)、interior-index (0x02) |
| `balance.vr` | 依據 `btree_balance_strategy` 的三策略平衡器（Quick / Deeper / Nonroot） |
| `overflow.vr` | 單元格酬載溢位鏈。最小／最大本地（min/max-local）門檻符合規格公式 |
| `record_compare.vr` | 遵循 SQLite 儲存類別順序的 Binary、NOCASE、RTRIM 與 DESC 記錄比較器 |
| `integrity.vr` | B-tree 分頁的結構檢查，以及獨立的可用空間串列（free-list）鏈檢查 |
| `mod.vr` | 公開重新匯出 |

`check_page(page_no, page_bytes, page_start)` 會在標頭或指標陣列遭截斷、
標頭偏移量無效，或單元格指標超出宣告的內容區域時回報該分頁編號。未知的分
頁型別會保留其原始位元組。指標陣列依鍵順序排列，因此其實體偏移量可能遞增
或遞減。`check_tree` 會檢查傳入的根分頁。`check_freelist` 會循著可用空間
串列主幹鏈檢查，並將其實際數量與宣告長度進行比對。

**對上層邊界。** `BtreeCursor` —— B-tree 內部的具狀態位置；除了透過游標輔助函式與 L4 橋接外，對 VDBE 而言是不透明的。

`binary_search_cells` 接受已排序分頁的單元格數量、目標鍵，以及在指定索引
處讀取單元格鍵的回呼函式。命中時會傳回該索引與 `Equal`。未命中時，會傳回
第一個較大單元格的索引與 `Greater`；若游標應落在結尾之後，則傳回單元格數
量與 `Less`。空分頁會傳回索引零與 `Less`。

`materialize_page(bytes, db_header_offset, budget)` 會讀取單一 B-tree 分
頁上的單元格。請使用資料庫標頭的值呼叫
`compute_local_payload_budget(page_size, reserved)` 來建構 `budget`。第
一頁的偏移量請使用 100，其餘分頁則使用 0。編解碼器會檢查傳入的幾何規格，
並在每個實體分頁尾端保留預留位元組。

`op_column` 透過游標的分頁儲存區讀取所選取的資料表或索引記錄。它會追蹤溢
位分頁、遵守預留尾端位元組（reserved trailer bytes），並依資料庫標頭的
UTF-8、UTF-16LE 或 UTF-16BE 編碼來解碼文字。儲存的 SQL `NULL` 在每個欄位
中皆維持為 null。請使用 `op_rowid` 讀取資料表單元格的有號列識別碼。遺失
分頁、格式錯誤的記錄與無效的游標位置皆會傳回游標錯誤。

`serialize_page` 會依原始分頁大小重新打包已具體化（materialized）的分頁。
對於帶有溢位酬載的單元格，已具體化的單元格包含儲存在該分頁上的位元組，以
及指向第一個溢位分頁的四位元組指標。讀取記錄的其餘部分需要沿著溢位鏈追蹤。
本地酬載長度的選擇同時取決於 B-tree 分頁型別與可用分頁大小。參閱
[SQLite B-tree 分頁格式](https://www.sqlite.org/fileformat2.html#b_tree_pages)

當根分頁的高度改變時，根仍保持在其既有的分頁編號上。在樹成長時，
`apply_balance_decision` 會將 B-tree 內容移入新配置的子分頁。當資料庫使
用預留空間時，請提供目的地分頁緩衝區。在樹收縮時，該操作會沿著根的唯一子
分頁進行。若其內容可容納於根分頁中，結果會包含替換後的根分頁以及要退役
（retire）的子分頁編號；若無法容納，結果則不包含任何分頁變更。傳回的寫入
與退役操作必須在同一個分頁器交易中一併套用。第一頁的資料庫標頭與現有分頁
尾端（trailer）會保留在其原本的實體位置。負責維護校驗和或驗證標籤尾端的
VFS 擴充套件，需自行處理這些尾端所需的任何變更。

VDBE 游標操作 `op_insert` 與 `op_delete` 會寫入已具體化葉分頁的編碼單元
格。插入操作要求完整的單元格必須符合 SQLite 的分頁內格式（on-page format）。
在替換分頁之前，寫入器會驗證其幾何結構、游標位置以及結果所需的空間。第一
頁會保留其資料庫標頭，每個分頁也都會保留其預留尾端。任何需要分裂、兄弟節
點處理、父節點分隔鍵更新或溢位鏈變更的操作都會傳回錯誤，並使已儲存的分頁
保持原狀。

B-tree 設計具備以下不變量：
- B-tree 深度絕不超過 `log_minfanout(table_size)`。
- 在呼叫 `balance()` 之後，所有葉分頁皆具有 ≥ min-local 的填充度，否則即
  為根分頁。
- 溢位鏈皆為無環結構（由 `l3_btree/overflow.vr` 檢查）。
- 單元格排序為全序：依該分頁的定序規則滿足
  `key(cell[i]) < key(cell[i+1])`。

**規範行為的目錄。** `btree_balance_invariant`、`btree_balance_strategy`、
`btree_cell_parse_api`、`btree_seek_op_codes`、`overflow_page_api`、
`master_btree_meta`、`integrity_walker_api`、`bloom_filter_api`。

## L4 — VDBE {#l4-vdbe}

**職責。** 執行 L5 所產生的位元組碼程式。這是一個暫存器 SSA 虛擬機器；
`core/database/sqlite/native/l4_vdbe/opcode.vr` 定義了其指令集。

**`core/database/sqlite/native/l4_vdbe/` 中的模組**

| 檔案 | 用途 |
|------|---------|
| `program.vr` | 已編譯的 `VdbeProgram` 容器——操作碼陣列、常數池、參數映射表、游標描述子 |
| `opcode.vr` | `Opcode` 列舉。每個變體皆內嵌編碼其運算元暫存器／跳躍目標 |
| `register.vr` | `Register` 值型別——`RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | 每個陳述式的游標表——以 `cur_idx` 索引的 N 個槽位；透過 `cursor_table.vr` 橋接至 L3 游標 |
| `cursor_btree_bridge.vr` | 建構於 L3 `PageStore` 之上的分頁支援 VDBE 游標操作（`op_open_read`、`op_rewind`/`op_next`/`op_last`/`op_prev`、`op_rowid`、`op_column`、`op_seek`、`op_insert`、`op_delete`） |
| `cursor_btree_dispatch.vr` | 雙後端游標分派器（`dispatch_rewind`、`dispatch_column`、`dispatch_next`、`dispatch_rowid`），將 `CskBtree` 路由至 `PageStore`，將 `CskEphemeral` 路由至資料列儲存區 |
| `interpreter.vr` | 基於步進（step-based）的擷取-解碼-執行迴圈。`step(&mut VdbeState) → StepResult` 傳回 `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | 位元組碼層級的窺孔最佳化（peephole optimisation）；目前處於停用狀態 |
| `mod.vr` | 公開重新匯出 |

`ABS` 會保留整數與實數引數的儲存類別。對於文字與 blob，它會讀取十進位前
綴並傳回實數；沒有數字前綴的引數則給出 `0.0`。SQL NULL 產生 NULL。由於
`-9223372036854775808` 的絕對值超出有號整數範圍，陳述式會回報
`integer overflow`。

純量形式的 `min` 與 `max` 在任何引數為 NULL 時都會傳回 NULL。它們會依照
SQLite 儲存類別順序比較數字、文字與 blob。整數與實數比較會保留全部 64 個
整數位元。當兩值比較結果相等時，`min` 取最後一個引數，而 `max` 取第一個
引數。例如，`min(7, 7.0)` 傳回實數，而 `max(7, 7.0)` 傳回整數。

`builtins.string_fns` 中的純量函式會保留完整的有號 64 位元範圍。對於包含
`-9223372036854775808` 的整數暫存器，`sql_quote` 會傳回十進位文字，而
`length` 會傳回 20（包含負號）。在 `builtins.datetime_fns` 中，`date_fn`
會將西元零年之前的一年呈現為 `-0001`。`strftime` 中的 `%Y` 格式會將負號
計入其四字元寬度內，並將該年呈現為 `-001`。`%s` 與 `unixepoch` 對於
`1969-12-31 23:59:59.750` 皆會傳回 `-1`。

獨立的 `ssa.builder` 模組會從具型別指令建構控制流圖（CFG）。值 ID 零為保
留值，第一個新配置的值 ID 為一。值可透過 `id()` 與 `kind()` 取得其 ID 與
宣告種類。`SsaProgram.value_count()` 會傳回下一個值 ID。一個區塊（block）
在其入口接受 phi 指令、在主體接受一般指令，並接受一個終結指令
（terminator），因此一個空區塊對 `total_instr_count()` 貢獻一條指令。

`Cfg.try_get_mut(id)` 對於圖外的區塊會傳回 `None`。`get(&id)` 與
`get_mut(&id)` 則要求區塊必須已存在。完成（finalizing）建構器時會檢查每
個後繼者並計算前驅者清單。可透過
`prog.graph().get(&id).predecessor_count()` 與 `predecessor_at(index)`
讀取這些清單。

`ssa.dominator.build_dom_tree(prog.graph())` 會讀取目前的終結指令並從入
口沿著後繼邊追蹤。每個可到達的區塊都會支配（dominate）自己。
`immediate_dominator(&id)` 對於入口、不可到達區塊或未知 ID 皆傳回 `None`。
當 `id` 支配某個區塊的可到達前驅者之一，且不嚴格支配該區塊本身時，該區塊
會出現在 `frontier_of(&id)` 中。回邊（backedge）可能會讓迴圈標頭出現在自
己的支配邊界（frontier）中。不可到達區塊與未知 ID 的支配邊界為空，且不支
配任何區塊。

獨立的 SSA 最佳化器 `ssa.optimizer.optimize_ssa(&mut prog)` 會反覆執行死
碼消除（dead-code elimination）與跳躍穿線（jump threading），直到兩項
pass 皆回報零次編輯為止。被結果資料列、回呼函式、分支條件與返回位址所使
用的值，會使其遞移定義（包括迴圈攜帶的 phi 輸入）保持活躍。

跳躍穿線會將值為零的整數條件摺疊至其 false 分支，將任何其他值摺疊至其
true 分支。null 條件則走 false 分支。移除一條邊時，也會從目的地區塊的每
個 phi 中移除該邊的輸入；當兩個分支指向同一個區塊時，共享的輸入則會保留。
穿線一個空跳躍鏈時，會保留提供每個 phi 值的前驅者。

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` 會為 SSA 定義指派暫存器，
並為分支的兩個方向發出明確的目標位置。當進入邊執行時，phi 輸入會一併被複
製，包括交換兩個值的向後邊。未定義的運算元或遺失的 phi 輸入會中止降階
（lowering）。該轉換器亦會拒絕無法執行的指令，包括游標側出口（cursor
side exits）、彙總操作與副程式返回。

**對上層邊界。** `VdbeState`（程式計數器 + 暫存器檔案 + 游標表）加上
`step()` 驅動程式。L6 呼叫 `step()` 並為每筆結果資料列取得
`Row(reg_start, n_cols)`。

**StepResult 形狀**（鏡像於目錄 `stmt_busy_api`）：

```verum
public type StepResult is
    | Done                       // 已抵達 OP_Halt(0)
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // 協程邊界；呼叫端可重新進入
    | ExecError(code: Int, msg: Text);
```

**不變量。**
- 直譯器在面對格式錯誤的程式時絕不會 panic——無效的暫存器參考／越界的跳躍
  皆傳回 `ExecError`。
- 帶錯誤停止（halt-with-error）一律會回滾使用中的交易（此不變量位於 L1
  的 actor 協定中）。

**規範行為的目錄。** `vdbe_register_model`、`vdbe_subprogram_api`、
`explain_opcode_dump`、`progress_handler_api`。

## L5 — SQL 前端 {#l5-sql-frontend}

**職責。** 將 SQL 文字轉換為 VDBE 程式。採用經典的六階段管線：
**詞法分析器（lexer）→ 語法分析器（parser）→ AST → 解析器（resolver）→ 規劃器（planner）→ 程式碼產生器（codegen）**。

**`core/database/sqlite/native/l5_sql/` 中的模組**

| 檔案 | 用途 |
|------|---------|
| `lexer.vr` | 手寫 DFA 詞法記號產生器；產出帶有 span 的 `Token`；支援關鍵字、識別字、數值常值、單引號字串、雙引號識別字、方括號、參數（`?`、`?N`、`:name`、`@name`、`$name`） |
| `ast.vr` | 完整 AST：`SqlStatement`（23 個變體：`SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA 等）、`Expr`（19 個變體）、`JoinClause` |
| `parser/stmt.vr` | 頂層陳述式分派 |
| `parser/ddl.vr` | CREATE / DROP / ALTER（table、index、view、trigger） |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT（FROM、WHERE、GROUP BY、HAVING、ORDER BY、LIMIT、複合查詢） |
| `parser/expr.vr` | 運算式的 Pratt 語法分析器；優先順序表鏡像 `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA、BEGIN / COMMIT / ROLLBACK、EXPLAIN |
| `parser/token_stream.vr` | 前瞻（lookahead）記號游標 |
| `resolver.vr` | 名稱解析：欄位參考、資料表別名、結構描述查詢；產出帶有親和性與欄位型別的完全解析 AST |
| `planner.vr` | 基於成本的規劃器。選擇索引或全表掃描、連接順序、具體化策略。鏡像目錄 `where_loop_cost_model`、`subquery_materialization_api`、`automatic_index_pragma` |
| `access_planning.vr` | 純述詞對 `AccessPlan` 的分析器（`plan_access`、`full_scan_plan`、`RangeOp`），在重組殘餘述詞的同時選擇 rowid 查詢、索引定位、範圍掃描、覆蓋掃描或全表掃描 |
| `plan_passes.vr` | 內建 `PlanNode` 重寫（`flatten_project_chains`、`merge_filter_chains`、`limit_pushdown_unsorted`、`unwrap_distinct_unique`）與不動點管線執行器 |
| `cost_annotated.vr` | 帶成本標註的計畫包裝器，為 `PlanNode` 樹附加選擇率與資料列數估計 |
| `codegen.vr` | 程式碼發射器。走訪已解析的 AST 並發出帶有可重定位跳躍目標的操作碼 |
| `compile.vr` | 頂層管線驅動程式——`compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | 公開重新匯出 |

`run_plan_passes(plan, standard_pipeline(), max_iter)` 會在具所有權的
`PlanNode` 上執行四種內建重寫。它會傳回結果計畫與一份 `PlanPassReport`。
該報告統計已完成的掃描輪次（`iterations`）、個別 pass 呼叫次數
（`passes_run`）與回報的編輯次數（`total_edits`）。若有一輪的編輯次數為
零，執行即結束。當 `max_iter` 為零或負數時，上限預設為八輪。例如，兩個具
相同資料列寬度的相鄰 `DISTINCT` 節點會合併為一個；位於 `DISTINCT` 之上的
`LIMIT` 仍維持在其上方，以保留在套用限制之前哪些資料列符合資格。

`standard_pipeline()` 會傳回一個 `List<PlanPass>`。`PlanPass` 變體命名了
每種內建重寫，而 `PlanPass.Custom` 則接受同步的 `PlanPassFn`。
`PlanPassSequence` 的兩種標準實作接受 `List<PlanPass>` 或
`List<PlanPassFn>`。每一個 pass 會消耗目前的 `PlanNode`，並傳回下一個計
畫與其編輯次數。

針對函式清單，請在建構清單前為回呼函式標註 `PlanPassFn` 型別。此 pass 在
每次呼叫時回報七次編輯，因此兩輪的上限會得到十四次編輯。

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

透過共享參考比對 `Expr.ELit(SqlLiteral.LInt(value))` 時，`value` 參考至
整數酬載。請使用 `*value` 來讀取它。例如，在消除冗餘 `DISTINCT` 後，包含
資料列 `3` 與 `8` 的計畫會在第二列保留 `8`。在原生 macOS 上，直接將參考
用於 `value + 0` 等算術運算可能會產生錯誤的結果。

`planner_cost` API 接受個別欄位的觀測值。使用
`table_stats_default(table_name, row_count)` 建立 `TableStats`，接著呼叫
`record_column_distribution(column_name, distinct, null_rows)`。兩個計數
皆必須為非負數。NULL 計數最高可達資料表的總列數，相異計數最高可達非 NULL
列數。無效的計數會傳回 `false` 並保留先前的量測值。相等性估計會使用正數
相異計數的倒數；缺少或為零的相異計數則使用預設估計值 0.1。`planner_cost`
底下的兄弟模組提供了 `AccessMethod` 成本估計器（`cost`：全表掃描、rowid 查
找、索引定位、索引範圍掃描、覆蓋索引）、述詞選擇率組合子（`selectivity`：
`estimate`、`and_select`、`or_select`、`not_select`、
`estimate_conjunction`）、貪婪與小規模 N 動態規劃連接排序器
（`join_order`：`greedy`、`dp_choose`），以及結構化查詢計畫樹
（`explain`：`ExplainBuilder`）。SQL 編譯器目前
會為每次編譯建立一個空的統計目錄。

針對已排序的 STAT4 樣本，`Stat4Histogram.estimate_lt(key)` 會傳回嚴格小
於精確樣本鍵之已記錄資料列數量。在兩個樣本之間，它會使用小於或等於較早樣
本的資料列數量。`estimate_range(lo, hi)` 包含下界並排除上界。

在 rowid 資料表上，針對未被遮蔽的 `rowid`、`_rowid_` 或 `oid` 的相等條件
可使用 rowid 查找。單一 `INTEGER PRIMARY KEY` 欄位亦為 rowid 的別名。
SQLite 比對這些識別字時不區分 ASCII 大小寫。當索引提供 `WHERE` 條件的一
部分時，存取規劃器會依原始碼順序保留剩餘的 SQL 運算式，包括其運算子、限
定欄位名稱與子查詢。

**對上層邊界。** `VdbeProgram`（完整的 VDBE 程式）加上 `CompileError`（結構化診斷資訊）。

**規範行為的目錄。** `numeric_literal_parser_api`、`keyword_check_api`、
`identifier_quote_api`、`expr_precedence_api`、`expr_affinity_resolver`、
`expr_const_folding`、`expr_decorrelation`、`expr_in_subquery_api`、
`union_all_flatten_api`、`subquery_materialization_api`、
`pushdown_filter_api`、`prefix_like_opt`、`compound_select_api`、
`window_frame_api`、`window_partition_api`、`cte_api`、
`recursive_cte_queue`、`upsert_api`、`returning_clause_api`、
`generated_col_api`、`virtual_column_api`、`partial_index_api`、
`expr_index_api`、`alter_table_api`、`view_variants_api`、
`trigger_action_api`、`conflict_clause_api`、`limit_clause_validator`、
`order_by_term_api`、`like_escape_clause_api`、
`null_safe_compare_op_api`、`between_op_api`、`null_op_api`、
`glob_pattern_api`、`regexp_fn_api`、`iif_three_arg_fn`、`format_fn`。

### 約束描述子 {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` 定義了 CHECK、NOT NULL、
UNIQUE、PRIMARY KEY、FOREIGN KEY 與產生欄位（generated columns）的結構描
述記錄。它們的欄位皆為公開。使用 `constraint_set_new()` 可從空的約束清單
與缺少主鍵的狀態開始。透過建構函式建立的 CHECK、NOT NULL、UNIQUE 或
PRIMARY KEY 描述子預設以 `OcAbort` 啟動；設定其 `on_conflict` 欄位即可選
擇其他策略。

`constraints.conflict` 模組會以不區分 ASCII 大小寫的方式解析五種策略名稱。
未知的名稱會產生 `Maybe.None`。`decision_for` 會將 ABORT 與 FAIL 映射為
陳述式錯誤、IGNORE 映射為略過資料列、REPLACE 映射為替換，以及 ROLLBACK
映射為交易回滾。兄弟模組 `constraints.enforce` 公開了 `enforce_check`、
`enforce_not_null`、`enforce_unique`、`enforce_primary_key` 與
`enforce_foreign_key`，在條件滿足時傳回 `Maybe.None`，否則傳回經由描述子
的 `OnConflict` 策略（外部索引鍵則為 `OcAbort`）路由的
`Maybe.Some(ViolationDecision)`。

### ALTER TABLE 操作 {#alter-table-operations}

`core.database.sqlite.native.alter` 將結構描述驗證與執行分離。請使用
`validator.snapshot_new()`、`column_shape` 與 `table_shape` 建構驗證快照。
對已有資料的資料表標記 `mark_non_empty()`，使驗證能夠拒絕新增沒有預設值
的 `NOT NULL` 欄位。

將來自 `op` 的操作傳遞給 `engine.engine_new`。在每次 `step` 中，提供快照
與一個 SQL 執行器。引擎會為資料表與欄位名稱加上引號，並將內嵌引號加倍跳
脫。執行器在成功時傳回 `Maybe.None`，失敗時傳回 `Maybe.Some(message)`。
成功執行會產生結構描述差異（schema delta）。驗證失敗會略過執行，而處於終
止狀態的引擎會忽略後續步驟。執行器決定資料庫接受哪些 SQL 陳述式。

若要取得影響報告，請將差異與 `delta.dependent_object` 值的清單傳遞給
`delta.report_for`。報告會揭露受影響物件的數量，並透過 `add_hint` 與
`rewrite_hint_count` 記錄重寫建議。

### R-tree 範圍查詢 {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` 提供一個獨立的記憶體內空間索引。
使用 `tree.rtree_new(dimensions)` 建立一至五維的樹。插入一筆列 ID 時需搭
配相同維度的邊界框（box）。維度不符或空邊界框的插入會在樹被修改前失敗。

`search(&box)` 會傳回其邊界框與探測框重疊的列 ID，包括邊界相觸的框。當節
點分裂或資料列被刪除時，索引會維護每個子節點的邊界框。由座標述詞建構的查
詢會提供候選項目。例如，要求起始於 1 或以下且結束於 10 或以上的資料列必
須包含 1。在 1 處進行探測會找出候選項目，接著呼叫端在接納該列前會檢查兩
個端點。同一端點上互不相容的邊界會產生空結果。

### FTS5 倒排索引虛擬資料表 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` 橫跨七個模組實作了虛擬資料表全文檢索堆疊：

- **`tokenizer`** —— `Fts5VtabTokenizer` 協定與四種內建斷詞器：`simple_tokenizer`（ASCII 標點符號分割 + 大小寫摺疊）、`porter_tokenizer`（字尾詞幹提取）、`unicode61_tokenizer`（UTF-8 感知並支援選用的附加符號移除）與 `trigram_tokenizer`（用於子字串搜尋的重疊 3-gram）。
- **`segment`、`index` 與 `merger`** —— 不可變的已排序 `(term → posting_list)` 區段（`segment_from_tokens`、`segment_lookup`、`segment_merge`），於 `Fts5Index` 內依層級組織（`add_document`、跨區段 `lookup`），並透過 `compact_step` 與 `compact_to_fixpoint` 提升已滿層級以限制查找扇出（fan-out）。
- **`query`、`dml` 與 `functions`** —— 遞迴下降 `MATCH` 語法分析器與執行器（`term`、引號片語、`AND`、`OR`、`NOT`、`NEAR(N)`），具備 BM25 相關性評分（`rank_bm25`、`bm25_for_row`）、`highlight` / `snippet` 摘要片段，以及透過 `delete_row` 與 `optimize` 進行的 `TombstoneSet` 回收。

## L6 — 工作階段 {#l6-session}

**職責。** 每個連線的狀態——已開啟的 VFS 檔案、分頁器控點、結構描述快取、
交易狀態，以及預備陳述式（prepared-statement）快取。

**`core/database/sqlite/native/l6_session/` 中的精選檔案**

| 檔案 | 用途 |
|------|---------|
| `connection.vr` | `SqliteNativeConnection` 聚合：`SqliteFile` + `Pager` + `SchemaCache` + `TxState`（`TxMode`）+ 每連線 pragma 集合 |
| `statement.vr` | `PreparedStatement` 擁有已編譯的程式、執行狀態與參數綁定 |
| `statement_lifecycle.vr` | 綁定值、步進走訪資料列、檢視其欄位、重設或終結（finalize）陳述式 |
| `sql_value.vr` | 一等 `SqlValue` 儲存類別值、`ColumnType` 標籤、SQLite 型別強制轉換與 UTF-16 輔助函式 |
| `sqlite_schema_parser.vr` | 將五欄位的 `sqlite_schema` 資料列解碼為 `TableMeta` 與 `IndexMeta` 目錄項目 |
| `statement_cache.vr` | 以 SQL 文字為鍵、依 `SchemaCache` 世代失效的有界 LRU 預備陳述式快取 |
| `schema_cache.vr` | 資料表／索引／觸發器／檢視表的記憶體內目錄；在 DDL 時重建；具每交易快照 |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` —— 在多陳述式交易之間同步游標位置 |
| `mod.vr` | 公開重新匯出 |

每個連線皆擁有其交易與資料列回呼函式。提交掛鉤（commit hook）可傳回
`CdAbort(reason)`；此時連線會回滾、呼叫一次其回滾掛鉤，並將
`IoFailure(reason)` 傳回給呼叫端。提交槽位為空的連線則直接繼續提交。

`UpdateHook.on_update(op, db, table, rowid)` 會取得資料庫與資料表名稱的
所有權。L6 橋接層會在已完成的陳述式發布其資料列時傳遞記錄下來的變更。
`hooks_api.engine.HooksEngine` 中的不透明註冊會儲存一個數值使用者資料控
點。`install` 會傳回該事件種類先前的控點。分派器接受包含可執行回呼物件的
`HookCallbacks` 登錄表。

每個連線皆有一個區分大小寫的擴充資料登錄表。使用
`connection.registry_mut().client_data_mut()` 搭配
`sqlite3_set_clientdata(name, handle, destructor)` 來註冊具名的 `Int64`
控點。解構函式為可選的 `fn(Int64)`。替換控點、清除名稱或卸除連線時，都會
以被釋放的控點呼叫該解構函式一次。傳入零會清除該名稱。對於不存在的名稱，
`sqlite3_get_clientdata` 傳回零。新的註冊會向呼叫端回報配置錯誤。

`load_schema_from_rows` 會從五欄位的 `sqlite_schema` 資料列載入資料表與
檢視表項目。它會解析儲存的 CREATE 陳述式、檢查物件名稱與種類，並要求資料
表的根分頁必須為正數、檢視表則為零。資料表會在提供的結構描述名稱下保留其
解析後的欄位、主鍵與 DDL。格式錯誤的陳述式或不一致的目錄項目會遞增報告的
解析錯誤計數。

位置綁定從 1 開始編號。當有資料列可用時，`step_one` 會傳回 `SoRowReady`。
請在下次步進之前讀取其以 0 為基底的欄位。在該視窗之外或傳入無效索引時，
`column_value` 會傳回空（null）暫存器。欄位名稱與宣告型別在步進之前即可
取得。無效的中繼資料索引會傳回空文字。

`reset(&mut stmt, false)` 會倒回執行並保留已綁定的值。
`reset(&mut stmt, true)` 則會將它們清除為 SQL NULL。`finalize` 會釋放執
行狀態與綁定。後續的綁定、重設與終結操作都會傳回 `LeAlreadyFinalized`，
且 `step_one` 會傳回 `SoErrored`。

`next_stmt.StmtList` 會依註冊順序追蹤存活的陳述式控點。零為保留值。
`sqlite3_next_stmt(&list, 0)` 傳回第一個控點，而傳入最後一個控點或未知控
點時則傳回零。終結其中一個控點時，會保留其餘控點的順序。`walk_all` 會造
訪每個存活的控點一次。

`iter.collect_all` 會將陳述式控點傳遞給資料列回呼函式，並透過
`rows_yielded()`、`steps_taken()` 與 `busy_count()` 傳回計數器。若發生忙
碌（busy）結果，則會結束這次收集嘗試。對已終止的 `StmtCursor` 進行步進會
傳回 `RawMisuse`，而不會再次呼叫宿主端。

`ViewStore.lookup` 會傳回具所有權的檢視表定義。編輯其別名不會影響已儲存
的定義。在重複項目上使用 `if_not_exists` 會保留第一個定義，而 `names()`
會依插入順序傳回檢視表名稱。`BuildManifest.has_feature` 會檢查資訊清單中
記錄的確切功能名稱。`core.database.sqlite.native.distribution.features.feature_lookup` 則接受 ASCII 大小寫變體。

`limits` 模組為回報使用量的呼叫端提供配額追蹤器。將維度、上限與策略傳遞
給 `policy_config`，然後使用 `LimitTracker.configure` 註冊設定。等於上限
的值是被允許的。超過上限時，寬容策略會記錄並允許每次違規，嚴格策略會拒絕
之，而軟警告策略則會在拒絕該維度後續違規前發出一次警告。重新設定會保留目
前的值與違規計數。`reset_running_values` 會清除使用量總計。
`rearm_soft_warn` 會清除軟警告維度的違規計數。兩項操作皆會保留違規日誌。

`attach_detach_api` 目錄在記憶體中追蹤輔助結構描述。將具所有權的指令傳遞
給 `AttachEngine.attach`。使用 `get` 查找與使用 `detach` 移除皆使用相同
的不區分 ASCII 大小寫比對。成功的查找會借用原始別名、檔案名稱與 URI 旗標。
名稱 `main` 與 `temp` 為保留字。被拒絕的操作會保留目錄及其計數器。

`hash_api.table` 模組將識別字名稱映射至 `Int64` 控點。它會在每次映射操作
前摺疊 ASCII 字母 A–Z，並保留所有其他字元。`find_value` 與 `remove` 傳回
`Maybe<Int64>`，因此儲存的零可與不存在的鍵區分。替換控點不會改變插入計數。
成功的移除會遞增移除計數一次。

**交易模式。** `TxState` 追蹤 `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`。狀態轉換符合
SQLite 的經典語意：

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate（保留寫入鎖）
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive（取得獨佔鎖）
Deferred    ──首次寫入───────▶ Immediate
Immediate   ──結構描述變更───▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**規範行為的目錄。** `txn_state_api`、`db_filename_api`、
`db_readonly_api`、`db_release_memory_per_conn_api`、`db_cacheflush_api`。

## L7 — 公開 API {#l7-public-api}

**職責。** 應用程式所見的精簡外觀介面（facade）。將 L6 錯誤映射為使用者
可見的 `DbError`，持有能力門檻（`CmRead` / `CmWrite` / `CmAdmin`），並在
prepare-step-finalize 週期之上提供符合人體工學的 `execute` /
`query_first_row` / `query_all` 捷徑。

**檔案。** `core/database/sqlite/native/l7_api/`。

| 檔案 | 用途 |
|------|---------|
| `database.vr` | `Database` 聚合；`open_memory_db`、`open_readonly`、`open_readwrite`、`open_admin`、`open_path*`；高階操作介面 |
| `transaction.vr` | 仿射（affine）`SqliteTransaction` 控點與 `TxKind`。具作用域的 `Database.with_transaction` 操作與其工作階段位於 `database.vr` 中。 |
| `backup.vr` | 線上備份——仿射 `BackupSession`、`backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`、`clear_commit_hook`，以及 `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | 針對 `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }` 的具型別 `pragma_get` / `pragma_set`；具型別包裝函式 `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | 漸進式 BLOB I/O——`blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`、記憶體內與檔案支援的建構函式，以及能力限縮（capability narrowing） |
| `hook_registry.vr` | 獨立的回呼登錄表，支援每個事件多個訂閱者 |
| `capability.vr` | `ReadCap`、`WriteCap` 與 `AdminCap` |
| `mod.vr` | 公開重新匯出 |

`hook_handle_registry_new()` 會建立一個獨立的登錄表。每次註冊都會傳回作
用域限定於該登錄表的控點。即使兩個登錄表針對同一事件核發了相同的槽位編號，
`is_live` 與 `unregister` 仍會拒絕來自另一登錄表的控點。移除訂閱者時，其
他控點仍保持有效。提交回呼會依註冊順序執行，任何一項否決都會中止綜合決策。

`open_memory_readonly()`、`open_memory_readwrite()` 與
`open_memory_admin()` 會分別傳回具備讀取、寫入與管理權限的具型別連線。檔
案支援的對應函式為 `l7_api` 中的 `open_typed_readonly(path)`、
`open_typed_readwrite(path)` 與 `open_typed_admin(path)`。管理者可呼叫
`demote_to_write()` 或 `demote_to_read()`。寫入者可呼叫
`demote_to_read()`。每次呼叫會消耗原連線並以較窄的模式保留其工作階段。共
享的 `as_untyped()` 借用會將相同模式暴露給 `ensure_writable()` 與
`ensure_admin()`。讀取連線從這些防呆檢查會傳回 `NotWritable` 與
`NotAdmin`。寫入連線可通過寫入檢查，並從管理檢查傳回 `NotAdmin`。

**對上層邊界。** `Database`、`PreparedStatement`、`SqliteTransaction`（由 `core.database.sqlite` 重新匯出為 `Transaction`）、`BackupSession`、`PragmaValue` 與 `SqliteApiDbError`；八個掛鉤協定（`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` / `AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`）位於 `core.database.sqlite.native.ext.hooks`。

`open_v2.target.parse_target(filename, uri_enabled)` 目錄會將空名稱分類
為暫存（temporary），將精確名稱 `:memory:` 分類為記憶體內（in-memory）。
啟用 URI 處理時，小寫 `file:` 前綴會選擇 URI。傳回的目標會保留其原始
UTF-8 文字，包含跳脫字元與查詢參數。
`filename_api.filename.new_handle(path)` 會建構慣例的附屬檔案（sidecar）
名稱。`filename_api.engine` 中的 `sqlite3_filename_*` 存取子會傳回具所有
權的文字，在控點離開作用域後仍可使用。
[SQLite URI 檔案名稱](https://www.sqlite.org/uri.html) ·
[開啟目標](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` 辨識三種 SQLite 存取模式：
`SQLITE_OPEN_READONLY`、`SQLITE_OPEN_READWRITE` 以及
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`。這三個位元的其他組合會傳回
`AmInvalid`。`open_v2.flags.is_valid` 亦會拒絕互斥的 mutex 或 cache 選項。
`OpenResult.OrOpened` 揭露 `handle` 與 `target` 欄位。
`OpenResult.OrFailed` 揭露擴充的 `code` 與 `reason`。
`result_extended_code` 在成功時傳回零，失敗時傳回數值擴充代碼。
[SQLite 開啟旗標](https://www.sqlite.org/c3ref/open.html)

`filename_api.engine.sqlite3_uri_boolean` 與 `sqlite3_uri_int64` 存取子
在鍵不存在時會傳回呼叫端提供的預設值。整數存取子接受涵蓋 `Int64` 上下限
的有號十進位值，以及諸如 `0xffffffffffffffff`（−1）的十六進位字組。無效
與溢位的值會傳回預設值。布林存取子不區分 ASCII 大小寫辨識 `yes`、`true`、
`on`、`no`、`false` 與 `off`。當文字以數字開頭時，目錄遵循其 SQLite
3.45.0 相容目標，測試可納入 `Int32` 的非負整數前綴之低位元組。溢位的數字
前綴則傳回 false。例如，`22tail` 為 true 而 `256` 為 false。獨立的
`uri_param_decode_api.decoder` 使用相同的轉換規則。
[SQLite URI 參數值](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` 將結構描述名稱映射至
呼叫端提供的不透明檔案位址。重複註冊會保留原始位址。查找會傳回具所有權的
控點，對於未知的結構描述或已註冊的零位址，其 `file_ptr()` 為零。移除註冊
會保留先前傳回的控點值不變。VFS 控制底層檔案物件的生命週期。
[檔案物件登錄表](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

`schema_version_api.engine.VersionEngine` 目錄將結構描述 cookie、使用者
版本（user version）與應用程式 ID 建模為有號 32 位元標頭字組。
`bump_schema_version()` 會在 `ddl_commits()` 中計算一次可寫入的結構描述
變更。cookie 會從 2147483647 迴繞至 −2147483648。唯讀引擎會保留這三個字
組，並在呼叫兩個設值方法時傳回 `SoReadOnly`。在可寫入模式下，傳入
`set_user_version` 或 `set_application_id` 的超限整數會儲存為零，以符合
SQLite 的十進位 PRAGMA 指派行為。
[SQLite 資料庫標頭](https://www.sqlite.org/fileformat2.html#the_database_header)

獨立的 `bind_blob_v2.engine` 與 `bind_text_v2.engine` 會追蹤在每個以 1
為基底的參數槽位所註冊的規格。在兩個引擎中，`bound_size(index)` 對於已綁
定的零長度值傳回 `Some(0)`，對於空槽位或越界槽位傳回 `None`。對於文字，
註冊長度 `-1` 表示要求 NUL 結尾。重新綁定會替換該槽位，而 `clear(index)`
僅清除該槽位。被拒絕的綁定會遞增 `rejection_count()` 並保留先前的綁定。

獨立的 `bind_zeroblob.engine` 依以 1 為基底的參數索引儲存每個填零 BLOB
的大小。`bound_size(index)` 對於空 BLOB 傳回 `Some(0)`，清除該參數後則傳
回 `None`。負數的有號 32 位元大小會綁定空 BLOB。使用 64 位元大小時，
`bind_with_budget` 會在替換綁定前檢查連線目前的長度限制。過大的請求會傳
回 `SQLITE_TOOBIG` 並保留先前的值。

`core.database.sqlite.native.unlock_notify` 中的獨立佇列會追蹤哪些連線正
在等待每個阻塞者（blocker）。使用
`UnlockNotifyEngine.sqlite3_unlock_notify` 註冊請求。成功時傳回零，若請
求會造成等待循環則傳回六（`SQLITE_LOCKED`）。呼叫
`cancel_request(blocked)` 會移除該連線的註冊。`blocker_released` 會移除
該阻塞者的所有註冊並傳回其數量。其他阻塞者的註冊仍會留在佇列中。

在 macOS 上，對整數值設定子型別與綁定旗標後，原生程式碼可能會傳回錯誤的
`sqlite3_value_int64`。在獨立的 `DbHandle` 上依序執行結構描述名稱、檔案
名稱與唯讀查詢，也可能會終止原生程式。直譯器則能傳回正確的整數酬載並完成
這些結構描述查詢。

`core.database.sqlite.native.changes.counter` 中的獨立連線計數器使用
`record_statement(direct_rows)` 記錄已完成的寫入。使用
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)` 可將觸發
器與外部索引鍵（foreign-key）的寫入納入總計。讀取操作會保留上一次已完成
陳述式的計數不變。後續若執行影響零列的更新，則會將其設為零。若要處理超過
有號 32 位元範圍的計數，請使用兄弟模組 `engine` 中的 `sqlite3_changes64`
與 `sqlite3_total_changes64`。`snapshot_of` 會一併擷取陳述式計數、總計與
最後插入的 rowid。
[SQLite 陳述式計數](https://www.sqlite.org/c3ref/changes.html)
與[連線總計](https://www.sqlite.org/c3ref/total_changes.html)。

`core.database.sqlite.native.status` 中的獨立收集器接受來自呼叫端的事件
與量測值。`ProcessStatus.note_allocation` 接受請求大小與配置器計費的大小。
釋放該配置會同時減少使用中的位元組數與未完成計數。讀取並重設行程計數器會
傳回其先前的峰值，並從目前的值開始下一個區間。配置請求與語法分析器深度峰
值則從零開始下一個區間。
[SQLite 行程計數器](https://www.sqlite.org/c3ref/c_status_malloc_count.html)。

`core.database.sqlite.native.free_api` 中的配置模型會傳回不透明控點。
`FreeEngine.sqlite3_msize` 會讀取控點所請求的大小。
`FreeEngine.snapshot()` 會依序傳回未完成位元組數、成功配置次數、釋放次數
與調整大小次數。超出已設定硬性上限的調整大小操作會保留原始控點與其計帳資
訊。

`core.database.sqlite.native.db_release_memory_api` 中的每連線模型同時計
算已佔用的 lookaside 槽位與可釋放的分頁快取位元組。
`DbReleaseEngine.sqlite3_db_release_memory()` 會排空兩者。使用
`released_bytes()` 可讀取累計位元組數。在有更多記憶體可供釋放之前，第二
次排空不會改變該計數。

`cksm_file` 驗證模型會記錄分頁檢查的結果。
`CksmEngine.verification_status()` 會借用最新的狀態。將其傳遞給
`status.is_ok` 或 `status.corrupt_count` 即可檢查結果。包含損毀分頁的報
告會傳回 `SQLITE_CORRUPT`（11）並記錄這些分頁。

獨立的 `deserialize` 引擎會拒絕空影像或非正數的分頁大小。在具有正數分頁
大小的非空影像上，唯讀旗標的優先順序高於可調整大小旗標。

`core.database.sqlite.native.soft_heap` 中的堆積策略會一次追蹤未完成位元
組數。軟門檻會觸發回收回呼；即使該回呼未釋放任何記憶體，配置仍可能成功。
硬門檻則會拒絕在回收後仍會超出上限的配置。在拒絕時，未完成使用量會扣除實
際回收的位元組數。

在 `memory_stats.engine` 中，
`sqlite3_memory_highwater(&mut counter, true)` 會傳回先前的峰值並將其重
設為目前使用量。對任一堆積上限設值函式傳入負引數則會讀取目前的上限。
[SQLite 堆積上限](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
與[配置器統計資料](https://www.sqlite.org/c3ref/memory_highwater.html)。

`core.database.sqlite.native.release_memory_global` 追蹤呼叫端提供的位元
組預算。使用 `engine.new_engine()` 建立 `ReleaseEngine`，並以
`set_reclaimable` 設定其可用位元組數。負預算會變為零。`request.from_int`
會建立請求並將非正數值視為零。`sqlite3_release_memory(&request)` 會傳回
請求與可用位元組數之中的較小值，並從預算中扣除該數量。`released_bytes()`
回報累計釋放的位元組數。`call_count()` 包含釋放零位元組的請求。

當有 50 位元組可用時，零位元組的請求會釋放零位元組；隨後的 20 位元組請求
會釋放 20 位元組並剩下 30 位元組可用。

`DbStatus.read` 會傳回一個序對（pair）。lookaside 配置命中次數與兩種未命
中原因會出現在第二個分量；分頁器快取命中、未命中與寫入次數則出現在第一個
分量。`read_and_reset` 會清除選取的事件計數並傳回其先前的值。記憶體讀數
則持續回報即時的位元組計數。對於 `StmtStatus` 中的八個事件選擇器，兩個方
法皆傳回單一計數。重設排序計數不會影響執行次數計數。
[SQLite 連線計數器](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
與[預備陳述式計數器](https://www.sqlite.org/c3ref/stmt_status.html)。

`core.database.sqlite.native.session.recorder` 中的記憶體內記錄器會從
`take_changeset()` 傳回一個 `ChangeSet` 並開啟新的集合。`entries()` 會依
序借用已記錄的事件。每個 `Change` 會揭露其操作、資料表名稱、主鍵，以及舊
的與新的欄位值。`iter()` 會傳回獨立擁有所有權的事件清單。

將可變的衝突解析器傳遞給 `session.apply.apply` 以處理變更集（changeset）。
儲存區回呼與解析器會依記錄順序借用每個事件。有狀態的解析器可保留資料表名
稱或具所有權的快照，並在變更集離開作用域後進行檢視。報告會統計已套用、已
略過與已替換的事件數量。每個決策都會記錄該事件發生了什麼事（包含省略）。
中止操作會在下一個事件之前停止。

複寫生產者（replication producer）會為每個已註冊的複本（replica）維護一
個獨立的寄件匣（outbox）。確認一個已排隊的位置會從該寄件匣移除其前綴；未
來的位置會遭到拒絕。排空一個複本不會影響其他複本對其各自消費者的可用性。
消費者會在提供的分頁套用器成功後記錄位置與世代，因此失敗的寫入可以重試。兄弟複寫模組定義了 `ReplicationRole` 晉升狀態轉換（`Primary ↔ Standby`、`Replica → Primary`、`Standby → Primary | Replica`，且 `Witness` 維持鎖定）、交握驗證（`protocol.validate_hello`），以及訊框／時間延遲嚴重程度追蹤（`lag.LagTracker`）。

工作階段的 `patch.from_changeset` 會將更新後的欄位投影至修補儲存格
（patch cells）。包含 `None` 的儲存格會保留已儲存的值；包含
`Some(Register.RNull)` 的儲存格則會寫入 SQL NULL。在 `session.combinator` 中，`invert` 會反轉事件順序並交換舊與新的資料列值，而 `concat`、`strip_table` 與 `filter` 則會在記憶體內組合、修剪並依述詞篩選變更集。

使用者自訂 SQL 函式與可載入 cog 擴充功能位於 `core.database.sqlite.native.ext` 底下：`fn_flags` 提供 `flags_default`、`flags_pure`（具確定性 + 無害）與 `flags_random`（僅限直接呼叫）；`scalar` 定義了 `ScalarFn` 與 `ClosureScalar`；`aggregate` 定義了帶有關聯 `type State` 的 `AggregateFn`（`CountAll`、`SumInt`、`MaxInt`、`Concat`）；`window` 定義了感知視窗框的 `WindowFn`（`RowNumber` 以及支援 `step_forward` 與 `step_back` 的滑動 `WSum`）；而 `loadable.LoadGate` 則將 Verum-cog 擴充進入點置於明確啟用開關之後加以把關。

內建 SQL 函式與 L4/L5 並列，位於 `core.database.sqlite.native.builtins` 底下：`registry` 是單一線路代碼權威（`ScalarKind`、`kind_code`/`kind_from_code`、`kind_from_name`、`Arity`、`AggregateKind`），而 `dispatch.eval_scalar` 透過限定呼叫將 VDBE `ScalarFn` 操作碼路由至 `string_fns`、`numeric_fns`、`math_fns`、`meta_fns` 與 `datetime_fns`，並與 `aggregate_fns`、`window_fns` 以及 `json_fns`/`json_path` 並肩運作。建置期功能開關與版本中繼資料位於 `distribution/{version, features, manifest}` 下（預設停用 `ENABLE_LOAD_EXTENSION`），而內建虛擬資料表（`vtabs/{protocol, index_info, registry, generate_series, csv, dbstat, json_each, pragma_table, rtree}`）則在 `Register` 之上實作同步游標協定。

應用程式也可在來自 `core.database.sqlite.native.observability.registry`
的 `MetricRegistry` 中記錄量測值（使用來自 `metric` 的 `MetricObsCounter`、
`MetricObsGauge` 以及依延遲分桶的 `MetricObsHistogram`）。兄弟模組
`exporter` 提供 `prometheus()`（Prometheus 文字呈現格式）、`json_lines()`
（每個指標一個 JSON 物件，保留引號、反斜線、控制字元與 Unicode），以及
`otlp()` / `otlp_export`（結構化的 `OtlpDataPoint` 記錄）。針對 span
關聯，`observability.span` 提供 `TraceCtx`、`TracingSpan` 與
`BufferingSink`。

### 觸發器、線上備份與確定性模擬 {#triggers-backup-dst}

另有三個子系統在核心 L0–L7 堆疊旁側對執行期生命週期原則進行建模：

- **觸發器（`core.database.sqlite.native.triggers`）** —— `spec` 對 `TriggerTiming`（`BEFORE` / `AFTER` / `INSTEAD OF`）與 `TriggerEvent`（`INSERT`、`DELETE`、`UPDATE`、`UPDATE OF col…`）以及 `has_old_row` / `has_new_row` 述詞進行建模；`store.TriggerStore` 依資料表以不區分大小寫的方式索引與卸除觸發器；而 `fire` 則強制執行 `RowBinding` 的 OLD/NEW 查找規則、`RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` 衝突語意與遞迴深度上限（`check_fire`）。
- **線上備份（`core.database.sqlite.native.backup`）** —— `state.BackupEngineHandle` 追蹤 `BpInitialised → BpStreaming → BpDone | BpFailed` 的分頁複製狀態轉換，並在並行寫入使已複製分頁變髒時透過 `record_reread()` 進行回滾；`policy` 隨附 `UnlimitedThrottle`、`BoundedPagesThrottle` 與 `AdaptiveThrottle` 節流步調策略；而 `progress.ProgressTracker` 則輸出吞吐量／ETA 快照與單行 `render` 摘要。
- **確定性模擬（`core.database.sqlite.native.dst`）** —— 包含 `seed.DstSeed`（以 SplitMix64 播種的 xoshiro256**）、`op.DbOp` / `DstOpStream`、`fault.FaultSchedule`（具 `FaultPowerLoss` 優先順序的二分搜尋錯誤點）、`generator.DstGenerator`、持久性／原子性 `oracle.Oracle`（`oracle_replay`）、`harness.DstHarness`（持久性切點計算與當機截斷），以及 `bridge.drive`（`op_to_sql` 與儲存無關的重播驅動程式）。在分頁器層級的 VFS 錯誤注入與檔案支援的斷電重啟到位之前，`dst.bridge` 會以執行重播模式運作，而非完整的磁碟當機復原驗證。

### 檢視表、統計資料、完整性、空間回收與差異預言機 {#maintenance-and-differential-subsystems}

另有五個純 Verum 子系統支援結構描述檢視表、查詢規劃器統計資料、資料庫維護與跨引擎測試：

- **檢視表（`core.database.sqlite.native.views`）** —— `spec.ViewDef` 記錄檢視表 SQL、暫存／結構描述作用域與可選的欄位別名數量；`store.ViewStore` 提供逐連線註冊機制，支援重複名稱拒絕（`VseDuplicateName`）或 `IF NOT EXISTS` 冪等性、查詢、名稱列舉與卸除語意。
- **規劃器統計資料（`core.database.sqlite.native.statistics`）** —— `stat1` 對 `sqlite_stat1` 前綴重複資料表進行建模（`Stat1Row.distinct_keys`、`is_unique_prefix`、`Stat1Table` 查詢）；`histogram` 實作 `sqlite_stat4` 累計樣本直方圖（`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`）；`analyze.AnalyzeEngine` 驅動逐資料表的 `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone` 狀態機；而 `selectivity` 則將 `PredicateShape` 述詞轉換為限制在 `[0.0, 1.0]` 區間的比率，並提供 `combine_and`/`combine_or` 組合子。
- **完整性檢查（`core.database.sqlite.native.integrity`）** —— `error` 定義歸類於五個 `ErrorClass` 分組（`EcStructural`、`EcBtree`、`EcRecord`、`EcForeignKey`、`EcIndex`）的 15 變體 `IntegrityError` 分類體系；`mode` 依 `CheckMode`（`integrity_check`、`quick_check`、`foreign_key_check`、`cell_size_check`）篩選錯誤；`report.IntegrityReport` 統計走訪的分頁數、資料列數、耗時與各分類計數；而 `engine.IntegrityEngine` 則針對 `CmIntegrity` 執行完整的六階段序列，或針對 `CmQuick` 與 `CmCellSize` 執行精簡的分頁／B-tree 掃描。
- **空間回收與可用空間串列修剪（`core.database.sqlite.native.vacuum`）** —— `mode` 編碼 `AutoVacuumMode`（`NONE`、`FULL`、`INCREMENTAL`）以及跨 `VacuumOp` 動作的 `mode_permits` 授權檢查；`incremental.IncrementalSession` 依 SQLite LIFO 順序在有界配額內排空可用空間串列分頁；`relocator.Relocator` 為父指標重寫維護冪等的 `(src → dst)` 分頁對應與已捨棄分頁記錄；而 `engine.Engine` 則經由 `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone` 驅動完整 VACUUM。
- **差異預言機（`core.database.sqlite.native.differential`）** —— `case` 與 `result` 定義 `DifferentialCase` 前置設定動作、`CaseMode` 嚴格度模式與 `RunResult` 資料列／副作用快照；`compare` 在 `CmExactRows`、`CmRowsetEquivalent`、`CmErrorClass` 與 `CmSideEffect` 模式下配對比對 Loom 與參考 C-SQLite 的觀察結果；而 `oracle.DifferentialOracle` 則記錄 `CaseReport` 結果、追蹤 `first_mismatch()` 並格式化單行 CI 摘要。

### 授權、繫結、匯出、配額限制、SQL 呈現與交易 {#operational-and-wire-subsystems}

另有十個維運子系統負責陳述式繫結、編譯期授權、URI 與編碼解析、日期時間運算、EXPLAIN 呈現、資源配額、SQL 展開／正規化、傾印／還原與逐結構描述交易：

- **授權器（`core.database.sqlite.native.auth`）** —— `action` 呈現並分類全部 21 個 `AuthAction` 變體（`is_dml`/`is_ddl`/`is_meta`/`is_read`）；`decision` 強制套用 SQLite 的 `Deny > Ignore > Allow` 優先順序；而 `dispatch` 則隨附內建 `AllowAll` 與 `AuthReadOnly` 掛鉤的 `Authorizer`。
- **參數繫結（`core.database.sqlite.native.bind`）** —— `error` 將五個 `BindError` 變體對應至 SQLite 狀態碼（`25`/`21`/`18`/`5`）；`param` 對包含惰性 `TpZeroBlob(n)` 在內的 `TypedParam` 進行建模；`index.ParamIndex` 針對匿名（`?`）、編號（`?N`）與具名（`:x`/`$x`/`@x`）槽位去除重複；而 `bindset.BindSet` 則強制執行 1 起算的索引邊界、忙碌陳述式防呆檢查、酬載上限，以及 SQLite 的 `reset` 與 `clear` 語意。
- **傾印與還原（`core.database.sqlite.native.export`）** —— `value` 呈現 SQL 常值並透過 `from_sql_value` 提升 L6 `SqlValue`；`schema_dump` 依相依順序（`TABLE → INDEX → VIEW → TRIGGER`）發出 DDL，並預設篩除內部 `sqlite_*` 資料表；`data_dump` 呈現 `DfInsert`、RFC-4180 `DfCsv` 與經跳脫的 `DfJsonl`；而 `restore.RestoreEngine` 則會在跨越引號與註解時切分陳述式，以進行嚴格或寬鬆模式重播。
- **URI 檔名與文字編碼（`uri`、`text_encoding`）** —— `uri/{decode, params, parser}` 會對 `file:` URI 進行百分比解碼，並將辨識出的鍵（`vfs`、`mode`、`cache`、`psow`、`nolock`、`immutable`）合併至 `UriParams`；`text_encoding/{kind, bom, detect_encoding}` 偵測 UTF-8/UTF-16LE/UTF-16BE BOM，並在無 BOM 情況下退回使用空位元組啟發式判斷。
- **日期時間、EXPLAIN、配額、SQL 呈現與交易（`datetime`、`explain`、`limits`、`sql_render`、`txn`）** —— `datetime` 提供毫秒級 `DatetimeInstant`、儒略日轉換、含時區偏移的 ISO-8601 解析、14 種修飾詞與 `strftime`；`explain` 格式化 VDBE 操作碼表與縮排的查詢計畫樹；`limits.LimitTracker` 搭配 `BreachJournal` 在 `Permissive`/`SoftWarn`/`Strict` 策略下強制執行七項 `LimitDimension` 上限；`sql_render` 實作常值呈現、預留位置展開與計畫快取正規化；而 `txn.TxnEngine` 則追蹤逐結構描述的 `TxNone`/`TxRead`/`TxWrite` 狀態與頂層 `autocommit`。

### 並行、鎖定、日誌、效能剖析、影子資料表與狀態 {#concurrency-logging-and-introspection-subsystems}

另有九個執行期子系統對資料列存取、日誌／鎖定協定、並行原語、影子目錄與遙測進行建模：

- **欄位存取、SQL 完整性與日誌（`column`、`complete`、`log`）** —— `column/{spec, value, coerce, row}` 對 `ColumnSpecList`、SQLite 的五種儲存類別、盡力而為的 `to_int64`/`to_double`/`to_text`/`to_blob` 型別強制轉換以及 `ResultRow` 進行建模；`complete/{state, scanner, engine}` 在跨越引號、註解與 `CREATE TRIGGER ... BEGIN ... END;` 巢狀結構時實作 `sqlite3_complete_bytes`；而 `log/{level, record, sink, engine}` 則透過依臨界值篩選的有界環形緩衝區路由 `sqlite3_log` 通知、警告與錯誤。
- **日誌模式與位元組範圍鎖定檔協定（`journal_mode`、`lockfile`）** —— `journal_mode/{mode, semantics, transition}` 將全部六種 SQLite 日誌模式（`delete`、`truncate`、`persist`、`memory`、`wal`、`off`）分類，並推導進入／離開 WAL 的排他鎖 `TransitionPlan` 步驟；`lockfile/{region, state, transition}` 定義 SQLite 的 1 GiB 位元組範圍鎖定偏移量（`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`）、五狀態鎖定等級格（lattice）以及合法的 VFS 位元組範圍轉換計畫。
- **並行控制（`core.database.sqlite.native.concurrency`）** —— `busy` 實作 `BusyPolicy`（`NoRetry`、`ConstantRetry`、`ExponentialRetry`）；`deadlock.WaitForGraph` 針對 DST 執行以迭代方式偵測等待循環；`pool.DbConnectionPool` 以 ABA 序列計數器管理 LIFO 租約；`snapshot.SnapshotTable` 追蹤 WAL 水位線與結構描述 cookie 相容性；而 `thread_safety` 則將連線標記為 `SingleThread`、`MultiThread` 或 `Serialized`。
- **效能剖析器、影子目錄與狀態計數器（`profiler`、`shadow_tables`、`status`）** —— `profiler/{nodestat, opstat, session, report}` 記錄逐計畫節點與逐操作碼的延遲，供 `EXPLAIN ANALYZE` 報告使用；`shadow_tables/{autoindex, master, sequence, temp}` 鏡像 `sqlite_master`、`sqlite_temp_master`、`sqlite_sequence` 以及 `sqlite_autoindex_<table>_<n>` 的產生；而 `status/{kind, counter, database, process, stmt}` 則實作 SQLite 的處理程序、逐連線與逐陳述式高水位狀態 API。

### 組態、空間索引、增量 I/O、復原與 WAL 索引 {#spatial-blob-recovery-and-config-subsystems}

另有九個子系統對內省虛擬資料表、空間索引、組態閘門、增量 BLOB I/O、擴充功能載入、批次復原與共享記憶體 WAL 索引簿記進行建模：

- **結構描述內省與虛擬資料表輔助工具（`dbstat`、`vtab_helpers`）** —— `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` 對逐分頁填充率與額外開銷（`DbStatTable`）、`pragma_table_info`、`pragma_index_list`/`pragma_index_info`、`pragma_foreign_key_list` 複合外鍵群組，以及具備資料列數估計的串流式 `generate_series` 游標進行建模；`vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` 提供 `DistinctHint`、`sqlite3_vtab_in_first`/`_in_next` 疊代器、`NoChangeSignal`、`OnConflictAction`，以及精確／可變參數純量 `OverloadRegistry` 宣告。
- **獨立 R-tree 幾何與引擎組態（`rtree`、`config`）** —— `rtree/{bbox, node, split, tree, query}` 提供 N 維 `BoundingBox` 述詞、葉／內部 `RNode` 覆蓋最小包圍盒（MBB）、Guttman `quadratic_split`、記憶體內 `RTree` 插入／搜尋／刪除，以及 `QmIntersect`/`QmCovers`/`QmContainedIn` 範圍查詢；`config/{global_op, db_op, value, engine}` 編碼 `SQLITE_CONFIG_*` 與 `SQLITE_DBCONFIG_*` 操作碼、具型別 `ConfigValue` 強制轉換，以及 `ConfigEngine` 初始化前／執行中／關閉階段閘門。
- **增量 BLOB 與擴充功能載入（`incrblob`、`load_extension`）** —— `incrblob/{flags, error, handle, engine}` 管理 `ro`/`rw` 控制代碼、`(offset, length)` 邊界檢查、`reopen` 與 SQLite 錯誤對應；`load_extension/{entry_point, policy, request, engine}` 推導預設 `sqlite3_<stem>_init` 符號、區隔 C 層級與 SQL 層級的 `LoadExtPolicy` 開關、追蹤 `AutoExtensionRegistry`，並透過 `LoadEngine` 對載入請求進行把關。
- **RBU、資料庫復原與 WAL 索引狀態（`rbu`、`recover`、`wal_index`）** —— `rbu/{stage, progress, outcome, handle}` 追蹤可續傳批次更新（Resumable Bulk Update）階段（`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`）與單調遞增 `BpProgress` 計數器；`recover/{config, stats, outcome, handle}` 對 `SQLITE_RECOVER_*` 選項、`RecoveryStats` 以及 URI／SQL 回呼復原控制代碼進行建模；而 `wal_index/{header, hash, reader, state}` 則實作 48 位元組雙副本 `WalIndexHeader` 序列化、8192 槽 `HashGroup` 分頁至訊框對照表、五槽 `ReaderMarks` 檢查點低水位標記，以及多群組 `WalIndexState` 反向查詢。

### C-API 生命週期、錯誤／結果目錄、視窗框與模糊測試 {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

另有十一個子系統負責固定 SQLite C-API 生命週期規則、線路格式目錄、視窗框語意與模糊測試架構：

- **錯誤、資料列變更與忙碌／關閉生命週期（`errors`、`changes`、`busy_timeout`、`close_api`）** —— `errors/{code, message, engine}` 對主錯誤碼與 32 位元延伸 SQLite 錯誤碼、剖析位元組偏移量、系統 errno 以及 `sqlite3_err*` 輔助函式進行建模；`changes/{counter, engine, snapshot}` 追蹤直接／輔助資料列異動、32/64 位元變更計數與 `ChangeSnapshot` 差異；`busy_timeout/{handler, timeout, engine}` 實作 SQLite 的漸進式重試排程與單槽忙碌處理常式替換；而 `close_api/{mode, state, engine}` 則對 `sqlite3_close`（`SQLITE_BUSY`）與 `sqlite3_close_v2` 殭屍連線排空至 `CsClosed` 的語意進行建模。
- **記憶體映像與堆積統計資料（`deserialize`、`memory_stats`）** —— `deserialize/{flags, image, engine}` 管理 `SQLITE_DESERIALIZE_*` 位元集合、1 起算 `DbImage` 分頁、補零 `SerializeEngine`，以及唯讀優先的 `DeserializeEngine` 優先順序；`memory_stats/{counter, engine, release}` 公開軟／硬堆積上限、`sqlite3_memory_highwater` 重設語意與 `RelaxationAttempt` 釋放配額。
- **VDBE 操作碼／結果目錄與視窗框（`opcode_catalog`、`result_codes`、`window_frame_api`）** —— `opcode_catalog/{metadata, operand_shape, effects, error_codes}` 凍結線路代碼、槽位配置、純度／DML／提升效應與 `OpcodeDbError` 對應；`result_codes/{changeset, checkpoint, function, vtab}` 彙集 C-API 衝突、檢查點、函式旗標與虛擬資料表條件約束常數；而 `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}` 則驗證 `ROWS`/`RANGE`/`GROUPS` 視窗框、邊界與 `EXCLUDE` 子句。
- **模糊測試架構與規範測試向量（`fuzz`、`test_vectors`）** —— `fuzz/{mutation, corpus, crash, grammar, format, wal}` 基於 `DstSeed` 提供確定性的 SQL 文法、檔案格式位元組與 WAL 訊框變異器，並搭配具老化機制的 `Corpus` 語料庫與依簽章去重的 `CrashBucket`；`test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` 提供涵蓋 varint、記錄、WAL 校驗和與 B-tree 儲存格的規範線路格式測試向量。

### C-API 備份、工作階段串流、擴充功能、CTE 與 VFS 控制 {#capi-session-extensions-and-vfs-control-subsystems}

另有十二個 C-API 子系統對增量維護、具型別指標繫結、變更集疊代、使用者函式／定序註冊、CTE、回呼執行與 VFS 檔案控制進行建模：

- **維護與 WAL 檢查點 C-API（`autovacuum_pages_api`、`backup_api`、`checkpoint_api`）** —— `autovacuum_pages_api/{request, decision, engine}` 計算空閒分頁比例並呼叫回收策略；`backup_api/{handle, outcome, request}` 對 `sqlite3_backup_step` 分頁預算、進度百分比以及可重試／終止態 `BackupOutcome` 值進行建模；而 `checkpoint_api/{autoconfig, progress, request}` 則追蹤 `sqlite3_wal_autocheckpoint` 臨界值與剩餘 WAL 回填訊框。
- **具型別指標繫結與工作階段串流（`bind_pointer`、`changegroup`、`changeset_iter`）** —— `bind_pointer/{tag, handle, engine}` 強制執行 1 起算且依標籤把關的 `sqlite3_bind_pointer` / `sqlite3_value_pointer` 隔離；`changegroup/{group, ingest, outcome}` 追蹤附帶結構描述的變更集融合輸入與結果；而 `changeset_iter/{op, iter_state, apply}` 則對 `INSERT`/`UPDATE`/`DELETE` 欄位表、`SQLITE_ROW`/`SQLITE_DONE` 疊代器狀態、`FilterVerdict` 與 `ApplyFlags` 進行建模。
- **使用者函式、定序與執行脈絡（`context_api`、`create_collation`、`create_function`）** —— `context_api/{auxdata, result, context}` 管理逐引數的 `AuxRegistry` 槽位、`FnResult` 值與一次性 `sqlite3_aggregate_context` 大小配置；`create_collation/{spec, needed, outcome}` 驗證編碼與 `sqlite3_collation_needed` 掛鉤；而 `create_function/{kind, spec, outcome}` 則將純量／彙總／視窗回呼分類，並檢查 `n_arg` 邊界（`-1..=127`）。
- **CTE、`sqlite3_exec` 與 VFS 檔案控制（`cte_api`、`exec`、`file_control`）** —— `cte_api/{materialization, definition, clause}` 追蹤 `MATERIALIZED` / `NOT MATERIALIZED` 提示、明確欄位數量與重複 CTE 偵測；`exec/{callback, row, engine}` 對 `CallbackDecision`、具型別 `ExecRow` 欄位與 `ExecOutcome` 進行建模；而 `file_control/{opcode, request, result}` 則對應 `SQLITE_FCNTL_*` 代碼、可寫性與 `SQLITE_NOTFOUND` VFS 鏈串聯傳遞。

### C-API 生命週期、FTS5、查詢規劃、算術與完整性子系統 {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

另有十七個純 Verum 子系統涵蓋 C-API 檔案名稱與生命週期、空閒串列與熱日誌儲存檢查、FTS5 擴充／評分介面、SQL 規劃器／索引／DDL 模型，以及具檢查的整數溢位與完整性走訪：

- **檔案名稱、陳述式／配置器生命週期與執行時期初始化（`filename_api`、`finalize`、`free_api`、`get_table_api`、`initialize`）** —— `filename_api/{filename, uri, engine}` 衍生 `-journal`/`-wal`/`-mj` 附屬檔案並實作 `sqlite3_uri_{parameter,boolean,int64,key}`；`finalize/{action, outcome}` 對 `finalize`/`reset`/`clear_bindings` 與黏性末步錯誤折疊進行建模；`free_api/{ptr, engine}` 提供具備 OOM 控制代碼保護的 `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` 追蹤；`get_table_api/{matrix, engine}` 建構 `(nRow + 1) * nColumn` 的 `ResultMatrix` 資料表；而 `initialize/{phase, engine}` 則驅動冪等的 `sqlite3_initialize` 子系統啟動。
- **FTS5 虛擬表註冊與 BM25 評分（`fts5_api`、`fts5_ranking_api`）** —— `fts5_api/{api, registration}` 編碼 `Fts5Api` `iVersion` 版本把關（v2 斷詞器須 `>= 3`）以及具重複檢查的斷詞器與輔助函式登錄表；`fts5_ranking_api/{params, score}` 對 `Bm25Params`（`k1=1.2`、`b=0.75`）、單調 `idf_rank`、長度正規化 `term_score` 與反向 SQLite `bm25()` 極性進行建模。
- **查詢規劃、聯結、DDL 與索引中繼資料（`full_outer_join_api`、`generated_col_api`、`having_clause_api`、`identifier_quote_api`、`index_key_sort_api`、`index_variants`）** —— `full_outer_join_api/{join_kind, pair, plan}` 為 `FULL OUTER JOIN` 選擇 `JsLeftThenRightFillup` 並鎖定外部／CROSS 重排門檻；`generated_col_api/{storage, spec}` 區分 `VIRTUAL` 與消耗磁碟空間的 `STORED` 產生欄位；`having_clause_api/{reference, rule}` 強制執行 `GROUP BY` 與彙總合法性規則；`identifier_quote_api/{style, classify}` 將 SQL-92、MSSQL 與 MySQL 識別字分隔符號分類；而 `index_key_sort_api/{nulls_policy, key_column}` 與 `index_variants/{kind, descriptor, estimator}` 則對 `NULLS FIRST`/`LAST` 解析、索引欄位覆蓋與各類索引的成本調整進行建模。
- **空閒串列幾何、熱日誌偵測、溢位算術與完整性走訪（`freelist_api`、`hot_journal_detector`、`integer_overflow_api`、`integrity_walker_api`）** —— `freelist_api/{kind, trunk}` 計算 8 位元組標頭／4 位元組葉槽的主幹分頁容量；`hot_journal_detector/{signal, verdict}` 在讀取／重播前將五種日誌狀態分類；`integer_overflow_api/{policy, arithmetic}` 將 `OpPromoteReal`/`OpWrap`/`OpError` 預設策略與含 `INT64_MIN` 在內的精確 `Int64` 溢位探測配對；而 `integrity_walker_api/{finding, walker}` 則為結構／邏輯發現分級並格式化 `PRAGMA integrity_check` 報告計數。

### 中斷、I/O 虛擬函式表、JSON1/JSONB、關鍵字、配額限制與配置器子系統 {#interrupt-json-keyword-and-allocator-subsystems}

另有十八個純 Verum 子系統涵蓋協作式取消、陳述式游標與 VFS I/O 虛擬函式表、JSON1/JSONB 規格介面、SQLite 關鍵字與結構描述中繼資料、執行時期配額限制、數學函式登錄表，以及自訂配置器／錯誤注入掛鉤：

- **取消、I/O 虛擬函式表、陳述式疊代與日誌標頭（`interrupt`、`interrupt_deadline`、`io_methods`、`iter`、`journal_header_api`）** —— `interrupt/{token, engine}` 驅動 `ItArmed` → `ItFiring` → `ItServed` 取消生命週期與 VDBE 節拍頻率；`interrupt_deadline/{deadline, engine}` 加入觸發一次的奈秒級截止期限；`io_methods/{method_set, version}` 驗證 v1/v2/v3 `sqlite3_io_methods` 的 WAL 與 mmap 能力；`iter/{outcome, cursor, collect}` 將 `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` 結果封裝於終態安全的 `StmtCursor` 與 `collect_all` 迴圈中；而 `journal_header_api/{constants, header}` 則驗證 28 位元組回滾日誌魔術數字、2 的次方分頁／磁區大小與 `0xFFFFFFFF` 同步前長度。
- **JSON1 與 JSONB 規格介面（`json1_fn_taxonomy`、`json_each_api`、`json_path_api`、`json_subtype`、`jsonb_binary_format`）** —— `json1_fn_taxonomy/{kind, entry}` 編目全部 16 個 JSON1 函式及其參數元數邊界；`json_each_api/{mode, row_shape}` 對 `json_each`/`json_tree` 的 8 欄輸出進行建模；`json_path_api/{segment, path}` 強制執行僅限 `$` 根節點的良構性以及具體路徑對比萬用字元路徑規則；`json_subtype/{tag, dispatch}` 管理 `'J'`（`0x4A`）子型別傳播；而 `jsonb_binary_format/{element, header}` 則編解碼 13 種 JSONB 元素半位元組以及 1 位元組內嵌或 1/2/4/8 位元組延伸長度標頭。
- **關鍵字、結構描述中繼資料與數學登錄表（`keyword_api`、`keyword_conflict_table`、`master_btree_meta`、`math_fn_package`）** —— `keyword_api/{table, engine}` 在正準 SQLite 關鍵字清單上公開 `sqlite3_keyword_{count,name,check}`；`keyword_conflict_table/{class_, entry}` 依文法位置將完全保留、脈絡保留與退回關鍵字分類；`master_btree_meta/{meta, row}` 對應標頭 `MetaSlot` 索引（`0..7`、`15`）與 `sqlite_schema` 資料列／內部自動索引；而 `math_fn_package/{kind, registry}` 則將 SQLite 的 30 個內建數學函式登錄至 7 個分組中。
- **配額限制、lookaside、自訂記憶體虛擬函式表與 malloc 錯誤注入（`limits_api`、`lookaside_allocator_api`、`mem_methods`、`malloc_fault_injection`）** —— `limits_api/{category, budget}` 以 `sqlite3_limit` 的查詢／下調／鉗制語意強制執行全部 12 項 `SQLITE_LIMIT_*` 硬上限；`lookaside_allocator_api/{config, stats}` 對 120 KB lookaside 槽位、命中率與耗盡狀態進行建模；`mem_methods/{vtable, stats, engine}` 檢查 `sqlite3_mem_methods` 可行性與 8 位元組 `default_roundup`；而 `malloc_fault_injection/{schedule, engine}` 則驅動確定性的 `FsAfterNth`/`FsEveryNth`/`FsAlways` ENOMEM 排程。

### VFS/mmap、互斥鎖、分頁器／分頁快取、規劃器提示與預備子系統 {#vfs-mutex-pager-pcache-and-prepare-subsystems}

另有十八個純 Verum 子系統涵蓋記憶體內／mmap VFS 策略、作業系統與互斥鎖抽象、分頁器／分頁快取狀態機、SQL 規劃器屏障與前綴最佳化、PRAGMA 清單，以及 `sqlite3_prepare` / `open_v2` 連線建置：

- **VFS 記憶體／mmap 策略、作業系統初始化與 `open_v2`（`memdb_vfs_api`、`mmap_region_api`、`os_init_api`、`open_v2`）** —— `memdb_vfs_api/{policy, uri}` 追蹤最大大小／不可變 memdb 上限以及 `:memory:` / `file:/memdb` URI；`mmap_region_api/{policy, region}` 強制執行 `SQLITE_MAX_MMAP_SIZE` 上限與區域包含／重疊檢查；`os_init_api/{phase, engine}` 驅動 `sqlite3_os_init` / `sqlite3_os_end`；而 `open_v2/{flags, target, result}` 則驗證 `SQLITE_OPEN_*` 旗標、解析目標型別並封裝開啟結果。
- **互斥鎖抽象與陳述式登錄表（`mutex`、`mutex_assertions`、`next_stmt`、`prepare`、`pragma_op_list`）** —— `mutex/{kind, state, methods}` 實作 SQLite 的 11 種 `MutexClass` 代碼、快速／遞迴所有權狀態與 `NoopMethods`/`TrackingMethods`；`mutex_assertions/{mode, engine}` 對除錯模式下的 `sqlite3_mutex_held`/`notheld` 斷言對比發行模式空操作進行建模；`next_stmt/{stmt_list, engine}` 走訪連線的運作中陳述式；`prepare/{flags, request, result}` 擷取 `sqlite3_prepare[_v2|_v3]` 旗標與結果；而 `pragma_op_list/{category, names}` 則索引 SQLite 的正準 PRAGMA 分類體系。
- **分頁器狀態機、溢位分頁與完整 pcache 堆疊（`pager_state_machine`、`overflow_page_api`、`page_struct`、`pcache_api`、`pcache_dirty_list`、`pcache_methods`）** —— `pager_state_machine/{state, transition}` 在全部 7 種分頁器狀態間驗證鎖定／寫入不變量；`overflow_page_api/{layout, chain}` 計算內嵌對比溢位酬載切分與鏈結數量；`page_struct/{extra, page}` 對 `PCACHE_HDRSZ` 對齊進行建模；`pcache_api/{page_slot, cache, engine}` 實作 LRU 固定、髒頁追蹤與截斷；`pcache_dirty_list/{state, list}` 管理 MRU/LRU 髒頁驅逐；而 `pcache_methods/{flags, vtable, engine}` 則把關 `sqlite3_pcache_methods2` 的配置需求。
- **聯結順序屏障、部分索引與 LIKE/GLOB 前綴最佳化（`omit_join_ordering`、`partial_index_api`、`prefix_like_opt`）** —— `omit_join_ordering/{reason, lattice}` 在位元圖格中結合硬屏障與偏好型聯結屏障；`partial_index_api/{spec, applicability}` 將部分索引蘊含關係分類（`usable`/`unusable`/`inconclusive`）；而 `prefix_like_opt/{pattern, range}` 則擷取不含萬用字元的前綴並計算半開 `[lo, hi)` 規劃器掃描邊界。

### 預先更新、格式化／PRNG、規劃器規則、結果／RETURNING、R-tree 與儲存點子系統 {#preupdate-planner-result-returning-and-savepoint-subsystems}

另有十八個純 Verum 子系統涵蓋預先更新掛鉤、SQLite `printf`／PRNG／亂數、VM 進度回呼、子查詢規劃器轉換、工作階段重訂基底、遞迴 CTE、記憶體釋放、函式結果／`RETURNING` API、資料列值與 rowid、R-tree 幾何／索引中繼資料，以及儲存點堆疊：

- **預先更新掛鉤、進度回呼、全域記憶體釋放與重訂基底（`preupdate_api`、`progress`、`release_memory_global`、`rebaser`）** —— `preupdate_api/{context, value_view}` 對 `INSERT`/`DELETE`/`UPDATE` rowid／欄位預先更新脈絡與 `old`/`new` 值檢視存取防呆檢查進行建模；`progress/{handler, tick, engine}` 週期性觸發 VM 操作碼進度回呼與中斷決策；`release_memory_global/{request, engine}` 驅動 `sqlite3_release_memory` 可回收記憶體池記帳；而 `rebaser/{config, handle, outcome}` 則管理工作階段衝突重訂基底的組態、控制代碼與結果。
- **SQLite `printf`、ARC4 PRNG 與亂數 API（`printf_api`、`prng`、`randomness_api`）** —— `printf_api/{conv, builder, engine}` 處理 SQLite 轉換格式規格（`%q`/`%Q`/`%w`/`%z`）並提供有界建構器與記帳統計；`prng/{seed, arc4, engine}` 提供確定性 ARC4 金鑰串流抽取與 `reset_prng`；而 `randomness_api/{request, engine}` 則追蹤 `sqlite3_randomness` 的空操作、重新播種與填滿轉移。
- **子查詢規劃器轉換與遞迴 CTE 佇列（`pushdown_filter_api`、`query_flattening_rule`、`query_invariant_hoist`、`recursive_cte_queue`）** —— `pushdown_filter_api/{target, eligibility}` 把關跨越 `LIMIT`／視窗／`DISTINCT` 屏障的 `WHERE` 下推；`query_flattening_rule/{rule, context}` 求值 SQLite 的 21 條子查詢扁平化條件；`query_invariant_hoist/{dependency, plan}` 區分迴圈不變量與易變運算式以供提升；而 `recursive_cte_queue/{mode, queue}` 則追蹤 BFS/DFS 工作佇列與峰值深度。
- **函式結果、`RETURNING`、資料列值與 rowid（`result_api`、`returning_clause_api`、`row_value_api`、`rowid_api`）** —— `result_api/{error, payload, engine}` 處理 `sqlite3_result_*` 酬載、子型別與清除錯誤的覆寫；`returning_clause_api/{spec, row, engine}` 展開 `RETURNING` 投影（`*`／欄位／rowid／運算式）並驗證發出資料列的元數；`row_value_api/{shape, compare}` 實作元組元數檢查、空值安全比較與三值 `Tri` 邏輯；而 `rowid_api/{kind, policy}` 則將經典資料表、`INTEGER PRIMARY KEY`、`AUTOINCREMENT` 與 `WITHOUT ROWID` 資料表及其配置方案分類。
- **R-tree 幾何／索引中繼資料與儲存點堆疊（`rtree_geom`、`rtree_index_info`、`savepoint_ops_api`）** —— `rtree_geom/{verdict, registration}` 編碼 `outside`/`partial`/`inside` 子樹剪枝與依 `(name, kind)` 去重的幾何回呼登錄表；`rtree_index_info/{bbox, node}` 計算 N 維包圍盒相交／範圍與分頁扇出臨界值；而 `savepoint_ops_api/{op, stack}` 則在巢狀儲存點堆疊上套用 `BEGIN`、`ROLLBACK TO` 與 `RELEASE` 解開回捲操作。

### Scanstatus、結構描述／工作階段、關閉、快照、排序器／堆積與陳述式子系統 {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

另有十八個純 Verum 子系統涵蓋 `scanstatus_v2` 效能剖析、結構描述移轉與標頭版本計數器、工作階段附加與影子虛擬資料表命名、引擎有序關閉與休眠箝位、WAL 快照與隔離層級、軟堆積壓力與外部排序、SQLAR 封存檔、彙總／陳述式自省、參數對應、字串比對，以及子日誌記錄：

- **Scanstatus 效能剖析、結構描述移轉與標頭版本計數器（`scanstatus_v2`、`schema_migration_state`、`schema_version_api`）** —— `scanstatus_v2/{flags, fetch, reset}` 對 `SQLITE_SCANSTAT_*` 欄位、複合擷取請求、值形態檢查與重設計數器進行建模；`schema_migration_state/{phase, session}` 追蹤 7 階段結構描述重建、寫入鎖定階段與資料列／索引進度；而 `schema_version_api/{counters, engine}` 則管理 `schema_version`、`user_version`、`application_id` 魔術數字以及唯讀／可寫防護。
- **工作階段控制代碼、附加規則與虛擬資料表影子中繼資料（`session_api`、`session_attach_api`、`shadow_vtab_meta_api`）** —— `session_api/{handle, op, outcome}` 驅動資料表附加、12 種工作階段 API 操作與正規化結果；`session_attach_api/{mode, session}` 強制執行明確／全部／篩選附加並略過虛擬資料表與 WITHOUT ROWID 資料表；而 `shadow_vtab_meta_api/{fts5_family, rtree_family}` 則列舉 FTS5 與 R-tree 影子資料表後綴與建立規則。
- **有序關閉、休眠箝位與 WAL 快照／隔離 API（`shutdown`、`sleep_api`、`snapshot_api`、`snapshot_isolation_api`）** —— `shutdown/{subsystem, phase, engine}` 依初始化的相反順序透過排空／關閉微步驟拆解 5 個子系統；`sleep_api/{request, engine}` 處理空操作請求與最小粒度下限箝位；`snapshot_api/{handle, op, result}` 對 WAL 水位排序並正規化 `sqlite3_snapshot_*` 操作；而 `snapshot_isolation_api/{handle, level}` 則將 `READ COMMITTED`、`REPEATABLE READ` 與 `SERIALIZABLE` 讀取異常與快照識別分類。
- **軟堆積壓力、外部 PMA 排序、SQLAR 封存檔與子日誌（`soft_heap`、`sorter_api`、`sqlar_api`、`subjournal_api`）** —— `soft_heap/{limit, pressure, engine}` 追蹤高水位用量、壓力回呼與回收／硬限制准入；`sorter_api/{state, pma, engine}` 管理自動溢寫的 PMA 執行段與合併排空；`sqlar_api/{compress, entry}` 決定壓縮臨界值與檔案／目錄封存壓縮比；而 `subjournal_api/{mark, record}` 則計算儲存點回捲計數、截斷標記與磁碟子日誌記錄位移。
- **彙總回呼、陳述式自省、參數槽位與字串比對（`stmt_aggregate_api`、`stmt_introspect`、`stmt_param_mapping`、`strcmp_api`）** —— `stmt_aggregate_api/{callback, lifecycle}` 追蹤一般與視窗 `xStep`/`xFinal`/`xValue`/`xInverse` 回呼及作用中視窗資料列；`stmt_introspect/{counter, flags, sql_view}` 公開 `SQLITE_STMTSTATUS_*` 計數器、`busy`/`readonly`/`explain` 旗標與原始／展開／正規化 SQL 檢視；`stmt_param_mapping/{form, mapping}` 將 `?`/`?NNN`/`:name`/`@name`/`$name` 預留位置對應至以 1 為起始的槽位；而 `strcmp_api/{compare, glob, like}` 則提供疊代式 `stricmp`/`strnicmp`、`strglob` 與支援跳脫的 `strlike` 比對。

### 子程式、測試工具組、追蹤、觸發器、二階段提交與解鎖通知子系統 {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

另有十八個純 Verum 子系統涵蓋 VDBE 子程式、資料表反射、暫存／資料目錄槽位、測試控制作業碼、統一測試工具組、執行緒安全模式降級規則、SQL／FTS5 斷詞、v1/v2 追蹤回呼、觸發器規格、二階段提交、交易回捲操作、唯一性／外鍵約束、Unix VFS 鎖定風格、解鎖通知死結偵測，以及 `UPDATE ... FROM` 驗證：

- **VDBE 子程式、資料表反射、暫存路徑與執行緒安全（`subprograms`、`table_metadata`、`temp_path`、`threadsafe`）** —— `subprograms/{program, recursion, registry}` 追蹤觸發器／CTE 子程式、有界 `RecursionGuard` 迴圈偵測以及 `DROP TABLE` 失效機制；`table_metadata/{column_info, query}` 檢查自動遞增一致性並推導 SQLite 型別親和性；`temp_path/{slot, engine}` 對暫存／資料目錄槽位強制執行 `sqlite3_initialize` 之後的凍結限制；而 `threadsafe/{mode, engine}` 則強制執行 SQLite 僅限降級的執行緒模型。
- **測試控制作業碼、統一測試工具組與斷詞器（`test_control`、`testing`、`token_kind_api`、`tokenizer_interface_api`）** —— `test_control/{opcode, engine}` 依生產安全性將 29 個 `SQLITE_TESTCTRL_*` 作業碼分類；`testing/{coverage, differential, dst, fuzz, test_vectors}` 整合階段涵蓋配額、資料列集／錯誤差異比較器、決定性時鐘／排程器／帳本、`PropertyMutator` 模糊測試器與位元組測試向量；`token_kind_api/{kind, properties}` 分類 13 類 SQL 詞法分析器記號與位元組範圍；而 `tokenizer_interface_api/{method, token}` 則對 FTS5 `xTokenize` 模式與同位記號串流進行建模。
- **v1/v2 追蹤介面（`trace`、`trace_v1_legacy`、`trace_v2_api`）** —— `trace/{event, payload, handler}` 組合 `TraceMask` 位元集、具型別陳述式／效能剖析／資料列／關閉酬載與 `TraceHandler` 觀察者；`trace_v1_legacy/{kind, engine}` 保留已棄用的 `sqlite3_trace` / `sqlite3_profile` 掛鉤；而 `trace_v2_api/{mask, callback, engine}` 則追蹤 `sqlite3_trace_v2` 啟用／停用轉移與已傳遞對比已捨棄事件計數器。
- **觸發器、2PC、回捲操作與唯一性／外鍵約束（`trigger_action_api`、`two_phase_commit_api`、`txn_rollback_ops`、`unique_constraint_api`）** —— `trigger_action_api/{timing, event, spec}` 對檢視表與資料表的 `BEFORE`/`AFTER`/`INSTEAD OF` 約束及 `OLD`/`NEW` 可見性進行建模；`two_phase_commit_api/{phase, coordinator}` 驅動多資料庫主／子日誌提交與當機復原階段；`txn_rollback_ops/{mode, op, outcome}` 編碼 `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` 鎖定與交易結果；而 `unique_constraint_api/{kind, fk_action, constraint}` 則涵蓋 `PRIMARY KEY`/`UNIQUE` 語意、五種參照動作與複合外鍵元數檢查。
- **Unix VFS 鎖定風格、解鎖通知死結檢查與 `UPDATE ... FROM`（`unix_vfs_lock_style`、`unlock_notify`、`update_from_api`）** —— `unix_vfs_lock_style/{style, decision}` 依據檔案系統能力與 `unix-none` 覆寫解析 `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` 鎖定方式；`unlock_notify/{request, engine}` 追蹤等待圖、以 `SQLITE_LOCKED`（`6`）拒絕自我與遞移迴圈，並在阻擋者釋放時喚醒等待者；而 `update_from_api/{source, spec}` 則檢查來源類型並拒絕自我聯結目標資料表更新。

### Upsert、值／VDBE 模型、不變量、VFS／虛擬資料表、WAL2／檢查點與 WHERE／視窗子系統 {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

另有二十三個純 Verum 子系統補齊了 `u..z` 目錄介面，涵蓋 UPSERT、UTF-16、VACUUM INTO、`sqlite3_value` 與暫存器模型、純結構不變量、版本／VFS／SHM API、檢視表／虛擬資料表中繼資料、WAL2／WAL 訊框／檢查點規劃、WHERE 成本建模、Win32 VFS 路徑、視窗分割區，以及 `xFilter` argv 訊框：

- **UPSERT、UTF-16、`VACUUM INTO` 與 `sqlite3_value` / VDBE 暫存器模型（`upsert_api`、`utf16_codec`、`vacuum_into_api`、`value_api`、`value_dup_api`、`vdbe_register_model`）** —— `upsert_api/{action, target, clause}` 對 `ON CONFLICT` 目標與動作進行建模；`utf16_codec/{byte_order, codec}` 編解碼 LE/BE `u16` 編碼單位並互換位元組對；`vacuum_into_api/{mode, spec}` 區分獨佔就地重建與並行 `VACUUM INTO`；`value_api/{datatype, value, engine}` 與 `value_dup_api/{handle, registry}` 公開 `sqlite3_value_*` 存取器以及防重複釋放的複製機制；而 `vdbe_register_model/{kind, flags, cell}` 則強制執行互斥的 `MEM_*` 緩衝區所有權位元。
- **結構不變量與版本／VFS／SHM 登錄檔（`verify`、`version_api`、`vfs_api`、`vfs_xshm_methods`、`win32_vfs_paths`）** —— `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}` 固定了 B-tree 排序／填滿、檔案標頭有效性、聯結／彙總邊界、VDBE 標籤格以及 WAL 復原不變量；`version_api/{identity, compile_option, engine}` 提供 `sqlite3_libversion` 與不分大小寫的 `SQLITE_*` 編譯選項；`vfs_api/{entry, registry}` 管理 VFS 登錄與預設 VFS 提升；`vfs_xshm_methods/{method, lock_op}` 驗證 8 槽 `SQLITE_SHM_*` 鎖定範圍；而 `win32_vfs_paths/{kind, prefix}` 則處理 Win32 `MAX_PATH` 長路徑（`\\?\` / `\\?\UNC\`）前綴規則。
- **檢視表變體與虛擬資料表中繼資料／分派（`view_variants_api`、`virtual_column_api`、`vtab_collation`、`vtab_in`、`vtab_module`、`xfilter_argv_api`）** —— `view_variants_api/{scope, spec}` 追蹤 `main`/`temp`/附加檢視表作用域；`virtual_column_api/{kind, spec}` 區分一般欄位、`HIDDEN` 與 `VIRTUAL`/`STORED` 產生欄位；`vtab_collation/{lookup, engine}` 解析逐約束定序並以 `BINARY` 作為後備；`vtab_in/{mode, registry}` 追蹤 `sqlite3_vtab_in` 的查詢／提交／還原狀態；`vtab_module/{method_set, version}` 驗證必要虛擬資料表槽位以及 `iVersion` 1–4 一致性；而 `xfilter_argv_api/{slot, frame}` 則檢查 `LIMIT`/`OFFSET` 推降訊框。
- **WAL2 雙槽模式、WAL 訊框配置與檢查點計畫（`wal2_mode_api`、`wal_frame_layout`、`walblock`）** —— `wal2_mode_api/{slot, engine}` 協調單一寫入者 `wal-0`/`wal-1` 輪替與檢查點排空；`wal_frame_layout/{constants, file_header, frame_header}` 驗證 32 位元組檔案標頭、24 位元組訊框標頭、魔術數字、分頁大小與鹽值；而 `walblock/{mode, result, engine}` 則為 `PASSIVE`、`FULL`、`RESTART` 與 `TRUNCATE` 檢查點建構逐步執行計畫。
- **WHERE 規劃器條件項、log-est 成本建模與視窗分割區（`where_clause_term_api`、`where_loop_cost_model`、`window_partition_api`）** —— `where_clause_term_api/{operator, term, clause}` 分類可索引條件項、游標作用域與聯結等式；`where_loop_cost_model/{logest, loop_}` 計算定點對數估計成本與迴圈支配關係；而 `window_partition_api/{boundary, runner}` 則偵測分割區邊界並追蹤各分割區資料列數。

### 親和性、繫結、位元向量、B-tree 儲存格、變更集、檢查點、定序與提交子系統 {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

另有二十二個位於 `a..c` 目錄下的純 Verum 子系統涵蓋 SQLite 型別親和性、`ALTER TABLE` 限制、`ATTACH`/`DETACH` 與授權器掛鉤、參數／blob／文字／zeroblob 繫結、分頁器位元向量與 B-tree 儲存格標頭、變更集套用策略與作業碼、檢查點訊框範圍、檔案校驗和、用戶端資料槽位、定序、欄位來源／UTF-16 存取器、二階段提交通知、編譯選項目錄，以及 `CREATE TABLE` 欄位推論：

- **親和性、結構描述變更、`ATTACH`/`DETACH` 與授權器掛鉤（`affinity_matrix_api`、`alter_table_api`、`attach_detach_api`、`authorizer_api`）** —— `affinity_matrix_api/{affinity, classify}` 實作 SQLite §3.1 不分大小寫親和性規則、STRICT 相容性與強制轉換優先順序；`alter_table_api/restriction` 將 `ADD COLUMN` 與 `DROP COLUMN` 的結構描述拒絕原因分類；`attach_detach_api/{directive, engine}` 強制執行保留別名 `main`/`temp`、附加數量上限與不分大小寫查詢；而 `authorizer_api/{decision, engine}` 則對 `SQLITE_OK`/`DENY`/`IGNORE` 預備攔截判定與槽位狀態進行建模。
- **參數、blob、文字與 zeroblob 繫結（`bind_blob_v2`、`bind_parameter_api`、`bind_text_v2`、`bind_zeroblob`）** —— `bind_blob_v2/{spec, engine}` 驗證 32 位元 v1（`INT32_MAX`）與 64 位元 v2 blob 大小，並將違規對應至 `SQLITE_RANGE`/`MISUSE`/`TOOBIG`；`bind_parameter_api/{descriptor, table}` 將 `?`/`?NNN`/`:name`/`@name`/`$name` 參數對應至 1 起算槽位；`bind_text_v2/{spec, engine}` 對 UTF-16 繫結強制要求偶數位元組數量；而 `bind_zeroblob/{spec, engine}` 則將負值 v1 大小箝位為零長度 blob，並對 v2 繫結強制執行連線的 `LimitBudget` 邊界。
- **位元向量與 B-tree 儲存格剖析（`bitvec_api`、`bitvec_test_api`、`btree_cell_parse_api`）** —— `bitvec_api/{node, bitvec}` 對 512 位元組（4096 位元）葉節點、125 項雜湊節點以及 126 元素提升至內部節點進行建模；`bitvec_test_api/{bitvec, harness}` 驅動依位元組進位的 `PagerBitmap` 設定／清除／重設排程並附帶重複／未命中計數器；而 `btree_cell_parse_api/{cell_kind, parsed}` 則驗證分頁型別位元組（`0x0D`/`0x05`/`0x0A`/`0x02`）、溢位鏈與結構不變量。
- **變更集策略／作業碼、檢查點、校驗和與用戶端資料（`changeset_apply_policy`、`changeset_op_codes`、`checkpoint_frame_range`、`cksm_file`、`client_data`）** —— `changeset_apply_policy/{flags, policy}` 追蹤 `SQLITE_CHANGESETAPPLY_*` 位元與逐衝突結果；`changeset_op_codes/{conflict, row_op}` 對應衝突原因（1–5）、處置方式（`OMIT`/`REPLACE`/`ABORT`）與資料列操作（`INSERT`/`UPDATE`/`DELETE`）；`checkpoint_frame_range/{range, session}` 透過複製／同步／截斷／完成階段排空含兩端點 1 起算的訊框範圍；`cksm_file/{status, engine}` 驅動 `SQLITE_FCNTL_CKSM_FILE` 保留位元組與損毀驗證趟；而 `client_data/registry` 則儲存附帶釋放解構函式的逐連線具名控制代碼槽位。
- **定序、欄位中繼資料／UTF-16、第二階段提交、編譯選項與 `CREATE TABLE` 預設欄位（`collation_policy_api`、`column_origin`、`column_text16`、`commit_phasetwo`、`compile_option_detail`、`create_table_default_cols`）** —— `collation_policy_api/{policy, compare}` 實作 `BINARY`、ASCII 摺疊的 `NOCASE` 與修剪尾端空白的 `RTRIM`；`column_origin/{info, engine}` 與 `column_text16/{view, engine}` 公開欄位來源中繼資料與 UTF-16 位元組／編碼單位存取器；`commit_phasetwo/{phase, engine}` 追蹤 `SQLITE_FCNTL_COMMIT_PHASETWO`（`22`）狀態轉移；`compile_option_detail/{category, flags}` 以不分大小寫方式索引廣為人知的 `SQLITE_*` 建置旗標；而 `create_table_default_cols/{implicit, infer}` 則處理 `rowid`/`_rowid_`/`oid` 別名與 `CREATE TABLE ... AS SELECT` 的 `_N` 衝突消歧。

### 跨資料庫參照、CSV／dbpage／declare 虛擬資料表、資料庫控制代碼、雙引號字串、EQP／EXPLAIN、運算式規劃器與擴展代碼子系統 {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

另有二十一個純 Verum 子系統補齊了多檔案 `c..e` 目錄，涵蓋跨資料庫結構描述解析、CSV／`sqlite_dbpage`／虛擬資料表宣告、游標提示、檔案物件與資料庫控制代碼中繼資料、lookaside 記憶體釋放、預設值、延遲外鍵、繫結解構函式、雙引號字串、模組移除規劃、`EXPLAIN`／`EXPLAIN QUERY PLAN` 格式化、執行資料列回呼、運算式常數摺疊／去關聯／索引／優先順序，以及擴展結果碼投影：

- **跨資料庫參照、游標提示、資料庫控制代碼、檔案物件與記憶體釋放（`cross_db_ref_api`、`cursor_hint_codes`、`database_file_object`、`db_handle`、`db_release_memory_api`）** —— `cross_db_ref_api/{reference, resolver}` 依 `main → temp → attached` 順序解析限定與非限定資料表；`cursor_hint_codes/{flag, hint}` 編碼 `BTREE_*` 搜尋／大量載入位元以及範圍／旗標提示；`database_file_object/{handle, registry}` 與 `db_handle/{handle, engine}` 公開結構描述至檔案的對應以及 `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` 存取器；而 `db_release_memory_api/{lookaside, engine}` 則在回收可釋放分頁快取位元組的同時排空固定大小的 lookaside 分片。
- **虛擬資料表選項／守衛／宣告與模組移除計畫（`csv_vtab_api`、`dbpage_vtab_api`、`declare_vtab_api`、`drop_modules`）** —— `csv_vtab_api/{options, schema}` 對 CSV 分隔字元／引號選項與 `CREATE TABLE x(c0 TEXT, ...)` 推論進行建模；`dbpage_vtab_api/{row, write_guard}` 強制執行唯讀、第 1 頁 `writable_schema` 以及作用中交易寫入守衛；`declare_vtab_api/{declaration, engine}` 驗證 `CREATE` 虛擬資料表宣告；而 `drop_modules/{keep_list, plan}` 則圍繞 `recommended_safe_keep` 將已登錄模組劃分為保留集與移除集。
- **預設值、延遲外鍵、解構函式與雙引號字串（`default_value_api`、`deferred_fk_api`、`destructor_api`、`double_quoted_string_api`）** —— `default_value_api/{current_marker, form}` 區分 `CURRENT_*` 執行期常數、常值以及 `ADD COLUMN` 禁止的運算式；`deferred_fk_api/{constraint_mode, violation_set}` 追蹤陳述式層級對比提交層級的外鍵強制執行以及待處理違規計數；`destructor_api/{kind, engine}` 對 `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` 指標與呼叫計數進行建模；而 `double_quoted_string_api/{context, resolver}` 則強制執行防禦性／舊版 DQS 後備規則，同時在 `PRAGMA` 中拒絕舊版 DQS。
- **查詢計畫／作業碼輸出、執行回呼與擴展結果碼（`eqp_node_emitter`、`exec_row_callback`、`explain_opcode_dump`、`extended_codes`）** —— `eqp_node_emitter/{node, render}` 追蹤迴圈安全的 `EXPLAIN QUERY PLAN` 節點深度並繪製帶 `|--` 縮排的樹狀輸出；`exec_row_callback/{row, verdict}` 檢查回呼資料列元數並將非零回傳值對應至 `SQLITE_ABORT`（`4`）；`explain_opcode_dump/{row, formatter}` 格式化八欄管線符號分隔的 `EXPLAIN` 資料列；而 `extended_codes/{state, engine}` 則投影擴展錯誤碼，或在停用時將其遮罩為主 8 位元代碼。
- **運算式常數摺疊、去關聯、運算式索引與運算子優先順序（`expr_const_folding`、`expr_decorrelation`、`expr_index_api`、`expr_precedence_api`）** —— `expr_const_folding/{level, classify}` 評估四層常數摺疊下確界格與資料列迴圈提升資格；`expr_decorrelation/{position, eligibility}` 將半聯結、反半聯結、純量與 `FROM` 子查詢去關聯判定分類；`expr_index_api/{expr_key, spec}` 區分一般、混合與純運算式索引；而 `expr_precedence_api/{op, level}` 則橫跨 11 個優先順序層級與左／右／無結合性編碼 SQLite 的 32 種運算式運算子。

### VFS 旗標與 `a..c` 單檔案目錄 {#vfs-flags-and-a-c-catalogue-subsystems}

五個 L0 VFS 旗標目錄與三十四個 `a..c` 單檔案目錄擴展了針對 SQLite C-API 位元遮罩、PRAGMA 閘道、B-tree 平衡／搜尋規則、參數／欄位存取器以及 SQL 運算式求值器的直譯器一致性涵蓋：

- **L0 VFS 旗標目錄（`access_flags`、`iocap_flags`、`lock_modes`、`shm_flags`、`sync_flags`）** —— 編碼 `SQLITE_ACCESS_*`、`SQLITE_IOCAP_*` 原子寫入大小分類、§7.4 `SQLITE_LOCK_*` 升級狀態轉移、8 槽 `SQLITE_SHM_*` / 32 KiB 區域進位以及 `SQLITE_SYNC_*` 位元遮罩。
- **彙總、繫結、備份、自動遞增與布隆過濾器目錄（`aggregate_context_api/slot`、`aggregate_window_fn_api/hook`、`autoincrement_register_api/register_`、`backup_attach_api/init_spec`、`bind_clear_api/engine`、`bind_parameter_count_api/count`、`bind_parameter_index_api/lookup`、`bind_parameter_name_api/reverse`、`bind_pointer_destructor_api/slot`、`bloom_filter_api/spec`、`clear_bindings_api/clear`）** —— 固定彙總槽位配置、視窗函式 `xStep`/`xFinal`/`xValue`/`xInverse` 分派、單調 `AUTOINCREMENT` 上限、備份初始化控制代碼檢查、參數計數／索引／名稱／清除／指標解構函式規則，以及布隆過濾器偽陽性率（FPR）啟發式。
- **B-tree 平衡／搜尋、忙碌退避與 `carray()` 虛擬資料表（`btree_balance_invariant/invariant_`、`btree_balance_strategy/strategy`、`btree_seek_op_codes/op`、`busy_retry_policy/schedule`、`carray_vtab_api/vtab`）** —— 檢查七項 B-tree 不變量、`balance_quick`/`deeper`/`nonroot` 策略選擇、`EQ`/`GE`/`LE`/`GT`/`LT` 搜尋反轉、12 步預設忙碌處理常式排程，以及 `carray()` 元素型別與過濾檢查。
- **PRAGMA 閘道與容量設定（`application_id_pragma/field`、`auto_vacuum_pragma/mode`、`automatic_index_pragma/gate`、`cache_size_pragma/size`、`case_sensitive_like_pragma/pragma_`、`cell_size_check_pragma/gate`、`compile_options_pragma/flags`）** —— 涵蓋偏移量 68 大端序 `application_id` ASCII 魔術數、空資料庫 `auto_vacuum`、規劃器 `automatic_index` 警告、分頁／KiB `cache_size` 計算、ASCII `LIKE` 大小寫摺疊、`cell_size_check` `SQLITE_CORRUPT`（`11`）以及 `compile_options` 可用性解析。
- **SQL 運算式、欄位存取器、複合 SELECT 與衝突動作（`between_op_api/rewrite`、`case_when_api/shape`、`char_fn_api/fn_`、`check_tri_valued_api/verdict`、`column_count_api/count`、`column_decltype_api/decltype`、`column_origin_name_api/trace`、`column_type_api/type_`、`compound_select_api/op`、`concat_ws_fn/fn_`、`conflict_clause_api/action`）** —— 涵蓋三值 `BETWEEN`/`CHECK`（`275`）、`CASE` 可空性、`char`/`unicode`/`hex`/`unhex` 元數、欄位計數／宣告型別／來源／型別強制轉換、`UNION`/`INTERSECT`/`EXCEPT` 鏈結、`concat_ws` 略過 NULL 以及 `ON CONFLICT`（`ROLLBACK`..`REPLACE`）動作碼。

### `d..j` 單檔案目錄 {#d-j-single-file-catalogue-subsystems}

四十個 `d..j` 單檔案目錄將直譯器一致性涵蓋擴展至連線內省、PRAGMA 與日誌模式狀態機、DDL／外鍵驗證、規劃器運算式／提示規則，以及 SQL／FTS5／JSON1 內建函式：

- **連線內省、錯誤與記憶體釋放（`data_count_api/probe`、`db_cacheflush_api/flush`、`db_filename_api/lookup`、`db_readonly_api/check`、`db_release_memory_per_conn_api/release`、`dbpage_writeguard_api/guard`、`dbstatus_op_codes/op`、`error_offset_api/offset`、`error_str_api/table`、`expanded_sql_api/forms`）** —— 固定 `sqlite3_data_count` 階段、髒頁 `cacheflush`、結構描述檔案名稱與唯讀原因、逐連線快取釋放臨界值、`dbpage` 寫入守衛、13 個 `SQLITE_DBSTATUS_*` 操作碼、SQL 錯誤位元組偏移量與主／擴展 `errstr` 查詢，以及 `sql`/`expanded_sql`/`normalized_sql` 指標生命週期。
- **PRAGMA 閘道、日誌模式與增量空間回收（`data_version_pragma/reading`、`defer_foreign_keys_pragma/gate`、`foreign_keys_pragma/gate`、`freelist_count_pragma/reading`、`incremental_vacuum_api/step`、`journal_mode_pragma_api/mode_`、`journal_mode_transition/action`、`journal_size_limit_api/limit`）** —— 涵蓋外部提交偵測、`foreign_keys` 與交易作用域 `defer_foreign_keys` 閘道、可用空間串列碎片化建議、`incremental_vacuum(N)` 步數箝位、六種 `journal_mode` 設定檔、WAL／回滾日誌排他鎖轉換規劃，以及提交後 `journal_size_limit` 截斷。
- **DDL/DML、外鍵、檢視表與衝突動詞（`declared_type_parser_api/parsed`、`drop_modules_keepset_api/keepset`、`drop_view_api/spec`、`fk_trigger_interaction/phase`、`fkey_check_api/row`、`insert_on_conflict_api/verb`）** —— 測試帶溢位飽和處理的 `(N, M)` 宣告型別剖析、`sqlite3_drop_modules` 保留集劃分、`DROP VIEW [IF EXISTS]` 檢查、7 階段觸發器／外鍵寫入順序、`PRAGMA foreign_key_check` 資料列，以及 `INSERT OR` 衝突動詞（`1..5`）。
- **運算式、規劃器提示、常值與識別字雜湊（`date_modifier_grammar/modifier`、`expr_affinity_resolver/node`、`expr_collation_carry/rule`、`expr_in_subquery_api/strategy`、`float_literal_guard/guard`、`hash_api/table`、`index_hint_api/hint`、`index_scan_hint_api/flag`）** —— 驗證日期時間單位與修飾詞、§4.2 運算式親和性與 `COLLATE` 傳遞優先順序、`IN` 子查詢具體化策略、REAL 對比 INTEGER 儲存類別守衛、ASCII 不分大小寫 `HashTable`、`INDEXED BY`/`NOT INDEXED` 提示，以及掃描提示位元遮罩。
- **SQL 函式、JSON 彙總、FTS5 與虛擬資料表（`format_fn/spec_`、`fts5_auxiliary_api/method`、`fts5_offsets_fn_api/auxdata`、`generate_series_vtab/series`、`glob_pattern_api/pattern`、`iif_three_arg_fn/fn_`、`json_group_array_fn/agg`、`json_group_object_fn/agg`）** —— 涵蓋 `printf`/`format` `%q`/`%Q` 格式規格、13 個 FTS5 輔助回呼與 `offsets()` 命中呈現、`generate_series` 預設值與方向、`LIKE`/`GLOB` 索引範圍化簡、三值 `iif()`，以及 `'J'` 子型別（`0x4A`）`json_group_array`/`json_group_object` 累加器。

### `j..r` 單檔案目錄 {#j-r-single-file-catalogue-subsystems}

四十個 `j..r` 單檔案目錄將直譯器一致性涵蓋擴展至 JSON1 合併／走訪器語意、SQL NULL／數值／排序規則、PRAGMA 持久性與隔離切換開關、分頁器／快取／mmap 預算，以及開啟／預備／唯讀 C-API 契約：

- **JSON1、關鍵字、SQL 運算子與 NULL／數值輔助函式（`json_patch_merge_api/rule`、`json_tree_vtab_api/walker`、`keyword_check_api/table`、`like_escape_clause_api/clause`、`limit_clause_validator/clause`、`null_op_api/ops`、`null_safe_compare_op_api/ops`、`nullif_coalesce_api/fn_`、`numeric_affinity_coerce_api/coerce`、`numeric_literal_parser_api/literal`）** —— 涵蓋 RFC 7396 合併修補判定、`json_each`/`json_tree` 8 欄走訪器、147 個 SQLite 關鍵字與引號跳脫建議、`LIKE ESCAPE` 驗證、`LIMIT`/`OFFSET` 溢位守衛、`IS`/`IS DISTINCT FROM`、`NULLIF`/`COALESCE`/`IFNULL` 求值、NUMERIC 親和性強制轉換，以及十進位／`0x`／`0b`／科學記號常值剖析。
- **定序、排序、位元組長度與 PRNG 內建函式（`nocase_ascii_fold/fold`、`nocase_icu_compat_api/policy`、`octet_length_fn/fn_`、`order_by_term_api/term`、`random_bytes_stream_api/stream`、`random_vtab_api/fn_`）** —— 驗證 ASCII `NOCASE` 位元組摺疊對比 ICU 地區設定策略、`octet_length()` 序列化型別寬度（包含 `Int64.MIN` 的 8 位元組邊界）、`ORDER BY` `NULLS FIRST`/`LAST` 與欄位索引檢查、`sqlite3_randomness` 播種／重新播種臨界值，以及 `random()`/`randomblob(n)` 箝位。
- **PRAGMA 閘道、開關與持久性策略（`legacy_alter_table_pragma/gate`、`legacy_file_format_pragma/gate`、`locking_mode_pragma/gate`、`pragma_analysis_limit_api/limit`、`pragma_foreign_keys_toggle/toggle`、`pragma_optimize_api/mask`、`pragma_query_only_api/toggle`、`pragma_synchronous_mode/mode`、`query_only_pragma/gate`、`read_uncommitted_pragma/gate`）** —— 測試 `legacy_alter_table` 改寫、結構描述格式版本 `1..4`、`locking_mode` 無 SHM 的 WAL 與延遲切換、`analysis_limit` 取樣上限、延遲至交易邊界的 `foreign_keys` 切換、`optimize` 位元遮罩、`query_only` `SQLITE_READONLY`（`8`）閘道、`synchronous` `OFF`..`EXTRA` 持久性等級，以及 `read_uncommitted` 共用快取／WAL 規則。
- **記憶體、分頁快取、mmap、備份速率控制與回寫（`lookaside_two_size_api/pool`、`mmap_size_pragma/size`、`online_backup_rate/pacing`、`page_cache_sizing_api/cache_size`、`page_count_pragma/reading`、`page_write_back_budget_api/budget`、`pragma_mmap_size_api/setting`）** —— 固定大小規格拆分 lookaside 路由、`mmap_size` 分頁大小取整與上限、`sqlite3_backup_step` 速率控制與預估剩餘時間（ETA）計算、`-2000` KiB `cache_size` 分頁數、2 的次方 `page_count` 驗證（`512..65536`），以及權杖桶回寫預算。
- **開啟／預備旗標、互斥鎖、進度節拍與唯讀模式（`mutex_class_api/classes`、`open_v2_flags_api/flags`、`prepare_tail_api/walker`、`prepare_v3_flags_api/flags`、`progress_handler_api/handler`、`readonly_db_detect/reason`、`readonly_shm_mode_api/mode`）** —— 涵蓋 14 個 `SQLITE_MUTEX_*` 類別、11 個 `SQLITE_OPEN_*` 旗標與模式衝突檢查、註解／空白 SQL 尾端走訪、`SQLITE_PREPARE_*` 釘選旗標、`sqlite3_progress_handler` 節拍（`SQLITE_INTERRUPT = 9`）、7 個 `SQLITE_READONLY_*` 擴展錯誤碼，以及唯讀 `-shm` 後備解析。

### `r..z` 單檔案目錄 {#r-z-single-file-catalogue-subsystems}

最後六十四個 `r..z` 單檔案目錄完成了涵蓋整個 `core.database.sqlite.native` 目錄介面的直譯器一致性涵蓋：

- **觸發器、PRAGMA、持久性與暫存／WAL 設定（`recursive_trigger_pragma/gate`、`schema_cookie_api/cookie`、`secure_delete_api/mode`、`secure_delete_pragma/gate`、`synchronous_pragma/level`、`temp_store_policy/store`、`temp_store_pragma/store`、`trigger_recursion_limit/gate`、`user_version_pragma/field`、`vacuum_truncate_api/plan`、`wal_autocheckpoint_pragma/setting`）** —— 固定遞迴觸發器深度上限（`SQLITE_TOOBIG = 18`）、`u32` 結構描述 cookie 失效、`secure_delete` `OFF`/`ON`/`FAST`（`3.31.0`）、`synchronous` WAL／回滾風險、`temp_store` 底層儲存解析、偏移量 60 `user_version` 移轉、`VACUUM` 截斷空間節省，以及 1000 訊框 `wal_autocheckpoint` 重設。
- **陳述式生命週期、scanstatus、遙測與交易狀態（`scanstatus_v2_op_codes/op`、`stmt_busy_api/state`、`stmt_expired/engine`、`stmt_isexplain_api/probe`、`stmt_readonly_api/classify`、`stmt_status_op_codes/op`、`system_errno_api/probe`、`total_changes64_api/counters`、`trace_v2_payload_api/payload`、`txn_state_api/state`、`update_hook_payload/event`）** —— 測試 8 個 `SQLITE_SCANSTAT_*` 與 9 個 `SQLITE_STMTSTATUS_*` 操作碼、陳述式忙碌／過期／EXPLAIN／唯讀探測、POSIX 與 Windows errno 分類器、含 32 位元飽和處理的 64 位元資料列變更計數器、`SQLITE_TRACE_*` 遮罩、多結構描述 `txn_state` 升級，以及 `update_hook` 資料庫作用域。
- **規劃器、統計資料、子查詢、排序器與 VDBE 子程式（`returning_clause_shape/output`、`scan_direction_api/direction`、`sorter_config_api/config`、`stat1_schema_api/row`、`stat4_sample_api/sample`、`stat4_sample_blob/shape`、`subquery_coroutine_api/coroutine`、`subquery_materialization_api/strategy`、`truncate_optimization/eligibility`、`union_all_flatten_api/rule`、`vdbe_subprogram_api/frame`）** —— 驗證 `RETURNING` 前／後快照、反向索引掃描、K 路排序器溢寫與合併趟、`sqlite_stat1`/`sqlite_stat4` 資料列與樣本 blob、協程讓出／恢復平衡、子查詢扁平化／具體化／協程策略、`DELETE` 截斷阻礙條件、`UNION ALL` 扁平化，以及 VDBE 子程式呼叫堆疊。
- **值、編碼、建構器、SQL 函式與 URI 參數（`regexp_fn_api/hook`、`result_subtype_api/subtype`、`serial_type_api/kind`、`sqlite3_str_builder_api/builder`、`string_agg_fn/agg`、`text_to_int_strict_api/parse_`、`unixepoch_fn/fn_`、`uri_param_decode_api/decoder`、`utf8_validator/validator`、`value_frombind_api/probe`、`value_pointer_type_api/retrieve`）** —— 涵蓋 `regexp(pattern, subject)` 查詢、`'J'`/`'B'` 子型別與 `SUBTYPE_NOCHANGE`、記錄序列化型別 `0..13+`、`sqlite3_str` UTF-8 與 `TOOBIG`（`18`）語意、`string_agg`、嚴格 `Int64` 與 URI 參數解碼器、`unixepoch()`、RFC 3629 UTF-8 驗證、`frombind` 稽核標籤，以及具型別 `value_pointer` 比對。
- **C-API 組態、授權、快照、VFS 時鐘／PRNG 與 zeroblob（`set_authorizer_codes/codes`、`shared_cache_api/state`、`snapshot_get_open_api/snap`、`soft_int_api/engine`、`sqlite_db_config_op/op`、`sqlite_version_fmt/version`、`vfs_xcurrenttime_api/clock`、`vfs_xrandomness_api/method`、`vfs_xsleep_api/request`、`zeroblob_fill_api/region`）** —— 固定 33 個授權器動作碼、已棄用的共用快取與軟堆積包裝器、WAL 快照鹽值比較、20 個 `SQLITE_DBCONFIG_*` 開關（`1000..1019`）、`3045002` 版本格式化、VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`，以及 `zeroblob` 具體化區域。
- **虛擬資料表協定、檔案控制操作碼與 SHM 屏障（`vtab_constraint_ops/op`、`vtab_distinct_api/mode`、`vtab_in_first_next_api/iter`、`vtab_nochange_api/detect`、`vtab_overload_function_api/request`、`vtab_rename_api/outcome`、`vtab_savepoint_methods/methods`、`vtab_update_api/op`、`xfilecontrol_opcodes/op`、`xshm_barrier_doc/memory_order`）** —— 驗證 16 個 `SQLITE_INDEX_CONSTRAINT_*` 操作碼、`DISTINCT` 模式 `0..3`、串流 `vtab_in_first`/`_next`、`vtab_nochange` 略過動作、`xFindFunction` 多載、`xRename`、`xSavepoint`/`xRelease`/`xRollbackTo`、`xUpdate` 分類、40 個 `SQLITE_FCNTL_*` 操作碼，以及 `MoSeqCst` `xShmBarrier` 雙重檢查記憶體屏障。

## INSERT 的由下而上執行流程 {#how-an-insert-flows-bottom-up}

具體說明「引擎實際上做了什麼」：

1. **L7** 接收 `db.execute("INSERT INTO t VALUES (1)")`。能力門檻會檢查
   該連線是否為 `CmWrite` 或 `CmAdmin`。
2. **L6** 取得預備陳述式快取；若該 SQL 未被快取，則向 **L5** 呼叫
   `compile(sql)`。
3. **L5.lexer** 將 `INSERT`、`INTO`、`t`、`VALUES`、`(`、`1`、`)` 切分為
   記號。
4. **L5.parser** 在 AST 中組裝出 `SqlStatement.SInsert(InsertStmt { … })`。
5. **L5.resolver** 將 `t` 綁定至結構描述快取中的資料表 ID、解析欄位型別，
   並對常值 `1` 套用親和性。
6. **L5.planner** 選擇「rowid 路徑」（單一常值插入無需索引），並產生一個
   小型計畫。
7. **L5.codegen** 發出包含以下操作碼的 `VdbeProgram`：`Init` /
   `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`。
8. **L6.bridge** 從連線植入（seed）游標；**L4.interpreter** 執行
   `step()` 直到回傳 `Done` 或 `ExecError`。
9. **L4.opcodes**（`Insert`）會寫入游標的資料列儲存區，或對於分頁支援的
   游標透過 `cursor_btree_bridge` 在具體化的葉分頁上呼叫 `op_insert`
   （若葉分頁將溢位則傳回錯誤而非進行分裂）。
10. 持久化至磁碟時，髒分頁會在提交時流經 **L1.page_cache**、**L1.pager**
    （WAL 訊框或回滾日誌）與 **L0.posix_vfs**（`pwrite` + `fsync`）。
11. **L4** 將 `Done` 傳回給 **L6**，後者將游標位置與待寫入的資料列寫回連線。
12. **L7** 將 `Done` 映射為 `Result.Ok(())`。

若 L1..L4 之間任何環節失敗，錯誤會以 `ExecError(code, msg)` 的形式向上冒
泡，經由 L6 包裝為 `StmtError`，最後由 L7 以 `SqliteApiDbError.DbStmtError(_)` 的
形式呈現給使用者（若代碼符合已知類別，則對應至更具體的 L7 變體——
`SqliteApiDbError.DbConstraint`、`SqliteApiDbError.DbBusy`、`SqliteApiDbError.DbReadonly`）。位於
`core.database.sqlite.error` 的配接器層會將這些內部 L7 變體映射至 Spindle 的
通用 `DbError.Adapter` 與 `DbError.QueryFailed` 變體。

### 加密金鑰衍生能力 {#encryption-kdf-capabilities}

`core.database.sqlite.native.encryption.kdf` 底下的分頁層級加密將**語意 KDF 能力**與封存檔完整性分開：

| 演算法 | 建構子 | `capability()` | `derive(...)` 行為 |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | 複製符合 `params.key_len()` 的呼叫端提供金鑰 |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | 透過 RFC 8018 PBKDF2-HMAC-SHA256 衍生金鑰（`cost >= 1000`） |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | 驗證參數邊界並回傳 `KdfError.KeUnsupported(...)`，不進行靜默降級回退 |

在向呼叫端呈現 KDF 選項時，請於開啟加密資料庫前先查詢 `supported_kdf_names()` 或 `kdf_capability_by_name(&name)`：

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

`core.database.sqlite.native.encryption` 底下的兄弟模組涵蓋分頁選擇、金鑰輪換與 AEAD 訊框封裝：

- **`encryption.policy`** — `EncryptionPolicy` 透過 `should_encrypt` 選擇要加密所有分頁（`EpEncryptAll`）、僅加密編號 `>= 2` 的使用者分頁同時保留第 1 頁的 SQLite 標頭可讀（`EpUserPagesOnly`），或是不加密任何分頁（`EpNone`）。
- **`encryption.key_ring`** — `KeyRing` 跨輪換週期追蹤作用中與歷史金鑰材料：`install` 會關閉前一個作用中金鑰的有效視窗並傳回單調遞增的 `key_id`，`lookup` 會在輪換期間解析歷史金鑰以供解密，而 `retire` 僅會移除歷史金鑰並拒絕將目前作用中的金鑰退役。
- **`encryption.cipher`** — `PageCipher` 的實作包含 `null_cipher()`（零位元組額外負擔的透傳）、`aes_gcm_cipher(key)`（AES-256-GCM）與 `chacha20_cipher(key)`（ChaCha20-Poly1305）；後兩者皆將分頁封裝為 `nonce (12B) || ciphertext || tag (16B)`，在金鑰錯誤或位元組遭竄改時回報 `CeAuthFailure`，在訊框遭截斷時回報 `CeMalformedPage`。

## 各層測試策略 {#testing-strategy-per-layer}

| 層級 | 冒煙測試（型別檢查通過） | 執行測試（Run-tests） | 性質測試 | 與 C-SQLite 的差異測試 |
|-------|-----------------------|-----------|----------------|--------------------------|
| L0 | ✓（每個 VFS 方法的目錄） | ✓ `memdb_open_write_read.vr` | 已建立骨架，尚無測試架構 | — |
| L1 | ✓ | ✓ `page_roundtrip.vr`（單頁）；多頁降級為型別檢查通過（受限於直譯器效能） | 日誌重播向量 | — |
| L2 | ✓（varint、親和性、定序規則……） | ✓ `varint_roundtrip.vr`、`crc32_vectors.vr` | varint 來回測試 | 對照 C 的位元組向量 |
| L3 | ✓ | — | 已建立骨架 | — |
| L4 | ✓（依操作碼） | — | — | — |
| L5 | ✓（依 SQL 功能） | — | — | 對照 C-SQLite 的跨實作 SQL 差異夾具 |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### 比對觀察結果 {#comparing-observed-results}

差異比較器（differential comparator）接受兩個 `RunResult` 值與一種比較模
式。精確資料列（exact rows）會保留順序。資料列集合等價（rowset
equivalence）允許重新排序，但要求每筆資料列具有相同的出現次數
（multiplicity）。錯誤類別比較則要求兩次執行都回報預期的錯誤類別。

進行副作用比較時，請使用
`side_effect(changes, last_insert_rowid, pragmas_after)` 建構觀察結果。
每個 `pragma_state(name, value)` 會記錄一項觀察到的設定。比較器會檢查兩
個計數器以及觀察到的名稱與值（包含重複的觀察項目）。即使觀察項目的數量維
持不變，只要變更其中一項設定就會產生不符結果。

### 建置程式庫 {#building-the-library}

標準程式庫預編譯器會檢查選取的原始碼模組，並在嚴格的 VBC 政策下對方法主
體進行降階。程式庫方法中未解析的參考必須在宣告該呼叫的模組中修復。若語意
檢查失敗，將阻止程式庫封存檔的發布。

## 延伸閱讀 {#see-also}

- [`core.database`](./database) —— Spindle 框架概覽、能力層級、連線池與公開 SQLite API。
- [`core.database.postgres`](./database-postgres) —— 純 Verum PostgreSQL 驅動程式。
- [`core.database.mysql`](./database-mysql) —— 純 Verum MySQL 8 驅動程式。
- 目錄命名防呆規範——一個會在每次執行時走訪
  `core/database/sqlite/native/` 的 CI 測試，用以防止目錄內部發生標準程
  式庫名稱遮蔽（`Result`、`Maybe`、`List`、`Map`、`Set`、`Bytes`……）。
