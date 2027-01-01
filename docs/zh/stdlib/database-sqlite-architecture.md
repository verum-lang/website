---
title: "Loom — SQLite 引擎深度解析"
description: "core.database.sqlite.native 的分层架构——从 VFS 到公共 API，涵盖模块级拆解、数据流与层级不变量。"
status: partial
status_detail: "Ring 5（domain）。原生 SQLite 的 L0 至 L7 层在 l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}、l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}、l2_record/{affinity, collation, record, strict, type_coercion, varint}、l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}、l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}、l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}、l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}、l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} 以及子系统 alter/{delta, engine, op, validator}、auth/{action, decision, dispatch}、autovacuum_pages_api/{decision, engine, request}、backup/{policy, progress, state}、backup_api/{handle, outcome, request}、bind/{bindset, error, index, param}、bind_pointer/{engine, handle, tag}、builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}、busy_timeout/{engine, handler, timeout}、changegroup/{group, ingest, outcome}、changes/{counter, engine, snapshot}、changeset_iter/{apply, iter_state, op}、checkpoint_api/{autoconfig, progress, request}、close_api/{engine, mode, state}、column/{coerce, row, spec, value}、complete/{engine, scanner, state}、concurrency/{busy, deadlock, pool, snapshot, thread_safety}、config/{db_op, engine, global_op, value}、constraints/{conflict, enforce, spec}、context_api/{auxdata, context, result}、create_collation/{needed, outcome, spec}、create_function/{kind, outcome, spec}、cte_api/{clause, definition, materialization}、datetime/{format, instant, iso, julian, modifier}、dbstat/{foreign_key_info, index_info, page_stat, series, table_info}、deserialize/{engine, flags, image}、differential/{case, compare, oracle, result}、distribution/{features, manifest, version}、dst/{bridge, fault, generator, harness, op, oracle, seed}、encryption/{cipher, kdf, key_ring, policy}、errors/{code, engine, message}、exec/{callback, engine, row}、explain/{formatter, query_plan, vdbe_row}、export/{data_dump, restore, schema_dump, value}、ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}、file_control/{opcode, request, result}、filename_api/{engine, filename, uri}、finalize/{action, outcome}、free_api/{engine, ptr}、freelist_api/{kind, trunk}、fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}、fts5_api/{api, registration}、fts5_ranking_api/{params, score}、full_outer_join_api/{join_kind, pair, plan}、fuzz/{corpus, crash, format, grammar, mutation, wal}、generated_col_api/{spec, storage}、get_table_api/{engine, matrix}、having_clause_api/{reference, rule}、hooks_api/{callback_registry, dispatcher, engine, op, registration}、hot_journal_detector/{signal, verdict}、identifier_quote_api/{classify, style}、incrblob/{engine, error, flags, handle}、index_key_sort_api/{key_column, nulls_policy}、index_variants/{descriptor, estimator, kind}、initialize/{engine, phase}、integer_overflow_api/{arithmetic, policy}、integrity/{engine, error, mode, report}、integrity_walker_api/{finding, walker}、interrupt/{engine, token}、interrupt_deadline/{deadline, engine}、io_methods/{method_set, version}、iter/{collect, cursor, outcome}、journal_header_api/{constants, header}、journal_mode/{mode, semantics, transition}、json1_fn_taxonomy/{entry, kind}、json_each_api/{mode, row_shape}、json_path_api/{path, segment}、json_subtype/{dispatch, tag}、jsonb_binary_format/{element, header}、keyword_api/{engine, table}、keyword_conflict_table/{class_, entry}、limits/{breach, dimension, policy, tracker}、limits_api/{budget, category}、load_extension/{engine, entry_point, policy, request}、lockfile/{region, state, transition}、log/{engine, level, record, sink}、lookaside_allocator_api/{config, stats}、malloc_fault_injection/{engine, schedule}、master_btree_meta/{meta, row}、math_fn_package/{kind, registry}、mem_methods/{engine, stats, vtable}、memdb_vfs_api/{policy, uri}、memory_stats/{counter, engine, release}、mmap_region_api/{policy, region}、mutex/{kind, methods, state}、mutex_assertions/{engine, mode}、next_stmt/{engine, stmt_list}、observability/{exporter, metric, registry, span}、omit_join_ordering/{lattice, reason}、opcode_catalog/{effects, error_codes, metadata, operand_shape}、open_v2/{flags, result, target}、os_init_api/{engine, phase}、overflow_page_api/{chain, layout}、page_struct/{extra, page}、pager_state_machine/{state, transition}、partial_index_api/{applicability, spec}、pcache_api/{cache, engine, page_slot}、pcache_dirty_list/{list, state}、pcache_methods/{engine, flags, vtable}、planner_cost/{cost, explain, join_order, selectivity, stats}、pragma_op_list/{category, names}、pragmas/{config, dispatch, extended, registry}、prefix_like_opt/{pattern, range}、prepare/{flags, request, result}、preupdate_api/{context, value_view}、printf_api/{builder, conv, engine}、prng/{arc4, engine, seed}、progress/{engine, handler, tick}、pushdown_filter_api/{eligibility, target}、query_flattening_rule/{context, rule}、query_invariant_hoist/{dependency, plan}、randomness_api/{engine, request}、rebaser/{config, handle, outcome}、recursive_cte_queue/{mode, queue}、release_memory_global/{engine, request}、result_api/{engine, error, payload}、returning_clause_api/{engine, row, spec}、row_value_api/{compare, shape}、rowid_api/{kind, policy}、rtree_geom/{registration, verdict}、rtree_index_info/{bbox, node}、savepoint_ops_api/{op, stack}、scanstatus_v2/{fetch, flags, reset}、schema_migration_state/{phase, session}、schema_version_api/{counters, engine}、session_api/{handle, op, outcome}、session_attach_api/{mode, session}、shadow_vtab_meta_api/{fts5_family, rtree_family}、shutdown/{engine, phase, subsystem}、sleep_api/{engine, request}、snapshot_api/{handle, op, result}、snapshot_isolation_api/{handle, level}、soft_heap/{engine, limit, pressure}、sorter_api/{engine, pma, state}、sqlar_api/{compress, entry}、stmt_aggregate_api/{callback, lifecycle}、stmt_introspect/{counter, flags, sql_view}、stmt_param_mapping/{form, mapping}、strcmp_api/{compare, glob, like}、subjournal_api/{mark, record}、subprograms/{program, recursion, registry}、table_metadata/{column_info, query}、temp_path/{engine, slot}、test_control/{engine, opcode}、testing/{coverage, differential, dst, fuzz, test_vectors}、threadsafe/{engine, mode}、token_kind_api/{kind, properties}、tokenizer_interface_api/{method, token}、trace/{event, handler, payload}、trace_v1_legacy/{engine, kind}、trace_v2_api/{callback, engine, mask}、trigger_action_api/{event, spec, timing}、two_phase_commit_api/{coordinator, phase}、txn_rollback_ops/{mode, op, outcome}、unique_constraint_api/{constraint, fk_action, kind}、unix_vfs_lock_style/{decision, style}、unlock_notify/{engine, request}、update_from_api/{source, spec}、upsert_api/{action, clause, target}、utf16_codec/{byte_order, codec}、vacuum_into_api/{mode, spec}、value_api/{datatype, engine, value}、value_dup_api/{handle, registry}、vdbe_register_model/{cell, flags, kind}、verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}、version_api/{compile_option, engine, identity}、vfs_api/{entry, registry}、vfs_xshm_methods/{lock_op, method}、view_variants_api/{scope, spec}、virtual_column_api/{kind, spec}、vtab_collation/{engine, lookup}、vtab_in/{mode, registry}、vtab_module/{method_set, version}、wal2_mode_api/{engine, slot}、wal_frame_layout/{constants, file_header, frame_header}、walblock/{engine, mode, result}、where_clause_term_api/{clause, operator, term}、where_loop_cost_model/{logest, loop_}、win32_vfs_paths/{kind, prefix}、window_partition_api/{boundary, runner}、xfilter_argv_api/{frame, slot}、affinity_matrix_api/{affinity, classify}、alter_table_api/restriction、attach_detach_api/{directive, engine}、authorizer_api/{decision, engine}、bind_blob_v2/{engine, spec}、bind_parameter_api/{descriptor, table}、bind_text_v2/{engine, spec}、bind_zeroblob/{engine, spec}、bitvec_api/{bitvec, node}、bitvec_test_api/{bitvec, harness}、btree_cell_parse_api/{cell_kind, parsed}、changeset_apply_policy/{flags, policy}、changeset_op_codes/{conflict, row_op}、checkpoint_frame_range/{range, session}、cksm_file/{engine, status}、client_data/registry、collation_policy_api/{compare, policy}、column_origin/{engine, info}、column_text16/{engine, view}、commit_phasetwo/{engine, phase}、compile_option_detail/{category, flags}、create_table_default_cols/{implicit, infer}、cross_db_ref_api/{reference, resolver}、csv_vtab_api/{options, schema}、cursor_hint_codes/{flag, hint}、database_file_object/{handle, registry}、db_handle/{engine, handle}、db_release_memory_api/{engine, lookaside}、dbpage_vtab_api/{row, write_guard}、declare_vtab_api/{declaration, engine}、default_value_api/{current_marker, form}、deferred_fk_api/{constraint_mode, violation_set}、destructor_api/{engine, kind}、double_quoted_string_api/{context, resolver}、drop_modules/{keep_list, plan}、eqp_node_emitter/{node, render}、exec_row_callback/{row, verdict}、explain_opcode_dump/{formatter, row}、expr_const_folding/{classify, level}、expr_decorrelation/{eligibility, position}、expr_index_api/{expr_key, spec}、expr_precedence_api/{level, op}、extended_codes/{engine, state}、access_flags、iocap_flags、lock_modes、shm_flags、sync_flags、aggregate_context_api/slot、aggregate_window_fn_api/hook、application_id_pragma/field、auto_vacuum_pragma/mode、autoincrement_register_api/register_、automatic_index_pragma/gate、backup_attach_api/init_spec、between_op_api/rewrite、bind_clear_api/engine、bind_parameter_count_api/count、bind_parameter_index_api/lookup、bind_parameter_name_api/reverse、bind_pointer_destructor_api/slot、bloom_filter_api/spec、btree_balance_invariant/invariant_、btree_balance_strategy/strategy、btree_seek_op_codes/op、busy_retry_policy/schedule、cache_size_pragma/size、carray_vtab_api/vtab、case_sensitive_like_pragma/pragma_、case_when_api/shape、cell_size_check_pragma/gate、char_fn_api/fn_、check_tri_valued_api/verdict、clear_bindings_api/clear、column_count_api/count、column_decltype_api/decltype、column_origin_name_api/trace、column_type_api/type_、compile_options_pragma/flags、compound_select_api/op、concat_ws_fn/fn_、conflict_clause_api/action、data_count_api/probe、data_version_pragma/reading、date_modifier_grammar/modifier、db_cacheflush_api/flush、db_filename_api/lookup、db_readonly_api/check、db_release_memory_per_conn_api/release、dbpage_writeguard_api/guard、dbstatus_op_codes/op、declared_type_parser_api/parsed、defer_foreign_keys_pragma/gate、drop_modules_keepset_api/keepset、drop_view_api/spec、error_offset_api/offset、error_str_api/table、expanded_sql_api/forms、expr_affinity_resolver/node、expr_collation_carry/rule、expr_in_subquery_api/strategy、fk_trigger_interaction/phase、fkey_check_api/row、float_literal_guard/guard、foreign_keys_pragma/gate、format_fn/spec_、freelist_count_pragma/reading、fts5_auxiliary_api/method、fts5_offsets_fn_api/auxdata、generate_series_vtab/series、glob_pattern_api/pattern、hash_api/table、iif_three_arg_fn/fn_、incremental_vacuum_api/step、index_hint_api/hint、index_scan_hint_api/flag、insert_on_conflict_api/verb、journal_mode_pragma_api/mode_、journal_mode_transition/action、journal_size_limit_api/limit、json_group_array_fn/agg、json_group_object_fn/agg、json_patch_merge_api/rule、json_tree_vtab_api/walker、keyword_check_api/table、legacy_alter_table_pragma/gate、legacy_file_format_pragma/gate、like_escape_clause_api/clause、limit_clause_validator/clause、locking_mode_pragma/gate、lookaside_two_size_api/pool、mmap_size_pragma/size、mutex_class_api/classes、nocase_ascii_fold/fold、nocase_icu_compat_api/policy、null_op_api/ops、null_safe_compare_op_api/ops、nullif_coalesce_api/fn_、numeric_affinity_coerce_api/coerce、numeric_literal_parser_api/literal、octet_length_fn/fn_、online_backup_rate/pacing、open_v2_flags_api/flags、order_by_term_api/term、page_cache_sizing_api/cache_size、page_count_pragma/reading、page_write_back_budget_api/budget、pragma_analysis_limit_api/limit、pragma_foreign_keys_toggle/toggle、pragma_mmap_size_api/setting、pragma_optimize_api/mask、pragma_query_only_api/toggle、pragma_synchronous_mode/mode、prepare_tail_api/walker、prepare_v3_flags_api/flags、progress_handler_api/handler、query_only_pragma/gate、random_bytes_stream_api/stream、random_vtab_api/fn_、read_uncommitted_pragma/gate、readonly_db_detect/reason、readonly_shm_mode_api/mode、recursive_trigger_pragma/gate、regexp_fn_api/hook、result_subtype_api/subtype、returning_clause_shape/output、scan_direction_api/direction、scanstatus_v2_op_codes/op、schema_cookie_api/cookie、secure_delete_api/mode、secure_delete_pragma/gate、serial_type_api/kind、set_authorizer_codes/codes、shared_cache_api/state、snapshot_get_open_api/snap、soft_int_api/engine、sorter_config_api/config、sqlite3_str_builder_api/builder、sqlite_db_config_op/op、sqlite_version_fmt/version、stat1_schema_api/row、stat4_sample_api/sample、stat4_sample_blob/shape、stmt_busy_api/state、stmt_expired/engine、stmt_isexplain_api/probe、stmt_readonly_api/classify、stmt_status_op_codes/op、string_agg_fn/agg、subquery_coroutine_api/coroutine、subquery_materialization_api/strategy、synchronous_pragma/level、system_errno_api/probe、temp_store_policy/store、temp_store_pragma/store、text_to_int_strict_api/parse_、total_changes64_api/counters、trace_v2_payload_api/payload、trigger_recursion_limit/gate、truncate_optimization/eligibility、txn_state_api/state、union_all_flatten_api/rule、unixepoch_fn/fn_、update_hook_payload/event、uri_param_decode_api/decoder、user_version_pragma/field、utf8_validator/validator、vacuum_truncate_api/plan、value_frombind_api/probe、value_pointer_type_api/retrieve、vdbe_subprogram_api/frame、vfs_xcurrenttime_api/clock、vfs_xrandomness_api/method、vfs_xsleep_api/request、vtab_constraint_ops/op、vtab_distinct_api/mode、vtab_in_first_next_api/iter、vtab_nochange_api/detect、vtab_overload_function_api/request、vtab_rename_api/outcome、vtab_savepoint_methods/methods、vtab_update_api/op、wal_autocheckpoint_pragma/setting、xfilecontrol_opcodes/op、xshm_barrier_doc/memory_order、zeroblob_fill_api/region、profiler/{nodestat, opstat, report, session}、rbu/{handle, outcome, progress, stage}、recover/{config, handle, outcome, stats}、replication/{frame, lag, protocol, role, stream}、result_codes/{changeset, checkpoint, function, vtab}、rtree/{bbox, node, query, split, tree}、session/{apply, change, combinator, patch, recorder}、shadow_tables/{autoindex, master, sequence, temp}、sql_render/{expand, literal, normalize}、statistics/{analyze, histogram, selectivity, stat1}、status/{counter, database, kind, process, stmt}、stmt_cache/{cache, entry, key, policy}、test_vectors/{btree_cell, record_encoding, varint, wal_checksum}、text_encoding/{bom, detect_encoding, kind}、triggers/{fire, spec, store}、txn/{autocommit, engine, state}、uri/{decode, params, parser}、vacuum/{engine, incremental, mode, relocator}、views/{spec, store}、vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}、vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}、wal_index/{hash, header, reader, state} 与 window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit} 上均具备解释器一致性覆盖；完整的多页页管理器持久化、实时磁盘恢复以及跨引擎 SQL 差分验证仍处于部分完成状态。"
sidebar_position: 2
locale: "zh"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/zh/docs/stdlib/database-sqlite-architecture"
---

# Loom — SQLite 引擎深度解析 {#loom-sqlite-engine-deep-dive}

本页是对 [`core.database`](./database) 中高层概述的补充，逐层剖析了 `core/database/sqlite/native/l*` 下的每一个模块。
当你希望深入了解引擎本身（而非目录接口层）时，可将本页作为阅读顺序指南。

整个设计划分为八个层级（L0 至 L7），并遵循两条铁律：每一层仅依赖于其下方的层级，且每一层都恰好拥有一个稳定的向上边界。
目录（Catalogue）位于引擎**旁侧**——它们是由负责对应特性的层级所消费的类型化规范，而非调用链的组成部分。

层级划分如下（在此重述，使你无需查阅外部参考）：

| 层级 | 职责 | 向上层提供的契约 |
|-------|----------------|--------------------------------|
| L0 | VFS — 文件打开 / pread / pwrite / fsync / 锁 | 虚拟文件上的字节级页 I/O |
| L1 | 页管理器（Pager）— 页缓存、日志模式（回滚日志或 WAL）、CRC | 带校验和保证的类型化 `PageFrame` 句柄 |
| L2 | 记录编解码器 — varint、列式布局、类型亲和性 | `SerialType` 头部编解码器 + 亲和性/排序规则 |
| L3 | B 树 — 索引页、平衡、范围扫描 | `Btree` + `BtreeCursor` + 单元/页布局辅助函数 |
| L4 | VDBE — 字节码解释器、寄存器文件 | `Opcode` 流（`VdbeProgram`）→ 行流 |
| L5 | 编译器 — SQL → VDBE 程序 | 由 SQL `Text` 生成的 `VdbeProgram` |
| L6 | 会话 — 多语句状态、保存点、钩子 | 会话作用域的 `SqliteNativeConnection` 视图 |
| L7 | 公共 API — `Database`、`PreparedStatement` | 所有用户绑定的对外接口层 |

## 全局概览 {#bird-s-eye}

```text
                ┌──────────────────────┐
                │  L7  公共 API        │  Database, PreparedStatement
                │     （门面层）       │  open_*, query_*, transaction
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L6  会话            │  SqliteNativeConnection, SchemaCache,
                │     （每连接状态）   │  与 L4 游标的双向桥接
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L5  SQL 前端        │  lexer→parser→AST→resolver
                │     （文本 → 字节码）│  →planner→codegen
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L4  VDBE            │  VdbeProgram、Register、
                │     （字节码虚拟机） │  Cursor 表
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L3  B 树            │  Cursor、Page、Balance、
                │     （键化页）       │  溢出链
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L2  记录            │  Varint、类型亲和性、
                │     （行编解码器）   │  排序规则、严格模式
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L1  页管理器        │  Actor、页缓存、
                │     （持久化页）     │  WAL + 回滚日志
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L0  VFS             │  VfsProtocol、MemDb、
                │     （原始字节）     │  Posix、Mock、锁、shm
                └──────────────────────┘
```

自顶向下阅读可了解“公共接口是什么”，自底向上阅读可了解“一条 INSERT 实际上做了什么”。
本文档其余部分采用自底向上的顺序讲解各层，因为这正是各类保证逐层组合的顺序。

## 快速开始 {#quick-start}

直接演练 L0 内存 VFS（`memdb_vfs`）以及 L2 varint 编码（`varint`）与 SQLite §3.1 类型亲和性推断（`affinity`）：

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: 编码一个 64 位 rowid varint 并推断 SQLite 列亲和性。
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: 将编码后的 varint 写入内存 VFS 文件并读回。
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

## L0 — 虚拟文件系统 {#l0-virtual-filesystem}

**职责。** 将操作系统隐藏在一个极简的持久化字节存储协议之后。
L0 之上的所有模块仅与 `VfsProtocol` 交互。
这一层**不**了解页、事务或 SQL——它只处理文件和字节。

**`core/database/sqlite/native/l0_vfs/` 中的模块**

| 文件 | 用途 |
|------|---------|
| `vfs_protocol.vr` | `VfsProtocol` 协议定义（`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`），以及 `OpenFlags` 位域、`AccessKind` 枚举、`VfsError` |
| `file_vfs.vr` | 支撑各平台适配器的共享同步文件 VFS 实现 |
| `posix_vfs.vr` | Linux 与 macOS 后端（`@cfg(any(target_os = "linux", target_os = "macos"))`）；重导出基于 `core.sys.common` 与平台系统调用/`libSystem` 模块的 `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` |
| `win32_vfs.vr` | Windows 后端（`@cfg(target_os = "windows")`）；重导出 `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | 用于 `:memory:` 数据库和 DST 运行的纯内存实现。按页对齐的分块存储；具有确定性 |
| `mock_vfs.vr` | 故障注入后端（`inject_crash_after_fsync`、`inject_partial_write`、`set_disk_full_after`、`power_cycle`、`num_blobs`）——用于确定性模拟测试 |
| `locking.vr` | SQLite 的五态文件级锁状态机（UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE），以及熟知的字节偏移量 `PENDING_BYTE = 0x40000000`、`RESERVED_BYTE = 0x40000001`、`SHARED_FIRST = 0x40000002`、`SHARED_SIZE = 510` |
| `shm.vr` | 进程本地的 WAL 索引段，支持区域映射与劝告锁 |
| `clock.vr` | `xCurrentTime` / `xCurrentTimeInt64` 接口；参见目录 `vfs_xcurrenttime_api` |
| `registry.vr` | 具名 VFS 注册表（`sqlite3_vfs_register`）；在打开时解析 VFS 链 |
| `mod.vr` | 公共重导出 |

`ShmSegment.map(index, size, extend)` 返回一个 32 KiB 区域的可变切片。
新区域会以零填充。
一旦该切片离开作用域，再次映射同一索引即可看到此前通过该切片写入的字节。
若索引不存在且 `extend=false`，则返回 `NotFound`。
两种段实现都将各自的区域保存在进程内存中。
`MappedFileShm` 还会记录 VFS 路径。

**向上边界。** `SqliteFile`（已打开文件的句柄）以及 `VfsProtocol` 实例。
L1 在打开连接时获取这两者，并在连接的整个生命周期内持有它们。

**不变量。**
- 文件句柄的生命周期绝不会超过其所属的 VFS 实例。
- 锁的状态转换遵循 `locking.vr` 中的线性序列；非法跃迁（例如直接从 `SHARED → EXCLUSIVE`）会返回 `Result.Err(VfsError { kind: InvalidArgument, ... })`。
- 在生产环境中，`xRandomness` 必须产出非确定性字节；目录 `vfs_xrandomness_api` 按质量对随机源进行分类，从而使生产环境的 `PosixVfs` 拒绝模拟熵源或低质量熵源。

**运行时冒烟检查。**
- `memdb_open_write_read` —— 打开内存文件，在偏移量 0 与偏移量 4096 处各写入 128 字节，逐字节读回验证并关闭。

## L1 — 页管理器（Actor） {#l1-pager-actor}

**职责。** 将原始字节存储转化为持久化、支持事务的**页**。
拥有页缓存、WAL 或回滚日志以及检查点（checkpoint）循环。
L1 之上的所有模块看到的都是页——而非字节。

**`core/database/sqlite/native/l1_pager/` 中的模块**

| 文件 | 用途 |
|------|---------|
| `pager.vr` | 公共接口——`PageFrame`、`pager_read`、`pager_write`、`pager_flush`、`pager_commit`、`pager_write_sync`、`pager_close` |
| `actor.vr` | 页管理器作为受监督的 actor 运行。并发读操作共享同一个快照；写操作通过邮箱（mailbox）串行化 |
| `page_cache.vr` | 持有所有权的页缓冲区 LRU 缓存。代际标记（generation stamp）用于使陈旧条目失效。被固定（pinned）的页和当前脏页在可释放之前始终驻留缓存中。 |
| `db_header.vr` | 100 字节的 SQLite 数据库文件头（`magic`、`page_size`、`file_change_counter`、`database_size`、`freelist_trunk`、位于偏移量 68 的 `application_id`、位于偏移量 60 的 `user_version` 等）。偏移量绑定至目录 `application_id_pragma` 和 `user_version_pragma` |
| `recovery.vr` | 打开连接时的热日志（hot-journal）检测与回滚。参见 `hot_journal_detector` 目录 |
| `checkpointer.vr` | WAL 模式检查点循环。作为同级 actor 运行，通过邮箱深度施加背压 |
| `savepoint.vr` | 页管理器内部对 SAVEPOINT / RELEASE / ROLLBACK TO 的状态记录 |
| `snapshot.vr` | sqlite3_snapshot_get / _open 实现；对接至 `snapshot_get_open_api` |
| `wal_index.vr` | 内存中的 `.shm` WAL 索引哈希段、双副本头部、读取器标记与有界回填追踪 |
| `wal_page_arena.vr` | 用于 WAL 页缓冲区的带代际标签 `PageSlab` 内存池（arena）与 `PageHandleMap` |
| `wal_reader.vr` | 受快照限界的 WAL 帧查找与校验和验证 |
| `wal_state.vr` | WAL 帧计数、盐值（salt）与回填状态转移 |
| `wal_writer.vr` | WAL 帧追加、提交发布至 `WalIndex`、盐值轮换重置与截断 |
| `wal_pager.vr` | 基于 WAL 的页管理器，融合读己之写缓冲、冻结读取器快照以及通过 `CheckpointMode` 向基础页管理器刷写 |
| `wal_actor_bridge.vr` | `WalPagerActor` 消息桥接（`wal_pager_apply`、`wal_pager_apply_batch`），在页管理器 actor 协议下暴露 `WalPager` |
| `dst_wrapped_pager.vr` | `DstWrappedPager` 按调度驱动的故障注入器（`FaultDiskFull`、终止性 `FaultPowerLoss`）及崩溃后重新打开钩子 |
| `vfs_injection.vr` | `VfsInjection` 工厂（`ViMemory`、`ViPosixFile`、`ViDstWrapped`），用于在打开页管理器时选择底层 VFS |
| `journal/wal.vr` | WAL 校验和与线格式。一个 32 字节的文件头之后紧跟多个帧，每个帧包含一个 24 字节的帧头和一页数据。 |
| `journal/rollback.vr` | 回滚日志布局——按 `journal_header_api` 编码 |
| `mod.vr` | 公共重导出 |

`native.encryption.cipher` 中的页加密器使用 32 字节密钥。
AES-256-GCM 与 ChaCha20-Poly1305 会编码一个 12 字节 nonce、加密后的页字节以及一个 16 字节认证标签。
对于错误密钥或被篡改的标签，解密会返回 `CeAuthFailure`；对于长度不足以容纳 nonce 和标签的帧，返回 `CeMalformedPage`。
加密过程从页号派生 nonce。
使用同一密钥重写同一页会复用该 nonce，因此这些构造器要求此类重写必须使用新密钥。

**页访问。** `pager_read` 返回一个拥有所有权的 `PageFrame`。
使用 `page_number()`、`bytes()` 和 `is_dirty()` 来检查帧。
要替换某个页，请将 `PageFrame.new(number, data)` 传给 `pager_write`。
写入内容会在 `pager_flush` 或 `pager_commit` 期间落盘至数据库文件。

**不变量。**
- 读操作返回的帧拥有其页镜像的所有权。
  后续的缓存替换与检查点操作会保留该帧中的字节。
- WAL 魔数（magic）决定两个滚动 32 位累加和所使用的输入字是小端序还是大端序。
  恢复流程会先校验文件头的前 24 个字节，再校验每个帧头的前 8 个字节及其页内容。
  重新打开的写入器会从最后一个经过验证的提交点继续。
  [SQLite WAL 文件格式](https://www.sqlite.org/fileformat2.html#walformat)
- 每次打开连接时，热日志检测都会在首次读取之前运行。

**绑定行为的目录。** `pager_state_machine`、`mmap_region_api`、`checkpoint_frame_range`、`journal_mode_pragma_api`、`wal_index`、`walblock`、`subjournal_api`。

## L2 — 记录编解码器 {#l2-record-codec}

**职责。** 对 SQLite 的行记录格式进行编解码。
读取字节序列并生成带类型的寄存器值列表；以及将其写回。

**`core/database/sqlite/native/l2_record/` 中的模块**

| 文件 | 用途 |
|------|---------|
| `record.vr` | 记录头解析器/构建器；带 varint 前缀的类型码，后接原始负载字节 |
| `varint.vr` | SQLite varint 编解码器（1..9 字节；高位延续）。已对照 `varint_roundtrip.vr` 中的 C-SQLite 测试向量完成往返测试 |
| `affinity.vr` | 类型亲和性分类器（TEXT / NUMERIC / INTEGER / REAL / BLOB）；镜像自目录 `affinity_matrix_api` |
| `type_coercion.vr` | 亲和性驱动的隐式转换（算术运算中的 TEXT→NUMERIC；拼接中的 INTEGER→TEXT）；7 路分类器 |
| `collation.vr` | `Collation` 记录结构体（`CollationKind`、`UserCollationFn`、`CollationRegistry`）；内置提供 BINARY、NOCASE、RTRIM |
| `strict.vr` | STRICT 表的列类型强制检查；拒绝与声明类型不匹配的值 |
| `mod.vr` | 公共重导出 |

**向上边界。** `SerialType`、`RecordError`、`encode_record_header` 与 `decode_record_header`（以及 varint、亲和性、排序规则和严格类型分类器）——L3 与 L4 在 B 树单元中存储并解码记录负载。

**不变量。**
- 往返一致性：对于每一个有效的 `List<SerialType>`，`decode_record_header(encode_record_header(ts))` 均能还原出 `ts`（由 L2 记录属性测试套件覆盖）。
- Varint 绝不会产出超过 9 个字节的编码；也绝不会短于规范最短编码。
- 严格模式拒绝某个值，当且仅当亲和性强制转换会改变该值。

**绑定行为的目录。** `serial_type_api`、`affinity_matrix_api`、`numeric_affinity_coerce_api`、`collation_policy_api`、`text_to_int_strict_api`。

## L3 — B 树 {#l3-b-tree}

**职责。** 将页组织为有序的键化结构。
拥有支持向前扫描 / 向后扫描 / 按键定位的游标，以及在插入/删除时对页进行分裂与合并的平衡算法。

`core/database/sqlite/native/l3_btree/` 中的精选模块：

| 文件 | 用途 |
|------|---------|
| `comparator.vr` | 比较有符号 64 位 rowid，并在单个页上定位键或其插入位置 |
| `btree.vr` | 公共非泛型 `Btree` 接口——`btree_new`、`btree_root_page` |
| `btree_ops.vr` | 面向物化 `PageStore` 页的高层 `btree_seek`、`btree_insert_at_cursor` 与 `btree_delete_at_cursor` 操作 |
| `cursor.vr` | `BtreeCursor`——`cursor_new`、`cursor_root`、`cursor_is_valid`、`cursor_is_at_end`、`cursor_depth`、`cursor_current_page`、`cursor_current_cell`（行读写桥接 `op_insert`/`op_delete`/`op_column`/`op_rowid` 位于 `l4_vdbe/cursor_btree_bridge.vr`） |
| `cursor_seek.vr` | 从根到叶的下降遍历、二分单元查找以及页树的前向/后向导航 |
| `page_layout.vr` | 4 种单元类型的页格式：表叶页（0x0D）、表内部页（0x05）、索引叶页（0x0A）、索引内部页（0x02） |
| `balance.vr` | 遵循 `btree_balance_strategy` 的三策略平衡器（Quick / Deeper / Nonroot） |
| `overflow.vr` | 单元负载溢出链。最小/最大本地阈值与规范公式一致 |
| `record_compare.vr` | 遵循 SQLite 存储类顺序的 Binary、NOCASE、RTRIM 与 DESC 记录比较器 |
| `integrity.vr` | 对 B 树页的结构校验以及独立的空闲列表（freelist）链校验 |
| `mod.vr` | 公共重导出 |

`check_page(page_no, page_bytes, page_start)` 会在头部或指针数组被截断、头部偏移无效、或者单元指针落在声明的内容区域之外时报告页号。
未知的页类型会保留其原始字节。
指针数组按键序排列，因此其物理偏移量可能递增也可能递减。
`check_tree` 检查传入的根页。
`check_freelist` 沿空闲列表主干链遍历，并将其计数与声明的长度进行比较。

**向上边界。** `BtreeCursor`——B 树内部的有状态位置；除游标辅助函数与 L4 桥接外，对 VDBE 不透明。

`binary_search_cells` 接收已排序页的单元数量、目标键以及读取指定索引处单元键的回调。
命中时返回该索引与 `Equal`。
未命中时返回第一个更大单元的索引与 `Greater`；若游标应位于末尾之后，则返回单元数量与 `Less`。
空页返回索引 0 与 `Less`。

`materialize_page(bytes, db_header_offset, budget)` 读取单个 B 树页上的单元。
使用数据库头的值通过 `compute_local_payload_budget(page_size, reserved)` 构造 `budget`。
第一页使用偏移量 100，其余页使用 0。
该编解码器会检查传入的几何布局，并在每个物理页末尾保留预留字节。

`op_column` 通过游标的页存储读取选定的表记录或索引记录。
它会跟踪溢出页、遵守尾部预留字节约定，并使用数据库头指定的 UTF-8、UTF-16LE 或 UTF-16BE 编码解码文本。
存储的 SQL `NULL` 在每一列中仍保持为 null。
使用 `op_rowid` 读取表单元的有符号行标识符。
缺失页、畸形记录与无效游标位置均会返回游标错误。

`serialize_page` 以原始页大小重新打包物化后的页。
对于带有溢出负载的单元，物化后的单元包含存储在该页上的字节以及指向首个溢出页的四字节指针。
读取记录的其余部分需要跟踪溢出链。
本地负载长度的选择同时取决于 B 树页类型与可用页大小。
[SQLite B 树页格式](https://www.sqlite.org/fileformat2.html#b_tree_pages)

当树高发生变化时，根页保持在其原有页号上。
在树高增长时，`apply_balance_decision` 将 B 树内容移入新分配的子页。
当数据库使用预留空间时，需提供目标页缓冲区。
在树高收缩时，该操作会跟随根页的唯一子页。
如果其内容能装入根页，结果将包含替换后的根页和待回收的子页号；如果装不下，结果则不包含任何页变更。
返回的写入操作与页回收必须在同一个页管理器事务中原子性地一并应用。
第一页上的数据库头和现有页尾会保留在各自原有的物理位置。
任何维护校验和或认证页尾的 VFS 扩展都应负责处理这些页尾所需的变更。

VDBE 游标操作 `op_insert` 和 `op_delete` 会写入物化叶页的编码单元。
插入操作要求提供符合 SQLite 页上格式的完整单元。
在替换页之前，写入器会校验页的几何结构、游标位置以及结果所需空间。
第一页保留其数据库头，每个页保留其预留尾部。
任何需要分裂、兄弟页、父分隔符更新或溢出链变更的操作都会返回错误，并保持已存储的页原封不动。

B 树设计满足以下不变量：
- B 树深度绝不超过 `log_minfanout(table_size)`。
- 在 `balance()` 之后，所有叶页均达到 ≥ 最小本地填充率，或者其本身就是根页。
- 溢出链无环（由 `l3_btree/overflow.vr` 检查）。
- 单元序是全序的：依据页的排序规则，`key(cell[i]) < key(cell[i+1])`。

**绑定行为的目录。** `btree_balance_invariant`、`btree_balance_strategy`、`btree_cell_parse_api`、`btree_seek_op_codes`、`overflow_page_api`、`master_btree_meta`、`integrity_walker_api`、`bloom_filter_api`。

## L4 — VDBE {#l4-vdbe}

**职责。** 运行 L5 生成的字节码程序。
这是一台寄存器 SSA 虚拟机；`core/database/sqlite/native/l4_vdbe/opcode.vr` 定义了其指令集。

**`core/database/sqlite/native/l4_vdbe/` 中的模块**

| 文件 | 用途 |
|------|---------|
| `program.vr` | 已编译的 `VdbeProgram` 容器——操作码数组、常量池、参数映射、游标描述符 |
| `opcode.vr` | `Opcode` 枚举。每个变体都内联编码了其操作数寄存器/跳转目标 |
| `register.vr` | `Register` 值类型——`RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | 每语句游标表——由 `cur_idx` 索引的 N 个槽位；通过 `cursor_table.vr` 桥接至 L3 游标 |
| `cursor_btree_bridge.vr` | 基于 L3 `PageStore` 的页支持 VDBE 游标操作（`op_open_read`、`op_rewind`/`op_next`/`op_last`/`op_prev`、`op_rowid`、`op_column`、`op_seek`、`op_insert`、`op_delete`） |
| `cursor_btree_dispatch.vr` | 双后端游标分发器（`dispatch_rewind`、`dispatch_column`、`dispatch_next`、`dispatch_rowid`），将 `CskBtree` 路由至 `PageStore`，将 `CskEphemeral` 路由至行存储 |
| `interpreter.vr` | 基于步进的取指-译码-执行循环。`step(&mut VdbeState) → StepResult` 返回 `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | 字节码级窥孔优化；目前处于未激活状态 |
| `mod.vr` | 公共重导出 |

`ABS` 会保留整数和实数参数的存储类别。
对于文本和 BLOB，它会读取十进制前缀并返回实数。
没有数字前缀的参数返回 `0.0`。
SQL NULL 产出 NULL。
`-9223372036854775808` 的绝对值超出了有符号整数范围，因此语句会报告 `integer overflow`。

标量形式的 `min` 和 `max` 在任一参数为 NULL 时返回 NULL。
它们按 SQLite 存储类别顺序比较数字、文本和 BLOB。
整数与实数比较会保留全部 64 位整数位。
当各值比较相等时，`min` 取最后一个参数，而 `max` 取第一个参数。
例如，`min(7, 7.0)` 返回实数，而 `max(7, 7.0)` 返回整数。

`builtins.string_fns` 中的标量函数会保留完整的有符号 64 位范围。
对于包含 `-9223372036854775808` 的整数寄存器，`sql_quote` 返回其十进制文本，而 `length` 返回 20（包含负号）。
在 `builtins.datetime_fns` 中，`date_fn` 将公元零年前一年渲染为 `-0001`。
`strftime` 中的 `%Y` 格式会在其四字符宽度内计入负号，并将该年渲染为 `-001`。
对于 `1969-12-31 23:59:59.750`，`%s` 和 `unixepoch` 均给出 `-1`。

独立的 `ssa.builder` 模块由带类型指令构建控制流图。
值 ID 0 被保留，第一个新分配的值具有 ID 1。
值通过 `id()` 和 `kind()` 暴露其 ID 和声明类型。
`SsaProgram.value_count()` 给出下一个可用值 ID。
基本块在入口处接受 phi 指令，在主体中接受普通指令，并包含一条终结指令，因此一个空基本块会为 `total_instr_count()` 贡献一条指令。

对于不在图中的基本块，`Cfg.try_get_mut(id)` 返回 `None`。
`get(&id)` 和 `get_mut(&id)` 要求基本块已存在。
完成构建器（finalize）时会检查每个后继并计算前驱列表。
可通过 `prog.graph().get(&id).predecessor_count()` 和 `predecessor_at(index)` 读取它们。

`ssa.dominator.build_dom_tree(prog.graph())` 读取当前终结指令并从入口沿后继边遍历。
可达基本块支配其自身。
对于入口块、不可达块或未知 ID，`immediate_dominator(&id)` 返回 `None`。
当 `id` 支配某基本块的某个可达前驱且不严格支配该基本块本身时，该基本块会出现在 `frontier_of(&id)` 中。
回边可以使循环头位于其自身的支配边界中。
不可达块和未知 ID 拥有空的支配边界且不支配任何块。

独立的 SSA 优化器 `ssa.optimizer.optimize_ssa(&mut prog)` 会反复执行死代码消除与跳转线程化（jump threading），直到两趟优化均报告零次编辑。
被结果行、回调、分支条件和返回地址使用的值会保持其传递定义存活，包括循环携带的 phi 输入。

跳转线程化会将条件为 0 的整数分支折叠至假分支，将任意其他非零值的整数条件折叠至真分支。
Null 条件走假分支。
移除一条边时，也会从目标块每个 phi 节点中移除该边对应的输入。
当真假两条分支指向同一基本块时，共享输入会保留。
对空跳转链进行线程化时，会保留为每个 phi 值提供输入的前驱块。

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` 为 SSA 定义分配寄存器，并为分支的两个臂生成显式目标。
当入边执行时，phi 输入会被一并复制，包括交换两个值的回边。
未定义的操作数或缺失的 phi 输入会中止降级（lowering）。
该转换器还会拒绝其无法执行的指令，包括游标侧出口、聚合操作和子程序返回。

**向上边界。** `VdbeState`（程序计数器 + 寄存器文件 + 游标表）以及 `step()` 驱动器。
L6 调用 `step()` 并针对每个结果行获取 `Row(reg_start, n_cols)`。

**StepResult 形态**（镜像于目录 `stmt_busy_api`）：

```verum
public type StepResult is
    | Done                       // 已到达 OP_Halt(0)
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // 协程边界；调用方稍后重入
    | ExecError(code: Int, msg: Text);
```

**不变量。**
- 解释器在面对畸形程序时绝不会 panic——无效的寄存器引用或越界跳转均返回 `ExecError`。
- 伴随错误的停机（halt-with-error）总是会回滚当前活跃事务（该不变量位于 L1 的 actor 协议中）。

**绑定行为的目录。** `vdbe_register_model`、`vdbe_subprogram_api`、`explain_opcode_dump`、`progress_handler_api`。

## L5 — SQL 前端 {#l5-sql-frontend}

**职责。** 将 SQL 文本转化为 VDBE 程序。
经典的六趟流水线：**词法分析（lexer）→ 语法分析（parser）→ AST → 名称解析（resolver）→ 查询规划（planner）→ 代码生成（codegen）**。

**`core/database/sqlite/native/l5_sql/` 中的模块**

| 文件 | 用途 |
|------|---------|
| `lexer.vr` | 手写 DFA 词法分析器；产出带源码跨度（span）的 `Token`；识别关键字、标识符、数字字面量、单引号字符串、双引号标识符、方括号、参数（`?`、`?N`、`:name`、`@name`、`$name`） |
| `ast.vr` | 完整 AST：`SqlStatement`（23 个变体：`SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA 等）、`Expr`（19 个变体）、`JoinClause` |
| `parser/stmt.vr` | 顶层语句分发 |
| `parser/ddl.vr` | CREATE / DROP / ALTER（表、索引、视图、触发器） |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT（FROM、WHERE、GROUP BY、HAVING、ORDER BY、LIMIT、复合查询） |
| `parser/expr.vr` | 表达式的 Pratt 解析器；优先级表镜像自 `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA、BEGIN / COMMIT / ROLLBACK、EXPLAIN |
| `parser/token_stream.vr` | 带前瞻（lookahead）的词元游标 |
| `resolver.vr` | 名称解析：列引用、表别名、模式查找；产出带亲和性与列类型的完全解析 AST |
| `planner.vr` | 基于代价的规划器。选择索引还是扫描、连接顺序、物化策略。镜像自目录 `where_loop_cost_model`、`subquery_materialization_api`、`automatic_index_pragma` |
| `access_planning.vr` | 纯谓词到 `AccessPlan` 的分析器（`plan_access`、`full_scan_plan`、`RangeOp`），在重组残余谓词的同时选择 rowid 查找、索引定位、范围扫描、覆盖扫描或全表扫描 |
| `plan_passes.vr` | 内置 `PlanNode` 重写（`flatten_project_chains`、`merge_filter_chains`、`limit_pushdown_unsorted`、`unwrap_distinct_unique`）与不动点流水线运行器 |
| `cost_annotated.vr` | 带代价标注的计划包装器，为 `PlanNode` 树附加选择率与行数估计 |
| `codegen.vr` | 代码发射器。遍历已解析的 AST，并发出带可重定位跳转目标的操作码 |
| `compile.vr` | 顶层流水线驱动器——`compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | 公共重导出 |

`run_plan_passes(plan, standard_pipeline(), max_iter)` 在拥有所有权的 `PlanNode` 上运行四趟内置重写。
它返回最终生成的计划与一份 `PlanPassReport`。
报告统计已完成的扫描轮次（`iterations`）、单趟调用次数（`passes_run`）以及报告的编辑次数（`total_edits`）。
若某一轮扫描的编辑数为零，则结束运行。
当 `max_iter` 为零或负数时，默认上限为八轮扫描。
例如，两个具有相同行宽的相邻 `DISTINCT` 节点会合并为一个。
位于 `DISTINCT` 之上的 `LIMIT` 会保留在其上方，从而确保在应用限制之前决定哪些行符合条件。

`standard_pipeline()` 返回一个 `List<PlanPass>`。
`PlanPass` 的各个变体命名了每一趟内置重写，而 `PlanPass.Custom` 接受一个同步的 `PlanPassFn`。
`PlanPassSequence` 的两个标准实现分别接受 `List<PlanPass>` 或 `List<PlanPassFn>`。
每一趟都会消费当前 `PlanNode` 并返回下一个计划及其编辑次数。

对于函数列表，需在构造列表前为回调赋予其 `PlanPassFn` 类型。
该趟每次调用报告七次编辑，因此两轮扫描上限会给出十四次报告的编辑。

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

当通过共享引用匹配 `Expr.ELit(SqlLiteral.LInt(value))` 时，`value` 是指向该整数负载的引用。
请使用 `*value` 来读取它。
例如，在消除冗余 `DISTINCT` 后，包含行 `3` 和 `8` 的计划会在第二行中保留 `8`。
在原生 macOS 平台上，将引用直接用于诸如 `value + 0` 的算术运算可能会产生不正确的结果。

`planner_cost` API 接受针对单个列的观测统计。
先通过 `table_stats_default(table_name, row_count)` 创建 `TableStats`，然后调用 `record_column_distribution(column_name, distinct, null_rows)`。
两个计数都必须为非负值。
NULL 行数最高可达表的总行数，而不同值计数最高可达非 NULL 行数。
无效计数返回 `false` 并保留先前的测量值。
等值估计使用正不同值计数的倒数。
缺失或为零的不同值计数采用默认估计值 0.1。
`planner_cost` 下的同级模块提供了 `AccessMethod` 代价估计器（`cost`：全表扫描、rowid 查找、索引定位、索引范围扫描、覆盖索引）、谓词选择率组合子（`selectivity`：`estimate`、`and_select`、`or_select`、`not_select`、`estimate_conjunction`）、贪心与小规模 N 动态规划连接排序器（`join_order`：`greedy`、`dp_choose`）以及结构化查询计划树（`explain`：`ExplainBuilder`）。
SQL 编译器目前在每次编译时都会创建一个空的统计信息目录。

对于已排序的 STAT4 样本，`Stat4Histogram.estimate_lt(key)` 返回记录中严格小于某个精确样本键的行数。
在两个样本之间，它使用小于或等于较早样本的行数。
`estimate_range(lo, hi)` 包含下界并排除上界。

在 rowid 表上，对未遮蔽的 `rowid`、`_rowid_` 或 `oid` 的等值条件可以使用 rowid 查找。
单个 `INTEGER PRIMARY KEY` 列同样作为 rowid 的别名。
SQLite 在匹配这些标识符时不区分 ASCII 大小写。
当索引提供 `WHERE` 条件的一部分时，访问规划器会按源码顺序保留其余 SQL 表达式，包括其运算符、限定列名和子查询。

**向上边界。** `VdbeProgram`（完整的 VDBE 程序）以及 `CompileError`（结构化诊断信息）。

**绑定行为的目录。** `numeric_literal_parser_api`、`keyword_check_api`、`identifier_quote_api`、`expr_precedence_api`、`expr_affinity_resolver`、`expr_const_folding`、`expr_decorrelation`、`expr_in_subquery_api`、`union_all_flatten_api`、`subquery_materialization_api`、`pushdown_filter_api`、`prefix_like_opt`、`compound_select_api`、`window_frame_api`、`window_partition_api`、`cte_api`、`recursive_cte_queue`、`upsert_api`、`returning_clause_api`、`generated_col_api`、`virtual_column_api`、`partial_index_api`、`expr_index_api`、`alter_table_api`、`view_variants_api`、`trigger_action_api`、`conflict_clause_api`、`limit_clause_validator`、`order_by_term_api`、`like_escape_clause_api`、`null_safe_compare_op_api`、`between_op_api`、`null_op_api`、`glob_pattern_api`、`regexp_fn_api`、`iif_three_arg_fn`、`format_fn`。

### 约束描述符 {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` 定义了用于 CHECK、NOT NULL、UNIQUE、PRIMARY KEY、FOREIGN KEY 和生成列的模式记录。
它们的字段均为公开字段。
使用 `constraint_set_new()` 可初始化空的约束列表和缺失的主键。
由构造器创建的 CHECK、NOT NULL、UNIQUE 或 PRIMARY KEY 描述符默认以 `OcAbort` 开始。
设置其 `on_conflict` 字段即可选择其他冲突策略。

`constraints.conflict` 模块在不区分 ASCII 大小写的情况下解析五种冲突策略名称。
未知名称产生 `Maybe.None`。
`decision_for` 将 ABORT 和 FAIL 映射为语句错误，将 IGNORE 映射为跳过该行，将 REPLACE 映射为替换，将 ROLLBACK 映射为事务回滚。
同级 `constraints.enforce` 模块暴露了 `enforce_check`、`enforce_not_null`、`enforce_unique`、`enforce_primary_key` 和 `enforce_foreign_key`，在满足约束时返回 `Maybe.None`，否则返回经由描述符的 `OnConflict` 策略（外键则使用 `OcAbort`）路由的 `Maybe.Some(ViolationDecision)`。

### ALTER TABLE 操作 {#alter-table-operations}

`core.database.sqlite.native.alter` 将模式验证与执行分离。
使用 `validator.snapshot_new()`、`column_shape` 和 `table_shape` 构建验证快照。
对于非空表，调用 `mark_non_empty()` 进行标记，以便验证阶段拒绝新增无默认值的 `NOT NULL` 列。

将来自 `op` 的操作传入 `engine.engine_new`。
在每一步 `step` 中提供快照与 SQL 执行器。
引擎会对表名和列名加引号，并将其中嵌入的引号双写转义。
其执行器在成功时返回 `Maybe.None`，在失败时返回 `Maybe.Some(message)`。
成功执行后会产生一个模式增量（schema delta）。
验证失败会跳过执行，而处于终止状态的引擎会忽略后续步骤。
由执行器决定数据库接受哪些 SQL 语句。

若需影响报告，请将增量与 `delta.dependent_object` 值列表传入 `delta.report_for`。
该报告会暴露受影响对象的数量，并通过 `add_hint` 和 `rewrite_hint_count` 记录重写建议。

### R 树范围查询 {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` 提供了一个独立的内存空间索引。
使用 `tree.rtree_new(dimensions)` 创建一维至五维的树。
插入行 ID 时需附带相同维度的包围盒。
维度不匹配或包围盒为空的插入会在树被修改前失败。

`search(&box)` 返回包围盒与探测盒重叠（包括边界相接）的行 ID。
当节点分裂或行被删除时，该索引会维护每个子节点的包围盒。
由坐标谓词构建的查询可提供候选集。
例如，要求起始值 ≤ 1 且结束值 ≥ 10 的行必然包含 1。
在 1 处的探测会找出候选行，调用方再检查两个端点后决定是否接纳该行。
同一端点上的不兼容边界会产生空结果。

### FTS5 倒排索引虚拟表 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` 通过七个模块实现了虚拟表全文检索技术栈：

- **`tokenizer`** —— `Fts5VtabTokenizer` 协议及四种内置分词器：`simple_tokenizer`（ASCII 标点切分与大小写折叠）、`porter_tokenizer`（词尾词干提取）、`unicode61_tokenizer`（UTF-8 感知，支持可选的变音符号剥离）和 `trigram_tokenizer`（面向子串检索的重叠三元组）。
- **`segment`、`index` 与 `merger`** —— 不可变的有序 `(term → posting_list)` 段（`segment_from_tokens`、`segment_lookup`、`segment_merge`），在 `Fts5Index` 内分层组织（`add_document`、跨段 `lookup`），并通过 `compact_step` 与 `compact_to_fixpoint` 提升已满层级以限制查找扇出。
- **`query`、`dml` 与 `functions`** —— 递归下降 `MATCH` 解析器与执行器（`term`、引号短语、`AND`、`OR`、`NOT`、`NEAR(N)`），支持 BM25 相关性评分（`rank_bm25`、`bm25_for_row`）、`highlight` / `snippet` 摘要片段，以及通过 `delete_row` 与 `optimize` 实现的 `TombstoneSet` 回收。

## L6 — 会话 {#l6-session}

**职责。** 每连接状态——已打开的 VFS 文件、页管理器句柄、模式缓存、事务状态、预处理语句缓存。

**`core/database/sqlite/native/l6_session/` 中的精选文件**

| 文件 | 用途 |
|------|---------|
| `connection.vr` | `SqliteNativeConnection` 聚合体：`SqliteFile` + `Pager` + `SchemaCache` + `TxState`（`TxMode`）+ 每连接 PRAGMA 集合 |
| `statement.vr` | `PreparedStatement` 拥有已编译的程序、执行状态与参数绑定 |
| `statement_lifecycle.vr` | 绑定值、步进遍历行、检查其列、重置或终结（finalize）语句 |
| `sql_value.vr` | 一等 `SqlValue` 存储类别值、`ColumnType` 标签、SQLite 类型强制转换与 UTF-16 辅助函数 |
| `sqlite_schema_parser.vr` | 将五列 `sqlite_schema` 行解码为 `TableMeta` 与 `IndexMeta` 目录条目 |
| `statement_cache.vr` | 以 SQL 文本为键、按 `SchemaCache` 代际失效的有界 LRU 预处理语句缓存 |
| `schema_cache.vr` | 表 / 索引 / 触发器 / 视图的内存目录；在 DDL 时重建；每事务快照 |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` —— 在多语句事务期间同步游标位置 |
| `mod.vr` | 公共重导出 |

每个连接拥有各自的事务与行回调。
提交钩子可以返回 `CdAbort(reason)`。
此时连接会执行回滚，调用一次其回滚钩子，并向调用方返回 `IoFailure(reason)`。
若连接的提交钩子槽位为空，则继续执行提交。

`UpdateHook.on_update(op, db, table, rowid)` 取得数据库名与表名的所有权。
当已完成的语句发布其行时，L6 桥接层会派发已记录的变更。
`hooks_api.engine.HooksEngine` 中的不透明注册项存储了一个数值型用户数据句柄。
`install` 返回该事件种类先前的句柄。
调度器接收包含可执行回调对象的 `HookCallbacks` 注册表。

每个连接都有一个区分大小写的扩展数据注册表。
使用 `connection.registry_mut().client_data_mut()` 配合 `sqlite3_set_clientdata(name, handle, destructor)` 注册具名的 `Int64` 句柄。
析构函数是可选的 `fn(Int64)`。
替换句柄、清除其名称或销毁连接时，会以被释放的句柄为参数调用一次该析构函数。
传入零会清除该名称。
对于缺失的名称，`sqlite3_get_clientdata` 返回零。
新的注册操作会向调用方报告分配错误。

`load_schema_from_rows` 从五列形式的 `sqlite_schema` 行中加载表与视图条目。
它会解析存储的 CREATE 语句，检查对象名称和种类，并要求表具有正的根页号而视图的根页号为零。
表会在指定的模式名称下保留其解析出的列、主键和 DDL。
畸形语句或不一致的目录条目会递增报告的解析错误计数。

位置参数绑定从 1 开始。
当有可用行时，`step_one` 返回 `SoRowReady`。
请在下一步之前读取从 0 开始索引的各列。
在该窗口之外或索引无效时，`column_value` 返回 null 寄存器。
列名与声明类型在步进之前即可读取。
无效的元数据索引返回空文本。

`reset(&mut stmt, false)` 会倒回执行位置并保留已绑定的值。
`reset(&mut stmt, true)` 会将它们清除为 SQL NULL。
`finalize` 会释放执行状态与绑定。
此后的绑定、重置和终结操作返回 `LeAlreadyFinalized`，`step_one` 则返回 `SoErrored`。

`next_stmt.StmtList` 按注册顺序追踪存活的语句句柄。
零是保留值。
`sqlite3_next_stmt(&list, 0)` 返回第一个句柄，传入最后一个句柄或未知句柄则返回零。
终结其中一个句柄会保持其余句柄的顺序不变。
`walk_all` 会遍历每个存活句柄一次。

`iter.collect_all` 将语句句柄传给行回调，并通过 `rows_yielded()`、`steps_taken()` 和 `busy_count()` 返回计数器。
遇到 busy 结果会结束本次收集尝试。
对已终止的 `StmtCursor` 进行步进会直接返回 `RawMisuse`，而不再调用宿主。

`ViewStore.lookup` 返回一个拥有所有权的视图定义。
编辑其别名不会影响存储的定义。
遇到重复定义时，`if_not_exists` 保留首个定义，`names()` 按插入顺序列出视图。
`BuildManifest.has_feature` 检查清单中记录的精确特性名称。
`core.database.sqlite.native.distribution.features.feature_lookup` 则接受 ASCII 大小写变体。

`limits` 模块为报告资源用量的调用方提供配额追踪器。
将维度、上限与策略传给 `policy_config`，再通过 `LimitTracker.configure` 注册该配置。
等于上限的值是允许的。
超过上限时，宽容策略会记录并放行每次超限，严格策略会拒绝超限，而软警告策略会在该维度首次超限时发出警告一次，随后拒绝进一步的超限。
重新配置会保留当前值与超限次数。
`reset_running_values` 清除当前用量总计。
`rearm_soft_warn` 清除软警告维度的超限次数。
这两种操作均会保留超限日志。

`attach_detach_api` 目录在内存中追踪辅助模式。
将拥有所有权的指令传给 `AttachEngine.attach`。
使用 `get` 进行查找与使用 `detach` 进行移除时，均采用相同的 ASCII 大小写不敏感比较。
查找成功会借用原始别名、文件名与 URI 标志。
名称 `main` 和 `temp` 为保留名称。
被拒绝的操作会保持目录及其计数器不变。

`hash_api.table` 模块将标识符名称映射为 `Int64` 句柄。
它在每次映射操作前对 ASCII 字母 A–Z 进行大小写折叠，并保留所有其他字符。
`find_value` 和 `remove` 返回 `Maybe<Int64>`，因此存储的零值可以与缺失的键区分开来。
替换句柄不会改变插入计数。
成功移除一次会使移除计数加一。

**事务模式。** `TxState` 跟踪 `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`。
状态转移遵循 SQLite 的经典语义：

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate（预留写锁）
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive（获取排他锁）
Deferred    ──首次写入───────▶ Immediate
Immediate   ──模式变更───────▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**绑定行为的目录。** `txn_state_api`、`db_filename_api`、`db_readonly_api`、`db_release_memory_per_conn_api`、`db_cacheflush_api`。

## L7 — 公共 API {#l7-public-api}

**职责。** 应用程序所见的薄门面层。
将 L6 错误映射为面向用户的 `DbError`，持有能力门控（`CmRead` / `CmWrite` / `CmAdmin`），并在 prepare-step-finalize 循环之上提供符合人体工程学的 `execute` / `query_first_row` / `query_all` 快捷方法。

**文件。** `core/database/sqlite/native/l7_api/`。

| 文件 | 用途 |
|------|---------|
| `database.vr` | `Database` 聚合体；`open_memory_db`、`open_readonly`、`open_readwrite`、`open_admin`、`open_path*`；高层接口 |
| `transaction.vr` | 仿射（affine）句柄 `SqliteTransaction` 与 `TxKind`。作用域化的 `Database.with_transaction` 操作及其会话位于 `database.vr` 中。 |
| `backup.vr` | 在线备份——仿射句柄 `BackupSession`，`backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`、`clear_commit_hook` 以及 `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | 基于 `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }` 的类型化 `pragma_get` / `pragma_set`；具形包装器 `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | 增量 BLOB I/O —— `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`、内存与文件后端构造器，以及能力收窄 |
| `hook_registry.vr` | 独立回调注册表，支持每个事件绑定多个订阅者 |
| `capability.vr` | `ReadCap`、`WriteCap` 和 `AdminCap` |
| `mod.vr` | 公共重导出 |

`hook_handle_registry_new()` 创建一个独立的注册表。
每次注册都会返回一个作用域限定于该注册表的句柄。
即使两个注册表针对同一事件颁发了相同的槽位编号，`is_live` 和 `unregister` 也会拒绝来自其他注册表的句柄。
移除一个订阅者后，其他句柄依然有效。
提交回调按注册顺序运行，任何一次否决都会中止整体决策。

`open_memory_readonly()`、`open_memory_readwrite()` 和 `open_memory_admin()` 分别返回具备只读、读写和管理访问权限的类型化连接。
`l7_api` 中对应的文件后端版本为 `open_typed_readonly(path)`、`open_typed_readwrite(path)` 和 `open_typed_admin(path)`。
管理员可以调用 `demote_to_write()` 或 `demote_to_read()`。
写入器可以调用 `demote_to_read()`。
每次调用都会消费当前连接，并以更窄的权限模式保留其会话。
共享的 `as_untyped()` 借用会将同一模式暴露给 `ensure_writable()` 和 `ensure_admin()`。
只读连接在这些守卫检查中分别返回 `NotWritable` 和 `NotAdmin`。
读写连接可通过写守卫，并在管理守卫处返回 `NotAdmin`。

**向上边界。** `Database`、`PreparedStatement`、`SqliteTransaction`（由 `core.database.sqlite` 重导出为 `Transaction`）、`BackupSession`、`PragmaValue` 与 `SqliteApiDbError`；八个钩子协议（`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` / `AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`）位于 `core.database.sqlite.native.ext.hooks`。

`open_v2.target.parse_target(filename, uri_enabled)` 目录将空名称分类为临时数据库，将精确名称 `:memory:` 分类为内存数据库。
在启用 URI 处理时，小写的 `file:` 前缀会选择 URI。
返回的目标会保留其原始 UTF-8 文本，包括转义字符与查询参数。
`filename_api.filename.new_handle(path)` 构建常规的附属（sidecar）文件名。
`filename_api.engine` 中的 `sqlite3_filename_*` 访问器返回拥有所有权的文本，即使句柄离开作用域后仍可继续使用。
[SQLite URI 文件名](https://www.sqlite.org/uri.html) · [打开目标](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` 识别三种 SQLite 访问模式：`SQLITE_OPEN_READONLY`、`SQLITE_OPEN_READWRITE` 和 `SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`。
这三位标志的其他组合均返回 `AmInvalid`。
`open_v2.flags.is_valid` 还会拒绝互斥的互斥锁或缓存选项。
`OpenResult.OrOpened` 暴露 `handle` 和 `target` 字段。
`OpenResult.OrFailed` 暴露扩展错误码 `code` 和原因 `reason`。
`result_extended_code` 在成功时返回零，在失败时返回数值型的扩展错误码。
[SQLite 打开标志](https://www.sqlite.org/c3ref/open.html)

`filename_api.engine.sqlite3_uri_boolean` 和 `sqlite3_uri_int64` 访问器在键缺失时返回调用方的默认值。
整数访问器接受覆盖整个 `Int64` 范围的有符号十进制值以及十六进制字（如 `0xffffffffffffffff`，即 −1）。
无效值或溢出值返回默认值。
布尔访问器在不区分 ASCII 大小写的情况下识别 `yes`、`true`、`on`、`no`、`false` 和 `off`。
当文本以数字开头时，该目录遵循其 SQLite 3.45.0 兼容目标，检测可容纳于 `Int32` 中的非负整数前缀的低字节。
溢出的数字前缀返回 false。
例如，`22tail` 为 true，而 `256` 为 false。
独立的 `uri_param_decode_api.decoder` 采用相同的转换规则。
[SQLite URI 参数值](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` 将模式名称映射到由调用方提供的不透明文件地址。
重复注册会保留原始地址。
查找返回一个拥有所有权的句柄；对于未知模式或已注册的零地址，其 `file_ptr()` 为零。
移除注册项后，先前返回的句柄值仍保持原样。
底层文件对象的生命周期由 VFS 控制。
[文件对象注册表](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

`schema_version_api.engine.VersionEngine` 目录将 schema cookie、user version 和 application ID 建模为有符号 32 位头部字。
`bump_schema_version()` 会在 `ddl_commits()` 中计入一次可写模式变更。
该 cookie 会从 2147483647 回绕至 −2147483648。
只读引擎保留所有三个字，并使两个 setter 返回 `SoReadOnly`。
在可写模式下，向 `set_user_version` 或 `set_application_id` 传入越界整数时会存储零，与 SQLite 的十进制 PRAGMA 赋值行为一致。
[SQLite 数据库头](https://www.sqlite.org/fileformat2.html#the_database_header)

独立的 `bind_blob_v2.engine` 和 `bind_text_v2.engine` 追踪在每个从 1 开始的参数槽位上注册的规范。
在两个引擎中，`bound_size(index)` 对已绑定的零长度值返回 `Some(0)`，对空槽位或越界槽位返回 `None`。
对于文本，注册长度 `-1` 表示请求以 NUL 结尾。
重新绑定会替换该槽位，`clear(index)` 仅清除该槽位。
被拒绝的绑定会递增 `rejection_count()` 并保留先前的绑定。

独立的 `bind_zeroblob.engine` 按从 1 开始的参数索引存储每个零填充 BLOB 的大小。
`bound_size(index)` 对空 BLOB 返回 `Some(0)`，清除该参数后返回 `None`。
负的有符号 32 位大小会绑定为空 BLOB。
对于 64 位大小，`bind_with_budget` 会在替换绑定前检查连接的当前长度上限。
超限请求返回 `SQLITE_TOOBIG` 并保留先前的值。

`core.database.sqlite.native.unlock_notify` 中的独立队列追踪哪些连接正在等待各个阻塞方。
使用 `UnlockNotifyEngine.sqlite3_unlock_notify` 注册请求。
成功时返回 0；若该请求会导致等待环路，则返回 6（`SQLITE_LOCKED`）。
传入 `cancel_request(blocked)` 会移除该连接的注册。
`blocker_released` 移除该阻塞方的所有注册并返回其数量。
其他阻塞方的注册仍保留在队列中。

在 macOS 上，对整数值设置子类型和绑定标志后，原生代码可能会返回不正确的 `sqlite3_value_int64`。
在独立的 `DbHandle` 上连续执行模式名称、文件名和只读状态查询也可能导致原生程序终止。
解释器则能返回正确的整数负载并完成这些模式查询。

`core.database.sqlite.native.changes.counter` 中的独立连接计数器通过 `record_statement(direct_rows)` 记录已完成的写入。
使用 `record_statement_with_auxiliary(direct_rows, auxiliary_rows)` 可将触发器和外键引起的写入计入总数。
读操作不会改变最近一次已完成语句的计数。
随后若执行了影响零行的更新，则会将其置零。
对于超出有符号 32 位范围的计数，请使用同级 `engine` 模块中的 `sqlite3_changes64` 和 `sqlite3_total_changes64`。
`snapshot_of` 一并捕获语句计数、总数与最后插入的 rowid。
[SQLite 语句计数](https://www.sqlite.org/c3ref/changes.html) 与 [连接总计](https://www.sqlite.org/c3ref/total_changes.html)。

`core.database.sqlite.native.status` 中的独立收集器接收来自调用方的事件与测量值。
`ProcessStatus.note_allocation` 接收请求大小以及分配器实际计费的大小。
释放该分配会同时减少正在使用的字节数和未释放计数。
读取并重置进程计数器会返回其旧峰值，并将下一个区间的起始值设为当前值。
分配请求峰值与解析器深度峰值则会从零开始下一个区间。
[SQLite 进程计数器](https://www.sqlite.org/c3ref/c_status_malloc_count.html)。

`core.database.sqlite.native.free_api` 中的分配模型返回不透明句柄。
`FreeEngine.sqlite3_msize` 读取句柄的请求大小。
`FreeEngine.snapshot()` 按顺序返回未释放字节数、成功分配次数、释放次数与调整大小次数。
超出已配置硬限制的调整大小操作会保留原始句柄及其记账状态。

`core.database.sqlite.native.db_release_memory_api` 中的每连接模型同时统计已占用的 lookaside 槽位和可释放的页缓存字节数。
`DbReleaseEngine.sqlite3_db_release_memory()` 会将两者一并排空。
通过 `released_bytes()` 读取累计释放的字节数。
在有更多内存变为可释放之前，第二次排空操作不会改变该计数。

`cksm_file` 验证模型记录页校验的结果。
`CksmEngine.verification_status()` 借用最新状态。
将其传给 `status.is_ok` 或 `status.corrupt_count` 以检查结果。
包含损坏页的报告返回 `SQLITE_CORRUPT`（11）并记录这些页。

独立的 `deserialize` 引擎会拒绝空镜像或非正的页大小。
对于具有正页大小的非空镜像，只读标志优先于可调整大小标志。

`core.database.sqlite.native.soft_heap` 中的堆策略仅追踪一次未释放字节数。
软阈值会触发回收回调。
即便该回调未释放任何内存，分配仍可能成功。
硬阈值则会拒绝在回收后仍会超出限制的分配请求。
拒绝时，当前未释放用量会减去实际回收的字节数。

在 `memory_stats.engine` 中，`sqlite3_memory_highwater(&mut counter, true)` 返回先前峰值并将其重置为当前用量。
向任一堆限制 setter 传入负参数会读取当前限制。
[SQLite 堆限制](https://www.sqlite.org/c3ref/hard_heap_limit64.html) 与 [分配器统计信息](https://www.sqlite.org/c3ref/memory_highwater.html)。

`core.database.sqlite.native.release_memory_global` 追踪调用方提供的字节预算。
使用 `engine.new_engine()` 创建 `ReleaseEngine`，并通过 `set_reclaimable` 设置其可用字节数。
负预算会被视为零。
`request.from_int` 创建请求并将非正值视为零。
`sqlite3_release_memory(&request)` 返回请求字节数与可用字节数中的较小值，并从预算中扣除该数量。
`released_bytes()` 报告累计释放的字节数。
`call_count()` 包含释放零字节的请求。

当有 50 字节可用时，零字节请求释放 0 字节。
随后的 20 字节请求释放 20 字节，剩余 30 字节可用。

`DbStatus.read` 返回一对值。
Lookaside 分配命中次数及两种未命中原因出现在其第二分量中。
页管理器缓存命中、未命中与写入次数出现在其第一分量中。
`read_and_reset` 清除选定事件的计数并返回其先前的值。
内存读数仍会持续报告实时字节数。
对于 `StmtStatus` 中的八个事件选择器，这两个方法均返回单个计数。
重置排序计数不会影响运行计数。
[SQLite 连接计数器](https://www.sqlite.org/c3ref/c_dbstatus_options.html) 与 [预处理语句计数器](https://www.sqlite.org/c3ref/stmt_status.html)。

`core.database.sqlite.native.session.recorder` 中的内存记录器通过 `take_changeset()` 返回一个 `ChangeSet` 并开启一个新的变更集。
`entries()` 按顺序借用已记录的事件。
每个 `Change` 暴露其操作类型、表名、主键以及旧列值与新列值。
`iter()` 返回一个独立拥有所有权的事件列表。

向 `session.apply.apply` 传入可变冲突解决器以处理变更集。
存储回调与解决器按记录顺序借用每个事件。
有状态的解决器可以保留表名或拥有所有权的快照，并在变更集离开作用域后检查它。
报告会统计已应用、已跳过和已替换的事件数。
每个决策都会记录该事件的处理方式（包括略过）。
中止操作会在下一事件之前停止。

复制生产者为每个已注册的副本维护独立的发件箱（outbox）。
确认已排队的位置会从该发件箱中移除其前缀。
未来位置会被拒绝。
排空一个副本不影响其他副本供其各自消费者使用。
消费者在所提供的页应用器成功执行后记录位置与纪元（epoch），因此失败的写入可以重试。
同级复制模块定义了 `ReplicationRole` 提升状态转移（`Primary ↔ Standby`、`Replica → Primary`、`Standby → Primary | Replica`，其中 `Witness` 被锁定）、握手验证（`protocol.validate_hello`）以及帧/时间延迟严重程度追踪（`lag.LagTracker`）。

会话的 `patch.from_changeset` 将已更新的列投影到补丁单元中。
包含 `None` 的单元保留已存储的值。
包含 `Some(Register.RNull)` 的单元写入 SQL NULL。
在 `session.combinator` 中，`invert` 会反转事件顺序并交换旧行值与新行值，而 `concat`、`strip_table` 和 `filter` 会在内存中对变更集进行组合、裁剪和谓词过滤。

用户自定义 SQL 函数与可加载 cog 扩展位于 `core.database.sqlite.native.ext` 下：`fn_flags` 提供 `flags_default`、`flags_pure`（确定性 + 无害）和 `flags_random`（仅直接调用）；`scalar` 定义了 `ScalarFn` 和 `ClosureScalar`；`aggregate` 定义了带有关联 `type State` 的 `AggregateFn`（`CountAll`、`SumInt`、`MaxInt`、`Concat`）；`window` 定义了感知窗口帧的 `WindowFn`（`RowNumber` 以及支持 `step_forward` 和 `step_back` 的滑动 `WSum`）；`loadable.LoadGate` 则将 Verum-cog 扩展入口点置于显式启用开关之后。

内置 SQL 函数与 L4/L5 并列，位于 `core.database.sqlite.native.builtins` 下：`registry` 是单一线编码权威（`ScalarKind`、`kind_code`/`kind_from_code`、`kind_from_name`、`Arity`、`AggregateKind`），`dispatch.eval_scalar` 通过限定调用将 VDBE `ScalarFn` 操作码路由至 `string_fns`、`numeric_fns`、`math_fns`、`meta_fns` 与 `datetime_fns`，并与 `aggregate_fns`、`window_fns` 以及 `json_fns`/`json_path` 协同工作。构建期特性开关与版本元数据位于 `distribution/{version, features, manifest}` 下（其中 `ENABLE_LOAD_EXTENSION` 默认禁用），而内置虚拟表（`vtabs/{protocol, index_info, registry, generate_series, csv, dbstat, json_each, pragma_table, rtree}`）则在 `Register` 之上实现了同步游标协议。

应用程序还可以使用 `core.database.sqlite.native.observability.registry` 中的 `MetricRegistry` 记录测量值（搭配来自 `metric` 的 `MetricObsCounter`、`MetricObsGauge` 以及按延迟分桶的 `MetricObsHistogram`）。
同级 `exporter` 模块提供 `prometheus()`（Prometheus 文本导出格式）、`json_lines()`（每个指标一行 JSON 对象，保留引号、反斜杠、控制字符和 Unicode），以及 `otlp()` / `otlp_export`（结构化的 `OtlpDataPoint` 记录）。
如需 span 关联，`observability.span` 提供了 `TraceCtx`、`TracingSpan` 和 `BufferingSink`。

### 触发器、在线备份与确定性模拟 {#triggers-backup-dst}

另有三个子系统在核心 L0–L7 技术栈之外建模运行时生命周期策略：

- **触发器（`core.database.sqlite.native.triggers`）** —— `spec` 建模了 `TriggerTiming`（`BEFORE` / `AFTER` / `INSTEAD OF`）与 `TriggerEvent`（`INSERT`、`DELETE`、`UPDATE`、`UPDATE OF col…`），并附带 `has_old_row` / `has_new_row` 谓词；`store.TriggerStore` 按表以不区分大小写的方式索引与删除触发器；`fire` 强制执行 `RowBinding` 的 OLD/NEW 查找规则、`RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` 冲突语义以及递归深度限制（`check_fire`）。
- **在线备份（`core.database.sqlite.native.backup`）** —— `state.BackupEngineHandle` 追踪 `BpInitialised → BpStreaming → BpDone | BpFailed` 页复制状态转移，并在并发写入弄脏已复制页时通过 `record_reread()` 回滚；`policy` 提供了 `UnlimitedThrottle`、`BoundedPagesThrottle` 和 `AdaptiveThrottle` 限速策略；`progress.ProgressTracker` 输出吞吐量/ETA 快照以及单行 `render` 摘要。
- **确定性模拟（`core.database.sqlite.native.dst`）** —— 包含 `seed.DstSeed`（由 SplitMix64 播种的 xoshiro256**）、`op.DbOp` / `DstOpStream`、`fault.FaultSchedule`（带 `FaultPowerLoss` 优先级的二分查找故障点）、`generator.DstGenerator`、持久性/原子性 `oracle.Oracle`（`oracle_replay`）、`harness.DstHarness`（持久性截断点计算与崩溃截断），以及 `bridge.drive`（`op_to_sql` 以及存储无关的重放驱动）。在页管理器级 VFS 故障注入与文件级断电重启落地之前，`dst.bridge` 以执行重放模式运行，而非完整的磁盘崩溃恢复验证。

### 视图、统计信息、完整性、空间回收与差分预言机 {#maintenance-and-differential-subsystems}

另有五个纯 Verum 子系统支持模式视图、查询规划器统计信息、数据库维护以及跨引擎测试：

- **视图（`core.database.sqlite.native.views`）** —— `spec.ViewDef` 记录视图 SQL、临时/模式作用域以及可选的列别名元数；`store.ViewStore` 提供按连接的注册机制，支持重复名称拒绝（`VseDuplicateName`）或 `IF NOT EXISTS` 幂等性、查找、名称列表与删除语义。
- **规划器统计信息（`core.database.sqlite.native.statistics`）** —— `stat1` 建模 `sqlite_stat1` 前缀重复表（`Stat1Row.distinct_keys`、`is_unique_prefix`、`Stat1Table` 查找）；`histogram` 实现 `sqlite_stat4` 累计样本直方图（`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`）；`analyze.AnalyzeEngine` 驱动逐表的 `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone` 状态机；`selectivity` 将 `PredicateShape` 谓词转换为钳制在 `[0.0, 1.0]` 区间的选择率，并提供 `combine_and`/`combine_or` 组合器。
- **完整性检查（`core.database.sqlite.native.integrity`）** —— `error` 定义了归类于五个 `ErrorClass` 桶（`EcStructural`、`EcBtree`、`EcRecord`、`EcForeignKey`、`EcIndex`）的 15 变体 `IntegrityError` 分类体系；`mode` 依据 `CheckMode`（`integrity_check`、`quick_check`、`foreign_key_check`、`cell_size_check`）过滤错误；`report.IntegrityReport` 统计已访问的页数、行数、耗时与各分类计数；`engine.IntegrityEngine` 为 `CmIntegrity` 执行完整的六阶段序列，或为 `CmQuick` 与 `CmCellSize` 执行精简的页/B 树遍历。
- **空间回收与空闲列表裁剪（`core.database.sqlite.native.vacuum`）** —— `mode` 编码 `AutoVacuumMode`（`NONE`、`FULL`、`INCREMENTAL`）及跨 `VacuumOp` 动作的 `mode_permits` 授权矩阵；`incremental.IncrementalSession` 按 SQLite LIFO 顺序在有界配额内排空空闲列表页；`relocator.Relocator` 为父指针重写维护幂等的 `(src → dst)` 页映射及已丢弃页记录；`engine.Engine` 经由 `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone` 驱动完整 VACUUM。
- **差分预言机（`core.database.sqlite.native.differential`）** —— `case` 与 `result` 定义 `DifferentialCase` 前置设置动作、`CaseMode` 严格度模式与 `RunResult` 行/副作用快照；`compare` 在 `CmExactRows`、`CmRowsetEquivalent`、`CmErrorClass` 与 `CmSideEffect` 下配对比对 Loom 与参考 C-SQLite 的观测结果；`oracle.DifferentialOracle` 记录 `CaseReport` 结果、追踪 `first_mismatch()` 并格式化单行 CI 摘要。

### 授权、绑定、导出、限额、SQL 渲染与事务 {#operational-and-wire-subsystems}

另有十个运维子系统负责语句绑定、编译期授权、URI 与编码解析、日期时间运算、EXPLAIN 渲染、资源配额、SQL 展开/规范化、转储/恢复以及按模式事务：

- **授权器（`core.database.sqlite.native.auth`）** —— `action` 渲染并分类全部 21 个 `AuthAction` 变体（`is_dml`/`is_ddl`/`is_meta`/`is_read`）；`decision` 强制执行 SQLite 的 `Deny > Ignore > Allow` 优先级；`dispatch` 提供内置 `AllowAll` 与 `AuthReadOnly` 钩子的 `Authorizer`。
- **参数绑定（`core.database.sqlite.native.bind`）** —— `error` 将五个 `BindError` 变体映射到 SQLite 状态码（`25`/`21`/`18`/`5`）；`param` 对包含惰性 `TpZeroBlob(n)` 在内的 `TypedParam` 进行建模；`index.ParamIndex` 对匿名（`?`）、编号（`?N`）与命名（`:x`/`$x`/`@x`）槽位去重；`bindset.BindSet` 强制执行从 1 开始的索引边界、繁忙语句守卫、载荷上限以及 SQLite 的 `reset` 与 `clear` 语义。
- **转储与恢复（`core.database.sqlite.native.export`）** —— `value` 渲染 SQL 字面量并通过 `from_sql_value` 提升 L6 `SqlValue`；`schema_dump` 按依赖顺序（`TABLE → INDEX → VIEW → TRIGGER`）输出 DDL，默认过滤内部 `sqlite_*` 表；`data_dump` 渲染 `DfInsert`、RFC-4180 `DfCsv` 与转义后的 `DfJsonl`；`restore.RestoreEngine` 在跨越引号与注释时切分语句，以支持严格或宽松模式重放。
- **URI 文件名与文本编码（`uri`、`text_encoding`）** —— `uri/{decode, params, parser}` 对 `file:` URI 进行百分号解码，并将已识别的键（`vfs`、`mode`、`cache`、`psow`、`nolock`、`immutable`）合并至 `UriParams`；`text_encoding/{kind, bom, detect_encoding}` 检测 UTF-8/UTF-16LE/UTF-16BE BOM，并在无 BOM 场景下回退至空字节启发式检测。
- **日期时间、EXPLAIN、配额、SQL 渲染与事务（`datetime`、`explain`、`limits`、`sql_render`、`txn`）** —— `datetime` 提供毫秒级 `DatetimeInstant`、儒略日转换、带时区偏移的 ISO-8601 解析、14 种修饰符与 `strftime`；`explain` 格式化 VDBE 操作码表及缩进的查询计划树；`limits.LimitTracker` 依据 `Permissive`/`SoftWarn`/`Strict` 策略配合 `BreachJournal` 强制执行七项 `LimitDimension` 上限；`sql_render` 实现字面量渲染、占位符展开与计划缓存规范化；`txn.TxnEngine` 追踪按模式的 `TxNone`/`TxRead`/`TxWrite` 状态以及顶层 `autocommit`。

### 并发、锁协议、日志、性能剖析、影子表与状态 {#concurrency-logging-and-introspection-subsystems}

另有九个运行时子系统负责建模行访问、日志/锁协议、并发原语、影子目录与遥测：

- **列访问、SQL 完整性与日志（`column`、`complete`、`log`）** —— `column/{spec, value, coerce, row}` 建模 `ColumnSpecList`、SQLite 的五种存储类、尽力而为的 `to_int64`/`to_double`/`to_text`/`to_blob` 类型强制转换以及 `ResultRow`；`complete/{state, scanner, engine}` 在跨越引号、注释与 `CREATE TRIGGER ... BEGIN ... END;` 嵌套时实现 `sqlite3_complete_bytes`；`log/{level, record, sink, engine}` 通过按阈值过滤的有界环形缓冲区路由 `sqlite3_log` 通知、警告与错误。
- **日志模式与字节范围锁文件协议（`journal_mode`、`lockfile`）** —— `journal_mode/{mode, semantics, transition}` 对全部六种 SQLite 日志模式（`delete`、`truncate`、`persist`、`memory`、`wal`、`off`）进行分类，并推导进入/退出 WAL 的排他锁 `TransitionPlan` 步骤；`lockfile/{region, state, transition}` 定义了 SQLite 的 1 GiB 字节范围锁偏移量（`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`）、五状态锁级别格以及合法的 VFS 字节范围状态转换计划。
- **并发控制（`core.database.sqlite.native.concurrency`）** —— `busy` 实现 `BusyPolicy`（`NoRetry`、`ConstantRetry`、`ExponentialRetry`）；`deadlock.WaitForGraph` 针对 DST 运行以迭代方式检测等待环路；`pool.DbConnectionPool` 通过 ABA 序列计数器管理 LIFO 租约；`snapshot.SnapshotTable` 追踪 WAL 水位线与模式 cookie 兼容性；`thread_safety` 将连接标记为 `SingleThread`、`MultiThread` 或 `Serialized`。
- **性能剖析器、影子目录与状态计数器（`profiler`、`shadow_tables`、`status`）** —— `profiler/{nodestat, opstat, session, report}` 记录按计划节点与按操作码的延迟以生成 `EXPLAIN ANALYZE` 报告；`shadow_tables/{autoindex, master, sequence, temp}` 镜像 `sqlite_master`、`sqlite_temp_master`、`sqlite_sequence` 及 `sqlite_autoindex_<table>_<n>` 的生成逻辑；`status/{kind, counter, database, process, stmt}` 实现 SQLite 的进程级、按连接级和按语句级高水位状态 API。

### 配置、空间索引、增量 I/O、恢复与 WAL 索引 {#spatial-blob-recovery-and-config-subsystems}

另有九个子系统负责建模自省虚拟表、空间索引、配置门控、增量 BLOB I/O、扩展加载、批量恢复与共享内存 WAL 索引簿记：

- **模式自省与虚拟表辅助工具（`dbstat`、`vtab_helpers`）** —— `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` 建模逐页填充率与开销（`DbStatTable`）、`pragma_table_info`、`pragma_index_list`/`pragma_index_info`、`pragma_foreign_key_list` 复合外键分组，以及带行数估计的流式 `generate_series` 游标；`vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` 提供 `DistinctHint`、`sqlite3_vtab_in_first`/`_in_next` 迭代器、`NoChangeSignal`、`OnConflictAction`，以及精确/可变参数标量 `OverloadRegistry` 声明。
- **独立 R 树几何与引擎配置（`rtree`、`config`）** —— `rtree/{bbox, node, split, tree, query}` 提供 N 维 `BoundingBox` 谓词、叶/内部 `RNode` 覆盖最小包围盒（MBB）、Guttman `quadratic_split`、内存 `RTree` 插入/查找/删除，以及 `QmIntersect`/`QmCovers`/`QmContainedIn` 范围查询；`config/{global_op, db_op, value, engine}` 编码 `SQLITE_CONFIG_*` 与 `SQLITE_DBCONFIG_*` 操作码、类型化 `ConfigValue` 强制转换，以及 `ConfigEngine` 初始化前/运行中/关闭阶段门控。
- **增量 BLOB 与扩展加载（`incrblob`、`load_extension`）** —— `incrblob/{flags, error, handle, engine}` 管理 `ro`/`rw` 句柄、`(offset, length)` 边界检查、`reopen` 与 SQLite 错误映射；`load_extension/{entry_point, policy, request, engine}` 推导默认 `sqlite3_<stem>_init` 符号、分离 C 级与 SQL 级 `LoadExtPolicy` 开关、追踪 `AutoExtensionRegistry`，并通过 `LoadEngine` 对加载请求进行门控。
- **RBU、数据库恢复与 WAL 索引状态（`rbu`、`recover`、`wal_index`）** —— `rbu/{stage, progress, outcome, handle}` 追踪可恢复批量更新（Resumable Bulk Update）阶段（`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`）及单调 `BpProgress` 计数器；`recover/{config, stats, outcome, handle}` 建模 `SQLITE_RECOVER_*` 选项、`RecoveryStats` 及 URI/SQL 回调恢复句柄；`wal_index/{header, hash, reader, state}` 实现 48 字节双副本 `WalIndexHeader` 序列化、8192 槽 `HashGroup` 页到帧映射表、五槽 `ReaderMarks` 检查点低水位标记，以及多分组 `WalIndexState` 反向查找。

### C-API 生命周期、错误/结果目录、窗口帧与模糊测试 {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

另有十一个子系统负责固定 SQLite C-API 生命周期规则、线格式目录、窗口帧语义以及模糊测试框架：

- **错误、行变更与忙等/关闭生命周期（`errors`、`changes`、`busy_timeout`、`close_api`）** —— `errors/{code, message, engine}` 对主错误码与 32 位扩展 SQLite 错误码、解析字节偏移量、系统 errno 以及 `sqlite3_err*` 辅助函数进行建模；`changes/{counter, engine, snapshot}` 追踪直接/辅助行变更、32/64 位变更计数以及 `ChangeSnapshot` 差值；`busy_timeout/{handler, timeout, engine}` 实现 SQLite 的渐进式重试调度与单槽忙处理器替换；而 `close_api/{mode, state, engine}` 对 `sqlite3_close`（`SQLITE_BUSY`）与 `sqlite3_close_v2` 僵尸连接排空至 `CsClosed` 的语义进行建模。
- **内存映像与堆统计信息（`deserialize`、`memory_stats`）** —— `deserialize/{flags, image, engine}` 管理 `SQLITE_DESERIALIZE_*` 位集、从 1 开始的 `DbImage` 分页、零填充 `SerializeEngine`，以及只读优先的 `DeserializeEngine` 优先级规则；`memory_stats/{counter, engine, release}` 暴露软/硬堆上限、`sqlite3_memory_highwater` 重置语义，以及 `RelaxationAttempt` 释放配额。
- **VDBE 操作码/结果目录与窗口帧（`opcode_catalog`、`result_codes`、`window_frame_api`）** —— `opcode_catalog/{metadata, operand_shape, effects, error_codes}` 冻结线编码、槽位布局、纯度/DML/提升效应以及 `OpcodeDbError` 映射；`result_codes/{changeset, checkpoint, function, vtab}` 汇集 C-API 冲突、检查点、函数标志与虚拟表约束常量；而 `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}` 校验 `ROWS`/`RANGE`/`GROUPS` 窗口帧、边界以及 `EXCLUDE` 子句。
- **模糊测试框架与规范测试向量（`fuzz`、`test_vectors`）** —— `fuzz/{mutation, corpus, crash, grammar, format, wal}` 基于 `DstSeed` 提供确定性的 SQL 文法、文件格式字节与 WAL 帧变异器，并配套带老化机制的 `Corpus` 语料库与按签名去重的 `CrashBucket`；`test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` 提供涵盖 varint、记录、WAL 校验和与 B-tree 单元的规范线格式测试向量。

### C-API 备份、会话流式传输、扩展、CTE 与 VFS 控制 {#capi-session-extensions-and-vfs-control-subsystems}

另有十二个 C-API 子系统对增量维护、类型化指针绑定、变更集迭代、用户函数/排序规则注册、CTE、回调执行以及 VFS 文件控制进行建模：

- **维护与 WAL 检查点 C-API（`autovacuum_pages_api`、`backup_api`、`checkpoint_api`）** —— `autovacuum_pages_api/{request, decision, engine}` 计算空闲页比例并调用回收策略；`backup_api/{handle, outcome, request}` 对 `sqlite3_backup_step` 页预算、进度百分比以及可重试/终止态的 `BackupOutcome` 值进行建模；而 `checkpoint_api/{autoconfig, progress, request}` 追踪 `sqlite3_wal_autocheckpoint` 阈值与剩余 WAL 回填帧数。
- **类型化指针绑定与会话流式传输（`bind_pointer`、`changegroup`、`changeset_iter`）** —— `bind_pointer/{tag, handle, engine}` 强制执行从 1 开始且按标签门控的 `sqlite3_bind_pointer` / `sqlite3_value_pointer` 隔离；`changegroup/{group, ingest, outcome}` 追踪附带模式的变更集融合输入与结果；而 `changeset_iter/{op, iter_state, apply}` 对 `INSERT`/`UPDATE`/`DELETE` 列值表、`SQLITE_ROW`/`SQLITE_DONE` 迭代器状态、`FilterVerdict` 以及 `ApplyFlags` 进行建模。
- **用户函数、排序规则与执行上下文（`context_api`、`create_collation`、`create_function`）** —— `context_api/{auxdata, result, context}` 管理按参数的 `AuxRegistry` 槽位、`FnResult` 值以及一次性 `sqlite3_aggregate_context` 大小分配；`create_collation/{spec, needed, outcome}` 校验编码与 `sqlite3_collation_needed` 钩子；而 `create_function/{kind, spec, outcome}` 对标量/聚合/窗口回调进行分类，并检查 `n_arg` 边界（`-1..=127`）。
- **CTE、`sqlite3_exec` 与 VFS 文件控制（`cte_api`、`exec`、`file_control`）** —— `cte_api/{materialization, definition, clause}` 追踪 `MATERIALIZED` / `NOT MATERIALIZED` 提示、显式列元数以及重复 CTE 检测；`exec/{callback, row, engine}` 对 `CallbackDecision`、类型化 `ExecRow` 列与 `ExecOutcome` 进行建模；而 `file_control/{opcode, request, result}` 映射 `SQLITE_FCNTL_*` 操作码、可写性以及 `SQLITE_NOTFOUND` VFS 链级联。

### C-API 生命周期、FTS5、查询规划、算术与完整性子系统 {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

另有十七个纯 Verum 子系统覆盖了 C-API 文件名与生命周期、空闲列表与热日志存储检查、FTS5 扩展与评分接口、SQL 规划器/索引/DDL 模型，以及带检查的整数溢出与完整性遍历：

- **文件名、语句/分配器生命周期与运行时初始化（`filename_api`、`finalize`、`free_api`、`get_table_api`、`initialize`）** —— `filename_api/{filename, uri, engine}` 派生 `-journal`/`-wal`/`-mj` 附属文件并实现 `sqlite3_uri_{parameter,boolean,int64,key}`；`finalize/{action, outcome}` 对 `finalize`/`reset`/`clear_bindings` 与粘性末步错误折叠进行建模；`free_api/{ptr, engine}` 提供带 OOM 句柄保护的 `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` 追踪；`get_table_api/{matrix, engine}` 构建 `(nRow + 1) * nColumn` 形式的 `ResultMatrix` 表；而 `initialize/{phase, engine}` 驱动幂等的 `sqlite3_initialize` 子系统启动。
- **FTS5 虚表注册与 BM25 评分（`fts5_api`、`fts5_ranking_api`）** —— `fts5_api/{api, registration}` 编码 `Fts5Api` `iVersion` 版本门控（v2 分词器要求 `>= 3`）以及带重复检查的分词器与辅助函数注册表；`fts5_ranking_api/{params, score}` 对 `Bm25Params`（`k1=1.2`、`b=0.75`）、单调 `idf_rank`、长度归一化 `term_score` 以及反向 SQLite `bm25()` 极性进行建模。
- **查询规划、连接、DDL 与索引元数据（`full_outer_join_api`、`generated_col_api`、`having_clause_api`、`identifier_quote_api`、`index_key_sort_api`、`index_variants`）** —— `full_outer_join_api/{join_kind, pair, plan}` 为 `FULL OUTER JOIN` 选择 `JsLeftThenRightFillup` 并锁定外连接/CROSS 重排门控；`generated_col_api/{storage, spec}` 区分 `VIRTUAL` 与占用磁盘空间的 `STORED` 生成列；`having_clause_api/{reference, rule}` 强制执行 `GROUP BY` 与聚合合法性检查；`identifier_quote_api/{style, classify}` 对 SQL-92、MSSQL 与 MySQL 标识符分隔符进行分类；而 `index_key_sort_api/{nulls_policy, key_column}` 与 `index_variants/{kind, descriptor, estimator}` 则对 `NULLS FIRST`/`LAST` 解析、索引列覆盖以及各类索引的代价调整进行建模。
- **空闲列表几何、热日志检测、溢出算术与完整性遍历（`freelist_api`、`hot_journal_detector`、`integer_overflow_api`、`integrity_walker_api`）** —— `freelist_api/{kind, trunk}` 计算 8 字节头部 / 4 字节叶槽的主干页容量；`hot_journal_detector/{signal, verdict}` 在读取/重放前对五种日志状态进行分类；`integer_overflow_api/{policy, arithmetic}` 将 `OpPromoteReal`/`OpWrap`/`OpError` 默认策略与包含 `INT64_MIN` 在内的精确 `Int64` 溢出探测相结合；而 `integrity_walker_api/{finding, walker}` 对结构/逻辑缺陷进行分级并格式化 `PRAGMA integrity_check` 报告计数。

### 中断、I/O 虚表、JSON1/JSONB、关键字、限额与分配器子系统 {#interrupt-json-keyword-and-allocator-subsystems}

另有十八个纯 Verum 子系统覆盖了协作式取消、语句游标与 VFS I/O 虚表、JSON1/JSONB 规范接口、SQLite 关键字与模式元数据、运行时限额、数学函数注册表以及自定义分配器 / 故障注入钩子：

- **取消、I/O 虚表、语句迭代与日志头（`interrupt`、`interrupt_deadline`、`io_methods`、`iter`、`journal_header_api`）** —— `interrupt/{token, engine}` 驱动 `ItArmed` → `ItFiring` → `ItServed` 取消生命周期与 VDBE 节拍周期；`interrupt_deadline/{deadline, engine}` 增加了触发一次的纳秒级截止时间；`io_methods/{method_set, version}` 校验 v1/v2/v3 `sqlite3_io_methods` 的 WAL 与 mmap 能力；`iter/{outcome, cursor, collect}` 将 `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` 结果封装到终态安全的 `StmtCursor` 与 `collect_all` 循环中；而 `journal_header_api/{constants, header}` 校验 28 字节回滚日志魔数、2 的幂页/扇区大小以及 `0xFFFFFFFF` 同步前长度。
- **JSON1 与 JSONB 规范接口（`json1_fn_taxonomy`、`json_each_api`、`json_path_api`、`json_subtype`、`jsonb_binary_format`）** —— `json1_fn_taxonomy/{kind, entry}` 编目全部 16 个 JSON1 函数及其参数元数边界；`json_each_api/{mode, row_shape}` 对 `json_each`/`json_tree` 的 8 列输出进行建模；`json_path_api/{segment, path}` 强制执行仅限 `$` 根节点的良构性以及具体路径与通配符路径规则；`json_subtype/{tag, dispatch}` 管理 `'J'`（`0x4A`）子类型传播；而 `jsonb_binary_format/{element, header}` 编解码 13 种 JSONB 元素半字节以及 1 字节内联或 1/2/4/8 字节扩展长度头。
- **关键字、模式元数据与数学注册表（`keyword_api`、`keyword_conflict_table`、`master_btree_meta`、`math_fn_package`）** —— `keyword_api/{table, engine}` 在规范 SQLite 关键字列表上暴露 `sqlite3_keyword_{count,name,check}`；`keyword_conflict_table/{class_, entry}` 按文法位置对完全保留、上下文保留与回退关键字进行分类；`master_btree_meta/{meta, row}` 映射头部 `MetaSlot` 索引（`0..7`、`15`）及 `sqlite_schema` 行 / 内部自动索引；而 `math_fn_package/{kind, registry}` 将 SQLite 的 30 个内置数学函数注册到 7 个分组中。
- **限额、lookaside、自定义内存虚表与 malloc 故障注入（`limits_api`、`lookaside_allocator_api`、`mem_methods`、`malloc_fault_injection`）** —— `limits_api/{category, budget}` 以 `sqlite3_limit` 的查询/下调/钳制语义强制执行全部 12 项 `SQLITE_LIMIT_*` 硬上限；`lookaside_allocator_api/{config, stats}` 对 120 KB lookaside 槽位、命中率与耗尽状态进行建模；`mem_methods/{vtable, stats, engine}` 检查 `sqlite3_mem_methods` 可用性与 8 字节 `default_roundup`；而 `malloc_fault_injection/{schedule, engine}` 驱动确定性的 `FsAfterNth`/`FsEveryNth`/`FsAlways` ENOMEM 调度。

### VFS/mmap、互斥锁、页管理器/页缓存、规划器提示与预处理子系统 {#vfs-mutex-pager-pcache-and-prepare-subsystems}

另有十八个纯 Verum 子系统覆盖了内存/mmap VFS 策略、操作系统与互斥锁抽象、页管理器/页缓存状态机、SQL 规划器屏障与前缀优化、PRAGMA 清单以及 `sqlite3_prepare` / `open_v2` 连接初始化：

- **VFS 内存/mmap 策略、OS 初始化与 `open_v2`（`memdb_vfs_api`、`mmap_region_api`、`os_init_api`、`open_v2`）** —— `memdb_vfs_api/{policy, uri}` 追踪最大大小/不可变 memdb 上限以及 `:memory:` / `file:/memdb` URI；`mmap_region_api/{policy, region}` 强制执行 `SQLITE_MAX_MMAP_SIZE` 上限与区域包含/重叠检查；`os_init_api/{phase, engine}` 驱动 `sqlite3_os_init` / `sqlite3_os_end`；而 `open_v2/{flags, target, result}` 校验 `SQLITE_OPEN_*` 标志、解析目标类型并封装打开结果。
- **互斥锁抽象与语句注册表（`mutex`、`mutex_assertions`、`next_stmt`、`prepare`、`pragma_op_list`）** —— `mutex/{kind, state, methods}` 实现 SQLite 的 11 种 `MutexClass` 代码、快速/递归所有权状态以及 `NoopMethods`/`TrackingMethods`；`mutex_assertions/{mode, engine}` 对调试模式下的 `sqlite3_mutex_held`/`notheld` 断言与发布模式下的空操作进行建模；`next_stmt/{stmt_list, engine}` 遍历连接的活跃语句；`prepare/{flags, request, result}` 捕获 `sqlite3_prepare[_v2|_v3]` 标志与结果；而 `pragma_op_list/{category, names}` 索引 SQLite 的规范 PRAGMA 分类表。
- **页管理器状态机、溢出页与完整 pcache 栈（`pager_state_machine`、`overflow_page_api`、`page_struct`、`pcache_api`、`pcache_dirty_list`、`pcache_methods`）** —— `pager_state_machine/{state, transition}` 在全部 7 种页管理器状态间验证锁/写不变量；`overflow_page_api/{layout, chain}` 计算内联与溢出负载切分及链表页数；`page_struct/{extra, page}` 对 `PCACHE_HDRSZ` 对齐进行建模；`pcache_api/{page_slot, cache, engine}` 实现 LRU 固定、脏页追踪与截断；`pcache_dirty_list/{state, list}` 管理 MRU/LRU 脏页驱逐；而 `pcache_methods/{flags, vtable, engine}` 控制 `sqlite3_pcache_methods2` 的分配需求。
- **连接顺序屏障、部分索引与 LIKE/GLOB 前缀优化（`omit_join_ordering`、`partial_index_api`、`prefix_like_opt`）** —— `omit_join_ordering/{reason, lattice}` 在位图格中组合硬屏障与偏好型连接顺序屏障；`partial_index_api/{spec, applicability}` 对部分索引蕴含关系进行分类（`usable`/`unusable`/`inconclusive`）；而 `prefix_like_opt/{pattern, range}` 提取不含通配符的字面量前缀并计算半开 `[lo, hi)` 规划器扫描边界。

### 预更新、格式化/PRNG、规划器规则、结果/RETURNING、R-tree 与保存点子系统 {#preupdate-planner-result-returning-and-savepoint-subsystems}

另有十八个纯 Verum 子系统覆盖了预更新钩子、SQLite `printf`/PRNG/随机数、VM 进度回调、子查询规划器变换、会话变基、递归 CTE、内存释放、函数结果/`RETURNING` API、行值与 rowid、R-tree 几何/索引元数据以及保存点栈：

- **预更新钩子、进度回调、全局内存释放与变基（`preupdate_api`、`progress`、`release_memory_global`、`rebaser`）** —— `preupdate_api/{context, value_view}` 对 `INSERT`/`DELETE`/`UPDATE` rowid/列预更新上下文以及 `old`/`new` 值视图访问守卫进行建模；`progress/{handler, tick, engine}` 周期性触发 VM 操作码进度回调与中断决策；`release_memory_global/{request, engine}` 驱动 `sqlite3_release_memory` 可回收内存池记账；而 `rebaser/{config, handle, outcome}` 管理会话冲突变基的配置、句柄与结果。
- **SQLite `printf`、ARC4 PRNG 与随机数 API（`printf_api`、`prng`、`randomness_api`）** —— `printf_api/{conv, builder, engine}` 处理 SQLite 转换说明符（`%q`/`%Q`/`%w`/`%z`）并提供有界构建器与记账统计；`prng/{seed, arc4, engine}` 提供确定性 ARC4 密钥流抽取与 `reset_prng`；而 `randomness_api/{request, engine}` 追踪 `sqlite3_randomness` 的空操作、重新播种与填充状态迁移。
- **子查询规划器变换与递归 CTE 队列（`pushdown_filter_api`、`query_flattening_rule`、`query_invariant_hoist`、`recursive_cte_queue`）** —— `pushdown_filter_api/{target, eligibility}` 控制跨越 `LIMIT`/窗口/`DISTINCT` 屏障的 `WHERE` 下推；`query_flattening_rule/{rule, context}` 求值 SQLite 的 21 条子查询扁平化条件；`query_invariant_hoist/{dependency, plan}` 区分循环不变量表达式与易变表达式以供提升；而 `recursive_cte_queue/{mode, queue}` 追踪 BFS/DFS 工作队列与峰值深度。
- **函数结果、`RETURNING`、行值与 rowid（`result_api`、`returning_clause_api`、`row_value_api`、`rowid_api`）** —— `result_api/{error, payload, engine}` 处理 `sqlite3_result_*` 载荷、子类型与清除错误的覆写；`returning_clause_api/{spec, row, engine}` 展开 `RETURNING` 投影（`*`/列/rowid/表达式）并校验发射行的元数；`row_value_api/{shape, compare}` 实现元组元数检查、空值安全比较与三值 `Tri` 逻辑；而 `rowid_api/{kind, policy}` 对经典表、`INTEGER PRIMARY KEY`、`AUTOINCREMENT` 与 `WITHOUT ROWID` 表及其分配方案进行分类。
- **R-tree 几何/索引元数据与保存点栈（`rtree_geom`、`rtree_index_info`、`savepoint_ops_api`）** —— `rtree_geom/{verdict, registration}` 编码 `outside`/`partial`/`inside` 子树剪枝与按 `(name, kind)` 去重的几何回调注册表；`rtree_index_info/{bbox, node}` 计算 N 维包围盒相交/范围以及页扇出阈值；而 `savepoint_ops_api/{op, stack}` 在嵌套保存点栈上执行 `BEGIN`、`ROLLBACK TO` 与 `RELEASE` 回退操作。

### Scanstatus、模式/会话、关闭、快照、排序器/堆与语句子系统 {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

另有十八个纯 Verum 子系统覆盖了 `scanstatus_v2` 性能分析、模式迁移与文件头版本计数器、会话附加与影子虚拟表命名、引擎有序关闭与休眠钳位、WAL 快照与隔离级别、软堆压力与外部排序、SQLAR 归档、聚合/语句自省、参数映射、字符串匹配以及子日志记录：

- **Scanstatus 性能分析、模式迁移与文件头版本计数器（`scanstatus_v2`、`schema_migration_state`、`schema_version_api`）** —— `scanstatus_v2/{flags, fetch, reset}` 对 `SQLITE_SCANSTAT_*` 字段、复合抓取请求、值形态检查与重置计数器进行建模；`schema_migration_state/{phase, session}` 追踪 7 阶段模式重建、写锁阶段以及行/索引进度；而 `schema_version_api/{counters, engine}` 管理 `schema_version`、`user_version`、`application_id` 魔数以及只读/可写守卫。
- **会话句柄、附加规则与虚拟表影子元数据（`session_api`、`session_attach_api`、`shadow_vtab_meta_api`）** —— `session_api/{handle, op, outcome}` 驱动表附加、12 种会话 API 操作与规范化结果；`session_attach_api/{mode, session}` 强制执行显式/全量/过滤附加并跳过虚拟表与 WITHOUT ROWID 表；而 `shadow_vtab_meta_api/{fts5_family, rtree_family}` 枚举 FTS5 与 R-tree 影子表后缀及创建规则。
- **有序关闭、休眠钳位与 WAL 快照/隔离 API（`shutdown`、`sleep_api`、`snapshot_api`、`snapshot_isolation_api`）** —— `shutdown/{subsystem, phase, engine}` 按初始化的逆序经由排空/关闭微步骤拆解 5 个子系统；`sleep_api/{request, engine}` 处理空操作请求与最小粒度下限钳位；`snapshot_api/{handle, op, result}` 对 WAL 水位排序并规范化 `sqlite3_snapshot_*` 操作；而 `snapshot_isolation_api/{handle, level}` 对 `READ COMMITTED`、`REPEATABLE READ` 与 `SERIALIZABLE` 读异常及快照标识进行分类。
- **软堆压力、外部 PMA 排序、SQLAR 归档与子日志（`soft_heap`、`sorter_api`、`sqlar_api`、`subjournal_api`）** —— `soft_heap/{limit, pressure, engine}` 追踪高水位用量、压力回调以及回收/硬限制准入；`sorter_api/{state, pma, engine}` 管理自动溢出的 PMA 归并段与归并排空；`sqlar_api/{compress, entry}` 判定压缩阈值以及文件/目录归档压缩比；而 `subjournal_api/{mark, record}` 计算保存点回滚计数、截断标记与磁盘子日志记录偏移量。
- **聚合回调、语句自省、参数槽位与字符串匹配（`stmt_aggregate_api`、`stmt_introspect`、`stmt_param_mapping`、`strcmp_api`）** —— `stmt_aggregate_api/{callback, lifecycle}` 追踪普通与窗口 `xStep`/`xFinal`/`xValue`/`xInverse` 回调及活跃窗口行；`stmt_introspect/{counter, flags, sql_view}` 暴露 `SQLITE_STMTSTATUS_*` 计数器、`busy`/`readonly`/`explain` 标志以及原始/展开/规范化 SQL 视图；`stmt_param_mapping/{form, mapping}` 将 `?`/`?NNN`/`:name`/`@name`/`$name` 占位符映射到基于 1 起始的槽位；而 `strcmp_api/{compare, glob, like}` 提供迭代式 `stricmp`/`strnicmp`、`strglob` 以及带转义的 `strlike` 匹配。

### 子程序、测试工具集、追踪、触发器、两阶段提交与解锁通知子系统 {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

另有十八个纯 Verum 子系统覆盖了 VDBE 子程序、表元数据反射、临时/数据目录槽位、测试控制操作码、统一测试工具集、线程安全模式降级规则、SQL/FTS5 分词、v1/v2 追踪回调、触发器规范、两阶段提交、事务回滚操作、唯一性/外键约束、Unix VFS 锁风格、解锁通知死锁检测以及 `UPDATE ... FROM` 校验：

- **VDBE 子程序、表反射、临时路径与线程安全（`subprograms`、`table_metadata`、`temp_path`、`threadsafe`）** —— `subprograms/{program, recursion, registry}` 追踪触发器/CTE 子程序、有界 `RecursionGuard` 环路检测以及 `DROP TABLE` 失效机制；`table_metadata/{column_info, query}` 检查自增一致性并推导 SQLite 类型亲和性；`temp_path/{slot, engine}` 对临时/数据目录槽位强制执行 `sqlite3_initialize` 之后的冻结限制；而 `threadsafe/{mode, engine}` 强制执行 SQLite 仅限降级的线程安全模型。
- **测试控制操作码、统一测试工具集与分词器（`test_control`、`testing`、`token_kind_api`、`tokenizer_interface_api`）** —— `test_control/{opcode, engine}` 按生产安全性对 29 个 `SQLITE_TESTCTRL_*` 操作码进行分类；`testing/{coverage, differential, dst, fuzz, test_vectors}` 整合了分阶段覆盖配额、行集/错误差分比较器、确定性时钟/调度器/账本、`PropertyMutator` 模糊测试器与字节测试向量；`token_kind_api/{kind, properties}` 将 13 类 SQL 词法分析器词元及字节范围分类；而 `tokenizer_interface_api/{method, token}` 对 FTS5 `xTokenize` 模式及同位词元流进行建模。
- **v1/v2 追踪接口（`trace`、`trace_v1_legacy`、`trace_v2_api`）** —— `trace/{event, payload, handler}` 组合 `TraceMask` 位集、类型化语句/性能分析/行/关闭载荷与 `TraceHandler` 观测器；`trace_v1_legacy/{kind, engine}` 保留已废弃的 `sqlite3_trace` / `sqlite3_profile` 钩子；而 `trace_v2_api/{mask, callback, engine}` 追踪 `sqlite3_trace_v2` 启用/禁用状态迁移以及已投递与已丢弃事件计数器。
- **触发器、2PC、回滚操作与唯一性/外键约束（`trigger_action_api`、`two_phase_commit_api`、`txn_rollback_ops`、`unique_constraint_api`）** —— `trigger_action_api/{timing, event, spec}` 对视图与表的 `BEFORE`/`AFTER`/`INSTEAD OF` 约束及 `OLD`/`NEW` 可见性进行建模；`two_phase_commit_api/{phase, coordinator}` 驱动多库主/子日志提交与崩溃恢复阶段；`txn_rollback_ops/{mode, op, outcome}` 编码 `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` 锁定模式与事务结果；而 `unique_constraint_api/{kind, fk_action, constraint}` 刻画 `PRIMARY KEY`/`UNIQUE` 语义、五种引用动作以及复合外键元数检查。
- **Unix VFS 锁风格、解锁通知死锁检查与 `UPDATE ... FROM`（`unix_vfs_lock_style`、`unlock_notify`、`update_from_api`）** —— `unix_vfs_lock_style/{style, decision}` 根据文件系统能力与 `unix-none` 覆写解析 `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` 锁定方式；`unlock_notify/{request, engine}` 追踪等待图、以 `SQLITE_LOCKED`（`6`）拒绝自环与传递环路，并在阻塞者释放时唤醒等待者；而 `update_from_api/{source, spec}` 检查数据源类型并拒绝自连接目标表更新。

### Upsert、值/VDBE 模型、不变量、VFS/虚拟表、WAL2/检查点与 WHERE/窗口子系统 {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

另有二十三个纯 Verum 子系统补齐了 `u..z` 目录接口，涵盖 UPSERT、UTF-16、VACUUM INTO、`sqlite3_value` 与寄存器模型、纯结构不变量、版本/VFS/SHM API、视图/虚拟表元数据、WAL2/WAL 帧/检查点规划、WHERE 代价建模、Win32 VFS 路径、窗口分区以及 `xFilter` argv 帧：

- **UPSERT、UTF-16、`VACUUM INTO` 与 `sqlite3_value` / VDBE 寄存器模型（`upsert_api`、`utf16_codec`、`vacuum_into_api`、`value_api`、`value_dup_api`、`vdbe_register_model`）** —— `upsert_api/{action, target, clause}` 对 `ON CONFLICT` 目标与动作进行建模；`utf16_codec/{byte_order, codec}` 编解码 LE/BE `u16` 码元并交换字节对；`vacuum_into_api/{mode, spec}` 区分独占就地重建与并发 `VACUUM INTO`；`value_api/{datatype, value, engine}` 与 `value_dup_api/{handle, registry}` 暴露 `sqlite3_value_*` 访问器以及防双重释放的复制管理；而 `vdbe_register_model/{kind, flags, cell}` 强制执行互斥的 `MEM_*` 缓冲区所有权标志位。
- **结构不变量与版本/VFS/SHM 注册表（`verify`、`version_api`、`vfs_api`、`vfs_xshm_methods`、`win32_vfs_paths`）** —— `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}` 固定了 B 树排序/填充、文件头有效性、连接/聚合边界、VDBE 标签格以及 WAL 恢复不变量；`version_api/{identity, compile_option, engine}` 提供 `sqlite3_libversion` 以及大小写不敏感的 `SQLITE_*` 编译选项查询；`vfs_api/{entry, registry}` 管理 VFS 注册与默认 VFS 提升；`vfs_xshm_methods/{method, lock_op}` 校验 8 槽 `SQLITE_SHM_*` 锁范围；而 `win32_vfs_paths/{kind, prefix}` 处理 Win32 `MAX_PATH` 长路径（`\\?\` / `\\?\UNC\`）前缀规则。
- **视图变体与虚拟表元数据/分派（`view_variants_api`、`virtual_column_api`、`vtab_collation`、`vtab_in`、`vtab_module`、`xfilter_argv_api`）** —— `view_variants_api/{scope, spec}` 追踪 `main`/`temp`/附加视图作用域；`virtual_column_api/{kind, spec}` 区分普通列、`HIDDEN` 列与 `VIRTUAL`/`STORED` 生成列；`vtab_collation/{lookup, engine}` 解析按约束指定的排序规则并默认回退到 `BINARY`；`vtab_in/{mode, registry}` 追踪 `sqlite3_vtab_in` 的查询/提交/撤销状态；`vtab_module/{method_set, version}` 校验虚拟表必需槽位以及 `iVersion` 1–4 一致性；而 `xfilter_argv_api/{slot, frame}` 检查 `LIMIT`/`OFFSET` 下推帧。
- **WAL2 双槽模式、WAL 帧布局与检查点计划（`wal2_mode_api`、`wal_frame_layout`、`walblock`）** —— `wal2_mode_api/{slot, engine}` 协调单写入者 `wal-0`/`wal-1` 轮转与检查点排空；`wal_frame_layout/{constants, file_header, frame_header}` 校验 32 字节文件头、24 字节帧头、魔数、页大小与盐值；而 `walblock/{mode, result, engine}` 为 `PASSIVE`、`FULL`、`RESTART` 与 `TRUNCATE` 检查点构建分步执行计划。
- **WHERE 规划器条件项、log-est 代价建模与窗口分区（`where_clause_term_api`、`where_loop_cost_model`、`window_partition_api`）** —— `where_clause_term_api/{operator, term, clause}` 对可索引条件项、游标作用域与连接等式进行分类；`where_loop_cost_model/{logest, loop_}` 计算定点对数估计代价与循环支配关系；而 `window_partition_api/{boundary, runner}` 检测分区边界并追踪各分区行数。

### 亲和性、绑定、位向量、B 树单元、变更集、检查点、排序规则与提交子系统 {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

另有二十二个位于 `a..c` 目录下的纯 Verum 子系统覆盖了 SQLite 类型亲和性、`ALTER TABLE` 限制、`ATTACH`/`DETACH` 与授权器钩子、参数/blob/文本/zeroblob 绑定、页管理器位向量与 B 树单元头、变更集应用策略与操作码、检查点帧范围、文件校验和、客户端数据槽位、排序规则、列来源/UTF-16 访问器、两阶段提交通知、编译选项目录以及 `CREATE TABLE` 列推断：

- **亲和性、模式变更、`ATTACH`/`DETACH` 与授权器钩子（`affinity_matrix_api`、`alter_table_api`、`attach_detach_api`、`authorizer_api`）** —— `affinity_matrix_api/{affinity, classify}` 实现 SQLite §3.1 大小写不敏感亲和性规则、STRICT 兼容性与强制转换优先级；`alter_table_api/restriction` 对 `ADD COLUMN` 与 `DROP COLUMN` 的模式拒绝原因进行分类；`attach_detach_api/{directive, engine}` 强制执行保留别名 `main`/`temp`、附加数量上限与大小写不敏感查找；而 `authorizer_api/{decision, engine}` 对 `SQLITE_OK`/`DENY`/`IGNORE` 预处理拦截判定与槽位状态进行建模。
- **参数、blob、文本与 zeroblob 绑定（`bind_blob_v2`、`bind_parameter_api`、`bind_text_v2`、`bind_zeroblob`）** —— `bind_blob_v2/{spec, engine}` 校验 32 位 v1（`INT32_MAX`）与 64 位 v2 blob 大小并将违规映射至 `SQLITE_RANGE`/`MISUSE`/`TOOBIG`；`bind_parameter_api/{descriptor, table}` 将 `?`/`?NNN`/`:name`/`@name`/`$name` 参数映射到从 1 开始的槽位；`bind_text_v2/{spec, engine}` 对 UTF-16 绑定强制要求偶数字节长度；而 `bind_zeroblob/{spec, engine}` 将负值 v1 大小钳位为零长度 blob，并对 v2 绑定强制执行连接的 `LimitBudget` 上限。
- **位向量与 B 树单元解析（`bitvec_api`、`bitvec_test_api`、`btree_cell_parse_api`）** —— `bitvec_api/{node, bitvec}` 对 512 字节（4096 位）叶节点、125 项哈希节点以及 126 元素向内部节点的提升进行建模；`bitvec_test_api/{bitvec, harness}` 驱动按字节取整的 `PagerBitmap` 置位/清除/重置调度，并带重复/未命中计数器；而 `btree_cell_parse_api/{cell_kind, parsed}` 校验页类型字节（`0x0D`/`0x05`/`0x0A`/`0x02`）、溢出链与结构不变量。
- **变更集策略/操作码、检查点、校验和与客户端数据（`changeset_apply_policy`、`changeset_op_codes`、`checkpoint_frame_range`、`cksm_file`、`client_data`）** —— `changeset_apply_policy/{flags, policy}` 追踪 `SQLITE_CHANGESETAPPLY_*` 标志位及逐冲突处理结果；`changeset_op_codes/{conflict, row_op}` 映射冲突原因（1–5）、处置方式（`OMIT`/`REPLACE`/`ABORT`）与行操作（`INSERT`/`UPDATE`/`DELETE`）；`checkpoint_frame_range/{range, session}` 经由复制/同步/截断/完成阶段排空闭区间从 1 开始的帧范围；`cksm_file/{status, engine}` 驱动 `SQLITE_FCNTL_CKSM_FILE` 保留字节与损坏校验趟；而 `client_data/registry` 存储带释放析构器的按连接具名句柄槽位。
- **排序规则、列元数据/UTF-16、第二阶段提交、编译选项与 `CREATE TABLE` 默认列（`collation_policy_api`、`column_origin`、`column_text16`、`commit_phasetwo`、`compile_option_detail`、`create_table_default_cols`）** —— `collation_policy_api/{policy, compare}` 实现 `BINARY`、ASCII 大小写折叠的 `NOCASE` 以及裁剪尾部空格的 `RTRIM`；`column_origin/{info, engine}` 与 `column_text16/{view, engine}` 暴露列来源元数据与 UTF-16 字节/码元访问器；`commit_phasetwo/{phase, engine}` 追踪 `SQLITE_FCNTL_COMMIT_PHASETWO`（`22`）状态转移；`compile_option_detail/{category, flags}` 按大小写不敏感方式索引熟知的 `SQLITE_*` 构建标志；而 `create_table_default_cols/{implicit, infer}` 处理 `rowid`/`_rowid_`/`oid` 别名以及 `CREATE TABLE ... AS SELECT` 的 `_N` 冲突消歧。

### 跨库引用、CSV/dbpage/declare 虚拟表、数据库句柄、双引号字符串、EQP/EXPLAIN、表达式规划器与扩展错误码子系统 {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

另有二十一个纯 Verum 子系统补齐了多文件 `c..e` 目录，涵盖跨数据库模式解析、CSV/`sqlite_dbpage`/虚拟表声明、游标提示、文件对象与数据库句柄元数据、lookaside 内存释放、默认值、延迟外键、绑定析构器、双引号字符串、模块移除规划、`EXPLAIN`/`EXPLAIN QUERY PLAN` 格式化、执行行回调、表达式常量折叠/去相关/索引/优先级，以及扩展结果码投影：

- **跨库引用、游标提示、数据库句柄、文件对象与内存释放（`cross_db_ref_api`、`cursor_hint_codes`、`database_file_object`、`db_handle`、`db_release_memory_api`）** —— `cross_db_ref_api/{reference, resolver}` 按 `main → temp → attached` 顺序解析限定与非限定表名；`cursor_hint_codes/{flag, hint}` 编码 `BTREE_*` 查找/批量加载位以及范围/标志提示；`database_file_object/{handle, registry}` 与 `db_handle/{handle, engine}` 暴露模式到文件的映射以及 `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` 访问器；而 `db_release_memory_api/{lookaside, engine}` 在回收可释放页缓存字节的同时排空固定大小的 lookaside 分片。
- **虚拟表选项/守卫/声明与模块移除计划（`csv_vtab_api`、`dbpage_vtab_api`、`declare_vtab_api`、`drop_modules`）** —— `csv_vtab_api/{options, schema}` 对 CSV 分隔符/引号选项以及 `CREATE TABLE x(c0 TEXT, ...)` 推断进行建模；`dbpage_vtab_api/{row, write_guard}` 强制执行只读、第 1 页 `writable_schema` 以及活跃事务写入守卫；`declare_vtab_api/{declaration, engine}` 校验 `CREATE` 虚拟表声明；而 `drop_modules/{keep_list, plan}` 围绕 `recommended_safe_keep` 将已注册模块划分为保留集与移除集。
- **默认值、延迟外键、析构器与双引号字符串（`default_value_api`、`deferred_fk_api`、`destructor_api`、`double_quoted_string_api`）** —— `default_value_api/{current_marker, form}` 区分 `CURRENT_*` 运行时常量、字面量以及 `ADD COLUMN` 禁止的表达式；`deferred_fk_api/{constraint_mode, violation_set}` 追踪语句级与提交级外键强制执行以及待处理违规计数；`destructor_api/{kind, engine}` 对 `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` 指针及调用计数进行建模；而 `double_quoted_string_api/{context, resolver}` 强制执行防御性/遗留 DQS 回退规则，同时在 `PRAGMA` 中拒绝遗留 DQS。
- **查询计划/操作码输出、执行回调与扩展结果码（`eqp_node_emitter`、`exec_row_callback`、`explain_opcode_dump`、`extended_codes`）** —— `eqp_node_emitter/{node, render}` 追踪环路安全的 `EXPLAIN QUERY PLAN` 节点深度并渲染带 `|--` 缩进的树形输出；`exec_row_callback/{row, verdict}` 检查回调行元数并将非零返回值映射为 `SQLITE_ABORT`（`4`）；`explain_opcode_dump/{row, formatter}` 格式化八列竖线分隔的 `EXPLAIN` 行；而 `extended_codes/{state, engine}` 投影扩展错误码，或在禁用时将其掩码为主 8 位错误码。
- **表达式常量折叠、去相关、表达式索引与运算符优先级（`expr_const_folding`、`expr_decorrelation`、`expr_index_api`、`expr_precedence_api`）** —— `expr_const_folding/{level, classify}` 计算四层常量折叠下确界格与行循环外提资格；`expr_decorrelation/{position, eligibility}` 对半连接、反半连接、标量以及 `FROM` 子查询去相关判定进行分类；`expr_index_api/{expr_key, spec}` 区分普通、混合与纯表达式索引；而 `expr_precedence_api/{op, level}` 跨 11 个优先级层级及左/右/无结合性编码 SQLite 的 32 种表达式运算符。

### VFS 标志与 `a..c` 单文件目录 {#vfs-flags-and-a-c-catalogue-subsystems}

五个 L0 VFS 标志目录与三十四个 `a..c` 单文件目录扩展了针对 SQLite C-API 位掩码、PRAGMA 门控、B-tree 平衡/查找规则、参数/列访问器以及 SQL 表达式求值器的解释器一致性覆盖：

- **L0 VFS 标志目录（`access_flags`、`iocap_flags`、`lock_modes`、`shm_flags`、`sync_flags`）** —— 编码 `SQLITE_ACCESS_*`、`SQLITE_IOCAP_*` 原子写大小分类、§7.4 `SQLITE_LOCK_*` 升级状态转移、8 槽 `SQLITE_SHM_*` / 32 KiB 区域向上取整以及 `SQLITE_SYNC_*` 位掩码。
- **聚合、绑定、备份、自增与布隆过滤器目录（`aggregate_context_api/slot`、`aggregate_window_fn_api/hook`、`autoincrement_register_api/register_`、`backup_attach_api/init_spec`、`bind_clear_api/engine`、`bind_parameter_count_api/count`、`bind_parameter_index_api/lookup`、`bind_parameter_name_api/reverse`、`bind_pointer_destructor_api/slot`、`bloom_filter_api/spec`、`clear_bindings_api/clear`）** —— 固定聚合槽位分配、窗口函数 `xStep`/`xFinal`/`xValue`/`xInverse` 分派、单调 `AUTOINCREMENT` 上限、备份初始化句柄检查、参数计数/索引/名称/清除/指针析构器规则以及布隆过滤器误报率（FPR）启发式。
- **B-tree 平衡/查找、忙重试退避与 `carray()` 虚拟表（`btree_balance_invariant/invariant_`、`btree_balance_strategy/strategy`、`btree_seek_op_codes/op`、`busy_retry_policy/schedule`、`carray_vtab_api/vtab`）** —— 检查七项 B-tree 不变量、`balance_quick`/`deeper`/`nonroot` 策略选择、`EQ`/`GE`/`LE`/`GT`/`LT` 查找反转、12 步默认忙处理程序调度表以及 `carray()` 元素类型与过滤检查。
- **PRAGMA 门控与容量设置（`application_id_pragma/field`、`auto_vacuum_pragma/mode`、`automatic_index_pragma/gate`、`cache_size_pragma/size`、`case_sensitive_like_pragma/pragma_`、`cell_size_check_pragma/gate`、`compile_options_pragma/flags`）** —— 涵盖偏移 68 处的大端序 `application_id` ASCII 魔数、空库 `auto_vacuum`、规划器 `automatic_index` 警告、按页/KiB 的 `cache_size` 计算、ASCII `LIKE` 大小写折叠、`cell_size_check` `SQLITE_CORRUPT`（`11`）以及 `compile_options` 可用性解析。
- **SQL 表达式、列访问器、复合 SELECT 与冲突动作（`between_op_api/rewrite`、`case_when_api/shape`、`char_fn_api/fn_`、`check_tri_valued_api/verdict`、`column_count_api/count`、`column_decltype_api/decltype`、`column_origin_name_api/trace`、`column_type_api/type_`、`compound_select_api/op`、`concat_ws_fn/fn_`、`conflict_clause_api/action`）** —— 涵盖三值 `BETWEEN`/`CHECK`（`275`）、`CASE` 可空性、`char`/`unicode`/`hex`/`unhex` 元数、列计数/声明类型/来源/类型强制转换、`UNION`/`INTERSECT`/`EXCEPT` 链式组合、`concat_ws` 跳过 NULL 以及 `ON CONFLICT`（`ROLLBACK`..`REPLACE`）动作码。

### `d..j` 单文件目录 {#d-j-single-file-catalogue-subsystems}

四十个 `d..j` 单文件目录将解释器一致性覆盖扩展至连接自省、PRAGMA 与日志模式状态机、DDL/外键校验、规划器表达式/提示规则以及 SQL/FTS5/JSON1 内置函数：

- **连接自省、错误与内存释放（`data_count_api/probe`、`db_cacheflush_api/flush`、`db_filename_api/lookup`、`db_readonly_api/check`、`db_release_memory_per_conn_api/release`、`dbpage_writeguard_api/guard`、`dbstatus_op_codes/op`、`error_offset_api/offset`、`error_str_api/table`、`expanded_sql_api/forms`）** —— 固定 `sqlite3_data_count` 阶段、脏页 `cacheflush`、模式文件名与只读原因、按连接缓存释放阈值、`dbpage` 写守卫、13 个 `SQLITE_DBSTATUS_*` 操作码、SQL 错误字节偏移量与主/扩展 `errstr` 查找，以及 `sql`/`expanded_sql`/`normalized_sql` 指针生命周期。
- **PRAGMA 门控、日志模式与增量回收（`data_version_pragma/reading`、`defer_foreign_keys_pragma/gate`、`foreign_keys_pragma/gate`、`freelist_count_pragma/reading`、`incremental_vacuum_api/step`、`journal_mode_pragma_api/mode_`、`journal_mode_transition/action`、`journal_size_limit_api/limit`）** —— 涵盖外部提交检测、`foreign_keys` 与事务作用域 `defer_foreign_keys` 门控、空闲列表碎片化建议、`incremental_vacuum(N)` 步数钳位、六种 `journal_mode` 配置、WAL/回滚日志排他锁迁移规划以及提交后 `journal_size_limit` 截断。
- **DDL/DML、外键、视图与冲突动词（`declared_type_parser_api/parsed`、`drop_modules_keepset_api/keepset`、`drop_view_api/spec`、`fk_trigger_interaction/phase`、`fkey_check_api/row`、`insert_on_conflict_api/verb`）** —— 测试带溢出饱和处理的 `(N, M)` 声明类型解析、`sqlite3_drop_modules` 保留集划分、`DROP VIEW [IF EXISTS]` 检查、7 阶段触发器/外键写入顺序、`PRAGMA foreign_key_check` 结果行以及 `INSERT OR` 冲突动词（`1..5`）。
- **表达式、规划器提示、字面量与标识符哈希（`date_modifier_grammar/modifier`、`expr_affinity_resolver/node`、`expr_collation_carry/rule`、`expr_in_subquery_api/strategy`、`float_literal_guard/guard`、`hash_api/table`、`index_hint_api/hint`、`index_scan_hint_api/flag`）** —— 校验日期时间单位与修饰符、§4.2 表达式亲和性与 `COLLATE` 传递优先级、`IN` 子查询物化策略、REAL 与 INTEGER 存储类守卫、ASCII 大小写不敏感 `HashTable`、`INDEXED BY`/`NOT INDEXED` 提示以及扫描提示位掩码。
- **SQL 函数、JSON 聚合、FTS5 与虚拟表（`format_fn/spec_`、`fts5_auxiliary_api/method`、`fts5_offsets_fn_api/auxdata`、`generate_series_vtab/series`、`glob_pattern_api/pattern`、`iif_three_arg_fn/fn_`、`json_group_array_fn/agg`、`json_group_object_fn/agg`）** —— 涵盖 `printf`/`format` `%q`/`%Q` 说明符、13 个 FTS5 辅助回调与 `offsets()` 命中渲染、`generate_series` 默认值与方向、`LIKE`/`GLOB` 索引范围归约、三值 `iif()` 以及 `'J'` 子类型（`0x4A`）`json_group_array`/`json_group_object` 累加器。

### `j..r` 单文件目录 {#j-r-single-file-catalogue-subsystems}

四十个 `j..r` 单文件目录将解释器一致性覆盖扩展至 JSON1 合并/遍历器语义、SQL NULL/数值/排序规则、PRAGMA 持久性与隔离开关、页管理器/缓存/mmap 预算，以及打开/预处理/只读 C-API 契约：

- **JSON1、关键字、SQL 运算符与 NULL/数值辅助函数（`json_patch_merge_api/rule`、`json_tree_vtab_api/walker`、`keyword_check_api/table`、`like_escape_clause_api/clause`、`limit_clause_validator/clause`、`null_op_api/ops`、`null_safe_compare_op_api/ops`、`nullif_coalesce_api/fn_`、`numeric_affinity_coerce_api/coerce`、`numeric_literal_parser_api/literal`）** —— 涵盖 RFC 7396 合并补丁判定、`json_each`/`json_tree` 8 列遍历器、147 个 SQLite 关键字与引号转义建议、`LIKE ESCAPE` 校验、`LIMIT`/`OFFSET` 溢出守卫、`IS`/`IS DISTINCT FROM`、`NULLIF`/`COALESCE`/`IFNULL` 求值、NUMERIC 亲和性强制转换，以及十进制/`0x`/`0b`/科学计数法字面量解析。
- **排序规则、排序、字节长度与 PRNG 内置函数（`nocase_ascii_fold/fold`、`nocase_icu_compat_api/policy`、`octet_length_fn/fn_`、`order_by_term_api/term`、`random_bytes_stream_api/stream`、`random_vtab_api/fn_`）** —— 校验 ASCII `NOCASE` 字节大小写折叠与 ICU 区域设置策略、`octet_length()` 序列化类型宽度（包含 `Int64.MIN` 的 8 字节边界）、`ORDER BY` `NULLS FIRST`/`LAST` 与列索引检查、`sqlite3_randomness` 播种/重新播种阈值，以及 `random()`/`randomblob(n)` 钳位。
- **PRAGMA 门控、开关与持久性策略（`legacy_alter_table_pragma/gate`、`legacy_file_format_pragma/gate`、`locking_mode_pragma/gate`、`pragma_analysis_limit_api/limit`、`pragma_foreign_keys_toggle/toggle`、`pragma_optimize_api/mask`、`pragma_query_only_api/toggle`、`pragma_synchronous_mode/mode`、`query_only_pragma/gate`、`read_uncommitted_pragma/gate`）** —— 测试 `legacy_alter_table` 改写、模式格式版本 `1..4`、`locking_mode` 无 SHM 的 WAL 与延迟切换、`analysis_limit` 采样上限、事务边界延迟的 `foreign_keys` 切换、`optimize` 位掩码、`query_only` `SQLITE_READONLY`（`8`）门控、`synchronous` `OFF`..`EXTRA` 持久性级别，以及 `read_uncommitted` 共享缓存/WAL 规则。
- **内存、页缓存、mmap、备份速率控制与回写（`lookaside_two_size_api/pool`、`mmap_size_pragma/size`、`online_backup_rate/pacing`、`page_cache_sizing_api/cache_size`、`page_count_pragma/reading`、`page_write_back_budget_api/budget`、`pragma_mmap_size_api/setting`）** —— 固定大小规格拆分的 lookaside 路由、`mmap_size` 页大小取整与上限、`sqlite3_backup_step` 速率控制与剩余时间（ETA）计算、`-2000` KiB `cache_size` 页数、2 的幂 `page_count` 校验（`512..65536`），以及令牌桶回写预算。
- **打开/预处理标志、互斥锁、进度节拍与只读模式（`mutex_class_api/classes`、`open_v2_flags_api/flags`、`prepare_tail_api/walker`、`prepare_v3_flags_api/flags`、`progress_handler_api/handler`、`readonly_db_detect/reason`、`readonly_shm_mode_api/mode`）** —— 涵盖 14 个 `SQLITE_MUTEX_*` 类别、11 个 `SQLITE_OPEN_*` 标志与模式冲突检查、注释/空白 SQL 尾部遍历、`SQLITE_PREPARE_*` 固定标志、`sqlite3_progress_handler` 节拍（`SQLITE_INTERRUPT = 9`）、7 个 `SQLITE_READONLY_*` 扩展错误码，以及只读 `-shm` 回退解析。

### `r..z` 单文件目录 {#r-z-single-file-catalogue-subsystems}

最后六十四个 `r..z` 单文件目录完成了覆盖整个 `core.database.sqlite.native` 目录接口的解释器一致性覆盖：

- **触发器、PRAGMA、持久性与临时存储/WAL 设置（`recursive_trigger_pragma/gate`、`schema_cookie_api/cookie`、`secure_delete_api/mode`、`secure_delete_pragma/gate`、`synchronous_pragma/level`、`temp_store_policy/store`、`temp_store_pragma/store`、`trigger_recursion_limit/gate`、`user_version_pragma/field`、`vacuum_truncate_api/plan`、`wal_autocheckpoint_pragma/setting`）** —— 固定递归触发器深度限制（`SQLITE_TOOBIG = 18`）、`u32` 模式 cookie 失效、`secure_delete` `OFF`/`ON`/`FAST`（`3.31.0`）、`synchronous` WAL/回滚风险、`temp_store` 底层存储解析、偏移 60 `user_version` 迁移、`VACUUM` 截断空间节省，以及 1000 帧 `wal_autocheckpoint` 重置。
- **语句生命周期、scanstatus、遥测与事务状态（`scanstatus_v2_op_codes/op`、`stmt_busy_api/state`、`stmt_expired/engine`、`stmt_isexplain_api/probe`、`stmt_readonly_api/classify`、`stmt_status_op_codes/op`、`system_errno_api/probe`、`total_changes64_api/counters`、`trace_v2_payload_api/payload`、`txn_state_api/state`、`update_hook_payload/event`）** —— 测试 8 个 `SQLITE_SCANSTAT_*` 与 9 个 `SQLITE_STMTSTATUS_*` 操作码、语句忙等/过期/EXPLAIN/只读探测、POSIX 与 Windows errno 分类器、带 32 位饱和处理的 64 位行变更计数器、`SQLITE_TRACE_*` 掩码、多模式 `txn_state` 升级，以及 `update_hook` 数据库作用域。
- **规划器、统计信息、子查询、排序器与 VDBE 子程序（`returning_clause_shape/output`、`scan_direction_api/direction`、`sorter_config_api/config`、`stat1_schema_api/row`、`stat4_sample_api/sample`、`stat4_sample_blob/shape`、`subquery_coroutine_api/coroutine`、`subquery_materialization_api/strategy`、`truncate_optimization/eligibility`、`union_all_flatten_api/rule`、`vdbe_subprogram_api/frame`）** —— 校验 `RETURNING` 前/后快照、反向索引扫描、K 路排序器溢出与归并趟、`sqlite_stat1`/`sqlite_stat4` 行与样本 blob、协程让出/恢复平衡、子查询扁平化/物化/协程策略、`DELETE` 截断阻碍条件、`UNION ALL` 扁平化，以及 VDBE 子程序调用栈。
- **值、编码、构建器、SQL 函数与 URI 参数（`regexp_fn_api/hook`、`result_subtype_api/subtype`、`serial_type_api/kind`、`sqlite3_str_builder_api/builder`、`string_agg_fn/agg`、`text_to_int_strict_api/parse_`、`unixepoch_fn/fn_`、`uri_param_decode_api/decoder`、`utf8_validator/validator`、`value_frombind_api/probe`、`value_pointer_type_api/retrieve`）** —— 涵盖 `regexp(pattern, subject)` 查找、`'J'`/`'B'` 子类型与 `SUBTYPE_NOCHANGE`、记录序列化类型 `0..13+`、`sqlite3_str` UTF-8 与 `TOOBIG`（`18`）语义、`string_agg`、严格 `Int64` 与 URI 参数解码器、`unixepoch()`、RFC 3629 UTF-8 校验、`frombind` 审计标签，以及类型化 `value_pointer` 匹配。
- **C-API 配置、授权、快照、VFS 时钟/PRNG 与 zeroblob（`set_authorizer_codes/codes`、`shared_cache_api/state`、`snapshot_get_open_api/snap`、`soft_int_api/engine`、`sqlite_db_config_op/op`、`sqlite_version_fmt/version`、`vfs_xcurrenttime_api/clock`、`vfs_xrandomness_api/method`、`vfs_xsleep_api/request`、`zeroblob_fill_api/region`）** —— 固定 33 个授权器动作码、已废弃的共享缓存与软堆包装器、WAL 快照盐值比较、20 个 `SQLITE_DBCONFIG_*` 开关（`1000..1019`）、`3045002` 版本格式化、VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`，以及 `zeroblob` 物化区域。
- **虚拟表协议、文件控制操作码与 SHM 屏障（`vtab_constraint_ops/op`、`vtab_distinct_api/mode`、`vtab_in_first_next_api/iter`、`vtab_nochange_api/detect`、`vtab_overload_function_api/request`、`vtab_rename_api/outcome`、`vtab_savepoint_methods/methods`、`vtab_update_api/op`、`xfilecontrol_opcodes/op`、`xshm_barrier_doc/memory_order`）** —— 校验 16 个 `SQLITE_INDEX_CONSTRAINT_*` 操作码、`DISTINCT` 模式 `0..3`、流式 `vtab_in_first`/`_next`、`vtab_nochange` 跳过动作、`xFindFunction` 重载、`xRename`、`xSavepoint`/`xRelease`/`xRollbackTo`、`xUpdate` 分类、40 个 `SQLITE_FCNTL_*` 操作码，以及 `MoSeqCst` `xShmBarrier` 双重检查内存屏障。

## INSERT 的执行流程（自底向上） {#how-an-insert-flows-bottom-up}

为了明确“引擎实际上做了什么”：

1. **L7** 接收到 `db.execute("INSERT INTO t VALUES (1)")`。
   能力门控检查连接是否具备 `CmWrite` 或 `CmAdmin`。
2. **L6** 获取预处理语句缓存；若该 SQL 未命中缓存，则调用 **L5** 的 `compile(sql)`。
3. **L5.lexer** 将文本切分为词元 `INSERT`、`INTO`、`t`、`VALUES`、`(`、`1`、`)`。
4. **L5.parser** 将 `SqlStatement.SInsert(InsertStmt { … })` 组装到 AST 中。
5. **L5.resolver** 将 `t` 绑定到模式缓存中的表 ID，解析列类型，并对字面量 `1` 应用类型亲和性。
6. **L5.planner** 选择“rowid 路径”（单条字面量值插入无需索引）并生成小型计划。
7. **L5.codegen** 发射包含 `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` / `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)` 等操作码的 `VdbeProgram`。
8. **L6.bridge** 从连接中初始化游标；**L4.interpreter** 运行 `step()` 直至返回 `Done` 或 `ExecError`。
9. **L4.opcodes**（`Insert`）写入游标的行存储，或对于基于页的游标通过 `cursor_btree_bridge` 在物化叶页上调用 `op_insert`（如果叶页会溢出则返回错误而非分裂页）。
10. 持久化到磁盘时，脏页在提交时依次经过 **L1.page_cache**、**L1.pager**（WAL 帧或回滚日志）和 **L0.posix_vfs**（`pwrite` + `fsync`）。
11. **L4** 向 **L6** 返回 `Done`，后者将游标位置和待处理的行写入写回连接。
12. **L7** 将 `Done` 映射为 `Result.Ok(())`。

如果 L1..L4 任一层发生故障，错误会作为 `ExecError(code, msg)` 向上冒泡，由 L6 包装为 `StmtError`，再由 L7 作为 `SqliteApiDbError.DbStmtError(_)` 暴露给用户（如果错误码匹配已知类别，则映射为更具体的 L7 变体——`SqliteApiDbError.DbConstraint`、`SqliteApiDbError.DbBusy`、`SqliteApiDbError.DbReadonly`）。`core.database.sqlite.error` 中的适配层会将这些内部 L7 变体映射为 Spindle 通用的 `DbError.Adapter` 与 `DbError.QueryFailed` 变体。

### 加密密钥派生能力 {#encryption-kdf-capabilities}

`core.database.sqlite.native.encryption.kdf` 下的页级加密将**语义 KDF 能力**与归档完整性解耦：

| 算法 | 构造函数 | `capability()` | `derive(...)` 行为 |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | 复制长度匹配 `params.key_len()` 的调用方密钥 |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | 通过 RFC 8018 PBKDF2-HMAC-SHA256（`cost >= 1000`）派生密钥 |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | 校验参数边界并返回 `KdfError.KeUnsupported(...)`，绝不静默降级 |

向调用方提供 KDF 选项时，请在打开加密数据库前先查询 `supported_kdf_names()` 或 `kdf_capability_by_name(&name)`：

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

`core.database.sqlite.native.encryption` 下的同级模块涵盖页选择、密钥轮换与 AEAD 帧封装：

- **`encryption.policy`** — `EncryptionPolicy` 通过 `should_encrypt` 决定是加密每一页（`EpEncryptAll`）、仅加密页号 `>= 2` 的用户页同时保持第 1 页的 SQLite 文件头可读（`EpUserPagesOnly`），还是不加密任何页（`EpNone`）。
- **`encryption.key_ring`** — `KeyRing` 在密钥轮换过程中追踪当前活动密钥与历史密钥材料：`install` 会关闭上一个活动密钥的有效窗口并返回单调递增的 `key_id`，`lookup` 用于在轮换期间解析历史密钥以进行解密，而 `retire` 仅移除历史密钥，并拒绝退役当前活动密钥。
- **`encryption.cipher`** — `PageCipher` 的实现包括 `null_cipher()`（零字节开销直通）、`aes_gcm_cipher(key)`（AES-256-GCM）和 `chacha20_cipher(key)`（ChaCha20-Poly1305）；后两者均将页封装为 `nonce (12B) || ciphertext || tag (16B)`，在密钥错误或字节被篡改时报告 `CeAuthFailure`，在帧被截断时报告 `CeMalformedPage`。

## 分层测试策略 {#testing-strategy-per-layer}

| 层级 | 冒烟测试（类型检查通过） | 运行测试 | 属性测试 | 与 C-SQLite 的差分测试 |
|-------|-----------------------|-----------|----------------|--------------------------|
| L0 | ✓（每个 VFS 方法对应的目录） | ✓ `memdb_open_write_read.vr` | 已搭好脚手架，尚无测试框架驱动 | — |
| L1 | ✓ | ✓ `page_roundtrip.vr`（单页）；多页已降级为类型检查通过（受限于解释器性能） | 日志回放测试向量 | — |
| L2 | ✓（varint、亲和性、排序规则等） | ✓ `varint_roundtrip.vr`、`crc32_vectors.vr` | varint 往返 | 对照 C 的字节向量 |
| L3 | ✓ | — | 已搭好脚手架 | — |
| L4 | ✓（按操作码） | — | — | — |
| L5 | ✓（按 SQL 特性） | — | — | 对照 C-SQLite 的跨实现 SQL 差分测试夹具 |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### 对比观测结果 {#comparing-observed-results}

差分比较器接收两个 `RunResult` 值与一个比较模式。
精确行模式会保留行顺序。
行集等价模式允许重排，但要求每一行具有相同的重数（multiplicity）。
错误类比较模式要求两次执行报告相同的预期错误类别。

对于副作用比较，使用 `side_effect(changes, last_insert_rowid, pragmas_after)` 构建观测对象。
每个 `pragma_state(name, value)` 记录一项观测到的设置。
比较器同时检查两个计数器以及观测到的名称与值，包括重复观测。
即使观测数量保持不变，修改其中一项设置也会产生不匹配。

### 构建标准库 {#building-the-library}

标准库预编译器会检查选定的源码模块，并在严格的 VBC（Verum 字节码）策略下对方法体进行降级（lowering）。
库方法中未解析的引用必须在声明该调用的模块中修复。
语义检查失败将阻止标准库归档文件的发布。

## 另请参阅 {#see-also}

- [`core.database`](./database) —— Spindle 框架概览、能力级别、连接池与公共 SQLite API。
- [`core.database.postgres`](./database-postgres) —— 纯 Verum PostgreSQL 驱动。
- [`core.database.mysql`](./database-mysql) —— 纯 Verum MySQL 8 驱动。
- 目录命名护栏（catalogue-naming guardrail）—— 每次运行时遍历 `core/database/sqlite/native/` 的 CI 测试，防止在目录内部遮蔽标准库名称（`Result`、`Maybe`、`List`、`Map`、`Set`、`Bytes` 等）。
