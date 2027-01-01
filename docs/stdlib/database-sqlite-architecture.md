---
title: Loom — SQLite engine deep-dive
description: Per-layer architecture of core.database.sqlite.native — VFS through public API, with module-level breakdown, data flow, and layer invariants.
status: partial
status_detail: "Ring 5 (domain). Native SQLite layers L0 through L7 carry interpreter conformance coverage across l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection}, and subsystems alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state}, and window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; full multi-page pager persistence, live disk recovery, and cross-engine SQL differential validation remain partial."
sidebar_position: 2
---

# Loom — SQLite engine deep-dive

This page complements the high-level overview in [`core.database`](./database)
with a layer-by-layer dissection of every module under
`core/database/sqlite/native/l*`.  Use it as a reading order when
ramping up on the engine itself (as opposed to the catalogue surface).

The design splits into eight layers, L0 through L7, with two firm
rules: each layer depends only on layers below it, and each layer
has exactly one stable upward boundary.  Catalogues sit *beside*
the engine — they are typed specifications consumed by the layer
that owns the corresponding feature, not part of the call chain.

The layer split (recapped here so you don't need any external
reference):

| Layer | Responsibility | Upward contract to layer above |
|-------|----------------|--------------------------------|
| L0 | VFS — file open / pread / pwrite / fsync / lock | byte-level page I/O on a virtual file |
| L1 | Pager — page cache, journal mode (rollback or WAL), CRC | typed `PageFrame` handles with checksum guarantees |
| L2 | Record codec — varint, columnar layout, type affinity | `SerialType` header codec + affinity/collation rules |
| L3 | B-tree — index pages, balancing, range scan | `Btree` + `BtreeCursor` + cell/page layout helpers |
| L4 | VDBE — bytecode interpreter, register file | `Opcode` stream (`VdbeProgram`) → row stream |
| L5 | Compiler — SQL → VDBE program | `VdbeProgram` from SQL `Text` |
| L6 | Session — multi-statement state, savepoints, hooks | session-scoped `SqliteNativeConnection` view |
| L7 | Public API — `Database`, `PreparedStatement` | the surface every user binds against |

## Bird's-eye

```text
                ┌──────────────────────┐
                │  L7  Public API      │  Database, PreparedStatement
                │     (facade)         │  open_*, query_*, transaction
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L6  Session         │  SqliteNativeConnection, SchemaCache,
                │     (per-conn state) │  bridge to/from L4 cursors
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L5  SQL frontend    │  lexer→parser→AST→resolver
                │     (text → bytecode)│  →planner→codegen
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L4  VDBE            │  VdbeProgram, Register,
                │     (bytecode VM)    │  Cursor table
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L3  B-tree          │  Cursor, Page, Balance,
                │     (keyed pages)    │  Overflow chain
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L2  Record          │  Varint, type affinity,
                │     (row codec)      │  collation, strict mode
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L1  Pager           │  Actor, page cache,
                │     (durable pages)  │  WAL + rollback journal
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L0  VFS             │  VfsProtocol, MemDb,
                │     (raw bytes)      │  Posix, Mock, locking, shm
                └──────────────────────┘
```

Read top-down for "what is the public surface", read bottom-up for
"what does an INSERT actually do".  The rest of this document walks
the layers bottom-up because that's the order in which guarantees
compose.

## Quick start {#quick-start}

Exercise the L0 in-memory VFS (`memdb_vfs`) together with L2 varint encoding (`varint`) and SQLite §3.1 type-affinity inference (`affinity`) directly:

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: encode a 64-bit rowid varint and infer SQLite column affinities.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: write the encoded varint into an in-memory VFS file and read it back.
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

## L0 — virtual filesystem

**Responsibility.** Hide the operating system behind a minimal
durable-byte-storage protocol.  Everything above L0 only ever talks to
`VfsProtocol`.  This layer does NOT know about pages, transactions,
or SQL — only files and bytes.

**Modules in `core/database/sqlite/native/l0_vfs/`**

| File | Purpose |
|------|---------|
| `vfs_protocol.vr` | The `VfsProtocol` protocol definition (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) plus `OpenFlags` bit field, `AccessKind` enum, `VfsError` |
| `file_vfs.vr` | Shared synchronous file-backed VFS implementation backing platform adapters |
| `posix_vfs.vr` | Linux and macOS backend (`@cfg(any(target_os = "linux", target_os = "macos"))`); re-exports `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` over `core.sys.common` and platform syscall/`libSystem` modules |
| `win32_vfs.vr` | Windows backend (`@cfg(target_os = "windows")`); re-exports `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Pure-RAM implementation for `:memory:` databases and DST runs. Page-aligned chunk store; deterministic |
| `mock_vfs.vr` | Fault-injection backend (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — used by deterministic simulation testing |
| `locking.vr` | SQLite's five-state file-level lock state machine (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) plus the well-known byte offsets `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Process-local WAL-index segments with region mapping and advisory locks |
| `clock.vr` | `xCurrentTime` / `xCurrentTimeInt64` surfaces; see catalogue `vfs_xcurrenttime_api` |
| `registry.vr` | Named-VFS registry (`sqlite3_vfs_register`); resolves the VFS chain at open time |
| `mod.vr` | Public re-exports |

`ShmSegment.map(index, size, extend)` returns a mutable slice of a 32 KiB
region. A new region is zero-filled. Once the slice goes out of scope, mapping
the same index again reveals the bytes written through it. A missing index with
`extend=false` returns `NotFound`. Both segment implementations keep their
regions in process memory. `MappedFileShm` also records the VFS path.

**Upward boundary.**  `SqliteFile` (an opened-file handle) plus the
`VfsProtocol` instance.  L1 acquires both at connection-open time and
keeps them for the connection's lifetime.

**Invariants.**
- A file handle never outlives its VFS instance.
- Locking transitions follow the linear sequence in `locking.vr`;
  illegal jumps (e.g. `SHARED → EXCLUSIVE` directly) return
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` must produce non-deterministic bytes for production
  use; the catalogue `vfs_xrandomness_api` classifies sources by
  quality so the production `PosixVfs` rejects mock or low-quality
  entropy.

**Runtime smoke checks.**
- `memdb_open_write_read` — opens an in-memory file, writes 128 bytes at
  offset 0 and offset 4096, reads both back byte-for-byte, and closes.

## L1 — pager (actor)

**Responsibility.** Turn raw byte storage into durable, transactional
*pages*.  Owns the page cache, the WAL or rollback journal, and the
checkpoint loop.  Everything above L1 sees pages — never bytes.

**Modules in `core/database/sqlite/native/l1_pager/`**

| File | Purpose |
|------|---------|
| `pager.vr` | Public surface — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | The pager runs as a supervised actor.  Concurrent readers share a snapshot; writes serialise through the mailbox |
| `page_cache.vr` | LRU cache of owned page buffers. Generation stamps invalidate stale entries. Pinned pages and current dirty pages stay resident until they can be released. |
| `db_header.vr` | The 100-byte SQLite database file header (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` at offset 68, `user_version` at offset 60, etc.).  Offsets pin to catalogues `application_id_pragma` and `user_version_pragma` |
| `recovery.vr` | Hot-journal detection and rollback on connection-open.  See `hot_journal_detector` catalogue |
| `checkpointer.vr` | WAL-mode checkpoint loop.  Runs as sibling actor with backpressure via mailbox depth |
| `savepoint.vr` | SAVEPOINT / RELEASE / ROLLBACK TO bookkeeping inside the pager |
| `snapshot.vr` | sqlite3_snapshot_get / _open implementation; plumbs to `snapshot_get_open_api` |
| `wal_index.vr` | In-memory `.shm` WAL-index hash sections, dual-copy headers, reader marks, and bounded backfill tracking |
| `wal_page_arena.vr` | Generation-tagged `PageSlab` arena and `PageHandleMap` for WAL page buffers |
| `wal_reader.vr` | Snapshot-clamped WAL frame lookup and checksum verification |
| `wal_state.vr` | WAL frame-count, salt, and backfill state transitions |
| `wal_writer.vr` | WAL frame append, commit publication into `WalIndex`, salt-rotating reset, and truncation |
| `wal_pager.vr` | WAL-backed pager combining read-your-writes buffering, frozen reader snapshots, and `CheckpointMode` draining to the base pager |
| `wal_actor_bridge.vr` | `WalPagerActor` message bridge (`wal_pager_apply`, `wal_pager_apply_batch`) exposing `WalPager` under the pager actor protocol |
| `dst_wrapped_pager.vr` | `DstWrappedPager` schedule-driven fault injector (`FaultDiskFull`, terminal `FaultPowerLoss`) and post-crash reopen hook |
| `vfs_injection.vr` | `VfsInjection` factory (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) for selecting the backing VFS at pager open time |
| `journal/wal.vr` | WAL checksum and wire format. A 32-byte file header precedes frames, each with a 24-byte header and one page of data. |
| `journal/rollback.vr` | Rollback-journal layout — encoded per `journal_header_api` |
| `mod.vr` | Public re-exports |

The page ciphers in `native.encryption.cipher` use a 32-byte key.
AES-256-GCM and ChaCha20-Poly1305 encode a 12-byte nonce, the encrypted page
bytes and a 16-byte authentication tag. Decryption returns `CeAuthFailure`
for a wrong key or an altered tag, and `CeMalformedPage` for a frame too
short to hold the nonce and tag. Encryption derives the nonce from the page
number. Rewriting the same page under the same key reuses that nonce, so
these constructors require a fresh key for such a rewrite.

**Page access.** `pager_read` returns an owned `PageFrame`. Use `page_number()`,
`bytes()` and `is_dirty()` to inspect a frame. To replace a page, pass
`PageFrame.new(number, data)` to `pager_write`. Writes reach the database
file during `pager_flush` or `pager_commit`.

**Invariants.**
- A frame returned from a read owns its page image. Later cache replacements
  and checkpoints preserve the bytes in that frame.
- The WAL magic selects little-endian or big-endian input words for two rolling
  32-bit sums. Recovery checks the first 24 bytes of the file header, then the
  first eight bytes of every frame header and its page contents. A reopened
  writer resumes at the last verified commit. [SQLite WAL file format](https://www.sqlite.org/fileformat2.html#walformat)
- Hot-journal detection runs before the first read on every open.

**Catalogues that pin behaviour.**  `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — record codec

**Responsibility.** Encode/decode SQLite's row record format.  Reads a
sequence of bytes and produces a list of typed register values; writes
them back.

**Modules in `core/database/sqlite/native/l2_record/`**

| File | Purpose |
|------|---------|
| `record.vr` | The record header parser/builder; varint-prefixed type codes followed by raw payload bytes |
| `varint.vr` | SQLite varint codec (1..9 bytes; high-bit continuation).  Round-trip-tested against C-SQLite vectors in `varint_roundtrip.vr` |
| `affinity.vr` | Type affinity classifier (TEXT / NUMERIC / INTEGER / REAL / BLOB) ; mirrors catalogue `affinity_matrix_api` |
| `type_coercion.vr` | Affinity-driven implicit conversion (TEXT→NUMERIC for arithmetic; INTEGER→TEXT for concat); 7-way classifier |
| `collation.vr` | `Collation` record struct (`CollationKind`, `UserCollationFn`, `CollationRegistry`); ships BINARY, NOCASE, RTRIM in-tree |
| `strict.vr` | STRICT-table column-type enforcement; rejects values that don't match the declared type |
| `mod.vr` | Public re-exports |

**Upward boundary.**  `SerialType`, `RecordError`, `encode_record_header`,
and `decode_record_header` (plus varint, affinity, collation, and strict-type
classifiers) — L3 and L4 store and decode record payloads inside b-tree cells.

**Invariants.**
- Round-trip: `decode_record_header(encode_record_header(ts))` recovers `ts`
  for every valid `List<SerialType>` (covered by the L2 record property suite).
- Varint never produces an encoding longer than 9 bytes; never
  shorter than the canonical minimum.
- Strict-mode rejects a value if and only if affinity coercion would
  have changed it.

**Catalogues that pin behaviour.**  `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-tree

**Responsibility.** Arrange pages into ordered keyed structures.
Owns cursors that scan forward / backward / seek by key, plus the
balance algorithm that splits and merges pages on insert/delete.

Selected modules in `core/database/sqlite/native/l3_btree/`

| File | Purpose |
|------|---------|
| `comparator.vr` | Compares signed 64-bit rowids and locates a key or its insertion position on one page |
| `btree.vr` | Public non-generic `Btree` surface — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | High-level `btree_seek`, `btree_insert_at_cursor`, and `btree_delete_at_cursor` operations against materialized `PageStore` pages |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (row read/write bridge `op_insert`/`op_delete`/`op_column`/`op_rowid` lives in `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Root-to-leaf descent, binary cell search, and forward/backward page-tree navigation |
| `page_layout.vr` | The 4-cell-kind page format: leaf-table (0x0D), interior-table (0x05), leaf-index (0x0A), interior-index (0x02) |
| `balance.vr` | The 3-strategy balancer (Quick / Deeper / Nonroot) per `btree_balance_strategy` |
| `overflow.vr` | Cell-payload overflow chain.  Min/max-local thresholds match the spec formula |
| `record_compare.vr` | Binary, NOCASE, RTRIM, and DESC record comparator following SQLite storage-class ordering |
| `integrity.vr` | Structural checks on a B-tree page and a separate free-list chain check |
| `mod.vr` | Public re-exports |

`check_page(page_no, page_bytes, page_start)` reports the page number for a truncated header or pointer array, an invalid header offset, or a cell pointer outside the declared content region. An unknown page type retains its raw byte. The pointer array is in key order, so its physical offsets may increase or decrease. `check_tree` checks the supplied root page. `check_freelist` follows the free-list trunk chain and compares its count with the declared length.

**Upward boundary.**  `BtreeCursor` — a stateful position inside a b-tree;
opaque to the VDBE except via the cursor helper functions and L4 bridge.

`binary_search_cells` takes a sorted page's cell count, a target and a
callback that reads the cell key at an index. On a hit it returns that index
with `Equal`. On a miss it returns the first greater cell with `Greater`, or
the cell count with `Less` if the cursor belongs past the end. An empty page
returns index zero with `Less`.

`materialize_page(bytes, db_header_offset, budget)` reads the cells on one
B-tree page. Construct `budget` with `compute_local_payload_budget(page_size,
reserved)` using the database header values. Use offset 100 for page one and 0
for other pages. The codec checks the supplied geometry and retains reserved
bytes at the end of each physical page.

`op_column` reads the selected table or index record through the cursor's
page store. It follows overflow pages, respects reserved trailer bytes and
decodes text with the database header’s UTF-8, UTF-16LE or UTF-16BE encoding.
A stored SQL `NULL` remains null in every column. Use `op_rowid` to read the
signed row identifier of a table cell. Missing pages, malformed records and
invalid cursor positions return cursor errors.

`serialize_page` repacks a materialized page at its original page size. For a
cell with overflow payload, the materialized cell contains the bytes stored on
that page and the four-byte pointer to the first overflow page. Reading the
rest of the record requires following the overflow chain. The choice of local
payload length depends on both the B-tree page type and the usable page size.
[SQLite B-tree page format](https://www.sqlite.org/fileformat2.html#b_tree_pages)

A root stays at its existing page number when its height changes.
`apply_balance_decision` moves the B-tree contents into an allocated child
on growth. Supply the destination page buffer when the database uses
reserved space. On contraction, the operation follows the root's only child.
If its contents fit in the root, the result contains the replacement root
and the child page number to retire. If they do not fit, the result contains
no page changes. The returned writes and retirements must be applied
together in a pager transaction. The database header on page one and existing page trailers
stay at their physical locations. A VFS extension that maintains checksums
or authenticated trailers owns any changes those trailers require.

The VDBE cursor operations `op_insert` and `op_delete` write the encoded
cells of a materialized leaf. Inserts require a complete cell in SQLite's
on-page format. Before replacing the page, the writer validates its geometry,
the cursor position and space for the result. Page one retains its database
header and every page retains its reserved trailer. An operation that needs a
split, a sibling, a parent separator update or an overflow-chain change returns an error and
leaves the stored page intact.

The B-tree design has these invariants.
- B-tree depth never exceeds `log_minfanout(table_size)`.
- After `balance()`, all leaf pages have ≥ min-local fill or are root.
- Overflow chains are acyclic (checked by `l3_btree/overflow.vr`).
- Cell ordering is total: `key(cell[i]) < key(cell[i+1])` per the page's
  collation.

**Catalogues that pin behaviour.**  `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE

**Responsibility.** Run the bytecode programs L5 emits. This is a
register-SSA virtual machine; `core/database/sqlite/native/l4_vdbe/opcode.vr`
defines its instruction set.

**Modules in `core/database/sqlite/native/l4_vdbe/`**

| File | Purpose |
|------|---------|
| `program.vr` | The compiled `VdbeProgram` container — array of opcodes, constant pool, parameter map, cursor descriptors |
| `opcode.vr` | The `Opcode` enum.  Each variant carries its operand register/jump-target encoded inline |
| `register.vr` | The `Register` value type — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | The per-statement cursor table — N slots indexed by `cur_idx`; bridges to L3 cursors via `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Page-backed VDBE cursor operations (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) over L3 `PageStore` |
| `cursor_btree_dispatch.vr` | Dual-backend cursor dispatcher (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) routing `CskBtree` to `PageStore` and `CskEphemeral` to the row store |
| `interpreter.vr` | The step-based fetch-decode-execute loop.  `step(&mut VdbeState) → StepResult` returns `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Bytecode-level peephole optimisation; inert today |
| `mod.vr` | Public re-exports |

`ABS` preserves the storage class of integer and real arguments. For text and
blobs it reads a decimal prefix and returns a real. An argument without a
numeric prefix gives `0.0`. SQL NULL produces NULL. The magnitude of
`-9223372036854775808` exceeds the signed integer range, so the statement
reports `integer overflow`.

The scalar forms of `min` and `max` return NULL if any argument is NULL.
They compare numbers, text and blobs in SQLite storage-class order. Integer
and real comparisons retain all 64 integer bits. When values compare equal,
`min` takes the last argument and `max` takes the first. For example,
`min(7, 7.0)` returns a real and `max(7, 7.0)` returns an integer.

The scalar functions in `builtins.string_fns` preserve the entire signed
64-bit range. For an integer register containing `-9223372036854775808`,
`sql_quote` returns the decimal text and `length` returns 20, including the
minus sign. In `builtins.datetime_fns`, `date_fn` renders the year before
year zero as `-0001`. The `%Y` format in `strftime` counts the sign within
its four-character width and renders that year as `-001`. Both `%s` and
`unixepoch` give `-1` for `1969-12-31 23:59:59.750`.

The standalone `ssa.builder` module builds a control-flow graph from typed
instructions. Value ID zero is reserved, and the first fresh value has ID
one. A value exposes its ID and declared kind through `id()` and `kind()`.
`SsaProgram.value_count()` gives the next value ID. A block accepts phi
instructions at its entry, ordinary instructions in its body and one
terminator, so an empty block contributes one instruction to
`total_instr_count()`.

`Cfg.try_get_mut(id)` returns `None` for a block outside the graph.
`get(&id)` and `get_mut(&id)` require an existing block. Finalizing a builder
checks each successor and computes the predecessor lists. Read them through
`prog.graph().get(&id).predecessor_count()` and `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` reads the current terminators and
follows successor edges from the entry. A reachable block dominates itself.
`immediate_dominator(&id)` returns `None` for the entry, an unreachable block
or an unknown ID. A block appears in `frontier_of(&id)` when `id` dominates
one of its reachable predecessors and does not strictly dominate the block
itself. A backedge can put a loop header in its own frontier. Unreachable
blocks and unknown IDs have an empty frontier and dominate no blocks.

The standalone SSA optimizer, `ssa.optimizer.optimize_ssa(&mut prog)`, repeats
dead-code elimination and jump threading until both passes report zero edits.
Values used by result rows, callbacks, branch conditions and return addresses
keep their transitive definitions live, including loop-carried phi inputs.

Jump threading folds an integer condition to its false arm for zero and its
true arm for any other value. A null condition takes the false arm. Removing
an edge also removes its input from each phi in the destination block. When
both arms target the same block, the shared input stays. Threading an empty
jump chain preserves the predecessor that supplies each phi value.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` assigns registers to SSA
definitions and emits explicit destinations for both arms of a branch. Phi
inputs are copied together when their incoming edge runs, including backward
edges that exchange two values. An undefined operand or a missing phi input
aborts lowering. The converter also rejects instructions it cannot execute,
including cursor side exits, aggregate operations and subroutine returns.

**Upward boundary.**  `VdbeState` (program counter + register file +
cursor table) plus the `step()` driver.  L6 calls `step()` and gets
`Row(reg_start, n_cols)` for each result row.

**StepResult shape** (mirrored in catalogue `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // OP_Halt(0) reached
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // coroutine boundary; caller re-enters
    | ExecError(code: Int, msg: Text);
```

**Invariants.**
- The interpreter never panics on a malformed program — invalid
  register references / out-of-range jumps return `ExecError`.
- Halt-with-error always rolls back the active transaction (the
  invariant lives in L1's actor protocol).

**Catalogues that pin behaviour.**  `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — SQL frontend

**Responsibility.** Turn SQL text into a VDBE program.  The classical
six-pass pipeline: **lexer → parser → AST → resolver → planner →
codegen**.

**Modules in `core/database/sqlite/native/l5_sql/`**

| File | Purpose |
|------|---------|
| `lexer.vr` | Hand-written DFA tokeniser; produces `Token` with span; understands keywords, identifiers, numeric literals, single-quoted strings, double-quoted identifiers, brackets, parameters (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | The full AST: `SqlStatement` (23 variants: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / etc.), `Expr` (19 variants), `JoinClause` |
| `parser/stmt.vr` | Top-level statement dispatch |
| `parser/ddl.vr` | CREATE / DROP / ALTER (table, index, view, trigger) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, compound) |
| `parser/expr.vr` | Pratt parser for expressions; precedence table mirrors `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Lookahead token cursor |
| `resolver.vr` | Name resolution: column references, table aliases, schema lookup; produces fully-resolved AST with affinities and column types |
| `planner.vr` | Cost-based planner.  Picks index vs scan, join order, materialisation strategy.  Mirrors catalogues `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Pure predicate-to-`AccessPlan` analyzer (`plan_access`, `full_scan_plan`, `RangeOp`) selecting rowid lookup, index seek, range scan, covering scan, or full scan with recombined residual predicates |
| `plan_passes.vr` | Built-in `PlanNode` rewrites (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) and fixed-point pipeline runner |
| `cost_annotated.vr` | Cost-annotated plan wrappers attaching selectivity and row estimates to `PlanNode` trees |
| `codegen.vr` | The code-emitter.  Walks the resolved AST and emits opcodes with relocatable jump targets |
| `compile.vr` | Top-level pipeline driver — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Public re-exports |

`run_plan_passes(plan, standard_pipeline(), max_iter)` runs the four built-in
rewrites on an owned `PlanNode`. It returns the resulting plan and a
`PlanPassReport`. The report counts completed sweeps (`iterations`), individual
pass calls (`passes_run`) and reported edits (`total_edits`). A sweep with
zero edits ends the run. The limit defaults to eight sweeps when `max_iter`
is zero or negative. For example, two adjacent `DISTINCT` nodes with the same
row width become one. A `LIMIT` above `DISTINCT` stays above it, preserving
which rows qualify before the limit applies.

`standard_pipeline()` returns a `List<PlanPass>`. The `PlanPass` variants
name each built-in rewrite, and `PlanPass.Custom` accepts a synchronous
`PlanPassFn`. The two standard implementations of `PlanPassSequence`
accept a `List<PlanPass>` or a `List<PlanPassFn>`. Each pass consumes the
current `PlanNode` and returns the next plan with its edit count.

For a function list, give the callback its `PlanPassFn` type before
constructing the list. This pass reports seven edits on every call, so the
two-sweep limit gives fourteen reported edits.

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

When matching `Expr.ELit(SqlLiteral.LInt(value))` through a shared reference,
`value` refers to the integer payload. Use `*value` to read it. For example,
a plan with rows `3` and `8` retains `8` in the second row after redundant
`DISTINCT` elimination. On native macOS, using the reference directly in
arithmetic such as `value + 0` can produce an incorrect result.

The `planner_cost` API accepts observations for individual columns. Create
a `TableStats` with `table_stats_default(table_name, row_count)`, then call
`record_column_distribution(column_name, distinct, null_rows)`. Both counts
must be nonnegative. The NULL count can reach the table's row count, and the
distinct count can reach the number of non-NULL rows. Invalid counts return
`false` and preserve the previous measurements. Equality estimates use the
reciprocal of a positive distinct count. A missing or zero distinct count
uses the default estimate of 0.1. Sibling modules under `planner_cost` provide
`AccessMethod` cost estimators (`cost`: full scan, rowid lookup, index seek,
index range, covering index), predicate selectivity combinators
(`selectivity`: `estimate`, `and_select`, `or_select`, `not_select`,
`estimate_conjunction`), greedy and small-N dynamic-programming join orderers
(`join_order`: `greedy`, `dp_choose`), and structured query-plan trees
(`explain`: `ExplainBuilder`). The SQL compiler currently creates an
empty statistics catalogue for each compilation.

For sorted STAT4 samples, `Stat4Histogram.estimate_lt(key)` returns the
recorded count of rows strictly below an exact sample key. Between two
samples, it uses the number of rows at or below the earlier sample.
`estimate_range(lo, hi)` includes the lower bound and excludes the upper bound.

On a rowid table, an equality on an unshadowed `rowid`, `_rowid_`, or `oid`
can use a rowid lookup. A single `INTEGER PRIMARY KEY` column also aliases
the rowid. SQLite matches these identifiers without regard to ASCII case.
When an index supplies part of a `WHERE` condition, the access planner keeps
the remaining SQL expressions in source order, including their operators,
qualified column names, and subqueries.

**Upward boundary.**  `VdbeProgram` (a complete VDBE program) plus
`CompileError` (structured diagnostics).

**Catalogues that pin behaviour.**  `numeric_literal_parser_api`,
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

### Constraint descriptors

`core.database.sqlite.native.constraints.spec` defines the schema records
for CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY and generated columns.
Their fields are public. Use `constraint_set_new()` to start with empty
constraint lists and an absent primary key. A CHECK, NOT NULL, UNIQUE or
PRIMARY KEY descriptor created by its constructor starts with `OcAbort`.
Set its `on_conflict` field to select another policy.

The `constraints.conflict` module parses the five ASCII policy names
without regard to case. An unknown name yields `Maybe.None`.
`decision_for` maps ABORT and FAIL to a statement error, IGNORE to a skipped
row, REPLACE to replacement and ROLLBACK to a transaction rollback.
The sibling `constraints.enforce` module exposes `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key`, and
`enforce_foreign_key`, returning `Maybe.None` when satisfied or
`Maybe.Some(ViolationDecision)` routed through the descriptor's `OnConflict`
policy (and `OcAbort` for foreign keys).

### ALTER TABLE operations

`core.database.sqlite.native.alter` separates schema validation from execution.
Build the validation snapshot with `validator.snapshot_new()`, `column_shape`
and `table_shape`. Mark a populated table with `mark_non_empty()` so validation
can reject an added `NOT NULL` column without a default.

Pass an operation from `op` to `engine.engine_new`. On each `step`, supply the
snapshot and a SQL executor. The engine quotes table and column names, doubling
embedded quotation marks. Its executor returns `Maybe.None` on success or
`Maybe.Some(message)` on failure. A successful execution yields a schema delta.
A validation failure skips execution, and a terminal engine ignores further steps.
The executor determines which SQL statements the database accepts.

For an impact report, pass a delta and a list of `delta.dependent_object`
values to `delta.report_for`. The report exposes the number of affected objects
and records rewrite suggestions with `add_hint` and `rewrite_hint_count`.

### R-tree range queries

`core.database.sqlite.native.vtabs.rtree` provides a standalone in-memory
spatial index. Create a tree with `tree.rtree_new(dimensions)` for one to five
dimensions. Insert a row ID with a box of the same dimension. An insertion
with a mismatched dimension or an empty box fails before the tree changes.

`search(&box)` returns row IDs whose boxes overlap the probe, including boxes
that touch its boundary. The index maintains the bounding box of each child
when nodes split or rows are deleted. A query built from coordinate predicates
provides candidates. For example, a row required to start at or below 1 and end
at or above 10 must contain 1. A probe at 1 finds candidates, and the caller
checks both endpoints before accepting a row. Incompatible bounds on the same
endpoint produce an empty result.

### FTS5 inverted-index virtual table {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` implements the virtual-table full-text
search stack across seven modules:

- **`tokenizer`** — `Fts5VtabTokenizer` protocol and four built-in tokenizers:
  `simple_tokenizer` (ASCII punctuation split + case fold), `porter_tokenizer`
  (suffix stemming), `unicode61_tokenizer` (UTF-8 aware with optional diacritic
  stripping), and `trigram_tokenizer` (overlapping 3-grams for substring search).
- **`segment`, `index`, and `merger`** — immutable sorted `(term → posting_list)`
  segments (`segment_from_tokens`, `segment_lookup`, `segment_merge`) organized
  into levels inside `Fts5Index` (`add_document`, cross-segment `lookup`), with
  `compact_step` and `compact_to_fixpoint` promoting full levels to bound lookup
  fan-out.
- **`query`, `dml`, and `functions`** — recursive-descent `MATCH` parser and
  executor (`term`, quoted phrases, `AND`, `OR`, `NOT`, `NEAR(N)`) with BM25
  relevance scoring (`rank_bm25`, `bm25_for_row`), `highlight` / `snippet`
  excerpts, and `TombstoneSet` reclamation via `delete_row` and `optimize`.

## L6 — session

**Responsibility.** Per-connection state — the open VFS file, pager
handle, schema cache, transaction state, prepared-statement cache.

**Selected files in `core/database/sqlite/native/l6_session/`**

| File | Purpose |
|------|---------|
| `connection.vr` | `SqliteNativeConnection` aggregate: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + per-conn pragma bag |
| `statement.vr` | `PreparedStatement` owns the compiled program, execution state and parameter bindings |
| `statement_lifecycle.vr` | Bind values, step through rows, inspect their columns, reset or finalize a statement |
| `sql_value.vr` | First-class `SqlValue` storage-class values, `ColumnType` tags, SQLite type coercions, and UTF-16 helpers |
| `sqlite_schema_parser.vr` | Decodes five-column `sqlite_schema` rows into `TableMeta` and `IndexMeta` catalog entries |
| `statement_cache.vr` | Bounded LRU prepared-statement cache keyed by SQL text and invalidated by `SchemaCache` generation |
| `schema_cache.vr` | In-memory catalog of tables / indexes / triggers / views; rebuilt on DDL; per-tx snapshot |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — synchronise cursor positions across multi-statement transactions |
| `mod.vr` | Public re-exports |

Each connection owns its transaction and row callbacks. A commit hook can
return `CdAbort(reason)`. The connection rolls back, calls its rollback hook
once and returns `IoFailure(reason)` to the caller. A connection with an
empty commit slot proceeds with the commit.

`UpdateHook.on_update(op, db, table, rowid)` takes ownership of the database
and table names. The L6 bridge delivers recorded changes when a completed
statement publishes its rows. An opaque registration in
`hooks_api.engine.HooksEngine` stores a numeric user-data handle.
`install` returns the previous handle for that event kind. The dispatcher
accepts a `HookCallbacks` registry containing executable callback objects.

Each connection has a case-sensitive registry for extension data. Use
`connection.registry_mut().client_data_mut()` to register a named `Int64`
handle with `sqlite3_set_clientdata(name, handle, destructor)`. The destructor
is an optional `fn(Int64)`. Replacing a handle, clearing its name or dropping
the connection calls that destructor once with the released handle. Passing
zero clears the name. `sqlite3_get_clientdata` returns zero for a missing
name. New registrations report allocation errors to the caller.

`load_schema_from_rows` loads table and view entries from five-column
`sqlite_schema` rows. It parses the stored CREATE statement, checks the
object name and kind, and requires a positive root page for a table and
zero for a view. Tables retain their parsed columns, primary keys and DDL
under the supplied schema name. A malformed statement or inconsistent
catalog entry increments the report's parse-error count.

Positional bindings start at one. `step_one` returns `SoRowReady` when a
row is available. Read its zero-based columns before the next step.
`column_value` returns a null register outside that window or for an
invalid index. Column names and declared types are available before
stepping. Invalid metadata indices return empty text.

`reset(&mut stmt, false)` rewinds execution and keeps bound values.
`reset(&mut stmt, true)` clears them to SQL NULL. `finalize` releases
the execution state and bindings. Further bind, reset and finalize
operations return `LeAlreadyFinalized`, and `step_one` returns
`SoErrored`.

`next_stmt.StmtList` tracks live statement handles in registration order.
Zero is reserved. `sqlite3_next_stmt(&list, 0)` returns the first handle,
and passing the last handle or an unknown handle returns zero. Finalizing
one handle preserves the order of the others. `walk_all` visits each live
handle once.

`iter.collect_all` passes the statement handle to the row callback and
returns counters through `rows_yielded()`, `steps_taken()` and `busy_count()`.
A busy outcome ends this collection attempt. Stepping a terminal `StmtCursor`
returns `RawMisuse` without calling the host again.

`ViewStore.lookup` returns an owned view definition. Editing its aliases
leaves the stored definition intact. `if_not_exists` preserves the first
definition on a duplicate, and `names()` lists views in insertion order.
`BuildManifest.has_feature` checks the exact feature name recorded in the
manifest. `core.database.sqlite.native.distribution.features.feature_lookup` accepts ASCII case variants.

The `limits` module provides a quota tracker for callers that report usage.
Pass a dimension, cap and policy to `policy_config`, then register the
configuration with `LimitTracker.configure`. A value equal to the cap is
allowed. Above the cap, a permissive policy records and allows each breach,
a strict policy denies it, and a soft-warning policy warns once before
denying further breaches in that dimension. Reconfiguration preserves the
current value and breach count. `reset_running_values` clears usage totals.
`rearm_soft_warn` clears the breach counts for soft-warning dimensions.
Both operations preserve the breach journal.

The `attach_detach_api` catalog tracks auxiliary schemas in memory.
Pass an owned directive to `AttachEngine.attach`. Lookup with `get` and
removal with `detach` use the same ASCII case-insensitive comparison.
A successful lookup borrows the original alias, filename and URI flag.
The names `main` and `temp` are reserved. Rejected operations preserve
the catalog and its counters.

The `hash_api.table` module maps identifier names to `Int64` handles.
It folds the ASCII letters A–Z before each map operation and preserves
all other characters. `find_value` and `remove` return `Maybe<Int64>`,
so a stored zero is distinguishable from an absent key. Replacing a
handle leaves the insertion count unchanged. A successful removal
increments the removal count once.

**Transaction mode.**  `TxState` tracks `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Transitions match SQLite's classic semantics:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (reserves write lock)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (acquires exclusive lock)
Deferred    ──first write────▶ Immediate
Immediate   ──schema change──▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Catalogues that pin behaviour.**  `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — public API

**Responsibility.** The thin facade an application sees.  Maps L6
errors to user-facing `DbError`, holds capability gates
(`CmRead` / `CmWrite` / `CmAdmin`), and provides ergonomic
`execute` / `query_first_row` / `query_all` shortcuts on top of the
prepare-step-finalize cycle.

**Files.** `core/database/sqlite/native/l7_api/`.

| File | Purpose |
|------|---------|
| `database.vr` | `Database` aggregate; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; the high-level surface |
| `transaction.vr` | Affine `SqliteTransaction` handle and `TxKind`. The scoped `Database.with_transaction` operation and its session live in `database.vr`. |
| `backup.vr` | Online backup — affine `BackupSession`, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook`, and `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | Typed `pragma_get` / `pragma_set` over `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; shaped wrappers `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | Incremental BLOB I/O — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, in-memory and file-backed constructors, and capability narrowing |
| `hook_registry.vr` | Independent callback registry with multiple subscribers per event |
| `capability.vr` | `ReadCap`, `WriteCap`, and `AdminCap` |
| `mod.vr` | Public re-exports |

`hook_handle_registry_new()` creates an independent registry. Each registration
returns a handle scoped to that registry. `is_live` and `unregister` reject
handles from another registry even when both issued the same slot number for
the same event. Removing a subscriber leaves other handles valid. Commit
callbacks run in registration order and any veto aborts the combined decision.

`open_memory_readonly()`, `open_memory_readwrite()`, and `open_memory_admin()`
return typed connections with read, write, and administrative access,
respectively. The file-backed equivalents are `open_typed_readonly(path)`,
`open_typed_readwrite(path)`, and `open_typed_admin(path)` in `l7_api`.
An administrator can call `demote_to_write()` or
`demote_to_read()`. A writer can call `demote_to_read()`. Each call consumes
the connection and preserves its session with the narrower mode. A shared
`as_untyped()` borrow exposes the same mode to `ensure_writable()` and
`ensure_admin()`. A read connection returns `NotWritable` and `NotAdmin`
from those guards. A write connection passes the write guard and returns
`NotAdmin` from the administrative guard.

**Upward boundary.**  `Database`, `PreparedStatement`, `SqliteTransaction` (re-exported as `Transaction` by `core.database.sqlite`),
`BackupSession`, `PragmaValue`, and `SqliteApiDbError`; the eight hook protocols
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) live in
`core.database.sqlite.native.ext.hooks`.

The `open_v2.target.parse_target(filename, uri_enabled)` catalog classifies
an empty name as temporary and the exact name `:memory:` as in-memory. With
URI handling enabled, a lowercase `file:` prefix selects a URI. The returned
target retains its original UTF-8 text, including escapes and query parameters.
`filename_api.filename.new_handle(path)` builds conventional sidecar names.
The `sqlite3_filename_*` accessors in `filename_api.engine` return owned text
that remains usable after the handle goes out of scope.
[SQLite URI filenames](https://www.sqlite.org/uri.html) · [Open targets](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` recognizes the three SQLite access
modes `SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE`, and
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Other combinations of those
three bits return `AmInvalid`. `open_v2.flags.is_valid` also rejects mutually
exclusive mutex or cache options. An `OpenResult.OrOpened` exposes the
`handle` and `target` fields. An `OpenResult.OrFailed` exposes the extended
`code` and the `reason`. `result_extended_code` returns zero on success and
the numeric extended code on failure. [SQLite opening flags](https://www.sqlite.org/c3ref/open.html)

The `filename_api.engine.sqlite3_uri_boolean` and `sqlite3_uri_int64`
accessors return the caller’s default for a missing key. The integer accessor
accepts signed decimal values through both `Int64` limits and hexadecimal
words such as `0xffffffffffffffff` (−1). Invalid and overflowing values return
the default. The boolean accessor recognizes `yes`, `true`, `on`, `no`,
`false`, and `off` regardless of ASCII case. When the text starts with a
digit, the catalog follows its SQLite 3.45.0 compatibility target and tests the
low byte of a nonnegative integer prefix that fits an `Int32`. An overflowing
numeric prefix gives false. For example, `22tail` is true and `256` is false. The standalone
`uri_param_decode_api.decoder` uses the same conversions.
[SQLite URI parameter values](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` maps schema names to opaque
file addresses supplied by the caller. Duplicate registration preserves the
original address. Lookup returns an owned handle whose `file_ptr()` is zero for
an unknown schema or a registered zero address. Removing a registration leaves
previously returned handle values intact. The VFS controls the lifetime of the
underlying file object. [File object registry](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

The `schema_version_api.engine.VersionEngine` catalog models the schema
cookie, user version, and application ID as signed 32-bit header words.
`bump_schema_version()` counts a writable schema change in `ddl_commits()`.
The cookie wraps from 2147483647 to −2147483648. A read-only engine preserves
all three words and returns `SoReadOnly` from both setters. In writable mode,
an out-of-range integer passed to `set_user_version` or `set_application_id`
stores zero, matching SQLite’s decimal PRAGMA assignment.
[SQLite database header](https://www.sqlite.org/fileformat2.html#the_database_header)

The standalone `bind_blob_v2.engine` and `bind_text_v2.engine` track the
specification registered at each one-based parameter slot. In both engines,
`bound_size(index)` returns `Some(0)` for a bound zero-length value and
`None` for an empty or out-of-range slot. For text, a registered length of
`-1` requests NUL termination. Rebinding replaces that slot, and
`clear(index)` clears just that slot. A rejected bind increments
`rejection_count()` and preserves the previous binding.

The standalone `bind_zeroblob.engine` stores the size of each zero-filled
BLOB by its one-based parameter index. `bound_size(index)` returns
`Some(0)` for an empty BLOB and `None` after clearing that parameter.
A negative signed 32-bit size binds an empty BLOB. With a 64-bit size,
`bind_with_budget` checks the connection's current length limit before
replacing the binding. An oversized request returns `SQLITE_TOOBIG`
and preserves the prior value.

The standalone queue in `core.database.sqlite.native.unlock_notify` tracks
which connections are waiting for each blocker. Register a request with
`UnlockNotifyEngine.sqlite3_unlock_notify`. It returns zero on success and
six (`SQLITE_LOCKED`) if the request would create a wait cycle. Passing
`cancel_request(blocked)` removes that connection's registration.
`blocker_released` removes all registrations for that blocker and returns
their count. Registrations for other blockers stay queued.

On macOS, native code can return an incorrect `sqlite3_value_int64` after
setting the subtype and bind flags on an integer value. A sequence of
schema-name, filename and read-only queries on a standalone `DbHandle`
can also terminate the native program. The interpreter returns the integer
payload and completes these schema queries.

The standalone connection counter in `core.database.sqlite.native.changes.counter`
records completed writes with `record_statement(direct_rows)`. Use
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)` to include
trigger and foreign-key writes in the total. A read
leaves the last completed statement count intact. A subsequent update that
affects zero rows sets it to zero. Use `sqlite3_changes64` and
`sqlite3_total_changes64` from the sibling `engine` module for counts above
the signed 32-bit range. `snapshot_of` captures the statement count, total
and last insert rowid together. [SQLite statement counts](https://www.sqlite.org/c3ref/changes.html)
and [connection totals](https://www.sqlite.org/c3ref/total_changes.html).

The standalone collectors in `core.database.sqlite.native.status` accept
events and measurements from their caller. `ProcessStatus.note_allocation`
takes the requested size and the size charged by the allocator. Freeing
that allocation reduces both the bytes in use and the outstanding count.
Reading and resetting a process counter returns its old peak and starts the
next interval at the current value. Allocation-request and parser-depth
peaks start their next interval at zero. [SQLite process counters](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

The allocation model in `core.database.sqlite.native.free_api` returns
opaque handles. `FreeEngine.sqlite3_msize` reads a handle's requested size.
`FreeEngine.snapshot()` returns outstanding bytes, successful allocations,
frees and resizes in that order. A resize that exceeds the configured hard
limit preserves the original handle and its accounting.

The per-connection model in `core.database.sqlite.native.db_release_memory_api`
counts both occupied lookaside slots and releasable page-cache bytes.
`DbReleaseEngine.sqlite3_db_release_memory()` drains both. Read the
cumulative byte count with `released_bytes()`. A second drain leaves the
count unchanged until more memory becomes available.

The `cksm_file` verification model records the result of a page check.
`CksmEngine.verification_status()` borrows the latest status. Pass it to
`status.is_ok` or `status.corrupt_count` to check the outcome. A report
with corrupt pages returns `SQLITE_CORRUPT` (11) and records those pages.

The standalone `deserialize` engine rejects an empty image or a
nonpositive page size. On a nonempty image with a positive page size,
the read-only flag takes precedence over the resizable flag.

The heap policy in `core.database.sqlite.native.soft_heap` tracks outstanding
bytes once. A soft threshold triggers a reclamation callback. The allocation
can still succeed when the callback frees nothing. A hard threshold refuses
an allocation that would exceed it after reclamation. On refusal, outstanding usage falls by the number of bytes actually reclaimed.

In `memory_stats.engine`, `sqlite3_memory_highwater(&mut counter, true)` returns the
previous peak and resets it to current usage. A negative argument to either
heap-limit setter reads the current limit. [SQLite heap limits](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
and [allocator statistics](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` tracks a byte budget
supplied by the caller. Create a `ReleaseEngine` with `engine.new_engine()`
and set its available bytes with `set_reclaimable`. A negative budget becomes
zero. `request.from_int` creates a request and treats nonpositive values as
zero. `sqlite3_release_memory(&request)` returns the
smaller of the requested and available byte counts and deducts that amount
from the budget. `released_bytes()` reports the cumulative bytes released.
`call_count()` includes requests that release zero bytes.

With 50 bytes available, a zero request releases zero bytes. A subsequent
20-byte request releases 20 bytes and leaves 30 available.

`DbStatus.read` returns a pair. Lookaside allocation hits and the two
reasons for misses appear in its second component. Pager cache hits,
misses and writes appear in its first component. `read_and_reset` clears
the selected event count and returns its previous value. A memory reading
continues to report the live byte count. For the eight event selectors in
`StmtStatus`, both methods return a single count. Resetting the sort count
leaves the run count intact. [SQLite connection counters](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
and [prepared statement counters](https://www.sqlite.org/c3ref/stmt_status.html).

The in-memory recorder in `core.database.sqlite.native.session.recorder`
returns a `ChangeSet` from `take_changeset()` and starts a fresh set.
`entries()` borrows the recorded events in order. Each `Change` exposes its
operation, table name, primary key, and old and new column values.
`iter()` returns an independently owned list of events.

Pass a mutable conflict resolver to `session.apply.apply` to process a
changeset. The storage callbacks and the resolver borrow each event in
recording order. A stateful resolver can retain the table name or an owned
snapshot and inspect it after the changeset has gone out of scope. The
report counts applied, skipped and replaced events. Each decision records
what happened to that event, including omission. An abort stops before
the next event.

The replication producer keeps a separate outbox for each registered
replica. Acknowledging a queued position removes its prefix from that
outbox. A future position is refused. Draining one replica leaves the
others available to their own consumers. The consumer records the
position and epoch after the supplied page applier succeeds, so a failed
write can be retried. Sibling replication modules define `ReplicationRole`
promotion transitions (`Primary ↔ Standby`, `Replica → Primary`,
`Standby → Primary | Replica`, with `Witness` locked), handshake validation
(`protocol.validate_hello`), and frame/time lag severity tracking
(`lag.LagTracker`).

The session's `patch.from_changeset` projects updated columns into patch
cells. A cell containing `None` preserves the stored value. A cell
containing `Some(Register.RNull)` writes SQL NULL. In `session.combinator`,
`invert` reverses event order and swaps the old and new row values, while
`concat`, `strip_table`, and `filter` compose, prune, and predicate-filter
changesets in memory.

User-defined SQL functions and loadable cog extensions live under
`core.database.sqlite.native.ext`: `fn_flags` supplies `flags_default`,
`flags_pure` (deterministic + innocuous), and `flags_random` (direct-only);
`scalar` defines `ScalarFn` and `ClosureScalar`; `aggregate` defines
`AggregateFn` with associated `type State` (`CountAll`, `SumInt`, `MaxInt`,
`Concat`); `window` defines frame-aware `WindowFn` (`RowNumber` and sliding
`WSum` supporting `step_forward` and `step_back`); and `loadable.LoadGate`
gates Verum-cog extension entry points behind an explicit opt-in switch.

Built-in SQL functions live alongside L4/L5 under
`core.database.sqlite.native.builtins`: `registry` is the single wire-code
authority (`ScalarKind`, `kind_code`/`kind_from_code`, `kind_from_name`,
`Arity`, `AggregateKind`), and `dispatch.eval_scalar` routes VDBE `ScalarFn`
opcodes through qualified calls into `string_fns`, `numeric_fns`, `math_fns`,
`meta_fns`, and `datetime_fns` alongside `aggregate_fns`, `window_fns`, and
`json_fns`/`json_path`. Build-time feature toggles and version metadata live
under `distribution/{version, features, manifest}` (with `ENABLE_LOAD_EXTENSION`
disabled by default), while built-in virtual tables (`vtabs/{protocol,
index_info, registry, generate_series, csv, dbstat, json_each, pragma_table,
rtree}`) implement the synchronous cursor protocol on top of `Register`.

Applications can also record measurements in a `MetricRegistry` from
`core.database.sqlite.native.observability.registry` (using `MetricObsCounter`,
`MetricObsGauge`, and latency-bucketed `MetricObsHistogram` from `metric`). The
sibling `exporter` module provides `prometheus()` (Prometheus text exposition
format), `json_lines()` (one JSON object per metric, preserving quotes,
backslashes, control characters, and Unicode), and `otlp()` / `otlp_export`
(structured `OtlpDataPoint` records). For span correlation, `observability.span`
provides `TraceCtx`, `TracingSpan`, and `BufferingSink`.

### Triggers, online backup, and deterministic simulation {#triggers-backup-dst}

Three additional subsystems model runtime lifecycle policies beside the core
L0–L7 stack:

- **Triggers (`core.database.sqlite.native.triggers`)** — `spec` models
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) and `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) alongside `has_old_row` /
  `has_new_row` predicates; `store.TriggerStore` indexes and drops triggers
  case-insensitively per table; and `fire` enforces `RowBinding` OLD/NEW lookup
  rules, `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` conflict semantics, and
  recursion depth limits (`check_fire`).
- **Online backup (`core.database.sqlite.native.backup`)** — `state.BackupEngineHandle`
  tracks `BpInitialised → BpStreaming → BpDone | BpFailed` page-copy transitions
  with `record_reread()` rollback when concurrent writes dirty already-copied
  pages; `policy` ships `UnlimitedThrottle`, `BoundedPagesThrottle`, and
  `AdaptiveThrottle` pacing strategies; and `progress.ProgressTracker` emits
  throughput/ETA snapshots and single-line `render` summaries.
- **Deterministic simulation (`core.database.sqlite.native.dst`)** — `seed.DstSeed`
  (SplitMix64-seeded xoshiro256**), `op.DbOp` / `DstOpStream`, `fault.FaultSchedule`
  (binary-searched fault sites with `FaultPowerLoss` precedence),
  `generator.DstGenerator`, durability/atomicity `oracle.Oracle` (`oracle_replay`),
  `harness.DstHarness` (durability-cut computation and crash truncation), and
  `bridge.drive` (`op_to_sql` and storage-agnostic replay driver). Until
  pager-level VFS fault injection and file-backed power-cycling land,
  `dst.bridge` operates in execution-replay mode rather than full on-disk
  crash-recovery verification.

### Views, statistics, integrity, vacuum, and differential oracle {#maintenance-and-differential-subsystems}

Five additional pure-Verum subsystems support schema views, query-planner
statistics, database maintenance, and cross-engine testing:

- **Views (`core.database.sqlite.native.views`)** — `spec.ViewDef` records
  view SQL, temporary/schema scope, and optional column-alias arity;
  `store.ViewStore` provides per-connection registration with duplicate
  rejection (`VseDuplicateName`) or `IF NOT EXISTS` idempotency, lookup,
  name listing, and drop semantics.
- **Planner statistics (`core.database.sqlite.native.statistics`)** — `stat1`
  models `sqlite_stat1` prefix-duplicate tables (`Stat1Row.distinct_keys`,
  `is_unique_prefix`, `Stat1Table` lookup); `histogram` implements `sqlite_stat4`
  cumulative sample histograms (`Stat4Histogram.estimate_eq`/`estimate_lt`/
  `estimate_range`); `analyze.AnalyzeEngine` drives the per-table
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`
  state machine; and `selectivity` converts `PredicateShape` predicates into
  clamped `[0.0, 1.0]` ratios with `combine_and`/`combine_or`.
- **Integrity checking (`core.database.sqlite.native.integrity`)** — `error`
  defines a 15-variant `IntegrityError` taxonomy grouped into five `ErrorClass`
  buckets (`EcStructural`, `EcBtree`, `EcRecord`, `EcForeignKey`, `EcIndex`);
  `mode` filters errors per `CheckMode` (`integrity_check`, `quick_check`,
  `foreign_key_check`, `cell_size_check`); `report.IntegrityReport` tallies
  visited pages, rows, elapsed time, and per-class counts; and
  `engine.IntegrityEngine` runs the full six-phase sequence for `CmIntegrity`
  or the shortened page/B-tree pass for `CmQuick` and `CmCellSize`.
- **Vacuum and freelist trimming (`core.database.sqlite.native.vacuum`)** —
  `mode` encodes `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) and
  `mode_permits` authorization across `VacuumOp` actions; `incremental.IncrementalSession`
  drains freelist pages in SQLite LIFO order up to a bounded quota;
  `relocator.Relocator` maintains idempotent `(src → dst)` page mappings and
  dropped-page records for parent-pointer rewriting; and `engine.Engine` drives
  full VACUUM through `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Differential oracle (`core.database.sqlite.native.differential`)** — `case`
  and `result` define `DifferentialCase` setup actions, `CaseMode` strictness
  modes, and `RunResult` row/side-effect snapshots; `compare` pairs Loom and
  reference C-SQLite observations across `CmExactRows`, `CmRowsetEquivalent`,
  `CmErrorClass`, and `CmSideEffect`; and `oracle.DifferentialOracle` records
  `CaseReport` results, tracks `first_mismatch()`, and formats one-line CI
  summaries.

### Authorization, binding, export, limits, SQL rendering, and transactions {#operational-and-wire-subsystems}

Ten operational subsystems handle statement binding, compile-time authorization,
URI and encoding parsing, date/time arithmetic, EXPLAIN rendering, resource
quotas, SQL expansion/normalization, dump/restore, and per-schema transactions:

- **Authorizer (`core.database.sqlite.native.auth`)** — `action` renders and
  classifies all 21 `AuthAction` variants (`is_dml`/`is_ddl`/`is_meta`/`is_read`);
  `decision` enforces SQLite's `Deny > Ignore > Allow` precedence; and `dispatch`
  ships `Authorizer` with built-in `AllowAll` and `AuthReadOnly` hooks.
- **Parameter binding (`core.database.sqlite.native.bind`)** — `error` maps
  five `BindError` variants to SQLite status codes (`25`/`21`/`18`/`5`); `param`
  models `TypedParam` including lazy `TpZeroBlob(n)`; `index.ParamIndex`
  deduplicates anonymous (`?`), numbered (`?N`), and named (`:x`/`$x`/`@x`)
  slots; and `bindset.BindSet` enforces 1-based bounds, busy-statement guards,
  payload limits, and SQLite's `reset` vs `clear` semantics.
- **Dump and restore (`core.database.sqlite.native.export`)** — `value` renders
  SQL literals and lifts L6 `SqlValue` via `from_sql_value`; `schema_dump`
  emits dependency-ordered DDL (`TABLE → INDEX → VIEW → TRIGGER`) filtering
  internal `sqlite_*` tables by default; `data_dump` renders `DfInsert`,
  RFC-4180 `DfCsv`, and escaped `DfJsonl`; and `restore.RestoreEngine` splits
  statements across quotes and comments for strict or lenient replay.
- **URI filenames and text encoding (`uri`, `text_encoding`)** — `uri/{decode,
  params, parser}` percent-decodes `file:` URIs and merges recognized keys
  (`vfs`, `mode`, `cache`, `psow`, `nolock`, `immutable`) into `UriParams`;
  `text_encoding/{kind, bom, detect_encoding}` detects UTF-8/UTF-16LE/UTF-16BE
  BOMs and falls back to BOM-less null-byte heuristics.
- **Date/time, EXPLAIN, quotas, SQL rendering, and transactions (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` provides millisecond
  `DatetimeInstant`, Julian day conversions, ISO-8601 parsing with offsets, 14
  modifiers, and `strftime`; `explain` formats VDBE opcode tables and indented
  query-plan trees; `limits.LimitTracker` enforces seven `LimitDimension` caps
  under `Permissive`/`SoftWarn`/`Strict` policies with a `BreachJournal`;
  `sql_render` implements literal rendering, placeholder expansion, and
  plan-cache normalization; and `txn.TxnEngine` tracks per-schema
  `TxNone`/`TxRead`/`TxWrite` states and top-level `autocommit`.

### Concurrency, locking, logging, profiling, shadow tables, and status {#concurrency-logging-and-introspection-subsystems}

Nine further runtime subsystems model row access, journal/lock protocols,
concurrency primitives, shadow catalogues, and telemetry:

- **Column access, SQL completeness, and logging (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}` models `ColumnSpecList`, SQLite's five
  storage classes, best-effort `to_int64`/`to_double`/`to_text`/`to_blob`
  coercions, and `ResultRow`; `complete/{state, scanner, engine}` implements
  `sqlite3_complete_bytes` across quotes, comments, and `CREATE TRIGGER ...
  BEGIN ... END;` nesting; and `log/{level, record, sink, engine}` routes
  `sqlite3_log` notices, warnings, and errors through threshold-filtered
  bounded ring buffers.
- **Journal modes and byte-range lockfile protocol (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}` classifies all six SQLite journal
  modes (`delete`, `truncate`, `persist`, `memory`, `wal`, `off`) and derives
  exclusive-lock `TransitionPlan` steps for WAL entry/exit; `lockfile/{region,
  state, transition}` defines SQLite's 1 GiB byte-range lock offsets
  (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), the five-state lock rank
  lattice, and valid VFS byte-range transition plans.
- **Concurrency control (`core.database.sqlite.native.concurrency`)** — `busy`
  implements `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`);
  `deadlock.WaitForGraph` detects wait cycles iteratively for DST runs;
  `pool.DbConnectionPool` manages LIFO leases with ABA sequence counters;
  `snapshot.SnapshotTable` tracks WAL watermarks and schema-cookie compatibility;
  and `thread_safety` tags connections as `SingleThread`, `MultiThread`, or
  `Serialized`.
- **Profiler, shadow catalogues, and status counters (`profiler`,
  `shadow_tables`, `status`)** — `profiler/{nodestat, opstat, session, report}`
  records per-plan-node and per-opcode latency for `EXPLAIN ANALYZE` reports;
  `shadow_tables/{autoindex, master, sequence, temp}` mirrors `sqlite_master`,
  `sqlite_temp_master`, `sqlite_sequence`, and `sqlite_autoindex_<table>_<n>`
  generation; and `status/{kind, counter, database, process, stmt}` implements
  SQLite's process, per-connection, and per-statement high-water status APIs.

### Configuration, spatial indexing, incremental I/O, recovery, and WAL index {#spatial-blob-recovery-and-config-subsystems}

Nine additional subsystems model introspection virtual tables, spatial indexing,
configuration gates, incremental BLOB I/O, extension loading, bulk recovery, and
shared-memory WAL index bookkeeping:

- **Schema introspection and virtual-table helpers (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` models
  per-page fill ratios and overhead (`DbStatTable`), `pragma_table_info`,
  `pragma_index_list`/`pragma_index_info`, `pragma_foreign_key_list` composite
  FK groups, and streaming `generate_series` cursors with row-count estimation;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` supplies
  `DistinctHint`, `sqlite3_vtab_in_first`/`_in_next` iterators, `NoChangeSignal`,
  `OnConflictAction`, and exact/variadic scalar `OverloadRegistry` declarations.
- **Standalone R-tree geometry and engine configuration (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` provides N-dimensional `BoundingBox`
  predicates, leaf/interior `RNode` cover MBBs, Guttman `quadratic_split`,
  in-memory `RTree` insert/search/delete, and `QmIntersect`/`QmCovers`/`QmContainedIn`
  range queries; `config/{global_op, db_op, value, engine}` encodes
  `SQLITE_CONFIG_*` and `SQLITE_DBCONFIG_*` opcodes, typed `ConfigValue`
  coercions, and `ConfigEngine` pre-init/running/shutdown phase gates.
- **Incremental BLOBs and extension loading (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` manages `ro`/`rw` handles,
  `(offset, length)` bounds checks, `reopen`, and SQLite error mapping;
  `load_extension/{entry_point, policy, request, engine}` derives default
  `sqlite3_<stem>_init` symbols, separates C-level and SQL-level `LoadExtPolicy`
  toggles, tracks `AutoExtensionRegistry`, and gates requests through `LoadEngine`.
- **RBU, database recovery, and WAL-index state (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` tracks Resumable Bulk Update stages
  (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) and monotonic `BpProgress`
  counters; `recover/{config, stats, outcome, handle}` models `SQLITE_RECOVER_*`
  options, `RecoveryStats`, and URI/SQL-callback recovery handles; and
  `wal_index/{header, hash, reader, state}` implements 48-byte dual-copy
  `WalIndexHeader` serialization, 8192-slot `HashGroup` page-to-frame tables,
  five-slot `ReaderMarks` checkpoint low-water marks, and multi-group
  `WalIndexState` reverse lookup.

### C-API lifecycle, error/result catalogues, window frames, and fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Eleven additional subsystems pin SQLite C-API lifecycle rules, wire-format
catalogues, window-frame semantics, and fuzzing harnesses:

- **Errors, row changes, and busy/close lifecycle (`errors`, `changes`,
  `busy_timeout`, `close_api`)** — `errors/{code, message, engine}` models
  primary and 32-bit extended SQLite error codes, parse byte-offsets, system
  errno, and `sqlite3_err*` helpers; `changes/{counter, engine, snapshot}`
  tracks direct/auxiliary row mutations, 32/64-bit change counts, and
  `ChangeSnapshot` deltas; `busy_timeout/{handler, timeout, engine}` implements
  SQLite's progressive retry schedule and single-slot busy-handler replacement;
  and `close_api/{mode, state, engine}` models `sqlite3_close` (`SQLITE_BUSY`)
  versus `sqlite3_close_v2` zombie draining into `CsClosed`.
- **In-memory images and heap statistics (`deserialize`, `memory_stats`)** —
  `deserialize/{flags, image, engine}` manages `SQLITE_DESERIALIZE_*` bitsets,
  1-based `DbImage` paging, zero-padding `SerializeEngine`, and read-only-first
  `DeserializeEngine` precedence; `memory_stats/{counter, engine, release}`
  exposes soft/hard heap limits, `sqlite3_memory_highwater` reset semantics,
  and `RelaxationAttempt` release quotas.
- **VDBE opcode/result catalogues and window frames (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** — `opcode_catalog/{metadata,
  operand_shape, effects, error_codes}` freezes wire codes, slot layouts,
  purity/DML/hoist effects, and `OpcodeDbError` mappings;
  `result_codes/{changeset, checkpoint, function, vtab}` collects C-API
  conflict, checkpoint, function-flag, and vtab-constraint constants; and
  `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  validates `ROWS`/`RANGE`/`GROUPS` frames, bounds, and `EXCLUDE` clauses.
- **Fuzzing harness and canonical test vectors (`fuzz`, `test_vectors`)** —
  `fuzz/{mutation, corpus, crash, grammar, format, wal}` provides deterministic
  SQL grammar, file-format byte, and WAL-frame mutators over `DstSeed` alongside
  an aging `Corpus` and signature-deduplicating `CrashBucket`;
  `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` supplies
  canonical wire-format test vectors across varints, records, WAL checksums,
  and B-tree cells.

### C-API backup, session streaming, extensions, CTEs, and VFS control {#capi-session-extensions-and-vfs-control-subsystems}

Twelve additional C-API subsystems model incremental maintenance, typed pointer
binding, changeset iteration, user-function/collation registration, CTEs,
callback execution, and VFS file control:

- **Maintenance and WAL checkpoint C-APIs (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision,
  engine}` computes free-page ratios and invokes reclaim policies;
  `backup_api/{handle, outcome, request}` models `sqlite3_backup_step` page
  budgets, progress percentages, and retriable/terminal `BackupOutcome` values;
  and `checkpoint_api/{autoconfig, progress, request}` tracks
  `sqlite3_wal_autocheckpoint` thresholds and remaining WAL backfill frames.
- **Typed pointer binding and session streaming (`bind_pointer`, `changegroup`,
  `changeset_iter`)** — `bind_pointer/{tag, handle, engine}` enforces 1-based
  tag-gated `sqlite3_bind_pointer` / `sqlite3_value_pointer` isolation;
  `changegroup/{group, ingest, outcome}` tracks schema-attached changeset
  fusion inputs and outcomes; and `changeset_iter/{op, iter_state, apply}`
  models `INSERT`/`UPDATE`/`DELETE` column tables, `SQLITE_ROW`/`SQLITE_DONE`
  iterator states, `FilterVerdict`, and `ApplyFlags`.
- **User functions, collations, and execution context (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result,
  context}` manages per-argument `AuxRegistry` slots, `FnResult` values, and
  one-shot `sqlite3_aggregate_context` sizing; `create_collation/{spec, needed,
  outcome}` validates encoding and `sqlite3_collation_needed` hooks; and
  `create_function/{kind, spec, outcome}` classifies scalar/aggregate/window
  callbacks and checks `n_arg` bounds (`-1..=127`).
- **CTEs, `sqlite3_exec`, and VFS file control (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}` tracks
  `MATERIALIZED` / `NOT MATERIALIZED` hints, explicit column arity, and
  duplicate CTE detection; `exec/{callback, row, engine}` models
  `CallbackDecision`, typed `ExecRow` columns, and `ExecOutcome`; and
  `file_control/{opcode, request, result}` maps `SQLITE_FCNTL_*` codes,
  writability, and `SQLITE_NOTFOUND` VFS-chain cascading.

### C-API lifecycle, FTS5, query planning, arithmetic, and integrity subsystems {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Seventeen additional pure-Verum subsystems cover C-API filenames and lifecycle,
freelist and hot-journal storage checks, FTS5 extension/ranking surfaces, SQL
planner/index/DDL models, and checked integer overflow plus integrity walking:

- **Filename, statement/allocator lifecycle, and runtime init (`filename_api`,
  `finalize`, `free_api`, `get_table_api`, `initialize`)** —
  `filename_api/{filename, uri, engine}` derives `-journal`/`-wal`/`-mj`
  sidecars and implements `sqlite3_uri_{parameter,boolean,int64,key}`;
  `finalize/{action, outcome}` models `finalize`/`reset`/`clear_bindings` and
  sticky-last-step error collapsing; `free_api/{ptr, engine}` provides
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` tracking with OOM handle
  preservation; `get_table_api/{matrix, engine}` builds `(nRow + 1) * nColumn`
  `ResultMatrix` tables; and `initialize/{phase, engine}` drives idempotent
  `sqlite3_initialize` subsystem bring-up.
- **FTS5 vtable registration and BM25 ranking (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` encodes `Fts5Api`
  `iVersion` gating (`>= 3` for v2 tokenizers) and duplicate-checked tokenizer
  and auxiliary-function registries; `fts5_ranking_api/{params, score}` models
  `Bm25Params` (`k1=1.2`, `b=0.75`), monotone `idf_rank`, length-normalized
  `term_score`, and inverted SQLite `bm25()` polarity.
- **Query planning, joins, DDL, and index metadata (`full_outer_join_api`,
  `generated_col_api`, `having_clause_api`, `identifier_quote_api`,
  `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` selects `JsLeftThenRightFillup`
  for `FULL OUTER JOIN` and pins outer/CROSS reorder gates;
  `generated_col_api/{storage, spec}` separates `VIRTUAL` from disk-consuming
  `STORED` generated columns; `having_clause_api/{reference, rule}` enforces
  `GROUP BY` and aggregate legality; `identifier_quote_api/{style, classify}`
  classifies SQL-92, MSSQL, and MySQL identifier delimiters; and
  `index_key_sort_api/{nulls_policy, key_column}` plus
  `index_variants/{kind, descriptor, estimator}` model `NULLS FIRST`/`LAST`
  resolution, index column coverage, and per-kind cost adjustments.
- **Freelist geometry, hot-journal detection, overflow arithmetic, and
  integrity walking (`freelist_api`, `hot_journal_detector`,
  `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` computes 8-byte header / 4-byte leaf-slot trunk
  capacity; `hot_journal_detector/{signal, verdict}` classifies five journal
  states before read/replay; `integer_overflow_api/{policy, arithmetic}` pairs
  `OpPromoteReal`/`OpWrap`/`OpError` defaults with exact `Int64` overflow
  probes including `INT64_MIN`; and `integrity_walker_api/{finding, walker}`
  ranks structural/logical findings and formats `PRAGMA integrity_check`
  report counts.

### Interrupts, I/O vtables, JSON1/JSONB, keywords, limits, and allocator subsystems {#interrupt-json-keyword-and-allocator-subsystems}

Eighteen additional pure-Verum subsystems cover cooperative cancellation,
statement cursors and VFS I/O vtables, the JSON1/JSONB specification surface,
SQLite keyword and schema metadata, runtime limits, math-function registries,
and custom allocator / fault-injection hooks:

- **Cancellation, I/O vtables, statement iteration, and journal headers
  (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` drives the
  `ItArmed` → `ItFiring` → `ItServed` cancellation lifecycle and VDBE tick
  cadence; `interrupt_deadline/{deadline, engine}` adds fire-once nanosecond
  deadlines; `io_methods/{method_set, version}` validates v1/v2/v3
  `sqlite3_io_methods` WAL and mmap capabilities; `iter/{outcome, cursor,
  collect}` wraps `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` outcomes in terminal-safe
  `StmtCursor` and `collect_all` loops; and `journal_header_api/{constants,
  header}` validates 28-byte rollback-journal magic, power-of-two page/sector
  sizes, and `0xFFFFFFFF` pre-sync lengths.
- **JSON1 and JSONB specification surface (`json1_fn_taxonomy`,
  `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` catalogs all 16 JSON1 functions and arity
  bounds; `json_each_api/{mode, row_shape}` models `json_each`/`json_tree`
  8-column outputs; `json_path_api/{segment, path}` enforces `$` root-only
  well-formedness and concrete vs wildcard path rules; `json_subtype/{tag,
  dispatch}` manages `'J'` (`0x4A`) subtype propagation; and
  `jsonb_binary_format/{element, header}` encodes/decodes the 13 JSONB element
  nibbles and 1-byte inline or 1/2/4/8-byte extended length headers.
- **Keywords, schema metadata, and math registry (`keyword_api`,
  `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** —
  `keyword_api/{table, engine}` exposes `sqlite3_keyword_{count,name,check}`
  over the canonical SQLite keyword list; `keyword_conflict_table/{class_,
  entry}` classifies full-reserved, context-reserved, and fallback keywords by
  grammar position; `master_btree_meta/{meta, row}` maps header `MetaSlot`
  indices (`0..7`, `15`) and `sqlite_schema` rows / internal autoindexes; and
  `math_fn_package/{kind, registry}` registers SQLite's 30 built-in math
  functions across 7 groups.
- **Limits, lookaside, custom memory vtables, and malloc fault injection
  (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` enforces all 12
  `SQLITE_LIMIT_*` hard caps with `sqlite3_limit` query/lower/clamp semantics;
  `lookaside_allocator_api/{config, stats}` models 120 KB lookaside slots,
  hit rates, and exhaustion; `mem_methods/{vtable, stats, engine}` checks
  `sqlite3_mem_methods` viability and 8-byte `default_roundup`; and
  `malloc_fault_injection/{schedule, engine}` drives deterministic
  `FsAfterNth`/`FsEveryNth`/`FsAlways` ENOMEM schedules.

### VFS/mmap, mutexes, pager/pcache, planner hints, and prepare subsystems {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Eighteen additional pure-Verum subsystems cover in-memory/mmap VFS policies,
OS and mutex abstraction, pager/pcache state machines, SQL planner barrier and
prefix optimizations, PRAGMA inventories, and `sqlite3_prepare` / `open_v2`
connection setup:

- **VFS memory/mmap policies, OS init, and `open_v2` (`memdb_vfs_api`,
  `mmap_region_api`, `os_init_api`, `open_v2`)** — `memdb_vfs_api/{policy,
  uri}` tracks max-size/immutable memdb caps and `:memory:` / `file:/memdb`
  URIs; `mmap_region_api/{policy, region}` enforces `SQLITE_MAX_MMAP_SIZE`
  ceilings and region containment/overlap; `os_init_api/{phase, engine}` drives
  `sqlite3_os_init` / `sqlite3_os_end`; and `open_v2/{flags, target, result}`
  validates `SQLITE_OPEN_*` flags, resolves target types, and wraps outcomes.
- **Mutex abstraction and statement registries (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`
  implements SQLite's 11 `MutexClass` codes, fast/recursive ownership state,
  and `NoopMethods`/`TrackingMethods`; `mutex_assertions/{mode, engine}` models
  debug `sqlite3_mutex_held`/`notheld` assertions vs release no-ops;
  `next_stmt/{stmt_list, engine}` walks live connection statements;
  `prepare/{flags, request, result}` captures `sqlite3_prepare[_v2|_v3]` flags
  and outcomes; and `pragma_op_list/{category, names}` indexes SQLite's
  canonical PRAGMA taxonomy.
- **Pager state machine, overflow pages, and full pcache stack
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** — `pager_state_machine/{state,
  transition}` verifies lock/write invariants across all 7 pager states;
  `overflow_page_api/{layout, chain}` computes inline vs overflow payload
  splits and chain counts; `page_struct/{extra, page}` models
  `PCACHE_HDRSZ` alignment; `pcache_api/{page_slot, cache, engine}` implements
  LRU pinning, dirty tracking, and truncation; `pcache_dirty_list/{state,
  list}` manages MRU/LRU dirty eviction; and `pcache_methods/{flags, vtable,
  engine}` gates `sqlite3_pcache_methods2` allocation demands.
- **Join-order barriers, partial indexes, and LIKE/GLOB prefix optimization
  (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` combines hard vs preference join
  barriers in a bitmap lattice; `partial_index_api/{spec, applicability}`
  classifies partial-index implication (`usable`/`unusable`/`inconclusive`);
  and `prefix_like_opt/{pattern, range}` extracts wildcard-free prefixes and
  computes half-open `[lo, hi)` planner scan bounds.

### Preupdate, formatting/PRNG, planner rules, result/RETURNING, R-tree, and savepoint subsystems {#preupdate-planner-result-returning-and-savepoint-subsystems}

Eighteen additional pure-Verum subsystems cover preupdate hooks, SQLite
`printf`/PRNG/randomness, VM progress callbacks, subquery planner transforms,
session rebasing, recursive CTEs, memory release, function result/RETURNING
APIs, row values and rowids, R-tree geometry/index metadata, and savepoint
stacks:

- **Preupdate hooks, progress callbacks, global memory release, and rebasing
  (`preupdate_api`, `progress`, `release_memory_global`, `rebaser`)** —
  `preupdate_api/{context, value_view}` models `INSERT`/`DELETE`/`UPDATE`
  rowid/column preupdate contexts and `old`/`new` value-view access guards;
  `progress/{handler, tick, engine}` fires periodic VM-opcode progress
  callbacks and interrupt decisions; `release_memory_global/{request, engine}`
  drives `sqlite3_release_memory` reclaimable-pool accounting; and
  `rebaser/{config, handle, outcome}` manages session conflict rebasing
  configuration, handles, and outcomes.
- **SQLite `printf`, ARC4 PRNG, and randomness API (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` handles SQLite
  conversion specifiers (`%q`/`%Q`/`%w`/`%z`) with bounded builders and
  accounting; `prng/{seed, arc4, engine}` provides deterministic ARC4 keystream
  draws and `reset_prng`; and `randomness_api/{request, engine}` tracks
  `sqlite3_randomness` noop, reseed, and fill transitions.
- **Subquery planner transforms and recursive CTE queues
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}` gates
  WHERE pushdown across `LIMIT`/window/`DISTINCT` barriers;
  `query_flattening_rule/{rule, context}` evaluates SQLite's 21 subquery
  flattening conditions; `query_invariant_hoist/{dependency, plan}` separates
  loop-invariant from volatile expressions for hoisting; and
  `recursive_cte_queue/{mode, queue}` tracks BFS/DFS work queues and peak depth.
- **Function results, `RETURNING`, row values, and rowids (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** — `result_api/{error,
  payload, engine}` handles `sqlite3_result_*` payloads, subtypes, and
  error-clearing overwrites; `returning_clause_api/{spec, row, engine}` expands
  `RETURNING` projections (`*`/column/rowid/expression) and validates emitted
  row arity; `row_value_api/{shape, compare}` implements tuple arity checks,
  null-safe comparisons, and three-valued `Tri` logic; and `rowid_api/{kind,
  policy}` classifies classic, `INTEGER PRIMARY KEY`, `AUTOINCREMENT`, and
  `WITHOUT ROWID` tables and allocation schemes.
- **R-tree geometry/index metadata and savepoint stacks (`rtree_geom`,
  `rtree_index_info`, `savepoint_ops_api`)** — `rtree_geom/{verdict,
  registration}` encodes `outside`/`partial`/`inside` subtree pruning and
  `(name, kind)`-deduplicated geometry callback registries;
  `rtree_index_info/{bbox, node}` computes N-dimensional bounding-box
  intersection/extent and page fanout thresholds; and `savepoint_ops_api/{op,
  stack}` applies `BEGIN`, `ROLLBACK TO`, and `RELEASE` unwinding on nested
  savepoint stacks.

### Scanstatus, schema/session, shutdown, snapshots, sorter/heap, and statement subsystems {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Eighteen additional pure-Verum subsystems cover `scanstatus_v2` profiling,
schema migration and header version counters, session attachment and shadow
vtab naming, orderly engine shutdown and sleep clamping, WAL snapshots and
isolation levels, soft-heap pressure and external sorting, SQLAR archives,
aggregate/statement introspection, parameter mapping, string matching, and
sub-journal records:

- **Scanstatus profiling, schema migrations, and header version counters
  (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}` models `SQLITE_SCANSTAT_*` fields,
  complex fetch requests, value-shape checks, and reset counters;
  `schema_migration_state/{phase, session}` tracks 7-phase schema rebuilds,
  write-lock phases, and row/index progress; and
  `schema_version_api/{counters, engine}` manages `schema_version`,
  `user_version`, `application_id` magic numbers, and read-only/writable guards.
- **Session handles, attachment rules, and virtual-table shadow metadata
  (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` drives table attachment, 12 session API
  operations, and normalized outcomes; `session_attach_api/{mode, session}`
  enforces explicit/all/filter attachment and skips virtual/WITHOUT ROWID
  tables; and `shadow_vtab_meta_api/{fts5_family, rtree_family}` enumerates
  FTS5 and R-tree shadow-table suffixes and creation rules.
- **Orderly shutdown, sleep clamping, and WAL snapshot/isolation APIs
  (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` tears down the 5 subsystems in reverse
  init order across draining/closing micro-steps; `sleep_api/{request, engine}`
  handles noop requests and minimum-granularity floor clamping;
  `snapshot_api/{handle, op, result}` orders WAL watermarks and normalizes
  `sqlite3_snapshot_*` operations; and `snapshot_isolation_api/{handle, level}`
  classifies `READ COMMITTED`, `REPEATABLE READ`, and `SERIALIZABLE` read
  anomalies and snapshot identity.
- **Soft-heap pressure, external PMA sorting, SQLAR archives, and sub-journals
  (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` tracks high-water usage, pressure
  callbacks, and reclaim/hard-limit admission; `sorter_api/{state, pma, engine}`
  manages auto-spilling PMA runs and merge draining; `sqlar_api/{compress,
  entry}` decides compression thresholds and file/directory archive ratios; and
  `subjournal_api/{mark, record}` computes savepoint rollback counts,
  truncation marks, and on-disk sub-journal record offsets.
- **Aggregate callbacks, statement introspection, parameter slots, and string
  matching (`stmt_aggregate_api`, `stmt_introspect`, `stmt_param_mapping`,
  `strcmp_api`)** — `stmt_aggregate_api/{callback, lifecycle}` tracks plain vs
  window `xStep`/`xFinal`/`xValue`/`xInverse` callbacks and live window rows;
  `stmt_introspect/{counter, flags, sql_view}` exposes `SQLITE_STMTSTATUS_*`
  counters, `busy`/`readonly`/`explain` flags, and original/expanded/normalized
  SQL views; `stmt_param_mapping/{form, mapping}` maps `?`/`?NNN`/`:name`/
  `@name`/`$name` placeholders to 1-based slots; and `strcmp_api/{compare,
  glob, like}` provides iterative `stricmp`/`strnicmp`, `strglob`, and escaped
  `strlike` matching.

### Subprograms, testing harnesses, tracing, triggers, 2PC, and unlock-notify subsystems {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Eighteen additional pure-Verum subsystems cover VDBE subprograms, table
reflection, temp/data directory slots, test-control opcodes, unified testing
harnesses, threadsafe mode downgrade rules, SQL/FTS5 tokenization, trace
v1/v2 callbacks, trigger specs, two-phase commit, transaction rollback ops,
uniqueness/FK constraints, Unix VFS lock styles, unlock-notify deadlock
detection, and `UPDATE ... FROM` validation:

- **VDBE subprograms, table reflection, temp paths, and threadsafety
  (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` tracks trigger/CTE subprograms,
  bounded `RecursionGuard` cycle detection, and `DROP TABLE` invalidation;
  `table_metadata/{column_info, query}` checks autoincrement consistency and
  derives SQLite type affinities; `temp_path/{slot, engine}` enforces
  post-`sqlite3_initialize` freezes on temp/data slots; and
  `threadsafe/{mode, engine}` enforces SQLite's downgrade-only threading model.
- **Test-control opcodes, unified testing harnesses, and tokenizers
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}` classifies 29 `SQLITE_TESTCTRL_*` opcodes by
  production safety; `testing/{coverage, differential, dst, fuzz,
  test_vectors}` integrates phase coverage quotas, rowset/error differential
  comparators, deterministic clocks/schedulers/ledgers, `PropertyMutator`
  fuzzers, and byte vectors; `token_kind_api/{kind, properties}` categorizes
  13 SQL lexer token classes and byte spans; and
  `tokenizer_interface_api/{method, token}` models FTS5 `xTokenize` modes and
  colocated token streams.
- **Tracing v1/v2 surfaces (`trace`, `trace_v1_legacy`, `trace_v2_api`)** —
  `trace/{event, payload, handler}` composes `TraceMask` bitsets, typed
  stmt/profile/row/close payloads, and `TraceHandler` observers;
  `trace_v1_legacy/{kind, engine}` preserves deprecated `sqlite3_trace` /
  `sqlite3_profile` hooks; and `trace_v2_api/{mask, callback, engine}` tracks
  `sqlite3_trace_v2` enable/disable transitions and delivered vs dropped event
  counters.
- **Triggers, 2PC, rollback ops, and uniqueness/FK constraints
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  models `BEFORE`/`AFTER`/`INSTEAD OF` view vs table constraints and
  `OLD`/`NEW` visibility; `two_phase_commit_api/{phase, coordinator}` drives
  multi-DB master/sub-journal commit and crash-recovery phases;
  `txn_rollback_ops/{mode, op, outcome}` encodes `DEFERRED`/`IMMEDIATE`/
  `EXCLUSIVE` locking and transaction outcomes; and
  `unique_constraint_api/{kind, fk_action, constraint}` captures `PRIMARY KEY`/
  `UNIQUE` semantics, five referential actions, and composite FK arity checks.
- **Unix VFS lock styles, unlock-notify deadlock checks, and `UPDATE ... FROM`
  (`unix_vfs_lock_style`, `unlock_notify`, `update_from_api`)** —
  `unix_vfs_lock_style/{style, decision}` resolves `POSIX`/`FLOCK`/`DOTFILE`/
  `NONE`/`PROXY` locking from filesystem capabilities and `unix-none` overrides;
  `unlock_notify/{request, engine}` tracks waits-for graphs, rejects
  self/transitive cycles with `SQLITE_LOCKED` (`6`), and drains waiters on
  blocker release; and `update_from_api/{source, spec}` checks source kinds and
  rejects self-join target updates.

### Upsert, value/VDBE models, invariants, VFS/vtab, WAL2/checkpoint, and WHERE/window subsystems {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Twenty-three additional pure-Verum subsystems complete the `u..z` catalogue
surface across UPSERT, UTF-16, VACUUM INTO, `sqlite3_value` & register models,
pure structural invariants, version/VFS/SHM APIs, view/virtual-table metadata,
WAL2/WAL frame/checkpoint planning, WHERE cost modeling, Win32 VFS paths,
window partitions, and `xFilter` argv frames:

- **UPSERT, UTF-16, `VACUUM INTO`, and `sqlite3_value` / VDBE register models
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target,
  clause}` models `ON CONFLICT` targets and actions; `utf16_codec/{byte_order,
  codec}` encodes/decodes LE/BE `u16` units and swaps pairs;
  `vacuum_into_api/{mode, spec}` separates exclusive in-place rebuilds from
  concurrent `VACUUM INTO`; `value_api/{datatype, value, engine}` and
  `value_dup_api/{handle, registry}` expose `sqlite3_value_*` accessors and
  double-free-safe duplication; and `vdbe_register_model/{kind, flags, cell}`
  enforces mutually exclusive `MEM_*` buffer-ownership bits.
- **Structural invariants and version/VFS/SHM registries (`verify`,
  `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics,
  vdbe_register_consistency, wal_invariants}` pins B-tree ordering/fill,
  file-header validity, join/aggregate bounds, VDBE tag lattices, and WAL
  recovery invariants; `version_api/{identity, compile_option, engine}` serves
  `sqlite3_libversion` and case-insensitive `SQLITE_*` compile options;
  `vfs_api/{entry, registry}` manages VFS registration and default promotion;
  `vfs_xshm_methods/{method, lock_op}` validates 8-slot `SQLITE_SHM_*` lock
  ranges; and `win32_vfs_paths/{kind, prefix}` handles Win32 `MAX_PATH` long
  path (`\\?\` / `\\?\UNC\`) prefixing.
- **View variants and virtual-table metadata/dispatch (`view_variants_api`,
  `virtual_column_api`, `vtab_collation`, `vtab_in`, `vtab_module`,
  `xfilter_argv_api`)** — `view_variants_api/{scope, spec}` tracks `main`/
  `temp`/attached view scopes; `virtual_column_api/{kind, spec}` separates
  normal, `HIDDEN`, and `VIRTUAL`/`STORED` generated columns;
  `vtab_collation/{lookup, engine}` resolves per-constraint collations with
  `BINARY` fallback; `vtab_in/{mode, registry}` tracks `sqlite3_vtab_in`
  query/commit/revert states; `vtab_module/{method_set, version}` validates
  mandatory vtab slots and `iVersion` 1–4 consistency; and
  `xfilter_argv_api/{slot, frame}` checks `LIMIT`/`OFFSET` pushdown frames.
- **WAL2 dual-slot mode, WAL frame layout, and checkpoint plans
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** — `wal2_mode_api/{slot,
  engine}` coordinates single-writer `wal-0`/`wal-1` rotation and checkpoint
  draining; `wal_frame_layout/{constants, file_header, frame_header}` validates
  32-byte file headers, 24-byte frame headers, magics, page sizes, and salts;
  and `walblock/{mode, result, engine}` builds step-by-step plans for
  `PASSIVE`, `FULL`, `RESTART`, and `TRUNCATE` checkpoints.
- **WHERE planner terms, log-est cost modeling, and window partitions
  (`where_clause_term_api`, `where_loop_cost_model`, `window_partition_api`)**
  — `where_clause_term_api/{operator, term, clause}` classifies sargable terms,
  cursor scopes, and join equalities; `where_loop_cost_model/{logest, loop_}`
  computes fixed-point log-estimate costs and loop dominance; and
  `window_partition_api/{boundary, runner}` detects partition boundaries and
  tracks per-partition row counts.

### Affinity, bind, bitvec, B-tree cell, changeset, checkpoint, collation, and commit subsystems {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Twenty-two additional pure-Verum subsystems under the `a..c` catalogue cover
SQLite type affinity, `ALTER TABLE` restrictions, `ATTACH`/`DETACH` and
authorizer hooks, parameter/blob/text/zeroblob binding, pager bitvecs and
B-tree cell headers, changeset apply policies and op codes, checkpoint ranges,
file checksums, client-data slots, collations, column origin/UTF-16 accessors,
two-phase commit notifications, compile-option catalogues, and `CREATE TABLE`
column inference:

- **Affinity, schema alteration, `ATTACH`/`DETACH`, and authorizer hooks
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` implements
  SQLite §3.1 case-insensitive affinity rules, STRICT compatibility, and
  coercion priorities; `alter_table_api/restriction` classifies `ADD COLUMN`
  and `DROP COLUMN` schema rejections; `attach_detach_api/{directive, engine}`
  enforces reserved `main`/`temp` aliases, attachment limits, and
  case-insensitive lookups; and `authorizer_api/{decision, engine}` models
  `SQLITE_OK`/`DENY`/`IGNORE` prepare-blocking verdicts and slot state.
- **Parameter, blob, text, and zeroblob binding (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` validates 32-bit v1 (`INT32_MAX`) and 64-bit v2
  blob sizes and maps violations to `SQLITE_RANGE`/`MISUSE`/`TOOBIG`;
  `bind_parameter_api/{descriptor, table}` maps `?`/`?NNN`/`:name`/`@name`/
  `$name` parameters to 1-based slots; `bind_text_v2/{spec, engine}` enforces
  even byte counts for UTF-16 bindings; and `bind_zeroblob/{spec, engine}`
  clamps negative v1 sizes to zero-length blobs and enforces connection
  `LimitBudget` bounds on v2 bindings.
- **Bitvecs and B-tree cell parsing (`bitvec_api`, `bitvec_test_api`,
  `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}` models 512-byte
  (4096-bit) leaves, 125-entry hash nodes, and 126-element promotion to
  internal nodes; `bitvec_test_api/{bitvec, harness}` drives byte-rounded
  `PagerBitmap` set/clear/reset schedules with duplicate/miss counters; and
  `btree_cell_parse_api/{cell_kind, parsed}` validates page-type bytes
  (`0x0D`/`0x05`/`0x0A`/`0x02`), overflow chains, and structural invariants.
- **Changeset policies/opcodes, checkpoints, checksums, and client data
  (`changeset_apply_policy`, `changeset_op_codes`, `checkpoint_frame_range`,
  `cksm_file`, `client_data`)** — `changeset_apply_policy/{flags, policy}`
  tracks `SQLITE_CHANGESETAPPLY_*` bits and per-conflict outcomes;
  `changeset_op_codes/{conflict, row_op}` maps conflict reasons (1–5),
  dispositions (`OMIT`/`REPLACE`/`ABORT`), and row ops (`INSERT`/`UPDATE`/
  `DELETE`); `checkpoint_frame_range/{range, session}` drains inclusive 1-based
  frame ranges through copy/sync/truncate/done phases; `cksm_file/{status,
  engine}` drives `SQLITE_FCNTL_CKSM_FILE` reserve-byte and corruption passes;
  and `client_data/registry` stores per-connection named handle slots with
  release destructors.
- **Collations, column metadata/UTF-16, commit phase-two, compile options, and
  `CREATE TABLE` defaults (`collation_policy_api`, `column_origin`,
  `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`
  implements `BINARY`, ASCII-folded `NOCASE`, and trailing-space-trimmed
  `RTRIM`; `column_origin/{info, engine}` and `column_text16/{view, engine}`
  expose column origin metadata and UTF-16 byte/code-unit accessors;
  `commit_phasetwo/{phase, engine}` tracks `SQLITE_FCNTL_COMMIT_PHASETWO`
  (`22`) state transitions; `compile_option_detail/{category, flags}` indexes
  well-known `SQLITE_*` build flags case-insensitively; and
  `create_table_default_cols/{implicit, infer}` handles `rowid`/`_rowid_`/`oid`
  aliases and `CREATE TABLE ... AS SELECT` `_N` collision disambiguation.

### Cross-DB refs, CSV/dbpage/declare vtabs, DB handles, DQS, EQP/EXPLAIN, expression planners, and extended codes {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Twenty-one additional pure-Verum subsystems complete the multi-file `c..e`
catalogue across cross-database schema resolution, CSV/`sqlite_dbpage`/vtab
declarations, cursor hints, file-object and DB handle metadata, lookaside
memory release, default values, deferred foreign keys, bind destructors,
double-quoted strings, module drop planning, `EXPLAIN`/`EXPLAIN QUERY PLAN`
formatting, exec row callbacks, expression constant folding/decorrelation/
indexing/precedence, and extended result-code projection:

- **Cross-DB refs, cursor hints, DB handles, file objects, and memory release
  (`cross_db_ref_api`, `cursor_hint_codes`, `database_file_object`,
  `db_handle`, `db_release_memory_api`)** — `cross_db_ref_api/{reference,
  resolver}` resolves qualified and unqualified tables in `main → temp →
  attached` order; `cursor_hint_codes/{flag, hint}` encodes `BTREE_*` seek/
  bulk-load bits and range/flag hints; `database_file_object/{handle,
  registry}` and `db_handle/{handle, engine}` expose schema-to-file mappings
  and `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` accessors; and
  `db_release_memory_api/{lookaside, engine}` drains fixed-size lookaside
  slabs alongside releasable page-cache bytes.
- **Virtual-table options/guards/declarations and module drop plans
  (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`, `drop_modules`)** —
  `csv_vtab_api/{options, schema}` models CSV delimiter/quoting options and
  `CREATE TABLE x(c0 TEXT, ...)` inference; `dbpage_vtab_api/{row,
  write_guard}` enforces read-only, page-1 `writable_schema`, and active-txn
  write guards; `declare_vtab_api/{declaration, engine}` validates `CREATE`
  vtab declarations; and `drop_modules/{keep_list, plan}` partitions
  registered modules into keep and drop sets around `recommended_safe_keep`.
- **Defaults, deferred foreign keys, destructors, and double-quoted strings
  (`default_value_api`, `deferred_fk_api`, `destructor_api`,
  `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`
  distinguishes `CURRENT_*` runtime constants, literals, and `ADD COLUMN`-
  disallowed expressions; `deferred_fk_api/{constraint_mode, violation_set}`
  tracks statement- vs commit-time FK enforcement and pending violation
  counts; `destructor_api/{kind, engine}` models `SQLITE_STATIC`/
  `SQLITE_TRANSIENT`/`DCustom` pointers and invocation accounting; and
  `double_quoted_string_api/{context, resolver}` enforces defensive/legacy DQS
  fallback rules while rejecting legacy DQS in `PRAGMA`.
- **Query plan / opcode output, exec callbacks, and extended result codes
  (`eqp_node_emitter`, `exec_row_callback`, `explain_opcode_dump`,
  `extended_codes`)** — `eqp_node_emitter/{node, render}` tracks cycle-safe
  `EXPLAIN QUERY PLAN` node depths and renders `|--`-indented trees;
  `exec_row_callback/{row, verdict}` checks callback row arity and maps
  non-zero returns to `SQLITE_ABORT` (`4`); `explain_opcode_dump/{row,
  formatter}` formats eight-column pipe-delimited `EXPLAIN` rows; and
  `extended_codes/{state, engine}` projects extended error codes or masks
  them to their primary 8-bit code when disabled.
- **Expression constant folding, decorrelation, expression indexes, and
  operator precedence (`expr_const_folding`, `expr_decorrelation`,
  `expr_index_api`, `expr_precedence_api`)** — `expr_const_folding/{level,
  classify}` evaluates the four-tier constant-folding meet lattice and
  row-loop hoisting eligibility; `expr_decorrelation/{position, eligibility}`
  classifies semi-join, anti-semi-join, scalar, and `FROM` subquery
  decorrelation verdicts; `expr_index_api/{expr_key, spec}` separates plain,
  mixed, and pure-expression indexes; and `expr_precedence_api/{op, level}`
  encodes SQLite's 32 expression operators across 11 precedence tiers and
  left/right/non associativity.

### VFS flags and `a..c` single-file catalogues {#vfs-flags-and-a-c-catalogue-subsystems}

Five L0 VFS flag catalogues and thirty-four single-file `a..c` catalogues
extend interpreter conformance over SQLite's C-API bitmasks, PRAGMA gates,
B-tree balance/seek rules, parameter/column accessors, and SQL expression
evaluators:

- **L0 VFS flag catalogues (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — encode `SQLITE_ACCESS_*`, `SQLITE_IOCAP_*`
  atomic-write size classes, §7.4 `SQLITE_LOCK_*` upgrade transitions, 8-slot
  `SQLITE_SHM_*` / 32 KiB region rounding, and `SQLITE_SYNC_*` bitmasks.
- **Aggregate, bind, backup, autoincrement, and Bloom catalogues
  (`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`,
  `autoincrement_register_api/register_`, `backup_attach_api/init_spec`,
  `bind_clear_api/engine`, `bind_parameter_count_api/count`,
  `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`,
  `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`,
  `clear_bindings_api/clear`)** — pin aggregate-slot allocation, window-fn
  `xStep`/`xFinal`/`xValue`/`xInverse` dispatch, monotonic `AUTOINCREMENT`
  ceilings, backup-init handle checks, parameter count/index/name/clear/
  pointer-destructor rules, and Bloom filter FPR heuristics.
- **B-tree balance/seek, busy backoff, and `carray()` vtab
  (`btree_balance_invariant/invariant_`, `btree_balance_strategy/strategy`,
  `btree_seek_op_codes/op`, `busy_retry_policy/schedule`,
  `carray_vtab_api/vtab`)** — check seven B-tree invariants, `balance_quick`/
  `deeper`/`nonroot` strategy selection, `EQ`/`GE`/`LE`/`GT`/`LT` seek
  inversions, the 12-step default busy-handler schedule, and `carray()`
  element-type and filter checks.
- **PRAGMA gates and sizing (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — cover
  offset-68 BE `application_id` ASCII magics, empty-DB `auto_vacuum`, planner
  `automatic_index` warnings, page/KiB `cache_size` calculations, ASCII `LIKE`
  case folding, `cell_size_check` `SQLITE_CORRUPT` (`11`), and
  `compile_options` availability resolution.
- **SQL expressions, column accessors, compound SELECT, and conflict actions
  (`between_op_api/rewrite`, `case_when_api/shape`, `char_fn_api/fn_`,
  `check_tri_valued_api/verdict`, `column_count_api/count`,
  `column_decltype_api/decltype`, `column_origin_name_api/trace`,
  `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — cover tri-valued `BETWEEN`/`CHECK`
  (`275`), `CASE` nullability, `char`/`unicode`/`hex`/`unhex` arities, column
  count/decltype/origin/type coercions, `UNION`/`INTERSECT`/`EXCEPT` chaining,
  `concat_ws` NULL-skipping, and `ON CONFLICT` (`ROLLBACK`..`REPLACE`) codes.

### `d..j` single-file catalogues {#d-j-single-file-catalogue-subsystems}

Forty single-file `d..j` catalogues extend interpreter conformance over
connection introspection, PRAGMA and journal-mode state machines, DDL/FK
validation, planner expression/hint rules, and SQL/FTS5/JSON1 built-ins:

- **Connection introspection, errors, and memory release
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — pin `sqlite3_data_count` phases, dirty-page
  `cacheflush`, schema filenames and readonly reasons, per-connection cache
  release thresholds, `dbpage` write guards, 13 `SQLITE_DBSTATUS_*` opcodes,
  SQL error byte offsets and primary/extended `errstr` lookups, and
  `sql`/`expanded_sql`/`normalized_sql` pointer lifetimes.
- **PRAGMA gates, journal modes, and incremental vacuum
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** — cover
  external commit detection, `foreign_keys` and transaction-scoped
  `defer_foreign_keys` gating, freelist fragmentation advice,
  `incremental_vacuum(N)` step clamping, six `journal_mode` profiles,
  WAL/rollback exclusive-lock transition planning, and post-commit
  `journal_size_limit` truncation.
- **DDL/DML, foreign keys, views, and conflict verbs
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — test `(N, M)` declared-type parsing with
  overflow saturation, `sqlite3_drop_modules` keep-set partitioning,
  `DROP VIEW [IF EXISTS]` checks, 7-phase trigger/FK write ordering,
  `PRAGMA foreign_key_check` rows, and `INSERT OR` conflict verbs (`1..5`).
- **Expressions, planner hints, literals, and identifier hashing
  (`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`,
  `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`,
  `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`,
  `index_scan_hint_api/flag`)** — validate datetime units and modifiers, §4.2
  expression affinity and `COLLATE` carry precedence, `IN`-subquery
  materialization strategies, REAL-vs-INTEGER storage-class guards, ASCII
  case-insensitive `HashTable`, `INDEXED BY`/`NOT INDEXED` hints, and
  scan-hint bitmasks.
- **SQL functions, JSON aggregates, FTS5, and virtual tables
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — cover `printf`/
  `format` `%q`/`%Q` specifiers, 13 FTS5 auxiliary callbacks and `offsets()`
  hit rendering, `generate_series` defaults and directions, `LIKE`/`GLOB`
  index-range reductions, three-valued `iif()`, and `'J'`-subtype (`0x4A`)
  `json_group_array`/`json_group_object` accumulators.

### `j..r` single-file catalogues {#j-r-single-file-catalogue-subsystems}

Forty single-file `j..r` catalogues extend interpreter conformance over JSON1
merge/walker semantics, SQL NULL/numeric/ordering rules, PRAGMA durability and
isolation toggles, pager/cache/mmap budgets, and open/prepare/readonly C-API
contracts:

- **JSON1, keywords, SQL operators, and NULL/numeric helpers
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — cover RFC 7396 merge-patch verdicts, `json_each`/`json_tree` 8-column
  walkers, 147 SQLite keywords and quoting advice, `LIKE ESCAPE` validation,
  `LIMIT`/`OFFSET` overflow guards, `IS`/`IS DISTINCT FROM`,
  `NULLIF`/`COALESCE`/`IFNULL` evaluation, NUMERIC affinity coercions, and
  decimal/`0x`/`0b`/scientific literal parsing.
- **Collations, ordering, byte lengths, and PRNG built-ins
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — validate ASCII
  `NOCASE` byte folding vs ICU locale policies, `octet_length()` serial-type
  widths (including the `Int64.MIN` 8-byte bound), `ORDER BY` `NULLS FIRST`/
  `LAST` and column-index checks, `sqlite3_randomness` seeding/reseed
  thresholds, and `random()`/`randomblob(n)` clamping.
- **PRAGMA gates, toggles, and durability policies
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — test
  `legacy_alter_table` rewrites, schema format versions `1..4`, `locking_mode`
  WAL-without-SHM and lazy switches, `analysis_limit` sample caps, deferred
  transaction-boundary `foreign_keys` flips, `optimize` bitmasks,
  `query_only` `SQLITE_READONLY` (`8`) gates, `synchronous` `OFF`..`EXTRA`
  durability ranks, and `read_uncommitted` shared-cache/WAL rules.
- **Memory, page cache, mmap, backup pacing, and write-back
  (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — pin split small/large lookaside routing,
  `mmap_size` page-size rounding and ceilings, `sqlite3_backup_step` pacing
  and ETA calculations, `-2000` KiB `cache_size` page counts, power-of-two
  `page_count` validation (`512..65536`), and token-bucket write-back budgets.
- **Open/prepare flags, mutexes, progress ticks, and readonly modes
  (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — cover 14 `SQLITE_MUTEX_*` classes, 11
  `SQLITE_OPEN_*` flags and mode-conflict checks, comment/whitespace SQL tail
  walking, `SQLITE_PREPARE_*` pinning flags, `sqlite3_progress_handler` ticks
  (`SQLITE_INTERRUPT = 9`), 7 `SQLITE_READONLY_*` extended codes, and readonly
  `-shm` fallback resolution.

### `r..z` single-file catalogues {#r-z-single-file-catalogue-subsystems}

The final sixty-four single-file `r..z` catalogues complete interpreter
conformance coverage across the entire `core.database.sqlite.native` catalogue
surface:

- **Triggers, PRAGMAs, durability, and temp/WAL settings
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — pin recursive-trigger depth limits
  (`SQLITE_TOOBIG = 18`), `u32` schema-cookie invalidation, `secure_delete`
  `OFF`/`ON`/`FAST` (`3.31.0`), `synchronous` WAL/rollback risks, `temp_store`
  backing resolution, offset-60 `user_version` migrations, `VACUUM` truncation
  savings, and 1000-frame `wal_autocheckpoint` resets.
- **Statement lifecycle, scanstatus, telemetry, and transaction state
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — test 8
  `SQLITE_SCANSTAT_*` and 9 `SQLITE_STMTSTATUS_*` opcodes, statement busy/
  expired/EXPLAIN/readonly probes, POSIX and Windows errno classifiers, 64-bit
  row-change counters with 32-bit saturation, `SQLITE_TRACE_*` masks,
  multi-schema `txn_state` upgrades, and `update_hook` database scopes.
- **Planner, statistics, subqueries, sorters, and VDBE subprograms
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — validate `RETURNING` pre/post snapshots,
  reverse index scans, K-way sorter spill and merge passes, `sqlite_stat1`/
  `sqlite_stat4` rows and sample blobs, coroutine yield/resume balance,
  subquery flatten/materialize/coroutine strategies, `DELETE` truncate
  blockers, `UNION ALL` flattening, and VDBE subprogram call stacks.
- **Values, encoding, builders, SQL functions, and URI parameters
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — cover
  `regexp(pattern, subject)` lookup, `'J'`/`'B'` subtypes and
  `SUBTYPE_NOCHANGE`, record serial types `0..13+`, `sqlite3_str` UTF-8 and
  `TOOBIG` (`18`) semantics, `string_agg`, strict `Int64` and URI parameter
  decoders, `unixepoch()`, RFC 3629 UTF-8 validation, `frombind` audit tags,
  and typed `value_pointer` matching.
- **C-API config, authorization, snapshots, VFS clock/PRNG, and zeroblobs
  (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — pin 33 authorizer
  action codes, deprecated shared-cache and soft-heap wrappers, WAL snapshot
  salt comparisons, 20 `SQLITE_DBCONFIG_*` toggles (`1000..1019`), `3045002`
  version formatting, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`, and
  `zeroblob` materialisation regions.
- **Virtual-table protocols, file-control opcodes, and SHM barriers
  (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — validate 16
  `SQLITE_INDEX_CONSTRAINT_*` opcodes, `DISTINCT` modes `0..3`, streaming
  `vtab_in_first`/`_next`, `vtab_nochange` skip actions, `xFindFunction`
  overloads, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, `xUpdate`
  classification, 40 `SQLITE_FCNTL_*` opcodes, and `MoSeqCst` `xShmBarrier`
  double-checked fencing.

## How an INSERT flows (bottom-up)

To pin "what does the engine actually do":

1. **L7** receives `db.execute("INSERT INTO t VALUES (1)")`.  The
   capability gate checks the connection is `CmWrite` or `CmAdmin`.
2. **L6** acquires the prepared-statement cache; if the SQL is not
   cached, calls `compile(sql)` on **L5**.
3. **L5.lexer** tokenises `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`,
   `)`.
4. **L5.parser** assembles `SqlStatement.SInsert(InsertStmt { … })` into the
   AST.
5. **L5.resolver** binds `t` to the schema-cached table id, resolves
   column types, applies affinity to literal `1`.
6. **L5.planner** picks "rowid path" (no index needed for a single
   literal-value insert) and produces a small plan.
7. **L5.codegen** emits a `VdbeProgram` of opcodes including
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** seeds cursors from the connection; **L4.interpreter**
   runs `step()` until `Done` or `ExecError`.
9. **L4.opcodes** (`Insert`) write into the cursor's row store or, for
   page-backed cursors via `cursor_btree_bridge`, call `op_insert` on the
   materialized leaf page (returning an error rather than splitting if the
   leaf would overflow).
10. When persisting to disk, dirty pages flow through **L1.page_cache**,
    **L1.pager** (WAL frame or rollback journal), and **L0.posix_vfs**
    (`pwrite` + `fsync`) on commit.
11. **L4** returns `Done` to **L6** which writes back cursor positions and
    pending row writes to the connection.
12. **L7** maps `Done` to `Result.Ok(())`.

If anything fails at L1..L4, the error bubbles up as `ExecError(code,
msg)`, gets wrapped by L6 as `StmtError`, and L7 surfaces it as
`SqliteApiDbError.DbStmtError(_)` (or one of the more specific L7 variants if
the code matches a well-known class — `SqliteApiDbError.DbConstraint`,
`SqliteApiDbError.DbBusy`, `SqliteApiDbError.DbReadonly`). The adapter layer in
`core.database.sqlite.error` maps those internal L7 variants onto Spindle's
common `DbError.Adapter` and `DbError.QueryFailed` variants.

### Encryption key derivation capabilities {#encryption-kdf-capabilities}

Page-level encryption under `core.database.sqlite.native.encryption.kdf` separates **semantic KDF capability** from archive completeness:

| Algorithm | Constructor | `capability()` | `derive(...)` behavior |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Copies a caller-supplied key matching `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Derives a key via RFC 8018 PBKDF2-HMAC-SHA256 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Validates parameter bounds and returns `KdfError.KeUnsupported(...)` without silent fallback |

Query `supported_kdf_names()` or `kdf_capability_by_name(&name)` before opening an encrypted database when presenting KDF choices to callers:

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

Sibling modules under `core.database.sqlite.native.encryption` cover page selection, key rotation, and AEAD framing:

- **`encryption.policy`** — `EncryptionPolicy` selects whether to encrypt every page (`EpEncryptAll`), user pages `>= 2` while leaving the page-1 SQLite header readable (`EpUserPagesOnly`), or no pages (`EpNone`) via `should_encrypt`.
- **`encryption.key_ring`** — `KeyRing` tracks active and historical key material across rotations: `install` closes the previous active key's validity window and returns a monotonic `key_id`, `lookup` resolves historical keys for decryption during rotation, and `retire` drops only historical keys while refusing to retire the current active key.
- **`encryption.cipher`** — `PageCipher` implementations include `null_cipher()` (0-byte overhead passthrough), `aes_gcm_cipher(key)` (AES-256-GCM), and `chacha20_cipher(key)` (ChaCha20-Poly1305), both framing pages as `nonce (12B) || ciphertext || tag (16B)` and reporting `CeAuthFailure` on wrong keys or tampered bytes and `CeMalformedPage` on truncated frames.

## Testing strategy per layer

| Layer | Smoke (typecheck-pass) | Run-tests | Property tests | Differential vs C-SQLite |
|-------|-----------------------|-----------|----------------|--------------------------|
| L0 | ✓ (catalogues per VFS method) | ✓ `memdb_open_write_read.vr` | scaffolded, no harness yet | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (single page); multi-page demoted typecheck-pass (interpreter perf) | journal-replay vectors | — |
| L2 | ✓ (varint, affinity, collation, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | varint round-trip | byte-vectors against C |
| L3 | ✓ | — | scaffolded | — |
| L4 | ✓ (per opcode) | — | — | — |
| L5 | ✓ (per SQL feature) | — | — | Cross-implementation SQL differential fixtures vs C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Comparing observed results

The differential comparator accepts two `RunResult` values and a comparison mode. Exact rows preserve order. Rowset equivalence allows reordering and requires the same multiplicity for every row. Error-class comparisons require both executions to report the expected error class.

For a side-effect comparison, build the observation with `side_effect(changes, last_insert_rowid, pragmas_after)`. Each `pragma_state(name, value)` records one observed setting. The comparator checks both counters and the observed names and values, including repeated observations. Changing one setting produces a mismatch even when the number of observations stays the same.

### Building the library

The standard-library precompiler checks the selected source modules and lowers method bodies under the strict VBC policy. An unresolved reference in a library method must be fixed in the module that declares the call. A failed semantic check prevents publication of the library archive.

## See also

- [`core.database`](./database) — Spindle framework overview, capability
  levels, connection pooling, and public SQLite API.
- [`core.database.postgres`](./database-postgres) — pure-Verum PostgreSQL driver.
- [`core.database.mysql`](./database-mysql) — pure-Verum MySQL 8 driver.
- The catalogue-naming guardrail — a CI test that walks
  `core/database/sqlite/native/` on every run and prevents
  stdlib-name shadowing inside catalogues
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
