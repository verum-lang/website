---
title: "Loom — Khám phá sâu kiến trúc engine SQLite"
description: "Kiến trúc theo từng tầng của core.database.sqlite.native — từ VFS đến API công khai, kèm phân rã theo mô-đun, luồng dữ liệu và các bất biến từng tầng."
status: partial
status_detail: "Vành 5 (domain). Các tầng L0 đến L7 của SQLite thuần Verum có độ bao phủ tuân thủ trên trình thông dịch xuyên suốt l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection}, và các hệ thống con alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state}, và window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; tính bền vững pager đa trang đầy đủ, phục hồi đĩa trực tiếp và xác thực vi phân SQL liên engine vẫn ở mức bán phần."
sidebar_position: 2
locale: "vi"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/vi/docs/stdlib/database-sqlite-architecture"
---

# Loom — Khám phá sâu kiến trúc engine SQLite {#loom-sqlite-engine-deep-dive}

Trang này bổ sung cho phần tổng quan cấp cao trong [`core.database`](./database)
bằng phân tích chi tiết từng tầng của mọi mô-đun nằm dưới
`core/database/sqlite/native/l*`. Hãy dùng trang này làm lộ trình đọc khi
bạn bắt đầu tìm hiểu chính bản thân engine (thay vì bề mặt danh mục đặc tả — catalogue).

Thiết kế được chia thành tám tầng, từ L0 đến L7, với hai quy tắc
nghiêm ngặt: mỗi tầng chỉ phụ thuộc vào các tầng bên dưới nó, và mỗi tầng
có duy nhất một ranh giới hướng lên trên ổn định. Các danh mục đặc tả nằm *song song*
với engine — chúng là các đặc tả định kiểu được tầng sở hữu tính năng
tương ứng tiêu thụ, không phải một phần của chuỗi lời gọi.

Bảng phân chia các tầng (được tóm tắt lại tại đây để bạn không cần tài liệu
tham khảo bên ngoài nào khác):

| Tầng | Trách nhiệm | Hợp đồng hướng lên tầng phía trên |
|------|-------------|-----------------------------------|
| L0 | VFS — mở tệp / pread / pwrite / fsync / khóa | I/O trang ở mức byte trên một tệp ảo |
| L1 | Pager — bộ đệm trang, chế độ nhật ký (rollback hoặc WAL), CRC | các handle `PageFrame` định kiểu kèm bảo đảm tổng kiểm (checksum) |
| L2 | Bộ mã hóa bản ghi — varint, bố cục cột, ái lực kiểu (type affinity) | bộ mã hóa tiêu đề `SerialType` + quy tắc ái lực/đối chiếu |
| L3 | B-tree — các trang chỉ mục, cân bằng, quét theo khoảng | `Btree` + `BtreeCursor` + các hàm trợ giúp bố cục ô/trang |
| L4 | VDBE — trình thông dịch mã byte, tệp thanh ghi | luồng `Opcode` (`VdbeProgram`) → luồng hàng |
| L5 | Trình biên dịch — SQL → chương trình VDBE | `VdbeProgram` từ `Text` SQL |
| L6 | Phiên (Session) — trạng thái đa câu lệnh, điểm lưu (savepoint), hook | góc nhìn `SqliteNativeConnection` theo phạm vi phiên |
| L7 | API công khai — `Database`, `PreparedStatement` | bề mặt mà mọi người dùng đều liên kết vào |

## Toàn cảnh kiến trúc {#bird-s-eye}

```text
                ┌──────────────────────────────┐
                │  L7  API công khai           │  Database, PreparedStatement
                │     (facade)                 │  open_*, query_*, transaction
                └──────────────┬───────────────┘
                               ▼
                ┌──────────────────────────────┐
                │  L6  Phiên (Session)         │  SqliteNativeConnection, SchemaCache,
                │     (trạng thái mỗi kết nối) │  cầu nối tới/từ con trỏ L4
                └──────────────┬───────────────┘
                               ▼
                ┌──────────────────────────────┐
                │  L5  Frontend SQL            │  lexer→parser→AST→resolver
                │     (văn bản → mã byte)      │  →planner→codegen
                └──────────────┬───────────────┘
                               ▼
                ┌──────────────────────────────┐
                │  L4  VDBE                    │  VdbeProgram, Register,
                │     (máy ảo mã byte)         │  bảng Cursor
                └──────────────┬───────────────┘
                               ▼
                ┌──────────────────────────────┐
                │  L3  B-tree                  │  Cursor, Page, Balance,
                │     (các trang khóa-giá trị) │  Chuỗi tràn (Overflow chain)
                └──────────────┬───────────────┘
                               ▼
                ┌──────────────────────────────┐
                │  L2  Record                  │  Varint, ái lực kiểu,
                │     (bộ mã hóa hàng)         │  đối chiếu (collation), chế độ strict
                └──────────────┬───────────────┘
                               ▼
                ┌──────────────────────────────┐
                │  L1  Pager                   │  Actor, bộ đệm trang,
                │     (các trang bền vững)     │  nhật ký WAL + rollback
                └──────────────┬───────────────┘
                               ▼
                ┌──────────────────────────────┐
                │  L0  VFS                     │  VfsProtocol, MemDb,
                │     (byte thô)               │  Posix, Mock, locking, shm
                └──────────────────────────────┘
```

Đọc từ trên xuống để nắm «bề mặt công khai là gì», đọc từ dưới lên để hiểu
«một lệnh INSERT thực sự làm những gì». Phần còn lại của tài liệu này đi qua
các tầng từ dưới lên bởi đó là thứ tự mà các bảo đảm được kết hợp với nhau.

## Khởi động nhanh {#quick-start}

Thử trực tiếp VFS trong bộ nhớ ở tầng L0 (`memdb_vfs`) cùng với mã hóa varint ở tầng L2 (`varint`) và suy luận ái lực kiểu theo SQLite §3.1 (`affinity`):

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: mã hóa một varint rowid 64-bit và suy luận ái lực cột SQLite.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: ghi varint đã mã hóa vào một tệp VFS trong bộ nhớ rồi đọc lại.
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

## L0 — hệ thống tệp ảo {#l0-virtual-filesystem}

**Trách nhiệm.** Ẩn hệ điều hành đằng sau một giao thức lưu trữ byte
bền vững tối thiểu. Mọi thành phần phía trên L0 chỉ giao tiếp với
`VfsProtocol`. Tầng này KHÔNG biết gì về trang, giao dịch,
hay SQL — chỉ có tệp và byte.

**Các mô-đun trong `core/database/sqlite/native/l0_vfs/`**

| Tệp | Mục đích |
|-----|----------|
| `vfs_protocol.vr` | Định nghĩa giao thức `VfsProtocol` (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) cùng trường bit `OpenFlags`, enum `AccessKind`, `VfsError` |
| `file_vfs.vr` | Bản triển khai VFS đồng bộ dựa trên tệp dùng chung làm nền cho các bộ điều hợp nền tảng |
| `posix_vfs.vr` | Backend Linux và macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); tái xuất `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` trên `core.sys.common` và các mô-đun syscall/`libSystem` theo nền tảng |
| `win32_vfs.vr` | Backend Windows (`@cfg(target_os = "windows")`); tái xuất `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Hiện thực thuần RAM cho cơ sở dữ liệu `:memory:` và các lần chạy DST. Kho lưu trữ khối căn chỉnh theo trang; tất định |
| `mock_vfs.vr` | Backend chèn lỗi (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — dùng cho kiểm thử mô phỏng tất định |
| `locking.vr` | Máy trạng thái khóa mức tệp năm trạng thái của SQLite (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) cùng các độ lệch byte quen thuộc `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Các phân đoạn WAL-index cục bộ theo tiến trình kèm ánh xạ vùng và khóa tư vấn |
| `clock.vr` | Các bề mặt `xCurrentTime` / `xCurrentTimeInt64`; xem danh mục `vfs_xcurrenttime_api` |
| `registry.vr` | Sổ đăng ký VFS theo tên (`sqlite3_vfs_register`); phân giải chuỗi VFS tại thời điểm mở |
| `mod.vr` | Các tái xuất công khai |

`ShmSegment.map(index, size, extend)` trả về một lát cắt có thể thay đổi (mutable slice) của một vùng 32 KiB. Một vùng mới được điền đầy bằng số không. Khi lát cắt ra khỏi phạm vi, việc ánh xạ lại cùng chỉ mục đó sẽ cho thấy các byte đã được ghi thông qua nó. Một chỉ mục bị thiếu với `extend=false` trả về `NotFound`. Cả hai hiện thực phân đoạn đều giữ các vùng của chúng trong bộ nhớ tiến trình. `MappedFileShm` cũng ghi lại đường dẫn VFS.

**Ranh giới hướng lên.** `SqliteFile` (một handle tệp đã mở) cùng với thực thể
`VfsProtocol`. L1 thu nhận cả hai tại thời điểm mở kết nối và giữ chúng
trong suốt vòng đời của kết nối.

**Các bất biến.**
- Một handle tệp không bao giờ sống lâu hơn thực thể VFS của nó.
- Các bước chuyển đổi khóa tuân theo chuỗi tuyến tính trong `locking.vr`;
  các bước nhảy không hợp lệ (ví dụ `SHARED → EXCLUSIVE` trực tiếp) trả về
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` phải tạo ra các byte không tất định cho mục đích sản xuất;
  danh mục `vfs_xrandomness_api` phân loại các nguồn theo chất lượng để
  `PosixVfs` dùng cho sản xuất từ chối nguồn entropy giả lập hoặc chất lượng thấp.

**Các kiểm tra smoke lúc chạy.**
- `memdb_open_write_read` — mở tệp trong bộ nhớ, ghi 128 byte tại offset 0 và offset 4096,
  đọc lại cả hai khớp từng byte rồi đóng tệp.

## L1 — pager (actor) {#l1-pager-actor}

**Trách nhiệm.** Biến lưu trữ byte thô thành các *trang* giao dịch
bền vững. Sở hữu bộ đệm trang, nhật ký WAL hoặc rollback, và vòng lặp
checkpoint. Mọi thành phần phía trên L1 chỉ nhìn thấy trang — không bao giờ thấy byte.

**Các mô-đun trong `core/database/sqlite/native/l1_pager/`**

| Tệp | Mục đích |
|-----|----------|
| `pager.vr` | Bề mặt công khai — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | Pager chạy như một actor được giám sát. Các luồng đọc đồng thời chia sẻ một ảnh chụp nhanh (snapshot); các thao tác ghi được tuần tự hóa qua hộp thư (mailbox) |
| `page_cache.vr` | Bộ đệm LRU chứa các bộ đệm trang sở hữu riêng. Dấu thế hệ (generation stamp) làm mất hiệu lực các mục cũ. Các trang được ghim (pinned) và các trang bẩn (dirty) hiện tại vẫn lưu trú cho đến khi có thể được giải phóng. |
| `db_header.vr` | Phần đầu tệp cơ sở dữ liệu SQLite dài 100 byte (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` tại offset 68, `user_version` tại offset 60, v.v.). Các offset gắn chặt với các danh mục `application_id_pragma` và `user_version_pragma` |
| `recovery.vr` | Phát hiện hot-journal và rollback khi mở kết nối. Xem danh mục `hot_journal_detector` |
| `checkpointer.vr` | Vòng lặp checkpoint ở chế độ WAL. Chạy như một actor anh em với cơ chế điều áp (backpressure) thông qua độ sâu hộp thư |
| `savepoint.vr` | Ghi sổ SAVEPOINT / RELEASE / ROLLBACK TO bên trong pager |
| `snapshot.vr` | Hiện thực sqlite3_snapshot_get / _open; nối vào `snapshot_get_open_api` |
| `wal_index.vr` | Các phân đoạn băm WAL-index `.shm` trong bộ nhớ, phần đầu bản sao kép, dấu trình đọc và theo dõi điền bù (backfill) có giới hạn |
| `wal_page_arena.vr` | Arena `PageSlab` gắn thẻ thế hệ và `PageHandleMap` cho các bộ đệm trang WAL |
| `wal_reader.vr` | Tra cứu khung WAL giới hạn theo ảnh chụp nhanh và xác minh tổng kiểm |
| `wal_state.vr` | Các chuyển đổi trạng thái số lượng khung, salt và điền bù (backfill) của WAL |
| `wal_writer.vr` | Nối thêm khung WAL, công bố commit vào `WalIndex`, đặt lại kèm xoay salt và cắt cụt (truncation) |
| `wal_pager.vr` | Pager nền tảng WAL kết hợp bộ đệm đọc-dữ-liệu-vừa-ghi (read-your-writes), ảnh chụp nhanh trình đọc đóng băng và xả theo `CheckpointMode` xuống pager cơ sở |
| `wal_actor_bridge.vr` | Cầu nối thông điệp `WalPagerActor` (`wal_pager_apply`, `wal_pager_apply_batch`) phơi bày `WalPager` dưới giao thức pager actor |
| `dst_wrapped_pager.vr` | Bộ tiêm lỗi điều khiển theo lịch `DstWrappedPager` (`FaultDiskFull`, `FaultPowerLoss` đầu cuối) và hook mở lại sau sự cố |
| `vfs_injection.vr` | Bộ khởi tạo `VfsInjection` (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) để chọn VFS nền tảng tại thời điểm mở pager |
| `journal/wal.vr` | Tổng kiểm (checksum) và định dạng truyền dẫn của WAL. Một phần đầu tệp 32 byte đứng trước các khung (frame), mỗi khung gồm phần đầu 24 byte và một trang dữ liệu. |
| `journal/rollback.vr` | Bố cục nhật ký rollback — được mã hóa theo `journal_header_api` |
| `mod.vr` | Các tái xuất công khai |

Các bộ mã hóa trang trong `native.encryption.cipher` sử dụng khóa 32 byte.
AES-256-GCM và ChaCha20-Poly1305 mã hóa một nonce 12 byte, các byte trang
đã mã hóa và một thẻ xác thực 16 byte. Quá trình giải mã trả về `CeAuthFailure`
khi sai khóa hoặc thẻ bị thay đổi, và `CeMalformedPage` khi một khung quá
ngắn để chứa nonce và thẻ. Quá trình mã hóa suy dẫn nonce từ số hiệu
trang. Việc ghi đè lại cùng một trang dưới cùng một khóa sẽ tái sử dụng nonce đó,
do đó các hàm khởi tạo này yêu cầu một khóa mới cho thao tác ghi lại như vậy.

**Truy cập trang.** `pager_read` trả về một `PageFrame` sở hữu riêng. Dùng `page_number()`,
`bytes()` và `is_dirty()` để kiểm tra một khung. Để thay thế một trang, truyền
`PageFrame.new(number, data)` cho `pager_write`. Các thao tác ghi đi xuống tệp
cơ sở dữ liệu trong quá trình `pager_flush` hoặc `pager_commit`.

**Các bất biến.**
- Một khung trả về từ thao tác đọc sở hữu riêng ảnh trang của nó. Các lần thay thế
  bộ đệm và checkpoint về sau vẫn giữ nguyên các byte trong khung đó.
- Số magic của WAL chọn thứ tự từ đầu vào little-endian hoặc big-endian cho hai
  tổng cuộn 32 bit. Quá trình phục hồi kiểm tra 24 byte đầu tiên của phần đầu tệp, sau đó là
  tám byte đầu tiên của mỗi phần đầu khung và nội dung trang của nó. Một trình ghi được mở lại
  tiếp tục từ lần commit đã xác minh cuối cùng. [Định dạng tệp WAL của SQLite](https://www.sqlite.org/fileformat2.html#walformat)
- Phát hiện hot-journal chạy trước lần đọc đầu tiên trong mỗi lần mở.

**Các danh mục ghim hành vi.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — bộ mã hóa bản ghi {#l2-record-codec}

**Trách nhiệm.** Mã hóa/giải mã định dạng bản ghi hàng của SQLite. Đọc một
chuỗi byte và tạo ra danh sách các giá trị thanh ghi định kiểu; ghi ngược
chúng trở lại.

**Các mô-đun trong `core/database/sqlite/native/l2_record/`**

| Tệp | Mục đích |
|-----|----------|
| `record.vr` | Trình phân tích/xây dựng phần đầu bản ghi; các mã kiểu có tiền tố varint theo sau là các byte dữ liệu thô |
| `varint.vr` | Bộ mã hóa varint của SQLite (1..9 byte; bit cao biểu thị tiếp nối). Đã kiểm thử khứ hồi đối chiếu với các vector C-SQLite trong `varint_roundtrip.vr` |
| `affinity.vr` | Bộ phân loại ái lực kiểu (TEXT / NUMERIC / INTEGER / REAL / BLOB); phản chiếu danh mục `affinity_matrix_api` |
| `type_coercion.vr` | Chuyển đổi ngầm định theo ái lực (TEXT→NUMERIC cho số học; INTEGER→TEXT cho phép nối); bộ phân loại 7 nhánh |
| `collation.vr` | Struct bản ghi `Collation` (`CollationKind`, `UserCollationFn`, `CollationRegistry`); đi kèm sẵn BINARY, NOCASE, RTRIM trong cây mã nguồn |
| `strict.vr` | Thực thi kiểu cột cho bảng STRICT; từ chối các giá trị không khớp với kiểu đã khai báo |
| `mod.vr` | Các tái xuất công khai |

**Ranh giới hướng lên.** `SerialType`, `RecordError`, `encode_record_header`
và `decode_record_header` (cùng các bộ phân loại varint, ái lực, đối chiếu và
kiểu strict) — L3 và L4 lưu trữ và giải mã phần tải bản ghi bên trong các ô
của b-tree.

**Các bất biến.**
- Khứ hồi: `decode_record_header(encode_record_header(ts))` khôi phục lại `ts`
  cho mọi `List<SerialType>` hợp lệ (được bao phủ bởi bộ kiểm thử thuộc tính L2 record).
- Varint không bao giờ tạo ra bản mã dài hơn 9 byte; không bao giờ
  ngắn hơn dạng tối thiểu chuẩn tắc.
- Chế độ Strict từ chối một giá trị khi và chỉ khi phép ép kiểu ái lực
  lẽ ra đã làm thay đổi giá trị đó.

**Các danh mục ghim hành vi.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-tree {#l3-b-tree}

**Trách nhiệm.** Sắp xếp các trang thành các cấu trúc có khóa được sắp thứ tự.
Sở hữu các con trỏ thực hiện quét xuôi / quét ngược / tìm kiếm theo khóa, cộng với
thuật toán cân bằng thực hiện tách và gộp trang khi chèn/xóa.

Các mô-đun tiêu biểu trong `core/database/sqlite/native/l3_btree/`

| Tệp | Mục đích |
|-----|----------|
| `comparator.vr` | So sánh các rowid 64 bit có dấu và xác định vị trí một khóa hoặc vị trí chèn của nó trên một trang |
| `btree.vr` | Bề mặt `Btree` phi tổng quát công khai — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Các thao tác cấp cao `btree_seek`, `btree_insert_at_cursor` và `btree_delete_at_cursor` trên các trang `PageStore` đã hiện thực hóa |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (cầu nối đọc/ghi hàng `op_insert`/`op_delete`/`op_column`/`op_rowid` nằm trong `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Duyệt từ gốc xuống lá, tìm kiếm ô nhị phân và điều hướng cây trang tiến/lùi |
| `page_layout.vr` | Định dạng trang gồm 4 loại ô: leaf-table (0x0D), interior-table (0x05), leaf-index (0x0A), interior-index (0x02) |
| `balance.vr` | Bộ cân bằng 3 chiến lược (Quick / Deeper / Nonroot) theo `btree_balance_strategy` |
| `overflow.vr` | Chuỗi tràn (overflow chain) phần tải ô. Các ngưỡng cục bộ min/max khớp với công thức trong đặc tả |
| `record_compare.vr` | Bộ so sánh bản ghi Binary, NOCASE, RTRIM và DESC tuân theo thứ tự lớp lưu trữ của SQLite |
| `integrity.vr` | Kiểm tra cấu trúc trên một trang B-tree và một kiểm tra riêng cho chuỗi danh sách trống (free-list) |
| `mod.vr` | Các tái xuất công khai |

`check_page(page_no, page_bytes, page_start)` báo cáo số hiệu trang đối với phần đầu hoặc mảng con trỏ bị cắt cụt, độ lệch phần đầu không hợp lệ, hoặc con trỏ ô nằm ngoài vùng nội dung đã khai báo. Một loại trang không xác định vẫn giữ nguyên byte thô của nó. Mảng con trỏ được sắp theo thứ tự khóa, nên các độ lệch vật lý của nó có thể tăng hoặc giảm. `check_tree` kiểm tra trang gốc được cung cấp. `check_freelist` đi theo chuỗi thân (trunk chain) của danh sách trống và so sánh số đếm của nó với độ dài đã khai báo.

**Ranh giới hướng lên.** `BtreeCursor` — một vị trí có trạng thái bên trong b-tree;
mờ đục đối với VDBE ngoại trừ thông qua các hàm trợ giúp con trỏ và cầu nối L4.

`binary_search_cells` nhận số lượng ô của một trang đã sắp xếp, một khóa đích và một
hàm gọi lại đọc khóa ô tại một chỉ mục. Khi khớp (hit), nó trả về chỉ mục đó
với `Equal`. Khi trượt (miss), nó trả về ô lớn hơn đầu tiên với `Greater`, hoặc
tổng số ô với `Less` nếu con trỏ thuộc về vị trí sau phần cuối. Một trang trống
trả về chỉ mục không với `Less`.

`materialize_page(bytes, db_header_offset, budget)` đọc các ô trên một
trang B-tree. Hãy tạo `budget` bằng `compute_local_payload_budget(page_size,
reserved)` sử dụng các giá trị từ phần đầu cơ sở dữ liệu. Dùng offset 100 cho trang một và 0
cho các trang khác. Bộ mã hóa kiểm tra hình học được cung cấp và giữ lại các byte
dành riêng (reserved bytes) ở cuối mỗi trang vật lý.

`op_column` đọc bản ghi bảng hoặc chỉ mục được chọn thông qua kho lưu trữ trang
của con trỏ. Nó đi theo các trang tràn, tôn trọng các byte đuôi dành riêng và
giải mã văn bản bằng bảng mã UTF-8, UTF-16LE hoặc UTF-16BE của phần đầu cơ sở dữ liệu.
Một giá trị SQL `NULL` được lưu trữ vẫn là null ở mọi cột. Dùng `op_rowid` để đọc
định danh hàng có dấu của một ô bảng. Các trang bị thiếu, bản ghi sai định dạng và
vị trí con trỏ không hợp lệ sẽ trả về lỗi con trỏ.

`serialize_page` đóng gói lại một trang đã hiện thực hóa theo kích thước trang gốc của nó. Với một
ô có phần tải tràn, ô đã hiện thực hóa chứa các byte được lưu trên
trang đó và con trỏ bốn byte tới trang tràn đầu tiên. Việc đọc phần còn lại
của bản ghi đòi hỏi phải đi theo chuỗi tràn. Việc lựa chọn độ dài phần tải
cục bộ phụ thuộc vào cả loại trang B-tree lẫn kích thước trang khả dụng.
[Định dạng trang B-tree của SQLite](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Một trang gốc giữ nguyên số hiệu trang hiện tại của nó khi chiều cao thay đổi.
`apply_balance_decision` di chuyển nội dung B-tree vào một trang con được cấp phát
khi cây phát triển. Hãy cung cấp bộ đệm trang đích khi cơ sở dữ liệu sử dụng
vùng dành riêng. Khi thu hẹp, thao tác đi theo nút con duy nhất của gốc.
Nếu nội dung của nó vừa với trang gốc, kết quả sẽ chứa trang gốc thay thế
và số hiệu trang con cần thu hồi. Nếu không vừa, kết quả không chứa
thay đổi trang nào. Các thao tác ghi và thu hồi trả về phải được áp dụng
cùng nhau trong một giao dịch pager. Phần đầu cơ sở dữ liệu trên trang một và các phần đuôi trang hiện có
vẫn ở nguyên vị trí vật lý của chúng. Một phần mở rộng VFS duy trì tổng kiểm
hoặc các phần đuôi được xác thực sẽ chịu trách nhiệm về mọi thay đổi mà các phần đuôi đó yêu cầu.

Các thao tác con trỏ VDBE `op_insert` và `op_delete` ghi các ô đã mã hóa
của một trang lá đã hiện thực hóa. Thao tác chèn đòi hỏi một ô hoàn chỉnh theo định dạng
trên trang của SQLite. Trước khi thay thế trang, trình ghi kiểm tra hình học của nó,
vị trí con trỏ và dung lượng cho kết quả. Trang một giữ lại phần đầu cơ sở dữ liệu của nó
và mọi trang đều giữ lại phần đuôi dành riêng. Một thao tác cần tách trang,
cần trang anh em, cần cập nhật khóa phân cách cha hoặc thay đổi chuỗi tràn sẽ trả về lỗi và
giữ nguyên trang đã lưu.

Thiết kế B-tree có các bất biến sau.
- Độ sâu B-tree không bao giờ vượt quá `log_minfanout(table_size)`.
- Sau `balance()`, mọi trang lá đều có mức lấp đầy ≥ min-local hoặc là trang gốc.
- Các chuỗi tràn không có chu trình (được kiểm tra bởi `l3_btree/overflow.vr`).
- Thứ tự ô là toàn phần: `key(cell[i]) < key(cell[i+1])` theo bộ đối chiếu
  của trang.

**Các danh mục ghim hành vi.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Trách nhiệm.** Chạy các chương trình mã byte do L5 phát ra. Đây là một
máy ảo thanh ghi SSA; `core/database/sqlite/native/l4_vdbe/opcode.vr`
định nghĩa tập lệnh của nó.

**Các mô-đun trong `core/database/sqlite/native/l4_vdbe/`**

| Tệp | Mục đích |
|-----|----------|
| `program.vr` | Vùng chứa `VdbeProgram` đã biên dịch — mảng các opcode, nhóm hằng số, ánh xạ tham số, bộ mô tả con trỏ |
| `opcode.vr` | Enum `Opcode`. Mỗi biến thể mang toán hạng thanh ghi/đích nhảy được mã hóa nội tuyến |
| `register.vr` | Kiểu giá trị `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | Bảng con trỏ theo từng câu lệnh — N khe được đánh chỉ mục bởi `cur_idx`; nối tới các con trỏ L3 thông qua `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Các thao tác con trỏ VDBE nền tảng trang (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) trên `PageStore` của L3 |
| `cursor_btree_dispatch.vr` | Bộ điều phối con trỏ hai backend (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) định tuyến `CskBtree` tới `PageStore` và `CskEphemeral` tới kho lưu trữ hàng |
| `interpreter.vr` | Vòng lặp tìm nạp-giải mã-thực thi theo từng bước. `step(&mut VdbeState) → StepResult` trả về `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Tối ưu hóa lỗ nhòm (peephole) ở mức mã byte; hiện đang bất hoạt |
| `mod.vr` | Các tái xuất công khai |

`ABS` bảo toàn lớp lưu trữ của các đối số số nguyên và số thực. Đối với văn bản và
blob, nó đọc một tiền tố thập phân và trả về số thực. Một đối số không có
tiền tố số cho kết quả `0.0`. SQL NULL tạo ra NULL. Độ lớn của
`-9223372036854775808` vượt quá phạm vi số nguyên có dấu, nên câu lệnh
báo cáo `integer overflow`.

Các dạng vô hướng của `min` và `max` trả về NULL nếu bất kỳ đối số nào là NULL.
Chúng so sánh số, văn bản và blob theo thứ tự lớp lưu trữ của SQLite. Các phép so sánh
số nguyên và số thực giữ nguyên toàn bộ 64 bit số nguyên. Khi các giá trị so sánh bằng nhau,
`min` lấy đối số cuối cùng và `max` lấy đối số đầu tiên. Ví dụ,
`min(7, 7.0)` trả về một số thực và `max(7, 7.0)` trả về một số nguyên.

Các hàm vô hướng trong `builtins.string_fns` bảo toàn toàn bộ phạm vi 64 bit có dấu.
Đối với một thanh ghi số nguyên chứa `-9223372036854775808`,
`sql_quote` trả về văn bản thập phân và `length` trả về 20, bao gồm cả
dấu trừ. Trong `builtins.datetime_fns`, `date_fn` hiển thị năm trước
năm không là `-0001`. Định dạng `%Y` trong `strftime` tính cả dấu trong
độ rộng bốn ký tự của nó và hiển thị năm đó là `-001`. Cả `%s` và
`unixepoch` đều cho `-1` đối với `1969-12-31 23:59:59.750`.

Mô-đun độc lập `ssa.builder` xây dựng một đồ thị luồng điều khiển từ các lệnh
được định kiểu. ID giá trị 0 được dành riêng, và giá trị mới đầu tiên có ID
là một. Một giá trị bộc lộ ID và loại được khai báo của nó thông qua `id()` và `kind()`.
`SsaProgram.value_count()` trả về ID giá trị tiếp theo. Một khối chấp nhận các lệnh
phi ở điểm vào, các lệnh thông thường trong phần thân và một lệnh kết thúc (terminator),
nên một khối rỗng đóng góp một lệnh vào `total_instr_count()`.

`Cfg.try_get_mut(id)` trả về `None` cho một khối nằm ngoài đồ thị.
`get(&id)` và `get_mut(&id)` yêu cầu một khối phải tồn tại. Việc hoàn tất một trình xây dựng
sẽ kiểm tra từng khối kế nhiệm và tính toán các danh sách khối tiền nhiệm. Đọc chúng thông qua
`prog.graph().get(&id).predecessor_count()` và `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` đọc các lệnh kết thúc hiện tại và
đi theo các cạnh kế nhiệm từ điểm vào. Một khối có thể vươn tới được tự chi phối chính nó.
`immediate_dominator(&id)` trả về `None` cho điểm vào, một khối không thể vươn tới
hoặc một ID không xác định. Một khối xuất hiện trong `frontier_of(&id)` khi `id` chi phối
một trong các khối tiền nhiệm có thể vươn tới của nó và không chi phối chặt bản thân
khối đó. Một cạnh ngược (backedge) có thể đưa phần đầu vòng lặp vào chính biên chi phối của nó. Các khối
không thể vươn tới và các ID không xác định có biên trống và không chi phối khối nào.

Trình tối ưu hóa SSA độc lập, `ssa.optimizer.optimize_ssa(&mut prog)`, lặp lại
việc loại bỏ mã chết và luồn nhảy (jump threading) cho đến khi cả hai lượt đều báo cáo không có chỉnh sửa nào.
Các giá trị được dùng bởi các hàng kết quả, hàm gọi lại, điều kiện rẽ nhánh và địa chỉ trả về
sẽ giữ cho các định nghĩa bắc cầu của chúng còn sống, bao gồm cả các đầu vào phi mang qua vòng lặp.

Luồn nhảy gập một điều kiện số nguyên về nhánh sai đối với giá trị không và nhánh
đúng đối với bất kỳ giá trị nào khác. Một điều kiện null đi theo nhánh sai. Việc loại bỏ
một cạnh cũng xóa đầu vào của nó khỏi mỗi lệnh phi trong khối đích. Khi
cả hai nhánh cùng trỏ tới một khối, đầu vào dùng chung được giữ lại. Việc luồn một chuỗi
nhảy rỗng bảo toàn khối tiền nhiệm cung cấp mỗi giá trị phi.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` gán thanh ghi cho các định nghĩa
SSA và phát ra các đích rõ ràng cho cả hai nhánh của một phép rẽ nhánh. Các đầu vào phi
được sao chép cùng nhau khi cạnh đi vào của chúng chạy, bao gồm cả các cạnh ngược
hoán đổi hai giá trị. Một toán hạng không xác định hoặc một đầu vào phi bị thiếu
sẽ hủy bỏ quá trình hạ bậc (lowering). Bộ chuyển đổi cũng từ chối các lệnh mà nó không thể thực thi,
bao gồm các lối thoát phụ của con trỏ, các phép toán tổng hợp và các lệnh trả về từ chương trình con.

**Ranh giới hướng lên.** `VdbeState` (bộ đếm chương trình + tệp thanh ghi +
bảng con trỏ) cùng trình điều khiển `step()`. L6 gọi `step()` và nhận được
`Row(reg_start, n_cols)` cho mỗi hàng kết quả.

**Cấu trúc StepResult** (được phản chiếu trong danh mục `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // Đã đạt tới OP_Halt(0)
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // ranh giới coroutine; bên gọi tiếp tục đi vào lại
    | ExecError(code: Int, msg: Text);
```

**Các bất biến.**
- Trình thông dịch không bao giờ panic trên một chương trình sai định dạng — các tham chiếu
  thanh ghi không hợp lệ / các bước nhảy ngoài phạm vi trả về `ExecError`.
- Lệnh dừng kèm lỗi luôn thực hiện rollback giao dịch đang hoạt động (bất biến
  này nằm trong giao thức actor của L1).

**Các danh mục ghim hành vi.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — Frontend SQL {#l5-sql-frontend}

**Trách nhiệm.** Biến văn bản SQL thành một chương trình VDBE. Đường ống
sáu lượt cổ điển: **lexer → parser → AST → resolver → planner →
codegen**.

**Các mô-đun trong `core/database/sqlite/native/l5_sql/`**

| Tệp | Mục đích |
|-----|----------|
| `lexer.vr` | Bộ tách token DFA viết tay; tạo ra `Token` kèm span; hiểu từ khóa, định danh, hằng số học, chuỗi nháy đơn, định danh nháy kép, dấu ngoặc vuông, tham số (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | Toàn bộ AST: `SqlStatement` (23 biến thể: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / v.v.), `Expr` (19 biến thể), `JoinClause` |
| `parser/stmt.vr` | Điều phối câu lệnh cấp cao nhất |
| `parser/ddl.vr` | CREATE / DROP / ALTER (bảng, chỉ mục, view, trigger) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, câu lệnh ghép) |
| `parser/expr.vr` | Bộ phân tích cú pháp Pratt cho biểu thức; bảng độ ưu tiên phản chiếu `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Con trỏ token nhìn trước (lookahead) |
| `resolver.vr` | Phân giải tên: tham chiếu cột, bí danh bảng, tra cứu lược đồ; tạo ra AST đã phân giải đầy đủ kèm ái lực và kiểu cột |
| `planner.vr` | Bộ lập kế hoạch dựa trên chi phí. Chọn dùng chỉ mục hay quét tuần tự, thứ tự nối, chiến lược hiện thực hóa. Phản chiếu các danh mục `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Bộ phân tích thuần từ vị từ sang `AccessPlan` (`plan_access`, `full_scan_plan`, `RangeOp`) lựa chọn tra cứu rowid, định vị chỉ mục (index seek), quét dải, quét phủ (covering scan) hoặc quét toàn bảng cùng các vị từ phần dư được tái tổ hợp |
| `plan_passes.vr` | Các phép viết lại `PlanNode` tích hợp sẵn (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) và trình chạy đường ống điểm bất động |
| `cost_annotated.vr` | Các trình bao bọc kế hoạch chú thích chi phí gắn độ chọn lọc và ước lượng số hàng vào các cây `PlanNode` |
| `codegen.vr` | Bộ phát mã. Duyệt AST đã phân giải và phát ra các opcode với các đích nhảy có thể tái định vị |
| `compile.vr` | Trình điều phối đường ống cấp cao nhất — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Các tái xuất công khai |

`run_plan_passes(plan, standard_pipeline(), max_iter)` chạy bốn phép viết lại
tích hợp sẵn trên một `PlanNode` sở hữu riêng. Nó trả về kế hoạch kết quả và một
`PlanPassReport`. Báo cáo đếm số lượt quét đã hoàn thành (`iterations`), số lần gọi
từng lượt riêng lẻ (`passes_run`) và tổng số chỉnh sửa được báo cáo (`total_edits`). Một lượt quét không có
chỉnh sửa nào sẽ kết thúc lần chạy. Giới hạn mặc định là tám lượt quét khi `max_iter`
bằng không hoặc âm. Ví dụ, hai nút `DISTINCT` liền kề có cùng độ rộng hàng
sẽ gộp thành một. Một `LIMIT` phía trên `DISTINCT` vẫn giữ nguyên vị trí phía trên nó, bảo toàn
những hàng nào đủ điều kiện trước khi giới hạn được áp dụng.

`standard_pipeline()` trả về một `List<PlanPass>`. Các biến thể `PlanPass`
định danh từng phép viết lại tích hợp sẵn, và `PlanPass.Custom` chấp nhận một hàm đồng bộ
`PlanPassFn`. Hai hiện thực chuẩn của `PlanPassSequence`
chấp nhận một `List<PlanPass>` hoặc một `List<PlanPassFn>`. Mỗi lượt tiêu thụ
`PlanNode` hiện tại và trả về kế hoạch tiếp theo kèm số lượng chỉnh sửa của nó.

Đối với một danh sách hàm, hãy gán cho hàm gọi lại kiểu `PlanPassFn` của nó trước khi
khởi tạo danh sách. Lượt này báo cáo bảy chỉnh sửa trong mỗi lần gọi, vì vậy giới hạn
hai lượt quét cho ra mười bốn chỉnh sửa được báo cáo.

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

Khi khớp `Expr.ELit(SqlLiteral.LInt(value))` thông qua một tham chiếu dùng chung,
`value` tham chiếu tới phần tải số nguyên. Hãy dùng `*value` để đọc nó. Ví dụ,
một kế hoạch với các hàng `3` và `8` giữ lại `8` ở hàng thứ hai sau khi loại bỏ
`DISTINCT` dư thừa. Trên macOS bản địa, việc dùng trực tiếp tham chiếu trong
các phép toán số học như `value + 0` có thể tạo ra kết quả không chính xác.

API `planner_cost` tiếp nhận các quan sát cho từng cột riêng lẻ. Tạo
một `TableStats` bằng `table_stats_default(table_name, row_count)`, sau đó gọi
`record_column_distribution(column_name, distinct, null_rows)`. Cả hai số đếm
đều phải không âm. Số lượng NULL có thể đạt tới tổng số hàng của bảng, và số lượng
giá trị phân biệt có thể đạt tới số hàng khác NULL. Các số đếm không hợp lệ trả về
`false` và giữ nguyên các phép đo trước đó. Ước lượng đẳng thức sử dụng nghịch đảo
của một số đếm phân biệt dương. Một số đếm phân biệt bị thiếu hoặc bằng không
sử dụng ước lượng mặc định là 0.1. Các mô-đun anh em dưới `planner_cost` cung
cấp các bộ ước lượng chi phí `AccessMethod` (`cost`: quét toàn bảng, tra cứu
rowid, định vị chỉ mục, quét dải chỉ mục, chỉ mục phủ), các tổ hợp tử độ chọn
lọc vị từ (`selectivity`: `estimate`, `and_select`, `or_select`, `not_select`,
`estimate_conjunction`), các bộ sắp xếp thứ tự nối tham lam và quy hoạch động
cho N nhỏ (`join_order`: `greedy`, `dp_choose`), cùng các cây kế hoạch truy vấn
có cấu trúc (`explain`: `ExplainBuilder`). Trình biên dịch SQL hiện tại tạo một
danh mục thống kê trống cho mỗi lần biên dịch.

Đối với các mẫu STAT4 đã sắp xếp, `Stat4Histogram.estimate_lt(key)` trả về số lượng
hàng được ghi nhận nằm chặt bên dưới một khóa mẫu chính xác. Giữa hai
mẫu, nó sử dụng số lượng hàng nhỏ hơn hoặc bằng mẫu trước đó.
`estimate_range(lo, hi)` bao gồm cận dưới và loại trừ cận trên.

Trên một bảng rowid, phép bằng trên một `rowid`, `_rowid_`, hoặc `oid` không bị che khuất
có thể sử dụng tra cứu theo rowid. Một cột `INTEGER PRIMARY KEY` đơn lẻ cũng làm bí danh
cho rowid. SQLite khớp các định danh này bất kể chữ hoa chữ thường ASCII.
Khi một chỉ mục cung cấp một phần của điều kiện `WHERE`, bộ lập kế hoạch truy cập giữ
các biểu thức SQL còn lại theo thứ tự trong mã nguồn, bao gồm các toán tử,
tên cột đủ định danh và các truy vấn con của chúng.

**Ranh giới hướng lên.** `VdbeProgram` (một chương trình VDBE hoàn chỉnh) cùng
`CompileError` (các chẩn đoán có cấu trúc).

**Các danh mục ghim hành vi.** `numeric_literal_parser_api`,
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

### Bộ mô tả ràng buộc {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` định nghĩa các bản ghi lược đồ
cho CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY và các cột được sinh.
Các trường của chúng là công khai. Dùng `constraint_set_new()` để bắt đầu với các danh sách
ràng buộc rỗng và không có khóa chính. Một bộ mô tả CHECK, NOT NULL, UNIQUE hoặc
PRIMARY KEY được tạo bởi hàm khởi tạo của nó sẽ bắt đầu với `OcAbort`.
Hãy đặt trường `on_conflict` của nó để chọn một chính sách khác.

Mô-đun `constraints.conflict` phân tích năm tên chính sách ASCII
mà không phân biệt chữ hoa chữ thường. Một tên không xác định cho ra `Maybe.None`.
`decision_for` ánh xạ ABORT và FAIL thành lỗi câu lệnh, IGNORE thành bỏ qua
hàng, REPLACE thành thay thế và ROLLBACK thành rollback giao dịch.
Mô-đun anh em `constraints.enforce` bộc lộ `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` và
`enforce_foreign_key`, trả về `Maybe.None` khi được thỏa mãn hoặc
`Maybe.Some(ViolationDecision)` được định tuyến qua chính sách `OnConflict`
của bộ mô tả (và `OcAbort` đối với khóa ngoại).

### Các thao tác ALTER TABLE {#alter-table-operations}

`core.database.sqlite.native.alter` tách biệt khâu xác thực lược đồ khỏi khâu thực thi.
Xây dựng ảnh chụp nhanh xác thực bằng `validator.snapshot_new()`, `column_shape`
và `table_shape`. Đánh dấu một bảng đã có dữ liệu bằng `mark_non_empty()` để quá trình xác thực
có thể từ chối cột `NOT NULL` được thêm vào mà không có giá trị mặc định.

Truyền một thao tác từ `op` vào `engine.engine_new`. Trên mỗi bước `step`, hãy cung cấp
ảnh chụp nhanh và một bộ thực thi SQL. Engine trích dẫn tên bảng và tên cột, nhân đôi
các dấu nháy kép lồng bên trong. Bộ thực thi của nó trả về `Maybe.None` khi thành công hoặc
`Maybe.Some(message)` khi thất bại. Một lần thực thi thành công tạo ra một bản sai khác lược đồ (schema delta).
Một lỗi xác thực sẽ bỏ qua bước thực thi, và một engine đã kết thúc sẽ phớt lờ các bước tiếp theo.
Bộ thực thi quyết định những câu lệnh SQL nào được cơ sở dữ liệu chấp nhận.

Để có báo cáo tác động, hãy truyền một delta và một danh sách các giá trị `delta.dependent_object`
vào `delta.report_for`. Báo cáo bộc lộ số lượng đối tượng bị ảnh hưởng
và ghi nhận các đề xuất viết lại thông qua `add_hint` và `rewrite_hint_count`.

### Truy vấn khoảng R-tree {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` cung cấp một chỉ mục không gian
độc lập trong bộ nhớ. Tạo một cây bằng `tree.rtree_new(dimensions)` cho từ một đến năm
chiều. Chèn một ID hàng kèm một hộp cùng số chiều. Một thao tác chèn
với số chiều không khớp hoặc một hộp rỗng sẽ thất bại trước khi cây bị thay đổi.

`search(&box)` trả về các ID hàng có hộp giao với hộp dò tìm, bao gồm cả các hộp
chạm vào biên của nó. Chỉ mục duy trì hộp bao của mỗi nút con
khi các nút bị tách hoặc các hàng bị xóa. Một truy vấn được xây dựng từ các vị từ tọa độ
cung cấp các ứng viên. Ví dụ, một hàng được yêu cầu bắt đầu tại hoặc dưới 1 và kết thúc
tại hoặc trên 10 phải chứa 1. Một phép dò tìm tại 1 tìm ra các ứng viên, và bên gọi
kiểm tra cả hai đầu mút trước khi chấp nhận một hàng. Các cận không tương thích trên cùng một
đầu mút tạo ra kết quả rỗng.

### Bảng ảo chỉ mục đảo FTS5 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` hiện thực ngăn xếp tìm kiếm toàn văn
dạng bảng ảo qua bảy mô-đun:

- **`tokenizer`** — giao thức `Fts5VtabTokenizer` cùng bốn bộ tách token dựng
  sẵn: `simple_tokenizer` (tách dấu câu ASCII + gập chữ hoa/thường),
  `porter_tokenizer` (rút gọn hậu tố gốc từ), `unicode61_tokenizer` (hỗ trợ
  UTF-8 kèm tùy chọn lược bỏ dấu phụ), và `trigram_tokenizer` (3-gram chồng
  lấp phục vụ tìm kiếm chuỗi con).
- **`segment`, `index`, và `merger`** — các phân đoạn bất biến đã sắp xếp
  `(term → posting_list)` (`segment_from_tokens`, `segment_lookup`,
  `segment_merge`) được tổ chức thành các mức bên trong `Fts5Index`
  (`add_document`, `lookup` liên phân đoạn), cùng `compact_step` và
  `compact_to_fixpoint` thăng cấp các mức đã đầy để giới hạn độ tỏa nhánh
  (fan-out) khi tra cứu.
- **`query`, `dml`, và `functions`** — trình phân tích cú pháp đệ quy đi
  xuống và trình thực thi `MATCH` (`term`, cụm từ trong dấu ngoặc kép, `AND`,
  `OR`, `NOT`, `NEAR(N)`) kèm chấm điểm mức độ liên quan BM25 (`rank_bm25`,
  `bm25_for_row`), trích đoạn `highlight` / `snippet`, và thu hồi
  `TombstoneSet` thông qua `delete_row` cùng `optimize`.

## L6 — phiên (session) {#l6-session}

**Trách nhiệm.** Trạng thái theo từng kết nối — tệp VFS đang mở, handle pager,
bộ đệm lược đồ, trạng thái giao dịch, bộ đệm câu lệnh đã chuẩn bị (prepared statement).

**Các tệp tiêu biểu trong `core/database/sqlite/native/l6_session/`**

| Tệp | Mục đích |
|-----|----------|
| `connection.vr` | Thực thể tổng hợp `SqliteNativeConnection`: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + túi pragma theo từng kết nối |
| `statement.vr` | `PreparedStatement` sở hữu chương trình đã biên dịch, trạng thái thực thi và các ràng buộc tham số |
| `statement_lifecycle.vr` | Gắn giá trị, bước qua từng hàng, kiểm tra các cột của chúng, đặt lại (reset) hoặc hoàn tất hủy (finalize) một câu lệnh |
| `sql_value.vr` | Các giá trị lớp lưu trữ `SqlValue` hạng nhất, thẻ `ColumnType`, phép ép kiểu SQLite và các hàm trợ giúp UTF-16 |
| `sqlite_schema_parser.vr` | Giải mã các hàng `sqlite_schema` năm cột thành các mục danh mục `TableMeta` và `IndexMeta` |
| `statement_cache.vr` | Bộ đệm LRU có giới hạn cho câu lệnh đã chuẩn bị, lập khóa theo văn bản SQL và làm mất hiệu lực theo thế hệ `SchemaCache` |
| `schema_cache.vr` | Danh mục trong bộ nhớ của các bảng / chỉ mục / trigger / view; được xây dựng lại khi có DDL; ảnh chụp nhanh theo từng giao dịch |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — đồng bộ hóa vị trí con trỏ xuyên suốt các giao dịch đa câu lệnh |
| `mod.vr` | Các tái xuất công khai |

Mỗi kết nối sở hữu các hàm gọi lại giao dịch và hàm gọi lại hàng của riêng mình. Một commit hook có thể
trả về `CdAbort(reason)`. Kết nối thực hiện rollback, gọi rollback hook của nó
một lần và trả về `IoFailure(reason)` cho bên gọi. Một kết nối có khe commit
trống sẽ tiếp tục thực hiện commit.

`UpdateHook.on_update(op, db, table, rowid)` tiếp nhận quyền sở hữu của tên cơ sở dữ liệu
và tên bảng. Cầu nối L6 chuyển giao các thay đổi đã ghi nhận khi một câu lệnh hoàn tất
công bố các hàng của nó. Một đăng ký mờ đục trong
`hooks_api.engine.HooksEngine` lưu trữ một handle dữ liệu người dùng dạng số.
`install` trả về handle trước đó cho loại sự kiện tương ứng. Bộ điều phối
chấp nhận một sổ đăng ký `HookCallbacks` chứa các đối tượng hàm gọi lại có thể thực thi.

Mỗi kết nối có một sổ đăng ký phân biệt chữ hoa chữ thường cho dữ liệu phần mở rộng. Dùng
`connection.registry_mut().client_data_mut()` để đăng ký một handle `Int64` có tên
bằng `sqlite3_set_clientdata(name, handle, destructor)`. Hàm hủy
là một `fn(Int64)` tùy chọn. Việc thay thế một handle, xóa tên của nó hoặc hủy
kết nối sẽ gọi hàm hủy đó một lần với handle được giải phóng. Truyền
số không sẽ xóa tên đó. `sqlite3_get_clientdata` trả về không cho một tên
không tồn tại. Các lượt đăng ký mới báo cáo lỗi cấp phát cho bên gọi.

`load_schema_from_rows` nạp các mục bảng và view từ các hàng `sqlite_schema`
gồm năm cột. Nó phân tích cú pháp câu lệnh CREATE đã lưu, kiểm tra
tên và loại đối tượng, đồng thời yêu cầu trang gốc dương cho một bảng và
bằng không cho một view. Các bảng giữ lại các cột, khóa chính và DDL đã phân tích
dưới tên lược đồ được cung cấp. Một câu lệnh sai định dạng hoặc một mục danh mục
không nhất quán sẽ làm tăng bộ đếm lỗi phân tích trong báo cáo.

Ràng buộc theo vị trí bắt đầu từ một. `step_one` trả về `SoRowReady` khi có sẵn một
hàng. Hãy đọc các cột đánh chỉ mục từ không của nó trước bước tiếp theo.
`column_value` trả về một thanh ghi null ngoài khoảng thời gian đó hoặc đối với một
chỉ mục không hợp lệ. Tên cột và kiểu đã khai báo khả dụng trước khi
bước (step). Các chỉ mục siêu dữ liệu không hợp lệ trả về văn bản rỗng.

`reset(&mut stmt, false)` tua lại quá trình thực thi và giữ nguyên các giá trị đã gắn.
`reset(&mut stmt, true)` xóa chúng về SQL NULL. `finalize` giải phóng
trạng thái thực thi và các ràng buộc. Các thao tác gắn, đặt lại và hoàn tất hủy về sau
trả về `LeAlreadyFinalized`, và `step_one` trả về
`SoErrored`.

`next_stmt.StmtList` theo dõi các handle câu lệnh đang sống theo thứ tự đăng ký.
Số không được dành riêng. `sqlite3_next_stmt(&list, 0)` trả về handle đầu tiên,
và truyền handle cuối cùng hoặc một handle không xác định sẽ trả về không. Việc hoàn tất hủy
một handle bảo toàn thứ tự của các handle còn lại. `walk_all` thăm mỗi handle
đang sống đúng một lần.

`iter.collect_all` truyền handle câu lệnh tới hàm gọi lại hàng và
trả về các bộ đếm thông qua `rows_yielded()`, `steps_taken()` và `busy_count()`.
Kết quả bận sẽ kết thúc lần thu thập này. Việc bước trên một `StmtCursor` đã kết thúc
trả về `RawMisuse` mà không gọi lại host nữa.

`ViewStore.lookup` trả về một định nghĩa view sở hữu riêng. Việc chỉnh sửa các bí danh của nó
giữ nguyên định nghĩa đã lưu. `if_not_exists` bảo toàn định nghĩa đầu tiên
khi bị trùng lặp, và `names()` liệt kê các view theo thứ tự chèn.
`BuildManifest.has_feature` kiểm tra chính xác tên tính năng được ghi nhận trong
manifest. `core.database.sqlite.native.distribution.features.feature_lookup` chấp nhận các biến thể chữ hoa chữ thường ASCII.

Mô-đun `limits` cung cấp trình theo dõi hạn mức (quota) cho các bên gọi có báo cáo mức sử dụng.
Truyền một chiều (dimension), mức trần và chính sách tới `policy_config`, sau đó đăng ký
cấu hình với `LimitTracker.configure`. Một giá trị bằng mức trần được
cho phép. Vượt trên mức trần, chính sách dễ dãi (permissive) ghi nhận và cho phép mỗi lần vi phạm,
chính sách nghiêm ngặt (strict) từ chối nó, và chính sách cảnh báo mềm (soft-warning) cảnh báo một lần trước khi
từ chối các lần vi phạm tiếp theo trong chiều đó. Việc cấu hình lại giữ nguyên
giá trị hiện tại và số lần vi phạm. `reset_running_values` xóa các tổng mức sử dụng.
`rearm_soft_warn` xóa số lần vi phạm đối với các chiều dùng cảnh báo mềm.
Cả hai thao tác đều giữ nguyên nhật ký vi phạm.

Danh mục `attach_detach_api` theo dõi các lược đồ phụ trợ trong bộ nhớ.
Truyền một chỉ thị sở hữu riêng tới `AttachEngine.attach`. Tra cứu bằng `get` và
gỡ bỏ bằng `detach` dùng cùng phép so sánh không phân biệt chữ hoa chữ thường ASCII.
Một lượt tra cứu thành công mượn bí danh, tên tệp và cờ URI gốc.
Các tên `main` và `temp` được dành riêng. Các thao tác bị từ chối giữ nguyên
danh mục và các bộ đếm của nó.

Mô-đun `hash_api.table` ánh xạ tên định danh tới các handle `Int64`.
Nó gập các chữ cái ASCII A–Z trước mỗi thao tác trên ánh xạ và giữ nguyên
tất cả các ký tự khác. `find_value` và `remove` trả về `Maybe<Int64>`,
do đó giá trị không được lưu vẫn phân biệt được với khóa vắng mặt. Việc thay thế một
handle giữ nguyên số đếm chèn. Một lượt gỡ bỏ thành công
làm tăng bộ đếm gỡ bỏ thêm một.

**Chế độ giao dịch.** `TxState` theo dõi `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Các chuyển đổi khớp với ngữ nghĩa kinh điển của SQLite:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (giữ trước khóa ghi)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (chiếm khóa độc quyền)
Deferred    ──lần ghi đầu────▶ Immediate
Immediate   ──thay đổi schema▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Các danh mục ghim hành vi.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — API công khai {#l7-public-api}

**Trách nhiệm.** Lớp mặt tiền mỏng mà ứng dụng nhìn thấy. Ánh xạ các lỗi L6
sang `DbError` hướng tới người dùng, nắm giữ các cổng năng lực (capability gate)
(`CmRead` / `CmWrite` / `CmAdmin`), và cung cấp các lối tắt tiện dụng
`execute` / `query_first_row` / `query_all` trên chu trình
prepare-step-finalize.

**Các tệp.** `core/database/sqlite/native/l7_api/`.

| Tệp | Mục đích |
|-----|----------|
| `database.vr` | Thực thể tổng hợp `Database`; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; bề mặt cấp cao |
| `transaction.vr` | Handle affine `SqliteTransaction` và `TxKind`. Thao tác theo phạm vi `Database.with_transaction` cùng phiên của nó nằm trong `database.vr`. |
| `backup.vr` | Sao lưu trực tuyến — `BackupSession` affine, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook`, và `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | `pragma_get` / `pragma_set` định kiểu trên `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; các hàm bao định hình `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | I/O BLOB tăng dần — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, các hàm tạo trong bộ nhớ và dựa trên tệp, cùng cơ chế thu hẹp năng lực |
| `hook_registry.vr` | Sổ đăng ký hàm gọi lại độc lập với nhiều bên đăng ký cho mỗi sự kiện |
| `capability.vr` | `ReadCap`, `WriteCap`, và `AdminCap` |
| `mod.vr` | Các tái xuất công khai |

`hook_handle_registry_new()` tạo một sổ đăng ký độc lập. Mỗi lượt đăng ký
trả về một handle thuộc phạm vi sổ đăng ký đó. `is_live` và `unregister` từ chối
các handle từ sổ đăng ký khác ngay cả khi cả hai cùng cấp phát cùng một số khe cho
cùng một sự kiện. Việc xóa một bên đăng ký giữ nguyên tính hợp lệ của các handle khác. Các hàm gọi lại
commit chạy theo thứ tự đăng ký và bất kỳ phủ quyết nào cũng hủy bỏ quyết định tổng hợp.

`open_memory_readonly()`, `open_memory_readwrite()`, và `open_memory_admin()`
trả về các kết nối định kiểu với quyền truy cập đọc, ghi và quản trị
tương ứng. Các hàm tương đương dựa trên tệp là `open_typed_readonly(path)`,
`open_typed_readwrite(path)`, và `open_typed_admin(path)` trong `l7_api`.
Một quản trị viên có thể gọi `demote_to_write()` hoặc
`demote_to_read()`. Một bên ghi có thể gọi `demote_to_read()`. Mỗi lời gọi tiêu thụ
kết nối và bảo toàn phiên của nó với chế độ hẹp hơn. Một phép mượn dùng chung
`as_untyped()` bộc lộ cùng chế độ đó cho `ensure_writable()` và
`ensure_admin()`. Một kết nối chỉ đọc trả về `NotWritable` và `NotAdmin`
từ các bộ bảo vệ đó. Một kết nối ghi vượt qua bộ bảo vệ ghi và trả về
`NotAdmin` từ bộ bảo vệ quản trị.

**Ranh giới hướng lên.** `Database`, `PreparedStatement`, `SqliteTransaction`
(được tái xuất với tên `Transaction` bởi `core.database.sqlite`),
`BackupSession`, `PragmaValue` và `SqliteApiDbError`; tám giao thức hook
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) nằm trong
`core.database.sqlite.native.ext.hooks`.

Danh mục `open_v2.target.parse_target(filename, uri_enabled)` phân loại
một tên rỗng là tạm thời và tên chính xác `:memory:` là trong bộ nhớ. Khi
xử lý URI được bật, tiền tố chữ thường `file:` chọn một URI. Đích trả về
giữ nguyên văn bản UTF-8 gốc của nó, bao gồm các ký tự thoát (escape) và tham số truy vấn.
`filename_api.filename.new_handle(path)` xây dựng các tên tệp phụ (sidecar) theo quy ước.
Các hàm truy cập `sqlite3_filename_*` trong `filename_api.engine` trả về văn bản sở hữu riêng
vẫn sử dụng được sau khi handle ra khỏi phạm vi.
[Tên tệp URI của SQLite](https://www.sqlite.org/uri.html) · [Đích mở tệp](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` nhận diện ba chế độ truy cập SQLite
`SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE`, và
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Các tổ hợp khác của ba
bit đó trả về `AmInvalid`. `open_v2.flags.is_valid` cũng từ chối các tùy chọn
mutex hoặc cache loại trừ lẫn nhau. Một `OpenResult.OrOpened` bộc lộ các trường
`handle` và `target`. Một `OpenResult.OrFailed` bộc lộ mã mở rộng `code`
và `reason`. `result_extended_code` trả về không khi thành công và
mã mở rộng dạng số khi thất bại. [Cờ mở tệp của SQLite](https://www.sqlite.org/c3ref/open.html)

Các hàm truy cập `filename_api.engine.sqlite3_uri_boolean` và `sqlite3_uri_int64`
trả về giá trị mặc định của bên gọi đối với một khóa bị thiếu. Hàm truy cập số nguyên
chấp nhận các giá trị thập phân có dấu qua cả hai giới hạn `Int64` và các từ thập lục phân
như `0xffffffffffffffff` (−1). Các giá trị không hợp lệ và tràn số trả về
giá trị mặc định. Hàm truy cập boolean nhận diện `yes`, `true`, `on`, `no`,
`false`, và `off` bất kể chữ hoa chữ thường ASCII. Khi văn bản bắt đầu bằng một
chữ số, danh mục tuân theo mục tiêu tương thích SQLite 3.45.0 của nó và kiểm tra
byte thấp của một tiền tố số nguyên không âm vừa trong `Int32`. Một tiền tố số
bị tràn cho ra false. Ví dụ, `22tail` là true và `256` là false. Bộ giải mã độc lập
`uri_param_decode_api.decoder` sử dụng cùng các phép chuyển đổi này.
[Giá trị tham số URI của SQLite](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` ánh xạ tên lược đồ tới các địa chỉ
tệp mờ đục do bên gọi cung cấp. Đăng ký trùng lặp giữ nguyên
địa chỉ gốc. Thao tác tra cứu trả về một handle sở hữu riêng có `file_ptr()` bằng không đối với
một lược đồ không xác định hoặc một địa chỉ không đã đăng ký. Việc xóa một đăng ký vẫn giữ nguyên
các giá trị handle đã trả về trước đó. VFS kiểm soát vòng đời của
đối tượng tệp bên dưới. [Sổ đăng ký đối tượng tệp](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

Danh mục `schema_version_api.engine.VersionEngine` mô hình hóa cookie lược đồ,
phiên bản người dùng và ID ứng dụng dưới dạng các từ phần đầu 32 bit có dấu.
`bump_schema_version()` đếm một thay đổi lược đồ có thể ghi vào `ddl_commits()`.
Cookie cuộn vòng từ 2147483647 về −2147483648. Một engine chỉ đọc bảo toàn
cả ba từ và trả về `SoReadOnly` từ cả hai hàm gán. Ở chế độ có thể ghi,
một số nguyên ngoài phạm vi truyền vào `set_user_version` hoặc `set_application_id`
sẽ lưu giá trị không, khớp với phép gán PRAGMA thập phân của SQLite.
[Phần đầu cơ sở dữ liệu SQLite](https://www.sqlite.org/fileformat2.html#the_database_header)

Các mô-đun độc lập `bind_blob_v2.engine` và `bind_text_v2.engine` theo dõi đặc tả
được đăng ký tại mỗi khe tham số đánh chỉ mục từ một. Trong cả hai engine,
`bound_size(index)` trả về `Some(0)` cho một giá trị độ dài không đã gắn và
`None` cho một khe trống hoặc ngoài phạm vi. Đối với văn bản, độ dài đã đăng ký bằng
`-1` yêu cầu kết thúc bằng NUL. Gắn lại sẽ thay thế khe đó, và
`clear(index)` chỉ xóa khe đó. Một lượt gắn bị từ chối làm tăng
`rejection_count()` và giữ nguyên ràng buộc trước đó.

Mô-đun độc lập `bind_zeroblob.engine` lưu kích thước của mỗi BLOB điền số không
theo chỉ mục tham số đánh từ một của nó. `bound_size(index)` trả về
`Some(0)` cho một BLOB rỗng và `None` sau khi xóa tham số đó.
Một kích thước 32 bit có dấu âm sẽ gắn một BLOB rỗng. Với kích thước 64 bit,
`bind_with_budget` kiểm tra giới hạn độ dài hiện tại của kết nối trước khi
thay thế ràng buộc. Một yêu cầu quá kích thước trả về `SQLITE_TOOBIG`
và giữ nguyên giá trị trước đó.

Hàng đợi độc lập trong `core.database.sqlite.native.unlock_notify` theo dõi
những kết nối nào đang chờ từng bên chặn (blocker). Đăng ký một yêu cầu bằng
`UnlockNotifyEngine.sqlite3_unlock_notify`. Nó trả về không khi thành công và
sáu (`SQLITE_LOCKED`) nếu yêu cầu sẽ tạo ra một chu trình chờ. Việc truyền
`cancel_request(blocked)` xóa đăng ký của kết nối đó.
`blocker_released` xóa tất cả các đăng ký cho bên chặn đó và trả về
số lượng của chúng. Các đăng ký cho các bên chặn khác vẫn nằm trong hàng đợi.

Trên macOS, mã bản địa có thể trả về `sqlite3_value_int64` không chính xác sau khi
thiết lập các cờ subtype và bind trên một giá trị số nguyên. Một chuỗi các truy vấn
tên lược đồ, tên tệp và chỉ đọc trên một `DbHandle` độc lập
cũng có thể kết thúc chương trình bản địa. Trình thông dịch trả về phần tải
số nguyên và hoàn tất các truy vấn lược đồ này.

Bộ đếm kết nối độc lập trong `core.database.sqlite.native.changes.counter`
ghi nhận các thao tác ghi đã hoàn tất bằng `record_statement(direct_rows)`. Dùng
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)` để gộp cả
các thao tác ghi của trigger và khóa ngoại vào tổng số. Một thao tác đọc
giữ nguyên số đếm câu lệnh hoàn tất gần nhất. Một câu lệnh cập nhật tiếp theo
tác động đến không hàng sẽ đặt nó về không. Dùng `sqlite3_changes64` và
`sqlite3_total_changes64` từ mô-đun anh em `engine` cho các số đếm vượt quá
phạm vi 32 bit có dấu. `snapshot_of` thu lại đồng thời số đếm câu lệnh, tổng số
và rowid chèn cuối cùng. [Số đếm câu lệnh SQLite](https://www.sqlite.org/c3ref/changes.html)
và [tổng thay đổi của kết nối](https://www.sqlite.org/c3ref/total_changes.html).

Các bộ thu thập độc lập trong `core.database.sqlite.native.status` tiếp nhận
các sự kiện và phép đo từ bên gọi của chúng. `ProcessStatus.note_allocation`
nhận kích thước được yêu cầu và kích thước mà bộ cấp phát tính phí. Giải phóng
lần cấp phát đó làm giảm cả số byte đang sử dụng lẫn số lượng đang tồn đọng.
Đọc và đặt lại một bộ đếm tiến trình trả về đỉnh cũ của nó và bắt đầu
khoảng tiếp theo tại giá trị hiện tại. Các đỉnh yêu cầu cấp phát và độ sâu
trình phân tích cú pháp bắt đầu khoảng tiếp theo từ số không. [Các bộ đếm tiến trình SQLite](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

Mô hình cấp phát trong `core.database.sqlite.native.free_api` trả về
các handle mờ đục. `FreeEngine.sqlite3_msize` đọc kích thước được yêu cầu của một handle.
`FreeEngine.snapshot()` trả về số byte tồn đọng, số lần cấp phát thành công,
số lần giải phóng và số lần đổi kích thước theo đúng thứ tự đó. Một lần đổi kích thước vượt quá giới hạn
cứng đã cấu hình sẽ giữ nguyên handle ban đầu và phần hạch toán của nó.

Mô hình theo từng kết nối trong `core.database.sqlite.native.db_release_memory_api`
đếm cả các khe lookaside đang bị chiếm lẫn số byte bộ đệm trang có thể giải phóng.
`DbReleaseEngine.sqlite3_db_release_memory()` rút cạn cả hai. Đọc
số byte tích lũy bằng `released_bytes()`. Lần rút thứ hai giữ nguyên
số đếm cho đến khi có thêm bộ nhớ khả dụng.

Mô hình xác minh `cksm_file` ghi lại kết quả của một lần kiểm tra trang.
`CksmEngine.verification_status()` mượn trạng thái mới nhất. Truyền nó cho
`status.is_ok` hoặc `status.corrupt_count` để kiểm tra kết quả. Một báo cáo
có các trang bị hỏng trả về `SQLITE_CORRUPT` (11) và ghi nhận các trang đó.

Engine `deserialize` độc lập từ chối một ảnh rỗng hoặc một kích thước trang
không dương. Trên một ảnh khác rỗng với kích thước trang dương,
cờ chỉ đọc được ưu tiên hơn cờ có thể đổi kích thước.

Chính sách heap trong `core.database.sqlite.native.soft_heap` theo dõi số byte
tồn đọng một lần. Một ngưỡng mềm kích hoạt hàm gọi lại thu hồi. Lần cấp phát
vẫn có thể thành công ngay cả khi hàm gọi lại không giải phóng được gì. Một ngưỡng cứng từ chối
một lần cấp phát sẽ vượt quá nó sau khi thu hồi. Khi bị từ chối, mức sử dụng tồn đọng giảm xuống bằng số byte thực sự đã được thu hồi.

Trong `memory_stats.engine`, `sqlite3_memory_highwater(&mut counter, true)` trả về
đỉnh trước đó và đặt lại về mức sử dụng hiện tại. Một đối số âm truyền cho một trong hai
hàm đặt giới hạn heap sẽ đọc giới hạn hiện tại. [Các giới hạn heap của SQLite](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
và [thống kê bộ cấp phát](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` theo dõi một ngân sách byte
do bên gọi cung cấp. Tạo một `ReleaseEngine` bằng `engine.new_engine()`
và thiết lập số byte khả dụng bằng `set_reclaimable`. Ngân sách âm trở thành
không. `request.from_int` tạo một yêu cầu và coi các giá trị không dương là
không. `sqlite3_release_memory(&request)` trả về giá trị
nhỏ hơn giữa số byte được yêu cầu và số byte khả dụng rồi khấu trừ lượng đó
khỏi ngân sách. `released_bytes()` báo cáo số byte tích lũy đã giải phóng.
`call_count()` bao gồm cả các yêu cầu giải phóng không byte.

Với 50 byte khả dụng, một yêu cầu không byte giải phóng không byte. Một yêu cầu
20 byte tiếp theo giải phóng 20 byte và để lại 30 byte khả dụng.

`DbStatus.read` trả về một cặp. Số lần trúng cấp phát lookaside và hai
lý do trượt xuất hiện ở thành phần thứ hai của nó. Số lần trúng, trượt và
ghi của bộ đệm pager xuất hiện ở thành phần thứ nhất. `read_and_reset` xóa
số đếm sự kiện đã chọn và trả về giá trị trước đó của nó. Giá trị đọc bộ nhớ
tiếp tục báo cáo số byte đang sống. Đối với tám bộ chọn sự kiện trong
`StmtStatus`, cả hai phương thức đều trả về một số đếm đơn. Việc đặt lại số đếm sắp xếp
giữ nguyên số đếm lượt chạy. [Các bộ đếm kết nối SQLite](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
và [các bộ đếm câu lệnh đã chuẩn bị](https://www.sqlite.org/c3ref/stmt_status.html).

Trình ghi nhận trong bộ nhớ ở `core.database.sqlite.native.session.recorder`
trả về một `ChangeSet` từ `take_changeset()` và bắt đầu một tập mới.
`entries()` mượn các sự kiện đã ghi theo thứ tự. Mỗi `Change` bộc lộ
thao tác, tên bảng, khóa chính, cùng các giá trị cột cũ và mới.
`iter()` trả về một danh sách các sự kiện được sở hữu độc lập.

Truyền một trình giải quyết xung đột khả biến tới `session.apply.apply` để xử lý một
changeset. Các hàm gọi lại lưu trữ và trình giải quyết mượn từng sự kiện theo
thứ tự ghi nhận. Một trình giải quyết có trạng thái có thể giữ lại tên bảng hoặc một ảnh chụp nhanh
sở hữu riêng và kiểm tra nó sau khi changeset đã ra khỏi phạm vi. Báo cáo
đếm số sự kiện đã áp dụng, bị bỏ qua và bị thay thế. Mỗi quyết định ghi lại
điều gì đã xảy ra với sự kiện đó, bao gồm cả việc lược bỏ. Một lệnh hủy (abort) dừng lại trước
sự kiện tiếp theo.

Bên tạo nhân bản (replication producer) giữ một hộp thư đi (outbox) riêng cho mỗi bản sao
đã đăng ký. Việc xác nhận một vị trí trong hàng đợi sẽ xóa tiền tố của nó khỏi
hộp thư đi đó. Một vị trí ở tương lai sẽ bị từ chối. Việc rút cạn một bản sao giữ cho
các bản sao khác sẵn sàng đối với các bên tiêu thụ của riêng chúng. Bên tiêu thụ ghi lại
vị trí và epoch sau khi trình áp dụng trang được cung cấp thành công, để một lần ghi
thất bại có thể được thử lại. Các mô-đun nhân bản anh em định nghĩa các chuyển đổi
thăng cấp của `ReplicationRole` (`Primary ↔ Standby`, `Replica → Primary`,
`Standby → Primary | Replica`, với `Witness` bị khóa), xác thực bắt tay
(`protocol.validate_hello`), và theo dõi mức độ nghiêm trọng của độ trễ
theo khung/thời gian (`lag.LagTracker`).

`patch.from_changeset` của phiên chiếu các cột được cập nhật vào các ô
vá (patch cell). Một ô chứa `None` bảo toàn giá trị đã lưu. Một ô
chứa `Some(Register.RNull)` ghi SQL NULL. Trong `session.combinator`,
`invert` đảo ngược thứ tự sự kiện và hoán đổi các giá trị hàng cũ và mới,
trong khi `concat`, `strip_table` và `filter` kết hợp, cắt tỉa và lọc
changeset theo vị từ trong bộ nhớ.

Các hàm SQL do người dùng định nghĩa và các phần mở rộng cog có thể tải
nằm dưới `core.database.sqlite.native.ext`: `fn_flags` cung cấp
`flags_default`, `flags_pure` (tất định + vô hại) và `flags_random`
(chỉ gọi trực tiếp); `scalar` định nghĩa `ScalarFn` và `ClosureScalar`;
`aggregate` định nghĩa `AggregateFn` với kiểu liên kết `type State`
(`CountAll`, `SumInt`, `MaxInt`, `Concat`); `window` định nghĩa `WindowFn`
nhận biết khung (`RowNumber` và `WSum` trượt hỗ trợ `step_forward` và
`step_back`); và `loadable.LoadGate` bảo vệ các điểm nhập phần mở rộng
Verum-cog đằng sau một công tắc bật tường minh (opt-in).

Các hàm SQL dựng sẵn nằm song song với L4/L5 dưới
`core.database.sqlite.native.builtins`: `registry` là nguồn thẩm quyền mã
dây (wire-code) duy nhất (`ScalarKind`, `kind_code`/`kind_from_code`,
`kind_from_name`, `Arity`, `AggregateKind`), và `dispatch.eval_scalar` định
tuyến các opcode `ScalarFn` của VDBE thông qua các lời gọi đủ định danh vào
`string_fns`, `numeric_fns`, `math_fns`, `meta_fns` và `datetime_fns` song
hành cùng `aggregate_fns`, `window_fns` và `json_fns`/`json_path`. Các công
tắc tính năng tại thời điểm biên dịch và siêu dữ liệu phiên bản nằm dưới
`distribution/{version, features, manifest}` (với `ENABLE_LOAD_EXTENSION`
tắt theo mặc định), trong khi các bảng ảo dựng sẵn (`vtabs/{protocol,
index_info, registry, generate_series, csv, dbstat, json_each, pragma_table,
rtree}`) triển khai giao thức con trỏ đồng bộ trên nền `Register`.

Ứng dụng cũng có thể ghi nhận các phép đo trong một `MetricRegistry` từ
`core.database.sqlite.native.observability.registry` (sử dụng `MetricObsCounter`,
`MetricObsGauge` và `MetricObsHistogram` phân nhóm độ trễ từ `metric`). Mô-đun
anh em `exporter` cung cấp `prometheus()` (định dạng xuất văn bản Prometheus),
`json_lines()` (một đối tượng JSON cho mỗi chỉ số, bảo toàn dấu ngoặc kép,
dấu gạch chéo ngược, ký tự điều khiển và Unicode), và `otlp()` / `otlp_export`
(các bản ghi `OtlpDataPoint` có cấu trúc). Để tương quan span, `observability.span`
cung cấp `TraceCtx`, `TracingSpan` và `BufferingSink`.

### Trigger, sao lưu trực tuyến và mô phỏng tất định {#triggers-backup-dst}

Ba hệ thống con bổ sung mô hình hóa các chính sách vòng đời tại thời điểm chạy
nằm cạnh ngăn xếp L0–L7 cốt lõi:

- **Trigger (`core.database.sqlite.native.triggers`)** — `spec` mô hình hóa
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) và `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) song song với các vị từ
  `has_old_row` / `has_new_row`; `store.TriggerStore` lập chỉ mục và gỡ bỏ
  trigger không phân biệt hoa thường theo từng bảng; còn `fire` thực thi các
  quy tắc tra cứu `OLD`/`NEW` của `RowBinding`, ngữ nghĩa xung đột
  `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)`, và giới hạn độ sâu đệ quy
  (`check_fire`).
- **Sao lưu trực tuyến (`core.database.sqlite.native.backup`)** —
  `state.BackupEngineHandle` theo dõi các chuyển trạng thái sao chép trang
  `BpInitialised → BpStreaming → BpDone | BpFailed` kèm quay lui
  `record_reread()` khi các thao tác ghi đồng thời làm bẩn những trang đã sao
  chép; `policy` cung cấp các chiến lược điều tiết tốc độ `UnlimitedThrottle`,
  `BoundedPagesThrottle` và `AdaptiveThrottle`; còn `progress.ProgressTracker`
  phát ra các ảnh chụp thông lượng/ETA cùng bản tóm tắt `render` trên một dòng.
- **Mô phỏng tất định (`core.database.sqlite.native.dst`)** — `seed.DstSeed`
  (xoshiro256** khởi tạo hạt giống bằng SplitMix64), `op.DbOp` / `DstOpStream`,
  `fault.FaultSchedule` (các vị trí lỗi tìm kiếm nhị phân với mức ưu tiên
  `FaultPowerLoss`), `generator.DstGenerator`, bộ kiểm chứng tính bền
  vững/nguyên tử `oracle.Oracle` (`oracle_replay`), `harness.DstHarness` (tính
  lát cắt bền vững và cắt cụt khi gặp sự cố), cùng `bridge.drive` (`op_to_sql`
  và trình điều khiển phát lại độc lập lưu trữ). Cho đến khi cơ chế chèn lỗi
  VFS cấp pager và chu kỳ ngắt nguồn trên tệp được hoàn thiện, `dst.bridge`
  vận hành ở chế độ phát lại thực thi thay vì xác minh phục hồi sự cố đầy đủ
  trên đĩa.

### Khung nhìn, thống kê, tính toàn vẹn, dọn trống và bộ kiểm chứng vi phân {#maintenance-and-differential-subsystems}

Năm hệ thống con thuần Verum bổ sung hỗ trợ khung nhìn lược đồ, thống kê
của trình lập kế hoạch truy vấn, bảo trì cơ sở dữ liệu và kiểm thử liên
engine:

- **Khung nhìn (`core.database.sqlite.native.views`)** — `spec.ViewDef` ghi
  nhận câu lệnh SQL của khung nhìn, phạm vi tạm/lược đồ và bậc bí danh cột
  tùy chọn; `store.ViewStore` cung cấp cơ chế đăng ký theo từng kết nối với
  khả năng từ chối trùng tên (`VseDuplicateName`) hoặc tính lũy đẳng cho
  `IF NOT EXISTS`, tra cứu, liệt kê tên và ngữ nghĩa gỡ bỏ.
- **Thống kê trình lập kế hoạch (`core.database.sqlite.native.statistics`)** —
  `stat1` mô hình hóa các bảng tiền tố trùng lặp `sqlite_stat1`
  (`Stat1Row.distinct_keys`, `is_unique_prefix`, tra cứu `Stat1Table`);
  `histogram` hiện thực biểu đồ tần suất mẫu tích lũy `sqlite_stat4`
  (`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`);
  `analyze.AnalyzeEngine` vận hành máy trạng thái theo từng bảng
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`;
  còn `selectivity` chuyển đổi các vị từ `PredicateShape` thành tỷ lệ giới hạn
  trong `[0.0, 1.0]` với `combine_and`/`combine_or`.
- **Kiểm tra tính toàn vẹn (`core.database.sqlite.native.integrity`)** —
  `error` định nghĩa hệ phân loại `IntegrityError` gồm 15 biến thể gom vào năm
  nhóm `ErrorClass` (`EcStructural`, `EcBtree`, `EcRecord`, `EcForeignKey`,
  `EcIndex`); `mode` lọc lỗi theo `CheckMode` (`integrity_check`,
  `quick_check`, `foreign_key_check`, `cell_size_check`);
  `report.IntegrityReport` thống kê số trang đã duyệt, số hàng, thời gian trôi
  qua và số đếm theo từng lớp; còn `engine.IntegrityEngine` chạy chuỗi đầy đủ
  sáu pha cho `CmIntegrity` hoặc lượt quét trang/B-tree rút gọn cho `CmQuick`
  và `CmCellSize`.
- **Dọn trống và cắt tỉa danh sách trống (`core.database.sqlite.native.vacuum`)** —
  `mode` mã hóa `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) và phân quyền
  `mode_permits` trên các thao tác `VacuumOp`; `incremental.IncrementalSession`
  xả các trang danh sách trống theo thứ tự LIFO của SQLite trong hạn mức giới
  hạn; `relocator.Relocator` duy trì các ánh xạ trang `(src → dst)` có tính
  lũy đẳng cùng bản ghi trang đã loại bỏ để viết lại con trỏ cha; còn
  `engine.Engine` điều khiển VACUUM toàn phần qua
  `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Bộ kiểm chứng vi phân (`core.database.sqlite.native.differential`)** —
  `case` và `result` định nghĩa các thao tác thiết lập `DifferentialCase`, các
  chế độ nghiêm ngặt `CaseMode` và ảnh chụp hàng/hiệu ứng phụ `RunResult`;
  `compare` đối chiếu quan sát giữa Loom và C-SQLite tham chiếu qua
  `CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass` và `CmSideEffect`; còn
  `oracle.DifferentialOracle` ghi lại kết quả `CaseReport`, theo dõi
  `first_mismatch()` và định dạng bản tóm tắt CI trên một dòng.

### Ủy quyền, ràng buộc tham số, xuất dữ liệu, giới hạn, kết xuất SQL và giao dịch {#operational-and-wire-subsystems}

Mười hệ thống con vận hành xử lý việc ràng buộc tham số câu lệnh, ủy quyền
tại thời điểm biên dịch, phân tích URI và bảng mã, số học ngày/giờ, kết xuất
EXPLAIN, hạn mức tài nguyên, mở rộng/chuẩn hóa SQL, sao xuất/khôi phục và
giao dịch theo từng lược đồ:

- **Trình ủy quyền (`core.database.sqlite.native.auth`)** — `action` kết xuất
  và phân loại toàn bộ 21 biến thể `AuthAction`
  (`is_dml`/`is_ddl`/`is_meta`/`is_read`); `decision` thực thi thứ tự ưu tiên
  `Deny > Ignore > Allow` của SQLite; và `dispatch` cung cấp `Authorizer`
  cùng các hook dựng sẵn `AllowAll` và `AuthReadOnly`.
- **Ràng buộc tham số (`core.database.sqlite.native.bind`)** — `error` ánh xạ
  năm biến thể `BindError` sang mã trạng thái SQLite (`25`/`21`/`18`/`5`);
  `param` mô hình hóa `TypedParam` bao gồm `TpZeroBlob(n)` lười biếng;
  `index.ParamIndex` khử trùng lặp các khe ẩn danh (`?`), đánh số (`?N`) và
  đặt tên (`:x`/`$x`/`@x`); và `bindset.BindSet` thực thi biên bắt đầu từ 1,
  bộ bảo vệ câu lệnh đang bận, giới hạn tải trọng (payload), cũng như ngữ
  nghĩa `reset` so với `clear` của SQLite.
- **Sao xuất và khôi phục (`core.database.sqlite.native.export`)** — `value`
  kết xuất hằng SQL và chuyển đổi `SqlValue` ở tầng L6 qua `from_sql_value`;
  `schema_dump` phát ra DDL theo thứ tự phụ thuộc
  (`TABLE → INDEX → VIEW → TRIGGER`) đồng thời mặc định lọc bỏ các bảng nội bộ
  `sqlite_*`; `data_dump` kết xuất `DfInsert`, `DfCsv` theo RFC-4180 và
  `DfJsonl` đã thoát ký tự; còn `restore.RestoreEngine` tách các câu lệnh
  xuyên qua dấu nháy và chú thích để phát lại ở chế độ nghiêm ngặt hoặc khoan
  dung.
- **Tên tệp URI và mã hóa văn bản (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` giải mã phần trăm cho các URI `file:` và hợp
  nhất các khóa được nhận diện (`vfs`, `mode`, `cache`, `psow`, `nolock`,
  `immutable`) vào `UriParams`; `text_encoding/{kind, bom, detect_encoding}`
  phát hiện BOM UTF-8/UTF-16LE/UTF-16BE và dự phòng bằng quy tắc phỏng đoán
  byte null khi không có BOM.
- **Ngày/giờ, EXPLAIN, hạn mức, kết xuất SQL và giao dịch (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` cung cấp
  `DatetimeInstant` độ chính xác mili giây, chuyển đổi ngày Julian, phân tích
  ISO-8601 kèm độ lệch múi giờ, 14 bộ điều chỉnh và `strftime`; `explain`
  định dạng các bảng opcode VDBE và cây kế hoạch truy vấn thụt lề;
  `limits.LimitTracker` thực thi bảy ngưỡng `LimitDimension` theo các chính
  sách `Permissive`/`SoftWarn`/`Strict` cùng `BreachJournal`; `sql_render`
  triển khai kết xuất hằng, mở rộng chỗ giữ vị trí và chuẩn hóa cho bộ đệm
  kế hoạch; còn `txn.TxnEngine` theo dõi các trạng thái
  `TxNone`/`TxRead`/`TxWrite` theo từng lược đồ và cờ `autocommit` cấp cao
  nhất.

### Đồng thời, khóa, ghi nhật ký, phân tích hiệu năng, bảng bóng và trạng thái {#concurrency-logging-and-introspection-subsystems}

Chín hệ thống con thời gian chạy bổ sung mô hình hóa việc truy cập hàng,
các giao thức nhật ký/khóa, các nguyên thủy đồng thời, danh mục bảng bóng và
đo từ xa:

- **Truy cập cột, độ hoàn chỉnh SQL và ghi nhật ký (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}` mô hình hóa `ColumnSpecList`, năm lớp
  lưu trữ của SQLite, các phép ép kiểu nỗ lực tốt nhất (best-effort)
  `to_int64`/`to_double`/`to_text`/`to_blob`, và `ResultRow`;
  `complete/{state, scanner, engine}` triển khai `sqlite3_complete_bytes`
  xuyên suốt dấu nháy, chú thích và cấu trúc lồng nhau
  `CREATE TRIGGER ... BEGIN ... END;`; còn `log/{level, record, sink, engine}`
  định tuyến các thông báo, cảnh báo và lỗi `sqlite3_log` qua các bộ đệm vòng
  có giới hạn được lọc theo ngưỡng.
- **Chế độ nhật ký và giao thức tệp khóa vùng byte (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}` phân loại toàn bộ sáu chế độ
  nhật ký của SQLite (`delete`, `truncate`, `persist`, `memory`, `wal`, `off`)
  và suy dẫn các bước `TransitionPlan` giữ khóa độc quyền để vào/thoát WAL;
  `lockfile/{region, state, transition}` định nghĩa các độ lệch khóa vùng byte
  1 GiB của SQLite (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), giàn thứ
  bậc khóa năm trạng thái, và các kế hoạch chuyển trạng thái vùng byte VFS hợp
  lệ.
- **Kiểm soát đồng thời (`core.database.sqlite.native.concurrency`)** — `busy`
  triển khai `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`);
  `deadlock.WaitForGraph` phát hiện các chu trình chờ theo cách lặp cho các
  lần chạy DST; `pool.DbConnectionPool` quản lý lượt cấp phát LIFO kèm bộ đếm
  chuỗi ABA; `snapshot.SnapshotTable` theo dõi mốc nước (watermark) WAL và
  tính tương thích cookie lược đồ; còn `thread_safety` gắn thẻ cho kết nối là
  `SingleThread`, `MultiThread` hoặc `Serialized`.
- **Trình phân tích hiệu năng, danh mục bóng và bộ đếm trạng thái (`profiler`,
  `shadow_tables`, `status`)** — `profiler/{nodestat, opstat, session, report}`
  ghi nhận độ trễ theo từng nút kế hoạch và theo từng opcode cho báo cáo
  `EXPLAIN ANALYZE`; `shadow_tables/{autoindex, master, sequence, temp}` phản
  ánh việc tạo `sqlite_master`, `sqlite_temp_master`, `sqlite_sequence` và
  `sqlite_autoindex_<table>_<n>`; còn
  `status/{kind, counter, database, process, stmt}` triển khai các API trạng
  thái ngưỡng đỉnh (high-water) theo tiến trình, theo từng kết nối và theo
  từng câu lệnh của SQLite.

### Cấu hình, chỉ mục không gian, I/O gia tăng, phục hồi và chỉ mục WAL {#spatial-blob-recovery-and-config-subsystems}

Chín hệ thống con bổ sung mô hình hóa các bảng ảo tự khảo sát, chỉ mục không
gian, các cổng cấu hình, I/O BLOB gia tăng, nạp phần mở rộng, phục hồi hàng
loạt và ghi sổ chỉ mục WAL trên bộ nhớ dùng chung:

- **Tự khảo sát lược đồ và trình trợ giúp bảng ảo (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` mô hình
  hóa tỷ lệ lấp đầy và chi phí phụ trội trên từng trang (`DbStatTable`),
  `pragma_table_info`, `pragma_index_list`/`pragma_index_info`, các nhóm khóa
  ngoại tổng hợp của `pragma_foreign_key_list`, và các con trỏ `generate_series`
  dạng luồng kèm ước lượng số hàng;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` cung cấp
  `DistinctHint`, các bộ lặp `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`,
  `OnConflictAction`, và các khai báo vô hướng chính xác/biến thiên tham số của
  `OverloadRegistry`.
- **Hình học R-tree độc lập và cấu hình engine (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` cung cấp các vị từ `BoundingBox` N chiều,
  các MBB bao phủ của `RNode` lá/nội bộ, phép tách `quadratic_split` của Guttman,
  chèn/tìm kiếm/xóa `RTree` trên bộ nhớ, và các truy vấn khoảng
  `QmIntersect`/`QmCovers`/`QmContainedIn`; `config/{global_op, db_op, value, engine}`
  mã hóa các opcode `SQLITE_CONFIG_*` và `SQLITE_DBCONFIG_*`, các phép ép kiểu
  định kiểu `ConfigValue`, và các cổng pha trước khởi tạo/đang chạy/tắt của
  `ConfigEngine`.
- **BLOB gia tăng và nạp phần mở rộng (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` quản lý các handle `ro`/`rw`, kiểm tra
  cận `(offset, length)`, `reopen`, và ánh xạ lỗi SQLite;
  `load_extension/{entry_point, policy, request, engine}` suy dẫn các ký hiệu mặc
  định `sqlite3_<stem>_init`, tách biệt các công tắc `LoadExtPolicy` ở mức C và
  mức SQL, theo dõi `AutoExtensionRegistry`, và kiểm soát các yêu cầu qua
  `LoadEngine`.
- **RBU, phục hồi cơ sở dữ liệu và trạng thái chỉ mục WAL (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` theo dõi các giai đoạn Cập nhật hàng
  loạt có thể tiếp tục (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) và các bộ
  đếm `BpProgress` đơn điệu; `recover/{config, stats, outcome, handle}` mô hình hóa
  các tùy chọn `SQLITE_RECOVER_*`, `RecoveryStats`, và các handle phục hồi dạng
  URI/callback SQL; còn `wal_index/{header, hash, reader, state}` triển khai tuần tự
  hóa `WalIndexHeader` hai bản sao 48 byte, bảng ánh xạ trang sang khung `HashGroup`
  8192 khe, mốc đáy (low-water mark) điểm kiểm tra `ReaderMarks` năm khe, và tra cứu
  ngược đa nhóm trên `WalIndexState`.

### Vòng đời C-API, các catalogue lỗi/kết quả, khung cửa sổ và fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Mười một hệ thống con bổ sung cố định các quy tắc vòng đời C-API của SQLite,
các catalogue định dạng dây, ngữ nghĩa khung cửa sổ và bộ khung fuzzing:

- **Lỗi, thay đổi hàng và vòng đời bận/đóng (`errors`, `changes`,
  `busy_timeout`, `close_api`)** — `errors/{code, message, engine}` mô hình
  hóa các mã lỗi SQLite chính và mở rộng 32-bit, độ lệch byte phân tích cú
  pháp, errno hệ thống và các hàm trợ giúp `sqlite3_err*`;
  `changes/{counter, engine, snapshot}` theo dõi các đột biến hàng trực tiếp/phụ
  trợ, số lượng thay đổi 32/64-bit và các sai khác `ChangeSnapshot`;
  `busy_timeout/{handler, timeout, engine}` triển khai lịch thử lại lũy tiến của
  SQLite và thay thế trình xử lý bận một khe; còn
  `close_api/{mode, state, engine}` mô hình hóa `sqlite3_close` (`SQLITE_BUSY`)
  so với cơ chế rút cạn trạng thái zombie của `sqlite3_close_v2` sang `CsClosed`.
- **Ảnh cơ sở dữ liệu trên bộ nhớ và thống kê heap (`deserialize`,
  `memory_stats`)** — `deserialize/{flags, image, engine}` quản lý các tập bit
  `SQLITE_DESERIALIZE_*`, phân trang `DbImage` đánh số từ 1, `SerializeEngine`
  đệm số 0 và thứ tự ưu tiên chỉ-đọc trước của `DeserializeEngine`;
  `memory_stats/{counter, engine, release}` phơi bày các giới hạn heap mềm/cứng,
  ngữ nghĩa đặt lại `sqlite3_memory_highwater` và các hạn mức giải phóng
  `RelaxationAttempt`.
- **Các catalogue opcode/mã kết quả VDBE và khung cửa sổ (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** —
  `opcode_catalog/{metadata, operand_shape, effects, error_codes}` đóng băng các
  mã dây, bố cục khe, các hiệu ứng thuần khiết/DML/đưa lên (hoist) và ánh xạ
  `OpcodeDbError`; `result_codes/{changeset, checkpoint, function, vtab}` tập
  hợp các hằng số xung đột, điểm kiểm tra, cờ hàm và ràng buộc bảng ảo của
  C-API; còn
  `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}` xác
  thực các khung `ROWS`/`RANGE`/`GROUPS`, cận và mệnh đề `EXCLUDE`.
- **Bộ khung fuzzing và các vectơ kiểm thử chuẩn (`fuzz`, `test_vectors`)** —
  `fuzz/{mutation, corpus, crash, grammar, format, wal}` cung cấp các bộ đột
  biến ngữ pháp SQL, byte định dạng tệp và khung WAL tất định trên `DstSeed`
  cùng một `Corpus` có lão hóa và `CrashBucket` khử trùng lặp theo chữ ký;
  `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` cung cấp
  các vectơ kiểm thử định dạng dây chuẩn trên varint, bản ghi, tổng kiểm tra
  WAL và các ô B-tree.

### Sao lưu C-API, luồng phiên, phần mở rộng, CTE và điều khiển VFS {#capi-session-extensions-and-vfs-control-subsystems}

Mười hai hệ thống con C-API bổ sung mô hình hóa bảo trì gia tăng, ràng
buộc con trỏ định kiểu, duyệt changeset, đăng ký hàm/bộ đối chiếu người
dùng, CTE, thực thi hàm gọi lại và điều khiển tệp VFS:

- **Các C-API bảo trì và điểm kiểm tra WAL (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  tính toán tỉ lệ trang trống và gọi các chính sách thu hồi;
  `backup_api/{handle, outcome, request}` mô hình hóa hạn mức trang của
  `sqlite3_backup_step`, phần trăm tiến độ và các giá trị `BackupOutcome`
  có thể thử lại/kết thúc; còn
  `checkpoint_api/{autoconfig, progress, request}` theo dõi các ngưỡng
  `sqlite3_wal_autocheckpoint` và các khung WAL điền bù (backfill) còn lại.
- **Ràng buộc con trỏ định kiểu và luồng phiên (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  thực thi cơ chế cô lập `sqlite3_bind_pointer` / `sqlite3_value_pointer`
  kiểm soát theo thẻ đánh số từ 1;
  `changegroup/{group, ingest, outcome}` theo dõi đầu vào và kết quả hợp
  nhất changeset gắn với lược đồ; còn
  `changeset_iter/{op, iter_state, apply}` mô hình hóa các bảng cột
  `INSERT`/`UPDATE`/`DELETE`, các trạng thái bộ lặp
  `SQLITE_ROW`/`SQLITE_DONE`, `FilterVerdict` và `ApplyFlags`.
- **Hàm người dùng, bộ đối chiếu và ngữ cảnh thực thi (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  quản lý các khe `AuxRegistry` theo từng đối số, các giá trị `FnResult`
  và việc định cỡ `sqlite3_aggregate_context` một lần;
  `create_collation/{spec, needed, outcome}` kiểm tra hợp lệ bảng mã và
  các hook `sqlite3_collation_needed`; còn
  `create_function/{kind, spec, outcome}` phân loại các hàm gọi lại vô
  hướng/tổng hợp/cửa sổ và kiểm tra các cận `n_arg` (`-1..=127`).
- **CTE, `sqlite3_exec` và điều khiển tệp VFS (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}` theo
  dõi các gợi ý `MATERIALIZED` / `NOT MATERIALIZED`, bậc cột tường minh và
  phát hiện CTE trùng lặp; `exec/{callback, row, engine}` mô hình hóa
  `CallbackDecision`, các cột `ExecRow` định kiểu và `ExecOutcome`; còn
  `file_control/{opcode, request, result}` ánh xạ các mã `SQLITE_FCNTL_*`,
  khả năng ghi và cơ chế lan truyền chuỗi VFS `SQLITE_NOTFOUND`.

### Các hệ thống con vòng đời C-API, FTS5, lập kế hoạch truy vấn, số học và tính toàn vẹn {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Mười bảy hệ thống con thuần Verum bổ sung bao phủ tên tệp và vòng đời C-API,
kiểm tra lưu trữ danh sách trống và nhật ký nóng, bề mặt mở rộng/xếp hạng
FTS5, mô hình bộ lập kế hoạch/chỉ mục/DDL của SQL, cùng số học tràn số
nguyên có kiểm tra và duyệt tính toàn vẹn:

- **Tên tệp, vòng đời câu lệnh/bộ cấp phát và khởi tạo thời gian chạy
  (`filename_api`, `finalize`, `free_api`, `get_table_api`, `initialize`)** —
  `filename_api/{filename, uri, engine}` suy dẫn các tệp phụ (sidecar)
  `-journal`/`-wal`/`-mj` và hiện thực
  `sqlite3_uri_{parameter,boolean,int64,key}`;
  `finalize/{action, outcome}` mô hình hóa
  `finalize`/`reset`/`clear_bindings` cùng cơ chế gom gọn lỗi bước cuối dính;
  `free_api/{ptr, engine}` cung cấp theo dõi
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` kèm bảo toàn tay cầm
  khi gặp OOM; `get_table_api/{matrix, engine}` dựng các bảng `ResultMatrix`
  kích thước `(nRow + 1) * nColumn`; còn `initialize/{phase, engine}` điều
  khiển quá trình khởi động hệ thống con `sqlite3_initialize` lũy đẳng.
- **Đăng ký vtable FTS5 và xếp hạng BM25 (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` mã hóa cơ chế kiểm
  soát `iVersion` của `Fts5Api` (`>= 3` cho tokenizer v2) và các bộ đăng ký
  tokenizer cùng hàm phụ trợ có kiểm tra trùng lặp;
  `fts5_ranking_api/{params, score}` mô hình hóa `Bm25Params` (`k1=1.2`,
  `b=0.75`), `idf_rank` đơn điệu, `term_score` chuẩn hóa theo độ dài, và cực
  tính đảo ngược của `bm25()` trong SQLite.
- **Lập kế hoạch truy vấn, phép nối, DDL và siêu dữ liệu chỉ mục
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` chọn `JsLeftThenRightFillup`
  cho `FULL OUTER JOIN` và ghim các cổng đổi thứ tự nối ngoài/CROSS;
  `generated_col_api/{storage, spec}` tách biệt cột sinh `VIRTUAL` với
  `STORED` tiêu thụ đĩa; `having_clause_api/{reference, rule}` cưỡng chế tính
  hợp lệ của `GROUP BY` và hàm tổng hợp;
  `identifier_quote_api/{style, classify}` phân loại các dấu phân giới định
  danh SQL-92, MSSQL và MySQL; còn
  `index_key_sort_api/{nulls_policy, key_column}` cùng
  `index_variants/{kind, descriptor, estimator}` mô hình hóa phân giải
  `NULLS FIRST`/`LAST`, độ bao phủ cột chỉ mục và các hiệu chỉnh chi phí theo
  từng loại.
- **Hình học danh sách trống, phát hiện nhật ký nóng, số học tràn và duyệt
  tính toàn vẹn (`freelist_api`, `hot_journal_detector`,
  `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` tính dung lượng trang gốc với phần đầu 8 byte
  / khe lá 4 byte; `hot_journal_detector/{signal, verdict}` phân loại năm
  trạng thái nhật ký trước khi đọc/phát lại;
  `integer_overflow_api/{policy, arithmetic}` ghép các mặc định
  `OpPromoteReal`/`OpWrap`/`OpError` với kiểm tra tràn `Int64` chính xác bao
  gồm cả `INT64_MIN`; còn `integrity_walker_api/{finding, walker}` xếp hạng
  các phát hiện cấu trúc/logic và định dạng số đếm báo cáo của
  `PRAGMA integrity_check`.

### Các hệ thống con ngắt, vtable I/O, JSON1/JSONB, từ khóa, giới hạn và bộ cấp phát {#interrupt-json-keyword-and-allocator-subsystems}

Mười tám hệ thống con thuần Verum bổ sung bao phủ cơ chế hủy hợp tác, con
trỏ câu lệnh và vtable I/O của VFS, bề mặt đặc tả JSON1/JSONB, từ khóa và
siêu dữ liệu lược đồ SQLite, giới hạn thời gian chạy, sổ đăng ký hàm toán
học, cùng các hook bộ cấp phát tùy chỉnh / tiêm lỗi:

- **Hủy hợp tác, vtable I/O, duyệt câu lệnh và tiêu đề nhật ký
  (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` điều khiển vòng đời
  hủy `ItArmed` → `ItFiring` → `ItServed` và nhịp kiểm tra VDBE;
  `interrupt_deadline/{deadline, engine}` bổ sung hạn chót nano giây kích
  hoạt một lần; `io_methods/{method_set, version}` xác thực năng lực WAL và
  mmap v1/v2/v3 của `sqlite3_io_methods`; `iter/{outcome, cursor, collect}`
  bọc các kết quả `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` trong `StmtCursor` an
  toàn trạng thái kết thúc và các vòng lặp `collect_all`; còn
  `journal_header_api/{constants, header}` xác thực chuỗi ma thuật nhật ký
  rollback 28 byte, kích thước trang/cung từ là lũy thừa của hai, và độ dài
  tiền đồng bộ `0xFFFFFFFF`.
- **Bề mặt đặc tả JSON1 và JSONB (`json1_fn_taxonomy`, `json_each_api`,
  `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` lập danh mục toàn bộ 16 hàm JSON1 cùng
  các cận bậc (arity); `json_each_api/{mode, row_shape}` mô hình hóa đầu ra
  8 cột của `json_each`/`json_tree`; `json_path_api/{segment, path}` cưỡng
  chế tính đúng dạng chỉ bắt đầu từ gốc `$` và các quy tắc đường dẫn cụ thể
  so với ký tự đại diện; `json_subtype/{tag, dispatch}` quản lý lan truyền
  kiểu con `'J'` (`0x4A`); còn `jsonb_binary_format/{element, header}` mã
  hóa/giải mã 13 nibble phần tử JSONB cùng các tiêu đề độ dài 1 byte nội
  tuyến hoặc 1/2/4/8 byte mở rộng.
- **Từ khóa, siêu dữ liệu lược đồ và sổ đăng ký toán học (`keyword_api`,
  `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** —
  `keyword_api/{table, engine}` công khai `sqlite3_keyword_{count,name,check}`
  trên danh sách từ khóa SQLite chuẩn tắc;
  `keyword_conflict_table/{class_, entry}` phân loại từ khóa dành riêng toàn
  phần, dành riêng theo ngữ cảnh và dự phòng theo vị trí ngữ pháp;
  `master_btree_meta/{meta, row}` ánh xạ các chỉ mục `MetaSlot` trong tiêu
  đề (`0..7`, `15`) và các hàng `sqlite_schema` / chỉ mục tự động nội bộ;
  còn `math_fn_package/{kind, registry}` đăng ký 30 hàm toán học dựng sẵn
  của SQLite thuộc 7 nhóm.
- **Giới hạn, lookaside, vtable bộ nhớ tùy chỉnh và tiêm lỗi malloc
  (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` cưỡng chế
  toàn bộ 12 mức trần cứng `SQLITE_LIMIT_*` với ngữ nghĩa truy vấn/hạ
  thấp/kẹp của `sqlite3_limit`; `lookaside_allocator_api/{config, stats}`
  mô hình hóa các khe lookaside 120 KB, tỷ lệ trúng và trạng thái cạn kiệt;
  `mem_methods/{vtable, stats, engine}` kiểm tra tính khả dụng của
  `sqlite3_mem_methods` và `default_roundup` 8 byte; còn
  `malloc_fault_injection/{schedule, engine}` vận hành các lịch trình ENOMEM
  tất định `FsAfterNth`/`FsEveryNth`/`FsAlways`.

### Các hệ thống con VFS/mmap, mutex, pager/pcache, gợi ý bộ lập kế hoạch và prepare {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Mười tám hệ thống con thuần Verum bổ sung bao phủ các chính sách VFS trong
bộ nhớ/mmap, lớp trừu tượng hệ điều hành và mutex, các máy trạng thái
pager/pcache, các tối ưu hóa rào chắn và tiền tố của bộ lập kế hoạch SQL,
danh mục PRAGMA, cùng thiết lập kết nối `sqlite3_prepare` / `open_v2`:

- **Chính sách bộ nhớ/mmap của VFS, khởi tạo hệ điều hành và `open_v2`
  (`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** —
  `memdb_vfs_api/{policy, uri}` theo dõi các giới hạn kích thước tối đa/bất
  biến của memdb và các URI `:memory:` / `file:/memdb`;
  `mmap_region_api/{policy, region}` cưỡng chế các mức trần
  `SQLITE_MAX_MMAP_SIZE` cùng tính bao hàm/chồng lấn vùng;
  `os_init_api/{phase, engine}` điều khiển `sqlite3_os_init` /
  `sqlite3_os_end`; còn `open_v2/{flags, target, result}` xác thực các cờ
  `SQLITE_OPEN_*`, phân giải loại đích và bao bọc kết quả.
- **Trừu tượng hóa mutex và sổ đăng ký câu lệnh (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`
  triển khai 11 mã `MutexClass` của SQLite, trạng thái quyền sở hữu nhanh/đệ
  quy và `NoopMethods`/`TrackingMethods`; `mutex_assertions/{mode, engine}`
  mô hình hóa các khẳng định gỡ lỗi `sqlite3_mutex_held`/`notheld` so với
  thao tác rỗng ở bản phát hành; `next_stmt/{stmt_list, engine}` duyệt các
  câu lệnh kết nối đang sống; `prepare/{flags, request, result}` ghi nhận các
  cờ và kết quả của `sqlite3_prepare[_v2|_v3]`; còn
  `pragma_op_list/{category, names}` lập chỉ mục hệ phân loại PRAGMA chuẩn
  tắc của SQLite.
- **Máy trạng thái pager, trang tràn và toàn bộ ngăn xếp pcache
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** —
  `pager_state_machine/{state, transition}` xác minh các bất biến khóa/ghi
  xuyên suốt cả 7 trạng thái pager; `overflow_page_api/{layout, chain}` tính
  toán phân chia tải trọng nội tuyến so với tràn trang và số trang trong
  chuỗi; `page_struct/{extra, page}` mô hình hóa căn chỉnh `PCACHE_HDRSZ`;
  `pcache_api/{page_slot, cache, engine}` triển khai ghim trang LRU, theo dõi
  trang bẩn và cắt ngắn; `pcache_dirty_list/{state, list}` quản lý việc loại
  bỏ trang bẩn theo MRU/LRU; còn `pcache_methods/{flags, vtable, engine}`
  kiểm soát các yêu cầu cấp phát của `sqlite3_pcache_methods2`.
- **Rào chắn thứ tự nối, chỉ mục từng phần và tối ưu hóa tiền tố LIKE/GLOB
  (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` kết hợp các rào chắn nối cứng và ưu
  tiên trong một lưới bitmap; `partial_index_api/{spec, applicability}` phân
  loại suy luận chỉ mục từng phần (`usable`/`unusable`/`inconclusive`); còn
  `prefix_like_opt/{pattern, range}` trích xuất các tiền tố không chứa ký tự
  đại diện và tính toán cận quét bộ lập kế hoạch nửa mở `[lo, hi)`.

### Các hệ thống con preupdate, định dạng/PRNG, quy tắc bộ lập kế hoạch, kết quả/RETURNING, R-tree và savepoint {#preupdate-planner-result-returning-and-savepoint-subsystems}

Mười tám hệ thống con thuần Verum bổ sung bao phủ hook preupdate, các API
`printf`/PRNG/ngẫu nhiên của SQLite, hàm gọi lại tiến độ VM, phép biến đổi
truy vấn con của bộ lập kế hoạch, tái cơ sở phiên (session rebasing), CTE đệ
quy, giải phóng bộ nhớ, các API kết quả hàm/`RETURNING`, giá trị dòng và
rowid, siêu dữ liệu hình học/chỉ mục R-tree, cùng ngăn xếp điểm lưu
(savepoint):

- **Hook preupdate, hàm gọi lại tiến độ, giải phóng bộ nhớ toàn cục và tái cơ
  sở (`preupdate_api`, `progress`, `release_memory_global`, `rebaser`)** —
  `preupdate_api/{context, value_view}` mô hình hóa ngữ cảnh preupdate
  rowid/cột cho `INSERT`/`DELETE`/`UPDATE` và các bộ bảo vệ truy cập góc nhìn
  giá trị `old`/`new`; `progress/{handler, tick, engine}` kích hoạt hàm gọi
  lại tiến độ mã lệnh VM định kỳ và quyết định ngắt;
  `release_memory_global/{request, engine}` điều khiển hạch toán pool có thể
  thu hồi của `sqlite3_release_memory`; còn
  `rebaser/{config, handle, outcome}` quản lý cấu hình, tay cầm và kết quả tái
  cơ sở xung đột phiên.
- **`printf` của SQLite, ARC4 PRNG và API ngẫu nhiên (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` xử lý các đặc tả
  chuyển đổi SQLite (`%q`/`%Q`/`%w`/`%z`) với trình dựng có giới hạn và hạch
  toán; `prng/{seed, arc4, engine}` cung cấp lượt rút dòng khóa ARC4 tất định
  cùng `reset_prng`; còn `randomness_api/{request, engine}` theo dõi các bước
  chuyển thao tác rỗng, gieo lại mầm và điền đầy của `sqlite3_randomness`.
- **Phép biến đổi truy vấn con của bộ lập kế hoạch và hàng đợi CTE đệ quy
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}` kiểm
  soát việc đẩy lọc WHERE xuống qua các rào chắn `LIMIT`/hàm cửa sổ/`DISTINCT`;
  `query_flattening_rule/{rule, context}` đánh giá 21 điều kiện làm phẳng truy
  vấn con của SQLite; `query_invariant_hoist/{dependency, plan}` tách biệt các
  biểu thức bất biến vòng lặp với biểu thức khả biến để nhấc lên; còn
  `recursive_cte_queue/{mode, queue}` theo dõi hàng đợi công việc BFS/DFS và
  độ sâu cực đại.
- **Kết quả hàm, `RETURNING`, giá trị dòng và rowid (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` xử lý tải trọng `sqlite3_result_*`,
  kiểu con và ghi đè xóa lỗi; `returning_clause_api/{spec, row, engine}` mở
  rộng phép chiếu `RETURNING` (`*`/cột/rowid/biểu thức) và xác thực bậc của
  dòng được phát ra; `row_value_api/{shape, compare}` triển khai kiểm tra bậc
  bộ giá trị, so sánh an toàn null và logic ba giá trị `Tri`; còn
  `rowid_api/{kind, policy}` phân loại các bảng cổ điển, `INTEGER PRIMARY KEY`,
  `AUTOINCREMENT`, và `WITHOUT ROWID` cùng sơ đồ cấp phát.
- **Siêu dữ liệu hình học/chỉ mục R-tree và ngăn xếp savepoint (`rtree_geom`,
  `rtree_index_info`, `savepoint_ops_api`)** —
  `rtree_geom/{verdict, registration}` mã hóa việc cắt tỉa cây con
  `outside`/`partial`/`inside` và sổ đăng ký hàm gọi lại hình học khử trùng
  lặp theo `(name, kind)`; `rtree_index_info/{bbox, node}` tính toán giao
  nhau/phạm vi hộp giới hạn N chiều và ngưỡng phân nhánh trang; còn
  `savepoint_ops_api/{op, stack}` áp dụng tháo cuộn `BEGIN`, `ROLLBACK TO` và
  `RELEASE` trên các ngăn xếp savepoint lồng nhau.

### Các hệ thống con scanstatus, lược đồ/phiên, tắt máy, snapshot, bộ sắp xếp/heap và câu lệnh {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Mười tám hệ thống con thuần Verum bổ sung bao phủ lập hồ sơ `scanstatus_v2`,
di chuyển lược đồ và bộ đếm phiên bản phần đầu, gắn kết phiên và đặt tên bảng
bóng vtab, tắt engine có trật tự và kẹp thời gian ngủ, snapshot WAL và các mức
cô lập, áp lực heap mềm và sắp xếp ngoài, kho lưu trữ SQLAR, nội soi hàm tổng
hợp/câu lệnh, ánh xạ tham số, khớp chuỗi, cùng các bản ghi nhật ký phụ
(sub-journal):

- **Lập hồ sơ scanstatus, di chuyển lược đồ và bộ đếm phiên bản phần đầu
  (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}` mô hình hóa các trường
  `SQLITE_SCANSTAT_*`, yêu cầu nạp phức tạp, kiểm tra hình dạng giá trị và bộ
  đếm đặt lại; `schema_migration_state/{phase, session}` theo dõi quá trình
  xây dựng lại lược đồ 7 pha, các pha khóa ghi và tiến độ dòng/chỉ mục; còn
  `schema_version_api/{counters, engine}` quản lý `schema_version`,
  `user_version`, các số ma thuật `application_id` và bộ bảo vệ chỉ đọc/có thể
  ghi.
- **Tay cầm phiên, quy tắc gắn kết và siêu dữ liệu bảng bóng cho bảng ảo
  (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` điều phối việc gắn bảng, 12 thao tác API
  phiên và kết quả chuẩn hóa; `session_attach_api/{mode, session}` cưỡng chế
  chế độ gắn tường minh/tất cả/lọc và bỏ qua các bảng ảo/WITHOUT ROWID; còn
  `shadow_vtab_meta_api/{fts5_family, rtree_family}` liệt kê các hậu tố bảng
  bóng FTS5 và R-tree cùng quy tắc khởi tạo.
- **Tắt máy có trật tự, kẹp thời gian ngủ và các API snapshot/cô lập WAL
  (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` tháo dỡ 5 hệ thống con theo thứ tự
  ngược với khởi tạo qua các bước vi mô xả/đóng; `sleep_api/{request, engine}`
  xử lý yêu cầu thao tác rỗng và kẹp ngưỡng dưới theo độ mịn tối thiểu;
  `snapshot_api/{handle, op, result}` sắp thứ tự các mốc WAL và chuẩn hóa các
  thao tác `sqlite3_snapshot_*`; còn `snapshot_isolation_api/{handle, level}`
  phân loại bất thường đọc ở mức `READ COMMITTED`, `REPEATABLE READ`, và
  `SERIALIZABLE` cùng danh tính snapshot.
- **Áp lực heap mềm, sắp xếp PMA ngoài, kho lưu trữ SQLAR và nhật ký phụ
  (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` theo dõi mức dùng ngưỡng đỉnh, hàm gọi
  lại áp lực và cơ chế thu hồi/chấp nhận giới hạn cứng;
  `sorter_api/{state, pma, engine}` quản lý các lượt chạy PMA tự tràn ra đĩa
  và xả trộn; `sqlar_api/{compress, entry}` quyết định ngưỡng nén cùng tỉ lệ
  kho lưu trữ tệp/thư mục; còn `subjournal_api/{mark, record}` tính số lượng
  hoàn tác savepoint, mốc cắt ngắn và độ lệch bản ghi nhật ký phụ trên đĩa.
- **Hàm gọi lại tổng hợp, nội soi câu lệnh, khe tham số và khớp chuỗi
  (`stmt_aggregate_api`, `stmt_introspect`, `stmt_param_mapping`,
  `strcmp_api`)** — `stmt_aggregate_api/{callback, lifecycle}` theo dõi các
  hàm gọi lại `xStep`/`xFinal`/`xValue`/`xInverse` dạng thường so với cửa sổ
  và các dòng cửa sổ đang hoạt động;
  `stmt_introspect/{counter, flags, sql_view}` bộc lộ các bộ đếm
  `SQLITE_STMTSTATUS_*`, các cờ `busy`/`readonly`/`explain`, và các góc nhìn
  SQL gốc/đã mở rộng/đã chuẩn hóa; `stmt_param_mapping/{form, mapping}` ánh xạ
  các ký hiệu giữ chỗ `?`/`?NNN`/`:name`/`@name`/`$name` sang các khe đánh số
  từ 1; còn `strcmp_api/{compare, glob, like}` cung cấp phép khớp lặp
  `stricmp`/`strnicmp`, `strglob`, và `strlike` có ký tự thoát.

### Các hệ thống con chương trình con, khung kiểm thử, truy vết, trigger, 2PC và unlock-notify {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Mười tám hệ thống con thuần Verum bổ sung bao phủ chương trình con VDBE, phản
chiếu bảng, khe thư mục tạm/dữ liệu, mã lệnh điều khiển kiểm thử, các khung
kiểm thử hợp nhất, quy tắc hạ mức chế độ an toàn luồng (threadsafe), tách từ
SQL/FTS5, hàm gọi lại truy vết v1/v2, đặc tả trigger, cam kết hai pha (2PC),
thao tác hoàn tác giao dịch, ràng buộc duy nhất/khóa ngoại (FK), kiểu khóa VFS
Unix, phát hiện bế tắc (deadlock) của unlock-notify, và xác thực
`UPDATE ... FROM`:

- **Chương trình con VDBE, phản chiếu bảng, đường dẫn tạm và an toàn luồng
  (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` theo dõi các chương trình con
  của trigger/CTE, phát hiện chu trình giới hạn bằng `RecursionGuard`, và vô
  hiệu hóa khi `DROP TABLE`; `table_metadata/{column_info, query}` kiểm tra
  tính nhất quán tự tăng (autoincrement) và dẫn xuất ái lực kiểu SQLite;
  `temp_path/{slot, engine}` cưỡng chế đóng băng sau `sqlite3_initialize` đối
  với khe tạm/dữ liệu; còn `threadsafe/{mode, engine}` cưỡng chế mô hình đa
  luồng chỉ cho phép hạ mức của SQLite.
- **Mã lệnh điều khiển kiểm thử, khung kiểm thử hợp nhất và bộ tách từ
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}` phân loại 29 mã lệnh `SQLITE_TESTCTRL_*` theo
  mức độ an toàn vận hành; `testing/{coverage, differential, dst, fuzz, test_vectors}`
  tích hợp hạn mức bao phủ pha, bộ so sánh sai khác tập dòng/lỗi, đồng hồ/bộ
  lập lịch/sổ cái tất định, bộ fuzz `PropertyMutator`, và các vector byte;
  `token_kind_api/{kind, properties}` phân nhóm 13 lớp token của bộ phân tích
  từ vựng SQL và các khoảng byte; còn `tokenizer_interface_api/{method, token}`
  mô hình hóa các chế độ `xTokenize` của FTS5 và các luồng token đồng vị trí.
- **Bề mặt truy vết v1/v2 (`trace`, `trace_v1_legacy`, `trace_v2_api`)** —
  `trace/{event, payload, handler}` kết hợp tập bit `TraceMask`, các tải trọng
  stmt/profile/row/close định kiểu, và các đối tượng quan sát `TraceHandler`;
  `trace_v1_legacy/{kind, engine}` duy trì các hook `sqlite3_trace` /
  `sqlite3_profile` đã lỗi thời; còn `trace_v2_api/{mask, callback, engine}`
  theo dõi các chuyển trạng thái bật/tắt `sqlite3_trace_v2` cùng bộ đếm sự kiện
  đã gửi so với bị bỏ.
- **Trigger, 2PC, thao tác hoàn tác và ràng buộc duy nhất/khóa ngoại
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}` mô
  hình hóa các ràng buộc `BEFORE`/`AFTER`/`INSTEAD OF` giữa khung nhìn (view)
  với bảng và khả năng thấy `OLD`/`NEW`; `two_phase_commit_api/{phase, coordinator}`
  điều phối các pha cam kết nhật ký chính/nhật ký phụ đa CSDL và phục hồi sau
  sự cố; `txn_rollback_ops/{mode, op, outcome}` mã hóa cơ chế khóa
  `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` cùng các kết quả giao dịch; còn
  `unique_constraint_api/{kind, fk_action, constraint}` nắm bắt ngữ nghĩa
  `PRIMARY KEY`/`UNIQUE`, năm hành động tham chiếu, và kiểm tra bậc của khóa
  ngoại tổ hợp.
- **Kiểu khóa VFS Unix, kiểm tra bế tắc unlock-notify và `UPDATE ... FROM`
  (`unix_vfs_lock_style`, `unlock_notify`, `update_from_api`)** —
  `unix_vfs_lock_style/{style, decision}` phân giải cơ chế khóa
  `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` từ năng lực hệ thống tệp và các ghi
  đè `unix-none`; `unlock_notify/{request, engine}` theo dõi đồ thị chờ
  (waits-for), từ chối chu trình tự chờ/bắc cầu với `SQLITE_LOCKED` (`6`), và
  xả danh sách bên chờ khi bên chặn giải phóng; còn `update_from_api/{source, spec}`
  kiểm tra các loại nguồn và từ chối cập nhật đích có tự nối (self-join).

### Các hệ thống con upsert, mô hình giá trị/VDBE, bất biến, VFS/vtab, WAL2/checkpoint và WHERE/cửa sổ {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Hai mươi ba hệ thống con thuần Verum bổ sung hoàn thiện bề mặt danh mục
`u..z` trải rộng trên UPSERT, UTF-16, VACUUM INTO, các mô hình `sqlite3_value`
và thanh ghi, các bất biến cấu trúc thuần, các API phiên bản/VFS/SHM, siêu dữ
liệu khung nhìn/bảng ảo, lập kế hoạch WAL2/khung WAL/checkpoint, mô hình hóa
chi phí WHERE, đường dẫn VFS Win32, phân vùng cửa sổ và các khung argv
`xFilter`:

- **UPSERT, UTF-16, `VACUUM INTO`, và mô hình `sqlite3_value` / thanh ghi VDBE
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  mô hình hóa các đích và hành động `ON CONFLICT`; `utf16_codec/{byte_order, codec}`
  mã hóa/giải mã đơn vị `u16` LE/BE và hoán đổi cặp;
  `vacuum_into_api/{mode, spec}` tách biệt xây dựng lại tại chỗ độc quyền khỏi
  `VACUUM INTO` đồng thời; `value_api/{datatype, value, engine}` và
  `value_dup_api/{handle, registry}` cung cấp các hàm truy cập
  `sqlite3_value_*` cùng cơ chế nhân bản an toàn trước lỗi giải phóng kép; còn
  `vdbe_register_model/{kind, flags, cell}` cưỡng chế các bit quyền sở hữu bộ
  đệm `MEM_*` loại trừ lẫn nhau.
- **Các bất biến cấu trúc và sổ đăng ký phiên bản/VFS/SHM (`verify`,
  `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  ghim các bất biến về thứ tự/độ lấp đầy B-tree, tính hợp lệ tiêu đề tệp, biên
  phép nối/tổng hợp, dàn thẻ VDBE và phục hồi WAL;
  `version_api/{identity, compile_option, engine}` phục vụ `sqlite3_libversion`
  và các tùy chọn biên dịch `SQLITE_*` không phân biệt chữ hoa/thường;
  `vfs_api/{entry, registry}` quản lý đăng ký VFS và thăng hạng mặc định;
  `vfs_xshm_methods/{method, lock_op}` xác thực các khoảng khóa
  `SQLITE_SHM_*` 8 khe; còn `win32_vfs_paths/{kind, prefix}` xử lý gắn tiền tố
  đường dẫn dài `MAX_PATH` trên Win32 (`\\?\` / `\\?\UNC\`).
- **Biến thể khung nhìn và siêu dữ liệu/điều phối bảng ảo (`view_variants_api`,
  `virtual_column_api`, `vtab_collation`, `vtab_in`, `vtab_module`,
  `xfilter_argv_api`)** — `view_variants_api/{scope, spec}` theo dõi các phạm
  vi khung nhìn `main`/`temp`/gắn kèm; `virtual_column_api/{kind, spec}` tách
  biệt cột thường, `HIDDEN` và cột sinh `VIRTUAL`/`STORED`;
  `vtab_collation/{lookup, engine}` phân giải bộ đối chiếu theo từng ràng buộc
  với phương án dự phòng `BINARY`; `vtab_in/{mode, registry}` theo dõi trạng
  thái truy vấn/cam kết/hoàn nguyên của `sqlite3_vtab_in`;
  `vtab_module/{method_set, version}` xác thực các khe bảng ảo bắt buộc và tính
  nhất quán `iVersion` 1–4; còn `xfilter_argv_api/{slot, frame}` kiểm tra các
  khung đẩy xuống `LIMIT`/`OFFSET`.
- **Chế độ WAL2 khe kép, bố cục khung WAL và kế hoạch checkpoint
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** — `wal2_mode_api/{slot, engine}`
  điều phối luân chuyển `wal-0`/`wal-1` đơn bộ ghi và xả checkpoint;
  `wal_frame_layout/{constants, file_header, frame_header}` xác thực tiêu đề
  tệp 32 byte, tiêu đề khung 24 byte, giá trị magic, kích thước trang và salt;
  còn `walblock/{mode, result, engine}` dựng các kế hoạch từng bước cho các
  checkpoint `PASSIVE`, `FULL`, `RESTART` và `TRUNCATE`.
- **Hạng tử lập kế hoạch WHERE, mô hình hóa chi phí log-est và phân vùng cửa sổ
  (`where_clause_term_api`, `where_loop_cost_model`, `window_partition_api`)**
  — `where_clause_term_api/{operator, term, clause}` phân loại các hạng tử dùng
  được chỉ mục (sargable), phạm vi con trỏ và đẳng thức nối;
  `where_loop_cost_model/{logest, loop_}` tính toán chi phí ước lượng log dấu
  phẩy tĩnh và tính trội giữa các vòng lặp; còn
  `window_partition_api/{boundary, runner}` phát hiện ranh giới phân vùng và
  theo dõi số dòng theo từng phân vùng.

### Các hệ thống con ái lực, ràng buộc, bitvec, ô B-tree, changeset, checkpoint, đối chiếu và cam kết {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Hai mươi hai hệ thống con thuần Verum bổ sung trong danh mục `a..c` bao phủ
ái lực kiểu SQLite, hạn chế `ALTER TABLE`, `ATTACH`/`DETACH` và hook ủy quyền
(authorizer), ràng buộc tham số/blob/văn bản/zeroblob, bitvec của pager và
tiêu đề ô B-tree, chính sách áp dụng và mã thao tác changeset, dải khung
checkpoint, tổng kiểm tệp, khe dữ liệu máy khách, bộ đối chiếu, các hàm truy
cập nguồn gốc cột/UTF-16, thông báo cam kết hai pha, danh mục tùy chọn biên
dịch và suy diễn cột `CREATE TABLE`:

- **Ái lực, sửa đổi lược đồ, `ATTACH`/`DETACH` và hook ủy quyền
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` triển khai
  quy tắc ái lực không phân biệt hoa thường theo SQLite §3.1, tính tương thích
  STRICT và độ ưu tiên ép kiểu; `alter_table_api/restriction` phân loại các
  trường hợp từ chối lược đồ cho `ADD COLUMN` và `DROP COLUMN`;
  `attach_detach_api/{directive, engine}` cưỡng chế bí danh dành riêng
  `main`/`temp`, giới hạn gắn kết và tra cứu không phân biệt hoa thường; còn
  `authorizer_api/{decision, engine}` mô hình hóa các phán quyết chặn bước
  chuẩn bị `SQLITE_OK`/`DENY`/`IGNORE` và trạng thái khe.
- **Ràng buộc tham số, blob, văn bản và zeroblob (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` xác thực kích thước blob 32-bit v1
  (`INT32_MAX`) và 64-bit v2 rồi ánh xạ vi phạm sang
  `SQLITE_RANGE`/`MISUSE`/`TOOBIG`; `bind_parameter_api/{descriptor, table}`
  ánh xạ các tham số `?`/`?NNN`/`:name`/`@name`/`$name` sang các khe đánh số
  từ 1; `bind_text_v2/{spec, engine}` cưỡng chế số byte chẵn cho các ràng buộc
  UTF-16; còn `bind_zeroblob/{spec, engine}` kẹp các kích thước v1 âm về blob
  có độ dài bằng 0 và áp đặt biên `LimitBudget` của kết nối lên các ràng buộc
  v2.
- **Bitvec và phân tích ô B-tree (`bitvec_api`, `bitvec_test_api`,
  `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}` mô hình hóa các nút
  lá 512 byte (4096 bit), nút băm 125 mục và thăng cấp tại 126 phần tử lên nút
  nội bộ; `bitvec_test_api/{bitvec, harness}` điều phối lịch trình
  set/clear/reset trên `PagerBitmap` làm tròn theo byte cùng bộ đếm trùng
  lặp/trượt; còn `btree_cell_parse_api/{cell_kind, parsed}` xác thực byte loại
  trang (`0x0D`/`0x05`/`0x0A`/`0x02`), chuỗi tràn và các bất biến cấu trúc.
- **Chính sách/mã thao tác changeset, checkpoint, tổng kiểm và dữ liệu máy
  khách (`changeset_apply_policy`, `changeset_op_codes`,
  `checkpoint_frame_range`, `cksm_file`, `client_data`)** —
  `changeset_apply_policy/{flags, policy}` theo dõi các bit
  `SQLITE_CHANGESETAPPLY_*` và kết quả theo từng xung đột;
  `changeset_op_codes/{conflict, row_op}` ánh xạ các lý do xung đột (1–5),
  cách xử lý (`OMIT`/`REPLACE`/`ABORT`) và thao tác hàng
  (`INSERT`/`UPDATE`/`DELETE`); `checkpoint_frame_range/{range, session}` xả
  các dải khung đóng đánh số từ 1 qua các pha sao chép/đồng bộ/cắt ngắn/hoàn
  tất; `cksm_file/{status, engine}` điều phối các lượt kiểm tra byte dự trữ và
  lỗi hỏng dữ liệu của `SQLITE_FCNTL_CKSM_FILE`; còn `client_data/registry`
  lưu trữ các khe tay cầm có tên theo từng kết nối kèm hàm hủy giải phóng.
- **Bộ đối chiếu, siêu dữ liệu cột/UTF-16, cam kết pha hai, tùy chọn biên dịch
  và mặc định `CREATE TABLE` (`collation_policy_api`, `column_origin`,
  `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`
  triển khai `BINARY`, `NOCASE` gấp chữ hoa/thường ASCII và `RTRIM` cắt bỏ
  khoảng trắng cuối; `column_origin/{info, engine}` và
  `column_text16/{view, engine}` phơi bày siêu dữ liệu nguồn gốc cột cùng các
  hàm truy cập byte/đơn vị mã UTF-16; `commit_phasetwo/{phase, engine}` theo
  dõi các chuyển trạng thái của `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`);
  `compile_option_detail/{category, flags}` lập chỉ mục không phân biệt hoa
  thường các cờ biên dịch `SQLITE_*` quen thuộc; còn
  `create_table_default_cols/{implicit, infer}` xử lý các bí danh
  `rowid`/`_rowid_`/`oid` và khử trùng tên `_N` cho `CREATE TABLE ... AS SELECT`.

### Tham chiếu liên CSDL, bảng ảo CSV/dbpage/declare, tay cầm DB, DQS, EQP/EXPLAIN, bộ lập kế hoạch biểu thức và các hệ thống con mã mở rộng {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Hai mươi mốt hệ thống con thuần Verum bổ sung hoàn thiện danh mục đa tệp
`c..e` trải rộng trên phân giải lược đồ liên cơ sở dữ liệu, khai báo bảng ảo
CSV/`sqlite_dbpage`/vtab, gợi ý con trỏ, siêu dữ liệu đối tượng tệp và tay
cầm DB, giải phóng bộ nhớ lookaside, giá trị mặc định, khóa ngoại trì hoãn,
hàm hủy ràng buộc, chuỗi đặt trong dấu ngoặc kép, lập kế hoạch gỡ mô-đun,
định dạng `EXPLAIN`/`EXPLAIN QUERY PLAN`, callback hàng của exec, gập hằng/
khử tương quan/đánh chỉ mục/độ ưu tiên biểu thức và phép chiếu mã kết quả mở
rộng:

- **Tham chiếu liên CSDL, gợi ý con trỏ, tay cầm DB, đối tượng tệp và giải
  phóng bộ nhớ (`cross_db_ref_api`, `cursor_hint_codes`,
  `database_file_object`, `db_handle`, `db_release_memory_api`)** —
  `cross_db_ref_api/{reference, resolver}` phân giải các bảng có định danh đủ
  và không định danh theo thứ tự `main → temp → attached`;
  `cursor_hint_codes/{flag, hint}` mã hóa các bit tìm kiếm/nạp hàng loạt
  `BTREE_*` cùng gợi ý phạm vi/cờ; `database_file_object/{handle, registry}`
  và `db_handle/{handle, engine}` phơi bày ánh xạ lược đồ sang tệp cùng các
  hàm truy cập `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`; còn
  `db_release_memory_api/{lookaside, engine}` xả các slab lookaside kích
  thước cố định song song với các byte bộ đệm trang có thể giải phóng.
- **Tùy chọn/bộ bảo vệ/khai báo bảng ảo và kế hoạch gỡ mô-đun (`csv_vtab_api`,
  `dbpage_vtab_api`, `declare_vtab_api`, `drop_modules`)** —
  `csv_vtab_api/{options, schema}` mô hình hóa các tùy chọn ký tự phân cách/
  trích dẫn CSV và suy diễn `CREATE TABLE x(c0 TEXT, ...)`;
  `dbpage_vtab_api/{row, write_guard}` cưỡng chế các bộ bảo vệ ghi chỉ đọc,
  `writable_schema` trang 1 và giao dịch đang hoạt động;
  `declare_vtab_api/{declaration, engine}` xác thực các khai báo bảng ảo
  `CREATE`; còn `drop_modules/{keep_list, plan}` phân hoạch các mô-đun đã
  đăng ký thành tập giữ lại và tập gỡ bỏ quanh `recommended_safe_keep`.
- **Giá trị mặc định, khóa ngoại trì hoãn, hàm hủy và chuỗi dấu ngoặc kép
  (`default_value_api`, `deferred_fk_api`, `destructor_api`,
  `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`
  phân biệt các hằng thời gian chạy `CURRENT_*`, hằng văn bản và các biểu thức
  không được phép trong `ADD COLUMN`;
  `deferred_fk_api/{constraint_mode, violation_set}` theo dõi thực thi khóa
  ngoại theo câu lệnh so với lúc cam kết cùng số lượng vi phạm đang chờ;
  `destructor_api/{kind, engine}` mô hình hóa các con trỏ `SQLITE_STATIC`/
  `SQLITE_TRANSIENT`/`DCustom` và thống kê lượt gọi; còn
  `double_quoted_string_api/{context, resolver}` cưỡng chế các quy tắc dự
  phòng DQS phòng thủ/kiểu cũ đồng thời từ chối DQS kiểu cũ trong `PRAGMA`.
- **Đầu ra kế hoạch truy vấn / opcode, callback của exec và mã kết quả mở rộng
  (`eqp_node_emitter`, `exec_row_callback`, `explain_opcode_dump`,
  `extended_codes`)** — `eqp_node_emitter/{node, render}` theo dõi độ sâu nút
  `EXPLAIN QUERY PLAN` chống vòng lặp và kết xuất cây thụt lề `|--`;
  `exec_row_callback/{row, verdict}` kiểm tra số cột hàng callback và ánh xạ
  giá trị trả về khác 0 sang `SQLITE_ABORT` (`4`);
  `explain_opcode_dump/{row, formatter}` định dạng các hàng `EXPLAIN` tám cột
  ngăn cách bằng dấu gạch đứng; còn `extended_codes/{state, engine}` chiếu mã
  lỗi mở rộng hoặc che mặt nạ về mã 8-bit chính khi bị tắt.
- **Gập hằng biểu thức, khử tương quan, chỉ mục biểu thức và độ ưu tiên toán
  tử (`expr_const_folding`, `expr_decorrelation`, `expr_index_api`,
  `expr_precedence_api`)** — `expr_const_folding/{level, classify}` đánh giá
  dàn giao gập hằng bốn tầng và tính đủ điều kiện đẩy ra ngoài vòng lặp hàng;
  `expr_decorrelation/{position, eligibility}` phân loại các phán quyết khử
  tương quan cho truy vấn con semi-join, anti-semi-join, vô hướng và `FROM`;
  `expr_index_api/{expr_key, spec}` tách biệt chỉ mục thường, hỗn hợp và thuần
  biểu thức; còn `expr_precedence_api/{op, level}` mã hóa 32 toán tử biểu thức
  của SQLite qua 11 tầng ưu tiên và tính kết hợp trái/phải/không kết hợp.

### Các danh mục cờ VFS và đơn tệp `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

Năm danh mục cờ VFS L0 và ba mươi bốn danh mục đơn tệp `a..c` mở rộng độ bao
phủ tuân thủ trên trình thông dịch cho các mặt nạ bit C-API của SQLite, cổng
PRAGMA, quy tắc cân bằng/tìm kiếm B-tree, hàm truy cập tham số/cột và trình
đánh giá biểu thức SQL:

- **Các danh mục cờ VFS L0 (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — mã hóa `SQLITE_ACCESS_*`, các lớp kích thước
  ghi nguyên tử `SQLITE_IOCAP_*`, chuyển trạng thái nâng cấp §7.4
  `SQLITE_LOCK_*`, làm tròn vùng 32 KiB / khóa `SQLITE_SHM_*` 8 khe và các mặt
  nạ bit `SQLITE_SYNC_*`.
- **Các danh mục hàm tổng hợp, ràng buộc, sao lưu, tự động tăng và Bloom
  (`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`,
  `autoincrement_register_api/register_`, `backup_attach_api/init_spec`,
  `bind_clear_api/engine`, `bind_parameter_count_api/count`,
  `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`,
  `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`,
  `clear_bindings_api/clear`)** — ghim chặt cấp phát khe tổng hợp, điều phối
  `xStep`/`xFinal`/`xValue`/`xInverse` của hàm cửa sổ, trần `AUTOINCREMENT`
  đơn điệu, kiểm tra tay cầm khởi tạo sao lưu, quy tắc đếm/chỉ mục/tên/xóa/hàm
  hủy con trỏ tham số và heuristic FPR của bộ lọc Bloom.
- **Cân bằng/tìm kiếm B-tree, lùi thời gian chờ khi bận và bảng ảo `carray()`
  (`btree_balance_invariant/invariant_`, `btree_balance_strategy/strategy`,
  `btree_seek_op_codes/op`, `busy_retry_policy/schedule`,
  `carray_vtab_api/vtab`)** — kiểm tra bảy bất biến B-tree, lựa chọn chiến
  lược `balance_quick`/`deeper`/`nonroot`, phép đảo ngược tìm kiếm
  `EQ`/`GE`/`LE`/`GT`/`LT`, lịch trình xử lý bận mặc định 12 bước và kiểm tra
  kiểu phần tử cùng bộ lọc của `carray()`.
- **Cổng kiểm soát và định cỡ PRAGMA (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — bao phủ
  các giá trị magic ASCII BE tại độ lệch 68 của `application_id`,
  `auto_vacuum` trên CSDL rỗng, cảnh báo `automatic_index` của bộ lập kế
  hoạch, phép tính `cache_size` theo trang/KiB, gập chữ hoa/thường ASCII cho
  `LIKE`, `SQLITE_CORRUPT` (`11`) của `cell_size_check` và phân giải tính khả
  dụng của `compile_options`.
- **Biểu thức SQL, hàm truy cập cột, SELECT hợp chất và hành động xung đột
  (`between_op_api/rewrite`, `case_when_api/shape`, `char_fn_api/fn_`,
  `check_tri_valued_api/verdict`, `column_count_api/count`,
  `column_decltype_api/decltype`, `column_origin_name_api/trace`,
  `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — bao phủ `BETWEEN`/`CHECK` ba giá trị
  (`275`), tính có thể null của `CASE`, bậc đối số của
  `char`/`unicode`/`hex`/`unhex`, ép kiểu số cột/decltype/nguồn gốc/kiểu, nối
  chuỗi `UNION`/`INTERSECT`/`EXCEPT`, bỏ qua NULL của `concat_ws` và các mã
  `ON CONFLICT` (`ROLLBACK`..`REPLACE`).

### Các danh mục đơn tệp `d..j` {#d-j-single-file-catalogue-subsystems}

Bốn mươi danh mục đơn tệp `d..j` mở rộng độ bao phủ tuân thủ trên trình thông
dịch cho tự khảo sát kết nối, máy trạng thái PRAGMA và chế độ nhật ký, xác
thực DDL/FK, quy tắc biểu thức/gợi ý của bộ lập kế hoạch và các hàm dựng sẵn
SQL/FTS5/JSON1:

- **Tự khảo sát kết nối, lỗi và giải phóng bộ nhớ
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — ghim chặt các pha `sqlite3_data_count`,
  `cacheflush` trang bẩn, tên tệp lược đồ và lý do chỉ đọc, ngưỡng giải phóng
  bộ nhớ đệm theo từng kết nối, bộ bảo vệ ghi `dbpage`, 13 mã lệnh
  `SQLITE_DBSTATUS_*`, độ lệch byte lỗi SQL cùng tra cứu `errstr` chính/mở
  rộng, và vòng đời con trỏ `sql`/`expanded_sql`/`normalized_sql`.
- **Cổng PRAGMA, chế độ nhật ký và vacuum tăng dần
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** — bao
  phủ phát hiện cam kết bên ngoài, cổng `foreign_keys` và
  `defer_foreign_keys` theo phạm vi giao dịch, khuyến nghị phân mảnh danh
  sách trống, kẹp bước `incremental_vacuum(N)`, sáu hồ sơ `journal_mode`, lập
  kế hoạch chuyển đổi khóa độc quyền WAL/rollback và cắt ngắn
  `journal_size_limit` sau cam kết.
- **DDL/DML, khóa ngoại, khung nhìn và động từ xung đột
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — kiểm thử phân tích kiểu khai báo `(N, M)`
  có bão hòa khi tràn, phân hoạch tập giữ lại `sqlite3_drop_modules`, kiểm
  tra `DROP VIEW [IF EXISTS]`, thứ tự ghi trigger/FK 7 pha, các hàng
  `PRAGMA foreign_key_check` và động từ xung đột `INSERT OR` (`1..5`).
- **Biểu thức, gợi ý bộ lập kế hoạch, hằng và băm định danh
  (`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`,
  `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`,
  `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`,
  `index_scan_hint_api/flag`)** — xác thực các đơn vị và bộ bổ trợ ngày giờ,
  ái lực biểu thức §4.2 cùng độ ưu tiên mang theo `COLLATE`, chiến lược vật
  chất hóa truy vấn con `IN`, bộ bảo vệ lớp lưu trữ REAL so với INTEGER,
  `HashTable` ASCII không phân biệt hoa thường, gợi ý
  `INDEXED BY`/`NOT INDEXED` và mặt nạ bit gợi ý quét.
- **Hàm SQL, hàm tổng hợp JSON, FTS5 và bảng ảo
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — bao phủ các đặc
  tả `%q`/`%Q` của `printf`/`format`, 13 hàm gọi lại phụ trợ FTS5 và kết xuất
  kết quả khớp `offsets()`, giá trị mặc định và chiều của `generate_series`,
  rút gọn khoảng chỉ mục `LIKE`/`GLOB`, `iif()` ba giá trị và các bộ tích lũy
  `json_group_array`/`json_group_object` kiểu con `'J'` (`0x4A`).

### Các danh mục đơn tệp `j..r` {#j-r-single-file-catalogue-subsystems}

Bốn mươi danh mục đơn tệp `j..r` mở rộng độ bao phủ tuân thủ trên trình thông
dịch cho ngữ nghĩa hợp nhất/trình duyệt JSON1, các quy tắc NULL/số học/sắp
xếp SQL, các công tắc độ bền vững và cô lập của PRAGMA, ngân sách
pager/bộ đệm/mmap và các hợp đồng C-API mở/chuẩn bị/chỉ đọc:

- **JSON1, từ khóa, toán tử SQL và hàm trợ giúp NULL/số học
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — bao phủ các phán quyết merge-patch RFC 7396, trình duyệt 8 cột
  `json_each`/`json_tree`, 147 từ khóa SQLite và khuyến nghị đặt dấu nháy, xác
  thực `LIKE ESCAPE`, bộ bảo vệ tràn số `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`,
  đánh giá `NULLIF`/`COALESCE`/`IFNULL`, ép kiểu ái lực NUMERIC và phân tích
  hằng thập phân/`0x`/`0b`/khoa học.
- **Đối chiếu, sắp xếp, độ dài byte và hàm dựng sẵn PRNG
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — xác thực phép
  gập byte `NOCASE` ASCII so với chính sách ngôn ngữ địa phương ICU, độ rộng
  kiểu tuần tự của `octet_length()` (bao gồm biên 8 byte của `Int64.MIN`),
  `ORDER BY` `NULLS FIRST`/`LAST` và kiểm tra chỉ số cột, các ngưỡng gieo/gieo
  lại hạt giống `sqlite3_randomness`, và kẹp giá trị `random()`/`randomblob(n)`.
- **Cổng PRAGMA, công tắc bật/tắt và chính sách độ bền vững
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — kiểm thử các
  phép viết lại `legacy_alter_table`, các phiên bản định dạng lược đồ `1..4`,
  `locking_mode` WAL không dùng SHM và chuyển đổi lười, giới hạn mẫu
  `analysis_limit`, đảo trạng thái `foreign_keys` trì hoãn ở ranh giới giao
  dịch, mặt nạ bit `optimize`, cổng `SQLITE_READONLY` (`8`) của `query_only`,
  các bậc bền vững `OFF`..`EXTRA` của `synchronous`, và quy tắc bộ đệm dùng
  chung/WAL của `read_uncommitted`.
- **Bộ nhớ, bộ đệm trang, mmap, điều nhịp sao lưu và ghi ngược
  (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — ghim chặt định tuyến lookaside nhỏ/lớn
  tách biệt, làm tròn kích thước trang và trần `mmap_size`, tính toán điều
  nhịp và ETA của `sqlite3_backup_step`, số trang `cache_size` `-2000` KiB,
  xác thực `page_count` lũy thừa của hai (`512..65536`), và ngân sách ghi
  ngược theo xô token.
- **Cờ mở/chuẩn bị, mutex, nhịp tiến độ và chế độ chỉ đọc
  (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — bao phủ 14 lớp `SQLITE_MUTEX_*`, 11 cờ
  `SQLITE_OPEN_*` và kiểm tra xung đột chế độ, duyệt phần đuôi chú thích/khoảng
  trắng SQL, cờ ghim `SQLITE_PREPARE_*`, các nhịp `sqlite3_progress_handler`
  (`SQLITE_INTERRUPT = 9`), 7 mã mở rộng `SQLITE_READONLY_*`, và phân giải dự
  phòng `-shm` ở chế độ chỉ đọc.

### Các danh mục đơn tệp `r..z` {#r-z-single-file-catalogue-subsystems}

Sáu mươi tư danh mục đơn tệp `r..z` cuối cùng hoàn thiện độ bao phủ tuân thủ
trên trình thông dịch cho toàn bộ bề mặt danh mục
`core.database.sqlite.native`:

- **Trigger, PRAGMA, độ bền vững và thiết lập temp/WAL
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — ghim chặt giới hạn độ sâu trigger
  đệ quy (`SQLITE_TOOBIG = 18`), vô hiệu hóa cookie lược đồ `u32`,
  `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), rủi ro WAL/rollback của
  `synchronous`, phân giải nơi lưu trữ `temp_store`, di trú `user_version` tại
  độ lệch 60, mức tiết kiệm cắt ngắn `VACUUM`, và đặt lại `wal_autocheckpoint`
  1000 khung.
- **Vòng đời câu lệnh, scanstatus, đo từ xa và trạng thái giao dịch
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — kiểm thử 8 mã lệnh
  `SQLITE_SCANSTAT_*` và 9 mã lệnh `SQLITE_STMTSTATUS_*`, các phép thăm dò
  câu lệnh bận/hết hạn/EXPLAIN/chỉ đọc, bộ phân loại errno POSIX và Windows,
  bộ đếm thay đổi hàng 64-bit có bão hòa 32-bit, mặt nạ `SQLITE_TRACE_*`,
  nâng cấp `txn_state` đa lược đồ, và phạm vi cơ sở dữ liệu `update_hook`.
- **Bộ lập kế hoạch, thống kê, truy vấn con, bộ sắp xếp và chương trình con
  VDBE (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — xác thực ảnh chụp trước/sau `RETURNING`,
  quét chỉ mục đảo ngược, lượt tràn đĩa và trộn của bộ sắp xếp K nhánh, các
  hàng và blob mẫu `sqlite_stat1`/`sqlite_stat4`, cân bằng nhường/tiếp tục
  coroutine, chiến lược làm phẳng/vật chất hóa/coroutine cho truy vấn con, các
  yếu tố chặn cắt ngắn `DELETE`, làm phẳng `UNION ALL`, và ngăn xếp lời gọi
  chương trình con VDBE.
- **Giá trị, mã hóa, bộ dựng, hàm SQL và tham số URI
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — bao phủ
  tra cứu `regexp(pattern, subject)`, kiểu con `'J'`/`'B'` và
  `SUBTYPE_NOCHANGE`, kiểu tuần tự bản ghi `0..13+`, ngữ nghĩa UTF-8 và
  `TOOBIG` (`18`) của `sqlite3_str`, `string_agg`, bộ giải mã `Int64` nghiêm
  ngặt và tham số URI, `unixepoch()`, xác thực UTF-8 theo RFC 3629, thẻ kiểm
  toán `frombind`, và đối khớp `value_pointer` định kiểu.
- **Cấu hình C-API, ủy quyền, ảnh chụp, đồng hồ/PRNG VFS và zeroblob
  (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — ghim chặt 33 mã
  hành động ủy quyền, lớp bọc bộ đệm dùng chung và heap mềm đã lỗi thời, so
  sánh salt ảnh chụp WAL, 20 công tắc `SQLITE_DBCONFIG_*` (`1000..1019`), định
  dạng phiên bản `3045002`, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`, và
  vùng hiện thực hóa `zeroblob`.
- **Giao thức bảng ảo, mã lệnh điều khiển tệp và rào chắn SHM
  (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — xác thực 16
  mã lệnh `SQLITE_INDEX_CONSTRAINT_*`, chế độ `DISTINCT` `0..3`,
  `vtab_in_first`/`_next` dạng luồng, hành động bỏ qua `vtab_nochange`, nạp
  chồng `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`,
  phân loại `xUpdate`, 40 mã lệnh `SQLITE_FCNTL_*`, và rào chắn kiểm tra kép
  `xShmBarrier` theo `MoSeqCst`.

## Cách một lệnh INSERT vận hành (từ dưới lên) {#how-an-insert-flows-bottom-up}

Để chốt lại «engine thực sự làm gì»:

1. **L7** nhận `db.execute("INSERT INTO t VALUES (1)")`. Cổng
   năng lực kiểm tra kết nối phải là `CmWrite` hoặc `CmAdmin`.
2. **L6** chiếm bộ đệm câu lệnh đã chuẩn bị; nếu câu SQL chưa được
   lưu đệm, gọi `compile(sql)` trên **L5**.
3. **L5.lexer** tách các token `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`,
   `)`.
4. **L5.parser** lắp ghép `SqlStatement.SInsert(InsertStmt { … })` vào
   AST.
5. **L5.resolver** gắn `t` với ID bảng trong bộ đệm lược đồ, phân giải
   kiểu cột, áp dụng ái lực cho hằng `1`.
6. **L5.planner** chọn «đường dẫn rowid» (không cần chỉ mục cho một phép chèn
   giá trị hằng đơn lẻ) và tạo ra một kế hoạch nhỏ.
7. **L5.codegen** phát ra một `VdbeProgram` gồm các opcode bao gồm
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** khởi tạo hạt giống con trỏ từ kết nối; **L4.interpreter**
   chạy `step()` cho đến khi gặp `Done` hoặc `ExecError`.
9. **L4.opcodes** (`Insert`) ghi vào kho lưu trữ hàng của con trỏ hoặc, đối
   với các con trỏ dựa trên trang thông qua `cursor_btree_bridge`, gọi
   `op_insert` trên trang lá đã hiện thực hóa (trả về lỗi thay vì tách trang
   nếu trang lá bị tràn).
10. Khi lưu xuống đĩa, các trang bẩn đi qua **L1.page_cache**,
    **L1.pager** (khung WAL hoặc nhật ký rollback) và **L0.posix_vfs**
    (`pwrite` + `fsync`) khi commit.
11. **L4** trả về `Done` cho **L6**, tầng này ghi trả lại các vị trí con trỏ
    và các thao tác ghi hàng đang chờ về kết nối.
12. **L7** ánh xạ `Done` thành `Result.Ok(())`.

Nếu bất kỳ bước nào thất bại tại L1..L4, lỗi sẽ nổi ngược lên dưới dạng `ExecError(code,
msg)`, được L6 bao gói thành `StmtError`, và L7 đưa ra bề mặt dưới dạng
`SqliteApiDbError.DbStmtError(_)` (hoặc một trong các biến thể L7 cụ thể hơn nếu
mã lỗi khớp với một lớp quen thuộc — `SqliteApiDbError.DbConstraint`,
`SqliteApiDbError.DbBusy`, `SqliteApiDbError.DbReadonly`). Tầng bộ điều hợp trong
`core.database.sqlite.error` ánh xạ các biến thể L7 nội bộ đó sang các biến thể
`DbError.Adapter` và `DbError.QueryFailed` chung của Spindle.

### Khả năng dẫn xuất khóa mã hóa {#encryption-kdf-capabilities}

Mã hóa ở mức trang thuộc `core.database.sqlite.native.encryption.kdf` tách biệt **khả năng KDF ngữ nghĩa** khỏi tính đầy đủ của kho lưu trữ:

| Thuật toán | Hàm tạo | `capability()` | Hành vi của `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Sao chép khóa do bên gọi cung cấp khớp với `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Dẫn xuất khóa qua RFC 8018 PBKDF2-HMAC-SHA256 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Kiểm tra các cận tham số và trả về `KdfError.KeUnsupported(...)` mà không dự phòng âm thầm |

Hãy truy vấn `supported_kdf_names()` hoặc `kdf_capability_by_name(&name)` trước khi mở cơ sở dữ liệu được mã hóa khi hiển thị các lựa chọn KDF cho bên gọi:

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

Các mô-đun anh em dưới `core.database.sqlite.native.encryption` đảm nhiệm việc lựa chọn trang, xoay vòng khóa và đóng khung AEAD:

- **`encryption.policy`** — `EncryptionPolicy` chọn mã hóa mọi trang (`EpEncryptAll`), các trang người dùng `>= 2` trong khi giữ phần đầu SQLite ở trang 1 có thể đọc được (`EpUserPagesOnly`), hoặc không mã hóa trang nào (`EpNone`) thông qua `should_encrypt`.
- **`encryption.key_ring`** — `KeyRing` theo dõi vật liệu khóa đang hoạt động và khóa lịch sử qua các lần xoay vòng: `install` đóng cửa sổ hiệu lực của khóa đang hoạt động trước đó và trả về một `key_id` đơn điệu, `lookup` phân giải các khóa lịch sử để giải mã trong quá trình xoay vòng, và `retire` chỉ loại bỏ các khóa lịch sử đồng thời từ chối thu hồi khóa hiện đang hoạt động.
- **`encryption.cipher`** — Các hiện thực `PageCipher` bao gồm `null_cipher()` (truyền thẳng với 0 byte phụ trội), `aes_gcm_cipher(key)` (AES-256-GCM) và `chacha20_cipher(key)` (ChaCha20-Poly1305); cả hai đều đóng khung trang theo dạng `nonce (12B) || ciphertext || tag (16B)` và báo `CeAuthFailure` khi sai khóa hoặc byte bị giả mạo và `CeMalformedPage` khi khung bị cắt cụt.

## Chiến lược kiểm thử theo từng tầng {#testing-strategy-per-layer}

| Tầng | Smoke (qua kiểm tra kiểu) | Run-test | Kiểm thử thuộc tính | Kiểm thử vi phân với C-SQLite |
|------|---------------------------|----------|---------------------|-------------------------------|
| L0 | ✓ (danh mục theo từng phương thức VFS) | ✓ `memdb_open_write_read.vr` | đã dựng khung, chưa có harness | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (đơn trang); đa trang hạ xuống qua kiểm tra kiểu (hiệu năng trình thông dịch) | các vector phát lại nhật ký | — |
| L2 | ✓ (varint, ái lực, đối chiếu, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | khứ hồi varint | các vector byte đối chiếu với C |
| L3 | ✓ | — | đã dựng khung | — |
| L4 | ✓ (theo từng opcode) | — | — | — |
| L5 | ✓ (theo từng tính năng SQL) | — | — | Các mẫu đối chứng vi phân SQL liên hiện thực so với C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### So sánh kết quả quan sát được {#comparing-observed-results}

Bộ so sánh vi phân tiếp nhận hai giá trị `RunResult` và một chế độ so sánh. Các hàng chính xác bảo toàn thứ tự. Tương đương tập hàng (rowset equivalence) cho phép sắp xếp lại thứ tự và yêu cầu cùng số bội (multiplicity) cho mọi hàng. Các phép so sánh lớp lỗi yêu cầu cả hai lượt thực thi đều báo cáo đúng lớp lỗi kỳ vọng.

Đối với phép so sánh tác dụng phụ, hãy tạo quan sát bằng `side_effect(changes, last_insert_rowid, pragmas_after)`. Mỗi `pragma_state(name, value)` ghi lại một thiết lập quan sát được. Bộ so sánh kiểm tra cả hai bộ đếm lẫn tên và giá trị quan sát được, bao gồm cả các quan sát lặp lại. Việc thay đổi một thiết lập sẽ tạo ra sự không khớp ngay cả khi số lượng quan sát vẫn giữ nguyên.

### Xây dựng thư viện {#building-the-library}

Trình tiền biên dịch thư viện chuẩn kiểm tra các mô-đun nguồn đã chọn và hạ bậc thân phương thức theo chính sách VBC nghiêm ngặt. Một tham chiếu chưa phân giải được trong một phương thức thư viện phải được sửa ngay trong mô-đun khai báo lời gọi. Một kiểm tra ngữ nghĩa thất bại sẽ ngăn việc phát hành kho lưu trữ thư viện.

## Xem thêm {#see-also}

- [`core.database`](./database) — tổng quan framework Spindle, các mức
  năng lực, nhóm kết nối (pool) và API SQLite công khai.
- [`core.database.postgres`](./database-postgres) — trình điều khiển PostgreSQL thuần Verum.
- [`core.database.mysql`](./database-mysql) — trình điều khiển MySQL 8 thuần Verum.
- Rào bảo vệ đặt tên danh mục — một kiểm thử CI duyệt qua
  `core/database/sqlite/native/` trong mỗi lần chạy và ngăn chặn
  việc che khuất tên thư viện chuẩn bên trong các danh mục
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
