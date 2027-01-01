---
title: Loom — Approfondimento sul motore SQLite
description: Architettura strato per strato di core.database.sqlite.native — dal VFS all'API pubblica, con suddivisione per moduli, flusso dei dati e invarianti degli strati.
status: partial
status_detail: "Anello 5 (domain). Gli strati nativi di SQLite da L0 a L7 dispongono di copertura di conformità nell'interprete su l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} e nei sottosistemi alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} e window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; la persistenza completa del pager multi-pagina, il ripristino su disco live e la validazione differenziale SQL cross-engine rimangono parziali."
sidebar_position: 2
locale: "it"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/it/docs/stdlib/database-sqlite-architecture"
---

# Loom — Approfondimento sul motore SQLite {#loom-sqlite-engine-deep-dive}

Questa pagina integra la panoramica ad alto livello in [`core.database`](./database)
con una dissezione strato per strato di ogni modulo sotto
`core/database/sqlite/native/l*`. Usala come ordine di lettura quando
inizi a studiare il motore stesso (a differenza della superficie dei cataloghi).

Il progetto si suddivide in otto strati, da L0 a L7, con due regole
rigide: ogni strato dipende solo dagli strati sottostanti e ogni strato
ha esattamente un'interfaccia stabile verso l'alto. I cataloghi si collocano
*a fianco* del motore — sono specifiche tipizzate consumate dallo strato
che possiede la funzionalità corrispondente, non fanno parte della catena di chiamata.

La suddivisione in strati (riepilogata qui affinché non servano riferimenti
esterni):

| Strato | Responsabilità | Contratto verso lo strato superiore |
|--------|----------------|-------------------------------------|
| L0 | VFS — apertura file / pread / pwrite / fsync / lock | I/O di pagina a livello di byte su un file virtuale |
| L1 | Pager — cache delle pagine, modalità journal (rollback o WAL), CRC | handle tipizzati `PageFrame` con garanzie di checksum |
| L2 | Codec dei record — varint, layout colonnare, affinità di tipo | codec dell'intestazione `SerialType` + regole di affinità/collation |
| L3 | B-tree — pagine di indice, bilanciamento, scansione di intervallo | `Btree` + `BtreeCursor` + helper per layout di cella/pagina |
| L4 | VDBE — interprete di bytecode, file dei registri | flusso di `Opcode` (`VdbeProgram`) → flusso di righe |
| L5 | Compilatore — SQL → programma VDBE | `VdbeProgram` da `Text` SQL |
| L6 | Sessione — stato multi-istruzione, savepoint, hook | vista `SqliteNativeConnection` con ambito di sessione |
| L7 | API pubblica — `Database`, `PreparedStatement` | la superficie a cui si collega ogni utente |

## Visione d'insieme {#bird-s-eye}

```text
                ┌──────────────────────────┐
                │  L7  API pubblica        │  Database, PreparedStatement
                │      (facciata)          │  open_*, query_*, transaction
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L6  Sessione            │  SqliteNativeConnection, SchemaCache,
                │      (stato per conn.)   │  ponte da/verso cursori L4
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L5  Frontend SQL        │  lexer→parser→AST→resolver
                │      (testo → bytecode)  │  →planner→codegen
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L4  VDBE                │  VdbeProgram, Register,
                │      (VM bytecode)       │  tabella Cursor
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L3  B-tree              │  Cursor, Page, Balance,
                │      (pagine con chiave) │  catena di overflow
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L2  Record              │  Varint, affinità di tipo,
                │      (codec di riga)     │  collation, modo strict
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L1  Pager               │  Attore, cache pagine,
                │      (pagine durevoli)   │  WAL + rollback journal
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L0  VFS                 │  VfsProtocol, MemDb,
                │      (byte grezzi)       │  Posix, Mock, locking, shm
                └──────────────────────────┘
```

Leggi dall'alto verso il basso per «qual è la superficie pubblica», leggi dal basso
verso l'alto per «cosa fa effettivamente una INSERT». Il resto di questo documento
percorre gli strati dal basso verso l'alto perché è l'ordine in cui le garanzie
si compongono.

## Avvio rapido {#quick-start}

Esercita direttamente il VFS in memoria dello strato L0 (`memdb_vfs`) insieme alla codifica varint dello strato L2 (`varint`) e all'inferenza dell'affinità di tipo §3.1 di SQLite (`affinity`):

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: codifica un rowid varint a 64 bit e inferisce le affinità di colonna di SQLite.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: scrive il varint codificato in un file VFS in memoria e lo rilegge.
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

## L0 — filesystem virtuale {#l0-virtual-filesystem}

**Responsabilità.** Nascondere il sistema operativo dietro un protocollo minimale
per l'archiviazione durevole di byte. Tutto ciò che sta sopra L0 dialoga sempre
ed esclusivamente con `VfsProtocol`. Questo strato NON conosce pagine, transazioni
o SQL — solo file e byte.

**Moduli in `core/database/sqlite/native/l0_vfs/`**

| File | Scopo |
|------|-------|
| `vfs_protocol.vr` | La definizione del protocollo `VfsProtocol` (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) più il campo di bit `OpenFlags`, l'enum `AccessKind`, `VfsError` |
| `file_vfs.vr` | Implementazione sincrona condivisa di VFS su file a supporto degli adattatori di piattaforma |
| `posix_vfs.vr` | Backend per Linux e macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); riesporta `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` su `core.sys.common` e moduli syscall/`libSystem` di piattaforma |
| `win32_vfs.vr` | Backend per Windows (`@cfg(target_os = "windows")`); riesporta `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Implementazione puramente in RAM per database `:memory:` ed esecuzioni DST. Archivio a blocchi allineati alla pagina; deterministico |
| `mock_vfs.vr` | Backend per l'iniezione di guasti (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — usato nei test di simulazione deterministica |
| `locking.vr` | La macchina a stati di locking a livello di file a cinque stati di SQLite (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) più gli offset di byte noti `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Segmenti dell'indice WAL locali al processo con mappatura delle regioni e lock consultivi |
| `clock.vr` | Superfici `xCurrentTime` / `xCurrentTimeInt64`; vedi il catalogo `vfs_xcurrenttime_api` |
| `registry.vr` | Registro dei VFS con nome (`sqlite3_vfs_register`); risolve la catena VFS all'apertura |
| `mod.vr` | Riesportazioni pubbliche |

`ShmSegment.map(index, size, extend)` restituisce una slice mutabile di una regione
da 32 KiB. Una nuova regione è azzerata. Quando la slice esce dallo scope, mappare
nuovamente lo stesso indice rivela i byte scritti attraverso di essa. Un indice
mancante con `extend=false` restituisce `NotFound`. Entrambe le implementazioni di
segmento mantengono le proprie regioni nella memoria del processo. `MappedFileShm`
registra anche il percorso VFS.

**Confine verso l'alto.** `SqliteFile` (un handle di file aperto) più l'istanza
`VfsProtocol`. L1 acquisisce entrambi al momento dell'apertura della connessione e
li mantiene per l'intera durata della connessione.

**Invarianti.**
- Un handle di file non sopravvive mai alla propria istanza VFS.
- Le transizioni di locking seguono la sequenza lineare in `locking.vr`;
  salti illegali (es. `SHARED → EXCLUSIVE` direttamente) restituiscono
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` deve produrre byte non deterministici per l'uso in produzione;
  il catalogo `vfs_xrandomness_api` classifica le sorgenti per qualità in modo
  che `PosixVfs` di produzione rifiuti entropia simulata o di bassa qualità.

**Controlli smoke a runtime.**
- `memdb_open_write_read` — apre un file in memoria, scrive 128 byte all'offset 0 e all'offset 4096, li rilegge entrambi byte per byte e chiude.

## L1 — pager (attore) {#l1-pager-actor}

**Responsabilità.** Trasformare l'archiviazione di byte grezzi in *pagine*
durevoli e transazionali. Possiede la cache delle pagine, il WAL o il rollback
journal e il ciclo di checkpoint. Tutto ciò che sta sopra L1 vede pagine — mai byte.

**Moduli in `core/database/sqlite/native/l1_pager/`**

| File | Scopo |
|------|-------|
| `pager.vr` | Superficie pubblica — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | Il pager viene eseguito come un attore supervisionato. I lettori concorrenti condividono uno snapshot; le scritture si serializzano attraverso la mailbox |
| `page_cache.vr` | Cache LRU di buffer di pagina di proprietà. I timbri di generazione invalidano le voci obsolete. Le pagine fissate (pinned) e le pagine sporche (dirty) correnti restano residenti finché non possono essere rilasciate. |
| `db_header.vr` | L'intestazione del file di database SQLite da 100 byte (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` all'offset 68, `user_version` all'offset 60, ecc.). Gli offset si agganciano ai cataloghi `application_id_pragma` e `user_version_pragma` |
| `recovery.vr` | Rilevamento di hot-journal e rollback all'apertura della connessione. Vedi il catalogo `hot_journal_detector` |
| `checkpointer.vr` | Ciclo di checkpoint in modalità WAL. Viene eseguito come attore fratello con contropressione tramite profondità della mailbox |
| `savepoint.vr` | Contabilità di SAVEPOINT / RELEASE / ROLLBACK TO all'interno del pager |
| `snapshot.vr` | Implementazione di sqlite3_snapshot_get / _open; si collega a `snapshot_get_open_api` |
| `wal_index.vr` | Sezioni hash dell'indice WAL `.shm` in memoria, intestazioni a doppia copia, marcatori dei lettori e tracciamento limitato del backfill |
| `wal_page_arena.vr` | Arena `PageSlab` con tag di generazione e `PageHandleMap` per i buffer di pagina del WAL |
| `wal_reader.vr` | Ricerca dei frame WAL vincolata allo snapshot e verifica del checksum |
| `wal_state.vr` | Transizioni di stato per conteggio dei frame, salt e backfill del WAL |
| `wal_writer.vr` | Accodamento di frame WAL, pubblicazione dei commit in `WalIndex`, reset con rotazione del salt e troncamento |
| `wal_pager.vr` | Pager supportato da WAL che combina buffering read-your-writes, snapshot congelati per i lettori e drenaggio tramite `CheckpointMode` verso il pager di base |
| `wal_actor_bridge.vr` | Ponte di messaggi `WalPagerActor` (`wal_pager_apply`, `wal_pager_apply_batch`) che espone `WalPager` sotto il protocollo attore del pager |
| `dst_wrapped_pager.vr` | Iniettore di guasti guidato da pianificazione `DstWrappedPager` (`FaultDiskFull`, `FaultPowerLoss` terminale) e hook di riapertura post-crash |
| `vfs_injection.vr` | Factory `VfsInjection` (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) per selezionare il VFS sottostante all'apertura del pager |
| `journal/wal.vr` | Checksum e formato su filo del WAL. Un'intestazione di file da 32 byte precede i frame, ciascuno con un'intestazione da 24 byte e una pagina di dati. |
| `journal/rollback.vr` | Layout del rollback-journal — codificato secondo `journal_header_api` |
| `mod.vr` | Riesportazioni pubbliche |

I cifrari di pagina in `native.encryption.cipher` usano una chiave a 32 byte.
AES-256-GCM e ChaCha20-Poly1305 codificano un nonce a 12 byte, i byte cifrati
della pagina e un tag di autenticazione a 16 byte. La decifratura restituisce
`CeAuthFailure` per una chiave errata o un tag alterato, e `CeMalformedPage` per
un frame troppo corto per contenere nonce e tag. La cifratura deriva il nonce dal
numero di pagina. Riscrivere la stessa pagina sotto la stessa chiave riutilizza
quel nonce, per cui questi costruttori richiedono una chiave nuova per tale riscrittura.

**Accesso alle pagine.** `pager_read` restituisce un `PageFrame` di proprietà. Usa
`page_number()`, `bytes()` e `is_dirty()` per ispezionare un frame. Per sostituire
una pagina, passa `PageFrame.new(number, data)` a `pager_write`. Le scritture
raggiungono il file del database durante `pager_flush` o `pager_commit`.

**Invarianti.**
- Un frame restituito da una lettura possiede l'immagine della propria pagina.
  Le successive sostituzioni nella cache e i checkpoint preservano i byte in quel frame.
- Il numero magico del WAL seleziona parole di ingresso little-endian o big-endian
  per due somme mobili a 32 bit. Il ripristino verifica i primi 24 byte dell'intestazione
  del file, poi i primi otto byte di ogni intestazione di frame e il contenuto della
  relativa pagina. Un writer riaperto riprende dall'ultimo commit verificato. [Formato file WAL di SQLite](https://www.sqlite.org/fileformat2.html#walformat)
- Il rilevamento dell'hot-journal viene eseguito prima della prima lettura a ogni apertura.

**Cataloghi che fissano il comportamento.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — codec dei record {#l2-record-codec}

**Responsabilità.** Codificare/decodificare il formato dei record di riga di SQLite.
Legge una sequenza di byte e produce una lista di valori di registro tipizzati; li
riscrive indietro.

**Moduli in `core/database/sqlite/native/l2_record/`**

| File | Scopo |
|------|-------|
| `record.vr` | Il parser/builder dell'intestazione del record; codici di tipo con prefisso varint seguiti dai byte grezzi del payload |
| `varint.vr` | Codec varint di SQLite (1..9 byte; bit alto di continuazione). Testato round-trip contro vettori C-SQLite in `varint_roundtrip.vr` |
| `affinity.vr` | Classificatore di affinità di tipo (TEXT / NUMERIC / INTEGER / REAL / BLOB); rispecchia il catalogo `affinity_matrix_api` |
| `type_coercion.vr` | Conversione implicita guidata dall'affinità (TEXT→NUMERIC per l'aritmetica; INTEGER→TEXT per la concatenazione); classificatore a 7 vie |
| `collation.vr` | Struct record `Collation` (`CollationKind`, `UserCollationFn`, `CollationRegistry`); include BINARY, NOCASE, RTRIM nell'albero |
| `strict.vr` | Applicazione dei tipi di colonna delle tabelle STRICT; rifiuta i valori che non corrispondono al tipo dichiarato |
| `mod.vr` | Riesportazioni pubbliche |

**Confine verso l'alto.** `SerialType`, `RecordError`, `encode_record_header`
e `decode_record_header` (più classificatori varint, affinità, collation e tipo
strict) — L3 e L4 memorizzano e decodificano i payload dei record all'interno delle celle del B-tree.

**Invarianti.**
- Round-trip: `decode_record_header(encode_record_header(ts))` recupera `ts`
  per ogni `List<SerialType>` valido (coperto dalla suite di proprietà dei record L2).
- Varint non produce mai una codifica più lunga di 9 byte; né mai più corta
  del minimo canonico.
- La modalità strict rifiuta un valore se e solo se la coercizione di affinità
  lo avrebbe modificato.

**Cataloghi che fissano il comportamento.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-tree {#l3-b-tree}

**Responsabilità.** Organizzare le pagine in strutture ordinate a chiave.
Possiede i cursori che scansionano in avanti / all'indietro / cercano per chiave,
più l'algoritmo di bilanciamento che divide e fonde le pagine su inserimento/cancellazione.

Moduli selezionati in `core/database/sqlite/native/l3_btree/`

| File | Scopo |
|------|-------|
| `comparator.vr` | Confronta rowid con segno a 64 bit e individua una chiave o la sua posizione di inserimento su una pagina |
| `btree.vr` | Superficie pubblica non generica `Btree` — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Operazioni ad alto livello `btree_seek`, `btree_insert_at_cursor` e `btree_delete_at_cursor` su pagine materializzate di `PageStore` |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (il ponte di lettura/scrittura delle righe `op_insert`/`op_delete`/`op_column`/`op_rowid` risiede in `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Discesa dalla radice alla foglia, ricerca binaria delle celle e navigazione in avanti/all'indietro nell'albero delle pagine |
| `page_layout.vr` | Il formato di pagina a 4 tipi di cella: leaf-table (0x0D), interior-table (0x05), leaf-index (0x0A), interior-index (0x02) |
| `balance.vr` | Il bilanciatore a 3 strategie (Quick / Deeper / Nonroot) secondo `btree_balance_strategy` |
| `overflow.vr` | Catena di overflow del payload di cella. Le soglie min/max-local corrispondono alla formula della specifica |
| `record_compare.vr` | Comparatore di record binario, NOCASE, RTRIM e DESC secondo l'ordinamento delle classi di archiviazione di SQLite |
| `integrity.vr` | Controlli strutturali su una pagina B-tree e un controllo separato sulla catena della free-list |
| `mod.vr` | Riesportazioni pubbliche |

`check_page(page_no, page_bytes, page_start)` segnala il numero di pagina per
un'intestazione o un array di puntatori troncato, un offset di intestazione non
valido o un puntatore di cella esterno alla regione di contenuto dichiarata. Un
tipo di pagina sconosciuto conserva il proprio byte grezzo. L'array di puntatori è
in ordine di chiave, quindi i suoi offset fisici possono aumentare o diminuire.
`check_tree` controlla la pagina radice fornita. `check_freelist` segue la catena
del tronco della free-list e confronta il conteggio con la lunghezza dichiarata.

**Confine verso l'alto.** `BtreeCursor` — una posizione con stato all'interno di un
B-tree; opaca alla VDBE eccetto che tramite le funzioni helper del cursore e il ponte L4.

`binary_search_cells` prende il conteggio delle celle di una pagina ordinata, un
target e una callback che legge la chiave della cella a un indice. In caso di
corrispondenza restituisce quell'indice con `Equal`. In caso di mancata corrispondenza
restituisce la prima cella maggiore con `Greater`, oppure il conteggio delle celle
con `Less` se il cursore appartiene oltre la fine. Una pagina vuota restituisce
indice zero con `Less`.

`materialize_page(bytes, db_header_offset, budget)` legge le celle su una pagina
B-tree. Costruisci `budget` con `compute_local_payload_budget(page_size, reserved)`
usando i valori dell'intestazione del database. Usa offset 100 per la pagina uno e
0 per le altre pagine. Il codec verifica la geometria fornita e conserva i byte
riservati alla fine di ogni pagina fisica.

`op_column` legge il record di tabella o di indice selezionato attraverso lo store
di pagine del cursore. Segue le pagine di overflow, rispetta i byte di coda
riservati e decodifica il testo con la codifica UTF-8, UTF-16LE o UTF-16BE
dell'intestazione del database. Un `NULL` SQL memorizzato rimane null in ogni colonna.
Usa `op_rowid` per leggere l'identificatore di riga con segno di una cella di
tabella. Pagine mancanti, record malformati e posizioni di cursore non valide
restituiscono errori di cursore.

`serialize_page` reimpacchetta una pagina materializzata alla sua dimensione
originale. Per una cella con payload di overflow, la cella materializzata contiene
i byte memorizzati su quella pagina e il puntatore a quattro byte alla prima pagina
di overflow. La lettura del resto del record richiede di seguire la catena di overflow.
La scelta della lunghezza del payload locale dipende sia dal tipo di pagina B-tree sia
dalla dimensione utilizzabile della pagina.
[Formato pagina B-tree di SQLite](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Una radice rimane al proprio numero di pagina esistente quando la sua altezza cambia.
`apply_balance_decision` sposta il contenuto del B-tree in un figlio allocato in
caso di crescita. Fornisci il buffer della pagina di destinazione quando il database
usa spazio riservato. In caso di contrazione, l'operazione segue l'unico figlio della
radice. Se il suo contenuto entra nella radice, il risultato contiene la radice
sostitutiva e il numero di pagina del figlio da ritirare. Se non entra, il risultato
non contiene modifiche alle pagine. Le scritture e i ritiri restituiti devono essere
applicati insieme in una transazione del pager. L'intestazione del database alla pagina
uno e i trailer di pagina esistenti restano nelle rispettive posizioni fisiche.
Un'estensione VFS che mantiene checksum o trailer autenticati gestisce le modifiche
richieste da tali trailer.

Le operazioni su cursore della VDBE `op_insert` e `op_delete` scrivono le celle
codificate di una foglia materializzata. Gli inserimenti richiedono una cella
completa nel formato su pagina di SQLite. Prima di sostituire la pagina, il writer
ne convalida la geometria, la posizione del cursore e lo spazio per il risultato.
La pagina uno conserva la propria intestazione del database e ogni pagina conserva
il proprio trailer riservato. Un'operazione che richiede una divisione, un fratello,
un aggiornamento del separatore padre o una modifica alla catena di overflow
restituisce un errore e lascia intatta la pagina memorizzata.

Il progetto del B-tree ha questi invarianti.
- La profondità del B-tree non supera mai `log_minfanout(table_size)`.
- Dopo `balance()`, tutte le pagine foglia hanno almeno il riempimento min-local
  oppure sono la radice.
- Le catene di overflow sono acicliche (verificato da `l3_btree/overflow.vr`).
- L'ordinamento delle celle è totale: `key(cell[i]) < key(cell[i+1])` secondo la
  collation della pagina.

**Cataloghi che fissano il comportamento.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Responsabilità.** Eseguire i programmi bytecode emessi da L5. È una macchina
virtuale a registri in forma SSA; `core/database/sqlite/native/l4_vdbe/opcode.vr`
definisce il suo set di istruzioni.

**Moduli in `core/database/sqlite/native/l4_vdbe/`**

| File | Scopo |
|------|-------|
| `program.vr` | Il contenitore `VdbeProgram` compilato — array di opcode, pool delle costanti, mappa dei parametri, descrittori dei cursori |
| `opcode.vr` | L'enum `Opcode`. Ogni variante porta codificati inline il proprio registro operando o destinazione di salto |
| `register.vr` | Il tipo di valore `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | La tabella dei cursori per istruzione — N slot indicizzati da `cur_idx`; fa da ponte verso i cursori L3 tramite `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Operazioni di cursore VDBE supportate da pagine (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) su `PageStore` di L3 |
| `cursor_btree_dispatch.vr` | Dispatcher di cursore a doppio backend (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) che instrada `CskBtree` verso `PageStore` e `CskEphemeral` verso lo store delle righe |
| `interpreter.vr` | Il ciclo fetch-decode-execute passo per passo. `step(&mut VdbeState) → StepResult` restituisce `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Ottimizzazione peephole a livello di bytecode; oggi inerte |
| `mod.vr` | Riesportazioni pubbliche |

`ABS` preserva la classe di archiviazione degli argomenti interi e reali. Per testo
e blob legge un prefisso decimale e restituisce un reale. Un argomento privo di
prefisso numerico produce `0.0`. Un NULL SQL produce NULL. La grandezza di
`-9223372036854775808` supera l'intervallo degli interi con segno, quindi
l'istruzione segnala `integer overflow`.

Le forme scalari di `min` e `max` restituiscono NULL se qualsiasi argomento è NULL.
Confrontano numeri, testo e blob nell'ordine delle classi di archiviazione di SQLite.
I confronti tra interi e reali conservano tutti i 64 bit dell'intero. Quando i
valori risultano uguali al confronto, `min` prende l'ultimo argomento e `max` prende
il primo. Ad esempio, `min(7, 7.0)` restituisce un reale e `max(7, 7.0)`
restituisce un intero.

Le funzioni scalari in `builtins.string_fns` preservano l'intero intervallo a 64 bit
con segno. Per un registro intero contenente `-9223372036854775808`, `sql_quote`
restituisce il testo decimale e `length` restituisce 20, includendo il segno meno.
In `builtins.datetime_fns`, `date_fn` rappresenta l'anno precedente all'anno zero
come `-0001`. Il formato `%Y` in `strftime` conta il segno all'interno della propria
larghezza di quattro caratteri e rappresenta quell'anno come `-001`. Sia `%s` sia
`unixepoch` danno `-1` per `1969-12-31 23:59:59.750`.

Il modulo autonomo `ssa.builder` costruisce un grafo del flusso di controllo da
istruzioni tipizzate. L'ID di valore zero è riservato e il primo valore nuovo ha
ID uno. Un valore espone il proprio ID e la propria specie dichiarata tramite `id()`
e `kind()`. `SsaProgram.value_count()` fornisce il successivo ID di valore. Un
blocco accetta istruzioni phi al proprio ingresso, istruzioni ordinarie nel corpo e
un terminatore, quindi un blocco vuoto contribuisce con un'istruzione a
`total_instr_count()`.

`Cfg.try_get_mut(id)` restituisce `None` per un blocco esterno al grafo. `get(&id)`
e `get_mut(&id)` richiedono un blocco esistente. La finalizzazione di un builder
controlla ogni successore e calcola le liste dei predecessori. Leggili tramite
`prog.graph().get(&id).predecessor_count()` e `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` legge i terminatori correnti e segue
gli archi verso i successori a partire dall'ingresso. Un blocco raggiungibile domina
se stesso. `immediate_dominator(&id)` restituisce `None` per l'ingresso, un blocco
irraggiungibile o un ID sconosciuto. Un blocco appare in `frontier_of(&id)` quando
`id` domina uno dei suoi predecessori raggiungibili e non domina strettamente il
blocco stesso. Un arco all'indietro può inserire l'intestazione di un ciclo nella
propria stessa frontiera. I blocchi irraggiungibili e gli ID sconosciuti hanno una
frontiera vuota e non dominano alcun blocco.

L'ottimizzatore SSA autonomo, `ssa.optimizer.optimize_ssa(&mut prog)`, ripete
l'eliminazione del codice morto (dead-code elimination) e il jump threading finché
entrambi i passaggi non riportano zero modifiche. I valori usati dalle righe risultato,
dalle callback, dalle condizioni di diramazione e dagli indirizzi di ritorno
mantengono vive le rispettive definizioni transitive, inclusi gli ingressi phi
portati attraverso i cicli.

Il jump threading ripiega una condizione intera sul ramo falso per zero e sul ramo
vero per qualsiasi altro valore. Una condizione null prende il ramo falso. Rimuovere
un arco rimuove anche il relativo ingresso da ogni phi nel blocco di destinazione.
Quando entrambi i rami puntano allo stesso blocco, l'ingresso condiviso rimane.
Il threading di una catena di salti vuota preserva il predecessore che fornisce
ciascun valore phi.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` assegna i registri alle definizioni
SSA ed emette destinazioni esplicite per entrambi i rami di una diramazione. Gli
ingressi phi vengono copiati insieme quando viene eseguito il relativo arco in
ingresso, inclusi gli archi all'indietro che scambiano due valori. Un operando non
definito o un ingresso phi mancante interrompe l'abbassamento (lowering). Il
convertitore rifiuta anche le istruzioni che non può eseguire, incluse le uscite
laterali dei cursori, le operazioni aggregate e i ritorni da subroutine.

**Confine verso l'alto.** `VdbeState` (program counter + file dei registri +
tabella dei cursori) più il driver `step()`. L6 chiama `step()` e ottiene
`Row(reg_start, n_cols)` per ciascuna riga risultato.

**Forma di StepResult** (rispecchiata nel catalogo `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // OP_Halt(0) raggiunto
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // confine di coroutine; il chiamante rientra
    | ExecError(code: Int, msg: Text);
```

**Invarianti.**
- L'interprete non va mai in panic su un programma malformato — riferimenti a
  registri non validi o salti fuori intervallo restituiscono `ExecError`.
- L'arresto con errore esegue sempre il rollback della transazione attiva
  (l'invariante risiede nel protocollo dell'attore di L1).

**Cataloghi che fissano il comportamento.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — frontend SQL {#l5-sql-frontend}

**Responsabilità.** Trasformare il testo SQL in un programma VDBE. La classica
pipeline a sei passaggi: **lexer → parser → AST → resolver → planner →
codegen**.

**Moduli in `core/database/sqlite/native/l5_sql/`**

| File | Scopo |
|------|-------|
| `lexer.vr` | Tokenizzatore DFA scritto a mano; produce `Token` con span; riconosce parole chiave, identificatori, letterali numerici, stringhe con apici singoli, identificatori con apici doppi, parentesi quadre, parametri (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | L'AST completo: `SqlStatement` (23 varianti: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / ecc.), `Expr` (19 varianti), `JoinClause` |
| `parser/stmt.vr` | Smistamento delle istruzioni di primo livello |
| `parser/ddl.vr` | CREATE / DROP / ALTER (tabella, indice, vista, trigger) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, composta) |
| `parser/expr.vr` | Parser Pratt per le espressioni; la tabella delle precedenze rispecchia `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Cursore di token con lookahead |
| `resolver.vr` | Risoluzione dei nomi: riferimenti alle colonne, alias di tabella, ricerca nello schema; produce un AST completamente risolto con affinità e tipi di colonna |
| `planner.vr` | Planner basato sui costi. Sceglie indice vs scansione, ordine di join, strategia di materializzazione. Rispecchia i cataloghi `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Analizzatore puro da predicato ad `AccessPlan` (`plan_access`, `full_scan_plan`, `RangeOp`) che seleziona ricerca per rowid, ricerca su indice (index seek), scansione di intervallo, scansione di copertura (covering scan) o scansione completa con predicati residui ricombinati |
| `plan_passes.vr` | Riscritture integrate di `PlanNode` (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) ed esecutore della pipeline a punto fisso |
| `cost_annotated.vr` | Wrapper di piano annotati con i costi che associano stime di selettività e di righe agli alberi `PlanNode` |
| `codegen.vr` | L'emettitore di codice. Visita l'AST risolto ed emette opcode con destinazioni di salto rilocabili |
| `compile.vr` | Driver di alto livello della pipeline — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Riesportazioni pubbliche |

`run_plan_passes(plan, standard_pipeline(), max_iter)` esegue le quattro riscritture
integrate su un `PlanNode` di proprietà. Restituisce il piano risultante e un
`PlanPassReport`. Il report conta le passate completate (`iterations`), le
singole chiamate di passaggio (`passes_run`) e le modifiche segnalate (`total_edits`).
Una passata con zero modifiche termina l'esecuzione. Il limite predefinito è otto
passate quando `max_iter` è zero o negativo. Ad esempio, due nodi `DISTINCT`
adiacenti con la stessa larghezza di riga diventano uno. Un `LIMIT` sopra `DISTINCT`
rimane sopra di esso, preservando quali righe si qualificano prima che si applichi il limite.

`standard_pipeline()` restituisce una `List<PlanPass>`. Le varianti di `PlanPass`
nominano ciascuna riscrittura integrata e `PlanPass.Custom` accetta una funzione
sincrona `PlanPassFn`. Le due implementazioni standard di `PlanPassSequence`
accettano una `List<PlanPass>` o una `List<PlanPassFn>`. Ciascun passaggio consuma
il `PlanNode` corrente e restituisce il piano successivo con il proprio conteggio
di modifiche.

Per una lista di funzioni, assegna alla callback il suo tipo `PlanPassFn` prima di
costruire la lista. Questo passaggio segnala sette modifiche a ogni chiamata, quindi
il limite di due passate produce quattordici modifiche segnalate.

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

Quando si effettua il matching di `Expr.ELit(SqlLiteral.LInt(value))` attraverso
un riferimento condiviso, `value` si riferisce al payload intero. Usa `*value` per
leggerlo. Ad esempio, un piano con righe `3` e `8` conserva `8` nella seconda riga
dopo l'eliminazione dei `DISTINCT` ridondanti. Su macOS nativo, usare il riferimento
direttamente in operazioni aritmetiche come `value + 0` può produrre un risultato errato.

L'API `planner_cost` accetta osservazioni per singole colonne. Crea un `TableStats`
con `table_stats_default(table_name, row_count)`, poi chiama
`record_column_distribution(column_name, distinct, null_rows)`. Entrambi i conteggi
devono essere non negativi. Il conteggio NULL può raggiungere il numero di righe della
tabella e il conteggio dei valori distinti può raggiungere il numero di righe non NULL.
Conteggi non validi restituiscono `false` e preservano le misurazioni precedenti. Le
stime di uguaglianza usano il reciproco di un conteggio di valori distinti positivo.
Un conteggio di valori distinti mancante o nullo usa la stima predefinita di 0.1. I moduli fratelli sotto `planner_cost` forniscono
stimatori di costo `AccessMethod` (`cost`: scansione completa, ricerca per rowid,
ricerca su indice, intervallo di indice, indice di copertura), combinatori di
selettività dei predicati (`selectivity`: `estimate`, `and_select`, `or_select`,
`not_select`, `estimate_conjunction`), ordinatori di join greedy e a programmazione
dinamica per N piccoli (`join_order`: `greedy`, `dp_choose`) e alberi strutturati
di piani di query (`explain`: `ExplainBuilder`). Il
compilatore SQL attualmente crea un catalogo di statistiche vuoto per ogni compilazione.

Per campioni STAT4 ordinati, `Stat4Histogram.estimate_lt(key)` restituisce il
conteggio registrato di righe strettamente inferiori a una chiave di campione esatta.
Tra due campioni, usa il numero di righe minori o uguali al campione precedente.
`estimate_range(lo, hi)` include l'estremo inferiore ed esclude l'estremo superiore.

Su una tabella rowid, un'uguaglianza su `rowid`, `_rowid_` o `oid` non oscurati può
usare una ricerca per rowid. Anche una singola colonna `INTEGER PRIMARY KEY` funge da
alias per il rowid. SQLite confronta questi identificatori ignorando la distinzione tra
maiuscole e minuscole ASCII. Quando un indice fornisce parte di una condizione `WHERE`,
il planner di accesso mantiene le restanti espressioni SQL nell'ordine sorgente, inclusi
i relativi operatori, i nomi qualificati delle colonne e le sottoquery.

**Confine verso l'alto.** `VdbeProgram` (un programma VDBE completo) più
`CompileError` (diagnostica strutturata).

**Cataloghi che fissano il comportamento.** `numeric_literal_parser_api`,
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

### Descrittori dei vincoli {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` definisce i record di schema per
CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY e colonne generate. I loro
campi sono pubblici. Usa `constraint_set_new()` per iniziare con liste di vincoli
vuote e una chiave primaria assente. Un descrittore CHECK, NOT NULL, UNIQUE o
PRIMARY KEY creato dal proprio costruttore inizia con `OcAbort`. Imposta il suo
campo `on_conflict` per selezionare un'altra politica.

Il modulo `constraints.conflict` analizza i cinque nomi di politica ASCII
ignorando la distinzione tra maiuscole e minuscole. Un nome sconosciuto produce
`Maybe.None`. `decision_for` mappa ABORT e FAIL a un errore di istruzione, IGNORE
a una riga saltata, REPLACE alla sostituzione e ROLLBACK al rollback della transazione.
Il modulo fratello `constraints.enforce` espone `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` e
`enforce_foreign_key`, restituendo `Maybe.None` quando il vincolo è soddisfatto
oppure `Maybe.Some(ViolationDecision)` instradato tramite la politica `OnConflict`
del descrittore (e `OcAbort` per le chiavi esterne).

### Operazioni ALTER TABLE {#alter-table-operations}

`core.database.sqlite.native.alter` separa la validazione dello schema dall'esecuzione.
Costruisci lo snapshot di validazione con `validator.snapshot_new()`, `column_shape`
e `table_shape`. Contrassegna una tabella popolata con `mark_non_empty()` in modo
che la validazione possa rifiutare una colonna `NOT NULL` aggiunta senza valore predefinito.

Passa un'operazione da `op` a `engine.engine_new`. A ogni `step`, fornisci lo
snapshot e un esecutore SQL. Il motore racchiude tra virgolette i nomi di tabelle
e colonne, raddoppiando le virgolette incorporate. Il suo esecutore restituisce
`Maybe.None` in caso di successo o `Maybe.Some(message)` in caso di fallimento.
Un'esecuzione riuscita produce un delta di schema. Un fallimento della validazione
salta l'esecuzione e un motore in stato terminale ignora ulteriori passaggi.
L'esecutore determina quali istruzioni SQL il database accetta.

Per un report di impatto, passa un delta e una lista di valori
`delta.dependent_object` a `delta.report_for`. Il report espone il numero di
oggetti interessati e registra i suggerimenti di riscrittura con `add_hint` e
`rewrite_hint_count`.

### Query di intervallo su R-tree {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` fornisce un indice spaziale autonomo
in memoria. Crea un albero con `tree.rtree_new(dimensions)` da una a cinque
dimensioni. Inserisci un ID di riga con un riquadro (box) della stessa dimensione.
Un inserimento con una dimensione non corrispondente o un riquadro vuoto fallisce
prima che l'albero venga modificato.

`search(&box)` restituisce gli ID di riga i cui riquadri si sovrappongono alla
sonda, inclusi i riquadri che ne toccano il confine. L'indice mantiene il riquadro
di delimitazione di ogni figlio quando i nodi si dividono o le righe vengono
cancellate. Una query costruita da predicati sulle coordinate fornisce dei candidati.
Ad esempio, una riga che deve iniziare a 1 o meno e terminare a 10 o più deve
contenere 1. Una sonda in 1 trova i candidati e il chiamante verifica entrambi
gli estremi prima di accettare una riga. Limiti incompatibili sullo stesso
estremo producono un risultato vuoto.

### Tabella virtuale con indice invertito FTS5 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` implementa lo stack di ricerca
full-text per tabelle virtuali su sette moduli:

- **`tokenizer`** — protocollo `Fts5VtabTokenizer` e quattro tokenizzatori
  integrati: `simple_tokenizer` (suddivisione su punteggiatura ASCII + case
  folding), `porter_tokenizer` (stemming dei suffissi), `unicode61_tokenizer`
  (consapevole di UTF-8 con rimozione opzionale dei diacritici) e
  `trigram_tokenizer` (3-grammi sovrapposti per la ricerca di sottostringhe).
- **`segment`, `index` e `merger`** — segmenti ordinati immutabili
  `(term → posting_list)` (`segment_from_tokens`, `segment_lookup`,
  `segment_merge`) organizzati per livelli all'interno di `Fts5Index`
  (`add_document`, `lookup` tra segmenti), con `compact_step` e
  `compact_to_fixpoint` che promuovono i livelli pieni per limitare il fan-out
  delle ricerche.
- **`query`, `dml` e `functions`** — parser a discesa ricorsiva ed esecutore
  per `MATCH` (`term`, frasi tra virgolette, `AND`, `OR`, `NOT`, `NEAR(N)`)
  con punteggio di rilevanza BM25 (`rank_bm25`, `bm25_for_row`), estratti
  `highlight` / `snippet` e recupero tramite `TombstoneSet` con `delete_row`
  e `optimize`.

## L6 — sessione {#l6-session}

**Responsabilità.** Stato per singola connessione — il file VFS aperto, l'handle
del pager, la cache dello schema, lo stato della transazione, la cache delle
istruzioni preparate.

**File selezionati in `core/database/sqlite/native/l6_session/`**

| File | Scopo |
|------|-------|
| `connection.vr` | Aggregato `SqliteNativeConnection`: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + raccolta di pragma per connessione |
| `statement.vr` | `PreparedStatement` possiede il programma compilato, lo stato di esecuzione e i binding dei parametri |
| `statement_lifecycle.vr` | Associa i valori, avanza attraverso le righe, ne ispeziona le colonne, reimposta o finalizza un'istruzione |
| `sql_value.vr` | Valori di prima classe per le classi di archiviazione `SqlValue`, tag `ColumnType`, coercizioni di tipo SQLite e helper UTF-16 |
| `sqlite_schema_parser.vr` | Decodifica righe `sqlite_schema` a cinque colonne in voci di catalogo `TableMeta` e `IndexMeta` |
| `statement_cache.vr` | Cache LRU limitata delle istruzioni preparate indicizzata per testo SQL e invalidata dalla generazione di `SchemaCache` |
| `schema_cache.vr` | Catalogo in memoria di tabelle / indici / trigger / viste; ricostruito su DDL; snapshot per transazione |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — sincronizzano le posizioni dei cursori attraverso transazioni multi-istruzione |
| `mod.vr` | Riesportazioni pubbliche |

Ogni connessione possiede le proprie callback di transazione e di riga. Un hook
di commit può restituire `CdAbort(reason)`. La connessione esegue il rollback,
chiama una volta il proprio hook di rollback e restituisce `IoFailure(reason)` al
chiamante. Una connessione con uno slot di commit vuoto procede con il commit.

`UpdateHook.on_update(op, db, table, rowid)` prende la proprietà dei nomi del
database e della tabella. Il ponte L6 consegna le modifiche registrate quando
un'istruzione completata pubblica le proprie righe. Una registrazione opaca in
`hooks_api.engine.HooksEngine` memorizza un handle numerico per i dati utente.
`install` restituisce l'handle precedente per quel tipo di evento. Il dispatcher
accetta un registro `HookCallbacks` contenente oggetti callback eseguibili.

Ogni connessione dispone di un registro sensibile alle maiuscole e minuscole per i
dati delle estensioni. Usa `connection.registry_mut().client_data_mut()` per
registrare un handle `Int64` con nome tramite
`sqlite3_set_clientdata(name, handle, destructor)`. Il distruttore è una funzione
opzionale `fn(Int64)`. Sostituire un handle, cancellarne il nome o distruggere
la connessione chiama quel distruttore una volta con l'handle rilasciato. Passare
zero cancella il nome. `sqlite3_get_clientdata` restituisce zero per un nome
mancante. Le nuove registrazioni segnalano gli errori di allocazione al chiamante.

`load_schema_from_rows` carica voci di tabelle e viste da righe `sqlite_schema` a
cinque colonne. Analizza l'istruzione CREATE memorizzata, verifica il nome e la
specie dell'oggetto e richiede una pagina radice positiva per una tabella e zero
per una vista. Le tabelle conservano le colonne analizzate, le chiavi primarie e
il DDL sotto il nome di schema fornito. Un'istruzione malformata o una voce di
catalogo incoerente incrementa il conteggio degli errori di parsing del report.

I binding posizionali partono da uno. `step_one` restituisce `SoRowReady` quando è
disponibile una riga. Leggi le sue colonne in base zero prima del passo successivo.
`column_value` restituisce un registro null fuori da quella finestra o per un
indice non valido. I nomi delle colonne e i tipi dichiarati sono disponibili prima
dell'avanzamento. Indici di metadati non validi restituiscono testo vuoto.

`reset(&mut stmt, false)` riavvolge l'esecuzione e mantiene i valori associati.
`reset(&mut stmt, true)` li reimposta a SQL NULL. `finalize` rilascia lo stato di
esecuzione e i binding. Ulteriori operazioni di bind, reset e finalize restituiscono
`LeAlreadyFinalized`, e `step_one` restituisce `SoErrored`.

`next_stmt.StmtList` tiene traccia degli handle delle istruzioni attive in ordine
di registrazione. Zero è riservato. `sqlite3_next_stmt(&list, 0)` restituisce il
primo handle, mentre passare l'ultimo handle o un handle sconosciuto restituisce
zero. Finalizzare un handle preserva l'ordine degli altri. `walk_all` visita ogni
handle attivo una volta.

`iter.collect_all` passa l'handle dell'istruzione alla callback di riga e
restituisce i contatori tramite `rows_yielded()`, `steps_taken()` e `busy_count()`.
Un esito busy termina questo tentativo di raccolta. Far avanzare un `StmtCursor`
terminale restituisce `RawMisuse` senza chiamare nuovamente l'host.

`ViewStore.lookup` restituisce una definizione di vista di proprietà. Modificare i
suoi alias lascia intatta la definizione memorizzata. `if_not_exists` preserva la
prima definizione in caso di duplicato e `names()` elenca le viste in ordine di
inserimento. `BuildManifest.has_feature` controlla il nome esatto della funzionalità
registrata nel manifest. `core.database.sqlite.native.distribution.features.feature_lookup` accetta varianti
di maiuscole/minuscole ASCII.

Il modulo `limits` fornisce un tracciatore di quote per i chiamanti che segnalano
l'utilizzo. Passa una dimensione, un limite e una politica a `policy_config`, poi
registra la configurazione con `LimitTracker.configure`. Un valore uguale al limite
è consentito. Oltre il limite, una politica permissiva registra e consente ogni
violazione, una politica rigida la nega e una politica con avviso morbido (soft-warning)
emette un avviso una volta prima di negare ulteriori violazioni in quella dimensione.
La riconfigurazione preserva il valore corrente e il conteggio delle violazioni.
`reset_running_values` azzera i totali di utilizzo. `rearm_soft_warn` azzera i
conteggi delle violazioni per le dimensioni con avviso morbido. Entrambe le operazioni
preservano il registro delle violazioni.

Il catalogo `attach_detach_api` traccia gli schemi ausiliari in memoria. Passa una
direttiva di proprietà a `AttachEngine.attach`. La ricerca con `get` e la rimozione
con `detach` usano lo stesso confronto ASCII insensibile alle maiuscole e minuscole.
Una ricerca riuscita prende in prestito l'alias originale, il nome del file e il
flag URI. I nomi `main` e `temp` sono riservati. Le operazioni rifiutate preservano
il catalogo e i relativi contatori.

Il modulo `hash_api.table` mappa nomi di identificatori a handle `Int64`. Converte
in minuscolo le lettere ASCII A–Z prima di ogni operazione sulla mappa e preserva
tutti gli altri caratteri. `find_value` e `remove` restituiscono `Maybe<Int64>`, in
modo che uno zero memorizzato sia distinguibile da una chiave assente. Sostituire un
handle lascia invariato il conteggio degli inserimenti. Una rimozione riuscita
incrementa una volta il conteggio delle rimozioni.

**Modalità di transazione.** `TxState` traccia `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Le transizioni corrispondono alla semantica classica di SQLite:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (riserva lock di scrittura)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (acquisisce lock esclusivo)
Deferred    ──prima scrittura▶ Immediate
Immediate   ──modifica schema▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Cataloghi che fissano il comportamento.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — API pubblica {#l7-public-api}

**Responsabilità.** La facciata sottile che vede un'applicazione. Mappa gli errori
di L6 in `DbError` rivolti all'utente, gestisce i controlli di capability
(`CmRead` / `CmWrite` / `CmAdmin`) e fornisce scorciatoie ergonomiche
`execute` / `query_first_row` / `query_all` al di sopra del ciclo
prepare-step-finalize.

**File.** `core/database/sqlite/native/l7_api/`.

| File | Scopo |
|------|-------|
| `database.vr` | Aggregato `Database`; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; la superficie ad alto livello |
| `transaction.vr` | Handle affine `SqliteTransaction` e `TxKind`. L'operazione con ambito `Database.with_transaction` e la sua sessione risiedono in `database.vr`. |
| `backup.vr` | Backup online — `BackupSession` affine, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook` e `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | `pragma_get` / `pragma_set` tipizzati su `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; wrapper tipizzati `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | I/O incrementale su BLOB — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, costruttori in memoria e su file, e restrizione delle capability |
| `hook_registry.vr` | Registro di callback indipendente con più sottoscrittori per evento |
| `capability.vr` | `ReadCap`, `WriteCap` e `AdminCap` |
| `mod.vr` | Riesportazioni pubbliche |

`hook_handle_registry_new()` crea un registro indipendente. Ogni registrazione
restituisce un handle con ambito limitato a quel registro. `is_live` e `unregister`
rifiutano handle provenienti da un altro registro anche quando entrambi hanno
emesso lo stesso numero di slot per lo stesso evento. La rimozione di un
sottoscrittore lascia validi gli altri handle. Le callback di commit vengono
eseguite in ordine di registrazione e qualsiasi veto annulla la decisione combinata.

`open_memory_readonly()`, `open_memory_readwrite()` e `open_memory_admin()`
restituiscono connessioni tipizzate con accesso rispettivamente in lettura,
scrittura e amministrativo. Gli equivalenti su file sono `open_typed_readonly(path)`,
`open_typed_readwrite(path)` e `open_typed_admin(path)` in `l7_api`. Un
amministratore può chiamare `demote_to_write()` o `demote_to_read()`. Un writer
può chiamare `demote_to_read()`. Ciascuna chiamata consuma la connessione e ne
preserva la sessione con la modalità più restrittiva. Un prestito condiviso
`as_untyped()` espone la stessa modalità a `ensure_writable()` ed `ensure_admin()`.
Una connessione in lettura restituisce `NotWritable` e `NotAdmin` da queste
verifiche. Una connessione in scrittura supera la verifica di scrittura e
restituisce `NotAdmin` dalla verifica amministrativa.

**Confine verso l'alto.** `Database`, `PreparedStatement`, `SqliteTransaction` (riesportato come `Transaction` da `core.database.sqlite`),
`BackupSession`, `PragmaValue` e `SqliteApiDbError`; gli otto protocolli di hook
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) risiedono in
`core.database.sqlite.native.ext.hooks`.

Il catalogo `open_v2.target.parse_target(filename, uri_enabled)` classifica un
nome vuoto come temporaneo e il nome esatto `:memory:` come in memoria. Con la
gestione URI abilitata, un prefisso `file:` in minuscolo seleziona un URI. Il
target restituito conserva il proprio testo UTF-8 originale, inclusi i caratteri di
escape e i parametri di query. `filename_api.filename.new_handle(path)` costruisce
i nomi convenzionali dei file accessori. Gli accessori `sqlite3_filename_*` in
`filename_api.engine` restituiscono testo di proprietà che resta utilizzabile dopo
che l'handle esce dallo scope.
[Nomi di file URI di SQLite](https://www.sqlite.org/uri.html) · [Target di apertura](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` riconosce le tre modalità di accesso di
SQLite `SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE` e
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Altre combinazioni di questi tre bit
restituiscono `AmInvalid`. `open_v2.flags.is_valid` rifiuta anche opzioni di mutex
o di cache mutuamente esclusive. Un `OpenResult.OrOpened` espone i campi `handle` e
`target`. Un `OpenResult.OrFailed` espone il `code` esteso e la `reason`.
`result_extended_code` restituisce zero in caso di successo e il codice numerico
esteso in caso di fallimento. [Flag di apertura di SQLite](https://www.sqlite.org/c3ref/open.html)

Gli accessori `filename_api.engine.sqlite3_uri_boolean` e `sqlite3_uri_int64`
restituiscono il valore predefinito del chiamante per una chiave mancante.
L'accessore intero accetta valori decimali con segno fino a entrambi i limiti di
`Int64` e parole esadecimali come `0xffffffffffffffff` (−1). Valori non validi o
in overflow restituiscono il valore predefinito. L'accessore booleano riconosce
`yes`, `true`, `on`, `no`, `false` e `off` indipendentemente dalle maiuscole/minuscole
ASCII. Quando il testo inizia con una cifra, il catalogo segue il proprio target di
compatibilità SQLite 3.45.0 e verifica il byte basso di un prefisso intero non
negativo che rientra in un `Int32`. Un prefisso numerico in overflow produce false.
Ad esempio, `22tail` è true e `256` è false. Il decodificatore autonomo
`uri_param_decode_api.decoder` usa le stesse conversioni.
[Valori dei parametri URI di SQLite](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` mappa i nomi degli schemi a
indirizzi di file opachi forniti dal chiamante. La registrazione duplicata preserva
l'indirizzo originale. La ricerca restituisce un handle di proprietà il cui
`file_ptr()` è zero per uno schema sconosciuto o un indirizzo zero registrato.
La rimozione di una registrazione lascia intatti i valori degli handle restituiti
in precedenza. Il VFS controlla la durata dell'oggetto file sottostante. [Registro degli oggetti file](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

Il catalogo `schema_version_api.engine.VersionEngine` modella il cookie dello
schema, la versione utente e l'ID applicazione come parole di intestazione con
segno a 32 bit. `bump_schema_version()` conta una modifica di schema scrivibile in
`ddl_commits()`. Il cookie va in wrap da 2147483647 a −2147483648. Un motore in
sola lettura preserva tutte e tre le parole e restituisce `SoReadOnly` da entrambi i
setter. In modalità scrivibile, un intero fuori intervallo passato a
`set_user_version` o `set_application_id` memorizza zero, rispecchiando
l'assegnazione PRAGMA decimale di SQLite.
[Intestazione del database SQLite](https://www.sqlite.org/fileformat2.html#the_database_header)

I motori autonomi `bind_blob_v2.engine` e `bind_text_v2.engine` tengono traccia della
specifica registrata presso ciascuno slot di parametro in base uno. In entrambi i
motori, `bound_size(index)` restituisce `Some(0)` per un valore associato di
lunghezza zero e `None` per uno slot vuoto o fuori intervallo. Per il testo, una
lunghezza registrata pari a `-1` richiede la terminazione NUL. Una nuova
associazione sostituisce quello slot e `clear(index)` svuota solo quello slot.
Un'associazione rifiutata incrementa `rejection_count()` e preserva il binding
precedente.

Il motore autonomo `bind_zeroblob.engine` memorizza la dimensione di ciascun BLOB
riempito di zeri in base al suo indice di parametro in base uno. `bound_size(index)`
restituisce `Some(0)` per un BLOB vuoto e `None` dopo aver cancellato quel parametro.
Una dimensione negativa a 32 bit con segno associa un BLOB vuoto. Con una
dimensione a 64 bit, `bind_with_budget` verifica il limite di lunghezza corrente
della connessione prima di sostituire il binding. Una richiesta eccessiva
restituisce `SQLITE_TOOBIG` e preserva il valore precedente.

La coda autonoma in `core.database.sqlite.native.unlock_notify` tiene traccia di
quali connessioni sono in attesa di ciascun bloccante. Registra una richiesta con
`UnlockNotifyEngine.sqlite3_unlock_notify`. Restituisce zero in caso di successo e
sei (`SQLITE_LOCKED`) se la richiesta creerebbe un ciclo di attesa. Passare
`cancel_request(blocked)` rimuove la registrazione di quella connessione.
`blocker_released` rimuove tutte le registrazioni per quel bloccante e restituisce
il loro conteggio. Le registrazioni per altri bloccanti restano in coda.

Su macOS, il codice nativo può restituire un `sqlite3_value_int64` errato dopo aver
impostato il sottotipo e i flag di binding su un valore intero. Una sequenza di
query su nome di schema, nome di file e sola lettura su un `DbHandle` autonomo
può anche terminare il programma nativo. L'interprete restituisce il payload intero
e completa queste query sullo schema.

Il contatore autonomo per connessione in `core.database.sqlite.native.changes.counter`
registra le scritture completate con `record_statement(direct_rows)`. Usa
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)` per includere nel
totale le scritture di trigger e chiavi esterne. Una lettura lascia intatto il
conteggio dell'ultima istruzione completata. Un aggiornamento successivo che
interessa zero righe lo imposta a zero. Usa `sqlite3_changes64` e
`sqlite3_total_changes64` dal modulo fratello `engine` per conteggi oltre
l'intervallo a 32 bit con segno. `snapshot_of` cattura insieme il conteggio
dell'istruzione, il totale e l'ultimo rowid inserito. [Conteggi delle istruzioni di SQLite](https://www.sqlite.org/c3ref/changes.html)
e [totali di connessione](https://www.sqlite.org/c3ref/total_changes.html).

I collettori autonomi in `core.database.sqlite.native.status` accettano eventi e
misurazioni dal proprio chiamante. `ProcessStatus.note_allocation` accetta la
dimensione richiesta e la dimensione addebitata dall'allocatore. Liberare tale
allocazione riduce sia i byte in uso sia il conteggio in sospeso. Leggere e
azzerare un contatore di processo restituisce il vecchio picco e avvia l'intervallo
successivo al valore corrente. I picchi delle richieste di allocazione e della
profondità del parser avviano l'intervallo successivo a zero. [Contatori di processo di SQLite](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

Il modello di allocazione in `core.database.sqlite.native.free_api` restituisce
handle opachi. `FreeEngine.sqlite3_msize` legge la dimensione richiesta di un handle.
`FreeEngine.snapshot()` restituisce nell'ordine i byte in sospeso, le allocazioni
riuscite, le liberazioni e i ridimensionamenti. Un ridimensionamento che supera il
limite rigido configurato preserva l'handle originale e la sua contabilità.

Il modello per connessione in `core.database.sqlite.native.db_release_memory_api`
conta sia gli slot lookaside occupati sia i byte rilasciabili della cache delle
pagine. `DbReleaseEngine.sqlite3_db_release_memory()` svuota entrambi. Leggi il
conteggio cumulativo dei byte con `released_bytes()`. Un secondo svuotamento lascia
invariato il conteggio finché non diventa disponibile altra memoria.

Il modello di verifica `cksm_file` registra il risultato di un controllo di pagina.
`CksmEngine.verification_status()` prende in prestito lo stato più recente. Passalo
a `status.is_ok` o `status.corrupt_count` per verificare l'esito. Un report con
pagine corrotte restituisce `SQLITE_CORRUPT` (11) e registra tali pagine.

Il motore autonomo `deserialize` rifiuta un'immagine vuota o una dimensione di
pagina non positiva. Su un'immagine non vuota con una dimensione di pagina positiva,
il flag di sola lettura ha precedenza sul flag ridimensionabile.

La politica dell'heap in `core.database.sqlite.native.soft_heap` traccia una sola
volta i byte in sospeso. Una soglia morbida attiva una callback di recupero.
L'allocazione può comunque riuscire quando la callback non libera nulla. Una soglia
rigida rifiuta un'allocazione che la supererebbe dopo il recupero. In caso di
rifiuto, l'utilizzo in sospeso diminuisce del numero di byte effettivamente recuperati.

In `memory_stats.engine`, `sqlite3_memory_highwater(&mut counter, true)` restituisce
il picco precedente e lo reimposta all'utilizzo corrente. Un argomento negativo a
uno dei due setter del limite dell'heap legge il limite corrente. [Limiti heap di SQLite](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
e [statistiche dell'allocatore](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` traccia un budget di byte fornito
dal chiamante. Crea un `ReleaseEngine` con `engine.new_engine()` e imposta i suoi
byte recuperabili con `set_reclaimable`. Un budget negativo diventa zero.
`request.from_int` crea una richiesta e tratta come zero i valori non positivi.
`sqlite3_release_memory(&request)` restituisce il minore tra il conteggio dei byte
richiesti e quello dei byte disponibili e deduce tale importo dal budget.
`released_bytes()` segnala i byte cumulativi rilasciati. `call_count()` include
le richieste che rilasciano zero byte.

Con 50 byte disponibili, una richiesta zero rilascia zero byte. Una richiesta
successiva da 20 byte rilascia 20 byte e ne lascia 30 disponibili.

`DbStatus.read` restituisce una coppia. Gli hit dell'allocazione lookaside e le
due ragioni dei miss compaiono nella sua seconda componente. Hit, miss e scritture
della cache del pager compaiono nella sua prima componente. `read_and_reset` azzera
il conteggio dell'evento selezionato e ne restituisce il valore precedente. Una
lettura della memoria continua a segnalare il conteggio dei byte attivi. Per gli
otto selettori di eventi in `StmtStatus`, entrambi i metodi restituiscono un singolo
conteggio. Azzerare il conteggio di ordinamento lascia intatto il conteggio delle
esecuzioni. [Contatori di connessione di SQLite](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
e [contatori delle istruzioni preparate](https://www.sqlite.org/c3ref/stmt_status.html).

Il registratore in memoria in `core.database.sqlite.native.session.recorder`
restituisce un `ChangeSet` da `take_changeset()` e avvia un nuovo insieme.
`entries()` prende in prestito gli eventi registrati in ordine. Ciascun `Change`
espone la propria operazione, il nome della tabella, la chiave primaria e i valori
vecchi e nuovi delle colonne. `iter()` restituisce una lista di eventi posseduta
in modo indipendente.

Passa un risolutore di conflitti mutabile a `session.apply.apply` per elaborare un
changeset. Le callback di archiviazione e il risolutore prendono in prestito
ciascun evento in ordine di registrazione. Un risolutore con stato può conservare
il nome della tabella o uno snapshot di proprietà e ispezionarlo dopo che il
changeset è uscito dallo scope. Il report conta gli eventi applicati, saltati e
sostituiti. Ciascuna decisione registra ciò che è accaduto a quell'evento, inclusa
l'omissione. Un annullamento si ferma prima dell'evento successivo.

Il produttore di replica mantiene una outbox separata per ogni replica registrata.
Confermare la ricezione di una posizione in coda rimuove il suo prefisso da quella
outbox. Una posizione futura viene rifiutata. Lo svuotamento di una replica lascia
le altre disponibili ai rispettivi consumatori. Il consumatore registra la posizione
e l'epoca dopo che l'applicatore di pagine fornito ha successo, in modo che una
scrittura fallita possa essere ritentata. I moduli fratelli della replica definiscono
le transizioni di promozione di `ReplicationRole` (`Primary ↔ Standby`,
`Replica → Primary`, `Standby → Primary | Replica`, con `Witness` bloccato), la
validazione dell'handshake (`protocol.validate_hello`) e il tracciamento della
gravità del ritardo di frame/tempo (`lag.LagTracker`).

`patch.from_changeset` della sessione proietta le colonne aggiornate in celle di
patch. Una cella contenente `None` preserva il valore memorizzato. Una cella
contenente `Some(Register.RNull)` scrive SQL NULL. In `session.combinator`,
`invert` inverte l'ordine degli eventi e scambia i valori vecchi e nuovi delle
righe, mentre `concat`, `strip_table` e `filter` compongono, potano e filtrano
per predicato i changeset in memoria.

Le funzioni SQL definite dall'utente e le estensioni cog caricabili risiedono
sotto `core.database.sqlite.native.ext`: `fn_flags` fornisce `flags_default`,
`flags_pure` (deterministico + innocuo) e `flags_random` (solo invocazione
diretta); `scalar` definisce `ScalarFn` e `ClosureScalar`; `aggregate` definisce
`AggregateFn` con `type State` associato (`CountAll`, `SumInt`, `MaxInt`,
`Concat`); `window` definisce `WindowFn` consapevole dei frame (`RowNumber` e
`WSum` scorrevole con supporto a `step_forward` e `step_back`); e
`loadable.LoadGate` protegge i punti di ingresso delle estensioni cog Verum
dietro un selettore esplicito di opt-in.

Le funzioni SQL integrate risiedono accanto a L4/L5 sotto
`core.database.sqlite.native.builtins`: `registry` è l'unica autorità per i
codici wire (`ScalarKind`, `kind_code`/`kind_from_code`, `kind_from_name`,
`Arity`, `AggregateKind`), e `dispatch.eval_scalar` instrada gli opcode VDBE
`ScalarFn` tramite chiamate qualificate verso `string_fns`, `numeric_fns`,
`math_fns`, `meta_fns` e `datetime_fns`, accanto ad `aggregate_fns`,
`window_fns` e `json_fns`/`json_path`. I selettori di funzionalità a tempo di
compilazione e i metadati di versione risiedono sotto
`distribution/{version, features, manifest}` (con `ENABLE_LOAD_EXTENSION`
disabilitato per impostazione predefinita), mentre le tabelle virtuali
integrate (`vtabs/{protocol, index_info, registry, generate_series, csv,
dbstat, json_each, pragma_table, rtree}`) implementano il protocollo sincrono
dei cursori sopra `Register`.

Le applicazioni possono anche registrare misurazioni in un `MetricRegistry` da
`core.database.sqlite.native.observability.registry` (utilizzando `MetricObsCounter`,
`MetricObsGauge` e `MetricObsHistogram` suddiviso in bucket di latenza da `metric`).
Il modulo fratello `exporter` fornisce `prometheus()` (formato testuale di
esposizione Prometheus), `json_lines()` (un oggetto JSON per metrica, preservando
virgolette, barre rovesciate, caratteri di controllo e Unicode) e `otlp()` /
`otlp_export` (record strutturati `OtlpDataPoint`). Per la correlazione degli
span, `observability.span` fornisce `TraceCtx`, `TracingSpan` e `BufferingSink`.

### Trigger, backup online e simulazione deterministica {#triggers-backup-dst}

Tre ulteriori sottosistemi modellano le politiche del ciclo di vita a runtime
accanto allo stack principale L0–L7:

- **Trigger (`core.database.sqlite.native.triggers`)** — `spec` modella
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) e `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) accanto ai predicati
  `has_old_row` / `has_new_row`; `store.TriggerStore` indicizza ed elimina i
  trigger per tabella ignorando la distinzione tra maiuscole e minuscole; e
  `fire` applica le regole di lookup OLD/NEW di `RowBinding`, la semantica di
  conflitto di `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` e i limiti di
  profondità di ricorsione (`check_fire`).
- **Backup online (`core.database.sqlite.native.backup`)** —
  `state.BackupEngineHandle` traccia le transizioni di copia delle pagine
  `BpInitialised → BpStreaming → BpDone | BpFailed` con rollback tramite
  `record_reread()` quando scritture concorrenti sporcano pagine già copiate;
  `policy` fornisce le strategie di regolazione del ritmo `UnlimitedThrottle`,
  `BoundedPagesThrottle` e `AdaptiveThrottle`; e `progress.ProgressTracker`
  emette snapshot di throughput/ETA e riepiloghi `render` su singola riga.
- **Simulazione deterministica (`core.database.sqlite.native.dst`)** —
  `seed.DstSeed` (xoshiro256** inizializzato con SplitMix64), `op.DbOp` /
  `DstOpStream`, `fault.FaultSchedule` (punti di guasto cercati con ricerca
  binaria con precedenza di `FaultPowerLoss`), `generator.DstGenerator`,
  `oracle.Oracle` di durabilità/atomicità (`oracle_replay`),
  `harness.DstHarness` (calcolo del taglio di durabilità e troncamento da
  crash) e `bridge.drive` (`op_to_sql` e driver di replay indipendente dallo
  storage). Finché non saranno disponibili l'iniezione di guasti VFS a livello
  di pager e il ciclo di alimentazione su file, `dst.bridge` opera in modalità
  di replay dell'esecuzione anziché in verifica completa di ripristino da crash
  su disco.

### Viste, statistiche, integrità, vacuum e oracolo differenziale {#maintenance-and-differential-subsystems}

Cinque ulteriori sottosistemi in puro Verum supportano le viste dello schema,
le statistiche del query planner, la manutenzione del database e i test
cross-engine:

- **Viste (`core.database.sqlite.native.views`)** — `spec.ViewDef` registra il
  SQL della vista, l'ambito temporaneo/di schema e l'arità opzionale degli
  alias di colonna; `store.ViewStore` fornisce la registrazione per connessione
  con rifiuto dei duplicati (`VseDuplicateName`) o idempotenza `IF NOT EXISTS`,
  ricerca, elenco dei nomi e semantica di eliminazione.
- **Statistiche del planner (`core.database.sqlite.native.statistics`)** —
  `stat1` modella le tabelle dei duplicati di prefisso `sqlite_stat1`
  (`Stat1Row.distinct_keys`, `is_unique_prefix`, ricerca in `Stat1Table`);
  `histogram` implementa gli istogrammi cumulativi di campioni `sqlite_stat4`
  (`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`);
  `analyze.AnalyzeEngine` guida la macchina a stati per tabella
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`;
  e `selectivity` converte i predicati `PredicateShape` in rapporti vincolati a
  `[0.0, 1.0]` tramite `combine_and`/`combine_or`.
- **Verifica di integrità (`core.database.sqlite.native.integrity`)** — `error`
  definisce una tassonomia `IntegrityError` a 15 varianti raggruppate in cinque
  classi `ErrorClass` (`EcStructural`, `EcBtree`, `EcRecord`, `EcForeignKey`,
  `EcIndex`); `mode` filtra gli errori in base a `CheckMode` (`integrity_check`,
  `quick_check`, `foreign_key_check`, `cell_size_check`); `report.IntegrityReport`
  conteggia le pagine visitate, le righe, il tempo trascorso e i conteggi per
  classe; ed `engine.IntegrityEngine` esegue la sequenza completa in sei fasi
  per `CmIntegrity` oppure il passaggio ridotto su pagine/B-tree per `CmQuick`
  e `CmCellSize`.
- **Vacuum e riduzione della free-list (`core.database.sqlite.native.vacuum`)** —
  `mode` codifica `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) e
  l'autorizzazione `mode_permits` sulle azioni `VacuumOp`;
  `incremental.IncrementalSession` svuota le pagine della free-list nell'ordine
  LIFO di SQLite fino a una quota limitata; `relocator.Relocator` mantiene
  mappature di pagina idempotenti `(src → dst)` e registri delle pagine
  eliminate per la riscrittura dei puntatori padre; ed `engine.Engine` guida il
  VACUUM completo attraverso
  `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Oracolo differenziale (`core.database.sqlite.native.differential`)** —
  `case` e `result` definiscono le azioni di preparazione `DifferentialCase`,
  le modalità di rigore `CaseMode` e gli snapshot di righe/effetti collaterali
  `RunResult`; `compare` abbina le osservazioni di Loom e del C-SQLite di
  riferimento attraverso `CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass` e
  `CmSideEffect`; e `oracle.DifferentialOracle` registra i risultati
  `CaseReport`, traccia `first_mismatch()` e formatta riepiloghi CI su singola
  riga.

### Autorizzazione, binding, esportazione, limiti, rendering SQL e transazioni {#operational-and-wire-subsystems}

Dieci sottosistemi operativi gestiscono il binding dei parametri delle
istruzioni, l'autorizzazione a tempo di compilazione, il parsing di URI e
codifiche, l'aritmetica data/ora, il rendering di EXPLAIN, le quote di risorse,
l'espansione/normalizzazione SQL, il dump/ripristino e le transazioni per
singolo schema:

- **Autorizzatore (`core.database.sqlite.native.auth`)** — `action` formatta e
  classifica tutte le 21 varianti di `AuthAction` (`is_dml`/`is_ddl`/`is_meta`/`is_read`);
  `decision` applica la precedenza `Deny > Ignore > Allow` di SQLite; e
  `dispatch` fornisce `Authorizer` con gli hook integrati `AllowAll` e
  `AuthReadOnly`.
- **Binding dei parametri (`core.database.sqlite.native.bind`)** — `error` mappa
  cinque varianti di `BindError` sui codici di stato SQLite (`25`/`21`/`18`/`5`);
  `param` modella `TypedParam`, incluso il lazy `TpZeroBlob(n)`;
  `index.ParamIndex` deduplica gli slot anonimi (`?`), numerati (`?N`) e con
  nome (`:x`/`$x`/`@x`); e `bindset.BindSet` applica i limiti con indice a base
  1, i controlli per istruzione occupata, i limiti di payload e la semantica
  `reset` rispetto a `clear` di SQLite.
- **Dump e ripristino (`core.database.sqlite.native.export`)** — `value`
  renderizza letterali SQL ed eleva `SqlValue` di L6 tramite `from_sql_value`;
  `schema_dump` emette DDL ordinato per dipendenze (`TABLE → INDEX → VIEW → TRIGGER`)
  filtrando per impostazione predefinita le tabelle interne `sqlite_*`;
  `data_dump` renderizza `DfInsert`, `DfCsv` conforme a RFC-4180 e `DfJsonl`
  con escaping; e `restore.RestoreEngine` suddivide le istruzioni rispettando
  virgolette e commenti per una riesecuzione rigorosa o permissiva.
- **Nomi di file URI e codifica del testo (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` esegue il percent-decoding degli URI `file:` e
  unisce le chiavi riconosciute (`vfs`, `mode`, `cache`, `psow`, `nolock`,
  `immutable`) in `UriParams`; `text_encoding/{kind, bom, detect_encoding}`
  rileva i BOM UTF-8/UTF-16LE/UTF-16BE e ripiega su euristiche basate su byte
  nulli in assenza di BOM.
- **Data/ora, EXPLAIN, quote, rendering SQL e transazioni (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` fornisce
  `DatetimeInstant` al millisecondo, conversioni in giorni giuliani, parsing
  ISO-8601 con offset, 14 modificatori e `strftime`; `explain` formatta tabelle
  di opcode VDBE e alberi indentati di piani di query; `limits.LimitTracker`
  applica sette soglie `LimitDimension` secondo le politiche
  `Permissive`/`SoftWarn`/`Strict` con un `BreachJournal`; `sql_render`
  implementa il rendering dei letterali, l'espansione dei segnaposto e la
  normalizzazione per la cache dei piani; e `txn.TxnEngine` traccia gli stati
  `TxNone`/`TxRead`/`TxWrite` per schema e `autocommit` di livello superiore.

### Concorrenza, locking, logging, profilazione, tabelle ombra e stato {#concurrency-logging-and-introspection-subsystems}

Nove ulteriori sottosistemi di runtime modellano l'accesso alle righe, i
protocolli di journal/lock, le primitive di concorrenza, i cataloghi ombra e la
telemetria:

- **Accesso alle colonne, completezza SQL e logging (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}` modella `ColumnSpecList`, le cinque classi
  di archiviazione di SQLite, le coercizioni best-effort
  `to_int64`/`to_double`/`to_text`/`to_blob` e `ResultRow`;
  `complete/{state, scanner, engine}` implementa `sqlite3_complete_bytes`
  attraverso virgolette, commenti e annidamento `CREATE TRIGGER ... BEGIN ... END;`;
  e `log/{level, record, sink, engine}` instrada notifiche, avvisi ed errori di
  `sqlite3_log` attraverso ring buffer limitati filtrati per soglia.
- **Modalità di journal e protocollo lockfile a intervallo di byte (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}` classifica tutte e sei le
  modalità di journal di SQLite (`delete`, `truncate`, `persist`, `memory`,
  `wal`, `off`) e deriva i passi di `TransitionPlan` con lock esclusivo per
  l'ingresso/uscita da WAL; `lockfile/{region, state, transition}` definisce gli
  offset dei lock a intervallo di byte a 1 GiB di SQLite (`PENDING_BYTE`,
  `RESERVED_BYTE`, `SHARED_FIRST`), il reticolo a cinque stati dei livelli di
  lock e i piani di transizione VFS validi sugli intervalli di byte.
- **Controllo della concorrenza (`core.database.sqlite.native.concurrency`)** —
  `busy` implementa `BusyPolicy` (`NoRetry`, `ConstantRetry`,
  `ExponentialRetry`); `deadlock.WaitForGraph` rileva iterativamente i cicli di
  attesa per le esecuzioni DST; `pool.DbConnectionPool` gestisce lease LIFO con
  contatori di sequenza ABA; `snapshot.SnapshotTable` traccia i watermark WAL e
  la compatibilità dello schema-cookie; e `thread_safety` contrassegna le
  connessioni come `SingleThread`, `MultiThread` o `Serialized`.
- **Profiler, cataloghi ombra e contatori di stato (`profiler`,
  `shadow_tables`, `status`)** — `profiler/{nodestat, opstat, session, report}`
  registra la latenza per nodo di piano e per opcode per i report
  `EXPLAIN ANALYZE`; `shadow_tables/{autoindex, master, sequence, temp}`
  rispecchia `sqlite_master`, `sqlite_temp_master`, `sqlite_sequence` e la
  generazione di `sqlite_autoindex_<table>_<n>`; e
  `status/{kind, counter, database, process, stmt}` implementa le API di stato
  di picco (high-water) di SQLite per processo, per connessione e per
  istruzione.

### Configurazione, indicizzazione spaziale, I/O incrementale, ripristino e indice WAL {#spatial-blob-recovery-and-config-subsystems}

Nove ulteriori sottosistemi modellano le tabelle virtuali di introspezione,
l'indicizzazione spaziale, i controlli di configurazione, l'I/O incrementale di
BLOB, il caricamento di estensioni, il ripristino massivo e la contabilità
dell'indice WAL in memoria condivisa:

- **Introspezione dello schema e helper per tabelle virtuali (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` modella
  i rapporti di riempimento e l'overhead per pagina (`DbStatTable`),
  `pragma_table_info`, `pragma_index_list`/`pragma_index_info`, i gruppi FK
  compositi di `pragma_foreign_key_list` e i cursori `generate_series` in
  streaming con stima del conteggio delle righe;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` fornisce
  `DistinctHint`, gli iteratori `sqlite3_vtab_in_first`/`_in_next`,
  `NoChangeSignal`, `OnConflictAction` e le dichiarazioni scalari
  esatte/variadiche di `OverloadRegistry`.
- **Geometria R-tree autonoma e configurazione del motore (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` fornisce predicati `BoundingBox`
  N-dimensionali, MBB di copertura dei nodi foglia/interni `RNode`,
  `quadratic_split` di Guttman, inserimento/ricerca/eliminazione in `RTree` in
  memoria e query di intervallo `QmIntersect`/`QmCovers`/`QmContainedIn`;
  `config/{global_op, db_op, value, engine}` codifica gli opcode
  `SQLITE_CONFIG_*` e `SQLITE_DBCONFIG_*`, le coercizioni tipizzate di
  `ConfigValue` e i controlli di fase pre-inizializzazione/esecuzione/arresto
  di `ConfigEngine`.
- **BLOB incrementali e caricamento di estensioni (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` gestisce gli handle `ro`/`rw`, i
  controlli sui limiti `(offset, length)`, `reopen` e la mappatura degli errori
  SQLite; `load_extension/{entry_point, policy, request, engine}` deriva i
  simboli predefiniti `sqlite3_<stem>_init`, separa gli interruttori
  `LoadExtPolicy` a livello C e a livello SQL, traccia `AutoExtensionRegistry`
  e filtra le richieste attraverso `LoadEngine`.
- **RBU, ripristino del database e stato dell'indice WAL (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` traccia le fasi di Resumable Bulk
  Update (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) e i contatori
  monotonici `BpProgress`; `recover/{config, stats, outcome, handle}` modella
  le opzioni `SQLITE_RECOVER_*`, `RecoveryStats` e gli handle di ripristino
  tramite URI/callback SQL; e `wal_index/{header, hash, reader, state}`
  implementa la serializzazione a doppia copia da 48 byte di `WalIndexHeader`,
  le tabelle pagina-a-frame `HashGroup` da 8192 slot, i limiti inferiori di
  checkpoint a cinque slot di `ReaderMarks` e la ricerca inversa multi-gruppo
  in `WalIndexState`.

### Ciclo di vita C-API, cataloghi di errori/risultati, frame di finestra e fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Undici ulteriori sottosistemi fissano le regole del ciclo di vita della C-API
di SQLite, i cataloghi del formato wire, la semantica dei frame di finestra e
gli harness di fuzzing:

- **Errori, modifiche alle righe e ciclo di vita di attesa/chiusura (`errors`,
  `changes`, `busy_timeout`, `close_api`)** — `errors/{code, message, engine}`
  modella i codici di errore primari ed estesi a 32 bit di SQLite, gli offset
  in byte di parsing, l'errno di sistema e gli helper `sqlite3_err*`;
  `changes/{counter, engine, snapshot}` traccia le mutazioni dirette e
  ausiliarie delle righe, i conteggi delle modifiche a 32/64 bit e i delta
  `ChangeSnapshot`; `busy_timeout/{handler, timeout, engine}` implementa la
  pianificazione progressiva dei tentativi di SQLite e la sostituzione del
  gestore di attesa (busy-handler) a singolo slot; e
  `close_api/{mode, state, engine}` modella `sqlite3_close` (`SQLITE_BUSY`)
  rispetto allo svuotamento zombie di `sqlite3_close_v2` fino a `CsClosed`.
- **Immagini in memoria e statistiche dell'heap (`deserialize`,
  `memory_stats`)** — `deserialize/{flags, image, engine}` gestisce i bitset
  `SQLITE_DESERIALIZE_*`, la paginazione `DbImage` a base 1, `SerializeEngine`
  con riempimento a zero e la precedenza in sola lettura di `DeserializeEngine`;
  `memory_stats/{counter, engine, release}` espone i limiti soft/hard dell'heap,
  la semantica di reset di `sqlite3_memory_highwater` e le quote di rilascio
  `RelaxationAttempt`.
- **Cataloghi di opcode/risultati VDBE e frame di finestra (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** —
  `opcode_catalog/{metadata, operand_shape, effects, error_codes}` congela i
  codici wire, i layout degli slot, gli effetti di purezza/DML/hoist e le
  mappature `OpcodeDbError`;
  `result_codes/{changeset, checkpoint, function, vtab}` raccoglie le costanti
  C-API per conflitti, checkpoint, flag delle funzioni e vincoli delle tabelle
  virtuali; e
  `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  valida i frame `ROWS`/`RANGE`/`GROUPS`, i limiti e le clausole `EXCLUDE`.
- **Harness di fuzzing e vettori di test canonici (`fuzz`, `test_vectors`)** —
  `fuzz/{mutation, corpus, crash, grammar, format, wal}` fornisce mutatori
  deterministici per grammatica SQL, byte del formato file e frame WAL su
  `DstSeed`, insieme a un `Corpus` con invecchiamento e a un `CrashBucket` con
  deduplicazione per firma;
  `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` fornisce
  vettori di test canonici del formato wire per varint, record, checksum WAL e
  celle B-tree.

### Backup C-API, streaming di sessione, estensioni, CTE e controllo VFS {#capi-session-extensions-and-vfs-control-subsystems}

Dodici ulteriori sottosistemi C-API modellano manutenzione incrementale,
binding di puntatori tipizzati, iterazione sui changeset, registrazione di
funzioni utente e collation, CTE, esecuzione tramite callback e controllo
dei file VFS:

- **C-API di manutenzione e checkpoint WAL (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  calcola i rapporti di pagine libere e invoca le politiche di recupero;
  `backup_api/{handle, outcome, request}` modella i budget di pagine di
  `sqlite3_backup_step`, le percentuali di avanzamento e i valori
  `BackupOutcome` ritentabili o terminali; e
  `checkpoint_api/{autoconfig, progress, request}` traccia le soglie di
  `sqlite3_wal_autocheckpoint` e i frame di backfill WAL rimanenti.
- **Binding di puntatori tipizzati e streaming di sessione (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  applica l'isolamento a base 1 con filtro per tag di
  `sqlite3_bind_pointer` / `sqlite3_value_pointer`;
  `changegroup/{group, ingest, outcome}` traccia input ed esiti della fusione
  di changeset associati allo schema; e
  `changeset_iter/{op, iter_state, apply}` modella tabelle di colonne
  `INSERT`/`UPDATE`/`DELETE`, stati dell'iteratore `SQLITE_ROW`/`SQLITE_DONE`,
  `FilterVerdict` e `ApplyFlags`.
- **Funzioni utente, collation e contesto di esecuzione (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  gestisce slot `AuxRegistry` per argomento, valori `FnResult` e il
  dimensionamento one-shot di `sqlite3_aggregate_context`;
  `create_collation/{spec, needed, outcome}` convalida la codifica e gli
  hook `sqlite3_collation_needed`; e
  `create_function/{kind, spec, outcome}` classifica callback scalari, di
  aggregazione e di finestra e verifica i limiti di `n_arg` (`-1..=127`).
- **CTE, `sqlite3_exec` e controllo dei file VFS (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}` traccia
  i suggerimenti `MATERIALIZED` / `NOT MATERIALIZED`, l'arità esplicita delle
  colonne e il rilevamento di CTE duplicate; `exec/{callback, row, engine}`
  modella `CallbackDecision`, colonne tipizzate `ExecRow` ed `ExecOutcome`; e
  `file_control/{opcode, request, result}` mappa i codici `SQLITE_FCNTL_*`,
  la scrivibilità e la propagazione a cascata `SQLITE_NOTFOUND` lungo la
  catena VFS.

### Ciclo di vita C-API, FTS5, pianificazione query, aritmetica e sottosistemi di integrità {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Diciassette ulteriori sottosistemi in puro Verum coprono nomi di file e ciclo di
vita C-API, controlli di archiviazione per freelist e hot-journal, superfici di
estensione e ranking FTS5, modelli di planner SQL, indici e DDL, oltre
all'aritmetica intera con controllo di overflow e alla scansione di integrità:

- **Nomi di file, ciclo di vita di istruzioni/allocatore e inizializzazione del
  runtime (`filename_api`, `finalize`, `free_api`, `get_table_api`,
  `initialize`)** — `filename_api/{filename, uri, engine}` deriva i file
  ausiliari `-journal`/`-wal`/`-mj` e implementa
  `sqlite3_uri_{parameter,boolean,int64,key}`; `finalize/{action, outcome}`
  modella `finalize`/`reset`/`clear_bindings` e la compressione dell'errore
  persistente dell'ultimo step; `free_api/{ptr, engine}` fornisce il
  tracciamento di `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` con
  preservazione degli handle in caso di OOM; `get_table_api/{matrix, engine}`
  costruisce tabelle `ResultMatrix` di dimensione `(nRow + 1) * nColumn`; e
  `initialize/{phase, engine}` guida l'avvio idempotente dei sottosistemi di
  `sqlite3_initialize`.
- **Registrazione di vtable FTS5 e ranking BM25 (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` codifica il controllo
  di versione `iVersion` in `Fts5Api` (`>= 3` per i tokenizer v2) e i registri
  di tokenizer e funzioni ausiliarie con verifica dei duplicati;
  `fts5_ranking_api/{params, score}` modella `Bm25Params` (`k1=1.2`, `b=0.75`),
  `idf_rank` monotono, `term_score` normalizzato per lunghezza e la polarità
  invertita di `bm25()` in SQLite.
- **Pianificazione query, join, DDL e metadati degli indici
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` seleziona
  `JsLeftThenRightFillup` per `FULL OUTER JOIN` e fissa i gate di
  riordinamento per join esterni/CROSS; `generated_col_api/{storage, spec}`
  separa le colonne generate `VIRTUAL` da quelle `STORED` che consumano spazio
  su disco; `having_clause_api/{reference, rule}` impone la legalità di
  `GROUP BY` e degli aggregati; `identifier_quote_api/{style, classify}`
  classifica i delimitatori di identificatori SQL-92, MSSQL e MySQL; e
  `index_key_sort_api/{nulls_policy, key_column}` insieme a
  `index_variants/{kind, descriptor, estimator}` modellano la risoluzione
  `NULLS FIRST`/`LAST`, la copertura delle colonne di indice e gli
  aggiustamenti di costo per tipo.
- **Geometria della freelist, rilevamento di hot-journal, aritmetica di
  overflow e scansione di integrità (`freelist_api`, `hot_journal_detector`,
  `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` calcola la capacità del tronco con intestazione
  a 8 byte / slot foglia a 4 byte; `hot_journal_detector/{signal, verdict}`
  classifica cinque stati di journal prima della lettura o del replay;
  `integer_overflow_api/{policy, arithmetic}` abbina i valori predefiniti
  `OpPromoteReal`/`OpWrap`/`OpError` a sonde esatte di overflow `Int64`,
  incluso `INT64_MIN`; e `integrity_walker_api/{finding, walker}` classifica i
  riscontri strutturali/logici e formatta i conteggi dei report di
  `PRAGMA integrity_check`.

### Interruzioni, vtable di I/O, JSON1/JSONB, parole chiave, limiti e sottosistemi di allocazione {#interrupt-json-keyword-and-allocator-subsystems}

Diciotto ulteriori sottosistemi in puro Verum coprono la cancellazione
cooperativa, i cursori di istruzione e le vtable di I/O del VFS, la superficie
di specifica JSON1/JSONB, i metadati delle parole chiave e dello schema SQLite,
i limiti a runtime, i registri di funzioni matematiche e gli hook per
allocatori personalizzati e fault injection:

- **Cancellazione, vtable di I/O, iterazione delle istruzioni e intestazioni di
  journal (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` guida il ciclo di vita
  della cancellazione `ItArmed` → `ItFiring` → `ItServed` e la cadenza dei tick
  VDBE; `interrupt_deadline/{deadline, engine}` aggiunge scadenze in
  nanosecondi a singolo scatto; `io_methods/{method_set, version}` valida le
  capability WAL e mmap v1/v2/v3 di `sqlite3_io_methods`;
  `iter/{outcome, cursor, collect}` incapsula gli esiti
  `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` in cicli `StmtCursor` e `collect_all`
  sicuri rispetto allo stato terminale; e
  `journal_header_api/{constants, header}` valida il magic number a 28 byte del
  rollback-journal, le dimensioni di pagina/settore in potenza di due e le
  lunghezze pre-sync `0xFFFFFFFF`.
- **Superficie di specifica JSON1 e JSONB (`json1_fn_taxonomy`,
  `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` cataloga tutte le 16 funzioni JSON1 e i
  limiti di arità; `json_each_api/{mode, row_shape}` modella gli output a 8
  colonne di `json_each`/`json_tree`; `json_path_api/{segment, path}` impone la
  buona formazione con sola radice `$` e le regole tra percorsi concreti e
  wildcard; `json_subtype/{tag, dispatch}` gestisce la propagazione del
  sottotipo `'J'` (`0x4A`); e `jsonb_binary_format/{element, header}` codifica
  e decodifica i 13 nibble degli elementi JSONB e le intestazioni di lunghezza
  inline da 1 byte o estese da 1/2/4/8 byte.
- **Parole chiave, metadati dello schema e registro matematico (`keyword_api`,
  `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** —
  `keyword_api/{table, engine}` espone `sqlite3_keyword_{count,name,check}`
  sull'elenco canonico delle parole chiave SQLite;
  `keyword_conflict_table/{class_, entry}` classifica le parole chiave
  completamente riservate, riservate per contesto e di fallback in base alla
  posizione grammaticale; `master_btree_meta/{meta, row}` mappa gli indici
  `MetaSlot` dell'intestazione (`0..7`, `15`) e le righe di `sqlite_schema` /
  gli autoindex interni; e `math_fn_package/{kind, registry}` registra le 30
  funzioni matematiche integrate di SQLite in 7 gruppi.
- **Limiti, lookaside, vtable di memoria personalizzate e fault injection di
  malloc (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` impone tutti i
  12 tetti rigidi `SQLITE_LIMIT_*` con semantica di interrogazione,
  abbassamento e clamp di `sqlite3_limit`;
  `lookaside_allocator_api/{config, stats}` modella slot lookaside da 120 KB,
  hit rate ed esaurimento; `mem_methods/{vtable, stats, engine}` verifica
  l'idoneità di `sqlite3_mem_methods` e il `default_roundup` a 8 byte; e
  `malloc_fault_injection/{schedule, engine}` guida pianificazioni
  deterministiche di ENOMEM `FsAfterNth`/`FsEveryNth`/`FsAlways`.

### Sottosistemi VFS/mmap, mutex, pager/pcache, suggerimenti del planner e preparazione {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Diciotto ulteriori sottosistemi in puro Verum coprono le politiche VFS in
memoria/mmap, l'astrazione di SO e mutex, le macchine a stati di pager/pcache,
le ottimizzazioni di barriere e prefissi del planner SQL, gli inventari dei
PRAGMA e la configurazione delle connessioni `sqlite3_prepare` / `open_v2`:

- **Politiche VFS in memoria/mmap, inizializzazione del SO e `open_v2`
  (`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** —
  `memdb_vfs_api/{policy, uri}` tiene traccia dei limiti di dimensione
  massima/immutabilità di memdb e degli URI `:memory:` / `file:/memdb`;
  `mmap_region_api/{policy, region}` impone i tetti `SQLITE_MAX_MMAP_SIZE` e il
  contenimento/sovrapposizione delle regioni; `os_init_api/{phase, engine}`
  guida `sqlite3_os_init` / `sqlite3_os_end`; e
  `open_v2/{flags, target, result}` valida i flag `SQLITE_OPEN_*`, risolve i
  tipi di target e incapsula gli esiti.
- **Astrazione dei mutex e registri delle istruzioni (`mutex`,
  `mutex_assertions`, `next_stmt`, `prepare`, `pragma_op_list`)** —
  `mutex/{kind, state, methods}` implementa gli 11 codici `MutexClass` di
  SQLite, lo stato di proprietà rapida o ricorsiva e
  `NoopMethods`/`TrackingMethods`; `mutex_assertions/{mode, engine}` modella le
  asserzioni di debug `sqlite3_mutex_held`/`notheld` rispetto ai no-op in
  release; `next_stmt/{stmt_list, engine}` attraversa le istruzioni attive della
  connessione; `prepare/{flags, request, result}` acquisisce i flag e gli esiti
  di `sqlite3_prepare[_v2|_v3]`; e `pragma_op_list/{category, names}` indicizza
  la tassonomia canonica dei PRAGMA di SQLite.
- **Macchina a stati del pager, pagine di overflow e stack pcache completo
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** —
  `pager_state_machine/{state, transition}` verifica gli invarianti di
  lock/scrittura in tutti i 7 stati del pager;
  `overflow_page_api/{layout, chain}` calcola le suddivisioni tra payload inline
  e di overflow e i conteggi delle catene; `page_struct/{extra, page}` modella
  l'allineamento `PCACHE_HDRSZ`; `pcache_api/{page_slot, cache, engine}`
  implementa il pinning LRU, il tracciamento delle pagine dirty e il
  troncamento; `pcache_dirty_list/{state, list}` gestisce la rimozione MRU/LRU
  delle pagine dirty; e `pcache_methods/{flags, vtable, engine}` controlla le
  richieste di allocazione di `sqlite3_pcache_methods2`.
- **Barriere sull'ordine dei join, indici parziali e ottimizzazione dei prefissi
  LIKE/GLOB (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` combina barriere di join rigide e di
  preferenza in un reticolo bitmap; `partial_index_api/{spec, applicability}`
  classifica l'implicazione degli indici parziali
  (`usable`/`unusable`/`inconclusive`); e `prefix_like_opt/{pattern, range}`
  estrae i prefissi privi di wildcard e calcola i limiti semiaperti `[lo, hi)`
  di scansione del planner.

### Sottosistemi di preupdate, formattazione/PRNG, regole del planner, risultati/RETURNING, R-tree e savepoint {#preupdate-planner-result-returning-and-savepoint-subsystems}

Diciotto ulteriori sottosistemi in puro Verum coprono hook di preupdate,
`printf`/PRNG/casualità di SQLite, callback di avanzamento della VM,
trasformazioni di sottoquery del planner, rebasing di sessione, CTE ricorsive,
rilascio di memoria, API di risultato delle funzioni/RETURNING, valori di riga e
rowid, metadati di geometria/indici R-tree e stack di savepoint:

- **Hook di preupdate, callback di avanzamento, rilascio globale della memoria e
  rebasing (`preupdate_api`, `progress`, `release_memory_global`, `rebaser`)** —
  `preupdate_api/{context, value_view}` modella i contesti di preupdate di
  rowid/colonna per `INSERT`/`DELETE`/`UPDATE` e le guardie di accesso alla
  vista dei valori `old`/`new`; `progress/{handler, tick, engine}` attiva
  callback periodici di avanzamento per opcode della VM e decisioni di
  interruzione; `release_memory_global/{request, engine}` guida la
  contabilizzazione del pool recuperabile di `sqlite3_release_memory`; e
  `rebaser/{config, handle, outcome}` gestisce configurazione, handle ed esiti
  del rebasing dei conflitti di sessione.
- **`printf` di SQLite, PRNG ARC4 e API di casualità (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` gestisce gli
  specificatori di conversione di SQLite (`%q`/`%Q`/`%w`/`%z`) con builder
  limitati e contabilizzazione; `prng/{seed, arc4, engine}` fornisce estrazioni
  deterministiche del keystream ARC4 e `reset_prng`; e
  `randomness_api/{request, engine}` traccia le transizioni no-op, reseed e
  riempimento di `sqlite3_randomness`.
- **Trasformazioni di sottoquery del planner e code delle CTE ricorsive
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}` regola
  il pushdown di WHERE attraverso barriere `LIMIT`/window/`DISTINCT`;
  `query_flattening_rule/{rule, context}` valuta le 21 condizioni di
  appiattimento delle sottoquery di SQLite;
  `query_invariant_hoist/{dependency, plan}` separa le espressioni invarianti di
  ciclo da quelle volatili per il sollevamento; e
  `recursive_cte_queue/{mode, queue}` traccia le code di lavoro BFS/DFS e la
  profondità di picco.
- **Risultati di funzione, `RETURNING`, valori di riga e rowid (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` gestisce payload `sqlite3_result_*`,
  sottotipi e sovrascritture che azzerano gli errori;
  `returning_clause_api/{spec, row, engine}` espande le proiezioni `RETURNING`
  (`*`/colonna/rowid/espressione) e valida l'arità delle righe emesse;
  `row_value_api/{shape, compare}` implementa controlli di arità delle tuple,
  confronti null-safe e logica trivalente `Tri`; e `rowid_api/{kind, policy}`
  classifica tabelle classiche, `INTEGER PRIMARY KEY`, `AUTOINCREMENT` e
  `WITHOUT ROWID` insieme ai relativi schemi di allocazione.
- **Metadati di geometria/indici R-tree e stack di savepoint (`rtree_geom`,
  `rtree_index_info`, `savepoint_ops_api`)** —
  `rtree_geom/{verdict, registration}` codifica la potatura dei sottoalberi
  `outside`/`partial`/`inside` e registri di callback geometrici deduplicati per
  `(name, kind)`; `rtree_index_info/{bbox, node}` calcola l'intersezione e
  l'estensione di riquadri di delimitazione N-dimensionali e le soglie di fanout
  delle pagine; e `savepoint_ops_api/{op, stack}` applica lo svolgimento di
  `BEGIN`, `ROLLBACK TO` e `RELEASE` su stack annidati di savepoint.

### Sottosistemi di scanstatus, schema/sessione, arresto, snapshot, sorter/heap e istruzioni {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Diciotto ulteriori sottosistemi in puro Verum coprono profilazione
`scanstatus_v2`, migrazione dello schema e contatori di versione dell'intestazione,
collegamento delle sessioni e denominazione delle tabelle virtuali shadow, arresto
ordinato del motore e clamping della sospensione, snapshot WAL e livelli di
isolamento, pressione soft-heap e ordinamento esterno, archivi SQLAR, introspezione
di aggregati/istruzioni, mappatura dei parametri, confronto di stringhe e record
di sub-journal:

- **Profilazione scanstatus, migrazioni di schema e contatori di versione
  dell'intestazione (`scanstatus_v2`, `schema_migration_state`,
  `schema_version_api`)** — `scanstatus_v2/{flags, fetch, reset}` modella i campi
  `SQLITE_SCANSTAT_*`, richieste di recupero complesse, controlli di forma dei
  valori e azzeramento dei contatori; `schema_migration_state/{phase, session}`
  traccia ricostruzioni dello schema in 7 fasi, fasi di lock in scrittura e
  avanzamento di righe/indici; e `schema_version_api/{counters, engine}` gestisce
  `schema_version`, `user_version`, numeri magici `application_id` e guardie di
  sola lettura/scrittura.
- **Handle di sessione, regole di collegamento e metadati shadow delle tabelle
  virtuali (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` guida il collegamento delle tabelle, 12
  operazioni dell'API di sessione ed esiti normalizzati;
  `session_attach_api/{mode, session}` applica il collegamento esplicito/totale/con
  filtro e salta tabelle virtuali e WITHOUT ROWID; e
  `shadow_vtab_meta_api/{fts5_family, rtree_family}` elenca i suffissi delle
  tabelle shadow FTS5 e R-tree e le relative regole di creazione.
- **Arresto ordinato, clamping della sospensione e API di snapshot/isolamento WAL
  (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` arresta i 5 sottosistemi in ordine inverso
  rispetto all'inizializzazione attraverso micro-passi di svuotamento/chiusura;
  `sleep_api/{request, engine}` gestisce richieste no-op e il clamping alla soglia
  minima di granularità; `snapshot_api/{handle, op, result}` ordina i watermark
  WAL e normalizza le operazioni `sqlite3_snapshot_*`; e
  `snapshot_isolation_api/{handle, level}` classifica le anomalie di lettura e
  l'identità degli snapshot per `READ COMMITTED`, `REPEATABLE READ` e
  `SERIALIZABLE`.
- **Pressione soft-heap, ordinamento esterno PMA, archivi SQLAR e sub-journal
  (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` traccia l'utilizzo massimo (high-water),
  i callback di pressione e l'ammissione con recupero/limite rigido;
  `sorter_api/{state, pma, engine}` gestisce run PMA con auto-spill e
  svuotamento tramite merge; `sqlar_api/{compress, entry}` decide le soglie di
  compressione e i rapporti di archivio per file/directory; e
  `subjournal_api/{mark, record}` calcola i conteggi di rollback dei savepoint,
  i marcatori di troncamento e gli offset su disco dei record di sub-journal.
- **Callback di aggregazione, introspezione delle istruzioni, slot dei parametri
  e confronto di stringhe (`stmt_aggregate_api`, `stmt_introspect`,
  `stmt_param_mapping`, `strcmp_api`)** — `stmt_aggregate_api/{callback, lifecycle}`
  traccia callback semplici rispetto a finestra `xStep`/`xFinal`/`xValue`/`xInverse`
  e righe di finestra attive; `stmt_introspect/{counter, flags, sql_view}` espone
  i contatori `SQLITE_STMTSTATUS_*`, i flag `busy`/`readonly`/`explain` e le viste
  SQL originale/espansa/normalizzata; `stmt_param_mapping/{form, mapping}` mappa i
  segnaposto `?`/`?NNN`/`:name`/`@name`/`$name` su slot in base 1; e
  `strcmp_api/{compare, glob, like}` fornisce confronti iterativi
  `stricmp`/`strnicmp`, `strglob` e `strlike` con escape.

### Sottosistemi di sottoprogrammi, suite di test, tracing, trigger, 2PC e unlock-notify {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Diciotto ulteriori sottosistemi in puro Verum coprono sottoprogrammi VDBE,
riflessione delle tabelle, slot per directory temporanee/dati, opcode di
controllo dei test, harness di test unificati, regole di downgrade della
modalità threadsafe, tokenizzazione SQL/FTS5, callback di trace v1/v2,
specifiche dei trigger, commit in due fasi (2PC), operazioni di rollback delle
transazioni, vincoli di unicità/FK, stili di lock Unix VFS, rilevamento dei
deadlock in unlock-notify e validazione di `UPDATE ... FROM`:

- **Sottoprogrammi VDBE, riflessione delle tabelle, percorsi temporanei e
  sicurezza dei thread (`subprograms`, `table_metadata`, `temp_path`,
  `threadsafe`)** — `subprograms/{program, recursion, registry}` traccia i
  sottoprogrammi di trigger/CTE, il rilevamento limitato dei cicli con
  `RecursionGuard` e l'invalidazione su `DROP TABLE`;
  `table_metadata/{column_info, query}` verifica la coerenza
  dell'autoincremento e deriva le affinità di tipo SQLite;
  `temp_path/{slot, engine}` applica il congelamento post-`sqlite3_initialize`
  sugli slot temporanei/dati; e `threadsafe/{mode, engine}` impone il modello di
  threading di SQLite con solo downgrade.
- **Opcode di controllo dei test, harness di test unificati e tokenizzatori
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}` classifica 29 opcode `SQLITE_TESTCTRL_*` in
  base alla sicurezza in produzione;
  `testing/{coverage, differential, dst, fuzz, test_vectors}` integra quote di
  copertura per fase, comparatori differenziali di rowset/errori, clock/scheduler/ledger deterministici, fuzzer
  `PropertyMutator` e vettori di byte; `token_kind_api/{kind, properties}`
  categorizza 13 classi di token del lexer SQL e gli intervalli di byte; e
  `tokenizer_interface_api/{method, token}` modella le modalità `xTokenize` di
  FTS5 e gli stream di token collocati nella stessa posizione.
- **Superfici di tracing v1/v2 (`trace`, `trace_v1_legacy`, `trace_v2_api`)** —
  `trace/{event, payload, handler}` compone bitset `TraceMask`, payload tipizzati
  stmt/profile/row/close e osservatori `TraceHandler`;
  `trace_v1_legacy/{kind, engine}` preserva gli hook deprecati `sqlite3_trace` /
  `sqlite3_profile`; e `trace_v2_api/{mask, callback, engine}` traccia le
  transizioni di abilitazione/disabilitazione di `sqlite3_trace_v2` e i
  contatori degli eventi consegnati rispetto a quelli scartati.
- **Trigger, 2PC, operazioni di rollback e vincoli di unicità/FK
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  modella i vincoli `BEFORE`/`AFTER`/`INSTEAD OF` tra viste e tabelle e la
  visibilità `OLD`/`NEW`; `two_phase_commit_api/{phase, coordinator}` guida le
  fasi di commit multi-DB con master/sub-journal e ripristino da crash;
  `txn_rollback_ops/{mode, op, outcome}` codifica il locking
  `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` e gli esiti delle transazioni; e
  `unique_constraint_api/{kind, fk_action, constraint}` cattura la semantica di
  `PRIMARY KEY`/`UNIQUE`, cinque azioni referenziali e i controlli di arità
  delle FK composte.
- **Stili di lock Unix VFS, controlli di deadlock unlock-notify e
  `UPDATE ... FROM` (`unix_vfs_lock_style`, `unlock_notify`,
  `update_from_api`)** — `unix_vfs_lock_style/{style, decision}` risolve il
  locking `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` a partire dalle capacità del
  filesystem e dagli override `unix-none`; `unlock_notify/{request, engine}`
  traccia i grafi waits-for, rifiuta i cicli diretti/transitivi con
  `SQLITE_LOCKED` (`6`) e sblocca i richiedenti in attesa al rilascio del
  bloccante; e `update_from_api/{source, spec}` verifica i tipi di sorgente e
  rifiuta gli aggiornamenti del target con self-join.

### Sottosistemi di upsert, modelli di valore/VDBE, invarianti, VFS/vtab, WAL2/checkpoint e WHERE/finestra {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Ventitré ulteriori sottosistemi in puro Verum completano la superficie del
catalogo `u..z` coprendo UPSERT, UTF-16, VACUUM INTO, modelli `sqlite3_value`
e dei registri, invarianti strutturali puri, API di versione/VFS/SHM, metadati
di viste/tabelle virtuali, pianificazione WAL2/frame WAL/checkpoint,
modellazione dei costi WHERE, percorsi VFS Win32, partizioni di finestra e
frame argv di `xFilter`:

- **UPSERT, UTF-16, `VACUUM INTO` e modelli `sqlite3_value` / dei registri VDBE
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  modella i target e le azioni `ON CONFLICT`; `utf16_codec/{byte_order, codec}`
  codifica/decodifica unità `u16` LE/BE e scambia le coppie;
  `vacuum_into_api/{mode, spec}` separa le ricostruzioni esclusive in-place da
  `VACUUM INTO` concorrente; `value_api/{datatype, value, engine}` e
  `value_dup_api/{handle, registry}` espongono le funzioni di accesso
  `sqlite3_value_*` e la duplicazione sicura contro double-free; e
  `vdbe_register_model/{kind, flags, cell}` impone bit di proprietà del buffer
  `MEM_*` mutuamente esclusivi.
- **Invarianti strutturali e registri di versione/VFS/SHM (`verify`,
  `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  fissa gli invarianti di ordinamento/riempimento dei B-tree, la validità
  dell'intestazione di file, i limiti di join/aggregazione, i reticoli di tag
  VDBE e il ripristino WAL; `version_api/{identity, compile_option, engine}`
  serve `sqlite3_libversion` e le opzioni di compilazione `SQLITE_*`
  insensibili a maiuscole/minuscole; `vfs_api/{entry, registry}` gestisce la
  registrazione VFS e la promozione del VFS predefinito;
  `vfs_xshm_methods/{method, lock_op}` valida gli intervalli di lock
  `SQLITE_SHM_*` a 8 slot; e `win32_vfs_paths/{kind, prefix}` gestisce la
  prefissazione dei percorsi lunghi `MAX_PATH` Win32 (`\\?\` / `\\?\UNC\`).
- **Varianti di viste e metadati/dispatch di tabelle virtuali
  (`view_variants_api`, `virtual_column_api`, `vtab_collation`, `vtab_in`,
  `vtab_module`, `xfilter_argv_api`)** — `view_variants_api/{scope, spec}`
  traccia gli ambiti di vista `main`/`temp`/allegati;
  `virtual_column_api/{kind, spec}` separa colonne normali, `HIDDEN` e generate
  `VIRTUAL`/`STORED`; `vtab_collation/{lookup, engine}` risolve le collation
  per singolo vincolo con fallback `BINARY`; `vtab_in/{mode, registry}` traccia
  gli stati di query/commit/revert di `sqlite3_vtab_in`;
  `vtab_module/{method_set, version}` valida gli slot obbligatori delle vtab e
  la coerenza di `iVersion` 1–4; e `xfilter_argv_api/{slot, frame}` controlla i
  frame di pushdown `LIMIT`/`OFFSET`.
- **Modalità WAL2 a doppio slot, layout dei frame WAL e piani di checkpoint
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** —
  `wal2_mode_api/{slot, engine}` coordina la rotazione `wal-0`/`wal-1` a
  singolo scrittore e lo svuotamento dei checkpoint;
  `wal_frame_layout/{constants, file_header, frame_header}` valida intestazioni
  di file da 32 byte, intestazioni di frame da 24 byte, magic, dimensioni di
  pagina e salt; e `walblock/{mode, result, engine}` costruisce piani passo per
  passo per checkpoint `PASSIVE`, `FULL`, `RESTART` e `TRUNCATE`.
- **Termini del planner WHERE, modellazione dei costi log-est e partizioni di
  finestra (`where_clause_term_api`, `where_loop_cost_model`,
  `window_partition_api`)** — `where_clause_term_api/{operator, term, clause}`
  classifica i termini sargabili, gli ambiti di cursore e le uguaglianze di
  join; `where_loop_cost_model/{logest, loop_}` calcola i costi di stima
  logaritmica a virgola fissa e la dominanza dei cicli; e
  `window_partition_api/{boundary, runner}` rileva i confini di partizione e
  traccia il conteggio delle righe per partizione.

### Sottosistemi di affinità, binding, bitvec, celle B-tree, changeset, checkpoint, collation e commit {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Ventidue ulteriori sottosistemi in puro Verum nel catalogo `a..c` coprono
l'affinità dei tipi SQLite, le restrizioni di `ALTER TABLE`, `ATTACH`/`DETACH`
e gli hook di authorizer, il binding di parametri/blob/testo/zeroblob, i bitvec
del pager e le intestazioni delle celle B-tree, le politiche di applicazione e i
codici operativi dei changeset, gli intervalli di checkpoint, i checksum di
file, gli slot client-data, le collation, le funzioni di accesso per origine di
colonna e UTF-16, le notifiche di commit a due fasi, i cataloghi delle opzioni
di compilazione e l'inferenza delle colonne di `CREATE TABLE`:

- **Affinità, modifica dello schema, `ATTACH`/`DETACH` e hook di authorizer
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` implementa
  le regole di affinità SQLite §3.1 insensibili a maiuscole/minuscole, la
  compatibilità STRICT e le priorità di coercizione;
  `alter_table_api/restriction` classifica i rifiuti di modifica dello schema
  per `ADD COLUMN` e `DROP COLUMN`; `attach_detach_api/{directive, engine}`
  impone gli alias riservati `main`/`temp`, i limiti di allegato e le ricerche
  insensibili a maiuscole/minuscole; e `authorizer_api/{decision, engine}`
  modella i verdetti bloccanti in fase di prepare `SQLITE_OK`/`DENY`/`IGNORE` e
  lo stato degli slot.
- **Binding di parametri, blob, testo e zeroblob (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` valida dimensioni di blob v1 a 32 bit
  (`INT32_MAX`) e v2 a 64 bit e mappa le violazioni su
  `SQLITE_RANGE`/`MISUSE`/`TOOBIG`; `bind_parameter_api/{descriptor, table}`
  mappa i parametri `?`/`?NNN`/`:name`/`@name`/`$name` su slot in base 1;
  `bind_text_v2/{spec, engine}` impone conteggi pari di byte per i binding
  UTF-16; e `bind_zeroblob/{spec, engine}` limita le dimensioni v1 negative a
  blob di lunghezza zero e applica i limiti `LimitBudget` della connessione ai
  binding v2.
- **Bitvec e parsing delle celle B-tree (`bitvec_api`, `bitvec_test_api`,
  `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}` modella foglie da
  512 byte (4096 bit), nodi hash da 125 voci e promozione a 126 elementi verso
  nodi interni; `bitvec_test_api/{bitvec, harness}` guida le sequenze
  set/clear/reset su `PagerBitmap` arrotondata al byte con contatori di
  duplicati/mancate corrispondenze; e `btree_cell_parse_api/{cell_kind, parsed}`
  valida i byte di tipo pagina (`0x0D`/`0x05`/`0x0A`/`0x02`), le catene di
  overflow e gli invarianti strutturali.
- **Politiche/opcode dei changeset, checkpoint, checksum e client data
  (`changeset_apply_policy`, `changeset_op_codes`, `checkpoint_frame_range`,
  `cksm_file`, `client_data`)** — `changeset_apply_policy/{flags, policy}`
  traccia i bit `SQLITE_CHANGESETAPPLY_*` e gli esiti per singolo conflitto;
  `changeset_op_codes/{conflict, row_op}` mappa i motivi di conflitto (1–5), le
  disposizioni (`OMIT`/`REPLACE`/`ABORT`) e le operazioni di riga
  (`INSERT`/`UPDATE`/`DELETE`); `checkpoint_frame_range/{range, session}`
  svuota intervalli inclusivi di frame in base 1 attraverso le fasi di copia,
  sincronizzazione, troncamento e completamento; `cksm_file/{status, engine}`
  guida i passaggi sui byte riservati e sul rilevamento della corruzione di
  `SQLITE_FCNTL_CKSM_FILE`; e `client_data/registry` conserva slot di handle
  denominati per connessione con distruttori di rilascio.
- **Collation, metadati di colonna/UTF-16, commit a due fasi, opzioni di
  compilazione e valori predefiniti di `CREATE TABLE` (`collation_policy_api`,
  `column_origin`, `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`
  implementa `BINARY`, `NOCASE` con case-folding ASCII e `RTRIM` con rimozione
  degli spazi finali; `column_origin/{info, engine}` e
  `column_text16/{view, engine}` espongono i metadati sull'origine delle
  colonne e le funzioni di accesso UTF-16 per byte e unità di codice;
  `commit_phasetwo/{phase, engine}` traccia le transizioni di stato di
  `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`);
  `compile_option_detail/{category, flags}` indicizza i flag di compilazione
  noti `SQLITE_*` in modo insensibile a maiuscole/minuscole; e
  `create_table_default_cols/{implicit, infer}` gestisce gli alias
  `rowid`/`_rowid_`/`oid` e la disambiguazione `_N` delle collisioni in
  `CREATE TABLE ... AS SELECT`.

### Sottosistemi per riferimenti cross-DB, vtab CSV/dbpage/declare, handle DB, DQS, EQP/EXPLAIN, planner di espressioni e codici estesi {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Ventuno ulteriori sottosistemi in puro Verum completano il catalogo multi-file
`c..e` coprendo la risoluzione degli schemi cross-database, le dichiarazioni di
vtab CSV/`sqlite_dbpage`/vtab, gli hint dei cursori, i metadati degli oggetti
file e degli handle DB, il rilascio della memoria lookaside, i valori
predefiniti, le chiavi esterne differite, i distruttori di binding, le stringhe
tra virgolette doppie, la pianificazione di rimozione dei moduli, la
formattazione di `EXPLAIN`/`EXPLAIN QUERY PLAN`, i callback di riga di exec,
constant folding/decorrelazione/indicizzazione/precedenza delle espressioni e
la proiezione dei codici di risultato estesi:

- **Riferimenti cross-DB, hint dei cursori, handle DB, oggetti file e rilascio
  della memoria (`cross_db_ref_api`, `cursor_hint_codes`,
  `database_file_object`, `db_handle`, `db_release_memory_api`)** —
  `cross_db_ref_api/{reference, resolver}` risolve tabelle qualificate e non
  qualificate nell'ordine `main → temp → attached`;
  `cursor_hint_codes/{flag, hint}` codifica i bit `BTREE_*` di ricerca/carico
  massivo e gli hint di intervallo/flag; `database_file_object/{handle,
  registry}` e `db_handle/{handle, engine}` espongono le mappature
  schema-su-file e le funzioni di accesso
  `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`; e
  `db_release_memory_api/{lookaside, engine}` svuota gli slab lookaside a
  dimensione fissa insieme ai byte rilasciabili della cache delle pagine.
- **Opzioni/guardie/dichiarazioni delle tabelle virtuali e piani di rimozione
  dei moduli (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`,
  `drop_modules`)** — `csv_vtab_api/{options, schema}` modella le opzioni di
  delimitatore/virgolette CSV e l'inferenza `CREATE TABLE x(c0 TEXT, ...)`;
  `dbpage_vtab_api/{row, write_guard}` applica le guardie di scrittura per
  sola lettura, `writable_schema` sulla pagina 1 e transazione attiva;
  `declare_vtab_api/{declaration, engine}` valida le dichiarazioni `CREATE`
  delle tabelle virtuali; e `drop_modules/{keep_list, plan}` partiziona i
  moduli registrati in insiemi da mantenere e da rimuovere attorno a
  `recommended_safe_keep`.
- **Valori predefiniti, chiavi esterne differite, distruttori e stringhe tra
  virgolette doppie (`default_value_api`, `deferred_fk_api`, `destructor_api`,
  `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`
  distingue le costanti di runtime `CURRENT_*`, i letterali e le espressioni
  non consentite in `ADD COLUMN`; `deferred_fk_api/{constraint_mode,
  violation_set}` traccia l'applicazione delle chiavi esterne a livello di
  istruzione rispetto al commit e il conteggio delle violazioni pendenti;
  `destructor_api/{kind, engine}` modella i puntatori
  `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` e il conteggio delle
  invocazioni; e `double_quoted_string_api/{context, resolver}` applica le
  regole di fallback DQS difensive/legacy rifiutando il DQS legacy in `PRAGMA`.
- **Output dei piani di query / opcode, callback di exec e codici di risultato
  estesi (`eqp_node_emitter`, `exec_row_callback`, `explain_opcode_dump`,
  `extended_codes`)** — `eqp_node_emitter/{node, render}` traccia le profondità
  dei nodi `EXPLAIN QUERY PLAN` in modo sicuro rispetto ai cicli e renderizza
  alberi indentati con `|--`; `exec_row_callback/{row, verdict}` verifica
  l'arità della riga di callback e mappa i valori di ritorno diversi da zero su
  `SQLITE_ABORT` (`4`); `explain_opcode_dump/{row, formatter}` formatta le
  righe `EXPLAIN` a otto colonne delimitate da pipe; e
  `extended_codes/{state, engine}` proietta i codici di errore estesi oppure li
  maschera al loro codice primario a 8 bit quando disabilitati.
- **Constant folding, decorrelazione, indici di espressione e precedenza degli
  operatori (`expr_const_folding`, `expr_decorrelation`, `expr_index_api`,
  `expr_precedence_api`)** — `expr_const_folding/{level, classify}` valuta il
  reticolo di estremo inferiore a quattro livelli per il constant folding e
  l'idoneità all'hoisting dal ciclo di righe; `expr_decorrelation/{position,
  eligibility}` classifica i verdetti di decorrelazione per sottoquery
  semi-join, anti-semi-join, scalari e nella clausola `FROM`;
  `expr_index_api/{expr_key, spec}` separa indici semplici, misti e puramente
  di espressione; e `expr_precedence_api/{op, level}` codifica i 32 operatori
  di espressione di SQLite su 11 livelli di precedenza con associatività
  sinistra/destra/non associativa.

### Flag VFS e cataloghi a singolo file `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

Cinque cataloghi di flag VFS L0 e trentaquattro cataloghi a singolo file `a..c`
estendono la conformità nell'interprete alle maschere di bit della C-API di
SQLite, ai gate PRAGMA, alle regole di bilanciamento/seek dei B-tree, alle
funzioni di accesso a parametri/colonne e ai valutatori di espressioni SQL:

- **Cataloghi dei flag VFS L0 (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — codificano `SQLITE_ACCESS_*`, le classi di
  dimensione di scrittura atomica `SQLITE_IOCAP_*`, le transizioni di upgrade
  §7.4 di `SQLITE_LOCK_*`, `SQLITE_SHM_*` a 8 slot / arrotondamento delle
  regioni a 32 KiB e le maschere di bit `SQLITE_SYNC_*`.
- **Cataloghi di aggregazione, binding, backup, autoincrement e Bloom
  (`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`,
  `autoincrement_register_api/register_`, `backup_attach_api/init_spec`,
  `bind_clear_api/engine`, `bind_parameter_count_api/count`,
  `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`,
  `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`,
  `clear_bindings_api/clear`)** — fissano l'allocazione degli slot di
  aggregazione, il dispatch `xStep`/`xFinal`/`xValue`/`xInverse` delle funzioni
  finestra, i limiti superiori monotonici di `AUTOINCREMENT`, i controlli sugli
  handle di inizializzazione del backup, le regole di conteggio/indice/nome/
  azzeramento/distruttore di puntatore dei parametri e le euristiche FPR dei
  filtri di Bloom.
- **Bilanciamento/seek dei B-tree, backoff busy e tabella virtuale `carray()`
  (`btree_balance_invariant/invariant_`, `btree_balance_strategy/strategy`,
  `btree_seek_op_codes/op`, `busy_retry_policy/schedule`,
  `carray_vtab_api/vtab`)** — verificano sette invarianti B-tree, la selezione
  della strategia `balance_quick`/`deeper`/`nonroot`, le inversioni di seek
  `EQ`/`GE`/`LE`/`GT`/`LT`, la sequenza predefinita a 12 passi dell'handler
  busy e i controlli sul tipo degli elementi e sui filtri di `carray()`.
- **Gate e dimensionamento PRAGMA (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — coprono i
  numeri magici ASCII di `application_id` BE all'offset 68, `auto_vacuum` su DB
  vuoto, gli avvisi del planner `automatic_index`, i calcoli di `cache_size` in
  pagine/KiB, il case folding ASCII di `LIKE`, `SQLITE_CORRUPT` (`11`) di
  `cell_size_check` e la risoluzione della disponibilità di `compile_options`.
- **Espressioni SQL, funzioni di accesso alle colonne, SELECT composte e azioni
  di conflitto (`between_op_api/rewrite`, `case_when_api/shape`,
  `char_fn_api/fn_`, `check_tri_valued_api/verdict`, `column_count_api/count`,
  `column_decltype_api/decltype`, `column_origin_name_api/trace`,
  `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — coprono `BETWEEN`/`CHECK` (`275`) a tre
  valori, la nullabilità di `CASE`, le arità di
  `char`/`unicode`/`hex`/`unhex`, le coercizioni di
  conteggio/decltype/origine/tipo di colonna, il concatenamento
  `UNION`/`INTERSECT`/`EXCEPT`, il salto dei NULL in `concat_ws` e i codici
  `ON CONFLICT` (`ROLLBACK`..`REPLACE`).

### Cataloghi a singolo file `d..j` {#d-j-single-file-catalogue-subsystems}

Quaranta cataloghi a singolo file `d..j` estendono la conformità
nell'interprete all'introspezione della connessione, alle macchine a stati di
PRAGMA e delle modalità journal, alla validazione DDL/FK, alle regole di
espressioni/suggerimenti del planner e alle funzioni integrate SQL/FTS5/JSON1:

- **Introspezione della connessione, errori e rilascio della memoria
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — fissano le fasi di `sqlite3_data_count`, il
  `cacheflush` delle pagine sporche, i nomi di file dello schema e i motivi di
  sola lettura, le soglie di rilascio della cache per connessione, le guardie
  di scrittura `dbpage`, 13 opcode `SQLITE_DBSTATUS_*`, gli offset in byte
  degli errori SQL e le ricerche `errstr` primarie/estese, nonché le durate di
  vita dei puntatori `sql`/`expanded_sql`/`normalized_sql`.
- **Gate PRAGMA, modalità journal e vacuum incrementale
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** — coprono
  il rilevamento dei commit esterni, il gating di `foreign_keys` e di
  `defer_foreign_keys` con ambito di transazione, i suggerimenti sulla
  frammentazione della freelist, la limitazione dei passi di
  `incremental_vacuum(N)`, sei profili `journal_mode`, la pianificazione delle
  transizioni WAL/rollback con lock esclusivo e il troncamento post-commit di
  `journal_size_limit`.
- **DDL/DML, chiavi esterne, viste e verbi di conflitto
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — testano il parsing dei tipi dichiarati
  `(N, M)` con saturazione in overflow, il partizionamento dei keep-set di
  `sqlite3_drop_modules`, i controlli `DROP VIEW [IF EXISTS]`, l'ordinamento
  di scrittura trigger/FK in 7 fasi, le righe di `PRAGMA foreign_key_check` e i
  verbi di conflitto `INSERT OR` (`1..5`).
- **Espressioni, suggerimenti del planner, letterali e hashing di
  identificatori (`date_modifier_grammar/modifier`,
  `expr_affinity_resolver/node`, `expr_collation_carry/rule`,
  `expr_in_subquery_api/strategy`, `float_literal_guard/guard`,
  `hash_api/table`, `index_hint_api/hint`, `index_scan_hint_api/flag`)** —
  validano unità e modificatori data/ora, affinità di espressione §4.2 e
  precedenza di propagazione di `COLLATE`, strategie di materializzazione per
  sottoquery `IN`, guardie della classe di archiviazione REAL vs INTEGER,
  `HashTable` ASCII case-insensitive, suggerimenti `INDEXED BY`/`NOT INDEXED`
  e maschere di bit dei suggerimenti di scansione.
- **Funzioni SQL, aggregati JSON, FTS5 e tabelle virtuali
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — coprono gli
  specificatori `%q`/`%Q` di `printf`/`format`, 13 callback ausiliarie FTS5 e
  il rendering delle occorrenze di `offsets()`, valori predefiniti e direzioni
  di `generate_series`, riduzioni di intervallo su indice di `LIKE`/`GLOB`,
  `iif()` a tre valori e accumulatori `json_group_array`/`json_group_object`
  di sottotipo `'J'` (`0x4A`).

### Cataloghi a singolo file `j..r` {#j-r-single-file-catalogue-subsystems}

Quaranta cataloghi a singolo file `j..r` estendono la conformità
nell'interprete alla semantica di merge/walker JSON1, alle regole SQL su
NULL/numeri/ordinamento, ai commutatori di durabilità e isolamento PRAGMA, ai
budget di pager/cache/mmap e ai contratti C-API per open/prepare/sola lettura:

- **JSON1, parole chiave, operatori SQL ed helper NULL/numerici
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — coprono i verdetti merge-patch RFC 7396, i walker a 8 colonne
  `json_each`/`json_tree`, 147 parole chiave SQLite e indicazioni sul quoting,
  la validazione di `LIKE ESCAPE`, le guardie di overflow di `LIMIT`/`OFFSET`,
  `IS`/`IS DISTINCT FROM`, la valutazione di `NULLIF`/`COALESCE`/`IFNULL`, le
  coercizioni di affinità NUMERIC e il parsing di letterali
  decimali/`0x`/`0b`/scientifici.
- **Collation, ordinamento, lunghezze in byte e funzioni integrate PRNG
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — validano il
  folding di byte ASCII `NOCASE` rispetto alle politiche di locale ICU, le
  larghezze dei tipi seriali di `octet_length()` (incluso il limite a 8 byte
  di `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` e i controlli sugli indici
  di colonna, le soglie di seeding/reseeding di `sqlite3_randomness` e il
  clamping di `random()`/`randomblob(n)`.
- **Gate PRAGMA, commutatori e politiche di durabilità
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — testano le
  riscritture di `legacy_alter_table`, le versioni del formato di schema
  `1..4`, `locking_mode` WAL-senza-SHM e commutazioni pigre, i limiti di
  campionamento di `analysis_limit`, le commutazioni differite di
  `foreign_keys` ai confini di transazione, le maschere di bit di `optimize`, i
  gate `SQLITE_READONLY` (`8`) di `query_only`, i livelli di durabilità
  `synchronous` `OFF`..`EXTRA` e le regole di shared-cache/WAL di
  `read_uncommitted`.
- **Memoria, cache delle pagine, mmap, pacing del backup e write-back
  (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — fissano l'instradamento suddiviso su
  lookaside piccolo/grande, l'arrotondamento alla dimensione di pagina e i
  tetti di `mmap_size`, i calcoli di pacing ed ETA di `sqlite3_backup_step`, i
  conteggi di pagine di `cache_size` a `-2000` KiB, la validazione di potenza
  di due di `page_count` (`512..65536`) e i budget di write-back a token-bucket.
- **Flag open/prepare, mutex, tick di avanzamento e modalità di sola lettura
  (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — coprono 14 classi `SQLITE_MUTEX_*`, 11
  flag `SQLITE_OPEN_*` e i controlli di conflitto tra modalità,
  l'attraversamento della coda SQL di commenti/spazi bianchi, i flag di pinning
  `SQLITE_PREPARE_*`, i tick di `sqlite3_progress_handler`
  (`SQLITE_INTERRUPT = 9`), 7 codici estesi `SQLITE_READONLY_*` e la
  risoluzione di fallback `-shm` in sola lettura.

### Cataloghi a singolo file `r..z` {#r-z-single-file-catalogue-subsystems}

I sessantaquattro cataloghi finali a singolo file `r..z` completano la copertura
di conformità nell'interprete sull'intera superficie dei cataloghi di
`core.database.sqlite.native`:

- **Trigger, PRAGMA, durabilità e impostazioni temp/WAL
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — fissano i limiti di profondità dei
  trigger ricorsivi (`SQLITE_TOOBIG = 18`), l'invalidazione dello schema-cookie
  `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), i rischi di
  `synchronous` in WAL/rollback, la risoluzione del supporto di archiviazione
  di `temp_store`, le migrazioni di `user_version` all'offset 60, i risparmi
  del troncamento di `VACUUM` e gli azzeramenti di `wal_autocheckpoint` a 1000
  frame.
- **Ciclo di vita delle istruzioni, scanstatus, telemetria e stato delle
  transazioni (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`,
  `stmt_expired/engine`, `stmt_isexplain_api/probe`,
  `stmt_readonly_api/classify`, `stmt_status_op_codes/op`,
  `system_errno_api/probe`, `total_changes64_api/counters`,
  `trace_v2_payload_api/payload`, `txn_state_api/state`,
  `update_hook_payload/event`)** — testano 8 opcode `SQLITE_SCANSTAT_*` e 9
  `SQLITE_STMTSTATUS_*`, sonde busy/expired/EXPLAIN/readonly delle istruzioni,
  classificatori errno POSIX e Windows, contatori delle modifiche di riga a 64
  bit con saturazione a 32 bit, maschere `SQLITE_TRACE_*`, upgrade di
  `txn_state` multi-schema e ambiti di database di `update_hook`.
- **Planner, statistiche, sottoquery, sorter e sottoprogrammi VDBE
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — validano snapshot pre/post di `RETURNING`,
  scansioni inverse su indice, passaggi di spill e merge per sorter K-way,
  righe e blob campione di `sqlite_stat1`/`sqlite_stat4`, bilanciamento
  yield/resume delle coroutine, strategie di appiattimento/materializzazione/
  coroutine per sottoquery, fattori di blocco del troncamento `DELETE`,
  appiattimento di `UNION ALL` e stack di chiamata dei sottoprogrammi VDBE.
- **Valori, codifica, builder, funzioni SQL e parametri URI
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — coprono la
  ricerca `regexp(pattern, subject)`, i sottotipi `'J'`/`'B'` e
  `SUBTYPE_NOCHANGE`, i tipi seriali dei record `0..13+`, la semantica UTF-8 e
  `TOOBIG` (`18`) di `sqlite3_str`, `string_agg`, i decoder rigorosi per
  `Int64` e parametri URI, `unixepoch()`, la validazione UTF-8 secondo
  RFC 3629, i tag di audit `frombind` e la corrispondenza tipizzata di
  `value_pointer`.
- **Configurazione C-API, autorizzazione, snapshot, clock/PRNG VFS e zeroblob
  (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — fissano 33 codici
  di azione dell'authorizer, i wrapper deprecati per shared-cache e soft-heap,
  i confronti dei salt sugli snapshot WAL, 20 commutatori `SQLITE_DBCONFIG_*`
  (`1000..1019`), la formattazione della versione `3045002`,
  `xCurrentTimeInt64`/`xRandomness`/`xSleep` del VFS e le regioni di
  materializzazione `zeroblob`.
- **Protocolli di tabelle virtuali, opcode di controllo file e barriere SHM
  (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — validano 16
  opcode `SQLITE_INDEX_CONSTRAINT_*`, le modalità `DISTINCT` `0..3`,
  `vtab_in_first`/`_next` in streaming, le azioni di salto di `vtab_nochange`,
  gli overload di `xFindFunction`, `xRename`,
  `xSavepoint`/`xRelease`/`xRollbackTo`, la classificazione di `xUpdate`, 40
  opcode `SQLITE_FCNTL_*` e le barriere a doppio controllo `xShmBarrier` con
  `MoSeqCst`.

## Flusso di una INSERT (dal basso verso l'alto) {#how-an-insert-flows-bottom-up}

Per fissare «cosa fa effettivamente il motore»:

1. **L7** riceve `db.execute("INSERT INTO t VALUES (1)")`. Il controllo delle
   capability verifica che la connessione sia `CmWrite` o `CmAdmin`.
2. **L6** acquisisce la cache delle istruzioni preparate; se il SQL non è in
   cache, chiama `compile(sql)` su **L5**.
3. **L5.lexer** tokenizza `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`, `)`.
4. **L5.parser** assembla `SqlStatement.SInsert(InsertStmt { … })` nell'AST.
5. **L5.resolver** associa `t` all'ID della tabella nella cache dello schema,
   risolve i tipi delle colonne, applica l'affinità al letterale `1`.
6. **L5.planner** sceglie il «percorso rowid» (nessun indice necessario per un
   singolo inserimento di valore letterale) e produce un piccolo piano.
7. **L5.codegen** emette un `VdbeProgram` di opcode comprendente
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** inizializza i cursori dalla connessione; **L4.interpreter** esegue
   `step()` fino a `Done` o `ExecError`.
9. **L4.opcodes** (`Insert`) scrivono nello store delle righe del cursore oppure,
   per i cursori supportati da pagine tramite `cursor_btree_bridge`, chiamano
   `op_insert` sulla pagina foglia materializzata (restituendo un errore anziché
   dividere se la foglia dovesse andare in overflow).
10. Durante la persistenza su disco, le pagine sporche fluiscono attraverso
    **L1.page_cache**, **L1.pager** (frame WAL o rollback journal) e
    **L0.posix_vfs** (`pwrite` + `fsync`) al momento del commit.
11. **L4** restituisce `Done` a **L6**, che riscrive le posizioni dei cursori e
    le scritture di riga in sospeso sulla connessione.
12. **L7** mappa `Done` su `Result.Ok(())`.

Se qualcosa fallisce tra L1..L4, l'errore risale come `ExecError(code, msg)`,
viene incapsulato da L6 come `StmtError` e L7 lo espone come
`SqliteApiDbError.DbStmtError(_)` (o una delle varianti L7 più specifiche se il
codice corrisponde a una classe ben nota — `SqliteApiDbError.DbConstraint`,
`SqliteApiDbError.DbBusy`, `SqliteApiDbError.DbReadonly`). Il livello adattatore
in `core.database.sqlite.error` mappa tali varianti interne L7 sulle varianti
comuni `DbError.Adapter` e `DbError.QueryFailed` di Spindle.

### Capacità di derivazione delle chiavi di cifratura {#encryption-kdf-capabilities}

La cifratura a livello di pagina sotto `core.database.sqlite.native.encryption.kdf` separa la **capacità KDF semantica** dalla completezza dell'archivio:

| Algoritmo | Costruttore | `capability()` | Comportamento di `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Copia una chiave fornita dal chiamante che corrisponde a `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Deriva una chiave tramite RFC 8018 PBKDF2-HMAC-SHA256 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Valida i limiti dei parametri e restituisce `KdfError.KeUnsupported(...)` senza fallback silenziosi |

Interroga `supported_kdf_names()` o `kdf_capability_by_name(&name)` prima di aprire un database cifrato quando presenti le scelte KDF ai chiamanti:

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

I moduli fratelli sotto `core.database.sqlite.native.encryption` coprono selezione delle pagine, rotazione delle chiavi e framing AEAD:

- **`encryption.policy`** — `EncryptionPolicy` seleziona tramite `should_encrypt` se cifrare ogni pagina (`EpEncryptAll`), solo le pagine utente `>= 2` lasciando leggibile l'intestazione SQLite della pagina 1 (`EpUserPagesOnly`), oppure nessuna pagina (`EpNone`).
- **`encryption.key_ring`** — `KeyRing` traccia il materiale crittografico attivo e storico attraverso le rotazioni: `install` chiude la finestra di validità della chiave attiva precedente e restituisce un `key_id` monotonico, `lookup` risolve le chiavi storiche per la decifratura durante la rotazione e `retire` rimuove solo le chiavi storiche rifiutando di ritirare la chiave attiva corrente.
- **`encryption.cipher`** — Le implementazioni di `PageCipher` includono `null_cipher()` (passthrough con overhead di 0 byte), `aes_gcm_cipher(key)` (AES-256-GCM) e `chacha20_cipher(key)` (ChaCha20-Poly1305), entrambe con framing delle pagine come `nonce (12B) || ciphertext || tag (16B)` e segnalazione di `CeAuthFailure` in caso di chiave errata o byte alterati e `CeMalformedPage` in caso di frame troncati.

## Strategia di test per strato {#testing-strategy-per-layer}

| Strato | Smoke (typecheck-pass) | Run-test | Test di proprietà | Differenziale vs C-SQLite |
|--------|------------------------|----------|-------------------|---------------------------|
| L0 | ✓ (cataloghi per metodo VFS) | ✓ `memdb_open_write_read.vr` | predisposto, nessun harness ancora | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (pagina singola); multi-pagina declassato a typecheck-pass (prestazioni interprete) | vettori di journal-replay | — |
| L2 | ✓ (varint, affinità, collation, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | round-trip varint | vettori di byte contro C |
| L3 | ✓ | — | predisposto | — |
| L4 | ✓ (per opcode) | — | — | — |
| L5 | ✓ (per funzionalità SQL) | — | — | Fixture differenziali SQL cross-implementazione contro C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Confronto dei risultati osservati {#comparing-observed-results}

Il comparatore differenziale accetta due valori `RunResult` e una modalità di
confronto. Le righe esatte preservano l'ordine. L'equivalenza degli insiemi di
righe consente il riordino e richiede la stessa molteplicità per ogni riga. I
confronti per classe di errore richiedono che entrambe le esecuzioni segnalino la
classe di errore attesa.

Per un confronto degli effetti collaterali, costruisci l'osservazione con
`side_effect(changes, last_insert_rowid, pragmas_after)`. Ciascun
`pragma_state(name, value)` registra un'impostazione osservata. Il comparatore
controlla entrambi i contatori nonché i nomi e i valori osservati, incluse le
osservazioni ripetute. La modifica di una sola impostazione produce una discordanza
anche quando il numero di osservazioni rimane lo stesso.

### Compilazione della libreria {#building-the-library}

Il precompilatore della libreria standard controlla i moduli sorgente selezionati
e abbassa i corpi dei metodi secondo la politica VBC rigorosa. Un riferimento non
risolto in un metodo di libreria deve essere corretto nel modulo che dichiara la
chiamata. Un controllo semantico fallito impedisce la pubblicazione dell'archivio
della libreria.

## Vedi anche {#see-also}

- [`core.database`](./database) — panoramica del framework Spindle, livelli di
  capability, pooling delle connessioni e API SQLite pubblica.
- [`core.database.postgres`](./database-postgres) — driver PostgreSQL in puro Verum.
- [`core.database.mysql`](./database-mysql) — driver MySQL 8 in puro Verum.
- Il guardrail per la denominazione dei cataloghi — un test CI che ispeziona
  `core/database/sqlite/native/` a ogni esecuzione e impedisce l'oscuramento dei
  nomi della stdlib all'interno dei cataloghi
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
