---
title: "Loom — Pembahasan Mendalam Mesin SQLite"
description: "Arsitektur per lapisan dari core.database.sqlite.native — dari VFS hingga API publik, dengan rincian tingkat modul, aliran data, dan invarian lapisan."
status: partial
status_detail: "Cincin 5 (domain). Lapisan SQLite native L0 hingga L7 memiliki cakupan kesesuaian interpreter di seluruh l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection}, dan subsistem alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state}, serta window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; persistensi pager multi-halaman penuh, pemulihan disk langsung, dan validasi diferensial SQL lintas-mesin masih bersifat parsial."
sidebar_position: 2
locale: "id"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/id/docs/stdlib/database-sqlite-architecture"
---

# Loom — Pembahasan Mendalam Mesin SQLite {#loom-sqlite-engine-deep-dive}

Halaman ini melengkapi gambaran umum tingkat tinggi di [`core.database`](./database)
dengan pembedahan lapis demi lapis untuk setiap modul di bawah
`core/database/sqlite/native/l*`. Gunakan halaman ini sebagai urutan bacaan saat
mempelajari mesinnya secara langsung (alih-alih permukaan katalog).

Desainnya terbagi menjadi delapan lapisan, L0 hingga L7, dengan dua aturan
tegas: setiap lapisan hanya bergantung pada lapisan di bawahnya, dan setiap
lapisan memiliki tepat satu batas ke atas yang stabil. Katalog berada *di samping*
mesin — katalog adalah spesifikasi bertipe yang dikonsumsi oleh lapisan yang
memiliki fitur terkait, bukan bagian dari rantai pemanggilan.

Pembagian lapisan (diringkas kembali di sini agar Anda tidak memerlukan
referensi eksternal apa pun):

| Lapisan | Tanggung jawab | Kontrak ke atas ke lapisan di atasnya |
|---------|----------------|---------------------------------------|
| L0 | VFS — buka berkas / pread / pwrite / fsync / kunci | I/O halaman tingkat byte pada berkas virtual |
| L1 | Pager — tembolok halaman, mode jurnal (rollback atau WAL), CRC | pegangan `PageFrame` bertipe dengan jaminan checksum |
| L2 | Kodek rekaman — varint, tata letak kolumnar, afinitas tipe | kodek header `SerialType` + aturan afinitas/kolasi |
| L3 | B-tree — halaman indeks, penyeimbangan, pemindaian rentang | `Btree` + `BtreeCursor` + pembantu tata letak sel/halaman |
| L4 | VDBE — penerjemah bytecode, berkas register | aliran `Opcode` (`VdbeProgram`) → aliran baris |
| L5 | Kompilator — SQL → program VDBE | `VdbeProgram` dari `Text` SQL |
| L6 | Sesi — status multi-pernyataan, savepoint, hook | tampilan `SqliteNativeConnection` bercakupan sesi |
| L7 | API Publik — `Database`, `PreparedStatement` | permukaan tempat setiap pengguna terikat |

## Gambaran Umum {#bird-s-eye}

```text
                ┌──────────────────────┐
                │  L7  API Publik      │  Database, PreparedStatement
                │     (fasad)          │  open_*, query_*, transaction
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L6  Sesi            │  SqliteNativeConnection, SchemaCache,
                │   (status per-konek) │  jembatan ke/dari kursor L4
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L5  Frontend SQL    │  lexer→parser→AST→resolver
                │   (teks → bytecode)  │  →planner→codegen
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L4  VDBE            │  VdbeProgram, Register,
                │    (VM bytecode)     │  tabel Cursor
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L3  B-tree          │  Cursor, Page, Balance,
                │  (halaman berkunci)  │  rantai Overflow
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L2  Rekaman         │  Varint, afinitas tipe,
                │    (kodek baris)     │  kolasi, mode ketat
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L1  Pager           │  Actor, tembolok halaman,
                │ (halaman tahan lama) │  WAL + jurnal rollback
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L0  VFS             │  VfsProtocol, MemDb,
                │    (byte mentah)     │  Posix, Mock, locking, shm
                └──────────────────────┘
```

Baca dari atas ke bawah untuk mengetahui "apa permukaan publiknya", baca dari
bawah ke atas untuk mengetahui "apa yang sebenarnya dilakukan INSERT". Sisa
dokumen ini menelusuri lapisan dari bawah ke atas karena itulah urutan tempat
jaminan disusun.

## Mulai cepat {#quick-start}

Uji langsung VFS dalam memori L0 (`memdb_vfs`) bersama penyandian varint L2 (`varint`) dan inferensi afinitas tipe SQLite §3.1 (`affinity`):

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: sandikan varint rowid 64-bit dan simpulkan afinitas kolom SQLite.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: tulis varint yang disandikan ke berkas VFS dalam memori lalu baca kembali.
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

## L0 — sistem berkas virtual {#l0-virtual-filesystem}

**Tanggung jawab.** Menyembunyikan sistem operasi di balik protokol
penyimpanan-byte-tahan-lama yang minimal. Segala sesuatu di atas L0 hanya
berbicara dengan `VfsProtocol`. Lapisan ini TIDAK mengetahui tentang halaman,
transaksi, atau SQL — hanya berkas dan byte.

**Modul di `core/database/sqlite/native/l0_vfs/`**

| Berkas | Tujuan |
|--------|--------|
| `vfs_protocol.vr` | Definisi protokol `VfsProtocol` (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) beserta bidang bit `OpenFlags`, enum `AccessKind`, `VfsError` |
| `file_vfs.vr` | Implementasi VFS berbasis berkas sinkron bersama yang menopang adaptor platform |
| `posix_vfs.vr` | Backend Linux dan macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); mengekspor ulang `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` di atas `core.sys.common` serta modul syscall/`libSystem` platform |
| `win32_vfs.vr` | Backend Windows (`@cfg(target_os = "windows")`); mengekspor ulang `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Implementasi RAM-murni untuk basis data `:memory:` dan eksekusi DST. Penyimpan potongan selaras-halaman; deterministik |
| `mock_vfs.vr` | Backend injeksi-kesalahan (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — digunakan oleh pengujian simulasi deterministik |
| `locking.vr` | Mesin status penguncian tingkat-berkas lima-status milik SQLite (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) beserta offset byte yang sudah dikenal `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Segmen indeks-WAL lokal-proses dengan pemetaan wilayah dan kunci advisori |
| `clock.vr` | Permukaan `xCurrentTime` / `xCurrentTimeInt64`; lihat katalog `vfs_xcurrenttime_api` |
| `registry.vr` | Registri VFS-bernama (`sqlite3_vfs_register`); menyelesaikan rantai VFS saat pembukaan |
| `mod.vr` | Ekspor ulang publik |

`ShmSegment.map(index, size, extend)` mengembalikan irisan mutable dari
wilayah 32 KiB. Wilayah baru diisi nol. Setelah irisan keluar dari cakupan,
memetakan indeks yang sama lagi memperlihatkan byte yang ditulis melaluinya.
Indeks yang hilang dengan `extend=false` mengembalikan `NotFound`. Kedua
implementasi segmen menyimpan wilayahnya di memori proses. `MappedFileShm`
juga mencatat jalur VFS.

**Batas ke atas.** `SqliteFile` (pegangan berkas terbuka) beserta instans
`VfsProtocol`. L1 memperoleh keduanya pada saat pembukaan koneksi dan
menyimpannya selama masa hidup koneksi.

**Invarian.**
- Pegangan berkas tidak pernah hidup lebih lama dari instans VFS-nya.
- Transisi penguncian mengikuti urutan linear di `locking.vr`; lompatan
  ilegal (mis. `SHARED → EXCLUSIVE` secara langsung) mengembalikan
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` harus menghasilkan byte nondeterministik untuk penggunaan
  produksi; katalog `vfs_xrandomness_api` mengklasifikasikan sumber berdasarkan
  kualitas sehingga `PosixVfs` produksi menolak entropi tiruan atau berkualitas
  rendah.

**Pemeriksaan asap runtime.**
- `memdb_open_write_read` — membuka berkas dalam-memori, menulis 128 byte pada offset 0 dan offset 4096, membaca keduanya kembali byte-per-byte, lalu menutup.

## L1 — pager (aktor) {#l1-pager-actor}

**Tanggung jawab.** Mengubah penyimpanan byte mentah menjadi *halaman*
transaksional yang tahan lama. Memiliki tembolok halaman, jurnal WAL atau
rollback, dan loop checkpoint. Segala sesuatu di atas L1 melihat halaman —
tidak pernah byte.

**Modul di `core/database/sqlite/native/l1_pager/`**

| Berkas | Tujuan |
|--------|--------|
| `pager.vr` | Permukaan publik — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | Pager berjalan sebagai aktor tersupervisi. Pembaca konkuren berbagi snapshot; penulisan diserialisasi melalui kotak surat |
| `page_cache.vr` | Tembolok LRU untuk buffer halaman yang dimiliki. Cap generasi membatalkan entri usang. Halaman yang disematkan dan halaman kotor saat ini tetap residen hingga dapat dilepaskan. |
| `db_header.vr` | Header berkas basis data SQLite 100-byte (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` di offset 68, `user_version` di offset 60, dll.). Offset tertaut ke katalog `application_id_pragma` dan `user_version_pragma` |
| `recovery.vr` | Deteksi hot-journal dan rollback saat pembukaan koneksi. Lihat katalog `hot_journal_detector` |
| `checkpointer.vr` | Loop checkpoint mode-WAL. Berjalan sebagai aktor saudara dengan tekanan balik melalui kedalaman kotak surat |
| `savepoint.vr` | Pembukuan SAVEPOINT / RELEASE / ROLLBACK TO di dalam pager |
| `snapshot.vr` | Implementasi sqlite3_snapshot_get / _open; tersambung ke `snapshot_get_open_api` |
| `wal_index.vr` | Bagian hash indeks-WAL `.shm` dalam-memori, header salinan ganda, penanda pembaca, dan pelacakan backfill terbatas |
| `wal_page_arena.vr` | Arena `PageSlab` bertanda generasi dan `PageHandleMap` untuk buffer halaman WAL |
| `wal_reader.vr` | Pencarian bingkai WAL yang dibatasi snapshot dan verifikasi checksum |
| `wal_state.vr` | Transisi status jumlah bingkai, salt, dan backfill WAL |
| `wal_writer.vr` | Penambahan bingkai WAL, publikasi commit ke dalam `WalIndex`, reset dengan rotasi salt, dan pemotongan (truncation) |
| `wal_pager.vr` | Pager berbasis WAL yang menggabungkan penyanggaan baca-tulis-sendiri (read-your-writes), snapshot pembaca beku, dan pengurasan `CheckpointMode` ke pager dasar |
| `wal_actor_bridge.vr` | Jembatan pesan `WalPagerActor` (`wal_pager_apply`, `wal_pager_apply_batch`) yang mengekspos `WalPager` di bawah protokol aktor pager |
| `dst_wrapped_pager.vr` | Penyuntik kesalahan berbasis jadwal `DstWrappedPager` (`FaultDiskFull`, `FaultPowerLoss` terminal) dan hook pembukaan ulang pasca-crash |
| `vfs_injection.vr` | Pabrik `VfsInjection` (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) untuk memilih VFS pendukung saat pembukaan pager |
| `journal/wal.vr` | Checksum WAL dan format wire. Header berkas 32-byte mendahului bingkai-bingkai, masing-masing dengan header 24-byte dan satu halaman data. |
| `journal/rollback.vr` | Tata letak jurnal-rollback — dikodekan sesuai `journal_header_api` |
| `mod.vr` | Ekspor ulang publik |

Penyandi halaman di `native.encryption.cipher` menggunakan kunci 32-byte.
AES-256-GCM dan ChaCha20-Poly1305 mengodekan nonce 12-byte, byte halaman
terenkripsi, dan tag autentikasi 16-byte. Dekripsi mengembalikan `CeAuthFailure`
untuk kunci yang salah atau tag yang diubah, dan `CeMalformedPage` untuk
bingkai yang terlalu pendek untuk menampung nonce dan tag. Enkripsi menurunkan
nonce dari nomor halaman. Menulis ulang halaman yang sama di bawah kunci yang
sama akan menggunakan ulang nonce tersebut, sehingga konstruktor ini
memerlukan kunci baru untuk penulisan ulang semacam itu.

**Akses halaman.** `pager_read` mengembalikan `PageFrame` yang dimiliki.
Gunakan `page_number()`, `bytes()`, dan `is_dirty()` untuk memeriksa bingkai.
Untuk mengganti halaman, teruskan `PageFrame.new(number, data)` ke `pager_write`.
Penulisan mencapai berkas basis data selama `pager_flush` atau `pager_commit`.

**Invarian.**
- Bingkai yang dikembalikan dari pembacaan memiliki citra halamannya sendiri.
  Penggantian tembolok dan checkpoint berikutnya mempertahankan byte di dalam
  bingkai tersebut.
- Magic WAL memilih kata masukan little-endian atau big-endian untuk dua jumlah
  32-bit bergulir. Pemulihan memeriksa 24 byte pertama dari header berkas, lalu
  delapan byte pertama dari setiap header bingkai beserta isi halamannya.
  Penulis yang dibuka kembali melanjutkan dari commit terverifikasi terakhir.
  [Format berkas WAL SQLite](https://www.sqlite.org/fileformat2.html#walformat)
- Deteksi hot-journal berjalan sebelum pembacaan pertama pada setiap pembukaan.

**Katalog yang mengunci perilaku.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — kodek rekaman {#l2-record-codec}

**Tanggung jawab.** Mengodekan/mendekode format rekaman baris SQLite. Membaca
urutan byte dan menghasilkan daftar nilai register bertipe; menuliskannya
kembali.

**Modul di `core/database/sqlite/native/l2_record/`**

| Berkas | Tujuan |
|--------|--------|
| `record.vr` | Pengurai/pembangun header rekaman; kode tipe berawalan varint diikuti oleh byte payload mentah |
| `varint.vr` | Kodek varint SQLite (1..9 byte; kelanjutan bit-tinggi). Diuji bolak-balik terhadap vektor C-SQLite di `varint_roundtrip.vr` |
| `affinity.vr` | Pengklasifikasi afinitas tipe (TEXT / NUMERIC / INTEGER / REAL / BLOB); mencerminkan katalog `affinity_matrix_api` |
| `type_coercion.vr` | Konversi implisit berbasis-afinitas (TEXT→NUMERIC untuk aritmetika; INTEGER→TEXT untuk penggabungan); pengklasifikasi 7-arah |
| `collation.vr` | Struct rekaman `Collation` (`CollationKind`, `UserCollationFn`, `CollationRegistry`); menyertakan BINARY, NOCASE, RTRIM di dalam pohon kode |
| `strict.vr` | Penegakan tipe-kolom tabel-STRICT; menolak nilai yang tidak cocok dengan tipe yang dideklarasikan |
| `mod.vr` | Ekspor ulang publik |

**Batas ke atas.** `SerialType`, `RecordError`, `encode_record_header`,
dan `decode_record_header` (beserta varint, afinitas, kolasi, dan
pengklasifikasi tipe-ketat) — L3 dan L4 menyimpan serta mendekode payload rekaman
di dalam sel b-tree.

**Invarian.**
- Bolak-balik: `decode_record_header(encode_record_header(ts))` memulihkan `ts`
  untuk setiap `List<SerialType>` yang valid (tercakup oleh rangkaian properti
  rekaman L2).
- Varint tidak pernah menghasilkan pengodean yang lebih panjang dari 9 byte;
  tidak pernah lebih pendek dari minimum kanonis.
- Mode ketat menolak nilai jika dan hanya jika koersi afinitas akan
  mengubahnya.

**Katalog yang mengunci perilaku.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-tree {#l3-b-tree}

**Tanggung jawab.** Menyusun halaman menjadi struktur berkunci yang terurut.
Memiliki kursor yang memindai maju / mundur / mencari berdasarkan kunci, beserta
algoritma penyeimbangan yang membagi dan menggabungkan halaman saat penyisipan/penghapusan.

Modul terpilih di `core/database/sqlite/native/l3_btree/`

| Berkas | Tujuan |
|--------|--------|
| `comparator.vr` | Membandingkan rowid 64-bit bertanda dan menemukan kunci atau posisi penyisipannya pada satu halaman |
| `btree.vr` | Permukaan `Btree` non-generik publik — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Operasi tingkat tinggi `btree_seek`, `btree_insert_at_cursor`, dan `btree_delete_at_cursor` terhadap halaman `PageStore` yang dimaterialisasi |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (jembatan baca/tulis baris `op_insert`/`op_delete`/`op_column`/`op_rowid` berada di `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Penurunan akar-ke-daun, pencarian sel biner, dan navigasi pohon halaman maju/mundur |
| `page_layout.vr` | Format halaman 4-jenis-sel: leaf-table (0x0D), interior-table (0x05), leaf-index (0x0A), interior-index (0x02) |
| `balance.vr` | Penyeimbang 3-strategi (Quick / Deeper / Nonroot) sesuai `btree_balance_strategy` |
| `overflow.vr` | Rantai overflow payload-sel. Ambang batas lokal min/maks cocok dengan rumus spesifikasi |
| `record_compare.vr` | Pembanding rekaman Binary, NOCASE, RTRIM, dan DESC yang mengikuti urutan kelas penyimpanan SQLite |
| `integrity.vr` | Pemeriksaan struktural pada halaman B-tree dan pemeriksaan rantai daftar-bebas terpisah |
| `mod.vr` | Ekspor ulang publik |

`check_page(page_no, page_bytes, page_start)` melaporkan nomor halaman untuk
header atau larik penunjuk yang terpotong, offset header yang tidak valid, atau
penunjuk sel di luar wilayah isi yang dideklarasikan. Tipe halaman yang tidak
dikenal mempertahankan byte mentahnya. Larik penunjuk berada dalam urutan kunci,
sehingga offset fisiknya dapat bertambah atau berkurang. `check_tree` memeriksa
halaman akar yang diberikan. `check_freelist` mengikuti rantai batang
daftar-bebas dan membandingkan jumlahnya dengan panjang yang dideklarasikan.

**Batas ke atas.** `BtreeCursor` — posisi berstatus di dalam b-tree; buram (opaque)
bagi VDBE kecuali melalui fungsi pembantu kursor dan jembatan L4.

`binary_search_cells` mengambil jumlah sel halaman terurut, target, dan
callback yang membaca kunci sel pada suatu indeks. Saat cocok, fungsi ini
mengembalikan indeks tersebut dengan `Equal`. Saat tidak cocok, fungsi ini
mengembalikan sel pertama yang lebih besar dengan `Greater`, atau jumlah sel
dengan `Less` jika kursor seharusnya berada setelah akhir. Halaman kosong
mengembalikan indeks nol dengan `Less`.

`materialize_page(bytes, db_header_offset, budget)` membaca sel-sel pada satu
halaman B-tree. Bangun `budget` dengan `compute_local_payload_budget(page_size,
reserved)` menggunakan nilai header basis data. Gunakan offset 100 untuk halaman
satu dan 0 untuk halaman lainnya. Kodek memeriksa geometri yang diberikan dan
mempertahankan byte cadangan di akhir setiap halaman fisik.

`op_column` membaca rekaman tabel atau indeks yang dipilih melalui penyimpan
halaman kursor. Operasi ini mengikuti halaman overflow, menghormati byte trailer
cadangan, dan mendekode teks dengan pengodean UTF-8, UTF-16LE, atau UTF-16BE
dari header basis data. `NULL` SQL yang tersimpan tetap bernilai null di setiap
kolom. Gunakan `op_rowid` untuk membaca pengidentifikasi baris bertanda dari
sel tabel. Halaman yang hilang, rekaman yang rusak, dan posisi kursor yang tidak
valid mengembalikan kesalahan kursor.

`serialize_page` mengemas ulang halaman yang telah dimaterialisasi pada ukuran
halaman aslinya. Untuk sel dengan payload overflow, sel yang dimaterialisasi
berisi byte yang disimpan pada halaman tersebut dan penunjuk empat-byte ke
halaman overflow pertama. Membaca sisa rekaman mengharuskan mengikuti rantai
overflow. Pemilihan panjang payload lokal bergantung pada tipe halaman B-tree
maupun ukuran halaman yang dapat digunakan.
[Format halaman B-tree SQLite](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Akar tetap berada pada nomor halamannya yang ada ketika tingginya berubah.
`apply_balance_decision` memindahkan isi B-tree ke dalam anak yang dialokasikan
saat bertumbuh. Sediakan buffer halaman tujuan ketika basis data menggunakan
ruang cadangan. Saat menyusut, operasi ini mengikuti satu-satunya anak milik
akar. Jika isinya muat di dalam akar, hasilnya berisi akar pengganti dan nomor
halaman anak yang akan dipensiunkan. Jika tidak muat, hasilnya tidak berisi
perubahan halaman. Penulisan dan pemensiunan yang dikembalikan harus diterapkan
bersama-sama dalam transaksi pager. Header basis data pada halaman satu dan
trailer halaman yang ada tetap berada pada lokasi fisiknya. Ekstensi VFS yang
memelihara checksum atau trailer terautentikasi memiliki tanggung jawab atas
perubahan apa pun yang diperlukan oleh trailer tersebut.

Operasi kursor VDBE `op_insert` dan `op_delete` menulis sel terkodekan dari
daun yang dimaterialisasi. Penyisipan memerlukan sel lengkap dalam format
pada-halaman SQLite. Sebelum mengganti halaman, penulis memvalidasi
geometrinya, posisi kursor, dan ruang untuk hasilnya. Halaman satu
mempertahankan header basis datanya dan setiap halaman mempertahankan trailer
cadangannya. Operasi yang memerlukan pemisahan (split), saudara (sibling),
pembaruan pemisah induk, atau perubahan rantai overflow mengembalikan kesalahan
dan membiarkan halaman tersimpan tetap utuh.

Desain B-tree memiliki invarian berikut.
- Kedalaman B-tree tidak pernah melebihi `log_minfanout(table_size)`.
- Setelah `balance()`, semua halaman daun memiliki pengisian ≥ min-lokal atau
  merupakan akar.
- Rantai overflow bersifat asiklik (diperiksa oleh `l3_btree/overflow.vr`).
- Pengurutan sel bersifat total: `key(cell[i]) < key(cell[i+1])` sesuai kolasi
  halaman tersebut.

**Katalog yang mengunci perilaku.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Tanggung jawab.** Menjalankan program bytecode yang dipancarkan oleh L5. Ini
adalah mesin virtual register-SSA; `core/database/sqlite/native/l4_vdbe/opcode.vr`
mendefinisikan set instruksinya.

**Modul di `core/database/sqlite/native/l4_vdbe/`**

| Berkas | Tujuan |
|--------|--------|
| `program.vr` | Wadah `VdbeProgram` terkompilasi — larik opcode, kolam konstanta, peta parameter, deskriptor kursor |
| `opcode.vr` | Enum `Opcode`. Setiap varian membawa register operan/target-lompatannya yang dikodekan secara sebaris |
| `register.vr` | Tipe nilai `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | Tabel kursor per-pernyataan — N slot yang diindeks oleh `cur_idx`; menjembatani ke kursor L3 melalui `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Operasi kursor VDBE berbasis halaman (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) di atas `PageStore` L3 |
| `cursor_btree_dispatch.vr` | Penyalur kursor ganda-backend (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) yang merutekan `CskBtree` ke `PageStore` dan `CskEphemeral` ke penyimpan baris |
| `interpreter.vr` | Loop ambil-dekode-eksekusi berbasis langkah. `step(&mut VdbeState) → StepResult` mengembalikan `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Optimasi lubang intip (peephole) tingkat-bytecode; saat ini tidak aktif |
| `mod.vr` | Ekspor ulang publik |

`ABS` mempertahankan kelas penyimpanan argumen bilangan bulat dan riil. Untuk
teks dan blob, fungsi ini membaca awalan desimal dan mengembalikan bilangan
riil. Argumen tanpa awalan numerik menghasilkan `0.0`. SQL NULL menghasilkan
NULL. Besaran `-9223372036854775808` melebihi rentang bilangan bulat bertanda,
sehingga pernyataan melaporkan `integer overflow`.

Bentuk skalar dari `min` dan `max` mengembalikan NULL jika ada argumen yang
bernilai NULL. Keduanya membandingkan angka, teks, dan blob dalam urutan
kelas-penyimpanan SQLite. Perbandingan bilangan bulat dan riil mempertahankan
seluruh 64 bit bilangan bulat. Ketika nilai dibandingkan sama, `min` mengambil
argumen terakhir dan `max` mengambil argumen pertama. Sebagai contoh,
`min(7, 7.0)` mengembalikan bilangan riil dan `max(7, 7.0)` mengembalikan
bilangan bulat.

Fungsi skalar di `builtins.string_fns` mempertahankan seluruh rentang 64-bit
bertanda. Untuk register bilangan bulat yang berisi `-9223372036854775808`,
`sql_quote` mengembalikan teks desimal dan `length` mengembalikan 20, termasuk
tanda minus. Di `builtins.datetime_fns`, `date_fn` menampilkan tahun sebelum
tahun nol sebagai `-0001`. Format `%Y` di `strftime` menghitung tanda di dalam
lebar empat karakternya dan menampilkan tahun tersebut sebagai `-001`. Baik
`%s` maupun `unixepoch` memberikan `-1` untuk `1969-12-31 23:59:59.750`.

Modul mandiri `ssa.builder` membangun graf aliran kontrol dari instruksi
bertipe. ID nilai nol dicadangkan, dan nilai segar pertama memiliki ID satu.
Sebuah nilai mengekspos ID dan jenis terdeklarasinya melalui `id()` dan `kind()`.
`SsaProgram.value_count()` memberikan ID nilai berikutnya. Sebuah blok menerima
instruksi phi pada entri-nya, instruksi biasa di badannya, dan satu
terminator, sehingga blok kosong menyumbang satu instruksi pada
`total_instr_count()`.

`Cfg.try_get_mut(id)` mengembalikan `None` untuk blok di luar graf. `get(&id)`
dan `get_mut(&id)` memerlukan blok yang sudah ada. Penyelesaian builder
memeriksa setiap penerus (successor) dan menghitung daftar pendahulu
(predecessor). Baca daftar tersebut melalui
`prog.graph().get(&id).predecessor_count()` dan `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` membaca terminator saat ini dan
mengikuti tepi penerus dari entri. Blok yang dapat dijangkau mendominasi dirinya
sendiri. `immediate_dominator(&id)` mengembalikan `None` untuk entri, blok yang
tidak dapat dijangkau, atau ID yang tidak dikenal. Sebuah blok muncul di
`frontier_of(&id)` ketika `id` mendominasi salah satu pendahulunya yang dapat
dijangkau dan tidak mendominasi blok itu sendiri secara ketat. Tepi balik
(backedge) dapat menempatkan header loop di perbatasannya sendiri. Blok yang
tidak dapat dijangkau dan ID yang tidak dikenal memiliki perbatasan kosong dan
tidak mendominasi blok mana pun.

Pengoptimal SSA mandiri, `ssa.optimizer.optimize_ssa(&mut prog)`, mengulang
eliminasi kode mati (dead-code elimination) dan pengalihan lompatan (jump
threading) hingga kedua lintasan melaporkan nol suntingan. Nilai yang digunakan
oleh baris hasil, callback, kondisi cabang, dan alamat kembali mempertahankan
definisi transitifnya tetap hidup, termasuk masukan phi yang dibawa-loop.

Pengalihan lompatan melipat kondisi bilangan bulat ke lengan salahnya untuk
nol dan lengan benarnya untuk nilai lainnya. Kondisi null mengambil lengan
salah. Menghapus suatu tepi juga menghapus masukannya dari setiap phi di blok
tujuan. Ketika kedua lengan menargetkan blok yang sama, masukan bersama tetap
dipertahankan. Mengalihkan rantai lompatan kosong mempertahankan pendahulu
yang memasok setiap nilai phi.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` menetapkan register ke definisi
SSA dan memancarkan tujuan eksplisit untuk kedua lengan suatu cabang. Masukan
phi disalin bersama-sama ketika tepi masuknya berjalan, termasuk tepi mundur
yang menukar dua nilai. Operan yang tidak terdefinisi atau masukan phi yang
hilang membatalkan penurunan. Konverter juga menolak instruksi yang tidak
dapat dieksekusinya, termasuk pintu keluar sisi kursor, operasi agregat, dan
pengembalian subrutin.

**Batas ke atas.** `VdbeState` (penghitung program + berkas register + tabel
kursor) beserta penggerak `step()`. L6 memanggil `step()` dan mendapatkan
`Row(reg_start, n_cols)` untuk setiap baris hasil.

**Bentuk StepResult** (dicerminkan di katalog `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // OP_Halt(0) tercapai
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // batas korutin; pemanggil masuk kembali
    | ExecError(code: Int, msg: Text);
```

**Invarian.**
- Penerjemah tidak pernah mengalami panic pada program yang terbentuk buruk —
  referensi register tidak valid / lompatan di luar jangkauan mengembalikan
  `ExecError`.
- Berhenti-dengan-kesalahan selalu melakukan rollback pada transaksi aktif
  (invarian ini berada di protokol aktor L1).

**Katalog yang mengunci perilaku.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — frontend SQL {#l5-sql-frontend}

**Tanggung jawab.** Mengubah teks SQL menjadi program VDBE. Saluran enam-lintasan
klasik: **lexer → parser → AST → resolver → planner → codegen**.

**Modul di `core/database/sqlite/native/l5_sql/`**

| Berkas | Tujuan |
|--------|--------|
| `lexer.vr` | Tokenizer DFA tulisan tangan; menghasilkan `Token` dengan span; memahami kata kunci, pengidentifikasi, literal numerik, string kutip-tunggal, pengidentifikasi kutip-ganda, tanda kurung siku, parameter (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | AST lengkap: `SqlStatement` (23 varian: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / dll.), `Expr` (19 varian), `JoinClause` |
| `parser/stmt.vr` | Pengiriman pernyataan tingkat atas |
| `parser/ddl.vr` | CREATE / DROP / ALTER (tabel, indeks, tampilan, pemicu) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, majemuk) |
| `parser/expr.vr` | Parser Pratt untuk ekspresi; tabel presedensi mencerminkan `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Kursor token lookahead |
| `resolver.vr` | Resolusi nama: referensi kolom, alias tabel, pencarian skema; menghasilkan AST teresolusi penuh dengan afinitas dan tipe kolom |
| `planner.vr` | Perencana berbasis-biaya. Memilih indeks vs pemindaian, urutan gabungan, strategi materialisasi. Mencerminkan katalog `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Penganalisis murni dari predikat ke `AccessPlan` (`plan_access`, `full_scan_plan`, `RangeOp`) yang memilih pencarian rowid, pencarian indeks (index seek), pemindaian rentang, pemindaian penutup (covering scan), atau pemindaian penuh dengan predikat residual yang digabungkan kembali |
| `plan_passes.vr` | Penulisan ulang `PlanNode` bawaan (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) dan pelaksana saluran titik tetap |
| `cost_annotated.vr` | Pembungkus rencana beranotasi biaya yang melampirkan selektivitas dan estimasi baris ke pohon `PlanNode` |
| `codegen.vr` | Pemancar-kode. Menelusuri AST teresolusi dan memancarkan opcode dengan target lompatan yang dapat direlokasi |
| `compile.vr` | Penggerak saluran tingkat atas — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Ekspor ulang publik |

`run_plan_passes(plan, standard_pipeline(), max_iter)` menjalankan empat
penulisan ulang bawaan pada `PlanNode` yang dimiliki. Fungsi ini mengembalikan
rencana hasil dan `PlanPassReport`. Laporan tersebut menghitung sapuan yang
selesai (`iterations`), pemanggilan lintasan individual (`passes_run`), dan
suntingan yang dilaporkan (`total_edits`). Sapuan dengan nol suntingan
mengakhiri eksekusi. Batasnya secara bawaan adalah delapan sapuan ketika
`max_iter` bernilai nol atau negatif. Sebagai contoh, dua simpul `DISTINCT`
yang berdekatan dengan lebar baris yang sama menjadi satu. `LIMIT` di atas
`DISTINCT` tetap berada di atasnya, mempertahankan baris mana yang memenuhi
syarat sebelum batas diterapkan.

`standard_pipeline()` mengembalikan `List<PlanPass>`. Varian `PlanPass` menamai
setiap penulisan ulang bawaan, dan `PlanPass.Custom` menerima `PlanPassFn`
sinkron. Dua implementasi standar dari `PlanPassSequence` menerima
`List<PlanPass>` atau `List<PlanPassFn>`. Setiap lintasan mengonsumsi
`PlanNode` saat ini dan mengembalikan rencana berikutnya beserta jumlah
suntingannya.

Untuk daftar fungsi, berikan tipe `PlanPassFn` pada callback sebelum
membangun daftarnya. Lintasan ini melaporkan tujuh suntingan pada setiap
pemanggilan, sehingga batas dua-sapuan menghasilkan empat belas suntingan
yang dilaporkan.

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

Saat mencocokkan `Expr.ELit(SqlLiteral.LInt(value))` melalui referensi bersama,
`value` merujuk ke payload bilangan bulat. Gunakan `*value` untuk membacanya.
Sebagai contoh, rencana dengan baris `3` dan `8` mempertahankan `8` di baris
kedua setelah penghapusan `DISTINCT` yang redundan. Pada macOS natif,
penggunaan referensi secara langsung dalam aritmetika seperti `value + 0`
dapat menghasilkan hasil yang tidak benar.

API `planner_cost` menerima observasi untuk kolom individual. Buat
`TableStats` dengan `table_stats_default(table_name, row_count)`, lalu panggil
`record_column_distribution(column_name, distinct, null_rows)`. Kedua hitungan
harus nonnegatif. Jumlah NULL dapat mencapai jumlah baris tabel, dan jumlah
nilai berbeda (distinct) dapat mencapai jumlah baris non-NULL. Hitungan yang
tidak valid mengembalikan `false` dan mempertahankan pengukuran sebelumnya.
Estimasi kesetaraan menggunakan kebalikan dari jumlah berbeda yang positif.
Jumlah berbeda yang hilang atau nol menggunakan estimasi bawaan 0.1. Modul
saudara di bawah `planner_cost` menyediakan estimator biaya `AccessMethod`
(`cost`: pemindaian penuh, pencarian rowid, pencarian indeks, rentang indeks,
indeks penutup), kombinator selektivitas predikat (`selectivity`: `estimate`,
`and_select`, `or_select`, `not_select`, `estimate_conjunction`), pengurut
gabungan serakah (greedy) dan pemrograman dinamis untuk N kecil (`join_order`:
`greedy`, `dp_choose`), serta pohon rencana kueri terstruktur (`explain`:
`ExplainBuilder`). Kompilator SQL saat ini membuat katalog statistik kosong
untuk setiap kompilasi.

Untuk sampel STAT4 terurut, `Stat4Histogram.estimate_lt(key)` mengembalikan
jumlah baris tercatat yang secara ketat berada di bawah kunci sampel yang
tepat. Di antara dua sampel, fungsi ini menggunakan jumlah baris pada atau di
bawah sampel sebelumnya. `estimate_range(lo, hi)` menyertakan batas bawah dan
mengecualikan batas atas.

Pada tabel rowid, kesetaraan pada `rowid`, `_rowid_`, atau `oid` yang tidak
tertutupi (unshadowed) dapat menggunakan pencarian rowid. Kolom tunggal
`INTEGER PRIMARY KEY` juga mengaliasi rowid. SQLite mencocokkan pengidentifikasi
ini tanpa memedulikan huruf besar/kecil ASCII. Ketika suatu indeks memasok
sebagian kondisi `WHERE`, perencana akses mempertahankan ekspresi SQL yang
tersisa sesuai urutan sumber, termasuk operatornya, nama kolom terkualifikasi,
dan subkuerinya.

**Batas ke atas.** `VdbeProgram` (program VDBE lengkap) beserta `CompileError`
(diagnostik terstruktur).

**Katalog yang mengunci perilaku.** `numeric_literal_parser_api`,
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

### Deskriptor batasan {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` mendefinisikan rekaman skema
untuk CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY, dan kolom yang
dihasilkan (generated columns). Bidang-bidangnya bersifat publik. Gunakan
`constraint_set_new()` untuk memulai dengan daftar batasan kosong dan tanpa
kunci utama. Deskriptor CHECK, NOT NULL, UNIQUE, atau PRIMARY KEY yang dibuat
oleh konstruktornya dimulai dengan `OcAbort`. Atur bidang `on_conflict`-nya
untuk memilih kebijakan lain.

Modul `constraints.conflict` mengurai kelima nama kebijakan ASCII tanpa
memedulikan huruf besar/kecil. Nama yang tidak dikenal menghasilkan
`Maybe.None`. `decision_for` memetakan ABORT dan FAIL ke kesalahan pernyataan,
IGNORE ke baris yang dilewati, REPLACE ke penggantian, dan ROLLBACK ke rollback
transaksi. Modul saudara `constraints.enforce` mengekspos `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key`, dan
`enforce_foreign_key`, mengembalikan `Maybe.None` saat terpenuhi atau
`Maybe.Some(ViolationDecision)` yang diarahkan melalui kebijakan `OnConflict`
milik deskriptor (dan `OcAbort` untuk kunci asing).

### Operasi ALTER TABLE {#alter-table-operations}

`core.database.sqlite.native.alter` memisahkan validasi skema dari eksekusi.
Bangun snapshot validasi dengan `validator.snapshot_new()`, `column_shape`,
dan `table_shape`. Tandai tabel yang sudah berisi data dengan `mark_non_empty()`
agar validasi dapat menolak penambahan kolom `NOT NULL` tanpa nilai bawaan.

Teruskan operasi dari `op` ke `engine.engine_new`. Pada setiap `step`, berikan
snapshot dan eksekutor SQL. Mesin mengutip nama tabel dan kolom, serta
menggandakan tanda kutip yang disematkan. Eksekutornya mengembalikan
`Maybe.None` jika berhasil atau `Maybe.Some(message)` jika gagal. Eksekusi
yang berhasil menghasilkan delta skema. Kegagalan validasi melewati eksekusi,
dan mesin terminal mengabaikan langkah berikutnya. Eksekutor menentukan
pernyataan SQL mana yang diterima oleh basis data.

Untuk laporan dampak, teruskan delta dan daftar nilai `delta.dependent_object`
ke `delta.report_for`. Laporan tersebut mengekspos jumlah objek yang terdampak
dan mencatat saran penulisan ulang dengan `add_hint` dan `rewrite_hint_count`.

### Kueri rentang R-tree {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` menyediakan indeks spasial dalam-memori
yang berdiri sendiri. Buat pohon dengan `tree.rtree_new(dimensions)` untuk satu
hingga lima dimensi. Sisipkan ID baris dengan kotak berdimensi sama. Penyisipan
dengan dimensi yang tidak cocok atau kotak kosong gagal sebelum pohon berubah.

`search(&box)` mengembalikan ID baris yang kotaknya tumpang tindih dengan probe,
termasuk kotak yang menyentuh batasnya. Indeks memelihara kotak pembatas
(bounding box) dari setiap anak ketika simpul terpecah atau baris dihapus.
Kueri yang dibangun dari predikat koordinat menyediakan kandidat. Sebagai
contoh, baris yang disyaratkan dimulai pada atau di bawah 1 dan berakhir pada
atau di atas 10 harus memuat 1. Probe pada 1 menemukan kandidat, dan pemanggil
memeriksa kedua titik ujung sebelum menerima sebuah baris. Batas yang tidak
kompatibel pada titik ujung yang sama menghasilkan hasil kosong.

### Tabel virtual indeks terbalik FTS5 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` mengimplementasikan tumpukan pencarian
teks penuh tabel virtual di tujuh modul:

- **`tokenizer`** — protokol `Fts5VtabTokenizer` beserta empat tokenizer
  bawaan: `simple_tokenizer` (pemecahan tanda baca ASCII + pelipatan huruf
  besar/kecil), `porter_tokenizer` (pemotongan akhiran / stemming),
  `unicode61_tokenizer` (sadar-UTF-8 dengan penghapusan diakritik opsional),
  dan `trigram_tokenizer` (3-gram tumpang tindih untuk pencarian substring).
- **`segment`, `index`, dan `merger`** — segmen terurut tak berubah
  `(term → posting_list)` (`segment_from_tokens`, `segment_lookup`,
  `segment_merge`) yang disusun ke dalam tingkat di dalam `Fts5Index`
  (`add_document`, `lookup` lintas-segmen), dengan `compact_step` dan
  `compact_to_fixpoint` yang mempromosikan tingkat penuh guna membatasi
  percabangan (fan-out) pencarian.
- **`query`, `dml`, dan `functions`** — parser dan eksekutor `MATCH`
  turun-rekursif (`term`, frasa berpetik, `AND`, `OR`, `NOT`, `NEAR(N)`)
  dengan penilaian relevansi BM25 (`rank_bm25`, `bm25_for_row`), cuplikan
  `highlight` / `snippet`, serta reklamasi `TombstoneSet` melalui
  `delete_row` dan `optimize`.

## L6 — sesi {#l6-session}

**Tanggung jawab.** Status per-koneksi — berkas VFS terbuka, pegangan pager,
tembolok skema, status transaksi, tembolok pernyataan siap-pakai (prepared
statement).

**Berkas terpilih di `core/database/sqlite/native/l6_session/`**

| Berkas | Tujuan |
|--------|--------|
| `connection.vr` | Agregat `SqliteNativeConnection`: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + pragma bag per-koneksi |
| `statement.vr` | `PreparedStatement` memiliki program terkompilasi, status eksekusi, dan pengikatan parameter |
| `statement_lifecycle.vr` | Mengikat nilai, melangkahi baris, memeriksa kolomnya, mengatur ulang atau memfinalisasi pernyataan |
| `sql_value.vr` | Nilai kelas penyimpanan `SqlValue` kelas-satu, tag `ColumnType`, koersi tipe SQLite, dan pembantu UTF-16 |
| `sqlite_schema_parser.vr` | Mendekode baris `sqlite_schema` lima-kolom menjadi entri katalog `TableMeta` dan `IndexMeta` |
| `statement_cache.vr` | Tembolok pernyataan siap-pakai LRU terbatas yang dikunci berdasarkan teks SQL dan dibatalkan oleh generasi `SchemaCache` |
| `schema_cache.vr` | Katalog dalam-memori untuk tabel / indeks / pemicu / tampilan; dibangun ulang pada DDL; snapshot per-tx |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — menyinkronkan posisi kursor di seluruh transaksi multi-pernyataan |
| `mod.vr` | Ekspor ulang publik |

Setiap koneksi memiliki callback transaksi dan barisnya sendiri. Hook commit
dapat mengembalikan `CdAbort(reason)`. Koneksi melakukan rollback, memanggil
hook rollback-nya sekali, dan mengembalikan `IoFailure(reason)` ke pemanggil.
Koneksi dengan slot commit kosong melanjutkan commit.

`UpdateHook.on_update(op, db, table, rowid)` mengambil kepemilikan nama basis
data dan tabel. Jembatan L6 mengirimkan perubahan yang tercatat ketika pernyataan
yang selesai menerbitkan baris-barisnya. Pendaftaran buram (opaque) di
`hooks_api.engine.HooksEngine` menyimpan pegangan data-pengguna numerik.
`install` mengembalikan pegangan sebelumnya untuk jenis peristiwa tersebut.
Dispatcher menerima registri `HookCallbacks` yang berisi objek callback yang
dapat dieksekusi.

Setiap koneksi memiliki registri peka-huruf-besar/kecil untuk data ekstensi.
Gunakan `connection.registry_mut().client_data_mut()` untuk mendaftarkan pegangan
`Int64` bernama dengan `sqlite3_set_clientdata(name, handle, destructor)`.
Destruktornya adalah `fn(Int64)` opsional. Mengganti pegangan, menghapus
namanya, atau menjatuhkan koneksi memanggil destruktor tersebut sekali dengan
pegangan yang dilepaskan. Meneruskan nol menghapus nama tersebut.
`sqlite3_get_clientdata` mengembalikan nol untuk nama yang hilang. Pendaftaran
baru melaporkan kesalahan alokasi ke pemanggil.

`load_schema_from_rows` memuat entri tabel dan tampilan dari baris `sqlite_schema`
lima-kolom. Fungsi ini mengurai pernyataan CREATE yang tersimpan, memeriksa
nama dan jenis objek, serta mensyaratkan halaman akar positif untuk tabel dan
nol untuk tampilan. Tabel mempertahankan kolom terurai, kunci utama, dan
DDL-nya di bawah nama skema yang diberikan. Pernyataan yang terbentuk buruk atau
entri katalog yang tidak konsisten menambah hitungan kesalahan-urai pada laporan.

Pengikatan posisional dimulai dari satu. `step_one` mengembalikan `SoRowReady`
ketika sebuah baris tersedia. Baca kolomnya yang berbasis-nol sebelum langkah
berikutnya. `column_value` mengembalikan register null di luar jendela tersebut
atau untuk indeks yang tidak valid. Nama kolom dan tipe terdeklarasi tersedia
sebelum melangkah. Indeks metadata yang tidak valid mengembalikan teks kosong.

`reset(&mut stmt, false)` memutar ulang eksekusi dan mempertahankan nilai yang
terikat. `reset(&mut stmt, true)` menghapusnya menjadi SQL NULL. `finalize`
melepaskan status eksekusi dan pengikatan. Operasi ikat, atur ulang, dan
finalisasi lebih lanjut mengembalikan `LeAlreadyFinalized`, dan `step_one`
mengembalikan `SoErrored`.

`next_stmt.StmtList` melacak pegangan pernyataan yang aktif dalam urutan
pendaftaran. Nol dicadangkan. `sqlite3_next_stmt(&list, 0)` mengembalikan
pegangan pertama, dan meneruskan pegangan terakhir atau pegangan yang tidak
dikenal mengembalikan nol. Memfinalisasi satu pegangan mempertahankan urutan
pegangan lainnya. `walk_all` mengunjungi setiap pegangan aktif sekali.

`iter.collect_all` meneruskan pegangan pernyataan ke callback baris dan
mengembalikan penghitung melalui `rows_yielded()`, `steps_taken()`, dan
`busy_count()`. Hasil sibuk mengakhiri upaya pengumpulan ini. Melangkahi
`StmtCursor` terminal mengembalikan `RawMisuse` tanpa memanggil host lagi.

`ViewStore.lookup` mengembalikan definisi tampilan yang dimiliki. Menyunting
aliasnya membiarkan definisi tersimpan tetap utuh. `if_not_exists`
mempertahankan definisi pertama pada duplikat, dan `names()` mencantumkan
tampilan dalam urutan penyisipan. `BuildManifest.has_feature` memeriksa nama
fitur persis yang tercatat dalam manifes. `core.database.sqlite.native.distribution.features.feature_lookup` menerima varian huruf besar/kecil ASCII.

Modul `limits` menyediakan pelacak kuota bagi pemanggil yang melaporkan
penggunaan. Teruskan dimensi, batas atas, dan kebijakan ke `policy_config`,
lalu daftarkan konfigurasi dengan `LimitTracker.configure`. Nilai yang sama
dengan batas atas diizinkan. Di atas batas atas, kebijakan permisif mencatat
dan mengizinkan setiap pelanggaran, kebijakan ketat menolaknya, dan kebijakan
peringatan-lunak memperingatkan sekali sebelum menolak pelanggaran lebih lanjut
pada dimensi tersebut. Konfigurasi ulang mempertahankan nilai saat ini dan
hitungan pelanggaran. `reset_running_values` membersihkan total penggunaan.
`rearm_soft_warn` membersihkan hitungan pelanggaran untuk dimensi
peringatan-lunak. Kedua operasi mempertahankan jurnal pelanggaran.

Katalog `attach_detach_api` melacak skema tambahan di dalam memori. Teruskan
direktif yang dimiliki ke `AttachEngine.attach`. Pencarian dengan `get` dan
penghapusan dengan `detach` menggunakan perbandingan tidak-peka-huruf-besar/kecil
ASCII yang sama. Pencarian yang berhasil meminjam alias
asli, nama berkas, dan flag URI. Nama `main` dan `temp` dicadangkan. Operasi
yang ditolak mempertahankan katalog beserta penghitungnya.

Modul `hash_api.table` memetakan nama pengidentifikasi ke pegangan `Int64`.
Modul ini melipat huruf ASCII A–Z sebelum setiap operasi peta dan mempertahankan
semua karakter lainnya. `find_value` dan `remove` mengembalikan `Maybe<Int64>`,
sehingga nilai nol yang tersimpan dapat dibedakan dari kunci yang tidak ada.
Mengganti pegangan membiarkan hitungan penyisipan tidak berubah. Penghapusan
yang berhasil menambah hitungan penghapusan sekali.

**Mode transaksi.** `TxState` melacak `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Transisi cocok dengan semantik klasik SQLite:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (mencadangkan kunci tulis)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (memperoleh kunci eksklusif)
Deferred    ──tulis pertama──▶ Immediate
Immediate   ──ubah skema─────▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Katalog yang mengunci perilaku.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — API publik {#l7-public-api}

**Tanggung jawab.** Fasad tipis yang dilihat aplikasi. Memetakan kesalahan L6 ke
`DbError` yang menghadap pengguna, memegang gerbang kapabilitas (`CmRead` /
`CmWrite` / `CmAdmin`), dan menyediakan pintasan ergonomis `execute` /
`query_first_row` / `query_all` di atas siklus prepare-step-finalize.

**Berkas.** `core/database/sqlite/native/l7_api/`.

| Berkas | Tujuan |
|--------|--------|
| `database.vr` | Agregat `Database`; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; permukaan tingkat tinggi |
| `transaction.vr` | Pegangan affine `SqliteTransaction` dan `TxKind`. Operasi `Database.with_transaction` bercakupan dan sesinya berada di `database.vr`. |
| `backup.vr` | Pencadangan daring — `BackupSession` affine, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook`, dan `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | `pragma_get` / `pragma_set` bertipe atas `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; pembungkus berbentuk `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | I/O BLOB inkremental — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, konstruktor dalam-memori dan berbasis-berkas, serta penyempitan kapabilitas |
| `hook_registry.vr` | Registri callback independen dengan banyak pelanggan per peristiwa |
| `capability.vr` | `ReadCap`, `WriteCap`, dan `AdminCap` |
| `mod.vr` | Ekspor ulang publik |

`hook_handle_registry_new()` membuat registri independen. Setiap pendaftaran
mengembalikan pegangan yang tercakup pada registri tersebut. `is_live` dan
`unregister` menolak pegangan dari registri lain bahkan ketika keduanya
mengeluarkan nomor slot yang sama untuk peristiwa yang sama. Menghapus
pelanggan membiarkan pegangan lain tetap valid. Callback commit berjalan dalam
urutan pendaftaran dan veto apa pun membatalkan keputusan gabungan.

`open_memory_readonly()`, `open_memory_readwrite()`, dan `open_memory_admin()`
mengembalikan koneksi bertipe dengan akses baca, tulis, dan administratif,
secara berurutan. Padanan berbasis-berkasnya adalah
`open_typed_readonly(path)`, `open_typed_readwrite(path)`, dan
`open_typed_admin(path)` di `l7_api`. Administrator dapat memanggil
`demote_to_write()` atau `demote_to_read()`. Penulis dapat memanggil
`demote_to_read()`. Setiap pemanggilan mengonsumsi koneksi dan mempertahankan
sesinya dengan mode yang lebih sempit. Pinjaman bersama `as_untyped()`
mengekspos mode yang sama ke `ensure_writable()` dan `ensure_admin()`. Koneksi
baca mengembalikan `NotWritable` dan `NotAdmin` dari penjaga tersebut. Koneksi
tulis melewati penjaga tulis dan mengembalikan `NotAdmin` dari penjaga
administratif.

**Batas ke atas.** `Database`, `PreparedStatement`, `SqliteTransaction` (diekspor ulang sebagai `Transaction` oleh `core.database.sqlite`),
`BackupSession`, `PragmaValue`, dan `SqliteApiDbError`; kedelapan protokol hook
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) berada di
`core.database.sqlite.native.ext.hooks`.

Katalog `open_v2.target.parse_target(filename, uri_enabled)` mengklasifikasikan
nama kosong sebagai sementara dan nama persis `:memory:` sebagai dalam-memori.
Dengan penanganan URI diaktifkan, awalan `file:` huruf kecil memilih URI.
Target yang dikembalikan mempertahankan teks UTF-8 aslinya, termasuk karakter
escape dan parameter kueri. `filename_api.filename.new_handle(path)` membangun
nama sidecar konvensional. Pengakses `sqlite3_filename_*` di
`filename_api.engine` mengembalikan teks yang dimiliki yang tetap dapat
digunakan setelah pegangan keluar dari cakupan.
[Nama berkas URI SQLite](https://www.sqlite.org/uri.html) · [Target pembukaan](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` mengenali tiga mode akses SQLite
`SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE`, dan `SQLITE_OPEN_READWRITE |
SQLITE_OPEN_CREATE`. Kombinasi lain dari ketiga bit tersebut mengembalikan
`AmInvalid`. `open_v2.flags.is_valid` juga menolak opsi mutex atau tembolok yang
saling eksklusif. `OpenResult.OrOpened` mengekspos bidang `handle` dan
`target`. `OpenResult.OrFailed` mengekspos `code` diperluas dan `reason`.
`result_extended_code` mengembalikan nol jika berhasil dan kode diperluas
numerik jika gagal. [Flag pembukaan SQLite](https://www.sqlite.org/c3ref/open.html)

Pengakses `filename_api.engine.sqlite3_uri_boolean` dan `sqlite3_uri_int64`
mengembalikan nilai bawaan pemanggil untuk kunci yang hilang. Pengakses
bilangan bulat menerima nilai desimal bertanda hingga kedua batas `Int64` dan
kata heksadesimal seperti `0xffffffffffffffff` (−1). Nilai yang tidak valid dan
meluap mengembalikan nilai bawaan. Pengakses boolean mengenali `yes`, `true`,
`on`, `no`, `false`, dan `off` tanpa memedulikan huruf besar/kecil ASCII. Ketika
teks dimulai dengan digit, katalog mengikuti target kompatibilitas SQLite
3.45.0 dan menguji byte rendah dari awalan bilangan bulat nonnegatif yang muat
dalam `Int32`. Awalan numerik yang meluap menghasilkan false. Sebagai contoh,
`22tail` bernilai true dan `256` bernilai false. `uri_param_decode_api.decoder`
yang berdiri sendiri menggunakan konversi yang sama.
[Nilai parameter URI SQLite](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` memetakan nama skema ke
alamat berkas buram yang diberikan oleh pemanggil. Pendaftaran duplikat
mempertahankan alamat asli. Pencarian mengembalikan pegangan yang dimiliki yang
`file_ptr()`-nya bernilai nol untuk skema yang tidak dikenal atau alamat nol
yang terdaftar. Menghapus pendaftaran membiarkan nilai pegangan yang
dikembalikan sebelumnya tetap utuh. VFS mengontrol masa hidup objek berkas yang
mendasarinya. [Registri objek berkas](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

Katalog `schema_version_api.engine.VersionEngine` memodelkan cookie skema, versi
pengguna, dan ID aplikasi sebagai kata header 32-bit bertanda.
`bump_schema_version()` menghitung perubahan skema yang dapat ditulis di
`ddl_commits()`. Cookie membungkus dari 2147483647 ke −2147483648. Mesin
baca-saja mempertahankan ketiga kata dan mengembalikan `SoReadOnly` dari kedua
setter. Dalam mode dapat-tulis, bilangan bulat di luar rentang yang diteruskan
ke `set_user_version` atau `set_application_id` menyimpan nol, sesuai dengan
penugasan PRAGMA desimal milik SQLite.
[Header basis data SQLite](https://www.sqlite.org/fileformat2.html#the_database_header)

`bind_blob_v2.engine` dan `bind_text_v2.engine` yang berdiri sendiri melacak
spesifikasi yang terdaftar di setiap slot parameter berbasis-satu. Di kedua
mesin, `bound_size(index)` mengembalikan `Some(0)` untuk nilai berpanjang-nol
yang terikat dan `None` untuk slot kosong atau di luar rentang. Untuk teks,
panjang terdaftar `-1` meminta terminasi NUL. Pengikatan ulang menggantikan
slot tersebut, dan `clear(index)` hanya membersihkan slot tersebut. Pengikatan
yang ditolak menambah `rejection_count()` dan mempertahankan pengikatan
sebelumnya.

`bind_zeroblob.engine` yang berdiri sendiri menyimpan ukuran setiap BLOB
isi-nol berdasarkan indeks parameter berbasis-satunya. `bound_size(index)`
mengembalikan `Some(0)` untuk BLOB kosong dan `None` setelah membersihkan
parameter tersebut. Ukuran 32-bit bertanda negatif mengikat BLOB kosong. Dengan
ukuran 64-bit, `bind_with_budget` memeriksa batas panjang koneksi saat ini
sebelum mengganti pengikatan. Permintaan berukuran terlalu besar mengembalikan
`SQLITE_TOOBIG` dan mempertahankan nilai sebelumnya.

Antrean mandiri di `core.database.sqlite.native.unlock_notify` melacak koneksi
mana yang menunggu setiap pemblokir. Daftarkan permintaan dengan
`UnlockNotifyEngine.sqlite3_unlock_notify`. Fungsi ini mengembalikan nol jika
berhasil dan enam (`SQLITE_LOCKED`) jika permintaan akan membuat siklus tunggu.
Meneruskan `cancel_request(blocked)` menghapus pendaftaran koneksi tersebut.
`blocker_released` menghapus semua pendaftaran untuk pemblokir tersebut dan
mengembalikan hitungannya. Pendaftaran untuk pemblokir lain tetap antre.

Pada macOS, kode natif dapat mengembalikan `sqlite3_value_int64` yang tidak
tepat setelah mengatur flag subtipe dan ikatan pada nilai bilangan bulat.
Urutan kueri nama-skema, nama-berkas, dan baca-saja pada `DbHandle` mandiri
juga dapat mengakhiri program natif. Penerjemah mengembalikan payload bilangan
bulat dan menyelesaikan kueri skema ini.

Penghitung koneksi mandiri di `core.database.sqlite.native.changes.counter`
mencatat penulisan yang selesai dengan `record_statement(direct_rows)`. Gunakan
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)` untuk
menyertakan penulisan pemicu dan kunci asing ke dalam total. Pembacaan
membiarkan hitungan pernyataan terakhir yang selesai tetap utuh. Pembaruan
berikutnya yang memengaruhi nol baris mengaturnya ke nol. Gunakan
`sqlite3_changes64` dan `sqlite3_total_changes64` dari modul saudara `engine`
untuk hitungan di atas rentang 32-bit bertanda. `snapshot_of` menangkap
hitungan pernyataan, total, dan rowid sisipan terakhir bersama-sama.
[Hitungan pernyataan SQLite](https://www.sqlite.org/c3ref/changes.html)
dan [total koneksi](https://www.sqlite.org/c3ref/total_changes.html).

Pengumpul mandiri di `core.database.sqlite.native.status` menerima peristiwa
dan pengukuran dari pemanggilnya. `ProcessStatus.note_allocation` mengambil
ukuran yang diminta dan ukuran yang dibebankan oleh alokator. Membebaskan
alokasi tersebut mengurangi byte yang digunakan maupun hitungan yang beredar.
Membaca dan mengatur ulang penghitung proses mengembalikan puncak lamanya dan
memulai interval berikutnya pada nilai saat ini. Puncak permintaan-alokasi dan
kedalaman-parser memulai interval berikutnya pada nol.
[Penghitung proses SQLite](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

Model alokasi di `core.database.sqlite.native.free_api` mengembalikan pegangan
buram. `FreeEngine.sqlite3_msize` membaca ukuran yang diminta dari sebuah
pegangan. `FreeEngine.snapshot()` mengembalikan byte yang beredar, alokasi yang
berhasil, pembebasan, dan pengubahan ukuran dalam urutan tersebut. Pengubahan
ukuran yang melebihi batas keras yang dikonfigurasi mempertahankan pegangan asli
dan akuntansinya.

Model per-koneksi di `core.database.sqlite.native.db_release_memory_api`
menghitung slot lookaside yang terisi maupun byte tembolok halaman yang dapat
dilepaskan. `DbReleaseEngine.sqlite3_db_release_memory()` menguras keduanya.
Baca jumlah byte kumulatif dengan `released_bytes()`. Pengurasan kedua
membiarkan hitungan tidak berubah hingga lebih banyak memori tersedia.

Model verifikasi `cksm_file` mencatat hasil pemeriksaan halaman.
`CksmEngine.verification_status()` meminjam status terbaru. Teruskan ke
`status.is_ok` atau `status.corrupt_count` untuk memeriksa hasilnya. Laporan
dengan halaman yang rusak mengembalikan `SQLITE_CORRUPT` (11) dan mencatat
halaman-halaman tersebut.

Mesin `deserialize` yang berdiri sendiri menolak citra kosong atau ukuran
halaman nonpositif. Pada citra tidak kosong dengan ukuran halaman positif, flag
baca-saja lebih diutamakan daripada flag dapat-diubah-ukurannya.

Kebijakan heap di `core.database.sqlite.native.soft_heap` melacak byte yang
beredar sekali. Ambang batas lunak memicu callback reklamasi. Alokasi masih
dapat berhasil ketika callback tidak membebaskan apa pun. Ambang batas keras
menolak alokasi yang akan melebihinya setelah reklamasi. Saat ditolak,
penggunaan yang beredar turun sebesar jumlah byte yang benar-benar direklamasi.

Di `memory_stats.engine`, `sqlite3_memory_highwater(&mut counter, true)`
mengembalikan puncak sebelumnya dan mengatur ulang ke penggunaan saat ini.
Argumen negatif ke salah satu penyetel batas-heap membaca batas saat ini.
[Batas heap SQLite](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
dan [statistik alokator](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` melacak anggaran byte yang
disediakan oleh pemanggil. Buat `ReleaseEngine` dengan `engine.new_engine()`
dan atur byte yang tersedianya dengan `set_reclaimable`. Anggaran negatif
menjadi nol. `request.from_int` membuat permintaan dan memperlakukan nilai
nonpositif sebagai nol. `sqlite3_release_memory(&request)` mengembalikan nilai
yang lebih kecil antara jumlah byte yang diminta dan yang tersedia serta
mengurangi jumlah tersebut dari anggaran. `released_bytes()` melaporkan byte
kumulatif yang dilepaskan. `call_count()` mencakup permintaan yang melepaskan
nol byte.

Dengan 50 byte tersedia, permintaan nol melepaskan nol byte. Permintaan 20-byte
berikutnya melepaskan 20 byte dan menyisakan 30 byte yang tersedia.

`DbStatus.read` mengembalikan pasangan. Hit alokasi lookaside dan dua alasan
meleset muncul di komponen keduanya. Hit tembolok pager, meleset, dan
penulisan muncul di komponen pertamanya. `read_and_reset` membersihkan hitungan
peristiwa terpilih dan mengembalikan nilai sebelumnya. Pembacaan memori terus
melaporkan jumlah byte langsung. Untuk delapan pemilih peristiwa di
`StmtStatus`, kedua metode mengembalikan satu hitungan. Mengatur ulang hitungan
pengurutan membiarkan hitungan eksekusi tetap utuh.
[Penghitung koneksi SQLite](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
dan [penghitung pernyataan siap-pakai](https://www.sqlite.org/c3ref/stmt_status.html).

Perekam dalam-memori di `core.database.sqlite.native.session.recorder`
mengembalikan `ChangeSet` dari `take_changeset()` dan memulai himpunan baru.
`entries()` meminjam peristiwa yang tercatat secara berurutan. Setiap `Change`
mengekspos operasinya, nama tabel, kunci utama, serta nilai kolom lama dan baru.
`iter()` mengembalikan daftar peristiwa yang dimiliki secara independen.

Teruskan penyelesai konflik mutable ke `session.apply.apply` untuk memproses
changeset. Callback penyimpanan dan penyelesai meminjam setiap peristiwa dalam
urutan perekaman. Penyelesai berstatus dapat mempertahankan nama tabel atau
snapshot yang dimiliki dan memeriksanya setelah changeset keluar dari cakupan.
Laporan menghitung peristiwa yang diterapkan, dilewati, dan diganti. Setiap
keputusan mencatat apa yang terjadi pada peristiwa tersebut, termasuk
penghilangan. Pembatalan berhenti sebelum peristiwa berikutnya.

Produsen replikasi menjaga kotak keluar (outbox) terpisah untuk setiap replika
terdaftar. Mengakui posisi yang antre menghapus awalannya dari kotak keluar
tersebut. Posisi masa depan ditolak. Menguras satu replika membiarkan replika
lainnya tersedia bagi konsumennya masing-masing. Konsumen mencatat posisi dan
epoch setelah penerap halaman yang disediakan berhasil, sehingga penulisan yang
gagal dapat dicoba lagi. Modul replikasi saudara mendefinisikan transisi promosi
`ReplicationRole` (`Primary ↔ Standby`, `Replica → Primary`,
`Standby → Primary | Replica`, dengan `Witness` terkunci), validasi jabat tangan
(`protocol.validate_hello`), dan pelacakan tingkat keparahan keterlambatan
bingkai/waktu (`lag.LagTracker`).

`patch.from_changeset` milik sesi memproyeksikan kolom yang diperbarui ke dalam
sel patch. Sel yang berisi `None` mempertahankan nilai tersimpan. Sel yang
berisi `Some(Register.RNull)` menulis SQL NULL. Di `session.combinator`,
`invert` membalik urutan peristiwa dan menukar nilai baris lama dan baru,
sementara `concat`, `strip_table`, dan `filter` menyusun, memangkas, dan
memfilter changeset berdasarkan predikat di dalam memori.

Fungsi SQL yang didefinisikan pengguna dan ekstensi cog yang dapat dimuat
berada di bawah `core.database.sqlite.native.ext`: `fn_flags` menyediakan
`flags_default`, `flags_pure` (deterministik + tidak berbahaya), dan
`flags_random` (khusus pemanggilan langsung); `scalar` mendefinisikan
`ScalarFn` dan `ClosureScalar`; `aggregate` mendefinisikan `AggregateFn`
dengan `type State` terkait (`CountAll`, `SumInt`, `MaxInt`, `Concat`);
`window` mendefinisikan `WindowFn` sadar-bingkai (`RowNumber` dan `WSum`
geser yang mendukung `step_forward` dan `step_back`); serta
`loadable.LoadGate` membatasi titik masuk ekstensi Verum-cog di balik
sakelar opt-in eksplisit.

Fungsi SQL bawaan berada berdampingan dengan L4/L5 di bawah
`core.database.sqlite.native.builtins`: `registry` adalah otoritas
kode-kabel (wire-code) tunggal (`ScalarKind`, `kind_code`/`kind_from_code`,
`kind_from_name`, `Arity`, `AggregateKind`), dan `dispatch.eval_scalar`
merutekan opcode `ScalarFn` VDBE melalui pemanggilan berkualifikasi ke
`string_fns`, `numeric_fns`, `math_fns`, `meta_fns`, dan `datetime_fns`
berdampingan dengan `aggregate_fns`, `window_fns`, serta
`json_fns`/`json_path`. Pengalih fitur waktu-kompilasi dan metadata versi
berada di bawah `distribution/{version, features, manifest}` (dengan
`ENABLE_LOAD_EXTENSION` nonaktif secara bawaan), sementara tabel virtual
bawaan (`vtabs/{protocol, index_info, registry, generate_series, csv,
dbstat, json_each, pragma_table, rtree}`) mengimplementasikan protokol
kursor sinkron di atas `Register`.

Aplikasi juga dapat mencatat pengukuran di `MetricRegistry` dari
`core.database.sqlite.native.observability.registry` (menggunakan
`MetricObsCounter`, `MetricObsGauge`, dan `MetricObsHistogram` dengan bucket
latensi dari `metric`). Modul saudara `exporter` menyediakan `prometheus()`
(format eksposisi teks Prometheus), `json_lines()` (satu objek JSON per
metrik, mempertahankan tanda kutip, garis miring terbalik, karakter kontrol,
dan Unicode), serta `otlp()` / `otlp_export` (rekaman `OtlpDataPoint`
terstruktur). Untuk korelasi span, `observability.span` menyediakan
`TraceCtx`, `TracingSpan`, dan `BufferingSink`.

### Pemicu, pencadangan daring, dan simulasi deterministik {#triggers-backup-dst}

Tiga subsistem tambahan memodelkan kebijakan siklus hidup waktu jalan di
samping tumpukan inti L0–L7:

- **Pemicu (`core.database.sqlite.native.triggers`)** — `spec` memodelkan
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) dan `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) bersama predikat
  `has_old_row` / `has_new_row`; `store.TriggerStore` mengindeks dan
  menghapus pemicu secara tidak peka huruf besar/kecil per tabel; serta
  `fire` menegakkan aturan pencarian `OLD`/`NEW` pada `RowBinding`, semantik
  konflik `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)`, dan batas kedalaman
  rekursi (`check_fire`).
- **Pencadangan daring (`core.database.sqlite.native.backup`)** —
  `state.BackupEngineHandle` melacak transisi penyalinan halaman
  `BpInitialised → BpStreaming → BpDone | BpFailed` dengan rollback
  `record_reread()` ketika penulisan konkuren mengotori halaman yang sudah
  disalin; `policy` menyertakan strategi pengatur laju `UnlimitedThrottle`,
  `BoundedPagesThrottle`, dan `AdaptiveThrottle`; serta
  `progress.ProgressTracker` memancarkan snapshot throughput/ETA dan
  ringkasan `render` satu-baris.
- **Simulasi deterministik (`core.database.sqlite.native.dst`)** —
  `seed.DstSeed` (xoshiro256** berbenih SplitMix64), `op.DbOp` /
  `DstOpStream`, `fault.FaultSchedule` (titik kesalahan dengan pencarian
  biner yang memprioritaskan `FaultPowerLoss`), `generator.DstGenerator`,
  `oracle.Oracle` durabilitas/atomisitas (`oracle_replay`),
  `harness.DstHarness` (perhitungan potongan durabilitas dan pemotongan saat
  crash), serta `bridge.drive` (`op_to_sql` dan penggerak pemutaran-ulang
  yang agnostik terhadap penyimpanan). Hingga injeksi kesalahan VFS tingkat
  pager dan siklus daya (power-cycling) berbasis berkas selesai
  diimplementasikan, `dst.bridge` beroperasi dalam mode pemutaran-ulang
  eksekusi alih-alih verifikasi pemulihan crash penuh pada disk.

### View, statistik, integritas, vacuum, dan oracle diferensial {#maintenance-and-differential-subsystems}

Lima subsistem murni-Verum tambahan mendukung view skema, statistik
perencana kueri, pemeliharaan basis data, dan pengujian lintas-mesin:

- **View (`core.database.sqlite.native.views`)** — `spec.ViewDef` mencatat
  SQL view, cakupan sementara/skema, dan aritas alias kolom opsional;
  `store.ViewStore` menyediakan pendaftaran per koneksi dengan penolakan
  duplikat (`VseDuplicateName`) atau idempotensi `IF NOT EXISTS`, pencarian,
  daftar nama, dan semantik penghapusan.
- **Statistik perencana (`core.database.sqlite.native.statistics`)** —
  `stat1` memodelkan tabel duplikat-awalan `sqlite_stat1`
  (`Stat1Row.distinct_keys`, `is_unique_prefix`, pencarian `Stat1Table`);
  `histogram` mengimplementasikan histogram sampel kumulatif `sqlite_stat4`
  (`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`);
  `analyze.AnalyzeEngine` menggerakkan mesin status per tabel
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`;
  dan `selectivity` mengonversi predikat `PredicateShape` menjadi rasio yang
  dijepit pada `[0.0, 1.0]` dengan `combine_and`/`combine_or`.
- **Pemeriksaan integritas (`core.database.sqlite.native.integrity`)** —
  `error` mendefinisikan taksonomi `IntegrityError` beranggotakan 15 varian
  yang dikelompokkan ke dalam lima wadah `ErrorClass` (`EcStructural`,
  `EcBtree`, `EcRecord`, `EcForeignKey`, `EcIndex`); `mode` menyaring galat
  per `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`,
  `cell_size_check`); `report.IntegrityReport` menghitung halaman yang
  dikunjungi, baris, waktu berlalu, dan hitungan per kelas; serta
  `engine.IntegrityEngine` menjalankan urutan enam fase penuh untuk
  `CmIntegrity` atau lintasan halaman/B-tree yang dipersingkat untuk
  `CmQuick` dan `CmCellSize`.
- **Vacuum dan pemangkasan daftar-bebas (`core.database.sqlite.native.vacuum`)** —
  `mode` mengodekan `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) dan
  otorisasi `mode_permits` di seluruh tindakan `VacuumOp`;
  `incremental.IncrementalSession` menguras halaman daftar-bebas dalam urutan
  LIFO SQLite hingga kuota terbatas; `relocator.Relocator` memelihara pemetaan
  halaman `(src → dst)` yang idempoten dan catatan halaman yang dibuang untuk
  penulisan ulang penunjuk induk; serta `engine.Engine` menggerakkan VACUUM
  penuh melalui `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Oracle diferensial (`core.database.sqlite.native.differential`)** —
  `case` dan `result` mendefinisikan tindakan penyiapan `DifferentialCase`,
  mode keketatan `CaseMode`, dan snapshot baris/efek samping `RunResult`;
  `compare` memasangkan observasi Loom dan C-SQLite referensi di seluruh
  `CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, dan `CmSideEffect`;
  serta `oracle.DifferentialOracle` mencatat hasil `CaseReport`, melacak
  `first_mismatch()`, dan memformat ringkasan CI satu baris.

### Otorisasi, pengikatan parameter, ekspor, batas, perenderan SQL, dan transaksi {#operational-and-wire-subsystems}

Sepuluh subsistem operasional menangani pengikatan parameter pernyataan,
otorisasi waktu kompilasi, penguraian URI dan pengodean, aritmetika
tanggal/waktu, perenderan EXPLAIN, kuota sumber daya, ekspansi/normalisasi
SQL, dump/pemulihan, serta transaksi per skema:

- **Otorisator (`core.database.sqlite.native.auth`)** — `action` merender dan
  mengklasifikasikan seluruh 21 varian `AuthAction`
  (`is_dml`/`is_ddl`/`is_meta`/`is_read`); `decision` menegakkan presedensi
  `Deny > Ignore > Allow` milik SQLite; serta `dispatch` menyediakan
  `Authorizer` dengan hook bawaan `AllowAll` dan `AuthReadOnly`.
- **Pengikatan parameter (`core.database.sqlite.native.bind`)** — `error`
  memetakan lima varian `BindError` ke kode status SQLite (`25`/`21`/`18`/`5`);
  `param` memodelkan `TypedParam` termasuk `TpZeroBlob(n)` malas (lazy);
  `index.ParamIndex` mendeduplikasi slot anonim (`?`), bernomor (`?N`), dan
  bernama (`:x`/`$x`/`@x`); serta `bindset.BindSet` menegakkan batas berbasis
  1, penjaga pernyataan sibuk, batas muatan (payload), serta semantik `reset`
  vs `clear` milik SQLite.
- **Dump dan pemulihan (`core.database.sqlite.native.export`)** — `value`
  merender literal SQL dan mengangkat `SqlValue` L6 melalui `from_sql_value`;
  `schema_dump` memancarkan DDL berurutan ketergantungan
  (`TABLE → INDEX → VIEW → TRIGGER`) sambil menyaring tabel internal
  `sqlite_*` secara bawaan; `data_dump` merender `DfInsert`, `DfCsv` RFC-4180,
  dan `DfJsonl` yang dielakkan; serta `restore.RestoreEngine` memisahkan
  pernyataan melintasi kutipan dan komentar untuk pemutaran ulang ketat atau
  longgar.
- **Nama berkas URI dan pengodean teks (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` mendekode-persen URI `file:` dan menggabungkan
  kunci yang dikenali (`vfs`, `mode`, `cache`, `psow`, `nolock`, `immutable`)
  ke dalam `UriParams`; `text_encoding/{kind, bom, detect_encoding}` mendeteksi
  BOM UTF-8/UTF-16LE/UTF-16BE dan beralih ke heuristik byte-nol tanpa BOM.
- **Tanggal/waktu, EXPLAIN, kuota, perenderan SQL, dan transaksi (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` menyediakan
  `DatetimeInstant` milidetik, konversi hari Julian, penguraian ISO-8601
  dengan offset, 14 pengubah, dan `strftime`; `explain` memformat tabel opcode
  VDBE dan pohon rencana kueri berindentasi; `limits.LimitTracker` menegakkan
  tujuh batas `LimitDimension` di bawah kebijakan
  `Permissive`/`SoftWarn`/`Strict` dengan `BreachJournal`; `sql_render`
  mengimplementasikan perenderan literal, ekspansi placeholder, dan
  normalisasi tembolok rencana; serta `txn.TxnEngine` melacak status
  `TxNone`/`TxRead`/`TxWrite` per skema dan `autocommit` tingkat atas.

### Konkurensi, penguncian, pencatatan log, pemrofilan, tabel bayangan, dan status {#concurrency-logging-and-introspection-subsystems}

Sembilan subsistem waktu jalan tambahan memodelkan akses baris, protokol
jurnal/kunci, primitif konkurensi, katalog bayangan, dan telemetri:

- **Akses kolom, kelengkapan SQL, dan pencatatan log (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}` memodelkan `ColumnSpecList`, lima kelas
  penyimpanan SQLite, koersi upaya terbaik (best-effort)
  `to_int64`/`to_double`/`to_text`/`to_blob`, dan `ResultRow`;
  `complete/{state, scanner, engine}` mengimplementasikan
  `sqlite3_complete_bytes` melintasi kutipan, komentar, dan penyarangan
  `CREATE TRIGGER ... BEGIN ... END;`; serta `log/{level, record, sink, engine}`
  merutekan pemberitahuan, peringatan, dan galat `sqlite3_log` melalui buffer
  cincin terbatas yang disaring berdasarkan ambang batas.
- **Mode jurnal dan protokol berkas kunci rentang-byte (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}` mengklasifikasikan seluruh enam
  mode jurnal SQLite (`delete`, `truncate`, `persist`, `memory`, `wal`, `off`)
  dan menurunkan langkah `TransitionPlan` dengan kunci eksklusif untuk
  masuk/keluar WAL; `lockfile/{region, state, transition}` mendefinisikan
  offset kunci rentang-byte 1 GiB SQLite (`PENDING_BYTE`, `RESERVED_BYTE`,
  `SHARED_FIRST`), kisi peringkat kunci lima status, dan rencana transisi
  rentang-byte VFS yang valid.
- **Kontrol konkurensi (`core.database.sqlite.native.concurrency`)** — `busy`
  mengimplementasikan `BusyPolicy` (`NoRetry`, `ConstantRetry`,
  `ExponentialRetry`); `deadlock.WaitForGraph` mendeteksi siklus tunggu secara
  iteratif untuk eksekusi DST; `pool.DbConnectionPool` mengelola sewa LIFO
  dengan penghitung urutan ABA; `snapshot.SnapshotTable` melacak marka air
  (watermark) WAL dan kompatibilitas cookie skema; serta `thread_safety`
  menandai koneksi sebagai `SingleThread`, `MultiThread`, atau `Serialized`.
- **Pemrofil, katalog bayangan, dan penghitung status (`profiler`,
  `shadow_tables`, `status`)** — `profiler/{nodestat, opstat, session, report}`
  mencatat latensi per simpul rencana dan per opcode untuk laporan
  `EXPLAIN ANALYZE`; `shadow_tables/{autoindex, master, sequence, temp}`
  mencerminkan pembuatan `sqlite_master`, `sqlite_temp_master`,
  `sqlite_sequence`, dan `sqlite_autoindex_<table>_<n>`; serta
  `status/{kind, counter, database, process, stmt}` mengimplementasikan API
  status batas-tinggi (high-water) tingkat proses, per koneksi, dan per
  pernyataan milik SQLite.

### Konfigurasi, pengindeksan spasial, I/O inkremental, pemulihan, dan indeks WAL {#spatial-blob-recovery-and-config-subsystems}

Sembilan subsistem tambahan memodelkan tabel virtual introspeksi, pengindeksan
spasial, gerbang konfigurasi, I/O BLOB inkremental, pemuatan ekstensi,
pemulihan massal, serta pencatatan indeks WAL memori-bersama:

- **Introspeksi skema dan pembantu tabel virtual (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` memodelkan
  rasio pengisian dan overhead per halaman (`DbStatTable`), `pragma_table_info`,
  `pragma_index_list`/`pragma_index_info`, grup FK majemuk `pragma_foreign_key_list`,
  serta kursor `generate_series` mengalir dengan estimasi jumlah baris;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` menyediakan
  `DistinctHint`, iterator `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`,
  `OnConflictAction`, serta deklarasi `OverloadRegistry` skalar eksak/variadik.
- **Geometri R-tree mandiri dan konfigurasi mesin (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` menyediakan predikat `BoundingBox`
  N-dimensi, MBB penutup `RNode` daun/interior, `quadratic_split` Guttman,
  penyisipan/pencarian/penghapusan `RTree` dalam memori, serta kueri rentang
  `QmIntersect`/`QmCovers`/`QmContainedIn`; `config/{global_op, db_op, value, engine}`
  mengodekan opcode `SQLITE_CONFIG_*` dan `SQLITE_DBCONFIG_*`, koersi `ConfigValue`
  bertipe, serta gerbang fase pra-inisialisasi/berjalan/penghentian `ConfigEngine`.
- **BLOB inkremental dan pemuatan ekstensi (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` mengelola handle `ro`/`rw`, pemeriksaan
  batas `(offset, length)`, `reopen`, serta pemetaan galat SQLite;
  `load_extension/{entry_point, policy, request, engine}` menurunkan simbol bawaan
  `sqlite3_<stem>_init`, memisahkan sakelar `LoadExtPolicy` tingkat-C dan
  tingkat-SQL, melacak `AutoExtensionRegistry`, serta menyaring permintaan melalui
  `LoadEngine`.
- **RBU, pemulihan basis data, dan status indeks WAL (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` melacak tahap Pembaruan Massal Dapat
  Dilanjutkan (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) dan penghitung
  `BpProgress` monotonik; `recover/{config, stats, outcome, handle}` memodelkan
  opsi `SQLITE_RECOVER_*`, `RecoveryStats`, serta handle pemulihan URI/callback-SQL;
  dan `wal_index/{header, hash, reader, state}` mengimplementasikan serialisasi
  `WalIndexHeader` salinan-ganda 48-byte, tabel halaman-ke-bingkai `HashGroup`
  8192-slot, marka batas-rendah (low-water) checkpoint `ReaderMarks` lima-slot,
  serta pencarian balik multi-grup `WalIndexState`.

### Siklus hidup C-API, katalog galat/hasil, bingkai jendela, dan fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Sebelas subsistem tambahan menetapkan aturan siklus hidup C-API SQLite,
katalog format-wire, semantik bingkai jendela, dan harness fuzzing:

- **Galat, perubahan baris, dan siklus hidup sibuk/tutup (`errors`, `changes`,
  `busy_timeout`, `close_api`)** — `errors/{code, message, engine}` memodelkan
  kode galat SQLite primer dan diperluas 32-bit, offset byte penguraian, errno
  sistem, serta pembantu `sqlite3_err*`; `changes/{counter, engine, snapshot}`
  melacak mutasi baris langsung/tambahan, jumlah perubahan 32/64-bit, serta
  delta `ChangeSnapshot`; `busy_timeout/{handler, timeout, engine}`
  mengimplementasikan jadwal coba-ulang progresif SQLite dan penggantian
  penangan sibuk satu-slot; dan `close_api/{mode, state, engine}` memodelkan
  `sqlite3_close` (`SQLITE_BUSY`) dibandingkan pengurasan zombie
  `sqlite3_close_v2` menuju `CsClosed`.
- **Citra dalam-memori dan statistik heap (`deserialize`, `memory_stats`)** —
  `deserialize/{flags, image, engine}` mengelola bitset `SQLITE_DESERIALIZE_*`,
  paging `DbImage` berbasis-1, `SerializeEngine` pengisi-nol, serta presedensi
  hanya-baca-lebih-dulu `DeserializeEngine`;
  `memory_stats/{counter, engine, release}` memaparkan batas heap lunak/keras,
  semantik atur-ulang `sqlite3_memory_highwater`, serta kuota pelepasan
  `RelaxationAttempt`.
- **Katalog opcode/hasil VDBE dan bingkai jendela (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** —
  `opcode_catalog/{metadata, operand_shape, effects, error_codes}` membekukan
  kode wire, tata letak slot, efek kemurnian/DML/hoist, serta pemetaan
  `OpcodeDbError`; `result_codes/{changeset, checkpoint, function, vtab}`
  menghimpun konstanta konflik, checkpoint, bendera fungsi, dan kendala tabel
  virtual C-API; dan
  `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  memvalidasi bingkai `ROWS`/`RANGE`/`GROUPS`, batas, serta klausa `EXCLUDE`.
- **Harness fuzzing dan vektor pengujian kanonis (`fuzz`, `test_vectors`)** —
  `fuzz/{mutation, corpus, crash, grammar, format, wal}` menyediakan mutator
  tata bahasa SQL, byte format berkas, dan bingkai WAL yang deterministik di
  atas `DstSeed` bersama `Corpus` yang menua dan `CrashBucket` pendeduplikasi
  tanda tangan; `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}`
  memasok vektor pengujian format-wire kanonis untuk varint, rekaman, checksum
  WAL, serta sel B-tree.

### Pencadangan C-API, aliran sesi, ekstensi, CTE, dan kontrol VFS {#capi-session-extensions-and-vfs-control-subsystems}

Dua belas subsistem C-API tambahan memodelkan pemeliharaan inkremental,
pengikatan penunjuk bertipe, iterasi changeset, pendaftaran fungsi/kolasi
pengguna, CTE, eksekusi callback, serta kontrol berkas VFS:

- **C-API pemeliharaan dan checkpoint WAL (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  menghitung rasio halaman kosong dan memanggil kebijakan reklamasi;
  `backup_api/{handle, outcome, request}` memodelkan anggaran halaman
  `sqlite3_backup_step`, persentase kemajuan, serta nilai `BackupOutcome`
  yang dapat dicoba ulang/terminal; dan
  `checkpoint_api/{autoconfig, progress, request}` melacak ambang
  `sqlite3_wal_autocheckpoint` serta sisa bingkai backfill WAL.
- **Pengikatan penunjuk bertipe dan aliran sesi (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  menegakkan isolasi `sqlite3_bind_pointer` / `sqlite3_value_pointer`
  bergerbang-tag berbasis-1; `changegroup/{group, ingest, outcome}` melacak
  masukan dan hasil fusi changeset yang terikat skema; dan
  `changeset_iter/{op, iter_state, apply}` memodelkan tabel kolom
  `INSERT`/`UPDATE`/`DELETE`, status iterator `SQLITE_ROW`/`SQLITE_DONE`,
  `FilterVerdict`, serta `ApplyFlags`.
- **Fungsi pengguna, kolasi, dan konteks eksekusi (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  mengelola slot `AuxRegistry` per-argumen, nilai `FnResult`, serta
  penentuan ukuran `sqlite3_aggregate_context` sekali jalan;
  `create_collation/{spec, needed, outcome}` memvalidasi pengodean dan hook
  `sqlite3_collation_needed`; dan `create_function/{kind, spec, outcome}`
  mengklasifikasikan callback skalar/agregat/jendela serta memeriksa batas
  `n_arg` (`-1..=127`).
- **CTE, `sqlite3_exec`, dan kontrol berkas VFS (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}` melacak
  petunjuk `MATERIALIZED` / `NOT MATERIALIZED`, aritas kolom eksplisit, serta
  deteksi CTE duplikat; `exec/{callback, row, engine}` memodelkan
  `CallbackDecision`, kolom `ExecRow` bertipe, serta `ExecOutcome`; dan
  `file_control/{opcode, request, result}` memetakan kode `SQLITE_FCNTL_*`,
  kemampuan tulis, serta rambatan rantai-VFS `SQLITE_NOTFOUND`.

### Subsistem siklus hidup C-API, FTS5, perencanaan kueri, aritmetika, dan integritas {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Tujuh belas subsistem murni-Verum tambahan mencakup nama berkas dan siklus
hidup C-API, pemeriksaan penyimpanan daftar-bebas dan jurnal panas,
permukaan ekstensi/pemeringkatan FTS5, model planner/indeks/DDL SQL, serta
luapan bilangan bulat terperiksa dan penelusuran integritas:

- **Nama berkas, siklus hidup pernyataan/alokator, dan inisialisasi waktu
  jalan (`filename_api`, `finalize`, `free_api`, `get_table_api`,
  `initialize`)** — `filename_api/{filename, uri, engine}` menurunkan
  sidecar `-journal`/`-wal`/`-mj` serta mengimplementasikan
  `sqlite3_uri_{parameter,boolean,int64,key}`;
  `finalize/{action, outcome}` memodelkan
  `finalize`/`reset`/`clear_bindings` serta pelipatan galat
  langkah-terakhir melekat; `free_api/{ptr, engine}` menyediakan pelacakan
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` dengan pemertahanan
  handle saat OOM; `get_table_api/{matrix, engine}` membangun tabel
  `ResultMatrix` berukuran `(nRow + 1) * nColumn`; dan
  `initialize/{phase, engine}` menjalankan penyalaan subsistem
  `sqlite3_initialize` yang idempoten.
- **Pendaftaran vtable FTS5 dan pemeringkatan BM25 (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` mengodekan gerbang
  `iVersion` pada `Fts5Api` (`>= 3` untuk tokenizer v2) serta registri
  tokenizer dan fungsi bantu yang diperiksa duplikatnya;
  `fts5_ranking_api/{params, score}` memodelkan `Bm25Params` (`k1=1.2`,
  `b=0.75`), `idf_rank` monotonik, `term_score` ternormalisasi-panjang,
  serta polaritas `bm25()` SQLite yang terbalik.
- **Perencanaan kueri, join, DDL, dan metadata indeks
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` memilih
  `JsLeftThenRightFillup` untuk `FULL OUTER JOIN` serta mengunci gerbang
  pengurutan-ulang outer/CROSS; `generated_col_api/{storage, spec}`
  memisahkan kolom turunan `VIRTUAL` dari `STORED` yang mengonsumsi disk;
  `having_clause_api/{reference, rule}` menegakkan legalitas `GROUP BY` dan
  agregat; `identifier_quote_api/{style, classify}` mengklasifikasikan
  pembatas pengenal SQL-92, MSSQL, dan MySQL; serta
  `index_key_sort_api/{nulls_policy, key_column}` ditambah
  `index_variants/{kind, descriptor, estimator}` memodelkan resolusi
  `NULLS FIRST`/`LAST`, cakupan kolom indeks, serta penyesuaian biaya per
  jenis.
- **Geometri daftar-bebas, deteksi jurnal panas, aritmetika luapan, dan
  penelusuran integritas (`freelist_api`, `hot_journal_detector`,
  `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` menghitung kapasitas trunk header 8-byte /
  slot daun 4-byte; `hot_journal_detector/{signal, verdict}`
  mengklasifikasikan lima status jurnal sebelum baca/putar-ulang;
  `integer_overflow_api/{policy, arithmetic}` memasangkan nilai bawaan
  `OpPromoteReal`/`OpWrap`/`OpError` dengan kuar luapan `Int64` persis
  termasuk `INT64_MIN`; serta `integrity_walker_api/{finding, walker}`
  memeringkat temuan struktural/logis dan memformat jumlah laporan
  `PRAGMA integrity_check`.

### Subsistem interupsi, vtable I/O, JSON1/JSONB, kata kunci, batas, dan alokator {#interrupt-json-keyword-and-allocator-subsystems}

Delapan belas subsistem murni-Verum tambahan mencakup pembatalan kooperatif,
kursor pernyataan dan vtable I/O VFS, permukaan spesifikasi JSON1/JSONB,
kata kunci dan metadata skema SQLite, batas waktu jalan, registri fungsi
matematika, serta hook alokator kustom / injeksi kesalahan:

- **Pembatalan, vtable I/O, iterasi pernyataan, dan header jurnal
  (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` menggerakkan siklus
  hidup pembatalan `ItArmed` → `ItFiring` → `ItServed` dan ritme tik VDBE;
  `interrupt_deadline/{deadline, engine}` menambahkan tenggat nanodetik
  sekali-tembak; `io_methods/{method_set, version}` memvalidasi kapabilitas
  WAL dan mmap v1/v2/v3 pada `sqlite3_io_methods`;
  `iter/{outcome, cursor, collect}` membungkus hasil
  `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` dalam `StmtCursor` aman-terminal dan
  perulangan `collect_all`; serta `journal_header_api/{constants, header}`
  memvalidasi magic jurnal rollback 28-byte, ukuran halaman/sektor
  pangkat-dua, dan panjang pra-sinkronisasi `0xFFFFFFFF`.
- **Permukaan spesifikasi JSON1 dan JSONB (`json1_fn_taxonomy`,
  `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` mengatalogkan seluruh 16 fungsi JSON1
  dan batas aritasnya; `json_each_api/{mode, row_shape}` memodelkan keluaran
  8-kolom `json_each`/`json_tree`; `json_path_api/{segment, path}` menegakkan
  keterbentukan-baik khusus-akar `$` serta aturan jalur konkret vs wildcard;
  `json_subtype/{tag, dispatch}` mengelola propagasi subtipe `'J'` (`0x4A`);
  serta `jsonb_binary_format/{element, header}` mengodekan/mendekodekan 13
  nibble elemen JSONB dan header panjang 1-byte sebaris atau 1/2/4/8-byte
  diperluas.
- **Kata kunci, metadata skema, dan registri matematika (`keyword_api`,
  `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** —
  `keyword_api/{table, engine}` memaparkan `sqlite3_keyword_{count,name,check}`
  atas daftar kata kunci SQLite kanonis;
  `keyword_conflict_table/{class_, entry}` mengklasifikasikan kata kunci
  cadangan-penuh, cadangan-konteks, dan cadangan-pengganti menurut posisi
  tata bahasa; `master_btree_meta/{meta, row}` memetakan indeks `MetaSlot`
  header (`0..7`, `15`) dan baris `sqlite_schema` / autoindex internal;
  serta `math_fn_package/{kind, registry}` mendaftarkan 30 fungsi matematika
  bawaan SQLite lintas 7 kelompok.
- **Batas, lookaside, vtable memori kustom, dan injeksi kesalahan malloc
  (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` menegakkan
  seluruh 12 batas atas keras `SQLITE_LIMIT_*` dengan semantik
  kueri/penurunan/penjepitan `sqlite3_limit`;
  `lookaside_allocator_api/{config, stats}` memodelkan slot lookaside
  120 KB, rasio hit, dan kehabisan; `mem_methods/{vtable, stats, engine}`
  memeriksa kelayakan `sqlite3_mem_methods` serta `default_roundup` 8-byte;
  dan `malloc_fault_injection/{schedule, engine}` menggerakkan jadwal ENOMEM
  deterministik `FsAfterNth`/`FsEveryNth`/`FsAlways`.

### Subsistem VFS/mmap, mutex, pager/pcache, petunjuk planner, dan prepare {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Delapan belas subsistem murni-Verum tambahan mencakup kebijakan VFS
dalam-memori/mmap, abstraksi OS dan mutex, mesin status pager/pcache,
optimisasi penghalang dan prefiks planner SQL, inventaris PRAGMA, serta
penyiapan koneksi `sqlite3_prepare` / `open_v2`:

- **Kebijakan memori/mmap VFS, inisialisasi OS, dan `open_v2`
  (`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** —
  `memdb_vfs_api/{policy, uri}` melacak batas ukuran maksimum/tak-terubah
  memdb dan URI `:memory:` / `file:/memdb`; `mmap_region_api/{policy, region}`
  menegakkan batas atas `SQLITE_MAX_MMAP_SIZE` serta cakupan/tumpang-tindih
  wilayah; `os_init_api/{phase, engine}` menggerakkan `sqlite3_os_init` /
  `sqlite3_os_end`; dan `open_v2/{flags, target, result}` memvalidasi bendera
  `SQLITE_OPEN_*`, menyelesaikan tipe target, serta membungkus hasil.
- **Abstraksi mutex dan registri pernyataan (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`
  mengimplementasikan 11 kode `MutexClass` SQLite, status kepemilikan
  cepat/rekursif, dan `NoopMethods`/`TrackingMethods`;
  `mutex_assertions/{mode, engine}` memodelkan asersi debug
  `sqlite3_mutex_held`/`notheld` vs no-op rilis;
  `next_stmt/{stmt_list, engine}` menelusuri pernyataan koneksi yang aktif;
  `prepare/{flags, request, result}` menangkap bendera dan hasil
  `sqlite3_prepare[_v2|_v3]`; serta `pragma_op_list/{category, names}`
  mengindeks taksonomi PRAGMA kanonis SQLite.
- **Mesin status pager, halaman luapan, dan tumpukan pcache penuh
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** —
  `pager_state_machine/{state, transition}` memverifikasi invarian kunci/tulis
  di seluruh 7 status pager; `overflow_page_api/{layout, chain}` menghitung
  pemisahan muatan sebaris vs luapan serta jumlah rantai;
  `page_struct/{extra, page}` memodelkan penyelarasan `PCACHE_HDRSZ`;
  `pcache_api/{page_slot, cache, engine}` mengimplementasikan penyematan LRU,
  pelacakan kotor, dan pemotongan; `pcache_dirty_list/{state, list}` mengelola
  pengusiran halaman kotor MRU/LRU; serta
  `pcache_methods/{flags, vtable, engine}` mengatur permintaan alokasi
  `sqlite3_pcache_methods2`.
- **Penghalang urutan join, indeks parsial, dan optimisasi prefiks LIKE/GLOB
  (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` menggabungkan penghalang join keras vs
  preferensi dalam kisi bitmap; `partial_index_api/{spec, applicability}`
  mengklasifikasikan implikasi indeks parsial
  (`usable`/`unusable`/`inconclusive`); dan `prefix_like_opt/{pattern, range}`
  mengekstrak prefiks bebas-wildcard serta menghitung batas pemindaian planner
  setengah-terbuka `[lo, hi)`.

### Subsistem preupdate, pemformatan/PRNG, aturan planner, hasil/RETURNING, R-tree, dan savepoint {#preupdate-planner-result-returning-and-savepoint-subsystems}

Delapan belas subsistem murni-Verum tambahan mencakup hook preupdate, API
`printf`/PRNG/keacakan SQLite, callback kemajuan VM, transformasi subkueri
planner, rebasing sesi, CTE rekursif, pelepasan memori, API hasil
fungsi/`RETURNING`, nilai baris dan rowid, metadata geometri/indeks R-tree,
serta tumpukan savepoint:

- **Hook preupdate, callback kemajuan, pelepasan memori global, dan rebasing
  (`preupdate_api`, `progress`, `release_memory_global`, `rebaser`)** —
  `preupdate_api/{context, value_view}` memodelkan konteks preupdate
  rowid/kolom untuk `INSERT`/`DELETE`/`UPDATE` serta penjaga akses tampilan
  nilai `old`/`new`; `progress/{handler, tick, engine}` memicu callback
  kemajuan opcode VM secara berkala dan keputusan interupsi;
  `release_memory_global/{request, engine}` menggerakkan pencatatan pool
  dapat-direklamasi `sqlite3_release_memory`; dan
  `rebaser/{config, handle, outcome}` mengelola konfigurasi, handle, serta
  hasil rebasing konflik sesi.
- **`printf` SQLite, PRNG ARC4, dan API keacakan (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` menangani
  penentu konversi SQLite (`%q`/`%Q`/`%w`/`%z`) dengan pembangun terbatas dan
  pencatatan; `prng/{seed, arc4, engine}` menyediakan penarikan aliran kunci
  ARC4 deterministik serta `reset_prng`; dan `randomness_api/{request, engine}`
  melacak transisi no-op, reseed, dan pengisian `sqlite3_randomness`.
- **Transformasi subkueri planner dan antrean CTE rekursif
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}`
  mengendalikan pushdown WHERE melintasi penghalang
  `LIMIT`/fungsi jendela/`DISTINCT`; `query_flattening_rule/{rule, context}`
  mengevaluasi 21 kondisi perataan subkueri SQLite;
  `query_invariant_hoist/{dependency, plan}` memisahkan ekspresi invarian loop
  dari ekspresi volatil untuk pengangkatan (hoisting); serta
  `recursive_cte_queue/{mode, queue}` melacak antrean kerja BFS/DFS dan
  kedalaman puncak.
- **Hasil fungsi, `RETURNING`, nilai baris, dan rowid (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` menangani muatan `sqlite3_result_*`,
  subtipe, serta penimpaan penghapus-galat;
  `returning_clause_api/{spec, row, engine}` memperluas proyeksi `RETURNING`
  (`*`/kolom/rowid/ekspresi) dan memvalidasi aritas baris yang dipancarkan;
  `row_value_api/{shape, compare}` mengimplementasikan pemeriksaan aritas
  tupel, perbandingan aman-null, serta logika tiga-nilai `Tri`; dan
  `rowid_api/{kind, policy}` mengklasifikasikan tabel klasik,
  `INTEGER PRIMARY KEY`, `AUTOINCREMENT`, dan `WITHOUT ROWID` beserta skema
  alokasinya.
- **Metadata geometri/indeks R-tree dan tumpukan savepoint (`rtree_geom`,
  `rtree_index_info`, `savepoint_ops_api`)** —
  `rtree_geom/{verdict, registration}` menyandikan pemangkasan subpohon
  `outside`/`partial`/`inside` serta registri callback geometri yang
  dideduplikasi berdasarkan `(name, kind)`; `rtree_index_info/{bbox, node}`
  menghitung irisan/jangkauan kotak pembatas N-dimensi dan ambang fanout
  halaman; serta `savepoint_ops_api/{op, stack}` menerapkan penguraian balik
  `BEGIN`, `ROLLBACK TO`, dan `RELEASE` pada tumpukan savepoint bersarang.

### Subsistem scanstatus, skema/sesi, shutdown, snapshot, sorter/heap, dan pernyataan {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Delapan belas subsistem murni-Verum tambahan mencakup pembuatan profil
`scanstatus_v2`, migrasi skema dan penghitung versi header, penempelan sesi
serta penamaan tabel bayangan vtab, penghentian mesin secara tertib dan
penjepitan tidur, snapshot WAL beserta tingkat isolasi, tekanan heap lunak
dan pengurutan eksternal, arsip SQLAR, introspeksi agregat/pernyataan,
pemetaan parameter, pencocokan string, serta rekaman sub-jurnal:

- **Pembuatan profil scanstatus, migrasi skema, dan penghitung versi header
  (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}` memodelkan bidang `SQLITE_SCANSTAT_*`,
  permintaan pengambilan kompleks, pemeriksaan bentuk nilai, serta pengaturan
  ulang penghitung; `schema_migration_state/{phase, session}` melacak
  pembangunan ulang skema 7 fase, fase kunci tulis, dan kemajuan baris/indeks;
  serta `schema_version_api/{counters, engine}` mengelola `schema_version`,
  `user_version`, bilangan ajaib `application_id`, dan penjaga baca-saja/dapat-ditulis.
- **Handle sesi, aturan penempelan, dan metadata tabel bayangan tabel virtual
  (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` menggerakkan penempelan tabel, 12
  operasi API sesi, serta hasil yang dinormalisasi;
  `session_attach_api/{mode, session}` menegakkan penempelan eksplisit/semua/filter
  dan melewatkan tabel virtual/WITHOUT ROWID; serta
  `shadow_vtab_meta_api/{fts5_family, rtree_family}` mendaftar sufiks tabel
  bayangan FTS5 dan R-tree beserta aturan pembuatannya.
- **Penghentian tertib, penjepitan tidur, dan API snapshot/isolasi WAL
  (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` membongkar 5 subsistem dalam urutan
  terbalik dari inisialisasi melintasi langkah mikro pengurasan/penutupan;
  `sleep_api/{request, engine}` menangani permintaan no-op dan penjepitan
  batas bawah granularitas minimum; `snapshot_api/{handle, op, result}`
  mengurutkan penanda batas WAL dan menormalisasi operasi `sqlite3_snapshot_*`;
  serta `snapshot_isolation_api/{handle, level}` mengklasifikasikan anomali
  pembacaan `READ COMMITTED`, `REPEATABLE READ`, dan `SERIALIZABLE` beserta
  identitas snapshot.
- **Tekanan heap lunak, pengurutan PMA eksternal, arsip SQLAR, dan sub-jurnal
  (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` melacak penggunaan batas-tinggi,
  callback tekanan, serta reklamasi/penerimaan batas keras;
  `sorter_api/{state, pma, engine}` mengelola lintasan PMA yang tumpah
  otomatis dan pengurasan penggabungan; `sqlar_api/{compress, entry}`
  menentukan ambang kompresi serta rasio arsip berkas/direktori; dan
  `subjournal_api/{mark, record}` menghitung jumlah rollback savepoint, tanda
  pemotongan, serta offset rekaman sub-jurnal di disk.
- **Callback agregat, introspeksi pernyataan, slot parameter, dan pencocokan
  string (`stmt_aggregate_api`, `stmt_introspect`, `stmt_param_mapping`,
  `strcmp_api`)** — `stmt_aggregate_api/{callback, lifecycle}` melacak
  callback `xStep`/`xFinal`/`xValue`/`xInverse` biasa vs jendela serta baris
  jendela aktif; `stmt_introspect/{counter, flags, sql_view}` memaparkan
  penghitung `SQLITE_STMTSTATUS_*`, bendera `busy`/`readonly`/`explain`, dan
  tampilan SQL asli/diperluas/dinormalisasi;
  `stmt_param_mapping/{form, mapping}` memetakan placeholder
  `?`/`?NNN`/`:name`/`@name`/`$name` ke slot berbasis-1; serta
  `strcmp_api/{compare, glob, like}` menyediakan pencocokan iteratif
  `stricmp`/`strnicmp`, `strglob`, dan `strlike` berkarakter escape.

### Subsistem subprogram, harness pengujian, pelacakan, pemicu, 2PC, dan unlock-notify {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Delapan belas subsistem murni-Verum tambahan mencakup subprogram VDBE, refleksi
tabel, slot direktori temp/data, opcode test-control, harness pengujian terpadu,
aturan penurunan mode threadsafe, tokenisasi SQL/FTS5, callback pelacakan v1/v2,
spesifikasi pemicu, two-phase commit (2PC), operasi rollback transaksi, batasan
keunikan/FK, gaya kunci VFS Unix, deteksi deadlock unlock-notify, dan validasi
`UPDATE ... FROM`:

- **Subprogram VDBE, refleksi tabel, jalur sementara, dan keamanan thread
  (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` melacak subprogram pemicu/CTE,
  deteksi siklus terbatas `RecursionGuard`, serta invalidasi `DROP TABLE`;
  `table_metadata/{column_info, query}` memeriksa konsistensi autoincrement dan
  menurunkan afinitas tipe SQLite; `temp_path/{slot, engine}` menegakkan
  pembekuan pasca-`sqlite3_initialize` pada slot temp/data; serta
  `threadsafe/{mode, engine}` menegakkan model threading khusus-penurunan milik
  SQLite.
- **Opcode test-control, harness pengujian terpadu, dan tokenizer
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}` mengklasifikasikan 29 opcode
  `SQLITE_TESTCTRL_*` berdasarkan keamanan produksi;
  `testing/{coverage, differential, dst, fuzz, test_vectors}` mengintegrasikan
  kuota cakupan fase, pembanding diferensial rowset/galat, jam/penjadwal/buku
  besar deterministik, fuzzer `PropertyMutator`, serta vektor byte;
  `token_kind_api/{kind, properties}` mengategorikan 13 kelas token lexer SQL
  beserta rentang byte; serta `tokenizer_interface_api/{method, token}`
  memodelkan mode `xTokenize` FTS5 dan aliran token berkolokasi.
- **Permukaan pelacakan v1/v2 (`trace`, `trace_v1_legacy`, `trace_v2_api`)** —
  `trace/{event, payload, handler}` menyusun himpunan bit `TraceMask`, payload
  stmt/profile/row/close bertipe, serta pengamat `TraceHandler`;
  `trace_v1_legacy/{kind, engine}` mempertahankan hook `sqlite3_trace` /
  `sqlite3_profile` yang sudah usang; serta `trace_v2_api/{mask, callback, engine}`
  melacak transisi aktif/nonaktif `sqlite3_trace_v2` dan penghitung kejadian
  terkirim vs dibuang.
- **Pemicu, 2PC, operasi rollback, dan batasan keunikan/FK
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  memodelkan batasan `BEFORE`/`AFTER`/`INSTEAD OF` pada view vs tabel serta
  visibilitas `OLD`/`NEW`; `two_phase_commit_api/{phase, coordinator}`
  menggerakkan fase commit master/sub-jurnal multi-DB dan pemulihan crash;
  `txn_rollback_ops/{mode, op, outcome}` mengodekan penguncian
  `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` beserta hasil transaksi; serta
  `unique_constraint_api/{kind, fk_action, constraint}` menangkap semantik
  `PRIMARY KEY`/`UNIQUE`, lima tindakan referensial, dan pemeriksaan aritas FK
  komposit.
- **Gaya kunci VFS Unix, pemeriksaan deadlock unlock-notify, dan
  `UPDATE ... FROM` (`unix_vfs_lock_style`, `unlock_notify`,
  `update_from_api`)** — `unix_vfs_lock_style/{style, decision}` menyelesaikan
  penguncian `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` dari kapabilitas sistem
  berkas dan penimpaan `unix-none`; `unlock_notify/{request, engine}` melacak
  graf menunggu (waits-for), menolak siklus diri/transitif dengan
  `SQLITE_LOCKED` (`6`), serta menguras penunggu saat pemblokir dilepaskan;
  serta `update_from_api/{source, spec}` memeriksa jenis sumber dan menolak
  pembaruan target self-join.

### Subsistem upsert, model nilai/VDBE, invarian, VFS/vtab, WAL2/checkpoint, dan WHERE/jendela {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Dua puluh tiga subsistem murni-Verum tambahan melengkapi permukaan katalog
`u..z` di seluruh UPSERT, UTF-16, VACUUM INTO, model `sqlite3_value` &
register, invarian struktural murni, API versi/VFS/SHM, metadata view/tabel
virtual, perencanaan WAL2/bingkai WAL/checkpoint, pemodelan biaya WHERE, jalur
VFS Win32, partisi jendela, dan bingkai argv `xFilter`:

- **UPSERT, UTF-16, `VACUUM INTO`, serta model `sqlite3_value` / register VDBE
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  memodelkan target dan tindakan `ON CONFLICT`; `utf16_codec/{byte_order, codec}`
  mengodekan/mendekodekan unit `u16` LE/BE serta menukar pasangan;
  `vacuum_into_api/{mode, spec}` memisahkan pembangunan ulang di tempat secara
  eksklusif dari `VACUUM INTO` konkuren; `value_api/{datatype, value, engine}`
  dan `value_dup_api/{handle, registry}` mengekspos aksesor `sqlite3_value_*`
  serta duplikasi aman dari pembebasan ganda; dan
  `vdbe_register_model/{kind, flags, cell}` menegakkan bit kepemilikan penyangga
  `MEM_*` yang saling eksklusif.
- **Invarian struktural serta registri versi/VFS/SHM (`verify`, `version_api`,
  `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  menambatkan invarian pengurutan/pengisian B-tree, keabsahan header berkas,
  batas join/agregat, kisi tag VDBE, dan pemulihan WAL;
  `version_api/{identity, compile_option, engine}` melayani
  `sqlite3_libversion` dan opsi kompilasi `SQLITE_*` yang tidak peka huruf
  besar-kecil; `vfs_api/{entry, registry}` mengelola pendaftaran VFS dan
  promosi bawaan; `vfs_xshm_methods/{method, lock_op}` memvalidasi rentang
  kunci `SQLITE_SHM_*` 8-slot; serta `win32_vfs_paths/{kind, prefix}` menangani
  prefiks jalur panjang `MAX_PATH` Win32 (`\\?\` / `\\?\UNC\`).
- **Varian view serta metadata/pengiriman tabel virtual (`view_variants_api`,
  `virtual_column_api`, `vtab_collation`, `vtab_in`, `vtab_module`,
  `xfilter_argv_api`)** — `view_variants_api/{scope, spec}` melacak cakupan
  view `main`/`temp`/terlampir; `virtual_column_api/{kind, spec}` memisahkan
  kolom normal, `HIDDEN`, dan kolom terhasilkan `VIRTUAL`/`STORED`;
  `vtab_collation/{lookup, engine}` menyelesaikan kolasi per-batasan dengan
  fallback `BINARY`; `vtab_in/{mode, registry}` melacak status kueri/commit/
  revert `sqlite3_vtab_in`; `vtab_module/{method_set, version}` memvalidasi
  slot wajib tabel virtual dan konsistensi `iVersion` 1–4; serta
  `xfilter_argv_api/{slot, frame}` memeriksa bingkai pushdown `LIMIT`/`OFFSET`.
- **Mode WAL2 dua-slot, tata letak bingkai WAL, dan rencana checkpoint
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** — `wal2_mode_api/{slot, engine}`
  mengoordinasikan rotasi penulis-tunggal `wal-0`/`wal-1` dan pengurasan
  checkpoint; `wal_frame_layout/{constants, file_header, frame_header}`
  memvalidasi header berkas 32-byte, header bingkai 24-byte, magic, ukuran
  halaman, dan salt; serta `walblock/{mode, result, engine}` membangun rencana
  langkah demi langkah untuk checkpoint `PASSIVE`, `FULL`, `RESTART`, dan
  `TRUNCATE`.
- **Suku perencana WHERE, pemodelan biaya log-est, dan partisi jendela
  (`where_clause_term_api`, `where_loop_cost_model`, `window_partition_api`)**
  — `where_clause_term_api/{operator, term, clause}` mengklasifikasikan suku
  sargable, cakupan kursor, dan kesetaraan join;
  `where_loop_cost_model/{logest, loop_}` menghitung biaya log-estimasi titik
  tetap dan dominasi loop; serta `window_partition_api/{boundary, runner}`
  mendeteksi batas partisi dan melacak jumlah baris per-partisi.

### Subsistem afinitas, pengikatan, bitvec, sel B-tree, changeset, checkpoint, kolasi, dan commit {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Dua puluh dua subsistem murni-Verum tambahan di bawah katalog `a..c` mencakup
afinitas tipe SQLite, pembatasan `ALTER TABLE`, `ATTACH`/`DETACH` dan hook
authorizer, pengikatan parameter/blob/teks/zeroblob, bitvec pager dan header
sel B-tree, kebijakan penerapan dan kode operasi changeset, rentang checkpoint,
checksum berkas, slot data klien, kolasi, aksesor asal kolom/UTF-16, notifikasi
two-phase commit, katalog opsi kompilasi, serta inferensi kolom `CREATE TABLE`:

- **Afinitas, perubahan skema, `ATTACH`/`DETACH`, dan hook authorizer
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}`
  mengimplementasikan aturan afinitas SQLite §3.1 yang tidak peka huruf
  besar-kecil, kompatibilitas STRICT, dan prioritas koersi;
  `alter_table_api/restriction` mengklasifikasikan penolakan skema `ADD COLUMN`
  dan `DROP COLUMN`; `attach_detach_api/{directive, engine}` menegakkan alias
  `main`/`temp` yang dicadangkan, batas pelampiran, dan pencarian yang tidak
  peka huruf besar-kecil; serta `authorizer_api/{decision, engine}` memodelkan
  putusan pemblokiran prepare `SQLITE_OK`/`DENY`/`IGNORE` beserta status slot.
- **Pengikatan parameter, blob, teks, dan zeroblob (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` memvalidasi ukuran blob 32-bit v1 (`INT32_MAX`)
  dan 64-bit v2 lalu memetakan pelanggaran ke `SQLITE_RANGE`/`MISUSE`/`TOOBIG`;
  `bind_parameter_api/{descriptor, table}` memetakan parameter
  `?`/`?NNN`/`:name`/`@name`/`$name` ke slot berbasis-1;
  `bind_text_v2/{spec, engine}` menegakkan jumlah byte genap bagi pengikatan
  UTF-16; serta `bind_zeroblob/{spec, engine}` menjepit ukuran v1 negatif ke
  blob berpanjang nol dan menegakkan batas `LimitBudget` koneksi pada
  pengikatan v2.
- **Bitvec dan penguraian sel B-tree (`bitvec_api`, `bitvec_test_api`,
  `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}` memodelkan daun
  512-byte (4096-bit), simpul hash 125-entri, serta promosi 126-elemen ke
  simpul internal; `bitvec_test_api/{bitvec, harness}` menggerakkan jadwal
  set/clear/reset `PagerBitmap` yang dibulatkan ke byte dengan penghitung
  duplikat/meleset; serta `btree_cell_parse_api/{cell_kind, parsed}`
  memvalidasi byte jenis halaman (`0x0D`/`0x05`/`0x0A`/`0x02`), rantai
  overflow, dan invarian struktural.
- **Kebijakan/kode operasi changeset, checkpoint, checksum, dan data klien
  (`changeset_apply_policy`, `changeset_op_codes`, `checkpoint_frame_range`,
  `cksm_file`, `client_data`)** — `changeset_apply_policy/{flags, policy}`
  melacak bit `SQLITE_CHANGESETAPPLY_*` dan hasil per-konflik;
  `changeset_op_codes/{conflict, row_op}` memetakan alasan konflik (1–5),
  disposisi (`OMIT`/`REPLACE`/`ABORT`), dan operasi baris
  (`INSERT`/`UPDATE`/`DELETE`); `checkpoint_frame_range/{range, session}`
  menguras rentang bingkai inklusif berbasis-1 melalui fase
  copy/sync/truncate/done; `cksm_file/{status, engine}` menggerakkan lintasan
  byte cadangan dan kerusakan `SQLITE_FCNTL_CKSM_FILE`; serta
  `client_data/registry` menyimpan slot handle bernama per-koneksi dengan
  destruktor pelepasan.
- **Kolasi, metadata kolom/UTF-16, commit fase-dua, opsi kompilasi, dan bawaan
  `CREATE TABLE` (`collation_policy_api`, `column_origin`, `column_text16`,
  `commit_phasetwo`, `compile_option_detail`, `create_table_default_cols`)** —
  `collation_policy_api/{policy, compare}` mengimplementasikan `BINARY`,
  `NOCASE` dengan pelipatan huruf besar-kecil ASCII, dan `RTRIM` dengan
  pemangkasan spasi akhir; `column_origin/{info, engine}` dan
  `column_text16/{view, engine}` memaparkan metadata asal kolom serta aksesor
  byte/unit kode UTF-16; `commit_phasetwo/{phase, engine}` melacak transisi
  status `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`);
  `compile_option_detail/{category, flags}` mengindeks bendera build
  `SQLITE_*` terkenal secara tidak peka huruf besar-kecil; serta
  `create_table_default_cols/{implicit, infer}` menangani alias
  `rowid`/`_rowid_`/`oid` dan disambiguasi tabrakan `_N` untuk
  `CREATE TABLE ... AS SELECT`.

### Referensi lintas-DB, vtab CSV/dbpage/declare, handle DB, DQS, EQP/EXPLAIN, perencana ekspresi, dan subsistem kode diperluas {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Dua puluh satu subsistem Verum murni tambahan melengkapi katalog multi-berkas
`c..e` di seluruh resolusi skema lintas basis data, deklarasi
CSV/`sqlite_dbpage`/vtab, petunjuk kursor, metadata objek berkas dan handle
DB, pelepasan memori lookaside, nilai bawaan, foreign key tertunda, destruktor
pengikatan, string bertanda kutip ganda, perencanaan pelepasan modul,
pemformatan `EXPLAIN`/`EXPLAIN QUERY PLAN`, callback baris exec, pelipatan
konstanta/dekorelasi/pengindeksan/presedensi ekspresi, serta proyeksi kode
hasil diperluas:

- **Referensi lintas-DB, petunjuk kursor, handle DB, objek berkas, dan
  pelepasan memori (`cross_db_ref_api`, `cursor_hint_codes`,
  `database_file_object`, `db_handle`, `db_release_memory_api`)** —
  `cross_db_ref_api/{reference, resolver}` menyelesaikan tabel berkualifikasi
  dan tanpa kualifikasi dalam urutan `main → temp → attached`;
  `cursor_hint_codes/{flag, hint}` mengodekan bit seek/bulk-load `BTREE_*`
  serta petunjuk rentang/bendera; `database_file_object/{handle, registry}`
  dan `db_handle/{handle, engine}` memaparkan pemetaan skema-ke-berkas beserta
  aksesor `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`; serta
  `db_release_memory_api/{lookaside, engine}` menguras slab lookaside
  berukuran tetap bersama byte tembolok halaman yang dapat dilepas.
- **Opsi/penjaga/deklarasi tabel virtual dan rencana pelepasan modul
  (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`, `drop_modules`)** —
  `csv_vtab_api/{options, schema}` memodelkan opsi pemisah/pengutipan CSV dan
  inferensi `CREATE TABLE x(c0 TEXT, ...)`; `dbpage_vtab_api/{row,
  write_guard}` menegakkan penjaga tulis hanya-baca, `writable_schema`
  halaman-1, dan transaksi aktif; `declare_vtab_api/{declaration, engine}`
  memvalidasi deklarasi vtab `CREATE`; serta `drop_modules/{keep_list, plan}`
  mempartisi modul terdaftar menjadi himpunan simpan dan buang di sekitar
  `recommended_safe_keep`.
- **Nilai bawaan, foreign key tertunda, destruktor, dan string bertanda kutip
  ganda (`default_value_api`, `deferred_fk_api`, `destructor_api`,
  `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`
  membedakan konstanta runtime `CURRENT_*`, literal, dan ekspresi yang tidak
  diizinkan pada `ADD COLUMN`; `deferred_fk_api/{constraint_mode,
  violation_set}` melacak penegakan FK saat pernyataan vs saat commit beserta
  jumlah pelanggaran tertunda; `destructor_api/{kind, engine}` memodelkan
  pointer `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` dan pencatatan
  pemanggilan; serta `double_quoted_string_api/{context, resolver}` menegakkan
  aturan fallback DQS defensif/lawas sambil menolak DQS lawas di dalam
  `PRAGMA`.
- **Keluaran rencana kueri / opcode, callback exec, dan kode hasil diperluas
  (`eqp_node_emitter`, `exec_row_callback`, `explain_opcode_dump`,
  `extended_codes`)** — `eqp_node_emitter/{node, render}` melacak kedalaman
  simpul `EXPLAIN QUERY PLAN` yang aman-siklus dan merender pohon berindentasi
  `|--`; `exec_row_callback/{row, verdict}` memeriksa aritas baris callback
  serta memetakan nilai balik tak-nol ke `SQLITE_ABORT` (`4`);
  `explain_opcode_dump/{row, formatter}` memformat baris `EXPLAIN` delapan
  kolom berpemisah pipa; serta `extended_codes/{state, engine}` memproyeksikan
  kode galat diperluas atau menyaringnya ke kode 8-bit utama saat
  dinonaktifkan.
- **Pelipatan konstanta ekspresi, dekorelasi, indeks ekspresi, dan presedensi
  operator (`expr_const_folding`, `expr_decorrelation`, `expr_index_api`,
  `expr_precedence_api`)** — `expr_const_folding/{level, classify}`
  mengevaluasi kisi pertemuan pelipatan konstanta empat tingkat dan kelayakan
  pengangkatan keluar loop baris; `expr_decorrelation/{position, eligibility}`
  mengklasifikasikan putusan dekorelasi subkueri semi-join, anti-semi-join,
  skalar, dan `FROM`; `expr_index_api/{expr_key, spec}` memisahkan indeks
  biasa, campuran, dan ekspresi murni; serta `expr_precedence_api/{op, level}`
  mengodekan 32 operator ekspresi SQLite melintasi 11 tingkat presedensi serta
  sifat asosiatif kiri/kanan/non-asosiatif.

### Bendera VFS dan katalog berkas-tunggal `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

Lima katalog bendera VFS L0 dan tiga puluh empat katalog berkas-tunggal `a..c`
memperluas kesesuaian interpreter atas bitmask C-API SQLite, gerbang PRAGMA,
aturan penyeimbangan/seek B-tree, aksesor parameter/kolom, serta evaluator
ekspresi SQL:

- **Katalog bendera VFS L0 (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — mengodekan `SQLITE_ACCESS_*`, kelas ukuran
  tulis-atomik `SQLITE_IOCAP_*`, transisi peningkatan §7.4 `SQLITE_LOCK_*`,
  pembulatan wilayah 32 KiB / `SQLITE_SHM_*` 8-slot, serta bitmask
  `SQLITE_SYNC_*`.
- **Katalog agregat, pengikatan, pencadangan, autoincrement, dan Bloom
  (`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`,
  `autoincrement_register_api/register_`, `backup_attach_api/init_spec`,
  `bind_clear_api/engine`, `bind_parameter_count_api/count`,
  `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`,
  `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`,
  `clear_bindings_api/clear`)** — menambatkan alokasi slot agregat, pengiriman
  `xStep`/`xFinal`/`xValue`/`xInverse` fungsi jendela, batas atas
  `AUTOINCREMENT` monotonik, pemeriksaan handle inisialisasi pencadangan, aturan
  jumlah/indeks/nama/hapus/destruktor-pointer parameter, serta heuristik FPR
  filter Bloom.
- **Penyeimbangan/seek B-tree, backoff sibuk, dan vtab `carray()`
  (`btree_balance_invariant/invariant_`, `btree_balance_strategy/strategy`,
  `btree_seek_op_codes/op`, `busy_retry_policy/schedule`,
  `carray_vtab_api/vtab`)** — memeriksa tujuh invarian B-tree, pemilihan
  strategi `balance_quick`/`deeper`/`nonroot`, inversi seek
  `EQ`/`GE`/`LE`/`GT`/`LT`, jadwal penangan sibuk bawaan 12-langkah, serta
  pemeriksaan tipe elemen dan filter `carray()`.
- **Gerbang dan penentuan ukuran PRAGMA (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — mencakup
  magic ASCII `application_id` BE offset-68, `auto_vacuum` pada DB kosong,
  peringatan `automatic_index` planner, perhitungan `cache_size` halaman/KiB,
  pelipatan huruf besar-kecil ASCII `LIKE`, `SQLITE_CORRUPT` (`11`) pada
  `cell_size_check`, serta resolusi ketersediaan `compile_options`.
- **Ekspresi SQL, aksesor kolom, SELECT majemuk, dan tindakan konflik
  (`between_op_api/rewrite`, `case_when_api/shape`, `char_fn_api/fn_`,
  `check_tri_valued_api/verdict`, `column_count_api/count`,
  `column_decltype_api/decltype`, `column_origin_name_api/trace`,
  `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — mencakup `BETWEEN`/`CHECK` tiga-nilai
  (`275`), keterbolehan null `CASE`, aritas `char`/`unicode`/`hex`/`unhex`,
  koersi jumlah/decltype/asal/tipe kolom, perantaian
  `UNION`/`INTERSECT`/`EXCEPT`, pelewatan NULL `concat_ws`, serta kode
  `ON CONFLICT` (`ROLLBACK`..`REPLACE`).

### Katalog berkas-tunggal `d..j` {#d-j-single-file-catalogue-subsystems}

Empat puluh katalog berkas-tunggal `d..j` memperluas kesesuaian interpreter
atas introspeksi koneksi, mesin status PRAGMA dan mode jurnal, validasi
DDL/FK, aturan ekspresi/petunjuk planner, serta fungsi bawaan SQL/FTS5/JSON1:

- **Introspeksi koneksi, galat, dan pelepasan memori
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — menambatkan fase `sqlite3_data_count`,
  `cacheflush` halaman kotor, nama berkas skema dan alasan hanya-baca, ambang
  pelepasan tembolok per-koneksi, penjaga tulis `dbpage`, 13 opcode
  `SQLITE_DBSTATUS_*`, offset byte galat SQL beserta pencarian `errstr`
  utama/diperluas, serta masa pakai pointer
  `sql`/`expanded_sql`/`normalized_sql`.
- **Gerbang PRAGMA, mode jurnal, dan vacuum inkremental
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** —
  mencakup deteksi commit eksternal, gerbang `foreign_keys` dan
  `defer_foreign_keys` bercakupan transaksi, saran fragmentasi daftar-bebas,
  penjepitan langkah `incremental_vacuum(N)`, enam profil `journal_mode`,
  perencanaan transisi kunci eksklusif WAL/rollback, serta pemotongan
  `journal_size_limit` pasca-commit.
- **DDL/DML, foreign key, view, dan kata kerja konflik
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — menguji penguraian tipe terdeklarasi
  `(N, M)` dengan saturasi luapan (overflow), pemartisian himpunan simpan
  `sqlite3_drop_modules`, pemeriksaan `DROP VIEW [IF EXISTS]`, pengurutan
  penulisan pemicu/FK 7-fase, baris `PRAGMA foreign_key_check`, serta kata
  kerja konflik `INSERT OR` (`1..5`).
- **Ekspresi, petunjuk planner, literal, dan hashing pengidentifikasi
  (`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`,
  `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`,
  `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`,
  `index_scan_hint_api/flag`)** — memvalidasi satuan dan pengubah
  tanggal-waktu, afinitas ekspresi §4.2 serta presedensi penerusan `COLLATE`,
  strategi materialisasi subkueri `IN`, penjaga kelas penyimpanan
  REAL-vs-INTEGER, `HashTable` ASCII tidak peka huruf besar-kecil, petunjuk
  `INDEXED BY`/`NOT INDEXED`, serta bitmask petunjuk pemindaian.
- **Fungsi SQL, agregat JSON, FTS5, dan tabel virtual
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — mencakup
  spesifikasi `%q`/`%Q` `printf`/`format`, 13 callback bantu FTS5 beserta
  perenderan kecocokan `offsets()`, nilai bawaan dan arah `generate_series`,
  reduksi rentang indeks `LIKE`/`GLOB`, `iif()` tiga-nilai, serta akumulator
  `json_group_array`/`json_group_object` subtipe `'J'` (`0x4A`).

### Katalog berkas-tunggal `j..r` {#j-r-single-file-catalogue-subsystems}

Empat puluh katalog berkas-tunggal `j..r` memperluas kesesuaian interpreter
atas semantik merge/walker JSON1, aturan NULL/numerik/pengurutan SQL, sakelar
durabilitas dan isolasi PRAGMA, anggaran pager/tembolok/mmap, serta kontrak
C-API open/prepare/hanya-baca:

- **JSON1, kata kunci, operator SQL, dan pembantu NULL/numerik
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — mencakup putusan merge-patch RFC 7396, penjelajah 8-kolom
  `json_each`/`json_tree`, 147 kata kunci SQLite beserta saran pengutipan,
  validasi `LIKE ESCAPE`, penjaga luapan `LIMIT`/`OFFSET`,
  `IS`/`IS DISTINCT FROM`, evaluasi `NULLIF`/`COALESCE`/`IFNULL`, koersi
  afinitas NUMERIC, serta penguraian literal desimal/`0x`/`0b`/ilmiah.
- **Kolasi, pengurutan, panjang byte, dan fungsi bawaan PRNG
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — memvalidasi
  pelipatan byte `NOCASE` ASCII dibanding kebijakan lokal ICU, lebar tipe
  serial `octet_length()` (termasuk batas 8-byte `Int64.MIN`), `ORDER BY`
  `NULLS FIRST`/`LAST` dan pemeriksaan indeks kolom, ambang seed/reseed
  `sqlite3_randomness`, serta penjepitan `random()`/`randomblob(n)`.
- **Gerbang PRAGMA, sakelar, dan kebijakan durabilitas
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — menguji
  penulisan ulang `legacy_alter_table`, versi format skema `1..4`,
  `locking_mode` WAL-tanpa-SHM dan peralihan malas, batas sampel
  `analysis_limit`, peralihan `foreign_keys` batas-transaksi tertunda, bitmask
  `optimize`, gerbang `SQLITE_READONLY` (`8`) `query_only`, peringkat
  durabilitas `synchronous` `OFF`..`EXTRA`, serta aturan tembolok-bersama/WAL
  `read_uncommitted`.
- **Memori, tembolok halaman, mmap, pengaturan laju pencadangan, dan tulis-balik
  (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — menambatkan perutean lookaside
  kecil/besar terpisah, pembulatan ukuran halaman dan batas atas `mmap_size`,
  pengaturan laju dan kalkulasi ETA `sqlite3_backup_step`, jumlah halaman
  `cache_size` `-2000` KiB, validasi pangkat-dua `page_count` (`512..65536`),
  serta anggaran tulis-balik token-bucket.
- **Bendera open/prepare, mutex, detak progres, dan mode hanya-baca
  (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — mencakup 14 kelas `SQLITE_MUTEX_*`, 11
  bendera `SQLITE_OPEN_*` dan pemeriksaan konflik mode, penjelajahan ekor
  komentar/spasi SQL, bendera penyematan `SQLITE_PREPARE_*`, detak
  `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 kode diperluas
  `SQLITE_READONLY_*`, serta resolusi cadangan `-shm` hanya-baca.

### Katalog berkas-tunggal `r..z` {#r-z-single-file-catalogue-subsystems}

Enam puluh empat katalog berkas-tunggal `r..z` terakhir melengkapi cakupan
kesesuaian interpreter di seluruh permukaan katalog
`core.database.sqlite.native`:

- **Pemicu, PRAGMA, durabilitas, dan pengaturan temp/WAL
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — menambatkan batas kedalaman pemicu
  rekursif (`SQLITE_TOOBIG = 18`), invalidasi cookie skema `u32`,
  `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), risiko WAL/rollback
  `synchronous`, resolusi penyimpanan pendukung `temp_store`, migrasi
  `user_version` offset-60, penghematan pemotongan `VACUUM`, serta pengaturan
  ulang `wal_autocheckpoint` 1000-bingkai.
- **Siklus hidup pernyataan, scanstatus, telemetri, dan status transaksi
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — menguji 8 opcode
  `SQLITE_SCANSTAT_*` dan 9 opcode `SQLITE_STMTSTATUS_*`, kuar pernyataan
  sibuk/kedaluwarsa/EXPLAIN/hanya-baca, pengklasifikasi errno POSIX dan
  Windows, penghitung perubahan baris 64-bit dengan saturasi 32-bit, mask
  `SQLITE_TRACE_*`, peningkatan `txn_state` multi-skema, serta cakupan basis
  data `update_hook`.
- **Planner, statistik, subkueri, sorter, dan subprogram VDBE
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — memvalidasi snapshot pra/pasca `RETURNING`,
  pemindaian indeks terbalik, lintasan tumpahan dan penggabungan sorter
  K-arah, baris serta blob sampel `sqlite_stat1`/`sqlite_stat4`, keseimbangan
  yield/resume korutin, strategi perataan/materialisasi/korutin untuk
  subkueri, penghalang pemotongan `DELETE`, perataan `UNION ALL`, serta
  tumpukan pemanggilan subprogram VDBE.
- **Nilai, pengodean, pembangun, fungsi SQL, dan parameter URI
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — mencakup
  pencarian `regexp(pattern, subject)`, subtipe `'J'`/`'B'` dan
  `SUBTYPE_NOCHANGE`, tipe serial rekaman `0..13+`, semantik UTF-8 dan
  `TOOBIG` (`18`) `sqlite3_str`, `string_agg`, dekoder `Int64` ketat dan
  parameter URI, `unixepoch()`, validasi UTF-8 RFC 3629, tag audit `frombind`,
  serta pencocokan `value_pointer` bertipe.
- **Konfigurasi C-API, otorisasi, snapshot, jam/PRNG VFS, dan zeroblob
  (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — menambatkan 33
  kode tindakan authorizer, pembungkus tembolok-bersama dan soft-heap yang
  usang, perbandingan salt snapshot WAL, 20 sakelar `SQLITE_DBCONFIG_*`
  (`1000..1019`), pemformatan versi `3045002`, VFS
  `xCurrentTimeInt64`/`xRandomness`/`xSleep`, serta wilayah materialisasi
  `zeroblob`.
- **Protokol tabel virtual, opcode kontrol berkas, dan penghalang SHM
  (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — memvalidasi
  16 opcode `SQLITE_INDEX_CONSTRAINT_*`, mode `DISTINCT` `0..3`,
  `vtab_in_first`/`_next` mengalir, tindakan pelompatan `vtab_nochange`,
  overload `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`,
  klasifikasi `xUpdate`, 40 opcode `SQLITE_FCNTL_*`, serta pagar memori
  pemeriksaan-ganda `xShmBarrier` `MoSeqCst`.

## Bagaimana INSERT mengalir (dari bawah ke atas) {#how-an-insert-flows-bottom-up}

Untuk menambatkan "apa yang sebenarnya dilakukan mesin":

1. **L7** menerima `db.execute("INSERT INTO t VALUES (1)")`. Gerbang
   kapabilitas memeriksa bahwa koneksi adalah `CmWrite` atau `CmAdmin`.
2. **L6** memperoleh tembolok pernyataan siap-pakai; jika SQL tidak ada di
   tembolok, memanggil `compile(sql)` pada **L5**.
3. **L5.lexer** menokenisasi `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`, `)`.
4. **L5.parser** merakit `SqlStatement.SInsert(InsertStmt { … })` ke dalam AST.
5. **L5.resolver** mengikat `t` ke id tabel di tembolok skema, menyelesaikan
   tipe kolom, menerapkan afinitas ke literal `1`.
6. **L5.planner** memilih "jalur rowid" (tidak perlu indeks untuk penyisipan
   nilai-literal tunggal) dan menghasilkan rencana kecil.
7. **L5.codegen** memancarkan `VdbeProgram` berisi opcode termasuk
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** menyemai kursor dari koneksi; **L4.interpreter** menjalankan
   `step()` hingga `Done` atau `ExecError`.
9. **L4.opcodes** (`Insert`) menulis ke dalam penyimpan baris kursor atau, untuk
   kursor berbasis-halaman melalui `cursor_btree_bridge`, memanggil `op_insert`
   pada halaman daun yang dimaterialisasi (mengembalikan galat alih-alih
   memecah jika daun akan meluap).
10. Saat melakukan persistensi ke disk, halaman kotor mengalir melalui
    **L1.page_cache**, **L1.pager** (bingkai WAL atau jurnal rollback), dan
    **L0.posix_vfs** (`pwrite` + `fsync`) saat commit.
11. **L4** mengembalikan `Done` ke **L6** yang menulis balik posisi kursor dan
    penulisan baris tertunda ke koneksi.
12. **L7** memetakan `Done` ke `Result.Ok(())`.

Jika ada yang gagal di L1..L4, kesalahan naik ke atas sebagai `ExecError(code,
msg)`, dibungkus oleh L6 sebagai `StmtError`, dan L7 memunculkannya sebagai
`SqliteApiDbError.DbStmtError(_)` (atau salah satu varian L7 yang lebih spesifik
jika kode cocok dengan kelas yang sudah dikenal —
`SqliteApiDbError.DbConstraint`, `SqliteApiDbError.DbBusy`,
`SqliteApiDbError.DbReadonly`). Lapisan adaptor dalam
`core.database.sqlite.error` memetakan varian L7 internal tersebut ke varian
umum `DbError.Adapter` dan `DbError.QueryFailed` milik Spindle.

### Kapabilitas derivasi kunci enkripsi {#encryption-kdf-capabilities}

Enkripsi tingkat halaman di bawah `core.database.sqlite.native.encryption.kdf` memisahkan **kapabilitas KDF semantik** dari kelengkapan arsip:

| Algoritma | Konstruktor | `capability()` | Perilaku `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Menyalin kunci yang dipasok pemanggil agar cocok dengan `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Menurunkan kunci melalui RFC 8018 PBKDF2-HMAC-SHA256 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Memvalidasi batas parameter dan mengembalikan `KdfError.KeUnsupported(...)` tanpa fallback senyap |

Kueri `supported_kdf_names()` atau `kdf_capability_by_name(&name)` sebelum membuka basis data terenkripsi saat menyajikan pilihan KDF kepada pemanggil:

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

Modul saudara di bawah `core.database.sqlite.native.encryption` mencakup pemilihan halaman, rotasi kunci, dan pembingkaian AEAD:

- **`encryption.policy`** — `EncryptionPolicy` memilih apakah akan mengenkripsi setiap halaman (`EpEncryptAll`), halaman pengguna `>= 2` sambil membiarkan header SQLite halaman-1 tetap dapat dibaca (`EpUserPagesOnly`), atau tidak mengenkripsi halaman mana pun (`EpNone`) melalui `should_encrypt`.
- **`encryption.key_ring`** — `KeyRing` melacak materi kunci aktif dan historis di seluruh rotasi: `install` menutup jendela validitas kunci aktif sebelumnya dan mengembalikan `key_id` monotonik, `lookup` menyelesaikan kunci historis untuk dekripsi selama rotasi, dan `retire` hanya menghapus kunci historis sambil menolak memensiunkan kunci aktif saat ini.
- **`encryption.cipher`** — Implementasi `PageCipher` mencakup `null_cipher()` (passthrough overhead 0-byte), `aes_gcm_cipher(key)` (AES-256-GCM), dan `chacha20_cipher(key)` (ChaCha20-Poly1305), keduanya membingkai halaman sebagai `nonce (12B) || ciphertext || tag (16B)` serta melaporkan `CeAuthFailure` pada kunci yang salah atau byte yang dimanipulasi dan `CeMalformedPage` pada bingkai yang terpotong.

## Strategi pengujian per lapisan {#testing-strategy-per-layer}

| Lapisan | Smoke (typecheck-pass) | Run-test | Uji properti | Diferensial vs C-SQLite |
|---------|-----------------------|----------|--------------|-------------------------|
| L0 | ✓ (katalog per metode VFS) | ✓ `memdb_open_write_read.vr` | kerangka tersedia, belum ada harness | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (halaman tunggal); multi-halaman diturunkan ke typecheck-pass (performa penerjemah) | vektor pemutaran-ulang jurnal | — |
| L2 | ✓ (varint, afinitas, kolasi, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | bolak-balik varint | vektor byte terhadap C |
| L3 | ✓ | — | kerangka tersedia | — |
| L4 | ✓ (per opcode) | — | — | — |
| L5 | ✓ (per fitur SQL) | — | — | Fikstur diferensial SQL lintas-implementasi vs C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Membandingkan hasil yang diamati {#comparing-observed-results}

Pembanding diferensial menerima dua nilai `RunResult` dan mode perbandingan.
Baris persis mempertahankan urutan. Ekuivalensi himpunan-baris memungkinkan
pengurutan ulang dan mensyaratkan multiplisitas yang sama untuk setiap baris.
Perbandingan kelas-kesalahan mensyaratkan kedua eksekusi melaporkan kelas
kesalahan yang diharapkan.

Untuk perbandingan efek-samping, bangun observasi dengan `side_effect(changes,
last_insert_rowid, pragmas_after)`. Setiap `pragma_state(name, value)` mencatat
satu pengaturan yang diamati. Pembanding memeriksa kedua penghitung serta nama
dan nilai yang diamati, termasuk observasi berulang. Mengubah satu pengaturan
menghasilkan ketidakcocokan bahkan ketika jumlah observasi tetap sama.

### Membangun pustaka {#building-the-library}

Prakompilator pustaka standar memeriksa modul sumber yang dipilih dan menurunkan
badan metode di bawah kebijakan VBC ketat. Referensi yang belum terselesaikan
dalam metode pustaka harus diperbaiki di modul yang mendeklarasikan pemanggilan
tersebut. Pemeriksaan semantik yang gagal mencegah penerbitan arsip pustaka.

## Lihat juga {#see-also}

- [`core.database`](./database) — gambaran umum kerangka kerja Spindle, tingkat
  kapabilitas, pool koneksi, dan API SQLite publik.
- [`core.database.postgres`](./database-postgres) — driver PostgreSQL Verum murni.
- [`core.database.mysql`](./database-mysql) — driver MySQL 8 Verum murni.
- Pagar pembatas penamaan-katalog — pengujian CI yang menelusuri
  `core/database/sqlite/native/` pada setiap eksekusi dan mencegah pembayangan
  nama stdlib di dalam katalog (`Result`, `Maybe`, `List`, `Map`, `Set`,
  `Bytes`, …).
