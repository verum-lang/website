---
title: Loom — Tiefenanalyse der SQLite-Engine
description: "Schichtweise Architektur von core.database.sqlite.native — vom VFS bis zur öffentlichen API, mit Modulaufschlüsselung, Datenfluss und Schichtinvarianten."
status: partial
status_detail: "Ring 5 (domain). Die nativen SQLite-Schichten L0 bis L7 verfügen über Interpreter-Konformitätsabdeckung für l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} sowie die Subsysteme alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} und window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; die vollständige Mehrseiten-Pager-Persistenz, Live-Datenträger-Wiederherstellung und engineübergreifende differenzielle SQL-Validierung bleiben partiell."
sidebar_position: 2
locale: "de"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/de/docs/stdlib/database-sqlite-architecture"
---

# Loom — Tiefenanalyse der SQLite-Engine {#loom-sqlite-engine-deep-dive}

Diese Seite ergänzt den Überblick in [`core.database`](./database) durch
eine schichtweise Zerlegung jedes Moduls unter
`core/database/sqlite/native/l*`. Nutzen Sie sie als Lesereihenfolge, wenn
Sie sich in die Engine selbst einarbeiten (im Gegensatz zur Katalog-Oberfläche).

Das Design gliedert sich in acht Schichten, L0 bis L7, mit zwei festen
Regeln: Jede Schicht hängt ausschließlich von den darunterliegenden Schichten ab,
und jede Schicht besitzt genau eine stabile Schnittstelle nach oben. Kataloge liegen
*neben* der Engine — sie sind typisierte Spezifikationen, die von der jeweils
zuständigen Schicht konsumiert werden, und kein Teil der Aufrufkette.

Die Schichtaufteilung (hier nochmals zusammengefasst, sodass Sie keine externe
Referenz benötigen):

| Schicht | Zuständigkeit | Vertrag nach oben zur nächsthöheren Schicht |
|---------|---------------|----------------------------------------------|
| L0 | VFS — Datei öffnen / `pread` / `pwrite` / `fsync` / Sperren | Byte-genaue Seiten-E/A auf einer virtuellen Datei |
| L1 | Pager — Seitencache, Journalmodus (Rollback oder WAL), CRC | typisierte `PageFrame`-Handles mit Prüfsummengarantien |
| L2 | Record-Codec — Varint, Spaltenlayout, Typaffinität | `SerialType`-Header-Codec + Affinitäts-/Sortierregeln |
| L3 | B-Baum — Indexseiten, Balancierung, Bereichssuche | `Btree` + `BtreeCursor` + Hilfsfunktionen für Zell-/Seitenlayout |
| L4 | VDBE — Bytecode-Interpreter, Registerdatei | `Opcode`-Strom (`VdbeProgram`) → Zeilenstrom |
| L5 | Compiler — SQL → VDBE-Programm | `VdbeProgram` aus SQL-`Text` |
| L6 | Sitzung — Anweisungsübergreifender Zustand, Savepoints, Hooks | sitzungsbezogene `SqliteNativeConnection`-Sicht |
| L7 | Öffentliche API — `Database`, `PreparedStatement` | die Schnittstelle, gegen die jeder Benutzer bindet |

## Vogelperspektive {#bird-s-eye}

```text
                ┌──────────────────────────────────┐
                │  L7  Öffentliche API             │  Database, PreparedStatement
                │     (Fassade)                    │  open_*, query_*, transaction
                └────────────────┬─────────────────┘
                                 ▼
                ┌──────────────────────────────────┐
                │  L6  Sitzung                     │  SqliteNativeConnection, SchemaCache,
                │     (Verbindungszustand)         │  Brücke zu/von L4-Cursorn
                └────────────────┬─────────────────┘
                                 ▼
                ┌──────────────────────────────────┐
                │  L5  SQL-Frontend                │  Lexer→Parser→AST→Resolver
                │     (Text → Bytecode)            │  →Planner→Codegen
                └────────────────┬─────────────────┘
                                 ▼
                ┌──────────────────────────────────┐
                │  L4  VDBE                        │  VdbeProgram, Register,
                │     (Bytecode-VM)                │  Cursortabelle
                └────────────────┬─────────────────┘
                                 ▼
                ┌──────────────────────────────────┐
                │  L3  B-Baum                      │  Cursor, Page, Balance,
                │     (Schlüssel-Seiten)           │  Überlaufkette
                └────────────────┬─────────────────┘
                                 ▼
                ┌──────────────────────────────────┐
                │  L2  Record                      │  Varint, Typaffinität,
                │     (Zeilen-Codec)               │  Sortierfolge, Strict-Modus
                └────────────────┬─────────────────┘
                                 ▼
                ┌──────────────────────────────────┐
                │  L1  Pager                       │  Aktor, Seitencache,
                │     (dauerhafte Seiten)          │  WAL + Rollback-Journal
                └────────────────┬─────────────────┘
                                 ▼
                ┌──────────────────────────────────┐
                │  L0  VFS                         │  VfsProtocol, MemDb,
                │     (Rohbytes)                   │  Posix, Mock, Sperren, shm
                └──────────────────────────────────┘
```

Lesen Sie von oben nach unten für die Frage „Was ist die öffentliche Schnittstelle?“,
und lesen Sie von unten nach oben für „Was tut ein `INSERT` eigentlich?“. Der Rest
dieses Dokuments durchläuft die Schichten von unten nach oben, weil sich die Garantien
in dieser Reihenfolge zusammensetzen.

## Schnellstart {#quick-start}

Probieren Sie das L0-In-Memory-VFS (`memdb_vfs`) zusammen mit der L2-Varint-Codierung (`varint`) und der SQLite-§3.1-Typaffinitätsinferenz (`affinity`) direkt aus:

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: Ein 64-Bit-Rowid-Varint codieren und SQLite-Spaltenaffinitäten ableiten.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: Das codierte Varint in eine In-Memory-VFS-Datei schreiben und wieder auslesen.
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

## L0 — Virtuelles Dateisystem {#l0-virtual-filesystem}

**Zuständigkeit.** Verbirgt das Betriebssystem hinter einem minimalen Protokoll für
dauerhafte Byte-Speicherung. Alles oberhalb von L0 spricht ausschließlich mit
`VfsProtocol`. Diese Schicht weiß NICHTS über Seiten, Transaktionen oder SQL —
sondern nur über Dateien und Bytes.

**Module in `core/database/sqlite/native/l0_vfs/`**

| Datei | Zweck |
|-------|-------|
| `vfs_protocol.vr` | Die `VfsProtocol`-Protokolldefinition (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) sowie das Bitfeld `OpenFlags`, das Enum `AccessKind` und `VfsError` |
| `file_vfs.vr` | Gemeinsame synchrone dateigebundene VFS-Implementierung hinter den Plattformadaptern |
| `posix_vfs.vr` | Linux- und macOS-Backend (`@cfg(any(target_os = "linux", target_os = "macos"))`); re-exportiert `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` über `core.sys.common` und Plattform-Syscall-/`libSystem`-Module |
| `win32_vfs.vr` | Windows-Backend (`@cfg(target_os = "windows")`); re-exportiert `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Reine RAM-Implementierung für `:memory:`-Datenbanken und DST-Läufe. Seitenausgerichteter Chunk-Speicher; deterministisch |
| `mock_vfs.vr` | Backend zur Fehlerinjektion (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — verwendet für deterministische Simulationstests |
| `locking.vr` | SQLites fünfstufiger Dateisperren-Zustandsautomat (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) sowie die bekannten Byte-Offsets `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Prozesslokale WAL-Index-Segmente mit Bereichsabbildung und Advisory-Locks |
| `clock.vr` | Schnittstellen für `xCurrentTime` / `xCurrentTimeInt64`; siehe Katalog `vfs_xcurrenttime_api` |
| `registry.vr` | Benannte VFS-Registry (`sqlite3_vfs_register`); löst beim Öffnen die VFS-Kette auf |
| `mod.vr` | Öffentliche Re-Exporte |

`ShmSegment.map(index, size, extend)` gibt einen veränderlichen Slice einer 32-KiB-Region
zurück. Eine neue Region ist mit Nullen gefüllt. Sobald der Slice den Gültigkeitsbereich
verlässt, zeigt eine erneute Abbildung desselben Index die darüber geschriebenen Bytes.
Ein fehlender Index mit `extend=false` liefert `NotFound`. Beide Segment-Implementierungen
halten ihre Regionen im Prozessspeicher. `MappedFileShm` vermerkt zusätzlich den VFS-Pfad.

**Grenze nach oben.** `SqliteFile` (ein Handle auf eine geöffnete Datei) sowie die
`VfsProtocol`-Instanz. L1 erwirbt beide beim Öffnen der Verbindung und behält sie
für die gesamte Lebensdauer der Verbindung.

**Invarianten.**
- Ein Datei-Handle überlebt niemals seine VFS-Instanz.
- Sperrübergänge folgen der linearen Abfolge in `locking.vr`; unzulässige
  Sprünge (z. B. direkt `SHARED → EXCLUSIVE`) liefern
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` muss für den Produktionseinsatz nicht-deterministische Bytes
  liefern; der Katalog `vfs_xrandomness_api` klassifiziert Quellen nach ihrer
  Qualität, sodass das produktive `PosixVfs` Mock- oder minderwertige Entropie
  ablehnt.

**Laufzeit-Smoke-Prüfungen.**
- `memdb_open_write_read` — öffnet eine In-Memory-Datei, schreibt 128 Bytes bei
  Offset 0 und Offset 4096, liest beide bytegenau zurück und schließt sie.

## L1 — Pager (Aktor) {#l1-pager-actor}

**Zuständigkeit.** Verwandelt rohen Byte-Speicher in dauerhafte, transaktionale
*Seiten*. Besitzt den Seitencache, das WAL- oder Rollback-Journal sowie die
Checkpoint-Schleife. Alles oberhalb von L1 sieht Seiten — niemals Bytes.

**Module in `core/database/sqlite/native/l1_pager/`**

| Datei | Zweck |
|-------|-------|
| `pager.vr` | Öffentliche Schnittstelle — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | Der Pager läuft als überwachter Aktor. Gleichzeitige Leser teilen sich einen Snapshot; Schreibvorgänge werden über die Mailbox serialisiert |
| `page_cache.vr` | LRU-Cache für eigene Seitenpuffer. Generationsstempel machen veraltete Einträge ungültig. Gepinnte Seiten und aktuell geänderte Seiten bleiben resident, bis sie freigegeben werden können. |
| `db_header.vr` | Der 100-Byte-SQLite-Datenbankdatei-Header (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` bei Offset 68, `user_version` bei Offset 60 usw.). Offsets sind an die Kataloge `application_id_pragma` und `user_version_pragma` gekoppelt |
| `recovery.vr` | Erkennung von Hot-Journals und Rollback beim Öffnen der Verbindung. Siehe Katalog `hot_journal_detector` |
| `checkpointer.vr` | Checkpoint-Schleife im WAL-Modus. Läuft als Geschwister-Aktor mit Rückstau über die Mailbox-Tiefe |
| `savepoint.vr` | Buchführung für `SAVEPOINT` / `RELEASE` / `ROLLBACK TO` innerhalb des Pagers |
| `snapshot.vr` | Implementierung von `sqlite3_snapshot_get` / `_open`; bindet an `snapshot_get_open_api` |
| `wal_index.vr` | In-Memory-Hash-Abschnitte des `.shm`-WAL-Index, doppelt geführte Header, Leser-Markierungen und begrenztes Backfill-Tracking |
| `wal_page_arena.vr` | Generationsmarkierte `PageSlab`-Arena und `PageHandleMap` für WAL-Seitenpuffer |
| `wal_reader.vr` | Snapshot-begrenzte WAL-Frame-Suche und Prüfsummenprüfung |
| `wal_state.vr` | Zustandsübergänge für WAL-Frame-Anzahl, Salt und Backfill |
| `wal_writer.vr` | Anhängen von WAL-Frames, Commit-Veröffentlichung in `WalIndex`, Reset mit Salt-Rotation sowie Kürzung |
| `wal_pager.vr` | WAL-gestützter Pager, der Read-your-Writes-Pufferung, eingefrorene Leser-Snapshots und `CheckpointMode`-Entleerung in den Basis-Pager vereint |
| `wal_actor_bridge.vr` | `WalPagerActor`-Nachrichtenbrücke (`wal_pager_apply`, `wal_pager_apply_batch`), die `WalPager` unter dem Pager-Aktor-Protokoll bereitstellt |
| `dst_wrapped_pager.vr` | Zeitplangesteuerter Fehlerinjektor `DstWrappedPager` (`FaultDiskFull`, terminales `FaultPowerLoss`) und Hook zum Wiederöffnen nach einem Absturz |
| `vfs_injection.vr` | `VfsInjection`-Fabrik (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) zur Auswahl des zugrunde liegenden VFS beim Öffnen des Pagers |
| `journal/wal.vr` | WAL-Prüfsumme und Wire-Format. Ein 32-Byte-Dateiheader steht vor den Frames, von denen jeder einen 24-Byte-Header und eine Datenseite enthält. |
| `journal/rollback.vr` | Layout des Rollback-Journals — kodiert gemäß `journal_header_api` |
| `mod.vr` | Öffentliche Re-Exporte |

Die Seitenchiffren in `native.encryption.cipher` verwenden einen 32-Byte-Schlüssel.
AES-256-GCM und ChaCha20-Poly1305 kodieren eine 12-Byte-Nonce, die verschlüsselten
Seitenbytes und ein 16-Byte-Authentifizierungs-Tag. Die Entschlüsselung liefert
`CeAuthFailure` bei falschem Schlüssel oder verändertem Tag und `CeMalformedPage`
bei einem Frame, der zu kurz ist, um Nonce und Tag aufzunehmen. Die Verschlüsselung
leitet die Nonce aus der Seitennummer ab. Das erneute Schreiben derselben Seite unter
demselben Schlüssel würde diese Nonce wiederverwenden, daher verlangen diese Konstruktoren
für ein solches Überschreiben einen frischen Schlüssel.

**Seitenzugriff.** `pager_read` gibt einen eigenen `PageFrame` zurück. Verwenden Sie
`page_number()`, `bytes()` und `is_dirty()`, um einen Frame zu inspizieren. Um eine Seite
zu ersetzen, übergeben Sie `PageFrame.new(number, data)` an `pager_write`. Schreibvorgänge
erreichen die Datenbankdatei während `pager_flush` oder `pager_commit`.

**Invarianten.**
- Ein aus einem Lesevorgang zurückgegebener Frame besitzt sein Seitenabbild. Spätere
  Cache-Ersetzungen und Checkpoints bewahren die Bytes in diesem Frame.
- Das WAL-Magic wählt Little-Endian- oder Big-Endian-Eingabewörter für zwei fortlaufende
  32-Bit-Summen. Die Wiederherstellung prüft die ersten 24 Bytes des Dateiheaders, danach
  die ersten acht Bytes jedes Frame-Headers und dessen Seiteninhalt. Ein neu geöffneter
  Schreiber setzt beim letzten verifizierten Commit fort. [SQLite-WAL-Dateiformat](https://www.sqlite.org/fileformat2.html#walformat)
- Die Erkennung von Hot-Journals läuft bei jedem Öffnen vor dem ersten Lesevorgang.

**Kataloge, die das Verhalten festlegen.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — Record-Codec {#l2-record-codec}

**Zuständigkeit.** Kodiert und dekodiert SQLites Zeilen-Record-Format. Liest eine
Bytesequenz und erzeugt eine Liste typisierter Registerwerte; schreibt sie
wieder zurück.

**Module in `core/database/sqlite/native/l2_record/`**

| Datei | Zweck |
|-------|-------|
| `record.vr` | Parser/Builder für den Record-Header; Varint-präfigierte Typcodes gefolgt von rohen Nutzdaten-Bytes |
| `varint.vr` | SQLite-Varint-Codec (1..9 Bytes; High-Bit-Fortsetzung). Roundtrip-getestet gegen C-SQLite-Vektoren in `varint_roundtrip.vr` |
| `affinity.vr` | Klassifikator für Typaffinität (TEXT / NUMERIC / INTEGER / REAL / BLOB); spiegelt Katalog `affinity_matrix_api` |
| `type_coercion.vr` | Affinitätsgesteuerte implizite Konvertierung (TEXT→NUMERIC für Arithmetik; INTEGER→TEXT für Verkettung); 7-Wege-Klassifikator |
| `collation.vr` | `Collation`-Record-Struktur (`CollationKind`, `UserCollationFn`, `CollationRegistry`); liefert BINARY, NOCASE, RTRIM ab Werk |
| `strict.vr` | Durchsetzung der Spaltentypen für STRICT-Tabellen; lehnt Werte ab, die nicht zum deklarierten Typ passen |
| `mod.vr` | Öffentliche Re-Exporte |

**Grenze nach oben.** `SerialType`, `RecordError`, `encode_record_header` und
`decode_record_header` (sowie Varint-, Affinitäts-, Sortierreihenfolgen- und
Strict-Typ-Klassifikatoren) — L3 und L4 speichern und dekodieren Record-Nutzdaten
innerhalb von B-Baum-Zellen.

**Invarianten.**
- Roundtrip: `decode_record_header(encode_record_header(ts))` stellt `ts` für
  jede gültige `List<SerialType>` wieder her (abgedeckt durch die
  L2-Record-Property-Suite).
- Varint erzeugt niemals eine Kodierung länger als 9 Bytes; niemals kürzer als
  das kanonische Minimum.
- Der Strict-Modus lehnt einen Wert genau dann ab, wenn eine Affinitätskonvertierung
  ihn verändert hätte.

**Kataloge, die das Verhalten festlegen.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-Baum {#l3-b-tree}

**Zuständigkeit.** Organisiert Seiten in geordnete, schlüsselbasierte Strukturen.
Besitzt Cursor, die vorwärts / rückwärts scannen oder nach Schlüssel suchen, sowie
den Balance-Algorithmus, der beim Einfügen/Löschen Seiten teilt und zusammenführt.

Ausgewählte Module in `core/database/sqlite/native/l3_btree/`

| Datei | Zweck |
|-------|-------|
| `comparator.vr` | Vergleicht vorzeichenbehaftete 64-Bit-Rowids und findet einen Schlüssel oder dessen Einfügeposition auf einer Seite |
| `btree.vr` | Öffentliche nicht-generische `Btree`-Schnittstelle — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | High-Level-Operationen `btree_seek`, `btree_insert_at_cursor` und `btree_delete_at_cursor` auf materialisierten `PageStore`-Seiten |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (Brücke zum Lesen/Schreiben von Zeilen `op_insert`/`op_delete`/`op_column`/`op_rowid` befindet sich in `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Abstieg von der Wurzel zum Blatt, binäre Zellsuche sowie Vorwärts-/Rückwärtsnavigation im Seitenbaum |
| `page_layout.vr` | Das Seitenformat mit 4 Zellarten: Leaf-Table (0x0D), Interior-Table (0x05), Leaf-Index (0x0A), Interior-Index (0x02) |
| `balance.vr` | Der 3-Strategien-Balancer (Quick / Deeper / Nonroot) gemäß `btree_balance_strategy` |
| `overflow.vr` | Überlaufkette für Zell-Nutzdaten. Min-/Max-Lokal-Schwellenwerte entsprechen der Spezifikationsformel |
| `record_compare.vr` | Record-Komparator für Binary, NOCASE, RTRIM und DESC gemäß der Sortierreihenfolge der SQLite-Speicherklassen |
| `integrity.vr` | Strukturelle Prüfungen auf einer B-Baum-Seite und eine separate Prüfung der Freelist-Kette |
| `mod.vr` | Öffentliche Re-Exporte |

`check_page(page_no, page_bytes, page_start)` meldet die Seitennummer bei einem
abgeschnittenen Header oder Zeigerarray, einem ungültigen Header-Offset oder einem
Zellzeiger außerhalb des deklarierten Inhaltsbereichs. Ein unbekannter Seitentyp behält
sein rohes Byte. Das Zeigerarray liegt in Schlüsselreihenfolge vor, sodass seine
physischen Offsets steigen oder fallen können. `check_tree` prüft die angegebene
Wurzelseite. `check_freelist` folgt der Freelist-Trunk-Kette und vergleicht ihre
Anzahl mit der deklarierten Länge.

**Grenze nach oben.** `BtreeCursor` — eine zustandsbehaftete Position innerhalb eines
B-Baums; für die VDBE außer über die Cursor-Hilfsfunktionen und die L4-Brücke opak.

`binary_search_cells` nimmt die Zellanzahl einer sortierten Seite, einen Zielwert
und einen Callback entgegen, der den Zellschlüssel an einem Index liest. Bei einem
Treffer gibt sie diesen Index mit `Equal` zurück. Bei einem Fehlversuch liefert sie
die erste größere Zelle mit `Greater` oder die Zellanzahl mit `Less`, wenn der Cursor
hinter das Ende gehört. Eine leere Seite liefert Index null mit `Less`.

`materialize_page(bytes, db_header_offset, budget)` liest die Zellen einer
B-Baum-Seite. Konstruieren Sie `budget` mit `compute_local_payload_budget(page_size,
reserved)` unter Verwendung der Datenbankheader-Werte. Verwenden Sie Offset 100 für
Seite eins und 0 für alle anderen Seiten. Der Codec prüft die angegebene Geometrie und
behält reservierte Bytes am Ende jeder physischen Seite bei.

`op_column` liest den ausgewählten Tabellen- oder Index-Record über den Seitenspeicher
des Cursors. Es folgt Überlaufseiten, beachtet reservierte Trailer-Bytes und dekodiert
Text mit der UTF-8-, UTF-16LE- oder UTF-16BE-Kodierung des Datenbankheaders. Ein
gespeichertes SQL-`NULL` bleibt in jeder Spalte null. Verwenden Sie `op_rowid`, um die
vorzeichenbehaftete Zeilenkennung einer Tabellenzelle zu lesen. Fehlende Seiten,
fehlerhafte Records und ungültige Cursorpositionen geben Cursorfehler zurück.

`serialize_page` packt eine materialisierte Seite in ihrer ursprünglichen Seitengröße
neu. Bei einer Zelle mit Überlauf-Nutzdaten enthält die materialisierte Zelle die auf
dieser Seite gespeicherten Bytes sowie den Vier-Byte-Zeiger auf die erste Überlaufseite.
Das Lesen des restlichen Records erfordert das Verfolgen der Überlaufkette. Die Wahl
der lokalen Nutzdatenlänge hängt sowohl vom B-Baum-Seitentyp als auch von der nutzbaren
Seitengröße ab. [SQLite-B-Baum-Seitenformat](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Eine Wurzel behält ihre bestehende Seitennummer, wenn sich ihre Höhe ändert.
`apply_balance_decision` verschiebt den B-Baum-Inhalt beim Wachsen in ein alloziertes
Kind. Stellen Sie den Zielseitenpuffer bereit, wenn die Datenbank reservierten Platz
nutzt. Beim Schrumpfen folgt die Operation dem einzigen Kind der Wurzel. Passt dessen
Inhalt in die Wurzel, enthält das Ergebnis die Ersatzwurzel und die freizugebende
Kind-Seitennummer. Passt er nicht, enthält das Ergebnis keine Seitenänderungen. Die
zurückgegebenen Schreibvorgänge und Freigaben müssen gemeinsam in einer Pager-Transaktion
angewendet werden. Der Datenbankheader auf Seite eins und bestehende Seiten-Trailer
bleiben an ihren physischen Positionen. Eine VFS-Erweiterung, die Prüfsummen oder
authentifizierte Trailer verwaltet, verantwortet alle Änderungen, die diese Trailer erfordern.

Die VDBE-Cursor-Operationen `op_insert` und `op_delete` schreiben die kodierten
Zellen eines materialisierten Blatts. Einfügungen erfordern eine vollständige Zelle in
SQLites On-Page-Format. Vor dem Ersetzen der Seite validiert der Schreiber deren Geometrie,
die Cursorposition und den Platz für das Ergebnis. Seite eins behält ihren Datenbankheader
und jede Seite behält ihren reservierten Trailer. Eine Operation, die einen Split, eine
Geschwisterseite, eine Aktualisierung eines Eltern-Separators oder eine Änderung der
Überlaufkette erfordert, gibt einen Fehler zurück und lässt die gespeicherte Seite intakt.

Das B-Baum-Design weist folgende Invarianten auf:
- Die B-Baum-Tiefe übersteigt niemals `log_minfanout(table_size)`.
- Nach `balance()` haben alle Blattseiten ≥ min-local-Füllstand oder sind die Wurzel.
- Überlaufketten sind azyklisch (geprüft durch `l3_btree/overflow.vr`).
- Die Zellordnung ist total: `key(cell[i]) < key(cell[i+1])` gemäß der Sortierfolge
  der Seite.

**Kataloge, die das Verhalten festlegen.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Zuständigkeit.** Führt die von L5 ausgegebenen Bytecode-Programme aus. Dies ist eine
Register-SSA-virtuelle Maschine; `core/database/sqlite/native/l4_vdbe/opcode.vr`
definiert ihren Befehlssatz.

**Module in `core/database/sqlite/native/l4_vdbe/`**

| Datei | Zweck |
|-------|-------|
| `program.vr` | Der kompilierte `VdbeProgram`-Container — Array von Opcodes, Konstantenpool, Parameterkarte, Cursordeskriptoren |
| `opcode.vr` | Das `Opcode`-Enum. Jede Variante trägt ihr Operandenregister bzw. Sprungziel inline kodiert |
| `register.vr` | Der Werttyp `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | Die anweisungsbezogene Cursortabelle — N Slots, indiziert über `cur_idx`; bildet die Brücke zu L3-Cursorn über `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Seitengestützte VDBE-Cursor-Operationen (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) über den L3-`PageStore` |
| `cursor_btree_dispatch.vr` | Dual-Backend-Cursor-Dispatcher (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`), der `CskBtree` an `PageStore` und `CskEphemeral` an den Zeilenspeicher weiterleitet |
| `interpreter.vr` | Die schrittbasierte Fetch-Decode-Execute-Schleife. `step(&mut VdbeState) → StepResult` liefert `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Peephole-Optimierung auf Bytecode-Ebene; derzeit inaktiv |
| `mod.vr` | Öffentliche Re-Exporte |

`ABS` bewahrt die Speicherklasse von Ganzzahl- und Real-Argumenten. Bei Text und
BLOBs liest es ein Dezimalpräfix und gibt eine Real-Zahl zurück. Ein Argument ohne
numerisches Präfix liefert `0.0`. SQL-NULL ergibt NULL. Der Betrag von
`-9223372036854775808` überschreitet den vorzeichenbehafteten Ganzzahlbereich,
sodass die Anweisung `integer overflow` meldet.

Die skalaren Formen von `min` und `max` geben NULL zurück, wenn irgendein Argument
NULL ist. Sie vergleichen Zahlen, Text und BLOBs in der Speicherklassen-Reihenfolge
von SQLite. Vergleiche zwischen Ganzzahlen und Real-Zahlen behalten alle 64 Ganzzahl-Bits.
Bei gleichwertigen Werten nimmt `min` das letzte Argument und `max` das erste. Beispielsweise
liefert `min(7, 7.0)` eine Real-Zahl und `max(7, 7.0)` eine Ganzzahl.

Die skalaren Funktionen in `builtins.string_fns` bewahren den gesamten vorzeichenbehafteten
64-Bit-Bereich. Für ein Ganzzahlregister mit `-9223372036854775808` gibt `sql_quote` den
Dezimaltext zurück und `length` liefert 20, einschließlich des Minuszeichens. In
`builtins.datetime_fns` stellt `date_fn` das Jahr vor dem Jahr null als `-0001` dar.
Das Format `%Y` in `strftime` zählt das Vorzeichen innerhalb seiner vierstelligen Breite
mit und stellt dieses Jahr als `-001` dar. Sowohl `%s` als auch `unixepoch` ergeben `-1`
für `1969-12-31 23:59:59.750`.

Das eigenständige Modul `ssa.builder` erstellt einen Kontrollflussgraphen aus typisierten
Instruktionen. Wert-ID null ist reserviert, und der erste frische Wert hat die ID eins.
Ein Wert legt seine ID und deklarierte Art über `id()` und `kind()` offen.
`SsaProgram.value_count()` liefert die nächste Wert-ID. Ein Block akzeptiert Phi-Instruktionen
an seinem Eingang, gewöhnliche Instruktionen in seinem Rumpf und einen Terminator, sodass
ein leerer Block eine Instruktion zu `total_instr_count()` beiträgt.

`Cfg.try_get_mut(id)` liefert `None` für einen Block außerhalb des Graphen.
`get(&id)` und `get_mut(&id)` verlangen einen existierenden Block. Das Abschließen
eines Builders prüft jeden Nachfolger und berechnet die Vorgängerlisten. Lesen Sie
diese über `prog.graph().get(&id).predecessor_count()` und `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` liest die aktuellen Terminatoren und
folgt Nachfolgerkanten vom Einstiegspunkt. Ein erreichbarer Block dominiert sich selbst.
`immediate_dominator(&id)` liefert `None` für den Einstiegspunkt, einen unerreichbaren Block
oder eine unbekannte ID. Ein Block erscheint in `frontier_of(&id)`, wenn `id` einen seiner
erreichbaren Vorgänger dominiert und den Block selbst nicht strikt dominiert. Eine Rückwärtskante
kann einen Schleifenkopf in seine eigene Dominanzgrenze (Frontier) setzen. Unerreichbare
Blöcke und unbekannte IDs haben eine leere Frontier und dominieren keine Blöcke.

Der eigenständige SSA-Optimierer `ssa.optimizer.optimize_ssa(&mut prog)` wiederholt
Toter-Code-Eliminierung und Jump-Threading, bis beide Durchläufe null Änderungen melden.
Werte, die von Ergebniszeilen, Callbacks, Verzweigungsbedingungen und Rücksprungadressen
verwendet werden, halten ihre transitiven Definitionen am Leben, einschließlich
schleifengetragener Phi-Eingaben.

Jump-Threading faltet eine Ganzzahlbedingung bei null auf ihren False-Zweig und bei
jedem anderen Wert auf ihren True-Zweig. Eine Null-Bedingung wählt den False-Zweig.
Das Entfernen einer Kante entfernt auch ihre Eingabe aus jedem Phi im Zielblock. Wenn
beide Zweige auf denselben Block zielen, bleibt die gemeinsame Eingabe erhalten. Das
Durchfädeln einer leeren Sprungkette bewahrt den Vorgänger, der den jeweiligen Phi-Wert
liefert.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` weist SSA-Definitionen Register zu und
gibt explizite Ziele für beide Zweige einer Verzweigung aus. Phi-Eingaben werden
gemeinsam kopiert, wenn ihre eingehende Kante durchlaufen wird, einschließlich
Rückwärtskanten, die zwei Werte tauschen. Ein undefinierter Operand oder eine fehlende
Phi-Eingabe bricht die Absenkung (Lowering) ab. Der Konverter lehnt zudem Instruktionen ab,
die er nicht ausführen kann, darunter Cursor-Seitenaustritte, Aggregatoperationen und
Unterprogramm-Rücksprünge.

**Grenze nach oben.** `VdbeState` (Programmzähler + Registerdatei + Cursortabelle)
sowie der Treiber `step()`. L6 ruft `step()` auf und erhält `Row(reg_start, n_cols)`
für jede Ergebniszeile.

**Aufbau von `StepResult`** (gespiegelt im Katalog `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // OP_Halt(0) erreicht
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // Coroutine-Grenze; Aufrufer tritt erneut ein
    | ExecError(code: Int, msg: Text);
```

**Invarianten.**
- Der Interpreter gerät bei einem fehlerhaften Programm niemals in ein Panic —
  ungültige Registerreferenzen / Sprünge außerhalb des gültigen Bereichs liefern
  `ExecError`.
- Ein Halt mit Fehler rollt immer die aktive Transaktion zurück (die Invariante
  lebt im Aktor-Protokoll von L1).

**Kataloge, die das Verhalten festlegen.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — SQL-Frontend {#l5-sql-frontend}

**Zuständigkeit.** Wandelt SQL-Text in ein VDBE-Programm um. Die klassische
Sechs-Phasen-Pipeline: **Lexer → Parser → AST → Resolver → Planner → Codegen**.

**Module in `core/database/sqlite/native/l5_sql/`**

| Datei | Zweck |
|-------|-------|
| `lexer.vr` | Handgeschriebener DFA-Tokenisierer; erzeugt `Token` mit Span; versteht Schlüsselwörter, Bezeichner, numerische Literale, einfach quotierte Strings, doppelt quotierte Bezeichner, Klammern, Parameter (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | Der vollständige AST: `SqlStatement` (23 Varianten: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / usw.), `Expr` (19 Varianten), `JoinClause` |
| `parser/stmt.vr` | Top-Level-Anweisungs-Dispatch |
| `parser/ddl.vr` | CREATE / DROP / ALTER (Tabelle, Index, View, Trigger) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, zusammengesetzt) |
| `parser/expr.vr` | Pratt-Parser für Ausdrücke; die Präzedenztabelle spiegelt `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Token-Cursor mit Lookahead |
| `resolver.vr` | Namensauflösung: Spaltenreferenzen, Tabellenaliase, Schemasuche; erzeugt vollständig aufgelösten AST mit Affinitäten und Spaltentypen |
| `planner.vr` | Kostenbasierter Planer. Wählt Index vs. Scan, Join-Reihenfolge, Materialisierungsstrategie. Spiegelt Kataloge `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Reiner Prädikat-zu-`AccessPlan`-Analysator (`plan_access`, `full_scan_plan`, `RangeOp`), der Rowid-Lookup, Index-Seek, Bereichs-Scan, Covering-Scan oder Vollscan mit rekombinierten Residualprädikaten auswählt |
| `plan_passes.vr` | Eingebaute `PlanNode`-Umschreibungen (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) und Fixpunkt-Pipeline-Runner |
| `cost_annotated.vr` | Kostenannotierte Plan-Wrapper, die Selektivitäts- und Zeilenschätzungen an `PlanNode`-Bäume anheften |
| `codegen.vr` | Der Code-Emitter. Durchläuft den aufgelösten AST und gibt Opcodes mit relozierbaren Sprungzielen aus |
| `compile.vr` | Top-Level-Pipeline-Treiber — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Öffentliche Re-Exporte |

`run_plan_passes(plan, standard_pipeline(), max_iter)` führt die vier eingebauten
Umschreibungen (Rewrites) auf einem eigenen `PlanNode` aus. Es gibt den resultierenden
Plan und einen `PlanPassReport` zurück. Der Bericht zählt abgeschlossene Durchläufe
(`iterations`), einzelne Pass-Aufrufe (`passes_run`) und gemeldete Änderungen
(`total_edits`). Ein Durchlauf mit null Änderungen beendet die Ausführung. Das Limit
beträgt standardmäßig acht Durchläufe, wenn `max_iter` null oder negativ ist.
Beispielsweise werden zwei benachbarte `DISTINCT`-Knoten mit derselben Zeilenbreite zu
einem einzigen. Ein `LIMIT` oberhalb von `DISTINCT` bleibt darüber, sodass erhalten bleibt,
welche Zeilen qualifiziert sind, bevor das Limit greift.

`standard_pipeline()` gibt eine `List<PlanPass>` zurück. Die `PlanPass`-Varianten
benennen jede eingebaute Umschreibung, und `PlanPass.Custom` akzeptiert ein synchrones
`PlanPassFn`. Die beiden Standardimplementierungen von `PlanPassSequence` akzeptieren
eine `List<PlanPass>` oder eine `List<PlanPassFn>`. Jeder Pass konsumiert den
aktuellen `PlanNode` und gibt den nächsten Plan zusammen mit seiner Änderungszahl zurück.

Für eine Funktionsliste geben Sie dem Callback seinen `PlanPassFn`-Typ an, bevor Sie
die Liste konstruieren. Dieser Pass meldet bei jedem Aufruf sieben Änderungen, sodass
das Limit von zwei Durchläufen vierzehn gemeldete Änderungen ergibt.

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

Beim Abgleich von `Expr.ELit(SqlLiteral.LInt(value))` über eine geteilte Referenz
verweist `value` auf die Ganzzahl-Nutzlast. Verwenden Sie `*value`, um sie zu lesen.
Beispielsweise behält ein Plan mit den Zeilen `3` und `8` nach der Eliminierung
redundanter `DISTINCT`-Knoten die `8` in der zweiten Zeile. Auf nativem macOS kann
die direkte Verwendung der Referenz in Arithmetik wie `value + 0` zu einem falschen
Ergebnis führen.

Die `planner_cost`-API akzeptiert Beobachtungen für einzelne Spalten. Erstellen Sie
ein `TableStats` mit `table_stats_default(table_name, row_count)` und rufen Sie dann
`record_column_distribution(column_name, distinct, null_rows)` auf. Beide Anzahlen
müssen nicht-negativ sein. Die Anzahl der NULL-Werte darf bis zur Zeilenanzahl der
Tabelle reichen, und die Anzahl unterschiedlicher Werte bis zur Anzahl der
Nicht-NULL-Zeilen. Ungültige Anzahlen liefern `false` und bewahren die vorherigen
Messwerte. Gleichheitsschätzungen verwenden den Kehrwert einer positiven Anzahl
unterschiedlicher Werte. Eine fehlende oder nullwertige Anzahl unterschiedlicher Werte
verwendet die Standardschätzung 0,1. Geschwistermodule unter `planner_cost`
stellen `AccessMethod`-Kostenschätzer (`cost`: Vollscan, Rowid-Lookup,
Index-Seek, Index-Bereich, Covering-Index), Prädikat-Selektivitätskombinatoren
(`selectivity`: `estimate`, `and_select`, `or_select`, `not_select`,
`estimate_conjunction`), Greedy- und Small-N-Dynamic-Programming-Verfahren für
die Join-Reihenfolge (`join_order`: `greedy`, `dp_choose`) sowie strukturierte
Abfrageplan-Bäume (`explain`: `ExplainBuilder`) bereit. Der SQL-Compiler erstellt derzeit für jede
Kompilierung einen leeren Statistikkatalog.

Für sortierte STAT4-Stichproben gibt `Stat4Histogram.estimate_lt(key)` die erfasste
Anzahl von Zeilen streng unterhalb eines exakten Stichprobenschlüssels zurück. Zwischen
zwei Stichproben verwendet sie die Anzahl der Zeilen kleiner oder gleich der früheren
Stichprobe. `estimate_range(lo, hi)` schließt die untere Grenze ein und die obere Grenze
aus.

Auf einer Rowid-Tabelle kann eine Gleichheitsbedingung auf einem nicht verdeckten
`rowid`, `_rowid_` oder `oid` einen Rowid-Lookup verwenden. Eine einzelne
`INTEGER PRIMARY KEY`-Spalte dient ebenfalls als Alias für die Rowid. SQLite vergleicht
diese Bezeichner unabhängig von der ASCII-Groß-/Kleinschreibung. Wenn ein Index einen
Teil einer `WHERE`-Bedingung abdeckt, behält der Zugriffsplaner die übrigen
SQL-Ausdrücke in Quelltextreihenfolge bei, einschließlich ihrer Operatoren,
qualifizierten Spaltennamen und Unterabfragen.

**Grenze nach oben.** `VdbeProgram` (ein vollständiges VDBE-Programm) sowie
`CompileError` (strukturierte Diagnosen).

**Kataloge, die das Verhalten festlegen.** `numeric_literal_parser_api`,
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

### Constraint-Deskriptoren {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` definiert die Schema-Records
für `CHECK`, `NOT NULL`, `UNIQUE`, `PRIMARY KEY`, `FOREIGN KEY` und generierte
Spalten. Ihre Felder sind öffentlich. Verwenden Sie `constraint_set_new()`, um
mit leeren Constraint-Listen und einem fehlenden Primärschlüssel zu beginnen. Ein
über seinen Konstruktor erstellter `CHECK`-, `NOT NULL`-, `UNIQUE`- oder
`PRIMARY KEY`-Deskriptor beginnt mit `OcAbort`. Setzen Sie sein Feld `on_conflict`,
um eine andere Richtlinie auszuwählen.

Das Modul `constraints.conflict` parst die fünf ASCII-Richtliniennamen unabhängig
von Groß-/Kleinschreibung. Ein unbekannter Name liefert `Maybe.None`. `decision_for`
bildet `ABORT` und `FAIL` auf einen Anweisungsfehler, `IGNORE` auf eine übersprungene
Zeile, `REPLACE` auf eine Ersetzung und `ROLLBACK` auf ein Transaktions-Rollback ab.
Das Geschwistermodul `constraints.enforce` stellt `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` und
`enforce_foreign_key` bereit und gibt `Maybe.None` zurück, wenn die Bedingung
erfüllt ist, oder `Maybe.Some(ViolationDecision)`, weitergeleitet über die
`OnConflict`-Richtlinie des Deskriptors (und `OcAbort` für Fremdschlüssel).

### ALTER-TABLE-Operationen {#alter-table-operations}

`core.database.sqlite.native.alter` trennt Schemavalidierung von der Ausführung.
Erstellen Sie den Validierungs-Snapshot mit `validator.snapshot_new()`, `column_shape`
und `table_shape`. Markieren Sie eine befüllte Tabelle mit `mark_non_empty()`, sodass
die Validierung eine neu hinzugefügte `NOT NULL`-Spalte ohne Standardwert ablehnen kann.

Übergeben Sie eine Operation aus `op` an `engine.engine_new`. Geben Sie bei jedem `step`
den Snapshot und einen SQL-Executor mit. Die Engine setzt Tabellen- und Spaltennamen in
Anführungszeichen und verdoppelt eingebettete Anführungszeichen. Ihr Executor gibt bei
Erfolg `Maybe.None` oder bei Fehlschlag `Maybe.Some(message)` zurück. Eine erfolgreiche
Ausführung liefert ein Schema-Delta. Ein Validierungsfehler überspringt die Ausführung,
und eine terminale Engine ignoriert weitere Schritte. Der Executor bestimmt, welche
SQL-Anweisungen die Datenbank akzeptiert.

Für einen Auswirkungsbericht übergeben Sie ein Delta und eine Liste von
`delta.dependent_object`-Werten an `delta.report_for`. Der Bericht legt die Anzahl
betroffener Objekte offen und erfasst Umschreibungsvorschläge mit `add_hint` und
`rewrite_hint_count`.

### R-Tree-Bereichsabfragen {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` stellt einen eigenständigen räumlichen
In-Memory-Index bereit. Erstellen Sie einen Baum mit `tree.rtree_new(dimensions)`
für ein bis fünf Dimensionen. Fügen Sie eine Zeilen-ID mit einem Quader derselben
Dimension ein. Ein Einfügen mit nicht passender Dimension oder einem leeren Quader
schlägt fehl, bevor sich der Baum ändert.

`search(&box)` liefert Zeilen-IDs, deren Quader die Suchsonde überlappen, einschließlich
Quader, die deren Grenze berühren. Der Index pflegt die Bounding Box jedes Kindes,
wenn Knoten geteilt oder Zeilen gelöscht werden. Eine aus Koordinatenprädikaten
aufgebaute Abfrage liefert Kandidaten. Beispielsweise muss eine Zeile, die bei oder
unter 1 beginnen und bei oder über 10 enden muss, die 1 enthalten. Eine Sonde bei 1
findet Kandidaten, und der Aufrufer prüft beide Endpunkte, bevor er eine Zeile
akzeptiert. Unvereinbare Grenzen an demselben Endpunkt liefern ein leeres Ergebnis.

### Virtuelle FTS5-Tabelle mit invertiertem Index {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` implementiert den Volltextsuch-Stack
für virtuelle Tabellen über sieben Module hinweg:

- **`tokenizer`** — `Fts5VtabTokenizer`-Protokoll und vier eingebaute Tokenizer:
  `simple_tokenizer` (Trennung an ASCII-Interpunktion + Kleinschreibungsfaltung),
  `porter_tokenizer` (Suffix-Stemming), `unicode61_tokenizer` (UTF-8-bewusst mit
  optionaler Entfernung diakritischer Zeichen) und `trigram_tokenizer`
  (überlappende 3-Gramme für Teilstringsuche).
- **`segment`, `index` und `merger`** — unveränderliche sortierte
  `(term → posting_list)`-Segmente (`segment_from_tokens`, `segment_lookup`,
  `segment_merge`), die in `Fts5Index` in Ebenen organisiert sind
  (`add_document`, segmentübergreifendes `lookup`), wobei `compact_step` und
  `compact_to_fixpoint` volle Ebenen heraufstufen, um den Lookup-Fan-out zu
  begrenzen.
- **`query`, `dml` und `functions`** — rekursiv absteigender `MATCH`-Parser und
  Executor (`term`, Phrasen in Anführungszeichen, `AND`, `OR`, `NOT`, `NEAR(N)`)
  mit BM25-Relevanzbewertung (`rank_bm25`, `bm25_for_row`), `highlight`- /
  `snippet`-Ausschnitten sowie `TombstoneSet`-Rückgewinnung über `delete_row`
  und `optimize`.

## L6 — Sitzung {#l6-session}

**Zuständigkeit.** Verbindungsbezogener Zustand — die geöffnete VFS-Datei, das
Pager-Handle, der Schema-Cache, der Transaktionszustand sowie der Cache für
vorbereitete Anweisungen.

**Ausgewählte Dateien in `core/database/sqlite/native/l6_session/`**

| Datei | Zweck |
|-------|-------|
| `connection.vr` | `SqliteNativeConnection`-Aggregat: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + verbindungsbezogene Pragma-Sammlung |
| `statement.vr` | `PreparedStatement` besitzt das kompilierte Programm, den Ausführungszustand und die Parameterbindungen |
| `statement_lifecycle.vr` | Werte binden, durch Zeilen schreiten, deren Spalten inspizieren, eine Anweisung zurücksetzen oder finalisieren |
| `sql_value.vr` | Erstklassige `SqlValue`-Speicherklassenwerte, `ColumnType`-Tags, SQLite-Typumwandlungen und UTF-16-Hilfsfunktionen |
| `sqlite_schema_parser.vr` | Dekodiert fünfspaltige `sqlite_schema`-Zeilen in `TableMeta`- und `IndexMeta`-Katalogeinträge |
| `statement_cache.vr` | Begrenzter LRU-Cache für vorbereitete Anweisungen mit SQL-Text als Schlüssel und Invalidierung über die `SchemaCache`-Generation |
| `schema_cache.vr` | In-Memory-Katalog für Tabellen / Indizes / Trigger / Views; bei DDL neu aufgebaut; Snapshot je Transaktion |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — synchronisiert Cursorpositionen über mehrteilige Transaktionen hinweg |
| `mod.vr` | Öffentliche Re-Exporte |

Jede Verbindung besitzt ihre eigenen Transaktions- und Zeilen-Callbacks. Ein
Commit-Hook kann `CdAbort(reason)` zurückgeben. Die Verbindung führt ein Rollback
durch, ruft ihren Rollback-Hook einmal auf und gibt `IoFailure(reason)` an den
Aufrufer zurück. Eine Verbindung mit einem leeren Commit-Slot führt den Commit durch.

`UpdateHook.on_update(op, db, table, rowid)` übernimmt das Eigentum an den
Datenbank- und Tabellennamen. Die L6-Brücke liefert aufgezeichnete Änderungen aus,
sobald eine abgeschlossene Anweisung ihre Zeilen veröffentlicht. Eine opake
Registrierung in `hooks_api.engine.HooksEngine` speichert ein numerisches
Benutzerdaten-Handle. `install` gibt das vorherige Handle für diese Ereignisart zurück.
Der Dispatcher akzeptiert eine `HookCallbacks`-Registry, die ausführbare
Callback-Objekte enthält.

Jede Verbindung verfügt über eine groß-/kleinschreibungsabhängige Registry für
Erweiterungsdaten. Verwenden Sie `connection.registry_mut().client_data_mut()`, um ein
benanntes `Int64`-Handle mit `sqlite3_set_clientdata(name, handle, destructor)` zu
registrieren. Der Destruktor ist ein optionales `fn(Int64)`. Das Ersetzen eines Handles,
das Löschen seines Namens oder das Verwerfen der Verbindung ruft diesen Destruktor
einmal mit dem freigegebenen Handle auf. Das Übergeben von null löscht den Namen.
`sqlite3_get_clientdata` liefert null für einen fehlenden Namen. Neue Registrierungen
melden Allokationsfehler an den Aufrufer.

`load_schema_from_rows` lädt Tabellen- und View-Einträge aus fünfspaltigen
`sqlite_schema`-Zeilen. Es parst die gespeicherte `CREATE`-Anweisung, prüft den
Objektnamen und die Objektart und verlangt eine positive Wurzelseite für eine Tabelle
und null für eine View. Tabellen behalten ihre geparsten Spalten, Primärschlüssel und
DDL unter dem angegebenen Schemanamen bei. Eine fehlerhafte Anweisung oder ein
inkonsistenter Katalogeintrag erhöht den Parse-Fehlerzähler des Berichts.

Positionsbindungen beginnen bei eins. `step_one` gibt `SoRowReady` zurück, wenn
eine Zeile verfügbar ist. Lesen Sie deren nullbasierte Spalten vor dem nächsten Schritt.
`column_value` liefert außerhalb dieses Zeitfensters oder bei einem ungültigen Index
ein Null-Register zurück. Spaltennamen und deklarierte Typen stehen vor dem ersten
Schritt bereit. Ungültige Metadatenindizes liefern leeren Text.

`reset(&mut stmt, false)` spult die Ausführung zurück und behält gebundene Werte bei.
`reset(&mut stmt, true)` setzt sie auf SQL-NULL zurück. `finalize` gibt den
Ausführungszustand und die Bindungen frei. Weitere Bind-, Reset- und
Finalize-Operationen liefern `LeAlreadyFinalized`, und `step_one` gibt `SoErrored` zurück.

`next_stmt.StmtList` verfolgt aktive Anweisungs-Handles in Registrierungsreihenfolge.
Null ist reserviert. `sqlite3_next_stmt(&list, 0)` gibt das erste Handle zurück, und
die Übergabe des letzten oder eines unbekannten Handles liefert null. Das Finalisieren
eines Handles bewahrt die Reihenfolge der übrigen. `walk_all` besucht jedes aktive
Handle einmal.

`iter.collect_all` übergibt das Anweisungs-Handle an den Zeilen-Callback und liefert
Zähler über `rows_yielded()`, `steps_taken()` und `busy_count()`. Ein Busy-Ergebnis
beendet diesen Sammelversuch. Das Fortschreiten eines terminalen `StmtCursor` gibt
`RawMisuse` zurück, ohne den Host erneut aufzurufen.

`ViewStore.lookup` gibt eine eigene View-Definition zurück. Das Bearbeiten ihrer
Aliase lässt die gespeicherte Definition intakt. `if_not_exists` bewahrt bei einem
Duplikat die erste Definition, und `names()` listet Views in Einfügereihenfolge auf.
`BuildManifest.has_feature` prüft den exakten im Manifest erfassten Feature-Namen.
`core.database.sqlite.native.distribution.features.feature_lookup` akzeptiert ASCII-Groß-/Kleinschreibungsvarianten.

Das Modul `limits` stellt einen Kontingent-Tracker für Aufrufer bereit, die Nutzung
melden. Übergeben Sie eine Dimension, eine Obergrenze und eine Richtlinie an
`policy_config` und registrieren Sie die Konfiguration anschließend mit
`LimitTracker.configure`. Ein Wert gleich der Obergrenze ist zulässig. Oberhalb der
Obergrenze protokolliert und erlaubt eine permissive Richtlinie jede Überschreitung,
eine strikte Richtlinie lehnt sie ab, und eine Soft-Warning-Richtlinie warnt einmal,
bevor sie weitere Überschreitungen in dieser Dimension ablehnt. Eine Neukonfiguration
bewahrt den aktuellen Wert und die Anzahl der Überschreitungen. `reset_running_values`
löscht die laufenden Nutzungssummen. `rearm_soft_warn` setzt die Überschreitungszähler
für Soft-Warning-Dimensionen zurück. Beide Operationen bewahren das
Überschreitungsjournal.

Der Katalog `attach_detach_api` verfolgt Hilfsschemata im Arbeitsspeicher. Übergeben
Sie eine eigene Direktive an `AttachEngine.attach`. Suche mit `get` und Entfernen
mit `detach` verwenden denselben ASCII-groß-/kleinschreibungsunabhängigen Vergleich.
Eine erfolgreiche Suche leiht sich den ursprünglichen Alias, Dateinamen und das
URI-Flag aus. Die Namen `main` und `temp` sind reserviert. Abgelehnte Operationen
bewahren den Katalog und seine Zähler.

Das Modul `hash_api.table` bildet Bezeichnernamen auf `Int64`-Handles ab. Es faltet
die ASCII-Buchstaben A–Z vor jeder Map-Operation in Kleinbuchstaben und bewahrt alle
anderen Zeichen. `find_value` und `remove` liefern `Maybe<Int64>`, sodass eine
gespeicherte null von einem fehlenden Schlüssel unterscheidbar ist. Das Ersetzen eines
Handles lässt den Einfügezähler unverändert. Eine erfolgreiche Entfernung erhöht den
Entfernungszähler einmal.

**Transaktionsmodus.** `TxState` verfolgt `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Übergänge entsprechen der klassischen Semantik von SQLite:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (reserviert Schreibsperre)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (erwirbt Exklusivsperre)
Deferred    ──erster Schreibzugriff────▶ Immediate
Immediate   ──Schemaänderung──▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Kataloge, die das Verhalten festlegen.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — Öffentliche API {#l7-public-api}

**Zuständigkeit.** Die dünne Fassade, die eine Anwendung sieht. Bildet L6-Fehler auf
benutzerfreundliche `DbError`-Werte ab, hält Fähigkeits-Gates
(`CmRead` / `CmWrite` / `CmAdmin`) und stellt ergonomische Abkürzungen für
`execute` / `query_first_row` / `query_all` auf dem Prepare-Step-Finalize-Zyklus bereit.

**Dateien.** `core/database/sqlite/native/l7_api/`.

| Datei | Zweck |
|-------|-------|
| `database.vr` | `Database`-Aggregat; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; die High-Level-Oberfläche |
| `transaction.vr` | Affines `SqliteTransaction`-Handle und `TxKind`. Die bereichsgebundene Operation `Database.with_transaction` und ihre Sitzung befinden sich in `database.vr`. |
| `backup.vr` | Online-Backup — affines `BackupSession`, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook` sowie `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | Typisiertes `pragma_get` / `pragma_set` über `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; geformte Wrapper `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | Inkrementelle BLOB-E/A — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, In-Memory- und dateibasierte Konstruktoren sowie Einschränkung von Fähigkeiten |
| `hook_registry.vr` | Unabhängige Callback-Registry mit mehreren Abonnenten pro Ereignis |
| `capability.vr` | `ReadCap`, `WriteCap` und `AdminCap` |
| `mod.vr` | Öffentliche Re-Exporte |

`hook_handle_registry_new()` erstellt eine unabhängige Registry. Jede Registrierung
gibt ein Handle zurück, das an diese Registry gebunden ist. `is_live` und
`unregister` lehnen Handles einer anderen Registry ab, selbst wenn beide dieselbe
Slot-Nummer für dasselbe Ereignis vergeben haben. Das Entfernen eines Abonnenten
lässt andere Handles gültig. Commit-Callbacks laufen in Registrierungsreihenfolge, und
jedes Veto bricht die kombinierte Entscheidung ab.

`open_memory_readonly()`, `open_memory_readwrite()` und `open_memory_admin()` liefern
typisierte Verbindungen mit Lese-, Schreib- bzw. Administratorzugriff. Die dateibasierten
Entsprechungen sind `open_typed_readonly(path)`, `open_typed_readwrite(path)` und
`open_typed_admin(path)` in `l7_api`. Ein Administrator kann `demote_to_write()` oder
`demote_to_read()` aufrufen. Ein Schreiber kann `demote_to_read()` aufrufen. Jeder
Aufruf konsumiert die Verbindung und bewahrt deren Sitzung mit dem engeren Modus.
Eine geteilte Ausleihe `as_untyped()` stellt denselben Modus für `ensure_writable()`
und `ensure_admin()` bereit. Eine Leseverbindung gibt bei diesen Guards `NotWritable`
und `NotAdmin` zurück. Eine Schreibverbindung passiert den Schreib-Guard und gibt beim
administrativen Guard `NotAdmin` zurück.

**Grenze nach oben.** `Database`, `PreparedStatement`, `SqliteTransaction` (re-exportiert als `Transaction` durch `core.database.sqlite`),
`BackupSession`, `PragmaValue` und `SqliteApiDbError`; die acht Hook-Protokolle
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) befinden sich in
`core.database.sqlite.native.ext.hooks`.

Der Katalog `open_v2.target.parse_target(filename, uri_enabled)` klassifiziert einen
leeren Namen als temporär und den exakten Namen `:memory:` als In-Memory. Bei
aktivierter URI-Behandlung wählt ein kleingeschriebenes Präfix `file:` eine URI aus.
Das zurückgegebene Ziel behält seinen ursprünglichen UTF-8-Text einschließlich
Escape-Sequenzen und Abfrageparametern bei. `filename_api.filename.new_handle(path)`
erstellt konventionelle Sidecar-Namen. Die Zugriffsfunktionen `sqlite3_filename_*` in
`filename_api.engine` geben eigenen Text zurück, der auch nach Verlassen des
Gültigkeitsbereichs des Handles nutzbar bleibt.
[SQLite-URI-Dateinamen](https://www.sqlite.org/uri.html) · [Open-Ziele](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` erkennt die drei SQLite-Zugriffsmodi
`SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE` und
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Andere Kombinationen dieser drei Bits
geben `AmInvalid` zurück. `open_v2.flags.is_valid` lehnt außerdem einander
ausschließende Mutex- oder Cache-Optionen ab. Ein `OpenResult.OrOpened` legt die Felder
`handle` und `target` offen. Ein `OpenResult.OrFailed` legt den erweiterten Code `code`
und `reason` offen. `result_extended_code` liefert null bei Erfolg und den numerischen
erweiterten Code bei Fehlschlag. [SQLite-Öffnungsflags](https://www.sqlite.org/c3ref/open.html)

Die Zugriffsfunktionen `filename_api.engine.sqlite3_uri_boolean` und `sqlite3_uri_int64`
geben bei einem fehlenden Schlüssel den Standardwert des Aufrufers zurück. Die
Ganzzahl-Zugriffsfunktion akzeptiert vorzeichenbehaftete Dezimalwerte bis einschließlich
beider `Int64`-Grenzen sowie hexadezimale Wörter wie `0xffffffffffffffff` (−1).
Ungültige und überlaufende Werte liefern den Standardwert. Die boolesche
Zugriffsfunktion erkennt `yes`, `true`, `on`, `no`, `false` und `off` unabhängig von
der ASCII-Groß-/Kleinschreibung. Beginnt der Text mit einer Ziffer, folgt der Katalog
seinem Kompatibilitätsziel SQLite 3.45.0 und prüft das niedrigste Byte eines
nicht-negativen Ganzzahlpräfixes, das in ein `Int32` passt. Ein überlaufendes
numerisches Präfix liefert false. Beispielsweise ist `22tail` wahr und `256` falsch.
Der eigenständige `uri_param_decode_api.decoder` verwendet dieselben Konvertierungen.
[SQLite-URI-Parameterwerte](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` bildet Schemanamen auf opake, vom
Aufrufer bereitgestellte Dateiadressen ab. Eine doppelte Registrierung bewahrt die
ursprüngliche Adresse. Ein Lookup gibt ein eigenes Handle zurück, dessen `file_ptr()`
für ein unbekanntes Schema oder eine registrierte Null-Adresse null ist. Das Entfernen
einer Registrierung lässt zuvor zurückgegebene Handle-Werte intakt. Das VFS steuert
die Lebensdauer des zugrunde liegenden Dateiobjekts. [Dateiobjekt-Registry](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

Der Katalog `schema_version_api.engine.VersionEngine` modelliert das Schema-Cookie,
die Benutzerversion und die Anwendungs-ID als vorzeichenbehaftete 32-Bit-Header-Wörter.
`bump_schema_version()` zählt eine schreibbare Schemaänderung in `ddl_commits()`.
Das Cookie läuft von 2147483647 auf −2147483648 über. Eine schreibgeschützte Engine
bewahrt alle drei Wörter und liefert bei beiden Settern `SoReadOnly`. Im schreibbaren
Modus speichert eine außerhalb des Bereichs liegende Ganzzahl, die an `set_user_version`
oder `set_application_id` übergeben wird, null, entsprechend SQLites dezimaler
PRAGMA-Zuweisung.
[SQLite-Datenbankheader](https://www.sqlite.org/fileformat2.html#the_database_header)

Die eigenständigen Module `bind_blob_v2.engine` und `bind_text_v2.engine` verfolgen die
an jedem einsbasierten Parameter-Slot registrierte Spezifikation. In beiden Engines
gibt `bound_size(index)` für einen gebundenen Wert der Länge null `Some(0)` und für
einen leeren oder außerhalb des Bereichs liegenden Slot `None` zurück. Bei Text fordert
eine registrierte Länge von `-1` eine NUL-Terminierung an. Erneutes Binden ersetzt
diesen Slot, und `clear(index)` leert genau diesen Slot. Eine abgelehnte Bindung erhöht
`rejection_count()` und bewahrt die vorherige Bindung.

Das eigenständige `bind_zeroblob.engine` speichert die Größe jedes mit Nullen gefüllten
BLOBs unter seinem einsbasierten Parameterindex. `bound_size(index)` liefert `Some(0)`
für ein leeres BLOB und `None` nach dem Leeren dieses Parameters. Eine negative
vorzeichenbehaftete 32-Bit-Größe bindet ein leeres BLOB. Bei einer 64-Bit-Größe prüft
`bind_with_budget` das aktuelle Längenlimit der Verbindung, bevor die Bindung ersetzt
wird. Eine zu große Anfrage gibt `SQLITE_TOOBIG` zurück und bewahrt den vorherigen Wert.

Die eigenständige Warteschlange in `core.database.sqlite.native.unlock_notify` verfolgt,
welche Verbindungen auf welchen Blocker warten. Registrieren Sie eine Anfrage mit
`UnlockNotifyEngine.sqlite3_unlock_notify`. Sie gibt bei Erfolg null und sechs
(`SQLITE_LOCKED`) zurück, wenn die Anfrage einen Wartezyklus erzeugen würde. Der Aufruf
von `cancel_request(blocked)` entfernt die Registrierung dieser Verbindung.
`blocker_released` entfernt alle Registrierungen für diesen Blocker und gibt deren
Anzahl zurück. Registrierungen für andere Blocker bleiben in der Warteschlange.

Unter macOS kann nativer Code nach dem Setzen der Subtype- und Bind-Flags auf einem
Ganzzahlwert ein falsches `sqlite3_value_int64` zurückgeben. Eine Abfolge von
Schema-Namen-, Dateinamen- und Schreibschutzabfragen auf einem eigenständigen `DbHandle`
kann das native Programm ebenfalls beenden. Der Interpreter gibt die Ganzzahl-Nutzlast
zurück und schließt diese Schemaabfragen ab.

Der eigenständige Verbindungszähler in `core.database.sqlite.native.changes.counter`
zeichnet abgeschlossene Schreibvorgänge mit `record_statement(direct_rows)` auf.
Verwenden Sie `record_statement_with_auxiliary(direct_rows, auxiliary_rows)`, um
Trigger- und Fremdschlüssel-Schreibvorgänge in die Gesamtzahl einzubeziehen. Ein
Lesevorgang lässt den Zähler der letzten abgeschlossenen Anweisung unverändert. Eine
nachfolgende Aktualisierung, die null Zeilen betrifft, setzt ihn auf null. Verwenden Sie
`sqlite3_changes64` und `sqlite3_total_changes64` aus dem Geschwistermodul `engine`
für Anzahlen oberhalb des vorzeichenbehafteten 32-Bit-Bereichs. `snapshot_of` erfasst
den Anweisungszähler, die Gesamtzahl und die letzte eingefügte Rowid gemeinsam.
[SQLite-Anweisungszähler](https://www.sqlite.org/c3ref/changes.html)
und [Verbindungssummen](https://www.sqlite.org/c3ref/total_changes.html).

Die eigenständigen Sammler in `core.database.sqlite.native.status` nehmen Ereignisse
und Messwerte ihres Aufrufers entgegen. `ProcessStatus.note_allocation` nimmt die
angeforderte Größe und die vom Allokator berechnete Größe entgegen. Das Freigeben
dieser Allokation verringert sowohl die verwendeten Bytes als auch die ausstehende
Anzahl. Das Lesen und Zurücksetzen eines Prozesszählers liefert seinen alten
Spitzenwert und startet das nächste Intervall beim aktuellen Wert. Spitzenwerte für
Allokationsanfragen und Parsertiefe starten ihr nächstes Intervall bei null.
[SQLite-Prozesszähler](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

Das Allokationsmodell in `core.database.sqlite.native.free_api` liefert opake Handles.
`FreeEngine.sqlite3_msize` liest die angeforderte Größe eines Handles.
`FreeEngine.snapshot()` liefert ausstehende Bytes, erfolgreiche Allokationen, Freigaben
und Größenänderungen in dieser Reihenfolge. Eine Größenänderung, die das konfigurierte
harte Limit überschreitet, bewahrt das ursprüngliche Handle und dessen Buchführung.

Das verbindungsbezogene Modell in `core.database.sqlite.native.db_release_memory_api`
zählt sowohl belegte Lookaside-Slots als auch freigebbare Seitencache-Bytes.
`DbReleaseEngine.sqlite3_db_release_memory()` leert beide. Lesen Sie die kumulative
Bytezahl mit `released_bytes()`. Ein zweites Leeren lässt die Zahl unverändert, bis
mehr Speicher verfügbar wird.

Das Verifikationsmodell `cksm_file` zeichnet das Ergebnis einer Seitenprüfung auf.
`CksmEngine.verification_status()` leiht den neuesten Status aus. Übergeben Sie ihn an
`status.is_ok` oder `status.corrupt_count`, um das Ergebnis zu prüfen. Ein Bericht mit
beschädigten Seiten gibt `SQLITE_CORRUPT` (11) zurück und erfasst diese Seiten.

Die eigenständige `deserialize`-Engine lehnt ein leeres Abbild oder eine nicht-positive
Seitengröße ab. Bei einem nicht-leeren Abbild mit positiver Seitengröße hat das
Schreibschutz-Flag Vorrang vor dem Größenänderungs-Flag.

Die Heap-Richtlinie in `core.database.sqlite.native.soft_heap` verfolgt ausstehende
Bytes einmal. Ein weicher Schwellenwert löst einen Rückgewinnungs-Callback aus. Die
Allokation kann dennoch gelingen, wenn der Callback nichts freigibt. Ein harter
Schwellenwert verweigert eine Allokation, die ihn nach der Rückgewinnung überschreiten
würde. Bei Verweigerung sinkt der ausstehende Verbrauch um die tatsächlich
zurückgewonnenen Bytes.

In `memory_stats.engine` gibt `sqlite3_memory_highwater(&mut counter, true)` den
vorherigen Spitzenwert zurück und setzt ihn auf den aktuellen Verbrauch zurück. Ein
negatives Argument an einen der beiden Heap-Limit-Setter liest das aktuelle Limit.
[SQLite-Heap-Limits](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
und [Allokator-Statistiken](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` verfolgt ein vom Aufrufer
bereitgestelltes Byte-Budget. Erstellen Sie eine `ReleaseEngine` mit
`engine.new_engine()` und setzen Sie die verfügbaren Bytes mit `set_reclaimable`.
Ein negatives Budget wird null. `request.from_int` erzeugt eine Anfrage und behandelt
nicht-positive Werte als null. `sqlite3_release_memory(&request)` gibt das Minimum aus
angeforderter und verfügbarer Bytezahl zurück und zieht diesen Betrag vom Budget ab.
`released_bytes()` meldet die kumulativ freigegebenen Bytes. `call_count()` schließt
Anfragen ein, die null Bytes freigeben.

Bei 50 verfügbaren Bytes gibt eine Null-Anfrage null Bytes frei. Eine anschließende
20-Byte-Anfrage gibt 20 Bytes frei und lässt 30 verfügbar.

`DbStatus.read` gibt ein Paar zurück. Lookaside-Allokationstreffer und die beiden Gründe
für Fehlschläge erscheinen in seiner zweiten Komponente. Pager-Cache-Treffer,
Fehlschläge und Schreibvorgänge erscheinen in seiner ersten Komponente. `read_and_reset`
löscht den ausgewählten Ereigniszähler und gibt dessen vorherigen Wert zurück. Eine
Speichermessung meldet weiterhin die aktuelle Bytezahl. Für die acht Ereignis-Selektoren
in `StmtStatus` geben beide Methoden einen einzelnen Zähler zurück. Das Zurücksetzen
des Sortierzählers lässt den Durchlaufzähler intakt.
[SQLite-Verbindungszähler](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
und [Zähler vorbereiteter Anweisungen](https://www.sqlite.org/c3ref/stmt_status.html).

Der In-Memory-Recorder in `core.database.sqlite.native.session.recorder` gibt ein
`ChangeSet` aus `take_changeset()` zurück und startet eine frische Menge. `entries()`
leiht die aufgezeichneten Ereignisse der Reihe nach aus. Jedes `Change` legt seine
Operation, seinen Tabellennamen, seinen Primärschlüssel sowie die alten und neuen
Spaltenwerte offen. `iter()` gibt eine unabhängig besessene Liste von Ereignissen zurück.

Übergeben Sie einen veränderlichen Konfliktlöser an `session.apply.apply`, um ein
Changeset zu verarbeiten. Die Speicher-Callbacks und der Konfliktlöser leihen jedes
Ereignis in Aufzeichnungsreihenfolge aus. Ein zustandsbehafteter Konfliktlöser kann den
Tabellennamen oder einen eigenen Snapshot aufbewahren und ihn inspizieren, nachdem das
Changeset den Gültigkeitsbereich verlassen hat. Der Bericht zählt angewandte,
übersprungene und ersetzte Ereignisse. Jede Entscheidung protokolliert, was mit diesem
Ereignis geschah, einschließlich Auslassung. Ein Abbruch stoppt vor dem nächsten Ereignis.

Der Replikationsproduzent führt für jedes registrierte Replikat eine eigene Outbox.
Das Bestätigen einer eingereihten Position entfernt deren Präfix aus dieser Outbox.
Eine zukünftige Position wird abgelehnt. Das Leeren eines Replikats lässt die anderen
für ihre jeweiligen Konsumenten verfügbar. Der Konsument zeichnet Position und Epoche
auf, nachdem der übergebene Seitenapplikator erfolgreich war, sodass ein
fehlgeschlagener Schreibvorgang wiederholt werden kann. Geschwistermodule der
Replikation definieren `ReplicationRole`-Beförderungsübergänge
(`Primary ↔ Standby`, `Replica → Primary`, `Standby → Primary | Replica`, wobei
`Witness` gesperrt ist), Handshake-Validierung (`protocol.validate_hello`) sowie
Schweregradverfolgung für Frame- und Zeit-Lag (`lag.LagTracker`).

`patch.from_changeset` der Sitzung projiziert aktualisierte Spalten in Patch-Zellen.
Eine Zelle mit `None` bewahrt den gespeicherten Wert. Eine Zelle mit
`Some(Register.RNull)` schreibt SQL-NULL. In `session.combinator` kehrt `invert` die
Ereignisreihenfolge um und vertauscht die alten und neuen Zeilenwerte, während
`concat`, `strip_table` und `filter` Changesets im Speicher zusammensetzen, beschneiden
und per Prädikat filtern.

Benutzerdefinierte SQL-Funktionen und ladbare Cog-Erweiterungen liegen unter
`core.database.sqlite.native.ext`: `fn_flags` liefert `flags_default`,
`flags_pure` (deterministisch + unbedenklich) und `flags_random` (nur direkt);
`scalar` definiert `ScalarFn` und `ClosureScalar`; `aggregate` definiert
`AggregateFn` mit zugehörigem `type State` (`CountAll`, `SumInt`, `MaxInt`,
`Concat`); `window` definiert frame-bewusstes `WindowFn` (`RowNumber` und
gleitendes `WSum` mit Unterstützung für `step_forward` und `step_back`); und
`loadable.LoadGate` schützt Einstiegspunkte von Verum-Cog-Erweiterungen hinter
einem expliziten Opt-in-Schalter.

Eingebaute SQL-Funktionen liegen neben L4/L5 unter
`core.database.sqlite.native.builtins`: `registry` ist die einzige
Wire-Code-Autorität (`ScalarKind`, `kind_code`/`kind_from_code`,
`kind_from_name`, `Arity`, `AggregateKind`), und `dispatch.eval_scalar` leitet
VDBE-`ScalarFn`-Opcodes über qualifizierte Aufrufe in `string_fns`,
`numeric_fns`, `math_fns`, `meta_fns` und `datetime_fns` neben `aggregate_fns`,
`window_fns` sowie `json_fns`/`json_path` weiter. Build-Zeit-Feature-Toggles
und Versionsmetadaten liegen unter `distribution/{version, features, manifest}`
(mit standardmäßig deaktiviertem `ENABLE_LOAD_EXTENSION`), während eingebaute
virtuelle Tabellen (`vtabs/{protocol, index_info, registry, generate_series, csv,
dbstat, json_each, pragma_table, rtree}`) das synchrone Cursor-Protokoll auf
Basis von `Register` implementieren.

Anwendungen können Messwerte auch in einer `MetricRegistry` aus
`core.database.sqlite.native.observability.registry` aufzeichnen (mit `MetricObsCounter`,
`MetricObsGauge` und `MetricObsHistogram` mit Latenz-Buckets aus `metric`). Das
Geschwistermodul `exporter` stellt `prometheus()` (Prometheus-Text-Expositionsformat),
`json_lines()` (ein JSON-Objekt pro Metrik unter Beibehaltung von Anführungszeichen,
Backslashes, Steuerzeichen und Unicode) sowie `otlp()` / `otlp_export` (strukturierte
`OtlpDataPoint`-Records) bereit. Für die Span-Korrelation stellt `observability.span`
`TraceCtx`, `TracingSpan` und `BufferingSink` bereit.

### Trigger, Online-Backup und deterministische Simulation {#triggers-backup-dst}

Drei weitere Subsysteme modellieren Laufzeit-Lebenszyklusrichtlinien neben dem
zentralen L0–L7-Stack:

- **Trigger (`core.database.sqlite.native.triggers`)** — `spec` modelliert
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) und `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) zusammen mit den Prädikaten
  `has_old_row` / `has_new_row`; `store.TriggerStore` indiziert und entfernt
  Trigger je Tabelle unabhängig von der Groß-/Kleinschreibung; und `fire` setzt
  `RowBinding`-OLD/NEW-Nachschlageregeln, die Konfliktsemantik von
  `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` sowie Rekursionstiefengrenzen
  (`check_fire`) durch.
- **Online-Backup (`core.database.sqlite.native.backup`)** — `state.BackupEngineHandle`
  verfolgt die Seitenkopier-Übergänge `BpInitialised → BpStreaming → BpDone | BpFailed`
  mit `record_reread()`-Rollback, wenn nebenläufige Schreibvorgänge bereits
  kopierte Seiten als schmutzig markieren; `policy` liefert die
  Drosselungsstrategien `UnlimitedThrottle`, `BoundedPagesThrottle` und
  `AdaptiveThrottle`; und `progress.ProgressTracker` erzeugt Durchsatz-/ETA-Snapshots
  sowie einzeilige `render`-Zusammenfassungen.
- **Deterministische Simulation (`core.database.sqlite.native.dst`)** — `seed.DstSeed`
  (SplitMix64-initialisiertes xoshiro256**), `op.DbOp` / `DstOpStream`,
  `fault.FaultSchedule` (binär durchsuchte Fehlerstellen mit `FaultPowerLoss`-Vorrang),
  `generator.DstGenerator`, Dauerhaftigkeits-/Atomizitäts-`oracle.Oracle`
  (`oracle_replay`), `harness.DstHarness` (Berechnung des Dauerhaftigkeitsschnitts
  und Absturz-Kürzung) sowie `bridge.drive` (`op_to_sql` und speicheragnostischer
  Replay-Treiber). Bis VFS-Fehlerinjektion auf Pager-Ebene und dateigebundenes
  Power-Cycling fertiggestellt sind, arbeitet `dst.bridge` im
  Ausführungs-Replay-Modus statt in einer vollständigen
  On-Disk-Absturzwiederherstellungsverifikation.

### Views, Statistiken, Integrität, Vacuum und differenzielles Orakel {#maintenance-and-differential-subsystems}

Fünf weitere, rein in Verum implementierte Subsysteme unterstützen Schema-Views,
Abfrageplaner-Statistiken, Datenbankwartung und engineübergreifendes Testen:

- **Views (`core.database.sqlite.native.views`)** — `spec.ViewDef` hält
  View-SQL, temporären/Schema-Geltungsbereich und optionale Spaltenalias-Stelligkeit
  fest; `store.ViewStore` bietet verbindungsbezogene Registrierung mit
  Duplikatablehnung (`VseDuplicateName`) oder `IF NOT EXISTS`-Idempotenz,
  Lookup, Namensauflistung und Drop-Semantik.
- **Planerstatistiken (`core.database.sqlite.native.statistics`)** — `stat1`
  modelliert `sqlite_stat1`-Präfix-Duplikattabellen (`Stat1Row.distinct_keys`,
  `is_unique_prefix`, `Stat1Table`-Lookup); `histogram` implementiert kumulative
  `sqlite_stat4`-Stichprobenhistogramme (`Stat4Histogram.estimate_eq`/`estimate_lt`/
  `estimate_range`); `analyze.AnalyzeEngine` steuert den tabellenbezogenen
  Zustandsautomaten `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`;
  und `selectivity` wandelt `PredicateShape`-Prädikate in auf `[0.0, 1.0]`
  begrenzte Verhältnisse mit `combine_and`/`combine_or` um.
- **Integritätsprüfung (`core.database.sqlite.native.integrity`)** — `error`
  definiert eine `IntegrityError`-Taxonomie mit 15 Varianten in fünf
  `ErrorClass`-Kategorien (`EcStructural`, `EcBtree`, `EcRecord`, `EcForeignKey`,
  `EcIndex`); `mode` filtert Fehler nach `CheckMode` (`integrity_check`,
  `quick_check`, `foreign_key_check`, `cell_size_check`); `report.IntegrityReport`
  zählt besuchte Seiten, Zeilen, verstrichene Zeit sowie klassenbezogene Treffer;
  und `engine.IntegrityEngine` führt für `CmIntegrity` die vollständige
  sechsphasige Sequenz oder für `CmQuick` und `CmCellSize` den verkürzten
  Seiten-/B-Baum-Durchlauf aus.
- **Vacuum und Freelist-Kürzung (`core.database.sqlite.native.vacuum`)** —
  `mode` kodiert `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) sowie die
  `mode_permits`-Berechtigung über `VacuumOp`-Aktionen; `incremental.IncrementalSession`
  entleert Freelist-Seiten in SQLite-LIFO-Reihenfolge bis zu einem begrenzten
  Kontingent; `relocator.Relocator` verwaltet idempotente `(src → dst)`-Seitenzuordnungen
  und Datensätze verworfener Seiten zum Umschreiben von Elternzeigern; und
  `engine.Engine` steuert vollständiges VACUUM über
  `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Differenzielles Orakel (`core.database.sqlite.native.differential`)** —
  `case` und `result` definieren `DifferentialCase`-Setup-Aktionen,
  `CaseMode`-Strengheitsmodi und `RunResult`-Zeilen-/Nebeneffekt-Snapshots;
  `compare` stellt Loom- und Referenz-C-SQLite-Beobachtungen über `CmExactRows`,
  `CmRowsetEquivalent`, `CmErrorClass` und `CmSideEffect` einander gegenüber;
  und `oracle.DifferentialOracle` zeichnet `CaseReport`-Ergebnisse auf, verfolgt
  `first_mismatch()` und formatiert einzeilige CI-Zusammenfassungen.

### Autorisierung, Binding, Export, Limits, SQL-Rendering und Transaktionen {#operational-and-wire-subsystems}

Zehn operative Subsysteme übernehmen Statement-Binding, Kompilierzeit-Autorisierung,
URI- und Kodierungs-Parsing, Datums-/Zeitarithmetik, EXPLAIN-Rendering,
Ressourcenkontingente, SQL-Expansion/-Normalisierung, Dump/Restore sowie
schemabezogene Transaktionen:

- **Autorisierer (`core.database.sqlite.native.auth`)** — `action` formatiert
  und klassifiziert alle 21 `AuthAction`-Varianten
  (`is_dml`/`is_ddl`/`is_meta`/`is_read`); `decision` setzt SQLites
  Vorrangregel `Deny > Ignore > Allow` durch; und `dispatch` liefert
  `Authorizer` mit den eingebauten Hooks `AllowAll` und `AuthReadOnly`.
- **Parameter-Binding (`core.database.sqlite.native.bind`)** — `error` bildet
  fünf `BindError`-Varianten auf SQLite-Statuscodes (`25`/`21`/`18`/`5`) ab;
  `param` modelliert `TypedParam` einschließlich verzögertem `TpZeroBlob(n)`;
  `index.ParamIndex` dedupliziert anonyme (`?`), nummerierte (`?N`) und
  benannte (`:x`/`$x`/`@x`) Slots; und `bindset.BindSet` setzt 1-basierte
  Grenzen, Busy-Statement-Guards, Nutzlastlimits sowie SQLites Semantik für
  `reset` gegenüber `clear` durch.
- **Dump und Restore (`core.database.sqlite.native.export`)** — `value` rendert
  SQL-Literale und überführt L6-`SqlValue` über `from_sql_value`; `schema_dump`
  gibt abhängigkeitsgeordnetes DDL (`TABLE → INDEX → VIEW → TRIGGER`) aus und
  filtert standardmäßig interne `sqlite_*`-Tabellen heraus; `data_dump` erzeugt
  `DfInsert`, RFC-4180-konformes `DfCsv` und maskiertes `DfJsonl`; und
  `restore.RestoreEngine` trennt Anweisungen über Anführungszeichen und
  Kommentare hinweg für striktes oder tolerantes Replay.
- **URI-Dateinamen und Textkodierung (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` dekodiert Prozent-Kodierungen in `file:`-URIs
  und führt erkannte Schlüssel (`vfs`, `mode`, `cache`, `psow`, `nolock`,
  `immutable`) in `UriParams` zusammen; `text_encoding/{kind, bom, detect_encoding}`
  erkennt UTF-8-/UTF-16LE-/UTF-16BE-BOMs und fällt ohne BOM auf
  Nullbyte-Heuristiken zurück.
- **Datum/Zeit, EXPLAIN, Kontingente, SQL-Rendering und Transaktionen
  (`datetime`, `explain`, `limits`, `sql_render`, `txn`)** — `datetime` bietet
  millisekundengenaues `DatetimeInstant`, julianische Tagesumrechnungen,
  ISO-8601-Parsing mit Zeitzonen-Offsets, 14 Modifikatoren und `strftime`;
  `explain` formatiert VDBE-Opcode-Tabellen und eingerückte Abfrageplan-Bäume;
  `limits.LimitTracker` setzt sieben `LimitDimension`-Obergrenzen unter den
  Richtlinien `Permissive`/`SoftWarn`/`Strict` mit einem `BreachJournal` durch;
  `sql_render` implementiert Literal-Rendering, Platzhalter-Expansion und
  Plan-Cache-Normalisierung; und `txn.TxnEngine` verfolgt schemabezogene
  `TxNone`-/`TxRead`-/`TxWrite`-Zustände sowie `autocommit` auf oberster Ebene.

### Nebenläufigkeit, Sperren, Protokollierung, Profiling, Schattentabellen und Status {#concurrency-logging-and-introspection-subsystems}

Neun weitere Laufzeit-Subsysteme modellieren den Zeilenzugriff, Journal- und
Sperrprotokolle, Nebenläufigkeitsprimitive, Schattenkataloge sowie Telemetrie:

- **Spaltenzugriff, SQL-Vollständigkeit und Protokollierung (`column`,
  `complete`, `log`)** — `column/{spec, value, coerce, row}` modelliert
  `ColumnSpecList`, die fünf Speicherklassen von SQLite, Best-Effort-Koerzionen
  `to_int64`/`to_double`/`to_text`/`to_blob` sowie `ResultRow`;
  `complete/{state, scanner, engine}` implementiert `sqlite3_complete_bytes`
  über Anführungszeichen, Kommentare und `CREATE TRIGGER ... BEGIN ... END;`-Verschachtelungen
  hinweg; und `log/{level, record, sink, engine}` leitet `sqlite3_log`-Hinweise,
  -Warnungen und -Fehler durch schwellenwertgefilterte, begrenzte Ringpuffer.
- **Journal-Modi und Byte-Range-Lockfile-Protokoll (`journal_mode`,
  `lockfile`)** — `journal_mode/{mode, semantics, transition}` klassifiziert
  alle sechs SQLite-Journal-Modi (`delete`, `truncate`, `persist`, `memory`,
  `wal`, `off`) und leitet `TransitionPlan`-Schritte mit Exklusivsperre für den
  WAL-Ein- und -Austritt ab; `lockfile/{region, state, transition}` definiert
  SQLites 1-GiB-Byte-Range-Lock-Offsets (`PENDING_BYTE`, `RESERVED_BYTE`,
  `SHARED_FIRST`), den fünfstufigen Sperrrangverband sowie gültige
  VFS-Byte-Range-Übergangspläne.
- **Nebenläufigkeitskontrolle (`core.database.sqlite.native.concurrency`)** —
  `busy` implementiert `BusyPolicy` (`NoRetry`, `ConstantRetry`,
  `ExponentialRetry`); `deadlock.WaitForGraph` erkennt Wartezyklen iterativ für
  DST-Läufe; `pool.DbConnectionPool` verwaltet LIFO-Leases mit
  ABA-Sequenzzählern; `snapshot.SnapshotTable` verfolgt WAL-Wasserstände und
  Schema-Cookie-Kompatibilität; und `thread_safety` kennzeichnet Verbindungen
  als `SingleThread`, `MultiThread` oder `Serialized`.
- **Profiler, Schattenkataloge und Statuszähler (`profiler`, `shadow_tables`,
  `status`)** — `profiler/{nodestat, opstat, session, report}` erfasst Latenzen
  pro Planknoten und pro Opcode für `EXPLAIN ANALYZE`-Berichte;
  `shadow_tables/{autoindex, master, sequence, temp}` spiegelt `sqlite_master`,
  `sqlite_temp_master`, `sqlite_sequence` sowie die Generierung von
  `sqlite_autoindex_<table>_<n>` wider; und
  `status/{kind, counter, database, process, stmt}` implementiert SQLites
  Prozess-, Verbindungs- und Anweisungs-APIs für Höchststands-Statuszähler.

### Konfiguration, räumliche Indizierung, inkrementelle E/A, Wiederherstellung und WAL-Index {#spatial-blob-recovery-and-config-subsystems}

Neun weitere Subsysteme modellieren Introspektions-Virtual-Tables, räumliche
Indizierung, Konfigurations-Gates, inkrementelle BLOB-E/A, das Laden von
Erweiterungen, Massenwiederherstellung sowie die Verwaltung des
Shared-Memory-WAL-Index:

- **Schema-Introspektion und Hilfsfunktionen für virtuelle Tabellen (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}`
  modelliert seitenbezogene Füllgrade und Overhead (`DbStatTable`),
  `pragma_table_info`, `pragma_index_list`/`pragma_index_info`,
  zusammengesetzte Fremdschlüsselgruppen aus `pragma_foreign_key_list` sowie
  streamende `generate_series`-Cursor mit Zeilenzahlschätzung;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` liefert
  `DistinctHint`, `sqlite3_vtab_in_first`/`_in_next`-Iteratoren,
  `NoChangeSignal`, `OnConflictAction` sowie exakte/variadische skalare
  `OverloadRegistry`-Deklarationen.
- **Eigenständige R-Tree-Geometrie und Engine-Konfiguration (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` bietet N-dimensionale
  `BoundingBox`-Prädikate, überdeckende MBBs für Blatt-/innere `RNode`-Knoten,
  Guttman-`quadratic_split`, In-Memory-`RTree`-Einfügen/-Suchen/-Löschen sowie
  Bereichsabfragen (`QmIntersect`/`QmCovers`/`QmContainedIn`);
  `config/{global_op, db_op, value, engine}` kodiert `SQLITE_CONFIG_*`- und
  `SQLITE_DBCONFIG_*`-Opcodes, typisierte `ConfigValue`-Koerzionen sowie
  Pre-Init-/Running-/Shutdown-Phasen-Gates in `ConfigEngine`.
- **Inkrementelle BLOBs und Laden von Erweiterungen (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` verwaltet `ro`-/`rw`-Handles,
  `(offset, length)`-Grenzenprüfungen, `reopen` sowie SQLite-Fehlerabbildung;
  `load_extension/{entry_point, policy, request, engine}` leitet
  Standard-`sqlite3_<stem>_init`-Symbole ab, trennt C-Ebenen- und
  SQL-Ebenen-Schalter in `LoadExtPolicy`, verwaltet `AutoExtensionRegistry`
  und prüft Anfragen über `LoadEngine`.
- **RBU, Datenbankwiederherstellung und WAL-Index-Zustand (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` verfolgt Resumable-Bulk-Update-Phasen
  (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) sowie monotone
  `BpProgress`-Zähler; `recover/{config, stats, outcome, handle}` modelliert
  `SQLITE_RECOVER_*`-Optionen, `RecoveryStats` und URI-/SQL-Callback-Wiederherstellungs-Handles;
  und `wal_index/{header, hash, reader, state}` implementiert die
  48-Byte-Doppelkopie-Serialisierung von `WalIndexHeader`,
  `HashGroup`-Seite-zu-Frame-Tabellen mit 8192 Slots, Fünf-Slot-`ReaderMarks`
  für Checkpoint-Niedrigwasserstände sowie die Mehr-Gruppen-Rückwärtssuche in
  `WalIndexState`.

### C-API-Lebenszyklus, Fehler-/Ergebniskataloge, Fensterrahmen und Fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Elf weitere Subsysteme legen SQLite-C-API-Lebenszyklusregeln,
Wire-Format-Kataloge, Fensterrahmen-Semantik und Fuzzing-Harnesses fest:

- **Fehler, Zeilenänderungen und Busy-/Close-Lebenszyklus (`errors`, `changes`,
  `busy_timeout`, `close_api`)** — `errors/{code, message, engine}` modelliert
  primäre und erweiterte 32-Bit-SQLite-Fehlercodes, Parse-Byte-Offsets,
  System-Errno und `sqlite3_err*`-Hilfsfunktionen;
  `changes/{counter, engine, snapshot}` verfolgt direkte und Hilfs-Zeilenänderungen,
  32-/64-Bit-Änderungszähler sowie `ChangeSnapshot`-Deltas;
  `busy_timeout/{handler, timeout, engine}` implementiert SQLites progressiven
  Wiederholungszeitplan und die Einzelslot-Ersetzung des Busy-Handlers; und
  `close_api/{mode, state, engine}` modelliert `sqlite3_close` (`SQLITE_BUSY`)
  gegenüber dem Zombie-Auslaufen von `sqlite3_close_v2` in `CsClosed`.
- **In-Memory-Abbilder und Heap-Statistiken (`deserialize`, `memory_stats`)** —
  `deserialize/{flags, image, engine}` verwaltet `SQLITE_DESERIALIZE_*`-Bitsets,
  1-basiertes `DbImage`-Paging, mit Nullen auffüllende `SerializeEngine` sowie
  den Read-Only-First-Vorrang von `DeserializeEngine`;
  `memory_stats/{counter, engine, release}` stellt weiche/harte Heap-Grenzen,
  die Reset-Semantik von `sqlite3_memory_highwater` sowie
  `RelaxationAttempt`-Freigabekontingente bereit.
- **VDBE-Opcode-/Ergebniskataloge und Fensterrahmen (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** —
  `opcode_catalog/{metadata, operand_shape, effects, error_codes}` friert
  Wire-Codes, Slot-Layouts, Reinheits-/DML-/Hoist-Effekte und
  `OpcodeDbError`-Abbildungen ein;
  `result_codes/{changeset, checkpoint, function, vtab}` sammelt
  C-API-Konstanten für Konflikte, Checkpoints, Funktionsflags und
  Vtab-Constraints; und
  `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  validiert `ROWS`-/`RANGE`-/`GROUPS`-Rahmen, Grenzen sowie `EXCLUDE`-Klauseln.
- **Fuzzing-Harness und kanonische Testvektoren (`fuzz`, `test_vectors`)** —
  `fuzz/{mutation, corpus, crash, grammar, format, wal}` liefert
  deterministische Mutatoren für SQL-Grammatik, Dateiformat-Bytes und
  WAL-Frames über `DstSeed` zusammen mit einem alternden `Corpus` und einem
  signaturdeduplizierenden `CrashBucket`;
  `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` stellt
  kanonische Wire-Format-Testvektoren für Varints, Records, WAL-Prüfsummen
  und B-Baum-Zellen bereit.

### C-API-Backup, Sitzungs-Streaming, Erweiterungen, CTEs und VFS-Steuerung {#capi-session-extensions-and-vfs-control-subsystems}

Zwölf weitere C-API-Subsysteme modellieren inkrementelle Wartung, typisierte
Zeigerbindung, Changeset-Iteration, Registrierung benutzerdefinierter
Funktionen/Sortierreihenfolgen, CTEs, Callback-Ausführung und
VFS-Dateisteuerung:

- **Wartungs- und WAL-Checkpoint-C-APIs (`autovacuum_pages_api`, `backup_api`,
  `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  berechnet Anteile freier Seiten und ruft Rückgewinnungsrichtlinien auf;
  `backup_api/{handle, outcome, request}` modelliert `sqlite3_backup_step`-Seitenbudgets,
  Fortschrittsprozentsätze und wiederholbare/terminale `BackupOutcome`-Werte;
  und `checkpoint_api/{autoconfig, progress, request}` verfolgt
  `sqlite3_wal_autocheckpoint`-Schwellenwerte sowie verbleibende
  WAL-Backfill-Frames.
- **Typisierte Zeigerbindung und Sitzungs-Streaming (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  erzwingt 1-basierte, tag-geprüfte `sqlite3_bind_pointer`- /
  `sqlite3_value_pointer`-Isolation; `changegroup/{group, ingest, outcome}`
  verfolgt schema-gebundene Eingaben und Ergebnisse der Changeset-Fusion; und
  `changeset_iter/{op, iter_state, apply}` modelliert `INSERT`-/`UPDATE`-/`DELETE`-Spaltentabellen,
  `SQLITE_ROW`-/`SQLITE_DONE`-Iteratorzustände, `FilterVerdict` und `ApplyFlags`.
- **Benutzerfunktionen, Sortierreihenfolgen und Ausführungskontext (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  verwaltet argumentbezogene `AuxRegistry`-Slots, `FnResult`-Werte und
  einmalige Größenbemessung von `sqlite3_aggregate_context`;
  `create_collation/{spec, needed, outcome}` validiert Kodierungen und
  `sqlite3_collation_needed`-Hooks; und `create_function/{kind, spec, outcome}`
  klassifiziert Skalar-/Aggregat-/Fenster-Callbacks und prüft `n_arg`-Grenzen
  (`-1..=127`).
- **CTEs, `sqlite3_exec` und VFS-Dateisteuerung (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}` verfolgt
  `MATERIALIZED`- / `NOT MATERIALIZED`-Hinweise, explizite Spaltenstelligkeit
  und die Erkennung doppelter CTEs; `exec/{callback, row, engine}` modelliert
  `CallbackDecision`, typisierte `ExecRow`-Spalten und `ExecOutcome`; und
  `file_control/{opcode, request, result}` bildet `SQLITE_FCNTL_*`-Codes,
  Schreibbarkeit und die VFS-Ketten-Kaskadierung bei `SQLITE_NOTFOUND` ab.

### C-API-Lebenszyklus-, FTS5-, Abfrageplanungs-, Arithmetik- und Integritäts-Subsysteme {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Siebzehn weitere rein in Verum implementierte Subsysteme decken
C-API-Dateinamen und -Lebenszyklus, Freelist- und Hot-Journal-Speicherprüfungen,
FTS5-Erweiterungs-/Ranking-Oberflächen, SQL-Planer-/Index-/DDL-Modelle sowie
geprüften Ganzzahlüberlauf und Integritäts-Walking ab:

- **Dateinamen, Anweisungs-/Allokator-Lebenszyklus und Laufzeitinitialisierung
  (`filename_api`, `finalize`, `free_api`, `get_table_api`, `initialize`)** —
  `filename_api/{filename, uri, engine}` leitet `-journal`-/`-wal`-/`-mj`-Begleitdateien
  ab und implementiert `sqlite3_uri_{parameter,boolean,int64,key}`;
  `finalize/{action, outcome}` modelliert `finalize`/`reset`/`clear_bindings`
  sowie das Zusammenführen beständiger Last-Step-Fehler;
  `free_api/{ptr, engine}` stellt `sqlite3_malloc`-/`malloc64`-/`realloc`-/`free`-/`msize`-Verfolgung
  mit Handle-Erhalt bei OOM bereit; `get_table_api/{matrix, engine}` baut
  `ResultMatrix`-Tabellen der Größe `(nRow + 1) * nColumn` auf; und
  `initialize/{phase, engine}` steuert den idempotenten
  `sqlite3_initialize`-Subsystem-Anlauf.
- **FTS5-Vtable-Registrierung und BM25-Ranking (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` kodiert das
  `Fts5Api`-`iVersion`-Gating (`>= 3` für v2-Tokenizer) sowie duplikatgeprüfte
  Tokenizer- und Hilfsfunktions-Registries;
  `fts5_ranking_api/{params, score}` modelliert `Bm25Params` (`k1=1.2`,
  `b=0.75`), monotones `idf_rank`, längennormalisiertes `term_score` und die
  invertierte Polarität von SQLites `bm25()`.
- **Abfrageplanung, Joins, DDL und Index-Metadaten (`full_outer_join_api`,
  `generated_col_api`, `having_clause_api`, `identifier_quote_api`,
  `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` wählt `JsLeftThenRightFillup`
  für `FULL OUTER JOIN` und legt Umordnungs-Gates für Outer-/CROSS-Joins fest;
  `generated_col_api/{storage, spec}` trennt `VIRTUAL` von
  speicherbelegenden generierten `STORED`-Spalten;
  `having_clause_api/{reference, rule}` setzt die Zulässigkeit von `GROUP BY`
  und Aggregaten durch; `identifier_quote_api/{style, classify}` klassifiziert
  SQL-92-, MSSQL- und MySQL-Bezeichnertrennzeichen; und
  `index_key_sort_api/{nulls_policy, key_column}` zusammen mit
  `index_variants/{kind, descriptor, estimator}` modelliert die Auflösung von
  `NULLS FIRST`/`LAST`, Indexspalten-Abdeckung sowie artabhängige
  Kostenanpassungen.
- **Freelist-Geometrie, Hot-Journal-Erkennung, Überlaufarithmetik und
  Integritäts-Walking (`freelist_api`, `hot_journal_detector`,
  `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` berechnet die Trunk-Kapazität mit 8-Byte-Header
  und 4-Byte-Blatt-Slots; `hot_journal_detector/{signal, verdict}` klassifiziert
  fünf Journalzustände vor dem Lesen/Replay;
  `integer_overflow_api/{policy, arithmetic}` koppelt
  `OpPromoteReal`-/`OpWrap`-/`OpError`-Standardwerte mit exakten
  `Int64`-Überlaufprüfungen einschließlich `INT64_MIN`; und
  `integrity_walker_api/{finding, walker}` ordnet strukturelle/logische Befunde
  nach Schweregrad und formatiert die Berichtszählwerte von
  `PRAGMA integrity_check`.

### Interrupts, I/O-Vtables, JSON1/JSONB, Schlüsselwörter, Limits und Allokator-Subsysteme {#interrupt-json-keyword-and-allocator-subsystems}

Achtzehn weitere rein in Verum implementierte Subsysteme decken kooperatives
Abbrechen, Anweisungs-Cursor und VFS-I/O-Vtables, die
JSON1-/JSONB-Spezifikationsoberfläche, SQLite-Schlüsselwort- und
Schema-Metadaten, Laufzeitlimits, Mathematikfunktions-Registries sowie
benutzerdefinierte Allokator- und Fehler-Injektions-Hooks ab:

- **Abbruch, I/O-Vtables, Anweisungsiteration und Journal-Header (`interrupt`,
  `interrupt_deadline`, `io_methods`, `iter`, `journal_header_api`)** —
  `interrupt/{token, engine}` steuert den Abbruch-Lebenszyklus
  `ItArmed` → `ItFiring` → `ItServed` sowie die VDBE-Tick-Kadenz;
  `interrupt_deadline/{deadline, engine}` ergänzt einmalig auslösende
  Nanosekunden-Fristen; `io_methods/{method_set, version}` validiert die WAL-
  und mmap-Fähigkeiten von `sqlite3_io_methods` v1/v2/v3;
  `iter/{outcome, cursor, collect}` verpackt
  `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE`-Ergebnisse in terminalsichere
  `StmtCursor`- und `collect_all`-Schleifen; und
  `journal_header_api/{constants, header}` validiert das 28-Byte-Magic-Header
  von Rollback-Journalen, Zweierpotenz-Seiten-/-Sektorgrößen sowie
  `0xFFFFFFFF`-Längen vor dem Sync.
- **JSON1- und JSONB-Spezifikationsoberfläche (`json1_fn_taxonomy`,
  `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` katalogisiert alle 16 JSON1-Funktionen und
  ihre Stelligkeitsgrenzen; `json_each_api/{mode, row_shape}` modelliert die
  8-spaltigen Ausgaben von `json_each`/`json_tree`;
  `json_path_api/{segment, path}` erzwingt die Wohlgeformtheit mit
  ausschließlicher `$`-Wurzel sowie Regeln für konkrete Pfade vs. Wildcards;
  `json_subtype/{tag, dispatch}` verwaltet die Propagierung des Subtyps `'J'`
  (`0x4A`); und `jsonb_binary_format/{element, header}` kodiert/dekodiert die
  13 JSONB-Element-Nibbles sowie 1-Byte-Inline- oder 1-/2-/4-/8-Byte-erweiterte
  Längenheader.
- **Schlüsselwörter, Schema-Metadaten und Mathematik-Registry (`keyword_api`,
  `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** —
  `keyword_api/{table, engine}` stellt `sqlite3_keyword_{count,name,check}`
  über die kanonische SQLite-Schlüsselwortliste bereit;
  `keyword_conflict_table/{class_, entry}` klassifiziert vollständig
  reservierte, kontextreservierte und Fallback-Schlüsselwörter nach
  Grammatikposition; `master_btree_meta/{meta, row}` bildet Header-`MetaSlot`-Indizes
  (`0..7`, `15`) sowie `sqlite_schema`-Zeilen und interne Autoindizes ab; und
  `math_fn_package/{kind, registry}` registriert die 30 eingebauten
  Mathematikfunktionen von SQLite in 7 Gruppen.
- **Limits, Lookaside, benutzerdefinierte Speicher-Vtables und
  malloc-Fehlerinjektion (`limits_api`, `lookaside_allocator_api`,
  `mem_methods`, `malloc_fault_injection`)** — `limits_api/{category, budget}`
  setzt alle 12 harten `SQLITE_LIMIT_*`-Obergrenzen mit
  `sqlite3_limit`-Abfrage-/Absenkungs-/Begrenzungssemantik durch;
  `lookaside_allocator_api/{config, stats}` modelliert 120-KB-Lookaside-Slots,
  Trefferraten und Erschöpfung; `mem_methods/{vtable, stats, engine}` prüft die
  Funktionsfähigkeit von `sqlite3_mem_methods` sowie 8-Byte-`default_roundup`;
  und `malloc_fault_injection/{schedule, engine}` steuert deterministische
  `FsAfterNth`/`FsEveryNth`/`FsAlways`-ENOMEM-Pläne.

### VFS-/mmap-, Mutex-, Pager-/Pcache-, Planer-Hinweis- und Prepare-Subsysteme {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Achtzehn weitere rein in Verum implementierte Subsysteme decken
In-Memory-/mmap-VFS-Richtlinien, OS- und Mutex-Abstraktion,
Pager-/Pcache-Zustandsautomaten, Barriere- und Präfixoptimierungen des
SQL-Planers, PRAGMA-Inventare sowie die Verbindungseinrichtung über
`sqlite3_prepare` / `open_v2` ab:

- **VFS-Speicher-/mmap-Richtlinien, OS-Initialisierung und `open_v2`
  (`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** —
  `memdb_vfs_api/{policy, uri}` verwaltet Maximalgrößen- und
  Unveränderlichkeitsgrenzen für memdb sowie `:memory:`- / `file:/memdb`-URIs;
  `mmap_region_api/{policy, region}` erzwingt `SQLITE_MAX_MMAP_SIZE`-Obergrenzen
  sowie Bereichsenthaltung und -überlappung; `os_init_api/{phase, engine}`
  steuert `sqlite3_os_init` / `sqlite3_os_end`; und
  `open_v2/{flags, target, result}` validiert `SQLITE_OPEN_*`-Flags, löst
  Zieltypen auf und verpackt Ergebnisse.
- **Mutex-Abstraktion und Anweisungs-Registries (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`
  implementiert SQLites 11 `MutexClass`-Codes, Fast-/rekursiven
  Eigentumszustand sowie `NoopMethods`/`TrackingMethods`;
  `mutex_assertions/{mode, engine}` modelliert Debug-Assertions für
  `sqlite3_mutex_held`/`notheld` gegenüber Release-No-ops;
  `next_stmt/{stmt_list, engine}` durchläuft aktive Verbindungsanweisungen;
  `prepare/{flags, request, result}` erfasst Flags und Ergebnisse von
  `sqlite3_prepare[_v2|_v3]`; und `pragma_op_list/{category, names}` indexiert
  SQLites kanonische PRAGMA-Taxonomie.
- **Pager-Zustandsautomat, Überlaufseiten und vollständiger Pcache-Stack
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** — `pager_state_machine/{state, transition}`
  prüft Sperr-/Schreibinvarianten über alle 7 Pager-Zustände hinweg;
  `overflow_page_api/{layout, chain}` berechnet Inline- vs.
  Überlauf-Nutzlastaufteilungen und Kettenlängen; `page_struct/{extra, page}`
  modelliert die `PCACHE_HDRSZ`-Ausrichtung;
  `pcache_api/{page_slot, cache, engine}` implementiert LRU-Pinning,
  Dirty-Tracking und Kürzung; `pcache_dirty_list/{state, list}` verwaltet
  MRU-/LRU-Verdrängung geänderter Seiten; und
  `pcache_methods/{flags, vtable, engine}` steuert Allokationsanforderungen von
  `sqlite3_pcache_methods2`.
- **Join-Reihenfolge-Barrieren, partielle Indizes und LIKE/GLOB-Präfixoptimierung
  (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` kombiniert harte und bevorzugte
  Join-Barrieren in einem Bitmap-Verband;
  `partial_index_api/{spec, applicability}` klassifiziert die Implikation
  partieller Indizes (`usable`/`unusable`/`inconclusive`); und
  `prefix_like_opt/{pattern, range}` extrahiert wildcardfreie Präfixe und
  berechnet halboffene `[lo, hi)`-Scan-Grenzen für den Planer.

### Preupdate-, Formatierungs-/PRNG-, Planerregel-, Result-/RETURNING-, R-Tree- und Savepoint-Subsysteme {#preupdate-planner-result-returning-and-savepoint-subsystems}

Achtzehn weitere rein in Verum implementierte Subsysteme decken
Preupdate-Hooks, SQLite-`printf`/PRNG/Zufallszahlen, VM-Fortschritts-Callbacks,
Unterabfrage-Transformationen des Planers, Sitzungs-Rebasing, rekursive CTEs,
Speicherfreigabe, Funktions-Result-/RETURNING-APIs, Zeilenwerte und Rowids,
R-Tree-Geometrie-/Indexmetadaten sowie Savepoint-Stacks ab:

- **Preupdate-Hooks, Fortschritts-Callbacks, globale Speicherfreigabe und
  Rebasing (`preupdate_api`, `progress`, `release_memory_global`,
  `rebaser`)** — `preupdate_api/{context, value_view}` modelliert
  `INSERT`/`DELETE`/`UPDATE`-Rowid-/Spalten-Preupdate-Kontexte sowie
  Zugriffswächter für `old`/`new`-Wertansichten;
  `progress/{handler, tick, engine}` löst periodische
  VM-Opcode-Fortschritts-Callbacks und Unterbrechungsentscheidungen aus;
  `release_memory_global/{request, engine}` steuert die Abrechnung
  freigebbaren Pool-Speichers für `sqlite3_release_memory`; und
  `rebaser/{config, handle, outcome}` verwaltet Konfiguration, Handles und
  Ergebnisse für das Konflikt-Rebasing von Sitzungen.
- **SQLite-`printf`, ARC4-PRNG und Zufalls-API (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` verarbeitet
  SQLite-Konvertierungsspezifizierer (`%q`/`%Q`/`%w`/`%z`) mit begrenzten
  Buildern und Abrechnung; `prng/{seed, arc4, engine}` liefert deterministische
  ARC4-Schlüsselstrom-Ziehungen sowie `reset_prng`; und
  `randomness_api/{request, engine}` verfolgt No-op-, Reseed- und
  Füllübergänge von `sqlite3_randomness`.
- **Unterabfrage-Transformationen des Planers und Warteschlangen für rekursive
  CTEs (`pushdown_filter_api`, `query_flattening_rule`,
  `query_invariant_hoist`, `recursive_cte_queue`)** —
  `pushdown_filter_api/{target, eligibility}` steuert WHERE-Pushdown über
  `LIMIT`/Window/`DISTINCT`-Barrieren hinweg;
  `query_flattening_rule/{rule, context}` wertet SQLites 21 Bedingungen für das
  Glätten von Unterabfragen aus; `query_invariant_hoist/{dependency, plan}`
  trennt schleifeninvariante von volatilen Ausdrücken für das Hoisting; und
  `recursive_cte_queue/{mode, queue}` verfolgt BFS-/DFS-Arbeitswarteschlangen
  und Spitzentiefe.
- **Funktionsergebnisse, `RETURNING`, Zeilenwerte und Rowids (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` verarbeitet `sqlite3_result_*`-Nutzlasten,
  Subtypen und fehlerlöschende Überschreibungen;
  `returning_clause_api/{spec, row, engine}` expandiert `RETURNING`-Projektionen
  (`*`/Spalte/Rowid/Ausdruck) und prüft die Stelligkeit ausgegebener Zeilen;
  `row_value_api/{shape, compare}` implementiert Tupel-Stelligkeitsprüfungen,
  null-sichere Vergleiche und dreiwertige `Tri`-Logik; und
  `rowid_api/{kind, policy}` klassifiziert klassische Tabellen sowie
  `INTEGER PRIMARY KEY`-, `AUTOINCREMENT`- und `WITHOUT ROWID`-Tabellen samt
  ihrer Vergabeschemata.
- **R-Tree-Geometrie-/Indexmetadaten und Savepoint-Stacks (`rtree_geom`,
  `rtree_index_info`, `savepoint_ops_api`)** — `rtree_geom/{verdict,
  registration}` kodiert `outside`/`partial`/`inside`-Teilbaum-Pruning sowie
  nach `(name, kind)` deduplizierte Geometrie-Callback-Registries;
  `rtree_index_info/{bbox, node}` berechnet N-dimensionale
  Bounding-Box-Schnitte/-Ausdehnungen und Seiten-Fanout-Schwellenwerte; und
  `savepoint_ops_api/{op, stack}` wendet `BEGIN`-, `ROLLBACK TO`- und
  `RELEASE`-Zurückrollen auf verschachtelte Savepoint-Stacks an.

### Scanstatus-, Schema-/Sitzungs-, Shutdown-, Snapshot-, Sorter-/Heap- und Statement-Subsysteme {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Achtzehn weitere rein in Verum implementierte Subsysteme decken
`scanstatus_v2`-Profiling, Schemamigration und Header-Versionszähler,
Sitzungsanbindung und Schattentabellen-Benennung für virtuelle Tabellen,
geordnetes Herunterfahren der Engine und Sleep-Begrenzung, WAL-Snapshots und
Isolationsstufen, Soft-Heap-Druck und externes Sortieren, SQLAR-Archive,
Aggregat-/Anweisungs-Introspektion, Parameterzuordnung, Zeichenkettenabgleich
sowie Sub-Journal-Datensätze ab:

- **Scanstatus-Profiling, Schemamigrationen und Header-Versionszähler
  (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}` modelliert `SQLITE_SCANSTAT_*`-Felder,
  komplexe Abrufanfragen, Wertformprüfungen und Zählerzurücksetzungen;
  `schema_migration_state/{phase, session}` verfolgt 7-phasige
  Schema-Neuaufbauten, Schreibsperrphasen sowie Zeilen-/Indexfortschritt; und
  `schema_version_api/{counters, engine}` verwaltet `schema_version`,
  `user_version`, `application_id`-Magic-Numbers sowie
  Schreibschutz-/Schreibbarkeitswächter.
- **Sitzungs-Handles, Anbindungsregeln und Schatten-Metadaten virtueller
  Tabellen (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` steuert Tabellenanbindung, 12
  Sitzungs-API-Operationen und normalisierte Ergebnisse;
  `session_attach_api/{mode, session}` erzwingt explizite/vollständige/gefilterte
  Anbindung und überspringt virtuelle sowie WITHOUT ROWID-Tabellen; und
  `shadow_vtab_meta_api/{fts5_family, rtree_family}` listet
  Schattentabellen-Suffixe und Erstellungsregeln für FTS5 und R-Tree auf.
- **Geordnetes Herunterfahren, Sleep-Begrenzung und WAL-Snapshot-/Isolations-APIs
  (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` fährt die 5 Subsysteme in umgekehrter
  Initialisierungsreihenfolge über Entleerungs-/Schließ-Mikroschritte herunter;
  `sleep_api/{request, engine}` behandelt No-op-Anfragen und die
  Untergrenzen-Begrenzung auf Minimalgranularität;
  `snapshot_api/{handle, op, result}` ordnet WAL-Wasserstände und normalisiert
  `sqlite3_snapshot_*`-Operationen; und `snapshot_isolation_api/{handle, level}`
  klassifiziert Leseanomalien unter `READ COMMITTED`, `REPEATABLE READ` und
  `SERIALIZABLE` sowie die Snapshot-Identität.
- **Soft-Heap-Druck, externes PMA-Sortieren, SQLAR-Archive und Sub-Journale
  (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` verfolgt Höchststandsverbrauch,
  Druck-Callbacks und Rückgewinnungs-/Hartlimit-Zulassung;
  `sorter_api/{state, pma, engine}` verwaltet automatisch auslagernde
  PMA-Läufe und Merge-Entleerung; `sqlar_api/{compress, entry}` entscheidet über
  Komprimierungsschwellenwerte und Datei-/Verzeichnis-Archivverhältnisse; und
  `subjournal_api/{mark, record}` berechnet Savepoint-Rollback-Zählwerte,
  Kürzungsmarken und On-Disk-Offsets von Sub-Journal-Datensätzen.
- **Aggregat-Callbacks, Anweisungs-Introspektion, Parameter-Slots und
  Zeichenkettenabgleich (`stmt_aggregate_api`, `stmt_introspect`,
  `stmt_param_mapping`, `strcmp_api`)** —
  `stmt_aggregate_api/{callback, lifecycle}` verfolgt einfache vs.
  Fenster-Callbacks (`xStep`/`xFinal`/`xValue`/`xInverse`) sowie aktive
  Fensterzeilen; `stmt_introspect/{counter, flags, sql_view}` stellt
  `SQLITE_STMTSTATUS_*`-Zähler, `busy`/`readonly`/`explain`-Flags sowie
  originale/expandierte/normalisierte SQL-Ansichten bereit;
  `stmt_param_mapping/{form, mapping}` bildet die Platzhalter
  `?`/`?NNN`/`:name`/`@name`/`$name` auf 1-basierte Slots ab; und
  `strcmp_api/{compare, glob, like}` stellt iteratives `stricmp`/`strnicmp`,
  `strglob` sowie maskiertes `strlike`-Matching bereit.

### Subprogramm-, Test-Harness-, Tracing-, Trigger-, 2PC- und Unlock-Notify-Subsysteme {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Achtzehn weitere rein in Verum implementierte Subsysteme decken
VDBE-Subprogramme, Tabellenreflektion, Temp-/Datenverzeichnis-Slots,
Test-Control-Opcodes, vereinheitlichte Test-Harnesses,
Threadsafe-Herabstufungsregeln, SQL-/FTS5-Tokenisierung, Trace-v1/v2-Callbacks,
Trigger-Spezifikationen, Zwei-Phasen-Commit (2PC),
Transaktions-Rollback-Operationen, Eindeutigkeits-/Fremdschlüssel-Constraints,
Unix-VFS-Sperrstile, Unlock-Notify-Deadlock-Erkennung sowie die Validierung von
`UPDATE ... FROM` ab:

- **VDBE-Subprogramme, Tabellenreflektion, Temp-Pfade und Thread-Sicherheit
  (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` verfolgt Trigger-/CTE-Subprogramme,
  begrenzte Zykluserkennung über `RecursionGuard` sowie `DROP TABLE`-Invalidierung;
  `table_metadata/{column_info, query}` prüft Autoincrement-Konsistenz und leitet
  SQLite-Typaffinitäten ab; `temp_path/{slot, engine}` erzwingt das Einfrieren von
  Temp-/Daten-Slots nach `sqlite3_initialize`; und `threadsafe/{mode, engine}`
  setzt das reine Herabstufungs-Threading-Modell von SQLite durch.
- **Test-Control-Opcodes, vereinheitlichte Test-Harnesses und Tokenizer
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}` klassifiziert 29 `SQLITE_TESTCTRL_*`-Opcodes
  nach Produktionssicherheit;
  `testing/{coverage, differential, dst, fuzz, test_vectors}` integriert
  Phasen-Abdeckungsquoten, Rowset-/Fehler-Differenzialvergleicher,
  deterministische Uhren/Scheduler/Ledger, `PropertyMutator`-Fuzzer sowie
  Byte-Vektoren; `token_kind_api/{kind, properties}` kategorisiert 13
  SQL-Lexer-Token-Klassen und Byte-Spannen; und
  `tokenizer_interface_api/{method, token}` modelliert FTS5-`xTokenize`-Modi
  sowie kolokalisierte Token-Streams.
- **Tracing-v1/v2-Oberflächen (`trace`, `trace_v1_legacy`, `trace_v2_api`)** —
  `trace/{event, payload, handler}` kombiniert `TraceMask`-Bitmengen, typisierte
  Stmt-/Profile-/Row-/Close-Nutzlasten und `TraceHandler`-Beobachter;
  `trace_v1_legacy/{kind, engine}` bewahrt veraltete `sqlite3_trace`- /
  `sqlite3_profile`-Hooks; und `trace_v2_api/{mask, callback, engine}` verfolgt
  Aktivierungs-/Deaktivierungsübergänge von `sqlite3_trace_v2` sowie Zähler für
  zugestellte und verworfene Ereignisse.
- **Trigger, 2PC, Rollback-Operationen und Eindeutigkeits-/FK-Constraints
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  modelliert `BEFORE`/`AFTER`/`INSTEAD OF`-Bedingungen für Views vs. Tabellen
  sowie die Sichtbarkeit von `OLD`/`NEW`;
  `two_phase_commit_api/{phase, coordinator}` steuert Multi-DB-Master-/Sub-Journal-Commit-
  und Absturzwiederherstellungsphasen; `txn_rollback_ops/{mode, op, outcome}`
  kodiert `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`-Sperren und Transaktionsergebnisse;
  und `unique_constraint_api/{kind, fk_action, constraint}` erfasst
  `PRIMARY KEY`/`UNIQUE`-Semantik, fünf referentielle Aktionen sowie
  Stelligkeitsprüfungen für zusammengesetzte Fremdschlüssel.
- **Unix-VFS-Sperrstile, Unlock-Notify-Deadlock-Prüfungen und `UPDATE ... FROM`
  (`unix_vfs_lock_style`, `unlock_notify`, `update_from_api`)** —
  `unix_vfs_lock_style/{style, decision}` löst `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY`-Sperren
  aus Dateisystemfähigkeiten und `unix-none`-Überschreibungen auf;
  `unlock_notify/{request, engine}` verfolgt Warte-Graphen, lehnt direkte und
  transitive Zyklen mit `SQLITE_LOCKED` (`6`) ab und arbeitet Wartende bei
  Freigabe des Blockierers ab; und `update_from_api/{source, spec}` prüft
  Quellarten und lehnt Zielaktualisierungen per Selbst-Join ab.

### Upsert-, Wert-/VDBE-Modell-, Invarianten-, VFS-/Vtab-, WAL2-/Checkpoint- und WHERE-/Window-Subsysteme {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Dreiundzwanzig weitere rein in Verum implementierte Subsysteme vervollständigen
die Katalogoberfläche `u..z` für UPSERT, UTF-16, VACUUM INTO,
`sqlite3_value`- und Registermodelle, reine strukturelle Invarianten,
Versions-/VFS-/SHM-APIs, View-/Virtual-Table-Metadaten,
WAL2-/WAL-Frame-/Checkpoint-Planung, WHERE-Kostenmodellierung, Win32-VFS-Pfade,
Window-Partitionen sowie `xFilter`-argv-Frames:

- **UPSERT, UTF-16, `VACUUM INTO` sowie `sqlite3_value`- / VDBE-Registermodelle
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  modelliert `ON CONFLICT`-Ziele und -Aktionen; `utf16_codec/{byte_order, codec}`
  kodiert/dekodiert LE-/BE-`u16`-Einheiten und tauscht Paare;
  `vacuum_into_api/{mode, spec}` trennt exklusive In-Place-Neuaufbauten von
  nebenläufigem `VACUUM INTO`; `value_api/{datatype, value, engine}` und
  `value_dup_api/{handle, registry}` stellen `sqlite3_value_*`-Zugriffsfunktionen
  sowie gegen Double-Free geschützte Duplizierung bereit; und
  `vdbe_register_model/{kind, flags, cell}` erzwingt gegenseitig ausschließliche
  `MEM_*`-Puffereigentumsbits.
- **Strukturelle Invarianten sowie Versions-/VFS-/SHM-Registrierungen (`verify`,
  `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  verankert B-Baum-Ordnung/Füllgrad, Dateiheader-Gültigkeit,
  Join-/Aggregatgrenzen, VDBE-Tag-Verbände und WAL-Wiederherstellungsinvarianten;
  `version_api/{identity, compile_option, engine}` stellt `sqlite3_libversion`
  und Groß-/Kleinschreibung-unabhängige `SQLITE_*`-Kompilieroptionen bereit;
  `vfs_api/{entry, registry}` verwaltet die VFS-Registrierung und
  Standard-VFS-Hochstufung; `vfs_xshm_methods/{method, lock_op}` validiert
  8-Slot-`SQLITE_SHM_*`-Sperrbereiche; und `win32_vfs_paths/{kind, prefix}`
  übernimmt das Win32-`MAX_PATH`-Langpfad-Präfixieren (`\\?\` / `\\?\UNC\`).
- **View-Varianten sowie Virtual-Table-Metadaten/-Dispatch (`view_variants_api`,
  `virtual_column_api`, `vtab_collation`, `vtab_in`, `vtab_module`,
  `xfilter_argv_api`)** — `view_variants_api/{scope, spec}` verfolgt die
  View-Geltungsbereiche `main`/`temp`/angehängt;
  `virtual_column_api/{kind, spec}` trennt normale, `HIDDEN`- sowie generierte
  `VIRTUAL`/`STORED`-Spalten; `vtab_collation/{lookup, engine}` löst
  Collationen pro Constraint mit `BINARY`-Fallback auf;
  `vtab_in/{mode, registry}` verfolgt Query-/Commit-/Revert-Zustände für
  `sqlite3_vtab_in`; `vtab_module/{method_set, version}` validiert
  Pflicht-Vtab-Slots und die `iVersion`-1–4-Konsistenz; und
  `xfilter_argv_api/{slot, frame}` prüft `LIMIT`/`OFFSET`-Pushdown-Frames.
- **WAL2-Dual-Slot-Modus, WAL-Frame-Layout und Checkpoint-Pläne
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** —
  `wal2_mode_api/{slot, engine}` koordiniert Einzel-Schreiber-Rotation über
  `wal-0`/`wal-1` und das Leeren beim Checkpointing;
  `wal_frame_layout/{constants, file_header, frame_header}` validiert
  32-Byte-Dateiheader, 24-Byte-Frame-Header, Magics, Seitengrößen und Salts;
  und `walblock/{mode, result, engine}` erstellt schrittweise Pläne für
  `PASSIVE`-, `FULL`-, `RESTART`- und `TRUNCATE`-Checkpoints.
- **WHERE-Planer-Terme, Log-Est-Kostenmodellierung und Window-Partitionen
  (`where_clause_term_api`, `where_loop_cost_model`, `window_partition_api`)**
  — `where_clause_term_api/{operator, term, clause}` klassifiziert
  indexnutzbare (sargable) Terme, Cursor-Geltungsbereiche und Join-Gleichheiten;
  `where_loop_cost_model/{logest, loop_}` berechnet
  Festkomma-Logarithmusschätzkosten und Loop-Dominanz; und
  `window_partition_api/{boundary, runner}` erkennt Partitionsgrenzen und
  verfolgt Zeilenzahlen pro Partition.

### Affinitäts-, Bind-, Bitvec-, B-Baum-Zell-, Changeset-, Checkpoint-, Collation- und Commit-Subsysteme {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Zweiundzwanzig weitere reine Verum-Subsysteme im `a..c`-Katalog decken
SQLite-Typaffinität, `ALTER TABLE`-Beschränkungen, `ATTACH`/`DETACH` und
Authorizer-Hooks, Parameter-/Blob-/Text-/Zeroblob-Bindung, Pager-Bitvecs und
B-Baum-Zellheader, Changeset-Anwendungsrichtlinien und -Opcodes,
Checkpoint-Bereiche, Dateiprüfsummen, Client-Data-Slots, Collationen,
Spaltenherkunfts-/UTF-16-Zugriffsfunktionen, Zwei-Phasen-Commit-Benachrichtigungen,
Kompilieroptionskataloge und `CREATE TABLE`-Spalteninferenz ab:

- **Affinität, Schemaänderung, `ATTACH`/`DETACH` und Authorizer-Hooks
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` implementiert
  die Groß-/Kleinschreibung-unabhängigen Affinitätsregeln nach SQLite §3.1,
  STRICT-Kompatibilität und Koerzierungsprioritäten;
  `alter_table_api/restriction` klassifiziert Schemaablehnungen bei `ADD COLUMN`
  und `DROP COLUMN`; `attach_detach_api/{directive, engine}` setzt reservierte
  `main`/`temp`-Aliase, Anhanglimits und Groß-/Kleinschreibung-unabhängige
  Abfragen durch; und `authorizer_api/{decision, engine}` modelliert
  Prepare-blockierende Urteile (`SQLITE_OK`/`DENY`/`IGNORE`) sowie Slot-Zustände.
- **Parameter-, Blob-, Text- und Zeroblob-Bindung (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` validiert 32-Bit-v1- (`INT32_MAX`) und
  64-Bit-v2-Blobgrößen und bildet Verstöße auf `SQLITE_RANGE`/`MISUSE`/`TOOBIG`
  ab; `bind_parameter_api/{descriptor, table}` ordnet
  `?`/`?NNN`/`:name`/`@name`/`$name`-Parameter 1-basierten Slots zu;
  `bind_text_v2/{spec, engine}` erzwingt gerade Bytezahlen für UTF-16-Bindungen;
  und `bind_zeroblob/{spec, engine}` begrenzt negative v1-Größen auf
  Null-Längen-Blobs und setzt verbindungsbezogene `LimitBudget`-Grenzen bei
  v2-Bindungen durch.
- **Bitvecs und B-Baum-Zellanalyse (`bitvec_api`, `bitvec_test_api`,
  `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}` modelliert
  512-Byte-Blätter (4096 Bit), Hash-Knoten mit 125 Einträgen und die Hochstufung
  ab 126 Elementen in interne Knoten; `bitvec_test_api/{bitvec, harness}` treibt
  byte-gerundete `PagerBitmap`-set/clear/reset-Abläufe mit
  Duplikat-/Fehltrefferzählern an; und
  `btree_cell_parse_api/{cell_kind, parsed}` prüft Seitentyp-Bytes
  (`0x0D`/`0x05`/`0x0A`/`0x02`), Überlaufketten und strukturelle Invarianten.
- **Changeset-Richtlinien/-Opcodes, Checkpoints, Prüfsummen und Client-Daten
  (`changeset_apply_policy`, `changeset_op_codes`, `checkpoint_frame_range`,
  `cksm_file`, `client_data`)** — `changeset_apply_policy/{flags, policy}`
  verfolgt `SQLITE_CHANGESETAPPLY_*`-Bits und Ergebnisse pro Konflikt;
  `changeset_op_codes/{conflict, row_op}` bildet Konfliktgründe (1–5),
  Dispositionen (`OMIT`/`REPLACE`/`ABORT`) und Zeilenoperationen
  (`INSERT`/`UPDATE`/`DELETE`) ab; `checkpoint_frame_range/{range, session}`
  arbeitet inklusive 1-basierte Frame-Bereiche über die Phasen
  copy/sync/truncate/done ab; `cksm_file/{status, engine}` steuert
  `SQLITE_FCNTL_CKSM_FILE`-Reservebyte- und Korruptionsprüfdurchläufe; und
  `client_data/registry` speichert verbindungsbezogene benannte Handle-Slots mit
  Freigabe-Destruktoren.
- **Collationen, Spaltenmetadaten/UTF-16, Commit-Phase-Zwei, Kompilieroptionen
  und `CREATE TABLE`-Standards (`collation_policy_api`, `column_origin`,
  `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`
  implementiert `BINARY`, ASCII-gefaltetes `NOCASE` und um nachgestellte
  Leerzeichen gekürztes `RTRIM`; `column_origin/{info, engine}` und
  `column_text16/{view, engine}` legen Spaltenherkunftsmetadaten sowie
  UTF-16-Byte-/Codeeinheiten-Zugriffsfunktionen offen;
  `commit_phasetwo/{phase, engine}` verfolgt Zustandsübergänge für
  `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`);
  `compile_option_detail/{category, flags}` indiziert bekannte
  `SQLITE_*`-Build-Flags unabhängig von Groß-/Kleinschreibung; und
  `create_table_default_cols/{implicit, infer}` behandelt
  `rowid`/`_rowid_`/`oid`-Aliase sowie die `_N`-Kollisionsauflösung bei
  `CREATE TABLE ... AS SELECT`.

### Cross-DB-Referenzen, CSV-/dbpage-/declare-Vtabs, DB-Handles, DQS, EQP/EXPLAIN, Ausdrucksplaner und erweiterte Fehlercodes {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Einundzwanzig weitere reine Verum-Subsysteme vervollständigen den
Mehrdatei-Katalog `c..e` für datenbankübergreifende Schemaauflösung,
CSV-/`sqlite_dbpage`-/Vtab-Deklarationen, Cursor-Hinweise, Dateiobjekt- und
DB-Handle-Metadaten, Lookaside-Speicherfreigabe, Standardwerte, aufgeschobene
Fremdschlüssel, Bind-Destruktoren, doppelt angeführte Zeichenketten,
Modul-Drop-Planung, `EXPLAIN`/`EXPLAIN QUERY PLAN`-Formatierung,
Exec-Zeilen-Callbacks, Konstantenfaltung/Dekorrelation/Indexierung/Präzedenz
von Ausdrücken sowie die Projektion erweiterter Ergebnis-Codes:

- **Cross-DB-Referenzen, Cursor-Hinweise, DB-Handles, Dateiobjekte und
  Speicherfreigabe (`cross_db_ref_api`, `cursor_hint_codes`,
  `database_file_object`, `db_handle`, `db_release_memory_api`)** —
  `cross_db_ref_api/{reference, resolver}` löst qualifizierte und
  unqualifizierte Tabellen in der Reihenfolge `main → temp → attached` auf;
  `cursor_hint_codes/{flag, hint}` kodiert `BTREE_*`-Seek-/Bulk-Load-Bits sowie
  Bereichs-/Flag-Hinweise; `database_file_object/{handle, registry}` und
  `db_handle/{handle, engine}` legen Schema-zu-Datei-Zuordnungen sowie
  `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`-Zugriffsfunktionen
  offen; und `db_release_memory_api/{lookaside, engine}` leert feste
  Lookaside-Slabs zusammen mit freigebbaren Seiten-Cache-Bytes.
- **Virtual-Table-Optionen/-Wächter/-Deklarationen und Modul-Drop-Pläne
  (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`, `drop_modules`)** —
  `csv_vtab_api/{options, schema}` modelliert CSV-Trennzeichen-/Quoting-Optionen
  und `CREATE TABLE x(c0 TEXT, ...)`-Inferenz; `dbpage_vtab_api/{row,
  write_guard}` erzwingt Schreibwächter für Nur-Lese-Modus, Seite-1-`writable_schema`
  und aktive Transaktionen; `declare_vtab_api/{declaration, engine}` validiert
  `CREATE`-Vtab-Deklarationen; und `drop_modules/{keep_list, plan}` partitioniert
  registrierte Module rund um `recommended_safe_keep` in Beibehalten- und
  Entfernen-Mengen.
- **Standardwerte, aufgeschobene Fremdschlüssel, Destruktoren und doppelt
  angeführte Zeichenketten (`default_value_api`, `deferred_fk_api`,
  `destructor_api`, `double_quoted_string_api`)** —
  `default_value_api/{current_marker, form}` unterscheidet
  `CURRENT_*`-Laufzeitkonstanten, Literale und in `ADD COLUMN` unzulässige
  Ausdrücke; `deferred_fk_api/{constraint_mode, violation_set}` verfolgt
  Fremdschlüsseldurchsetzung zum Anweisungs- vs. Commit-Zeitpunkt sowie
  ausstehende Verstoßzählwerte; `destructor_api/{kind, engine}` modelliert
  `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom`-Zeiger und Aufrufbuchführung;
  und `double_quoted_string_api/{context, resolver}` erzwingt defensive/Legacy-DQS-Fallback-Regeln
  und lehnt Legacy-DQS in `PRAGMA` ab.
- **Abfrageplan-/Opcode-Ausgabe, Exec-Callbacks und erweiterte Ergebnis-Codes
  (`eqp_node_emitter`, `exec_row_callback`, `explain_opcode_dump`,
  `extended_codes`)** — `eqp_node_emitter/{node, render}` verfolgt
  zyklussichere `EXPLAIN QUERY PLAN`-Knotentiefen und rendert mit `|--`
  eingerückte Bäume; `exec_row_callback/{row, verdict}` prüft die Stelligkeit
  von Callback-Zeilen und bildet Rückgaben ungleich null auf `SQLITE_ABORT`
  (`4`) ab; `explain_opcode_dump/{row, formatter}` formatiert achtspaltige,
  pipe-getrennte `EXPLAIN`-Zeilen; und `extended_codes/{state, engine}`
  projiziert erweiterte Fehlercodes oder maskiert sie bei Deaktivierung auf
  ihren primären 8-Bit-Code.
- **Konstantenfaltung, Dekorrelation, Ausdrucksindizes und Operatorpräzedenz
  (`expr_const_folding`, `expr_decorrelation`, `expr_index_api`,
  `expr_precedence_api`)** — `expr_const_folding/{level, classify}` wertet den
  vierstufigen Meet-Verband zur Konstantenfaltung sowie die Eignung für
  Zeilen-Schleifen-Hoisting aus; `expr_decorrelation/{position, eligibility}`
  klassifiziert Dekorrelationsurteile für Semi-Join-, Anti-Semi-Join-, Skalar-
  und `FROM`-Unterabfragen; `expr_index_api/{expr_key, spec}` trennt einfache,
  gemischte und reine Ausdrucksindizes; und `expr_precedence_api/{op, level}`
  kodiert SQLites 32 Ausdrucksoperatoren über 11 Präzedenzstufen sowie
  Links-/Rechts-/Nicht-Assoziativität.

### VFS-Flags und Einzeldatei-Kataloge `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

Fünf L0-VFS-Flag-Kataloge und vierunddreißig Einzeldatei-Kataloge `a..c`
erweitern die Interpreter-Konformität auf SQLites C-API-Bitmasken,
PRAGMA-Gates, B-Baum-Ausgleichs-/Seek-Regeln, Parameter-/Spalten-Zugriffsfunktionen
und SQL-Ausdrucksauswerter:

- **L0-VFS-Flag-Kataloge (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — kodieren `SQLITE_ACCESS_*`, atomare
  Schreibgrößenklassen für `SQLITE_IOCAP_*`, Hochstufungsübergänge für
  `SQLITE_LOCK_*` nach §7.4, 8-Slot-`SQLITE_SHM_*` / 32-KiB-Regionsrundung
  sowie `SQLITE_SYNC_*`-Bitmasken.
- **Aggregat-, Bind-, Backup-, Autoincrement- und Bloom-Kataloge
  (`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`,
  `autoincrement_register_api/register_`, `backup_attach_api/init_spec`,
  `bind_clear_api/engine`, `bind_parameter_count_api/count`,
  `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`,
  `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`,
  `clear_bindings_api/clear`)** — verankern Aggregat-Slot-Allokation,
  Window-Funktion-Dispatch für `xStep`/`xFinal`/`xValue`/`xInverse`, monotone
  `AUTOINCREMENT`-Obergrenzen, Handle-Prüfungen bei der Backup-Initialisierung,
  Regeln für Parameteranzahl/-index/-name/Zurücksetzen/Zeiger-Destruktoren
  sowie Bloom-Filter-FPR-Heuristiken.
- **B-Baum-Ausgleich/-Seek, Busy-Backoff und `carray()`-Vtab
  (`btree_balance_invariant/invariant_`, `btree_balance_strategy/strategy`,
  `btree_seek_op_codes/op`, `busy_retry_policy/schedule`,
  `carray_vtab_api/vtab`)** — prüfen sieben B-Baum-Invarianten, die
  Strategieauswahl `balance_quick`/`deeper`/`nonroot`, Seek-Inversionen für
  `EQ`/`GE`/`LE`/`GT`/`LT`, den 12-stufigen Standardzeitplan des Busy-Handlers
  sowie Elementtyp- und Filterprüfungen von `carray()`.
- **PRAGMA-Gates und Dimensionierung (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — decken
  Big-Endian-ASCII-Magics für `application_id` an Offset 68, `auto_vacuum` bei
  leeren Datenbanken, `automatic_index`-Planer-Warnungen,
  Seiten-/KiB-Berechnungen für `cache_size`, ASCII-Case-Folding für `LIKE`,
  `SQLITE_CORRUPT` (`11`) bei `cell_size_check` sowie die
  Verfügbarkeitsauflösung für `compile_options` ab.
- **SQL-Ausdrücke, Spalten-Zugriffsfunktionen, zusammengesetztes SELECT und
  Konfliktaktionen (`between_op_api/rewrite`, `case_when_api/shape`,
  `char_fn_api/fn_`, `check_tri_valued_api/verdict`, `column_count_api/count`,
  `column_decltype_api/decltype`, `column_origin_name_api/trace`,
  `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — decken dreiwertiges `BETWEEN`/`CHECK`
  (`275`), `CASE`-Nullbarkeit, Stelligkeiten von
  `char`/`unicode`/`hex`/`unhex`, Spaltenanzahl-/Decltype-/Herkunfts-/Typ-Koerzierungen,
  `UNION`/`INTERSECT`/`EXCEPT`-Verkettung, NULL-Überspringen bei `concat_ws`
  sowie `ON CONFLICT`-Codes (`ROLLBACK`..`REPLACE`) ab.

### Einzeldatei-Kataloge `d..j` {#d-j-single-file-catalogue-subsystems}

Vierzig Einzeldatei-Kataloge `d..j` erweitern die Interpreter-Konformität auf
Verbindungs-Introspektion, PRAGMA- und Journalmodus-Zustandsautomaten,
DDL-/FK-Validierung, Planer-Ausdrucks-/Hinweisregeln sowie
SQL-/FTS5-/JSON1-Built-ins:

- **Verbindungs-Introspektion, Fehler und Speicherfreigabe
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — verankern `sqlite3_data_count`-Phasen,
  `cacheflush` geänderter Seiten, Schema-Dateinamen und Nur-Lese-Gründe,
  verbindungsbezogene Cache-Freigabeschwellenwerte, `dbpage`-Schreibwächter,
  13 `SQLITE_DBSTATUS_*`-Opcodes, SQL-Fehler-Byte-Offsets sowie
  primäre/erweiterte `errstr`-Abfragen und Zeigerlebensdauern für
  `sql`/`expanded_sql`/`normalized_sql`.
- **PRAGMA-Gates, Journalmodi und inkrementelles Vacuum
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** — decken
  die Erkennung externer Commits, `foreign_keys`- und transaktionsbezogene
  `defer_foreign_keys`-Steuerung, Freelist-Fragmentierungsempfehlungen,
  `incremental_vacuum(N)`-Schrittbegrenzung, sechs `journal_mode`-Profile,
  WAL-/Rollback-Übergangsplanung unter Exklusivsperre sowie
  `journal_size_limit`-Kürzung nach dem Commit ab.
- **DDL/DML, Fremdschlüssel, Views und Konfliktverben
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — testen das Parsen deklarierter
  `(N, M)`-Typen mit Überlaufsättigung, die Partitionierung der
  Beibehaltensmenge von `sqlite3_drop_modules`, `DROP VIEW [IF EXISTS]`-Prüfungen,
  die 7-phasige Trigger-/FK-Schreibreihenfolge, `PRAGMA foreign_key_check`-Zeilen
  sowie `INSERT OR`-Konfliktverben (`1..5`).
- **Ausdrücke, Planer-Hinweise, Literale und Bezeichner-Hashing
  (`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`,
  `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`,
  `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`,
  `index_scan_hint_api/flag`)** — validieren Datums-/Zeiteinheiten und
  -modifikatoren, §4.2-Ausdrucksaffinität und `COLLATE`-Weitergabevorrang,
  Materialisierungsstrategien für `IN`-Unterabfragen,
  REAL-vs.-INTEGER-Speicherklassenwächter, eine
  ASCII-Groß-/Kleinschreibung-unabhängige `HashTable`,
  `INDEXED BY`/`NOT INDEXED`-Hinweise sowie Scan-Hinweis-Bitmasken.
- **SQL-Funktionen, JSON-Aggregate, FTS5 und virtuelle Tabellen
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — decken
  `printf`/`format`-`%q`/`%Q`-Spezifizierer, 13 FTS5-Hilfs-Callbacks und
  `offsets()`-Trefferdarstellung, `generate_series`-Standardwerte und
  -Richtungen, `LIKE`/`GLOB`-Indexbereichsreduktionen, dreiwertiges `iif()`
  sowie `'J'`-Subtyp-Akkumulatoren (`0x4A`) für
  `json_group_array`/`json_group_object` ab.

### Einzeldatei-Kataloge `j..r` {#j-r-single-file-catalogue-subsystems}

Vierzig Einzeldatei-Kataloge `j..r` erweitern die Interpreter-Konformität auf
JSON1-Merge-/Walker-Semantik, SQL-NULL-/Numerik-/Ordnungsregeln,
PRAGMA-Dauerhaftigkeits- und Isolationsumschalter, Pager-/Cache-/mmap-Budgets
sowie Open-/Prepare-/Nur-Lese-C-API-Verträge:

- **JSON1, Schlüsselwörter, SQL-Operatoren und NULL-/Numerik-Helfer
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — decken RFC-7396-Merge-Patch-Urteile, 8-Spalten-Walker für
  `json_each`/`json_tree`, 147 SQLite-Schlüsselwörter und Quoting-Empfehlungen,
  `LIKE ESCAPE`-Validierung, `LIMIT`/`OFFSET`-Überlaufwächter,
  `IS`/`IS DISTINCT FROM`, die Auswertung von `NULLIF`/`COALESCE`/`IFNULL`,
  NUMERIC-Affinitätskoerzierungen sowie das Parsen dezimaler/`0x`/`0b`/
  wissenschaftlicher Literale ab.
- **Collationen, Ordnung, Bytelängen und PRNG-Built-ins
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — validieren
  ASCII-`NOCASE`-Byte-Folding gegenüber ICU-Locale-Richtlinien,
  `octet_length()`-Serial-Type-Breiten (einschließlich der 8-Byte-Grenze von
  `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` und Spaltenindexprüfungen,
  Seeding-/Reseed-Schwellenwerte von `sqlite3_randomness` sowie die Begrenzung
  von `random()`/`randomblob(n)`.
- **PRAGMA-Gates, Umschalter und Dauerhaftigkeitsrichtlinien
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — testen
  `legacy_alter_table`-Umschreibungen, Schemaformat-Versionen `1..4`,
  `locking_mode` WAL-ohne-SHM und verzögerte Umschaltungen,
  `analysis_limit`-Stichprobenobergrenzen, aufgeschobene
  `foreign_keys`-Umschaltungen an Transaktionsgrenzen, `optimize`-Bitmasken,
  `query_only`-`SQLITE_READONLY`-Gates (`8`),
  `synchronous`-Dauerhaftigkeitsstufen `OFF`..`EXTRA` sowie
  Shared-Cache-/WAL-Regeln für `read_uncommitted`.
- **Speicher, Seitencache, mmap, Backup-Pacing und Write-Back
  (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — verankern getrenntes Klein-/Groß-Lookaside-Routing,
  Seitengrößenrundung und Obergrenzen für `mmap_size`, Pacing- und
  ETA-Berechnungen für `sqlite3_backup_step`, `-2000`-KiB-`cache_size`-Seitenzahlen,
  Zweierpotenz-Validierung für `page_count` (`512..65536`) sowie
  Token-Bucket-Write-Back-Budgets.
- **Open-/Prepare-Flags, Mutexe, Fortschritts-Ticks und Nur-Lese-Modi
  (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — decken 14 `SQLITE_MUTEX_*`-Klassen, 11
  `SQLITE_OPEN_*`-Flags und Moduskonfliktprüfungen, Kommentar-/Leerzeichen-Tail-Walking
  in SQL, `SQLITE_PREPARE_*`-Pinning-Flags, `sqlite3_progress_handler`-Ticks
  (`SQLITE_INTERRUPT = 9`), 7 erweiterte `SQLITE_READONLY_*`-Codes sowie die
  Nur-Lese-`-shm`-Fallback-Auflösung ab.

### Einzeldatei-Kataloge `r..z` {#r-z-single-file-catalogue-subsystems}

Die letzten vierundsechzig Einzeldatei-Kataloge `r..z` vervollständigen die
Interpreter-Konformitätsabdeckung über die gesamte Katalog-Oberfläche von
`core.database.sqlite.native`:

- **Trigger, PRAGMAs, Dauerhaftigkeit und Temp-/WAL-Einstellungen
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — verankern Tiefengrenzen für
  rekursive Trigger (`SQLITE_TOOBIG = 18`), `u32`-Schema-Cookie-Invalidierung,
  `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), `synchronous`-WAL-/Rollback-Risiken,
  `temp_store`-Speicherauflösung, `user_version`-Migrationen an Offset 60,
  `VACUUM`-Kürzungseinsparungen sowie 1000-Frame-`wal_autocheckpoint`-Resets.
- **Statement-Lebenszyklus, Scanstatus, Telemetrie und Transaktionszustand
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — testen 8
  `SQLITE_SCANSTAT_*`- und 9 `SQLITE_STMTSTATUS_*`-Opcodes,
  Statement-Prüfungen auf Busy/Expired/EXPLAIN/Readonly, POSIX- und
  Windows-Errno-Klassifikatoren, 64-Bit-Zeilenänderungszähler mit
  32-Bit-Sättigung, `SQLITE_TRACE_*`-Masken, schemaübergreifende
  `txn_state`-Hochstufungen sowie `update_hook`-Datenbank-Geltungsbereiche.
- **Planer, Statistiken, Unterabfragen, Sorter und VDBE-Unterprogramme
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — validieren `RETURNING`-Vorher-/Nachher-Snapshots,
  Rückwärts-Index-Scans, K-Wege-Sorter-Spill- und Merge-Durchläufe,
  `sqlite_stat1`-/`sqlite_stat4`-Zeilen und -Stichproben-Blobs,
  Coroutine-Yield-/Resume-Balance, Flattening-/Materialisierungs-/Coroutine-Strategien
  für Unterabfragen, `DELETE`-Kürzungsblocker, `UNION ALL`-Flattening sowie
  VDBE-Unterprogramm-Aufrufstapel.
- **Werte, Kodierung, Builder, SQL-Funktionen und URI-Parameter
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — decken
  `regexp(pattern, subject)`-Nachschlagen, `'J'`-/`'B'`-Subtypen und
  `SUBTYPE_NOCHANGE`, Record-Serial-Types `0..13+`, `sqlite3_str`-UTF-8- und
  `TOOBIG`-Semantik (`18`), `string_agg`, strikte `Int64`- und
  URI-Parameter-Dekoder, `unixepoch()`, RFC-3629-UTF-8-Validierung,
  `frombind`-Audit-Tags sowie typisiertes `value_pointer`-Matching ab.
- **C-API-Konfiguration, Autorisierung, Snapshots, VFS-Uhr/PRNG und Zeroblobs
  (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — verankern 33
  Authorizer-Aktionscodes, veraltete Shared-Cache- und Soft-Heap-Wrapper,
  WAL-Snapshot-Salt-Vergleiche, 20 `SQLITE_DBCONFIG_*`-Umschalter
  (`1000..1019`), `3045002`-Versionsformatierung,
  VFS-`xCurrentTimeInt64`/`xRandomness`/`xSleep` sowie
  `zeroblob`-Materialisierungsbereiche.
- **Virtual-Table-Protokolle, File-Control-Opcodes und SHM-Barrieren
  (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — validieren 16
  `SQLITE_INDEX_CONSTRAINT_*`-Opcodes, `DISTINCT`-Modi `0..3`,
  Streaming-`vtab_in_first`/`_next`, `vtab_nochange`-Überspring-Aktionen,
  `xFindFunction`-Überladungen, `xRename`,
  `xSavepoint`/`xRelease`/`xRollbackTo`, `xUpdate`-Klassifizierung, 40
  `SQLITE_FCNTL_*`-Opcodes sowie `MoSeqCst`-`xShmBarrier`-Double-Checked-Fencing.

## Ablauf eines INSERT (Bottom-up) {#how-an-insert-flows-bottom-up}

Um festzuhalten, „was die Engine tatsächlich tut“:

1. **L7** empfängt `db.execute("INSERT INTO t VALUES (1)")`. Das Fähigkeits-Gate
   prüft, ob die Verbindung `CmWrite` oder `CmAdmin` besitzt.
2. **L6** greift auf den Cache vorbereiteter Anweisungen zu; falls das SQL nicht im
   Cache liegt, ruft es `compile(sql)` auf **L5** auf.
3. **L5.lexer** tokenisiert `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`, `)`.
4. **L5.parser** baut `SqlStatement.SInsert(InsertStmt { … })` in den AST ein.
5. **L5.resolver** bindet `t` an die im Schema-Cache hinterlegte Tabellen-ID, löst
   Spaltentypen auf und wendet Affinität auf das Literal `1` an.
6. **L5.planner** wählt den „Rowid-Pfad“ (kein Index nötig für ein einzelnes
   Literal-Wert-Insert) und erzeugt einen kleinen Plan.
7. **L5.codegen** emittiert ein `VdbeProgram` mit Opcodes einschließlich
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** initialisiert Cursor aus der Verbindung; **L4.interpreter** führt
   `step()` bis `Done` oder `ExecError` aus.
9. **L4.opcodes** (`Insert`) schreiben in den Zeilenspeicher des Cursors oder
   rufen bei seitengestützten Cursorn über `cursor_btree_bridge` `op_insert` auf
   der materialisierten Blattseite auf (und geben einen Fehler statt eines Splits
   zurück, falls das Blatt überlaufen würde).
10. Bei der Persistierung auf den Datenträger fließen geänderte Seiten beim Commit
    durch **L1.page_cache**, **L1.pager** (WAL-Frame oder Rollback-Journal) und
    **L0.posix_vfs** (`pwrite` + `fsync`).
11. **L4** gibt `Done` an **L6** zurück, das Cursorpositionen und ausstehende
    Zeilenschreibvorgänge in die Verbindung zurückschreibt.
12. **L7** bildet `Done` auf `Result.Ok(())` ab.

Schlägt irgendetwas in L1..L4 fehl, steigt der Fehler als `ExecError(code, msg)` auf,
wird von L6 als `StmtError` verpackt, und L7 legt ihn als `SqliteApiDbError.DbStmtError(_)` offen
(oder als eine der spezifischeren L7-Varianten, wenn der Code zu einer bekannten Klasse
passt — `SqliteApiDbError.DbConstraint`, `SqliteApiDbError.DbBusy`,
`SqliteApiDbError.DbReadonly`). Die Adapterschicht in `core.database.sqlite.error`
bildet diese internen L7-Varianten auf die gemeinsamen Varianten `DbError.Adapter`
und `DbError.QueryFailed` von Spindle ab.

### Fähigkeiten zur Verschlüsselungsschlüssel-Ableitung {#encryption-kdf-capabilities}

Die seitenbasierte Verschlüsselung unter `core.database.sqlite.native.encryption.kdf` trennt die **semantische KDF-Fähigkeit** von der Archivvollständigkeit:

| Algorithmus | Konstruktor | `capability()` | Verhalten von `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Kopiert einen vom Aufrufer bereitgestellten Schlüssel passend zu `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Leitet einen Schlüssel gemäß RFC 8018 PBKDF2-HMAC-SHA256 ab (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Prüft Parametergrenzen und gibt `KdfError.KeUnsupported(...)` ohne stilles Fallback zurück |

Fragen Sie `supported_kdf_names()` oder `kdf_capability_by_name(&name)` ab, bevor Sie eine verschlüsselte Datenbank öffnen, wenn Sie Aufrufern KDF-Optionen präsentieren:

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

Geschwistermodule unter `core.database.sqlite.native.encryption` decken Seitenauswahl, Schlüsselrotation und AEAD-Framing ab:

- **`encryption.policy`** — `EncryptionPolicy` wählt über `should_encrypt`, ob jede Seite (`EpEncryptAll`), Benutzerseiten `>= 2` unter Beibehaltung der Lesbarkeit des SQLite-Headers auf Seite 1 (`EpUserPagesOnly`) oder keine Seiten (`EpNone`) verschlüsselt werden.
- **`encryption.key_ring`** — `KeyRing` verfolgt aktives und historisches Schlüsselmaterial über Rotationen hinweg: `install` schließt das Gültigkeitsfenster des vorherigen aktiven Schlüssels und gibt eine monotone `key_id` zurück, `lookup` löst historische Schlüssel zur Entschlüsselung während der Rotation auf, und `retire` entfernt ausschließlich historische Schlüssel, während es das Zurückziehen des aktuell aktiven Schlüssels ablehnt.
- **`encryption.cipher`** — Implementierungen von `PageCipher` umfassen `null_cipher()` (Durchleitung mit 0 Byte Overhead), `aes_gcm_cipher(key)` (AES-256-GCM) und `chacha20_cipher(key)` (ChaCha20-Poly1305); beide rahmen Seiten als `nonce (12B) || ciphertext || tag (16B)` ein und melden `CeAuthFailure` bei falschen Schlüsseln oder manipulierten Bytes sowie `CeMalformedPage` bei abgeschnittenen Frames.

## Teststrategie je Schicht {#testing-strategy-per-layer}

| Schicht | Smoke (Typecheck bestanden) | Laufzeittests | Eigenschaftstests | Differentiell gegen C-SQLite |
|---------|-----------------------------|---------------|-------------------|------------------------------|
| L0 | ✓ (Kataloge je VFS-Methode) | ✓ `memdb_open_write_read.vr` | Gerüst vorhanden, noch kein Harness | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (einzelne Seite); Mehrseiten-Test auf Typecheck bestanden zurückgestuft (Interpreter-Leistung) | Journal-Replay-Vektoren | — |
| L2 | ✓ (Varint, Affinität, Sortierfolge, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | Varint-Roundtrip | Byte-Vektoren gegen C |
| L3 | ✓ | — | Gerüst vorhanden | — |
| L4 | ✓ (je Opcode) | — | — | — |
| L5 | ✓ (je SQL-Feature) | — | — | Engineübergreifende differenzielle SQL-Vergleichsfälle gegen C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Vergleich beobachteter Ergebnisse {#comparing-observed-results}

Der differentielle Komparator akzeptiert zwei `RunResult`-Werte und einen Vergleichsmodus.
Exakte Zeilen bewahren die Reihenfolge. Zeilenmengen-Äquivalenz erlaubt Umsortierung und
verlangt dieselbe Vielfachheit für jede Zeile. Fehlerklassen-Vergleiche verlangen, dass
beide Ausführungen die erwartete Fehlerklasse melden.

Für einen Seiteneffekt-Vergleich erstellen Sie die Beobachtung mit
`side_effect(changes, last_insert_rowid, pragmas_after)`. Jedes
`pragma_state(name, value)` erfasst eine beobachtete Einstellung. Der Komparator prüft
sowohl die Zähler als auch die beobachteten Namen und Werte, einschließlich wiederholter
Beobachtungen. Die Änderung einer Einstellung erzeugt selbst dann eine Abweichung, wenn
die Anzahl der Beobachtungen gleich bleibt.

### Erstellen der Bibliothek {#building-the-library}

Der Standardbibliotheks-Precompiler prüft die ausgewählten Quellmodule und senkt
Methodenrümpfe unter der strikten VBC-Richtlinie ab. Eine unaufgelöste Referenz in einer
Bibliotheksmethode muss in dem Modul behoben werden, das den Aufruf deklariert. Eine
fehlgeschlagene semantische Prüfung verhindert die Veröffentlichung des Bibliotheksarchivs.

## Siehe auch {#see-also}

- [`core.database`](./database) — Überblick über das Spindle-Framework, Fähigkeitsstufen,
  Verbindungspools und die öffentliche SQLite-API.
- [`core.database.postgres`](./database-postgres) — PostgreSQL-Treiber in reinem Verum.
- [`core.database.mysql`](./database-mysql) — MySQL-8-Treiber in reinem Verum.
- Der Katalog-Benennungswächter — ein CI-Test, der bei jedem Lauf
  `core/database/sqlite/native/` durchläuft und das Verdecken von Stdlib-Namen
  innerhalb von Katalogen verhindert
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
