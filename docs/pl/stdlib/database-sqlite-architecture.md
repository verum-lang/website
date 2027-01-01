---
title: "Loom — dogłębna analiza silnika SQLite"
description: "Architektura poszczególnych warstw core.database.sqlite.native — od VFS po publiczne API, ze szczegółowym podziałem na moduły, przepływem danych i niezmiennikami warstw."
status: partial
status_detail: "Pierścień 5 (domain). Natywne warstwy SQLite od L0 do L7 mają pokrycie testami zgodności w interpreterze w zakresach l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} oraz w podsystemach alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} i window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; pełna wielostronicowa trwałość pagera, odzyskiwanie z dysku na żywo oraz walidacja różnicowa SQL między silnikami pozostają częściowe."
sidebar_position: 2
locale: "pl"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/pl/docs/stdlib/database-sqlite-architecture"
---

# Loom — dogłębna analiza silnika SQLite {#loom-sqlite-engine-deep-dive}

Niniejsza strona uzupełnia ogólny przegląd w [`core.database`](./database)
o analizę warstwa po warstwie każdego modułu w katalogu
`core/database/sqlite/native/l*`. Korzystaj z niej jako przewodnika
podczas zapoznawania się z samym silnikiem (w odróżnieniu od powierzchni katalogów).

Projekt dzieli się na osiem warstw, od L0 do L7, zgodnie z dwiema twardymi
zasadami: każda warstwa zależy wyłącznie od warstw leżących poniżej niej,
a każda warstwa ma dokładnie jedną stabilną granicę skierowaną w górę. Katalogi
znajdują się *obok* silnika — są to typowane specyfikacje wykorzystywane
przez warstwę odpowiedzialną za daną funkcję, a nie część łańcucha wywołań.

Podział na warstwy (przypomniany tutaj, aby nie trzeba było sięgać do zewnętrznych źródeł):

| Warstwa | Odpowiedzialność | Kontrakt dla warstwy powyżej |
|---------|------------------|------------------------------|
| L0 | VFS — otwieranie pliku / pread / pwrite / fsync / blokady | operacje we/wy na stronach na poziomie bajtów w pliku wirtualnym |
| L1 | Pager — pamięć podręczna stron, tryb dziennika (rollback lub WAL), CRC | typowane uchwyty `PageFrame` z gwarancjami sum kontrolnych |
| L2 | Kodek rekordów — varint, układ kolumnowy, powinowactwo typów | kodek nagłówka `SerialType` + reguły powinowactwa/kolacji |
| L3 | B-drzewo — strony indeksowe, równoważenie, skanowanie zakresów | `Btree` + `BtreeCursor` + funkcje pomocnicze układu komórek/stron |
| L4 | VDBE — interpreter kodu bajtowego, plik rejestrów | strumień `Opcode` (`VdbeProgram`) → strumień wierszy |
| L5 | Kompilator — SQL → program VDBE | `VdbeProgram` z SQL `Text` |
| L6 | Sesja — stan wieloinstrukcyjny, punkty zapisu, punkty zaczepienia | widok `SqliteNativeConnection` o zasięgu sesji |
| L7 | Publiczne API — `Database`, `PreparedStatement` | interfejs, z którym wiąże się każdy użytkownik |

## Z lotu ptaka {#bird-s-eye}

```text
                ┌──────────────────────┐
                │  L7  Publiczne API   │  Database, PreparedStatement
                │     (fasada)         │  open_*, query_*, transaction
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L6  Sesja           │  SqliteNativeConnection, SchemaCache,
                │     (stan połączenia)│  mostek do/z kursorów L4
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L5  Frontend SQL    │  lekser→parser→AST→resolver
                │     (tekst → bajtkod)│  →planista→generator kodu
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L4  VDBE            │  VdbeProgram, Register,
                │     (maszyna VM)     │  tabela kursorów
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L3  B-drzewo        │  Cursor, Page, Balance,
                │     (strony z klucz.)│  łańcuch przepełnienia
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L2  Rekordy         │  Varint, powinowactwo typów,
                │     (kodek wierszy)  │  kolejność sortowania, tryb strict
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L1  Pager           │  Actor, pamięć podręczna stron,
                │     (trwałe strony)  │  WAL + dziennik wycofywania
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L0  VFS             │  VfsProtocol, MemDb,
                │     (surowe bajty)   │  Posix, Mock, blokowanie, shm
                └──────────────────────┘
```

Czytaj z góry na dół, aby dowiedzieć się, „czym jest powierzchnia publiczna”,
a z dołu do góry, aby zobaczyć, „co faktycznie robi instrukcja INSERT”.
W dalszej części dokumentu warstwy są omawiane od dołu do góry, ponieważ
w takiej kolejności składają się gwarancje systemu.

## Szybki start {#quick-start}

Wypróbuj bezpośrednio działający w pamięci VFS warstwy L0 (`memdb_vfs`) razem z kodowaniem varint warstwy L2 (`varint`) oraz wnioskowaniem powinowactwa typów SQLite §3.1 (`affinity`):

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: zakoduj 64-bitowy rowid w formacie varint i wywnioskuj powinowactwa kolumn SQLite.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: zapisz zakodowany varint w pliku VFS w pamięci i odczytaj go z powrotem.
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

## L0 — wirtualny system plików {#l0-virtual-filesystem}

**Odpowiedzialność.** Ukrycie systemu operacyjnego za minimalnym protokołem
trwałego przechowywania bajtów. Wszystko powyżej L0 komunikuje się wyłącznie
z `VfsProtocol`. Ta warstwa NIE wie o stronach, transakcjach ani SQL — jedynie
o plikach i bajtach.

**Moduły w `core/database/sqlite/native/l0_vfs/`**

| Plik | Przeznaczenie |
|------|---------------|
| `vfs_protocol.vr` | Definicja protokołu `VfsProtocol` (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) wraz z polem bitowym `OpenFlags`, typem wyliczeniowym `AccessKind` i błędem `VfsError` |
| `file_vfs.vr` | Współdzielona synchroniczna implementacja VFS oparta na plikach, stanowiąca zaplecze adapterów platformowych |
| `posix_vfs.vr` | Backend dla Linuksa i macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); reeksportuje `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` nad modułami `core.sys.common` oraz platformowymi modułami wywołań systemowych/`libSystem` |
| `win32_vfs.vr` | Backend dla Windowsa (`@cfg(target_os = "windows")`); reeksportuje `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Implementacja wyłącznie w pamięci RAM dla baz `:memory:` i przebiegów DST. Magazyn porcji wyrównanych do stron; deterministyczna |
| `mock_vfs.vr` | Backend do wstrzykiwania błędów (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — używany w deterministycznym testowaniu symulacyjnym |
| `locking.vr` | Pięciostanowa maszyna stanów blokowania plików SQLite (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) oraz dobrze znane przesunięcia bajtowe `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Lokalne dla procesu segmenty indeksu WAL z mapowaniem regionów i blokadami doradczymi |
| `clock.vr` | Powierzchnie `xCurrentTime` / `xCurrentTimeInt64`; zobacz katalog `vfs_xcurrenttime_api` |
| `registry.vr` | Rejestr nazwanych VFS (`sqlite3_vfs_register`); rozwiązuje łańcuch VFS w czasie otwierania |
| `mod.vr` | Publiczne reeksporty |

`ShmSegment.map(index, size, extend)` zwraca mutowalny wycinek regionu o rozmiarze
32 KiB. Nowy region jest wypełniany zerami. Gdy wycinek wyjdzie poza zakres,
ponowne zmapowanie tego samego indeksu ujawni zapisane przez niego bajty. Brakujący
indeks przy `extend=false` zwraca `NotFound`. Obie implementacje segmentów utrzymują
swoje regiony w pamięci procesu. `MappedFileShm` zapisuje również ścieżkę VFS.

**Granica w górę.** `SqliteFile` (uchwyt otwartego pliku) oraz instancja
`VfsProtocol`. Warstwa L1 pozyskuje oba te elementy w momencie otwarcia połączenia
i przechowuje je przez cały czas jego trwania.

**Niezmienniki.**
- Uchwyt pliku nigdy nie żyje dłużej niż jego instancja VFS.
- Przejścia blokad następują w kolejności liniowej zdefiniowanej w `locking.vr`;
  niedozwolone skoki (np. bezpośrednio `SHARED → EXCLUSIVE`) zwracają
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` musi generować niedeterministyczne bajty do użytku produkcyjnego;
  katalog `vfs_xrandomness_api` klasyfikuje źródła według jakości, dzięki czemu
  produkcyjny `PosixVfs` odrzuca entropię testową (mock) lub niskiej jakości.

**Kontrolne testy dymne czasu wykonania.**
- `memdb_open_write_read` — otwiera plik w pamięci, zapisuje 128 bajtów pod przesunięciem 0 oraz przesunięciem 4096, odczytuje oba bloki co do bajtu i zamyka plik.

## L1 — pager (aktor) {#l1-pager-actor}

**Odpowiedzialność.** Przekształcenie surowego magazynu bajtów w trwałe, transakcyjne
*strony*. Zarządza pamięcią podręczną stron, dziennikiem WAL lub dziennikiem wycofywania (rollback)
oraz pętlą punktów kontrolnych (checkpoint). Wszystko powyżej L1 widzi strony — nigdy bajty.

**Moduły w `core/database/sqlite/native/l1_pager/`**

| Plik | Przeznaczenie |
|------|---------------|
| `pager.vr` | Powierzchnia publiczna — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | Pager działa jako nadzorowany aktor. Współbieżni czytelnicy współdzielą migawkę; zapisy są serializowane przez skrzynkę odbiorczą |
| `page_cache.vr` | Pamięć podręczna LRU przechowująca posiadane bufory stron. Znaczniki generacji unieważniają nieaktualne wpisy. Przypięte strony i bieżące brudne strony pozostają rezydentne, dopóki nie będzie można ich zwolnić. |
| `db_header.vr` | 100-bajtowy nagłówek pliku bazy danych SQLite (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` pod przesunięciem 68, `user_version` pod przesunięciem 60 itd.). Przesunięcia są przypięte do katalogów `application_id_pragma` oraz `user_version_pragma` |
| `recovery.vr` | Wykrywanie gorącego dziennika (hot-journal) i wycofywanie przy otwarciu połączenia. Zobacz katalog `hot_journal_detector` |
| `checkpointer.vr` | Pętla punktów kontrolnych w trybie WAL. Działa jako bliźniaczy aktor z mechanizmem przeciwciśnienia (backpressure) kontrolowanym przez głębokość skrzynki odbiorczej |
| `savepoint.vr` | Księgowość SAVEPOINT / RELEASE / ROLLBACK TO wewnątrz pagera |
| `snapshot.vr` | Implementacja sqlite3_snapshot_get / _open; podłączona do `snapshot_get_open_api` |
| `wal_index.vr` | Sekcje haszujące indeksu WAL `.shm` w pamięci, nagłówki z podwójną kopią, znaczniki czytelników oraz ograniczone śledzenie operacji backfill |
| `wal_page_arena.vr` | Arena `PageSlab` ze znacznikami generacji oraz `PageHandleMap` dla buforów stron WAL |
| `wal_reader.vr` | Wyszukiwanie ramek WAL ograniczone do migawki oraz weryfikacja sumy kontrolnej |
| `wal_state.vr` | Przejścia stanu liczby ramek, soli (salt) i operacji backfill w WAL |
| `wal_writer.vr` | Dopisywanie ramek WAL, publikacja zatwierdzeń do `WalIndex`, reset z rotacją soli (salt) i obcinanie |
| `wal_pager.vr` | Pager oparty na WAL łączący buforowanie read-your-writes, zamrożone migawki czytelników oraz opróżnianie według `CheckpointMode` do bazowego pagera |
| `wal_actor_bridge.vr` | Mostek komunikatów `WalPagerActor` (`wal_pager_apply`, `wal_pager_apply_batch`) udostępniający `WalPager` w ramach protokołu aktora pagera |
| `dst_wrapped_pager.vr` | Sterowany harmonogramem moduł wstrzykiwania błędów `DstWrappedPager` (`FaultDiskFull`, końcowe `FaultPowerLoss`) oraz punkt zaczepienia ponownego otwarcia po awarii |
| `vfs_injection.vr` | Fabryka `VfsInjection` (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) służąca do wyboru bazowego VFS przy otwieraniu pagera |
| `journal/wal.vr` | Suma kontrolna WAL i format przesyłowy. 32-bajtowy nagłówek pliku poprzedza ramki, z których każda ma 24-bajtowy nagłówek i jedną stronę danych. |
| `journal/rollback.vr` | Układ dziennika wycofywania — kodowany zgodnie z `journal_header_api` |
| `mod.vr` | Publiczne reeksporty |

Szyfry stron w `native.encryption.cipher` używają 32-bajtowego klucza.
AES-256-GCM oraz ChaCha20-Poly1305 kodują 12-bajtowy nonce, zaszyfrowane bajty
strony oraz 16-bajtowy znacznik uwierzytelnienia. Deszyfrowanie zwraca `CeAuthFailure`
dla błędnego klucza lub zmodyfikowanego znacznika oraz `CeMalformedPage` dla ramki zbyt
krótkiej, by pomieścić nonce i znacznik. Szyfrowanie wylicza nonce na podstawie numeru
strony. Ponowne zapisanie tej samej strony pod tym samym kluczem wykorzystuje ten sam
nonce, dlatego konstruktory wymagają świeżego klucza przy takim nadpisaniu.

**Dostęp do stron.** `pager_read` zwraca posiadaną ramkę `PageFrame`. Użyj `page_number()`,
`bytes()` oraz `is_dirty()`, aby zbadać ramkę. Aby zastąpić stronę, przekaż
`PageFrame.new(number, data)` do `pager_write`. Zapisy trafiają do pliku bazy danych
podczas `pager_flush` lub `pager_commit`.

**Niezmienniki.**
- Ramka zwrócona z odczytu jest właścicielem obrazu swojej strony. Późniejsze wymiany
  w pamięci podręcznej i punkty kontrolne zachowują bajty wewnątrz tej ramki.
- Wartość magiczna WAL wybiera słowa wejściowe little-endian lub big-endian dla dwóch
  kroczących sum 32-bitowych. Odzyskiwanie sprawdza pierwsze 24 bajty nagłówka pliku,
  a następnie pierwsze osiem bajtów każdego nagłówka ramki i zawartość jej strony. Ponownie
  otwarty pisarz wznawia pracę od ostatniego zweryfikowanego zatwierdzenia. [Format pliku WAL w SQLite](https://www.sqlite.org/fileformat2.html#walformat)
- Wykrywanie gorącego dziennika uruchamia się przed pierwszym odczytem przy każdym otwarciu.

**Katalogi określające zachowanie.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — kodek rekordów {#l2-record-codec}

**Odpowiedzialność.** Kodowanie/dekodowanie formatu rekordów wierszy SQLite.
Odczytuje sekwencję bajtów i wytwarza listę typowanych wartości rejestrowych;
zapisuje je z powrotem.

**Moduły w `core/database/sqlite/native/l2_record/`**

| Plik | Przeznaczenie |
|------|---------------|
| `record.vr` | Parser/konstruktor nagłówka rekordu; kody typów poprzedzone varintami, po których następują surowe bajty ładunku |
| `varint.vr` | Kodek varint SQLite (1..9 bajtów; bit kontynuacji w najstarszym bicie). Przetestowany w obie strony względem wektorów C-SQLite w `varint_roundtrip.vr` |
| `affinity.vr` | Klasyfikator powinowactwa typów (TEXT / NUMERIC / INTEGER / REAL / BLOB); odzwierciedla katalog `affinity_matrix_api` |
| `type_coercion.vr` | Niejawna konwersja sterowana powinowactwem (TEXT→NUMERIC dla arytmetyki; INTEGER→TEXT dla konkatenacji); 7-kierunkowy klasyfikator |
| `collation.vr` | Struktura rekordowa `Collation` (`CollationKind`, `UserCollationFn`, `CollationRegistry`); dostarcza w drzewie źródłowym BINARY, NOCASE, RTRIM |
| `strict.vr` | Egzekwowanie typów kolumn w tabelach STRICT; odrzuca wartości niepasujące do zadeklarowanego typu |
| `mod.vr` | Publiczne reeksporty |

**Granica w górę.** `SerialType`, `RecordError`, `encode_record_header` oraz
`decode_record_header` (wraz z klasyfikatorami varint, powinowactwa, kolacji i
typów strict) — warstwy L3 i L4 przechowują i dekodują ładunki rekordów wewnątrz
komórek B-drzewa.

**Niezmienniki.**
- Przekształcenie w obie strony: `decode_record_header(encode_record_header(ts))`
  odtwarza `ts` dla każdej prawidłowej listy `List<SerialType>` (objęte zestawem
  testów własności rekordów L2).
- Varint nigdy nie tworzy kodowania dłuższego niż 9 bajtów; nigdy też krótszego
  niż kanoniczne minimum.
- Tryb strict odrzuca wartość wtedy i tylko wtedy, gdy koercja powinowactwa
  zmieniłaby ją.

**Katalogi określające zachowanie.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-drzewo {#l3-b-tree}

**Odpowiedzialność.** Organizacja stron w uporządkowane struktury indeksowane
kluczem. Zarządza kursorami skanującymi w przód / wstecz / wyszukującymi według
klucza, a także algorytmem równoważenia, który dzieli i scala strony przy
wstawianiu/usuwaniu.

Wybrane moduły w `core/database/sqlite/native/l3_btree/`

| Plik | Przeznaczenie |
|------|---------------|
| `comparator.vr` | Porównuje 64-bitowe identyfikatory rowid ze znakiem i lokalizuje klucz lub jego pozycję wstawienia na jednej stronie |
| `btree.vr` | Publiczna niegeneryczna powierzchnia `Btree` — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Wysokopoziomowe operacje `btree_seek`, `btree_insert_at_cursor` oraz `btree_delete_at_cursor` na zmaterializowanych stronach `PageStore` |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (mostek odczytu/zapisu wierszy `op_insert`/`op_delete`/`op_column`/`op_rowid` znajduje się w `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Zejście od korzenia do liścia, binarne wyszukiwanie komórek oraz nawigacja w przód i wstecz po drzewie stron |
| `page_layout.vr` | Format stron z 4 rodzajami komórek: leaf-table (0x0D), interior-table (0x05), leaf-index (0x0A), interior-index (0x02) |
| `balance.vr` | 3-strategiczny mechanizm równoważenia (Quick / Deeper / Nonroot) zgodnie z `btree_balance_strategy` |
| `overflow.vr` | Łańcuch przepełnienia ładunku komórki. Progi min/max-local są zgodne ze wzorem ze specyfikacji |
| `record_compare.vr` | Komparator rekordów (binarny, NOCASE, RTRIM i DESC) zgodny z kolejnością klas składowania SQLite |
| `integrity.vr` | Sprawdzenia strukturalne strony B-drzewa oraz osobne sprawdzenie łańcucha listy wolnych stron (free-list) |
| `mod.vr` | Publiczne reeksporty |

`check_page(page_no, page_bytes, page_start)` raportuje numer strony w przypadku
obciętego nagłówka lub tablicy wskaźników, nieprawidłowego przesunięcia nagłówka albo
wskaźnika komórki wykraczającego poza zadeklarowany obszar zawartości. Nieznany typ
strony zachowuje swój surowy bajt. Tablica wskaźników jest uporządkowana według kluczy,
więc jej fizyczne przesunięcia mogą rosnąć lub maleć. `check_tree` sprawdza podaną
stronę główną (root). `check_freelist` podąża za łańcuchem pnia listy wolnych stron
i porównuje jego długość z wartością zadeklarowaną.

**Granica w górę.** `BtreeCursor` — stanowa pozycja wewnątrz B-drzewa; nieprzejrzysta
dla VDBE z wyjątkiem funkcji pomocniczych kursora i mostka L4.

`binary_search_cells` przyjmuje liczbę komórek posortowanej strony, wartość docelową
oraz wywołanie zwrotne odczytujące klucz komórki pod danym indeksem. W przypadku trafienia
zwraca ten indeks z wynikiem `Equal`. W przypadku chybienia zwraca pierwszą większą komórkę
z wynikiem `Greater`, albo liczbę komórek z wynikiem `Less`, jeśli kursor powinien znaleźć
się za końcem. Pusta strona zwraca indeks zero z wynikiem `Less`.

`materialize_page(bytes, db_header_offset, budget)` odczytuje komórki na jednej
stronie B-drzewa. Konstruuj `budget` za pomocą `compute_local_payload_budget(page_size, reserved)`
z użyciem wartości z nagłówka bazy danych. Użyj przesunięcia 100 dla strony pierwszej oraz 0
dla pozostałych stron. Kodek sprawdza dostarczoną geometrię i zachowuje zarezerwowane
bajty na końcu każdej fizycznej strony.

`op_column` odczytuje wybrany rekord tabeli lub indeksu za pośrednictwem magazynu
stron kursora. Podąża za stronami przepełnienia, respektuje zarezerwowane bajty
stopki i dekoduje tekst przy użyciu kodowania UTF-8, UTF-16LE lub UTF-16BE z nagłówka
bazy danych. Zapisany SQL `NULL` pozostaje wartością null w każdej kolumnie. Użyj
`op_rowid`, aby odczytać identyfikator wiersza ze znakiem dla komórki tabeli. Brakujące
strony, zniekształcone rekordy oraz nieprawidłowe pozycje kursora zwracają błędy kursora.

`serialize_page` przepakowuje zmaterializowaną stronę w jej oryginalnym rozmiarze
strony. W przypadku komórki z ładunkiem przepełnienia zmaterializowana komórka zawiera
bajty zapisane na tej stronie oraz czterobajtowy wskaźnik do pierwszej strony przepełnienia.
Odczyt reszty rekordu wymaga podążania za łańcuchem przepełnienia. Wybór długości lokalnego
ładunku zależy zarówno od typu strony B-drzewa, jak i od użytecznego rozmiaru strony.
[Format stron B-drzewa w SQLite](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Korzeń pozostaje pod swoim dotychczasowym numerem strony, gdy zmienia się jego wysokość.
`apply_balance_decision` przenosi zawartość B-drzewa do przydzielonego potomka
podczas wzrostu. Dostarcz bufor strony docelowej, gdy baza danych korzysta z przestrzeni
zarezerwowanej. Podczas kurczenia operacja podąża za jedynym potomkiem korzenia.
Jeśli jego zawartość mieści się w korzeniu, wynik zawiera zastępujący korzeń
oraz numer strony potomnej do wycofania z użycia. Jeśli się nie mieści, wynik nie zawiera
żadnych zmian stron. Zwrócone zapisy i wycofania muszą zostać zastosowane
łącznie w ramach transakcji pagera. Nagłówek bazy danych na stronie pierwszej oraz istniejące
stopki stron pozostają na swoich fizycznych pozycjach. Rozszerzenie VFS utrzymujące sumy
kontrolne lub uwierzytelnione stopki odpowiada za wszelkie zmiany wymagane przez te stopki.

Operacje kursora VDBE `op_insert` i `op_delete` zapisują zakodowane komórki
zmaterializowanego liścia. Wstawienia wymagają kompletnej komórki w formacie stronicowym
SQLite. Przed zastąpieniem strony zapisujący sprawdza jej geometrię,
pozycję kursora oraz wolne miejsce na wynik. Strona pierwsza zachowuje swój nagłówek
bazy danych, a każda strona zachowuje zarezerwowaną stopkę. Operacja wymagająca
podziału, strony sąsiedniej, aktualizacji separatora u rodzica lub zmiany łańcucha przepełnienia
zwraca błąd i pozostawia zapisaną stronę nienaruszoną.

Projekt B-drzewa opiera się na następujących niezmiennikach.
- Głębokość B-drzewa nigdy nie przekracza `log_minfanout(table_size)`.
- Po wykonaniu `balance()` wszystkie strony liściowe mają wypełnienie ≥ min-local lub są korzeniem.
- Łańcuchy przepełnienia są acykliczne (sprawdzane przez `l3_btree/overflow.vr`).
- Porządek komórek jest całkowity: `key(cell[i]) < key(cell[i+1])` zgodnie z regułą
  porównywania (collation) strony.

**Katalogi określające zachowanie.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Odpowiedzialność.** Wykonywanie programów w kodzie bajtowym emitowanych przez L5.
Jest to maszyna wirtualna z rejestrami SSA; `core/database/sqlite/native/l4_vdbe/opcode.vr`
definiuje jej zestaw instrukcji.

**Moduły w `core/database/sqlite/native/l4_vdbe/`**

| Plik | Przeznaczenie |
|------|---------------|
| `program.vr` | Skompilowany kontener `VdbeProgram` — tablica kodów operacji, pula stałych, mapa parametrów, deskryptory kursorów |
| `opcode.vr` | Typ wyliczeniowy `Opcode`. Każdy wariant przechowuje swój rejestr operandu / cel skoku zakodowany bezpośrednio (inline) |
| `register.vr` | Typ wartości `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | Tabela kursorów dla instrukcji — N gniazd indeksowanych przez `cur_idx`; łączy się z kursorami L3 poprzez `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Operacje kursora VDBE oparte na stronach (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) nad `PageStore` z warstwy L3 |
| `cursor_btree_dispatch.vr` | Dyspozytor kursora z dwoma backendami (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) kierujący `CskBtree` do `PageStore`, a `CskEphemeral` do magazynu wierszy |
| `interpreter.vr` | Krokowa pętla pobrania-dekodowania-wykonania. `step(&mut VdbeState) → StepResult` zwraca `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Optymalizacja podglądowa (peephole) na poziomie kodu bajtowego; obecnie nieaktywna |
| `mod.vr` | Publiczne reeksporty |

`ABS` zachowuje klasę składowania argumentów całkowitych i rzeczywistych. Dla tekstu
i obiektów blob odczytuje prefiks dziesiętny i zwraca liczbę rzeczywistą. Argument bez
prefiksu numerycznego daje `0.0`. SQL NULL daje NULL. Wartość bezwzględna liczby
`-9223372036854775808` przekracza zakres liczb całkowitych ze znakiem, więc instrukcja
zgłasza `integer overflow`.

Skalarne postacie funkcji `min` i `max` zwracają NULL, jeśli dowolny argument ma wartość NULL.
Porównują one liczby, tekst i obiekty blob w kolejności klas składowania SQLite. Porównania
liczb całkowitych i rzeczywistych zachowują wszystkie 64 bity całkowite. Gdy wartości są sobie
równe, `min` wybiera ostatni argument, a `max` wybiera pierwszy. Na przykład
`min(7, 7.0)` zwraca liczbę rzeczywistą, a `max(7, 7.0)` zwraca liczbę całkowitą.

Funkcje skalarne w `builtins.string_fns` zachowują cały 64-bitowy zakres ze znakiem.
Dla rejestru całkowitego zawierającego `-9223372036854775808` funkcja `sql_quote` zwraca
tekst dziesiętny, a `length` zwraca 20, wliczając znak minus. W `builtins.datetime_fns`
funkcja `date_fn` zapisuje rok przed rokiem zerowym jako `-0001`. Format `%Y` w `strftime`
wlicza znak w swoją czteroznakową szerokość i zapisuje ten rok jako `-001`. Zarówno `%s`, jak
i `unixepoch` dają `-1` dla `1969-12-31 23:59:59.750`.

Samodzielny moduł `ssa.builder` buduje graf przepływu sterowania z typowanych
instrukcji. Identyfikator wartości zero jest zarezerwowany, a pierwsza świeża wartość
otrzymuje ID jeden. Wartość udostępnia swój identyfikator i zadeklarowany rodzaj poprzez
`id()` i `kind()`. `SsaProgram.value_count()` podaje kolejny identyfikator wartości. Blok
przyjmuje instrukcje phi na wejściu, zwykłe instrukcje w ciele oraz jeden terminator,
dzięki czemu pusty blok wnosi jedną instrukcję do `total_instr_count()`.

`Cfg.try_get_mut(id)` zwraca `None` dla bloku spoza grafu. `get(&id)` oraz
`get_mut(&id)` wymagają istniejącego bloku. Finalizacja konstruktora sprawdza każdego
następnika i oblicza listy poprzedników. Odczytuj je za pomocą
`prog.graph().get(&id).predecessor_count()` oraz `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` odczytuje bieżące terminatory i podąża
za krawędziami następników od bloku wejściowego. Osiągalny blok dominuje sam siebie.
`immediate_dominator(&id)` zwraca `None` dla bloku wejściowego, bloku nieosiągalnego
lub nieznanego ID. Blok pojawia się w `frontier_of(&id)`, gdy `id` dominuje jednego
z jego osiągalnych poprzedników i nie dominuje ściśle samego bloku. Krawędź powrotna
(backedge) może umieścić nagłówek pętli w jego własnej granicy dominacji. Nieosiągalne
bloki oraz nieznane identyfikatory mają pustą granicę dominacji i nie dominują żadnego bloku.

Samodzielny optymalizator SSA, `ssa.optimizer.optimize_ssa(&mut prog)`, powtarza
eliminację martwego kodu oraz przewlekanie skoków (jump threading), aż oba przebiegi
zgłoszą zero zmian. Wartości używane przez wiersze wynikowe, wywołania zwrotne, warunki
rozgałęzień oraz adresy powrotu utrzymują swoje przechodnie definicje przy życiu, w tym
wejścia phi przenoszone między iteracjami pętli.

Przewlekanie skoków zwija warunek całkowity do gałęzi fałszywej dla zera oraz
gałęzi prawdziwej dla każdej innej wartości. Warunek o wartości null wybiera gałąź
fałszywą. Usunięcie krawędzi usuwa również odpowiadające jej wejście z każdej instrukcji
phi w bloku docelowym. Gdy obie gałęzie wskazują ten sam blok, wspólne wejście pozostaje.
Przewlekanie łańcucha pustych skoków zachowuje poprzednika dostarczającego każdą wartość phi.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` przydziela rejestry definicjom SSA
i emituje jawne miejsca docelowe dla obu gałęzi rozgałęzienia. Wejścia phi są kopiowane
łącznie w chwili wykonania ich krawędzi przychodzącej, wliczając krawędzie wsteczne,
które zamieniają miejscami dwie wartości. Niezdefiniowany operand lub brakujące wejście
phi przerywa obniżanie (lowering). Konwerter odrzuca także instrukcje, których nie potrafi
wykonać, w tym wyjścia boczne kursora, operacje agregujące oraz powroty z podprogramów.

**Granica w górę.** `VdbeState` (licznik programu + plik rejestrów + tabela kursorów)
oraz sterownik `step()`. Warstwa L6 wywołuje `step()` i otrzymuje `Row(reg_start, n_cols)`
dla każdego wiersza wynikowego.

**Kształt StepResult** (odzwierciedlony w katalogu `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // osiągnięto OP_Halt(0)
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // granica korutyny; wywołujący wznawia wykonanie
    | ExecError(code: Int, msg: Text);
```

**Niezmienniki.**
- Interpreter nigdy nie panikuje na zniekształconym programie — nieprawidłowe
  odwołania do rejestrów / skoki poza zakres zwracają `ExecError`.
- Zatrzymanie z błędem zawsze wycofuje aktywną transakcję (ten niezmiennik
  żyje w protokole aktora warstwy L1).

**Katalogi określające zachowanie.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — frontend SQL {#l5-sql-frontend}

**Odpowiedzialność.** Przekształcenie tekstu SQL w program VDBE. Klasyczny
sześcioprzebiegowy potok: **lekser → parser → AST → resolver → planista →
generator kodu**.

**Moduły w `core/database/sqlite/native/l5_sql/`**

| Plik | Przeznaczenie |
|------|---------------|
| `lexer.vr` | Ręcznie napisany tokenizator DFA; wytwarza `Token` ze spanem; rozpoznaje słowa kluczowe, identyfikatory, literały liczbowe, łańcuchy w pojedynczych cudzysłowach, identyfikatory w podwójnych cudzysłowach, nawiasy kwadratowe, parametry (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | Pełne drzewo AST: `SqlStatement` (23 warianty: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / itd.), `Expr` (19 wariantów), `JoinClause` |
| `parser/stmt.vr` | Rozdzielanie instrukcji najwyższego poziomu |
| `parser/ddl.vr` | CREATE / DROP / ALTER (tabela, indeks, widok, wyzwalacz) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, złożone) |
| `parser/expr.vr` | Parser Pratta dla wyrażeń; tabela priorytetów odzwierciedla `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Kursor tokenów z podglądem w przód |
| `resolver.vr` | Rozwiązywanie nazw: odwołania do kolumn, aliasy tabel, wyszukiwanie w schemacie; wytwarza w pełni rozwiązane AST z powinowactwami i typami kolumn |
| `planner.vr` | Planista kosztowy. Wybiera indeks względem pełnego skanu, kolejność złączeń, strategię materializacji. Odzwierciedla katalogi `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Czysty analizator predykatów do `AccessPlan` (`plan_access`, `full_scan_plan`, `RangeOp`) wybierający wyszukiwanie po rowid, wyszukiwanie w indeksie (index seek), skanowanie zakresu, skanowanie pokrywające (covering scan) lub pełny skan z ponownie złożonymi predykatami resztkowymi |
| `plan_passes.vr` | Wbudowane przepisywania `PlanNode` (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) oraz wykonawca potoku do punktu stałego |
| `cost_annotated.vr` | Opakowania planu z adnotacjami kosztu dołączające oszacowania selektywności i liczby wierszy do drzew `PlanNode` |
| `codegen.vr` | Emiter kodu. Przechodzi rozwiązane AST i emituje kody operacji z relokowalnymi celami skoków |
| `compile.vr` | Główny sterownik potoku — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Publiczne reeksporty |

`run_plan_passes(plan, standard_pipeline(), max_iter)` wykonuje cztery wbudowane
przepisywania na posiadanym węźle `PlanNode`. Zwraca wynikowy plan oraz raport
`PlanPassReport`. Raport zlicza ukończone przebiegi (`iterations`), wywołania
poszczególnych przebiegów (`passes_run`) oraz zgłoszone modyfikacje (`total_edits`).
Przebieg bez żadnych modyfikacji kończy wykonanie. Limit wynosi domyślnie osiem
przebiegów, gdy `max_iter` ma wartość zero lub ujemną. Przykładowo dwa sąsiednie
węzły `DISTINCT` o tej samej szerokości wiersza stają się jednym węzłem. `LIMIT`
powyżej `DISTINCT` pozostaje nad nim, zachowując zbiór wierszy kwalifikujących się
przed zastosowaniem limitu.

`standard_pipeline()` zwraca `List<PlanPass>`. Warianty `PlanPass` nazywają każde
wbudowane przepisywanie, a `PlanPass.Custom` przyjmuje synchroniczne `PlanPassFn`.
Dwie standardowe implementacje `PlanPassSequence` akceptują `List<PlanPass>` lub
`List<PlanPassFn>`. Każdy przebieg konsumuje bieżący `PlanNode` i zwraca następny
plan wraz z liczbą jego modyfikacji.

Dla listy funkcji przypisz wywołaniu zwrotnemu jego typ `PlanPassFn` przed
utworzeniem listy. Ten przebieg zgłasza siedem modyfikacji przy każdym wywołaniu,
więc limit dwóch przebiegów daje czternaście zgłoszonych modyfikacji.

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

Podczas dopasowywania `Expr.ELit(SqlLiteral.LInt(value))` przez współdzieloną
referencję `value` wskazuje na ładunek całkowity. Użyj `*value`, aby go odczytać.
Na przykład plan z wierszami `3` i `8` zachowuje `8` w drugim wierszu po eliminacji
nadmiarowego `DISTINCT`. Na natywnym macOS bezpośrednie użycie referencji w operacji
arytmetycznej takiej jak `value + 0` może dać niepoprawny wynik.

API `planner_cost` przyjmuje obserwacje dla poszczególnych kolumn. Utwórz
`TableStats` za pomocą `table_stats_default(table_name, row_count)`, a następnie
wywołaj `record_column_distribution(column_name, distinct, null_rows)`. Obie liczby
muszą być nieujemne. Liczba wartości NULL może sięgać liczby wierszy w tabeli,
a liczba unikatowych wartości może sięgać liczby wierszy niebędących NULL.
Nieprawidłowe liczby zwracają `false` i zachowują poprzednie pomiary. Oszacowania
równościowe wykorzystują odwrotność dodatniej liczby unikatowych wartości. Brakująca
lub zerowa liczba unikatowych wartości używa domyślnego oszacowania 0,1. Bliźniacze moduły w `planner_cost` dostarczają
estymatory kosztu `AccessMethod` (`cost`: pełny skan, wyszukiwanie po rowid,
wyszukiwanie w indeksie, skanowanie zakresu indeksu, indeks pokrywający),
kombinatory selektywności predykatów (`selectivity`: `estimate`, `and_select`,
`or_select`, `not_select`, `estimate_conjunction`), zachłanne oraz oparte na
programowaniu dynamicznym dla małego N algorytmy ustalania kolejności złączeń
(`join_order`: `greedy`, `dp_choose`), a także ustrukturyzowane drzewa planów
zapytań (`explain`: `ExplainBuilder`). Kompilator
SQL tworzy obecnie pusty katalog statystyk dla każdej kompilacji.

Dla posortowanych próbek STAT4 `Stat4Histogram.estimate_lt(key)` zwraca zapisaną
liczbę wierszy leżących ostro poniżej dokładnego klucza próbki. Między dwiema
próbkami wykorzystuje liczbę wierszy na poziomie lub poniżej wcześniejszej próbki.
`estimate_range(lo, hi)` obejmuje dolną granicę i wyklucza górną granicę.

W tabeli typu rowid równość dla nieprzesłoniętego `rowid`, `_rowid_` lub `oid`
może użyć wyszukiwania po rowid. Pojedyncza kolumna `INTEGER PRIMARY KEY` również
stanowi alias dla rowid. SQLite dopasowuje te identyfikatory bez względu na wielkość
liter ASCII. Gdy indeks dostarcza część warunku `WHERE`, planista dostępu zachowuje
pozostałe wyrażenia SQL w kolejności źródłowej, wraz z ich operatorami,
kwalifikowanymi nazwami kolumn i podzapytaniami.

**Granica w górę.** `VdbeProgram` (kompletny program VDBE) oraz `CompileError`
(strukturalna diagnostyka błędów).

**Katalogi określające zachowanie.** `numeric_literal_parser_api`,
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

### Deskryptory ograniczeń {#constraint-descriptors}

Moduł `core.database.sqlite.native.constraints.spec` definiuje rekordy schematu
dla ograniczeń CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY oraz kolumn
generowanych. Ich pola są publiczne. Użyj `constraint_set_new()`, aby rozpocząć
z pustymi listami ograniczeń i bez klucza głównego. Deskryptor CHECK, NOT NULL,
UNIQUE lub PRIMARY KEY utworzony przez swój konstruktor zaczyna od `OcAbort`.
Ustaw jego pole `on_conflict`, aby wybrać inną politykę.

Moduł `constraints.conflict` analizuje pięć nazw polityk ASCII bez względu na
wielkość liter. Nieznana nazwa zwraca `Maybe.None`. Funkcja `decision_for`
mapuje ABORT i FAIL na błąd instrukcji, IGNORE na pominięty wiersz, REPLACE na
zastąpienie, a ROLLBACK na wycofanie transakcji.
Bliźniaczy moduł `constraints.enforce` udostępnia funkcje `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` oraz
`enforce_foreign_key`, zwracając `Maybe.None`, gdy ograniczenie jest
spełnione, albo `Maybe.Some(ViolationDecision)` kierowane przez politykę
`OnConflict` deskryptora (oraz `OcAbort` dla kluczy obcych).

### Operacje ALTER TABLE {#alter-table-operations}

Moduł `core.database.sqlite.native.alter` rozdziela walidację schematu od wykonania.
Zbuduj migawkę walidacyjną za pomocą `validator.snapshot_new()`, `column_shape`
oraz `table_shape`. Oznacz niepustą tabelę wywołaniem `mark_non_empty()`, aby
walidacja mogła odrzucić dodaną kolumnę `NOT NULL` bez wartości domyślnej.

Przekaż operację z `op` do `engine.engine_new`. W każdym kroku `step` dostarcz
migawkę oraz wykonawcę SQL. Silnik ujmuje nazwy tabel i kolumn w cudzysłowy,
podwajając osadzone znaki cudzysłowu. Jego wykonawca zwraca `Maybe.None` przy
powodzeniu lub `Maybe.Some(message)` przy błędzie. Pomyślne wykonanie wytwarza
deltę schematu. Niepowodzenie walidacji pomija wykonanie, a silnik w stanie
końcowym ignoruje kolejne kroki. Wykonawca określa, jakie instrukcje SQL akceptuje
baza danych.

Aby uzyskać raport wpływu, przekaż deltę oraz listę wartości `delta.dependent_object`
do `delta.report_for`. Raport udostępnia liczbę obiektów objętych zmianą i zapisuje
sugestie przepisania za pomocą `add_hint` oraz `rewrite_hint_count`.

### Zapytania zakresowe R-tree {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` udostępnia samodzielny indeks
przestrzenny w pamięci. Utwórz drzewo za pomocą `tree.rtree_new(dimensions)`
dla jednego do pięciu wymiarów. Wstaw identyfikator wiersza wraz z prostokątem
ograniczającym o tym samym wymiarze. Wstawienie z niezgodnym wymiarem lub pustym
prostokątem kończy się niepowodzeniem przed modyfikacją drzewa.

`search(&box)` zwraca identyfikatory wierszy, których prostokąty nakładają się na
obszar zapytania, wliczając prostokąty stykające się z jego granicą. Indeks
utrzymuje prostokąt ograniczający każdego potomka podczas podziałów węzłów lub
usuwania wierszy. Zapytanie zbudowane z predykatów współrzędnych dostarcza
kandydatów. Przykładowo wiersz wymagający początku mniejszego lub równego 1 oraz
końca większego lub równego 10 musi zawierać 1. Próba w punkcie 1 znajduje
kandydatów, a wywołujący sprawdza oba końce przed zaakceptowaniem wiersza.
Niezgodne ograniczenia dla tego samego końca dają pusty wynik.

### Tabela wirtualna z indeksem odwróconym FTS5 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` implementuje stos pełnotekstowego
wyszukiwania w tabelach wirtualnych w siedmiu modułach:

- **`tokenizer`** — protokół `Fts5VtabTokenizer` oraz cztery wbudowane
  tokenizatory: `simple_tokenizer` (podział po znakach interpunkcyjnych ASCII +
  ujednolicanie wielkości liter), `porter_tokenizer` (stemming przyrostków),
  `unicode61_tokenizer` (świadomy UTF-8 z opcjonalnym usuwaniem znaków
  diakrytycznych) oraz `trigram_tokenizer` (nakładające się 3-gramy do
  wyszukiwania podciągów).
- **`segment`, `index` i `merger`** — niemutowalne, posortowane segmenty
  `(term → posting_list)` (`segment_from_tokens`, `segment_lookup`,
  `segment_merge`) zorganizowane w poziomy wewnątrz `Fts5Index` (`add_document`,
  międzysegmentowe `lookup`), z funkcjami `compact_step` oraz
  `compact_to_fixpoint` promującymi pełne poziomy w celu ograniczenia
  rozgałęzienia (fan-out) wyszukiwań.
- **`query`, `dml` i `functions`** — rekurencyjno-zstępujący parser i wykonawca
  zapytań `MATCH` (`term`, frazy w cudzysłowie, `AND`, `OR`, `NOT`, `NEAR(N)`)
  z oceną trafności BM25 (`rank_bm25`, `bm25_for_row`), fragmentami
  `highlight` / `snippet` oraz odzyskiwaniem przestrzeni przez `TombstoneSet`
  za pomocą `delete_row` i `optimize`.

## L6 — sesja {#l6-session}

**Odpowiedzialność.** Stan przypisany do połączenia — otwarty plik VFS, uchwyt
pagera, pamięć podręczna schematu, stan transakcji, pamięć podręczna przygotowanych
instrukcji.

**Wybrane pliki w `core/database/sqlite/native/l6_session/`**

| Plik | Przeznaczenie |
|------|---------------|
| `connection.vr` | Agregat `SqliteNativeConnection`: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + zestaw pragma na połączenie |
| `statement.vr` | `PreparedStatement` jest właścicielem skompilowanego programu, stanu wykonania i powiązań parametrów |
| `statement_lifecycle.vr` | Wiązanie wartości, przechodzenie przez wiersze, inspekcja ich kolumn, resetowanie lub finalizacja instrukcji |
| `sql_value.vr` | Pierwszorzędne wartości klas składowania `SqlValue`, znaczniki `ColumnType`, koercje typów SQLite oraz funkcje pomocnicze UTF-16 |
| `sqlite_schema_parser.vr` | Dekoduje pięciokolumnowe wiersze `sqlite_schema` na wpisy katalogowe `TableMeta` i `IndexMeta` |
| `statement_cache.vr` | Ograniczona pamięć podręczna LRU przygotowanych instrukcji indeksowana tekstem SQL i unieważniana przez generację `SchemaCache` |
| `schema_cache.vr` | Katalog tabel / indeksów / wyzwalaczy / widoków w pamięci; przebudowywany przy DDL; migawka na transakcję |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — synchronizacja pozycji kursorów w transakcjach wieloinstrukcyjnych |
| `mod.vr` | Publiczne reeksporty |

Każde połączenie jest właścicielem swoich wywołań zwrotnych transakcji i wierszy.
Punkt zaczepienia zatwierdzenia (commit hook) może zwrócić `CdAbort(reason)`.
Połączenie wycofuje transakcję, wywołuje raz swój punkt zaczepienia wycofania
i zwraca wywołującemu `IoFailure(reason)`. Połączenie z pustym gniazdem zatwierdzenia
kontynuuje zatwierdzanie.

`UpdateHook.on_update(op, db, table, rowid)` przejmuje własność nazw bazy danych
i tabeli. Mostek L6 dostarcza zarejestrowane zmiany, gdy ukończona instrukcja
publikuje swoje wiersze. Nieprzejrzysta rejestracja w `hooks_api.engine.HooksEngine`
przechowuje numeryczny uchwyt danych użytkownika. `install` zwraca poprzedni uchwyt
dla danego rodzaju zdarzenia. Dyspozytor przyjmuje rejestr `HookCallbacks`
zawierający wykonywalne obiekty wywołań zwrotnych.

Każde połączenie ma rejestr rozróżniający wielkość liter dla danych rozszerzeń.
Użyj `connection.registry_mut().client_data_mut()`, aby zarejestrować nazwany
uchwyt `Int64` za pomocą `sqlite3_set_clientdata(name, handle, destructor)`.
Destruktor to opcjonalna funkcja `fn(Int64)`. Zastąpienie uchwytu, wyczyszczenie
jego nazwy lub porzucenie połączenia wywołuje ten destruktor raz ze zwolnionym
uchwytem. Przekazanie zera czyści nazwę. `sqlite3_get_clientdata` zwraca zero dla
brakującej nazwy. Nowe rejestracje zgłaszają błędy alokacji wywołującemu.

`load_schema_from_rows` wczytuje wpisy tabel i widoków z pięciokolumnowych
wierszy `sqlite_schema`. Analizuje zapisaną instrukcję CREATE, sprawdza nazwę
i rodzaj obiektu oraz wymaga dodatniej strony głównej dla tabeli i zera dla widoku.
Tabele zachowują przeanalizowane kolumny, klucze główne i DDL pod podaną nazwą
schematu. Zniekształcona instrukcja lub niespójny wpis katalogu zwiększa licznik
błędów parsowania w raporcie.

Wiązania pozycyjne zaczynają się od jeden. `step_one` zwraca `SoRowReady`, gdy
wiersz jest dostępny. Odczytaj jego kolumny indeksowane od zera przed kolejnym
krokiem. `column_value` zwraca rejestr null poza tym oknem lub dla nieprawidłowego
indeksu. Nazwy kolumn i zadeklarowane typy są dostępne przed wykonaniem kroku.
Nieprawidłowe indeksy metadanych zwracają pusty tekst.

`reset(&mut stmt, false)` przewija wykonanie na początek i zachowuje powiązane
wartości. `reset(&mut stmt, true)` czyści je do SQL NULL. `finalize` zwalnia
stan wykonania i powiązania. Dalsze operacje wiązania, resetu i finalizacji
zwracają `LeAlreadyFinalized`, a `step_one` zwraca `SoErrored`.

`next_stmt.StmtList` śledzi aktywne uchwyty instrukcji w kolejności rejestracji.
Zero jest zarezerwowane. `sqlite3_next_stmt(&list, 0)` zwraca pierwszy uchwyt,
a przekazanie ostatniego uchwytu lub nieznanego uchwytu zwraca zero. Finalizacja
jednego uchwytu zachowuje kolejność pozostałych. `walk_all` odwiedza każdy aktywny
uchwyt dokładnie raz.

`iter.collect_all` przekazuje uchwyt instrukcji do wywołania zwrotnego wiersza
i zwraca liczniki poprzez `rows_yielded()`, `steps_taken()` oraz `busy_count()`.
Wynik zajętości kończy tę próbę zbierania. Wykonanie kroku na końcowym
`StmtCursor` zwraca `RawMisuse` bez ponownego wywoływania hosta.

`ViewStore.lookup` zwraca posiadaną definicję widoku. Edycja jej aliasów
pozostawia zapisaną definicję nienaruszoną. `if_not_exists` zachowuje pierwszą
definicję w przypadku duplikatu, a `names()` wymienia widoki w kolejności wstawiania.
`BuildManifest.has_feature` sprawdza dokładną nazwę funkcji zapisaną w manifeście.
Moduł `core.database.sqlite.native.distribution.features.feature_lookup` akceptuje warianty wielkości liter ASCII.

Moduł `limits` udostępnia moduł śledzenia limitów dla wywołujących raportujących
zużycie. Przekaż wymiar, limit i politykę do `policy_config`, a następnie
zarejestruj konfigurację przez `LimitTracker.configure`. Wartość równa limitowi
jest dozwolona. Powyżej limitu polityka permisywna rejestruje i dopuszcza każde
naruszenie, polityka ścisła odrzuca je, a polityka miękkiego ostrzeżenia ostrzega
raz przed odrzucaniem kolejnych naruszeń w tym wymiarze. Ponowna konfiguracja
zachowuje bieżącą wartość i licznik naruszeń. `reset_running_values` zeruje
bieżące sumy zużycia. `rearm_soft_warn` zeruje liczniki naruszeń dla wymiarów
z miękkim ostrzeżeniem. Obie operacje zachowują dziennik naruszeń.

Katalog `attach_detach_api` śledzi schematy pomocnicze w pamięci. Przekaż
posiadaną dyrektywę do `AttachEngine.attach`. Wyszukiwanie przez `get` oraz
usuwanie przez `detach` używają tego samego porównywania ASCII bez rozróżniania
wielkości liter. Pomyślne wyszukiwanie zapożycza oryginalny alias, nazwę pliku
i flagę URI. Nazwy `main` i `temp` są zarezerwowane. Odrzucone operacje zachowują
katalog i jego liczniki.

Moduł `hash_api.table` mapuje nazwy identyfikatorów na uchwyty `Int64`. Składa
litery ASCII A–Z przed każdą operacją na mapie i zachowuje wszystkie pozostałe
znaki. `find_value` oraz `remove` zwracają `Maybe<Int64>`, dzięki czemu zapisane
zero jest odróżnialne od nieobecnego klucza. Zastąpienie uchwytu pozostawia licznik
wstawień bez zmian. Pomyślne usunięcie zwiększa licznik usunięć o jeden.

**Tryb transakcji.** `TxState` śledzi `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Przejścia odpowiadają klasycznej semantyce SQLite:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (rezerwuje blokadę zapisu)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (uzyskuje blokadę wyłączną)
Deferred    ──pierwszy zapis─▶ Immediate
Immediate   ──zmiana schematu▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Katalogi określające zachowanie.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — publiczne API {#l7-public-api}

**Odpowiedzialność.** Cienka fasada widoczna dla aplikacji. Mapuje błędy L6 na
zwracany użytkownikowi `DbError`, utrzymuje bramki uprawnień (`CmRead` / `CmWrite` /
`CmAdmin`) oraz udostępnia ergonomiczne skróty `execute` / `query_first_row` /
`query_all` oparte na cyklu prepare-step-finalize.

**Pliki.** `core/database/sqlite/native/l7_api/`.

| Plik | Przeznaczenie |
|------|---------------|
| `database.vr` | Agregat `Database`; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; powierzchnia wysokiego poziomu |
| `transaction.vr` | Afiniczny uchwyt `SqliteTransaction` oraz `TxKind`. Operacja `Database.with_transaction` o ograniczonym zasięgu i jej sesja znajdują się w `database.vr`. |
| `backup.vr` | Kopia zapasowa online — afiniczny `BackupSession`, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook` oraz `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | Typowane `pragma_get` / `pragma_set` nad `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; dopasowane opakowania `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | Przyrostowe we/wy BLOB — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, konstruktory w pamięci i plikowe oraz zawężanie uprawnień |
| `hook_registry.vr` | Niezależny rejestr wywołań zwrotnych z wieloma subskrybentami na zdarzenie |
| `capability.vr` | `ReadCap`, `WriteCap` oraz `AdminCap` |
| `mod.vr` | Publiczne reeksporty |

`hook_handle_registry_new()` tworzy niezależny rejestr. Każda rejestracja zwraca
uchwyt przypisany do tego rejestru. `is_live` oraz `unregister` odrzucają uchwyty
z innego rejestru nawet wtedy, gdy oba wydały ten sam numer gniazda dla tego samego
zdarzenia. Usunięcie subskrybenta pozostawia inne uchwyty ważne. Wywołania zwrotne
zatwierdzenia uruchamiają się w kolejności rejestracji, a każde weto przerywa
łączną decyzję.

`open_memory_readonly()`, `open_memory_readwrite()` oraz `open_memory_admin()`
zwracają typowane połączenia odpowiednio z dostępem do odczytu, zapisu i
administracyjnym. Odpowiednikami opartymi na plikach są `open_typed_readonly(path)`,
`open_typed_readwrite(path)` i `open_typed_admin(path)` w `l7_api`. Administrator
może wywołać `demote_to_write()` lub `demote_to_read()`. Pisarz może wywołać
`demote_to_read()`. Każde wywołanie konsumuje połączenie i zachowuje jego sesję
w węższym trybie. Współdzielone zapożyczenie `as_untyped()` udostępnia ten sam tryb
funkcjom `ensure_writable()` i `ensure_admin()`. Połączenie tylko do odczytu zwraca
z tych strażników `NotWritable` i `NotAdmin`. Połączenie do zapisu przechodzi
strażnika zapisu i zwraca `NotAdmin` ze strażnika administracyjnego.

**Granica w górę.** `Database`, `PreparedStatement`, `SqliteTransaction` (reeksportowany jako `Transaction` przez `core.database.sqlite`),
`BackupSession`, `PragmaValue` oraz `SqliteApiDbError`; osiem protokołów punktów zaczepienia
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) znajduje się w
`core.database.sqlite.native.ext.hooks`.

Katalog `open_v2.target.parse_target(filename, uri_enabled)` klasyfikuje pustą
nazwę jako tymczasową, a dokładną nazwę `:memory:` jako znajdującą się w pamięci.
Przy włączonej obsłudze URI prefiks `file:` pisany małymi literami wybiera URI.
Zwracany cel zachowuje swój oryginalny tekst UTF-8, wliczając sekwencje ucieczki
i parametry zapytania. `filename_api.filename.new_handle(path)` buduje konwencjonalne
nazwy plików towarzyszących. Akcesory `sqlite3_filename_*` w `filename_api.engine`
zwracają posiadany tekst, który pozostaje użyteczny po wyjściu uchwytu poza zakres.
[Nazwy plików URI w SQLite](https://www.sqlite.org/uri.html) · [Cele otwierania](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` rozpoznaje trzy tryby dostępu SQLite:
`SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE` oraz
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Inne kombinacje tych trzech bitów
zwracają `AmInvalid`. `open_v2.flags.is_valid` odrzuca ponadto wzajemnie
wykluczające się opcje muteksów lub pamięci podręcznej. `OpenResult.OrOpened`
udostępnia pola `handle` i `target`. `OpenResult.OrFailed` udostępnia rozszerzony
kod `code` oraz powód `reason`. `result_extended_code` zwraca zero w przypadku
powodzenia i numeryczny kod rozszerzony w przypadku niepowodzenia.
[Flagi otwierania w SQLite](https://www.sqlite.org/c3ref/open.html)

Akcesory `filename_api.engine.sqlite3_uri_boolean` i `sqlite3_uri_int64` zwracają
wartość domyślną wywołującego dla brakującego klucza. Akcesor całkowity akceptuje
wartości dziesiętne ze znakiem w całym zakresie limitów `Int64` oraz słowa
szesnastkowe takie jak `0xffffffffffffffff` (−1). Nieprawidłowe i przepełniające
wartości zwracają wartość domyślną. Akcesor logiczny rozpoznaje `yes`, `true`, `on`,
`no`, `false` i `off` niezależnie od wielkości liter ASCII. Gdy tekst zaczyna się od
cyfry, katalog podąża za swoim celem zgodności z SQLite 3.45.0 i sprawdza młodszy
bajt nieujemnego prefiksu całkowitego mieszczącego się w `Int32`. Przepełniający
prefiks numeryczny daje fałsz. Na przykład `22tail` daje prawdę, a `256` daje fałsz.
Samodzielny `uri_param_decode_api.decoder` używa tych samych konwersji.
[Wartości parametrów URI w SQLite](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` mapuje nazwy schematów na
nieprzejrzyste adresy plików dostarczane przez wywołującego. Zduplikowana rejestracja
zachowuje oryginalny adres. Wyszukiwanie zwraca posiadany uchwyt, którego
`file_ptr()` wynosi zero dla nieznanego schematu lub zarejestrowanego adresu zerowego.
Usunięcie rejestracji pozostawia wcześniej zwrócone wartości uchwytów nienaruszone.
VFS kontroluje czas życia leżącego u podstaw obiektu pliku.
[Rejestr obiektów plików](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

Katalog `schema_version_api.engine.VersionEngine` modeluje ciasteczko schematu,
wersję użytkownika oraz identyfikator aplikacji jako 32-bitowe słowa nagłówka ze
znakiem. `bump_schema_version()` zlicza zapisywalną zmianę schematu w `ddl_commits()`.
Ciasteczko zawija się od 2147483647 do −2147483648. Silnik tylko do odczytu
zachowuje wszystkie trzy słowa i zwraca `SoReadOnly` z obu metod ustawiających.
W trybie zapisu liczba całkowita spoza zakresu przekazana do `set_user_version`
lub `set_application_id` zapisuje zero, zgodnie z dziesiętnym przypisaniem PRAGMA
w SQLite. [Nagłówek bazy danych SQLite](https://www.sqlite.org/fileformat2.html#the_database_header)

Samodzielne silniki `bind_blob_v2.engine` i `bind_text_v2.engine` śledzą
specyfikację zarejestrowaną w każdym gnieździe parametru indeksowanym od jeden.
W obu silnikach `bound_size(index)` zwraca `Some(0)` dla powiązanej wartości o
zerowej długości oraz `None` dla gniazda pustego lub spoza zakresu. Dla tekstu
zarejestrowana długość `-1` żąda zakończenia znakiem NUL. Ponowne powiązanie
zastępuje to gniazdo, a `clear(index)` czyści wyłącznie to gniazdo. Odrzucone
powiązanie zwiększa `rejection_count()` i zachowuje poprzednie powiązanie.

Samodzielny `bind_zeroblob.engine` przechowuje rozmiar każdego wypełnionego zerami
obiektu BLOB według jego jednobazowego indeksu parametru. `bound_size(index)`
zwraca `Some(0)` dla pustego BLOB oraz `None` po wyczyszczeniu tego parametru.
Ujemny 32-bitowy rozmiar ze znakiem wiąże pusty BLOB. Przy rozmiarze 64-bitowym
`bind_with_budget` sprawdza bieżący limit długości połączenia przed zastąpieniem
powiązania. Zbyt duże żądanie zwraca `SQLITE_TOOBIG` i zachowuje poprzednią wartość.

Samodzielna kolejka w `core.database.sqlite.native.unlock_notify` śledzi, które
połączenia oczekują na każdego blokującego. Zarejestruj żądanie za pomocą
`UnlockNotifyEngine.sqlite3_unlock_notify`. Zwraca zero w przypadku powodzenia
i sześć (`SQLITE_LOCKED`), jeśli żądanie utworzyłoby cykl oczekiwania. Przekazanie
`cancel_request(blocked)` usuwa rejestrację tego połączenia. `blocker_released`
usuwa wszystkie rejestracje dla danego blokującego i zwraca ich liczbę.
Rejestracje dla innych blokujących pozostają w kolejce.

Na macOS kod natywny może zwrócić niepoprawną wartość `sqlite3_value_int64` po
ustawieniu podtypu i flag wiązania dla wartości całkowitej. Sekwencja zapytań o
nazwę schematu, nazwę pliku i status tylko do odczytu na samodzielnym `DbHandle`
może również zakończyć natywny program. Interpreter zwraca ładunek całkowity
i kończy te zapytania o schemat.

Samodzielny licznik połączenia w `core.database.sqlite.native.changes.counter`
rejestruje ukończone zapisy za pomocą `record_statement(direct_rows)`. Użyj
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)`, aby uwzględnić
w sumie zapisy wyzwalaczy i kluczy obcych. Odczyt pozostawia licznik ostatniej
ukończonej instrukcji nienaruszony. Kolejna aktualizacja dotycząca zera wierszy
ustawia go na zero. Użyj `sqlite3_changes64` i `sqlite3_total_changes64` z
bliźniaczego modułu `engine` dla liczb przekraczających 32-bitowy zakres ze
znakiem. `snapshot_of` przechwytuje łącznie licznik instrukcji, sumę oraz ostatni
rowid wstawienia. [Liczniki instrukcji w SQLite](https://www.sqlite.org/c3ref/changes.html)
i [sumy połączenia](https://www.sqlite.org/c3ref/total_changes.html).

Samodzielne kolektory w `core.database.sqlite.native.status` przyjmują zdarzenia
i pomiary od swojego wywołującego. `ProcessStatus.note_allocation` przyjmuje
żądany rozmiar oraz rozmiar naliczony przez alokator. Zwolnienie tej alokacji
zmniejsza zarówno liczbę bajtów w użyciu, jak i liczbę aktywnych alokacji.
Odczytanie i zresetowanie licznika procesu zwraca jego poprzedni szczyt i rozpoczyna
następny przedział od bieżącej wartości. Szczyty żądań alokacji oraz głębokości
parsera rozpoczynają kolejny przedział od zera.
[Liczniki procesu w SQLite](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

Model alokacji w `core.database.sqlite.native.free_api` zwraca nieprzejrzyste
uchwyty. `FreeEngine.sqlite3_msize` odczytuje żądany rozmiar uchwytu.
`FreeEngine.snapshot()` zwraca w tej kolejności aktywne bajty, udane alokacje,
zwolnienia oraz zmiany rozmiaru. Zmiana rozmiaru przekraczająca skonfigurowany
twardy limit zachowuje oryginalny uchwyt i jego rozliczenie.

Model dla pojedynczego połączenia w `core.database.sqlite.native.db_release_memory_api`
zlicza zarówno zajęte gniazda lookaside, jak i możliwe do zwolnienia bajty
pamięci podręcznej stron. `DbReleaseEngine.sqlite3_db_release_memory()` opróżnia
oba zasoby. Odczytaj skumulowaną liczbę bajtów za pomocą `released_bytes()`.
Drugie opróżnienie pozostawia licznik bez zmian, dopóki więcej pamięci nie stanie
się dostępne do zwolnienia.

Model weryfikacji `cksm_file` rejestruje wynik sprawdzenia strony.
`CksmEngine.verification_status()` zapożycza najnowszy status. Przekaż go do
`status.is_ok` lub `status.corrupt_count`, aby sprawdzić rezultat. Raport z
uszkodzonymi stronami zwraca `SQLITE_CORRUPT` (11) i zapisuje te strony.

Samodzielny silnik `deserialize` odrzuca pusty obraz lub niedodatni rozmiar
strony. Na niepustym obrazie z dodatnim rozmiarem strony flaga tylko do odczytu
ma pierwszeństwo przed flagą zmiany rozmiaru.

Polityka sterty w `core.database.sqlite.native.soft_heap` śledzi aktywne
bajty w jednym miejscu. Miękki próg wyzwala wywołanie zwrotne odzyskiwania pamięci.
Alokacja nadal może się powieść, gdy wywołanie zwrotne niczego nie zwolni. Twardy
próg odmawia alokacji, która przekroczyłaby go po odzyskiwaniu pamięci. W razie
odmowy aktywne użycie spada o liczbę faktycznie odzyskanych bajtów.

W `memory_stats.engine` wywołanie `sqlite3_memory_highwater(&mut counter, true)`
zwraca poprzedni szczyt i resetuje go do bieżącego użycia. Ujemny argument dla
którejkolwiek funkcji ustawiającej limit sterty odczytuje bieżący limit.
[Limity sterty w SQLite](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
oraz [statystyki alokatora](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` śledzi budżet bajtów
dostarczony przez wywołującego. Utwórz `ReleaseEngine` za pomocą `engine.new_engine()`
i ustaw dostępne bajty przy użyciu `set_reclaimable`. Ujemny budżet staje się
zerem. `request.from_int` tworzy żądanie i traktuje niedodatnie wartości jako
zero. `sqlite3_release_memory(&request)` zwraca mniejszą z żądanej i dostępnej
liczby bajtów i odejmuje tę kwotę od budżetu. `released_bytes()` raportuje
skumulowaną liczbę zwolnionych bajtów. `call_count()` uwzględnia żądania, które
zwalniają zero bajtów.

Przy 50 dostępnych bajtach żądanie zerowe zwalnia zero bajtów. Kolejne żądanie
na 20 bajtów zwalnia 20 bajtów i pozostawia 30 dostępnych.

`DbStatus.read` zwraca parę. Trafienia alokacji lookaside oraz dwa powody chybień
pojawiają się w jej drugim komponencie. Trafienia, chybienia i zapisy pamięci
podręcznej pagera pojawiają się w jej pierwszym komponencie. `read_and_reset`
czyści wybrany licznik zdarzeń i zwraca jego poprzednią wartość. Odczyt pamięci
nadal raportuje bieżącą liczbę bajtów w użyciu. Dla ośmiu selektorów zdarzeń w
`StmtStatus` obie metody zwracają pojedynczy licznik. Zresetowanie licznika
sortowań pozostawia licznik przebiegów nienaruszony.
[Liczniki połączeń w SQLite](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
oraz [liczniki przygotowanych instrukcji](https://www.sqlite.org/c3ref/stmt_status.html).

Rejestrator w pamięci w `core.database.sqlite.native.session.recorder` zwraca
`ChangeSet` z `take_changeset()` i rozpoczyna nowy zbiór. `entries()` zapożycza
zarejestrowane zdarzenia w kolejności. Każdy `Change` udostępnia swoją operację,
nazwę tabeli, klucz główny oraz stare i nowe wartości kolumn. `iter()` zwraca
niezależnie posiadaną listę zdarzeń.

Przekaż mutowalny mechanizm rozwiązywania konfliktów do `session.apply.apply`,
aby przetworzyć zbiór zmian. Wywołania zwrotne magazynu i mechanizm rozwiązywania
konfliktów zapożyczają każde zdarzenie w kolejności rejestracji. Stanowy mechanizm
rozwiązywania konfliktów może zachować nazwę tabeli lub posiadaną migawkę i zbadać
ją po wyjściu zbioru zmian poza zakres. Raport zlicza zdarzenia zastosowane,
pominięte i zastąpione. Każda decyzja zapisuje, co stało się z tym zdarzeniem,
wliczając pominięcie. Przerwanie zatrzymuje przetwarzanie przed kolejnym zdarzeniem.

Producent replikacji utrzymuje osobną skrzynkę nadawczą dla każdej zarejestrowanej
repliki. Potwierdzenie kolejkowanej pozycji usuwa jej prefiks z tej skrzynki
nadawczej. Przyszła pozycja zostaje odrzucona. Opróżnienie jednej repliki pozostawia
pozostałe dostępne dla ich własnych konsumentów. Konsument zapisuje pozycję i epokę
po pomyślnym działaniu dostarczonego aplikatora stron, dzięki czemu nieudany zapis
można ponowić. Bliźniacze moduły replikacji definiują przejścia promocji roli
`ReplicationRole` (`Primary ↔ Standby`, `Replica → Primary`,
`Standby → Primary | Replica`, przy zablokowanej roli `Witness`), walidację
uzgadniania (handshake) (`protocol.validate_hello`) oraz śledzenie dotkliwości
opóźnienia ramek/czasu (`lag.LagTracker`).

Funkcja `patch.from_changeset` sesji rzutuje zaktualizowane kolumny na komórki
łatki (patch). Komórka zawierająca `None` zachowuje zapisaną wartość. Komórka
zawierająca `Some(Register.RNull)` zapisuje SQL NULL. W `session.combinator`
funkcja `invert` odwraca kolejność zdarzeń i zamienia miejscami stare oraz nowe
wartości wiersza, natomiast `concat`, `strip_table` i `filter` składają,
przycinają oraz filtrują predykatowo zbiory zmian w pamięci.

Funkcje SQL definiowane przez użytkownika oraz ładowalne rozszerzenia cog
znajdują się w `core.database.sqlite.native.ext`: `fn_flags` dostarcza
`flags_default`, `flags_pure` (deterministyczne + nieszkodliwe) oraz
`flags_random` (tylko wywołanie bezpośrednie); `scalar` definiuje `ScalarFn` i
`ClosureScalar`; `aggregate` definiuje `AggregateFn` ze stowarzyszonym
`type State` (`CountAll`, `SumInt`, `MaxInt`, `Concat`); `window` definiuje
świadome ramek `WindowFn` (`RowNumber` oraz przesuwne `WSum` obsługujące
`step_forward` i `step_back`); a `loadable.LoadGate` zabezpiecza punkty wejścia
rozszerzeń cogów Verum za pomocą jawnego przełącznika opt-in.

Wbudowane funkcje SQL rezydują obok warstw L4/L5 w
`core.database.sqlite.native.builtins`: `registry` stanowi jedyne źródło prawdy
dla kodów wire (`ScalarKind`, `kind_code`/`kind_from_code`, `kind_from_name`,
`Arity`, `AggregateKind`), a `dispatch.eval_scalar` kieruje kody operacji VDBE
`ScalarFn` poprzez kwalifikowane wywołania do `string_fns`, `numeric_fns`,
`math_fns`, `meta_fns` i `datetime_fns` obok `aggregate_fns`, `window_fns` oraz
`json_fns`/`json_path`. Przełączniki funkcji czasu kompilacji i metadane wersji
znajdują się w `distribution/{version, features, manifest}` (z flagą
`ENABLE_LOAD_EXTENSION` wyłączoną domyślnie), natomiast wbudowane tabele
wirtualne (`vtabs/{protocol, index_info, registry, generate_series, csv,
dbstat, json_each, pragma_table, rtree}`) implementują synchroniczny protokół
kursora na bazie `Register`.

Aplikacje mogą również rejestrować pomiary w `MetricRegistry` z modułu
`core.database.sqlite.native.observability.registry` (korzystając z
`MetricObsCounter`, `MetricObsGauge` oraz pogrupowanego w przedziały opóźnień
`MetricObsHistogram` z modułu `metric`). Bliźniaczy moduł `exporter` udostępnia
`prometheus()` (tekstowy format ekspozycji Prometheusa), `json_lines()` (jeden
obiekt JSON na metrykę z zachowaniem cudzysłowów, ukośników wstecznych, znaków
sterujących i Unicode) oraz `otlp()` / `otlp_export` (ustrukturyzowane rekordy
`OtlpDataPoint`). Do korelacji przedziałów (span) moduł `observability.span`
udostępnia `TraceCtx`, `TracingSpan` oraz `BufferingSink`.

### Wyzwalacze, kopia zapasowa online i symulacja deterministyczna {#triggers-backup-dst}

Trzy dodatkowe podsystemy modelują polityki cyklu życia czasu wykonania obok
głównego stosu L0–L7:

- **Wyzwalacze (`core.database.sqlite.native.triggers`)** — `spec` modeluje
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) oraz `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) obok predykatów
  `has_old_row` / `has_new_row`; `store.TriggerStore` indeksuje i usuwa
  wyzwalacze na tabelę bez rozróżniania wielkości liter; a `fire` egzekwuje
  reguły wyszukiwania OLD/NEW w `RowBinding`, semantykę konfliktów
  `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` oraz limity głębokości rekursji
  (`check_fire`).
- **Kopia zapasowa online (`core.database.sqlite.native.backup`)** —
  `state.BackupEngineHandle` śledzi przejścia kopiowania stron
  `BpInitialised → BpStreaming → BpDone | BpFailed` z wycofaniem przez
  `record_reread()`, gdy współbieżne zapisy zabrudzą już skopiowane strony;
  `policy` dostarcza strategie ograniczania tempa `UnlimitedThrottle`,
  `BoundedPagesThrottle` i `AdaptiveThrottle`; a `progress.ProgressTracker`
  emituje migawki przepustowości/ETA oraz jednowierszowe podsumowania `render`.
- **Symulacja deterministyczna (`core.database.sqlite.native.dst`)** —
  `seed.DstSeed` (xoshiro256** inicjowany przez SplitMix64), `op.DbOp` /
  `DstOpStream`, `fault.FaultSchedule` (punkty wstrzykiwania błędów wyszukiwane
  binarnie z pierwszeństwem `FaultPowerLoss`), `generator.DstGenerator`,
  wyrocznia trwałości/atomowości `oracle.Oracle` (`oracle_replay`),
  `harness.DstHarness` (wyznaczanie granicy trwałości i obcinanie po awarii)
  oraz `bridge.drive` (`op_to_sql` i niezależny od magazynu sterownik
  odtwarzania). Dopóki nie pojawią się wstrzykiwanie błędów VFS na poziomie
  pagera oraz symulacja zaniku zasilania na plikach, `dst.bridge` działa w
  trybie odtwarzania wykonania zamiast pełnej weryfikacji odzyskiwania po
  awarii na dysku.

### Widoki, statystyki, integralność, vacuum i wyrocznia różnicowa {#maintenance-and-differential-subsystems}

Pięć dodatkowych podsystemów w czystym Verum obsługuje widoki schematu,
statystyki planera zapytań, konserwację bazy danych oraz testowanie między
silnikami:

- **Widoki (`core.database.sqlite.native.views`)** — `spec.ViewDef` przechowuje
  SQL widoku, zakres tymczasowy/schematu oraz opcjonalną arność aliasów kolumn;
  `store.ViewStore` zapewnia rejestrację na poziomie połączenia z odrzucaniem
  duplikatów (`VseDuplicateName`) lub idempotentnością `IF NOT EXISTS`,
  wyszukiwanie, listowanie nazw oraz semantykę usuwania.
- **Statystyki planera (`core.database.sqlite.native.statistics`)** — `stat1`
  modeluje tabele duplikatów prefiksowych `sqlite_stat1`
  (`Stat1Row.distinct_keys`, `is_unique_prefix`, wyszukiwanie w `Stat1Table`);
  `histogram` implementuje skumulowane histogramy próbek `sqlite_stat4`
  (`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`);
  `analyze.AnalyzeEngine` steruje maszyną stanów dla tabeli
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`;
  a `selectivity` przekształca predykaty `PredicateShape` w ograniczone do
  `[0.0, 1.0]` współczynniki za pomocą `combine_and`/`combine_or`.
- **Sprawdzanie integralności (`core.database.sqlite.native.integrity`)** —
  `error` definiuje 15-wariantową taksonomię `IntegrityError` pogrupowaną w
  pięć kategorii `ErrorClass` (`EcStructural`, `EcBtree`, `EcRecord`,
  `EcForeignKey`, `EcIndex`); `mode` filtruje błędy według `CheckMode`
  (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`);
  `report.IntegrityReport` zlicza odwiedzone strony, wiersze, czas trwania oraz
  liczności dla poszczególnych klas; a `engine.IntegrityEngine` uruchamia pełną
  sześciostopniową sekwencję dla `CmIntegrity` lub skrócone przejście po
  stronach/B-drzewie dla `CmQuick` i `CmCellSize`.
- **Vacuum i przycinanie listy wolnych stron (`core.database.sqlite.native.vacuum`)** —
  `mode` koduje `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) oraz
  autoryzację `mode_permits` dla operacji `VacuumOp`;
  `incremental.IncrementalSession` opróżnia strony listy wolnych stron w
  kolejności LIFO zgodnej z SQLite aż do zadanego limitu; `relocator.Relocator`
  utrzymuje idempotentne mapowania stron `(src → dst)` oraz rejestry usuniętych
  stron na potrzeby przepisywania wskaźników rodziców; a `engine.Engine`
  prowadzi pełne VACUUM przez fazy
  `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Wyrocznia różnicowa (`core.database.sqlite.native.differential`)** — `case`
  oraz `result` definiują akcje konfiguracyjne `DifferentialCase`, tryby
  restrykcyjności `CaseMode` i migawki wierszy/efektów ubocznych `RunResult`;
  `compare` paruje obserwacje Loom i referencyjnego C-SQLite w trybach
  `CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass` oraz `CmSideEffect`; a
  `oracle.DifferentialOracle` rejestruje wyniki `CaseReport`, śledzi
  `first_mismatch()` i formatuje jednowierszowe podsumowania CI.

### Autoryzacja, wiązanie parametrów, eksport, limity, renderowanie SQL i transakcje {#operational-and-wire-subsystems}

Dziesięć podsystemów operacyjnych obsługuje wiązanie parametrów instrukcji,
autoryzację w czasie kompilacji, parsowanie URI i kodowania tekstu, arytmetykę
daty/czasu, renderowanie EXPLAIN, limity zasobów, rozwijanie/normalizację SQL,
zrzut/przywracanie oraz transakcje dla poszczególnych schematów:

- **Autoryzator (`core.database.sqlite.native.auth`)** — `action` renderuje i
  klasyfikuje wszystkie 21 wariantów `AuthAction` (`is_dml`/`is_ddl`/`is_meta`/`is_read`);
  `decision` egzekwuje pierwszeństwo `Deny > Ignore > Allow` z SQLite; a
  `dispatch` dostarcza `Authorizer` z wbudowanymi hakami `AllowAll` oraz
  `AuthReadOnly`.
- **Wiązanie parametrów (`core.database.sqlite.native.bind`)** — `error` mapuje
  pięć wariantów `BindError` na kody statusu SQLite (`25`/`21`/`18`/`5`);
  `param` modeluje `TypedParam`, w tym leniwy `TpZeroBlob(n)`; `index.ParamIndex`
  deduplikuje gniazda anonimowe (`?`), numerowane (`?N`) oraz nazwane
  (`:x`/`$x`/`@x`); a `bindset.BindSet` egzekwuje granice indeksowane od 1,
  strażniki zajętej instrukcji, limity ładunku oraz semantykę `reset` a `clear`
  w SQLite.
- **Zrzut i przywracanie (`core.database.sqlite.native.export`)** — `value`
  renderuje literały SQL i podnosi L6 `SqlValue` przez `from_sql_value`;
  `schema_dump` emituje DDL uporządkowany według zależności
  (`TABLE → INDEX → VIEW → TRIGGER`), domyślnie odfiltrowując wewnętrzne tabele
  `sqlite_*`; `data_dump` renderuje `DfInsert`, zgodny z RFC-4180 `DfCsv` oraz
  escapowany `DfJsonl`; a `restore.RestoreEngine` dzieli instrukcje z
  uwzględnieniem cudzysłowów i komentarzy do ścisłego lub tolerancyjnego
  odtwarzania.
- **Nazwy plików URI i kodowanie tekstu (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` dekoduje procentowo URI `file:` i scala
  rozpoznane klucze (`vfs`, `mode`, `cache`, `psow`, `nolock`, `immutable`) do
  `UriParams`; `text_encoding/{kind, bom, detect_encoding}` wykrywa znaczniki
  BOM UTF-8/UTF-16LE/UTF-16BE i w razie braku BOM stosuje heurystyki bajtów
  zerowych.
- **Data/czas, EXPLAIN, limity, renderowanie SQL i transakcje (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` dostarcza
  milisekundowy `DatetimeInstant`, konwersje dni juliańskich, parsowanie
  ISO-8601 z przesunięciami strefowymi, 14 modyfikatorów oraz `strftime`;
  `explain` formatuje tabele kodów operacji VDBE oraz wcięte drzewa planu
  zapytania; `limits.LimitTracker` egzekwuje siedem limitów `LimitDimension` w
  ramach polityk `Permissive`/`SoftWarn`/`Strict` wraz z `BreachJournal`;
  `sql_render` implementuje renderowanie literałów, rozwijanie symboli
  zastępczych oraz normalizację dla pamięci podręcznej planów; a `txn.TxnEngine`
  śledzi stany `TxNone`/`TxRead`/`TxWrite` per schemat oraz najwyższego poziomu
  `autocommit`.

### Współbieżność, blokowanie, logowanie, profilowanie, tabele cieniowe i status {#concurrency-logging-and-introspection-subsystems}

Dziewięć kolejnych podsystemów uruchomieniowych modeluje dostęp do wierszy,
protokoły dziennika/blokad, prymitywy współbieżności, katalogi cieniowe oraz
telemetrię:

- **Dostęp do kolumn, kompletność SQL i logowanie (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}` modeluje `ColumnSpecList`, pięć klas
  przechowywania SQLite, konwersje typu best-effort
  `to_int64`/`to_double`/`to_text`/`to_blob` oraz `ResultRow`;
  `complete/{state, scanner, engine}` implementuje `sqlite3_complete_bytes` z
  uwzględnieniem cudzysłowów, komentarzy i zagnieżdżenia
  `CREATE TRIGGER ... BEGIN ... END;`; a `log/{level, record, sink, engine}`
  kieruje powiadomienia, ostrzeżenia i błędy `sqlite3_log` przez ograniczone
  bufory kołowe z filtrowaniem progowym.
- **Tryby dziennika i protokół blokad zakresów bajtów (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}` klasyfikuje wszystkie sześć
  trybów dziennika SQLite (`delete`, `truncate`, `persist`, `memory`, `wal`,
  `off`) i wyznacza kroki `TransitionPlan` z blokadą wyłączną dla wejścia/wyjścia
  z trybu WAL; `lockfile/{region, state, transition}` definiuje przesunięcia
  blokad zakresów bajtów SQLite przy 1 GiB (`PENDING_BYTE`, `RESERVED_BYTE`,
  `SHARED_FIRST`), pięciostanową kratę rang blokad oraz poprawne plany przejść
  zakresów bajtów w VFS.
- **Kontrola współbieżności (`core.database.sqlite.native.concurrency`)** —
  `busy` implementuje `BusyPolicy` (`NoRetry`, `ConstantRetry`,
  `ExponentialRetry`); `deadlock.WaitForGraph` wykrywa iteracyjnie cykle
  oczekiwania na potrzeby przebiegów DST; `pool.DbConnectionPool` zarządza
  dzierżawami LIFO z licznikami sekwencji ABA; `snapshot.SnapshotTable` śledzi
  znaki wodne WAL oraz zgodność ciasteczek schematu (schema-cookie); a
  `thread_safety` oznacza połączenia jako `SingleThread`, `MultiThread` lub
  `Serialized`.
- **Profiler, katalogi cieniowe i liczniki statusu (`profiler`,
  `shadow_tables`, `status`)** — `profiler/{nodestat, opstat, session, report}`
  rejestruje opóźnienia per węzeł planu oraz per kod operacji dla raportów
  `EXPLAIN ANALYZE`; `shadow_tables/{autoindex, master, sequence, temp}`
  odzwierciedla `sqlite_master`, `sqlite_temp_master`, `sqlite_sequence` oraz
  generowanie `sqlite_autoindex_<table>_<n>`; a
  `status/{kind, counter, database, process, stmt}` implementuje interfejsy API
  statusu maksimum (high-water) SQLite dla procesu, pojedynczego połączenia i
  pojedynczej instrukcji.

### Konfiguracja, indeksowanie przestrzenne, przyrostowe we/wy, odzyskiwanie i indeks WAL {#spatial-blob-recovery-and-config-subsystems}

Dziewięć dodatkowych podsystemów modeluje tabele wirtualne introspekcji,
indeksowanie przestrzenne, bramki konfiguracji, przyrostowe we/wy BLOB,
ładowanie rozszerzeń, masowe odzyskiwanie oraz obsługę indeksu WAL w pamięci
współdzielonej:

- **Introspekcja schematu i narzędzia pomocnicze tabel wirtualnych (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` modeluje
  współczynniki wypełnienia i narzut poszczególnych stron (`DbStatTable`),
  `pragma_table_info`, `pragma_index_list`/`pragma_index_info`, złożone grupy
  kluczy obcych `pragma_foreign_key_list` oraz strumieniowe kursory
  `generate_series` z szacowaniem liczby wierszy;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` dostarcza
  `DistinctHint`, iteratory `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`,
  `OnConflictAction` oraz dokładne/wariadyczne deklaracje skalarne w
  `OverloadRegistry`.
- **Samodzielna geometria R-tree i konfiguracja silnika (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` udostępnia N-wymiarowe predykaty
  `BoundingBox`, otoczki MBB węzłów liści/wewnętrznych `RNode`, podział
  `quadratic_split` Guttmana, operacje wstawiania/wyszukiwania/usuwania w
  pamięciowym `RTree` oraz zapytania zakresowe
  `QmIntersect`/`QmCovers`/`QmContainedIn`;
  `config/{global_op, db_op, value, engine}` koduje kody operacji
  `SQLITE_CONFIG_*` i `SQLITE_DBCONFIG_*`, typowane konwersje `ConfigValue`
  oraz bramki faz przed inicjalizacją/w trakcie działania/przy zamykaniu w
  `ConfigEngine`.
- **Przyrostowe obiekty BLOB i ładowanie rozszerzeń (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` zarządza uchwytami `ro`/`rw`,
  sprawdzaniem granic `(offset, length)`, operacją `reopen` oraz mapowaniem
  błędów SQLite; `load_extension/{entry_point, policy, request, engine}`
  wyprowadza domyślne symbole `sqlite3_<stem>_init`, rozdziela przełączniki
  poziomu C i poziomu SQL w `LoadExtPolicy`, śledzi `AutoExtensionRegistry`
  oraz przepuszcza żądania przez bramkę `LoadEngine`.
- **RBU, odzyskiwanie bazy danych i stan indeksu WAL (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` śledzi etapy wznawialnej
  aktualizacji masowej Resumable Bulk Update
  (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) oraz monotoniczne liczniki
  `BpProgress`; `recover/{config, stats, outcome, handle}` modeluje opcje
  `SQLITE_RECOVER_*`, `RecoveryStats` oraz uchwyty odzyskiwania oparte na
  URI/wywołaniach zwrotnych SQL; a `wal_index/{header, hash, reader, state}`
  implementuje 48-bajtową serializację podwójnej kopii `WalIndexHeader`,
  8192-slotowe tablice mapowania stron na ramki `HashGroup`, pięcioslotowe
  dolne granice punktu kontrolnego w `ReaderMarks` oraz wielogrupowe
  wyszukiwanie odwrotne w `WalIndexState`.

### Cykl życia C-API, katalogi błędów/wyników, ramki okna i fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Jedenaście dodatkowych podsystemów utrwala reguły cyklu życia C-API SQLite,
katalogi formatu wire, semantykę ramek okna oraz zaprzęgi fuzzingu:

- **Błędy, zmiany wierszy oraz cykl życia oczekiwania/zamykania (`errors`,
  `changes`, `busy_timeout`, `close_api`)** — `errors/{code, message, engine}`
  modeluje główne oraz 32-bitowe rozszerzone kody błędów SQLite, przesunięcia
  bajtowe parsowania, systemowe errno oraz funkcje pomocnicze `sqlite3_err*`;
  `changes/{counter, engine, snapshot}` śledzi bezpośrednie i pomocnicze
  mutacje wierszy, 32/64-bitowe liczniki zmian oraz delty `ChangeSnapshot`;
  `busy_timeout/{handler, timeout, engine}` implementuje progresywny harmonogram
  ponowień SQLite oraz jednoslotową podmianę procedury obsługi zajętości
  (busy-handler); a `close_api/{mode, state, engine}` modeluje `sqlite3_close`
  (`SQLITE_BUSY`) względem opróżniania połączeń zombie w `sqlite3_close_v2` do
  stanu `CsClosed`.
- **Obrazy w pamięci i statystyki sterty (`deserialize`, `memory_stats`)** —
  `deserialize/{flags, image, engine}` zarządza polami bitowymi
  `SQLITE_DESERIALIZE_*`, indeksowanym od 1 stronicowaniem `DbImage`,
  dopełniającym zerami `SerializeEngine` oraz pierwszeństwem trybu tylko do
  odczytu w `DeserializeEngine`; `memory_stats/{counter, engine, release}`
  udostępnia miękkie/twarde limity sterty, semantykę resetowania
  `sqlite3_memory_highwater` oraz limity zwalniania `RelaxationAttempt`.
- **Katalogi kodów operacji/wyników VDBE i ramki okna (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** —
  `opcode_catalog/{metadata, operand_shape, effects, error_codes}` zamraża kody
  wire, układy slotów, efekty czystości/DML/wynoszenia (hoist) oraz mapowania
  `OpcodeDbError`; `result_codes/{changeset, checkpoint, function, vtab}`
  gromadzi stałe C-API dotyczące konfliktów, punktów kontrolnych, flag funkcji
  oraz ograniczeń tabel wirtualnych; a
  `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  waliduje ramki `ROWS`/`RANGE`/`GROUPS`, granice oraz klauzule `EXCLUDE`.
- **Zaprzęg fuzzingu i kanoniczne wektory testowe (`fuzz`, `test_vectors`)** —
  `fuzz/{mutation, corpus, crash, grammar, format, wal}` dostarcza
  deterministyczne mutatory gramatyki SQL, bajtów formatu pliku i ramek WAL nad
  `DstSeed`, obok starzejącego się `Corpus` oraz deduplikującego po sygnaturze
  `CrashBucket`; `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}`
  dostarcza kanoniczne wektory testowe formatu wire dla varintów, rekordów, sum
  kontrolnych WAL oraz komórek B-drzewa.

### Kopia zapasowa C-API, strumieniowanie sesji, rozszerzenia, CTE i kontrola VFS {#capi-session-extensions-and-vfs-control-subsystems}

Dwanaście dodatkowych podsystemów C-API modeluje konserwację przyrostową,
wiązanie typowanych wskaźników, iterację po zbiorach zmian (changeset),
rejestrację funkcji użytkownika i kolacji, zapytania CTE, wykonywanie z
wywołaniami zwrotnymi oraz kontrolę plików VFS:

- **Interfejsy C-API konserwacji i punktów kontrolnych WAL (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  oblicza stosunki wolnych stron i wywołuje polityki odzyskiwania miejsca;
  `backup_api/{handle, outcome, request}` modeluje budżety stron
  `sqlite3_backup_step`, wartości procentowe postępu oraz ponawialne i
  końcowe wartości `BackupOutcome`; a
  `checkpoint_api/{autoconfig, progress, request}` śledzi progi
  `sqlite3_wal_autocheckpoint` oraz pozostałe ramki uzupełniania (backfill)
  dziennika WAL.
- **Wiązanie typowanych wskaźników i strumieniowanie sesji (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  egzekwuje indeksowaną od 1, chronioną znacznikiem izolację
  `sqlite3_bind_pointer` / `sqlite3_value_pointer`;
  `changegroup/{group, ingest, outcome}` śledzi wejścia i wyniki łączenia
  zbiorów zmian powiązanych ze schematem; a
  `changeset_iter/{op, iter_state, apply}` modeluje tabele kolumn
  `INSERT`/`UPDATE`/`DELETE`, stany iteratora `SQLITE_ROW`/`SQLITE_DONE`,
  `FilterVerdict` oraz `ApplyFlags`.
- **Funkcje użytkownika, kolacje i kontekst wykonania (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  zarządza gniazdami `AuxRegistry` per argument, wartościami `FnResult` oraz
  jednorazowym określaniem rozmiaru `sqlite3_aggregate_context`;
  `create_collation/{spec, needed, outcome}` waliduje kodowania i haki
  `sqlite3_collation_needed`; a
  `create_function/{kind, spec, outcome}` klasyfikuje wywołania zwrotne
  skalarne, agregujące i okienkowe oraz sprawdza granice `n_arg` (`-1..=127`).
- **CTE, `sqlite3_exec` i kontrola plików VFS (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}` śledzi
  wskazówki `MATERIALIZED` / `NOT MATERIALIZED`, jawną arność kolumn oraz
  wykrywanie duplikatów CTE; `exec/{callback, row, engine}` modeluje
  `CallbackDecision`, typowane kolumny `ExecRow` oraz `ExecOutcome`; a
  `file_control/{opcode, request, result}` mapuje kody `SQLITE_FCNTL_*`,
  możliwość zapisu oraz kaskadowe przekazywanie `SQLITE_NOTFOUND` w łańcuchu VFS.

### Cykl życia C-API, FTS5, planowanie zapytań, arytmetyka i podsystemy integralności {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Siedemnaście dodatkowych podsystemów w czystym Verum obejmuje nazwy plików i
cykl życia C-API, kontrole warstwy składowania listy wolnych stron (freelist) i
gorącego dziennika (hot-journal), powierzchnie rozszerzeń i rankingu FTS5,
modele planisty SQL, indeksów i DDL oraz sprawdzane przepełnienie liczb
całkowitych i przechodzenie integralności:

- **Nazwy plików, cykl życia instrukcji/alokatora i inicjalizacja środowiska
  uruchomieniowego (`filename_api`, `finalize`, `free_api`, `get_table_api`,
  `initialize`)** — `filename_api/{filename, uri, engine}` wyprowadza pliki
  pomocnicze `-journal`/`-wal`/`-mj` i implementuje
  `sqlite3_uri_{parameter,boolean,int64,key}`; `finalize/{action, outcome}`
  modeluje `finalize`/`reset`/`clear_bindings` oraz zwijanie trwałego błędu
  ostatniego kroku; `free_api/{ptr, engine}` zapewnia śledzenie
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` z zachowaniem uchwytów
  przy OOM; `get_table_api/{matrix, engine}` buduje tablice `ResultMatrix` o
  rozmiarze `(nRow + 1) * nColumn`; a `initialize/{phase, engine}` steruje
  idempotentnym uruchamianiem podsystemów `sqlite3_initialize`.
- **Rejestracja tabel wirtualnych FTS5 i ranking BM25 (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` koduje bramkowanie
  wersji `iVersion` w `Fts5Api` (`>= 3` dla tokenizerów v2) oraz rejestry
  tokenizerów i funkcji pomocniczych ze sprawdzaniem duplikatów;
  `fts5_ranking_api/{params, score}` modeluje `Bm25Params` (`k1=1.2`,
  `b=0.75`), monotoniczny `idf_rank`, znormalizowany względem długości
  `term_score` oraz odwróconą polaryzację `bm25()` w SQLite.
- **Planowanie zapytań, złączenia, DDL i metadane indeksów
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` wybiera
  `JsLeftThenRightFillup` dla `FULL OUTER JOIN` i blokuje bramki zmiany
  kolejności złączeń zewnętrznych/CROSS; `generated_col_api/{storage, spec}`
  rozdziela kolumny generowane `VIRTUAL` od zajmujących miejsce na dysku
  `STORED`; `having_clause_api/{reference, rule}` egzekwuje poprawność
  `GROUP BY` i agregatów; `identifier_quote_api/{style, classify}` klasyfikuje
  ograniczniki identyfikatorów SQL-92, MSSQL i MySQL; a
  `index_key_sort_api/{nulls_policy, key_column}` oraz
  `index_variants/{kind, descriptor, estimator}` modelują rozstrzyganie
  `NULLS FIRST`/`LAST`, pokrycie kolumn indeksu i korekty kosztu dla
  poszczególnych rodzajów.
- **Geometria listy wolnych stron, wykrywanie gorącego dziennika, arytmetyka
  przepełnienia i sprawdzanie integralności (`freelist_api`,
  `hot_journal_detector`, `integer_overflow_api`,
  `integrity_walker_api`)** — `freelist_api/{kind, trunk}` oblicza pojemność
  pnia z 8-bajtowym nagłówkiem i 4-bajtowymi slotami liści;
  `hot_journal_detector/{signal, verdict}` klasyfikuje pięć stanów dziennika
  przed odczytem/odtwarzaniem; `integer_overflow_api/{policy, arithmetic}`
  łączy ustawienia domyślne `OpPromoteReal`/`OpWrap`/`OpError` z dokładnymi
  sondami przepełnienia `Int64`, w tym `INT64_MIN`; a
  `integrity_walker_api/{finding, walker}` nadaje rangi odkryciom
  strukturalnym/logicznym i formatuje liczności raportów
  `PRAGMA integrity_check`.

### Przerwania, tablice wirtualne I/O, JSON1/JSONB, słowa kluczowe, limity i podsystemy alokatora {#interrupt-json-keyword-and-allocator-subsystems}

Osiemnaście dodatkowych podsystemów w czystym Verum obejmuje kooperatywne
anulowanie, kursory instrukcji i tablice wirtualne I/O VFS, powierzchnię
specyfikacji JSON1/JSONB, metadane słów kluczowych i schematu SQLite, limity
czasu wykonania, rejestry funkcji matematycznych oraz niestandardowe punkty
zaczepienia alokatora i wstrzykiwania błędów:

- **Anulowanie, tablice wirtualne I/O, iteracja instrukcji i nagłówki dziennika
  (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` steruje cyklem życia
  anulowania `ItArmed` → `ItFiring` → `ItServed` oraz rytmem tyknięć VDBE;
  `interrupt_deadline/{deadline, engine}` dodaje jednorazowe nanosekundowe
  terminy graniczne; `io_methods/{method_set, version}` waliduje możliwości WAL
  i mmap w wersjach v1/v2/v3 `sqlite3_io_methods`;
  `iter/{outcome, cursor, collect}` opakowuje wyniki
  `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` w bezpieczne względem stanu końcowego
  pętle `StmtCursor` i `collect_all`; a `journal_header_api/{constants, header}`
  waliduje 28-bajtową liczbę magiczną dziennika rollback, rozmiary stron/sektorów
  będące potęgami dwójki oraz długości przed synchronizacją `0xFFFFFFFF`.
- **Powierzchnia specyfikacji JSON1 i JSONB (`json1_fn_taxonomy`,
  `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` kataloguje wszystkie 16 funkcji JSON1 oraz
  granice ich arności; `json_each_api/{mode, row_shape}` modeluje 8-kolumnowe
  wyniki `json_each`/`json_tree`; `json_path_api/{segment, path}` wymusza
  poprawność składniową z korzeniem wyłącznie w `$` oraz reguły ścieżek
  konkretnych wobec wieloznacznych; `json_subtype/{tag, dispatch}` zarządza
  propagacją podtypu `'J'` (`0x4A`); a `jsonb_binary_format/{element, header}`
  koduje i dekoduje 13 półbajtów elementów JSONB oraz 1-bajtowe wbudowane lub
  1/2/4/8-bajtowe rozszerzone nagłówki długości.
- **Słowa kluczowe, metadane schematu i rejestr matematyczny (`keyword_api`,
  `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** —
  `keyword_api/{table, engine}` udostępnia `sqlite3_keyword_{count,name,check}`
  na kanonicznej liście słów kluczowych SQLite;
  `keyword_conflict_table/{class_, entry}` klasyfikuje słowa całkowicie
  zastrzeżone, zastrzeżone kontekstowo i zapasowe według pozycji gramatycznej;
  `master_btree_meta/{meta, row}` odwzorowuje indeksy `MetaSlot` nagłówka
  (`0..7`, `15`) oraz wiersze `sqlite_schema` / wewnętrzne autoindeksy; a
  `math_fn_package/{kind, registry}` rejestruje 30 wbudowanych funkcji
  matematycznych SQLite w 7 grupach.
- **Limity, lookaside, niestandardowe tablice wirtualne pamięci i wstrzykiwanie
  błędów malloc (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` wymusza
  wszystkie 12 twardych limitów `SQLITE_LIMIT_*` z semantyką odczytu, obniżania
  i przycinania `sqlite3_limit`; `lookaside_allocator_api/{config, stats}`
  modeluje 120 KB slotów lookaside, współczynniki trafień i wyczerpanie;
  `mem_methods/{vtable, stats, engine}` sprawdza wykonalność
  `sqlite3_mem_methods` oraz 8-bajtowe `default_roundup`; a
  `malloc_fault_injection/{schedule, engine}` steruje deterministycznymi
  harmonogramami ENOMEM `FsAfterNth`/`FsEveryNth`/`FsAlways`.

### Podsystemy VFS/mmap, muteksów, pagera/pcache, wskazówek planera i przygotowywania zapytań {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Osiemnaście dodatkowych podsystemów w czystym Verum obejmuje polityki VFS w
pamięci i mmap, abstrakcję systemu operacyjnego i muteksów, automaty stanów
pagera i pcache, optymalizacje barier i prefiksów planera SQL, wykazy PRAGMA
oraz konfigurację połączeń `sqlite3_prepare` / `open_v2`:

- **Polityki pamięci/mmap VFS, inicjalizacja systemu OS i `open_v2`
  (`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** —
  `memdb_vfs_api/{policy, uri}` śledzi limity maksymalnego rozmiaru i
  niezmienności baz w pamięci oraz URI `:memory:` / `file:/memdb`;
  `mmap_region_api/{policy, region}` wymusza górne limity
  `SQLITE_MAX_MMAP_SIZE` oraz zawieranie i nakładanie się obszarów;
  `os_init_api/{phase, engine}` steruje `sqlite3_os_init` / `sqlite3_os_end`; a
  `open_v2/{flags, target, result}` waliduje flagi `SQLITE_OPEN_*`, rozwiązuje
  typy celów i opakowuje wyniki.
- **Abstrakcja muteksów i rejestry instrukcji (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`
  implementuje 11 kodów `MutexClass` z SQLite, stan własności szybkiej lub
  rekurencyjnej oraz `NoopMethods`/`TrackingMethods`;
  `mutex_assertions/{mode, engine}` modeluje asercje debugowe
  `sqlite3_mutex_held`/`notheld` wobec operacji pustych w wydaniu release;
  `next_stmt/{stmt_list, engine}` przechodzi po aktywnych instrukcjach
  połączenia; `prepare/{flags, request, result}` przechwytuje flagi i wyniki
  `sqlite3_prepare[_v2|_v3]`; a `pragma_op_list/{category, names}` indeksuje
  kanoniczną taksonomię PRAGMA SQLite.
- **Automat stanów pagera, strony przepełnienia i pełny stos pcache
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** —
  `pager_state_machine/{state, transition}` weryfikuje niezmienniki
  blokowania/zapisu we wszystkich 7 stanach pagera;
  `overflow_page_api/{layout, chain}` oblicza podziały ładunku wbudowanego wobec
  przepełnienia oraz liczby łańcuchów; `page_struct/{extra, page}` modeluje
  wyrównanie `PCACHE_HDRSZ`; `pcache_api/{page_slot, cache, engine}`
  implementuje przypinanie LRU, śledzenie brudnych stron i przycinanie;
  `pcache_dirty_list/{state, list}` zarządza usuwaniem brudnych stron MRU/LRU; a
  `pcache_methods/{flags, vtable, engine}` kontroluje żądania alokacji
  `sqlite3_pcache_methods2`.
- **Bariery kolejności złączeń, indeksy częściowe i optymalizacja prefiksów
  LIKE/GLOB (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` łączy twarde i preferencyjne bariery
  złączeń w kracie bitowej; `partial_index_api/{spec, applicability}` klasyfikuje
  implikację indeksów częściowych (`usable`/`unusable`/`inconclusive`); a
  `prefix_like_opt/{pattern, range}` wyodrębnia prefiksy pozbawione symboli
  wieloznacznych i oblicza półotwarte granice skanowania planera `[lo, hi)`.

### Podsystemy preupdate, formatowania/PRNG, reguł planera, wyników/RETURNING, R-drzewa i punktów zapisu {#preupdate-planner-result-returning-and-savepoint-subsystems}

Osiemnaście dodatkowych podsystemów w czystym Verum obejmuje haki preupdate,
`printf`/PRNG/losowość SQLite, wywołania zwrotne postępu VM, transformacje
podzapytań w planerze, rebasing sesji, rekurencyjne CTE, zwalnianie pamięci,
API wyników funkcji/RETURNING, wartości wierszowe i rowid, metadane
geometrii/indeksów R-drzewa oraz stosy punktów zapisu (savepoint):

- **Haki preupdate, wywołania zwrotne postępu, globalne zwalnianie pamięci i
  rebasing (`preupdate_api`, `progress`, `release_memory_global`, `rebaser`)** —
  `preupdate_api/{context, value_view}` modeluje konteksty preupdate dla
  rowid/kolumn operacji `INSERT`/`DELETE`/`UPDATE` oraz strażniki dostępu do
  widoku wartości `old`/`new`; `progress/{handler, tick, engine}` uruchamia
  okresowe wywołania zwrotne postępu na kodach operacji VM i decyzje o
  przerwaniu; `release_memory_global/{request, engine}` steruje rozliczaniem
  odzyskiwalnej puli `sqlite3_release_memory`; a
  `rebaser/{config, handle, outcome}` zarządza konfiguracją, uchwytami i
  wynikami rozwiązywania konfliktów sesji (rebasing).
- **`printf` SQLite, generator PRNG ARC4 i API losowości (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` obsługuje
  specyfikatory konwersji SQLite (`%q`/`%Q`/`%w`/`%z`) z ograniczonymi
  konstruktorami i rozliczaniem; `prng/{seed, arc4, engine}` zapewnia
  deterministyczne pobory strumienia klucza ARC4 i `reset_prng`; a
  `randomness_api/{request, engine}` śledzi przejścia operacji pustej,
  ponownego zasiewania i wypełniania w `sqlite3_randomness`.
- **Transformacje podzapytań planera i kolejki rekurencyjnych CTE
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}`
  bramkuje wypychanie klauzuli WHERE przez bariery `LIMIT`/okien/`DISTINCT`;
  `query_flattening_rule/{rule, context}` ocenia 21 warunków spłaszczania
  podzapytań w SQLite; `query_invariant_hoist/{dependency, plan}` oddziela
  wyrażenia niezmiennicze w pętli od ulotnych w celu ich wyniesienia; a
  `recursive_cte_queue/{mode, queue}` śledzi kolejki robocze BFS/DFS oraz
  maksymalną głębokość.
- **Wyniki funkcji, `RETURNING`, wartości wierszowe i rowid (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` obsługuje ładunki `sqlite3_result_*`,
  podtypy oraz nadpisania czyszczące błędy;
  `returning_clause_api/{spec, row, engine}` rozwija projekcje `RETURNING`
  (`*`/kolumna/rowid/wyrażenie) i waliduje arność emitowanych wierszy;
  `row_value_api/{shape, compare}` implementuje kontrole arności krotek,
  porównania bezpieczne dla NULL i trójwartościową logikę `Tri`; a
  `rowid_api/{kind, policy}` klasyfikuje tabele klasyczne, `INTEGER PRIMARY KEY`,
  `AUTOINCREMENT` i `WITHOUT ROWID` oraz schematy alokacji.
- **Metadane geometrii/indeksów R-drzewa i stosy punktów zapisu (`rtree_geom`,
  `rtree_index_info`, `savepoint_ops_api`)** —
  `rtree_geom/{verdict, registration}` koduje przycinanie poddrzew
  `outside`/`partial`/`inside` oraz deduplikowane według `(name, kind)` rejestry
  wywołań zwrotnych geometrii; `rtree_index_info/{bbox, node}` oblicza
  przecięcie i zasięg N-wymiarowych prostokątów ograniczających oraz progi
  rozgałęzienia stron; a `savepoint_ops_api/{op, stack}` stosuje odwijanie
  `BEGIN`, `ROLLBACK TO` i `RELEASE` na zagnieżdżonych stosach punktów zapisu.

### Podsystemy scanstatus, schematu/sesji, zamykania, migawek, sortera/sterty i instrukcji {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Osiemnaście dodatkowych podsystemów w czystym Verum obejmuje profilowanie
`scanstatus_v2`, migrację schematu i liczniki wersji nagłówka, dołączanie sesji
oraz nazewnictwo tabel pomocniczych (shadow) tabel wirtualnych, uporządkowane
zamykanie silnika i przycinanie uśpienia, migawki WAL i poziomy izolacji, presję
miękkiego limitu sterty (soft-heap) oraz sortowanie zewnętrzne, archiwa SQLAR,
introspekcję agregatów/instrukcji, mapowanie parametrów, dopasowywanie napisów
oraz rekordy poddziennika (sub-journal):

- **Profilowanie scanstatus, migracje schematu i liczniki wersji nagłówka
  (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}` modeluje pola `SQLITE_SCANSTAT_*`,
  złożone żądania pobierania, kontrole kształtu wartości oraz resetowanie
  liczników; `schema_migration_state/{phase, session}` śledzi 7-fazowe
  przebudowy schematu, fazy blokady zapisu i postęp wierszy/indeksów; a
  `schema_version_api/{counters, engine}` zarządza polami `schema_version`,
  `user_version`, magicznymi liczbami `application_id` oraz strażnikami trybu
  tylko do odczytu/do zapisu.
- **Uchwyty sesji, reguły dołączania i metadane tabel pomocniczych tabel
  wirtualnych (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` steruje dołączaniem tabel, 12 operacjami
  API sesji i znormalizowanymi wynikami; `session_attach_api/{mode, session}`
  wymusza dołączanie jawne/wszystkich/z filtrem i pomija tabele wirtualne oraz
  WITHOUT ROWID; a `shadow_vtab_meta_api/{fts5_family, rtree_family}` wylicza
  przyrostki tabel pomocniczych (shadow) dla FTS5 i R-drzewa oraz reguły ich
  tworzenia.
- **Uporządkowane zamykanie, przycinanie uśpienia oraz API migawek i izolacji
  WAL (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` zamyka 5 podsystemów w odwrotnej
  kolejności inicjalizacji w mikrokrokach opróżniania/zamykania;
  `sleep_api/{request, engine}` obsługuje żądania puste (noop) oraz przycinanie
  do minimalnej ziarnistości; `snapshot_api/{handle, op, result}` porządkuje
  znaczniki poziomu WAL i normalizuje operacje `sqlite3_snapshot_*`; a
  `snapshot_isolation_api/{handle, level}` klasyfikuje anomalie odczytu oraz
  tożsamość migawek dla poziomów `READ COMMITTED`, `REPEATABLE READ` i
  `SERIALIZABLE`.
- **Presja soft-heap, zewnętrzne sortowanie PMA, archiwa SQLAR i poddzienniki
  (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` śledzi szczytowe zużycie pamięci,
  wywołania zwrotne presji oraz odzyskiwanie i kontrolę twardego limitu;
  `sorter_api/{state, pma, engine}` zarządza automatycznie zrzucanymi przebiegami
  PMA i opróżnianiem ze scalaniem; `sqlar_api/{compress, entry}` wyznacza progi
  kompresji oraz współczynniki archiwum plików/katalogów; a
  `subjournal_api/{mark, record}` oblicza liczby wycofań punktów zapisu,
  znaczniki obcięcia oraz przesunięcia na dysku rekordów poddziennika.
- **Wywołania zwrotne agregatów, introspekcja instrukcji, sloty parametrów i
  dopasowywanie napisów (`stmt_aggregate_api`, `stmt_introspect`,
  `stmt_param_mapping`, `strcmp_api`)** — `stmt_aggregate_api/{callback, lifecycle}`
  śledzi zwykłe i okienkowe wywołania zwrotne `xStep`/`xFinal`/`xValue`/`xInverse`
  oraz aktywne wiersze okna; `stmt_introspect/{counter, flags, sql_view}`
  udostępnia liczniki `SQLITE_STMTSTATUS_*`, flagi `busy`/`readonly`/`explain`
  oraz widoki oryginalnego/rozwiniętego/znormalizowanego SQL;
  `stmt_param_mapping/{form, mapping}` mapuje symbole zastępcze
  `?`/`?NNN`/`:name`/`@name`/`$name` na sloty numerowane od 1; a
  `strcmp_api/{compare, glob, like}` zapewnia iteracyjne dopasowywanie
  `stricmp`/`strnicmp`, `strglob` oraz `strlike` ze znakiem ucieczki.

### Podsystemy podprogramów, środowisk testowych, śledzenia, wyzwalaczy, 2PC i unlock-notify {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Osiemnaście dodatkowych podsystemów w czystym Verum obejmuje podprogramy VDBE,
refleksję tabel, sloty katalogów tymczasowych i danych, kody operacji kontroli
testów, zunifikowane środowiska testowe, reguły obniżania trybu bezpieczeństwa
wątkowego, tokenizację SQL/FTS5, wywołania zwrotne śledzenia v1/v2, specyfikacje
wyzwalaczy, zatwierdzanie dwufazowe (2PC), operacje wycofywania transakcji,
ograniczenia unikalności i kluczy obcych (FK), style blokowania Unix VFS,
wykrywanie zakleszczeń w unlock-notify oraz walidację `UPDATE ... FROM`:

- **Podprogramy VDBE, refleksja tabel, ścieżki tymczasowe i bezpieczeństwo
  wątkowe (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` śledzi podprogramy
  wyzwalaczy/CTE, ograniczone wykrywanie cykli w `RecursionGuard` oraz
  unieważnianie przy `DROP TABLE`; `table_metadata/{column_info, query}`
  sprawdza spójność autoinkrementacji i wyprowadza powinowactwa typów SQLite;
  `temp_path/{slot, engine}` wymusza zamrożenie slotów tymczasowych/danych po
  wywołaniu `sqlite3_initialize`; a `threadsafe/{mode, engine}` egzekwuje model
  wątkowości SQLite dopuszczający wyłącznie obniżanie poziomu.
- **Kody operacji kontroli testów, zunifikowane środowiska testowe i tokenizery
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}` klasyfikuje 29 kodów operacji
  `SQLITE_TESTCTRL_*` pod kątem bezpieczeństwa produkcyjnego;
  `testing/{coverage, differential, dst, fuzz, test_vectors}` integruje limity
  pokrycia faz, komparatory różnicowe zbiorów wierszy i błędów,
  deterministyczne zegary/planisty/rejestry, fuzzery `PropertyMutator` oraz
  wektory bajtowe; `token_kind_api/{kind, properties}` kategoryzuje 13 klas
  tokenów leksera SQL i zakresy bajtowe; a
  `tokenizer_interface_api/{method, token}` modeluje tryby `xTokenize` FTS5 oraz
  strumienie tokenów współumieszczonych.
- **Powierzchnie śledzenia v1/v2 (`trace`, `trace_v1_legacy`,
  `trace_v2_api`)** — `trace/{event, payload, handler}` składa maski bitowe
  `TraceMask`, typowane ładunki instrukcji/profilu/wiersza/zamknięcia oraz
  obserwatorów `TraceHandler`; `trace_v1_legacy/{kind, engine}` zachowuje
  przestarzałe haki `sqlite3_trace` / `sqlite3_profile`; a
  `trace_v2_api/{mask, callback, engine}` śledzi przejścia włączania/wyłączania
  `sqlite3_trace_v2` oraz liczniki zdarzeń dostarczonych względem odrzuconych.
- **Wyzwalacze, 2PC, operacje wycofywania i ograniczenia unikalności/FK
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  modeluje ograniczenia `BEFORE`/`AFTER`/`INSTEAD OF` dla widoków względem tabel
  oraz widoczność `OLD`/`NEW`; `two_phase_commit_api/{phase, coordinator}`
  steruje wielobazowymi fazami zatwierdzania dziennika głównego/poddziennika
  oraz odzyskiwania po awarii; `txn_rollback_ops/{mode, op, outcome}` koduje
  blokowanie `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` i wyniki transakcji; a
  `unique_constraint_api/{kind, fk_action, constraint}` ujmuje semantykę
  `PRIMARY KEY`/`UNIQUE`, pięć akcji referencyjnych oraz kontrole arności
  złożonych kluczy obcych (FK).
- **Style blokowania Unix VFS, kontrole zakleszczeń unlock-notify oraz
  `UPDATE ... FROM` (`unix_vfs_lock_style`, `unlock_notify`,
  `update_from_api`)** — `unix_vfs_lock_style/{style, decision}` dobiera
  blokowanie `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` na podstawie możliwości
  systemu plików i nadpisań `unix-none`; `unlock_notify/{request, engine}`
  śledzi grafy oczekiwania (waits-for), odrzuca cykle własne i przechodnie z
  kodem `SQLITE_LOCKED` (`6`) oraz budzi oczekujących po zwolnieniu blokady; a
  `update_from_api/{source, spec}` sprawdza rodzaje źródeł i odrzuca
  aktualizacje celu z samozłączeniem.

### Podsystemy upsert, modeli wartości/VDBE, niezmienników, VFS/vtab, WAL2/checkpoint oraz WHERE/okien {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Dwadzieścia trzy dodatkowe podsystemy w czystym Verum dopełniają powierzchnię
katalogu `u..z` w zakresie UPSERT, UTF-16, VACUUM INTO, modeli `sqlite3_value`
i rejestrów, czystych niezmienników strukturalnych, API wersji/VFS/SHM,
metadanych widoków i tabel wirtualnych, planowania WAL2/ramek WAL/checkpointów,
modelowania kosztów WHERE, ścieżek Win32 VFS, partycji okien oraz ramek argv
dla `xFilter`:

- **UPSERT, UTF-16, `VACUUM INTO` oraz modele `sqlite3_value` / rejestrów VDBE
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  modeluje cele i akcje `ON CONFLICT`; `utf16_codec/{byte_order, codec}` koduje
  i dekoduje jednostki `u16` LE/BE oraz zamienia pary;
  `vacuum_into_api/{mode, spec}` oddziela wyłączne przebudowy w miejscu od
  współbieżnego `VACUUM INTO`; `value_api/{datatype, value, engine}` i
  `value_dup_api/{handle, registry}` udostępniają akcesory `sqlite3_value_*`
  oraz duplikowanie chronione przed podwójnym zwolnieniem; a
  `vdbe_register_model/{kind, flags, cell}` egzekwuje wzajemnie wykluczające
  się bity własności bufora `MEM_*`.
- **Niezmienniki strukturalne oraz rejestry wersji/VFS/SHM (`verify`,
  `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  utrwala niezmienniki uporządkowania/wypełnienia B-drzewa, poprawności nagłówka
  pliku, granic złączeń/agregacji, krat znaczników VDBE oraz odzyskiwania WAL;
  `version_api/{identity, compile_option, engine}` obsługuje
  `sqlite3_libversion` i niewrażliwe na wielkość liter opcje kompilacji
  `SQLITE_*`; `vfs_api/{entry, registry}` zarządza rejestracją VFS i promocją
  domyślnego VFS; `vfs_xshm_methods/{method, lock_op}` waliduje 8-slotowe
  zakresy blokad `SQLITE_SHM_*`; a `win32_vfs_paths/{kind, prefix}` obsługuje
  dodawanie prefiksów długich ścieżek Win32 `MAX_PATH` (`\\?\` / `\\?\UNC\`).
- **Warianty widoków oraz metadane i dyspozycja tabel wirtualnych
  (`view_variants_api`, `virtual_column_api`, `vtab_collation`, `vtab_in`,
  `vtab_module`, `xfilter_argv_api`)** — `view_variants_api/{scope, spec}`
  śledzi zakresy widoków `main`/`temp`/dołączonych;
  `virtual_column_api/{kind, spec}` rozróżnia kolumny zwykłe, `HIDDEN` oraz
  generowane `VIRTUAL`/`STORED`; `vtab_collation/{lookup, engine}` wyznacza
  porządki sortowania dla poszczególnych ograniczeń z awaryjnym `BINARY`;
  `vtab_in/{mode, registry}` śledzi stany zapytania/zatwierdzenia/wycofania dla
  `sqlite3_vtab_in`; `vtab_module/{method_set, version}` waliduje wymagane sloty
  vtab i spójność `iVersion` 1–4; a `xfilter_argv_api/{slot, frame}` sprawdza
  ramki pushdownu `LIMIT`/`OFFSET`.
- **Dwuslotowy tryb WAL2, układ ramek WAL i plany checkpointów
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** —
  `wal2_mode_api/{slot, engine}` koordynuje rotację `wal-0`/`wal-1` dla
  pojedynczego pisarza oraz opróżnianie checkpointów;
  `wal_frame_layout/{constants, file_header, frame_header}` waliduje 32-bajtowe
  nagłówki plików, 24-bajtowe nagłówki ramek, liczby magiczne, rozmiary stron i
  sole (salts); a `walblock/{mode, result, engine}` buduje krokowe plany dla
  checkpointów `PASSIVE`, `FULL`, `RESTART` i `TRUNCATE`.
- **Człony planisty WHERE, modelowanie kosztów log-est oraz partycje okien
  (`where_clause_term_api`, `where_loop_cost_model`, `window_partition_api`)** —
  `where_clause_term_api/{operator, term, clause}` klasyfikuje indeksowalne
  człony (sargable), zakresy kursorów i równości złączeń;
  `where_loop_cost_model/{logest, loop_}` oblicza stałoprzecinkowe koszty
  logarytmicznych estymacji i dominację pętli; a
  `window_partition_api/{boundary, runner}` wykrywa granice partycji i śledzi
  liczbę wierszy w poszczególnych partycjach.

### Podsystemy powinowactwa, wiązania, bitvec, komórek B-drzewa, zbiorów zmian, checkpointów, kolacji i zatwierdzania {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Dwadzieścia dwa dodatkowe podsystemy w czystym Verum w katalogu `a..c` obejmują
powinowactwo typów SQLite, ograniczenia `ALTER TABLE`, `ATTACH`/`DETACH` i haki
autoryzatora, wiązanie parametrów/blobów/tekstu/zeroblobów, wektory bitowe
pagera i nagłówki komórek B-drzewa, polityki stosowania i kody operacji zbiorów
zmian (changeset), zakresy checkpointów, sumy kontrolne plików, sloty danych
klienta, kolacje, akcesory pochodzenia kolumn i UTF-16, powiadomienia
dwufazowego zatwierdzania, katalogi opcji kompilacji oraz wnioskowanie kolumn w
`CREATE TABLE`:

- **Powinowactwo, zmiana schematu, `ATTACH`/`DETACH` i haki autoryzatora
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` implementuje
  niewrażliwe na wielkość liter reguły powinowactwa SQLite §3.1, zgodność
  STRICT i priorytety koercji; `alter_table_api/restriction` klasyfikuje
  odrzucenia zmian schematu dla `ADD COLUMN` i `DROP COLUMN`;
  `attach_detach_api/{directive, engine}` egzekwuje zastrzeżone aliasy
  `main`/`temp`, limity dołączania oraz niewrażliwe na wielkość liter
  wyszukiwanie; a `authorizer_api/{decision, engine}` modeluje werdykty
  blokujące przygotowanie `SQLITE_OK`/`DENY`/`IGNORE` oraz stan slotów.
- **Wiązanie parametrów, blobów, tekstu i zeroblobów (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` waliduje 32-bitowe rozmiary blobów v1
  (`INT32_MAX`) i 64-bitowe v2 oraz mapuje naruszenia na
  `SQLITE_RANGE`/`MISUSE`/`TOOBIG`; `bind_parameter_api/{descriptor, table}`
  mapuje parametry `?`/`?NNN`/`:name`/`@name`/`$name` na sloty numerowane od 1;
  `bind_text_v2/{spec, engine}` wymusza parzystą liczbę bajtów dla wiązań
  UTF-16; a `bind_zeroblob/{spec, engine}` przycina ujemne rozmiary v1 do
  blobów o zerowej długości i egzekwuje ograniczenia `LimitBudget` połączenia
  przy wiązaniach v2.
- **Wektory bitowe i parsowanie komórek B-drzewa (`bitvec_api`,
  `bitvec_test_api`, `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}`
  modeluje 512-bajtowe (4096-bitowe) liście, 125-elementowe węzły mieszające
  oraz promocję od 126 elementów do węzłów wewnętrznych;
  `bitvec_test_api/{bitvec, harness}` steruje harmonogramami set/clear/reset
  zaokrąglanej do bajtów mapy bitowej `PagerBitmap` z licznikami
  duplikatów/chybień; a `btree_cell_parse_api/{cell_kind, parsed}` waliduje
  bajty typu strony (`0x0D`/`0x05`/`0x0A`/`0x02`), łańcuchy przepełnienia
  (overflow) oraz niezmienniki strukturalne.
- **Polityki/kody operacji zbiorów zmian, checkpointy, sumy kontrolne i dane
  klienta (`changeset_apply_policy`, `changeset_op_codes`,
  `checkpoint_frame_range`, `cksm_file`, `client_data`)** —
  `changeset_apply_policy/{flags, policy}` śledzi bity
  `SQLITE_CHANGESETAPPLY_*` i wyniki dla poszczególnych konfliktów;
  `changeset_op_codes/{conflict, row_op}` mapuje przyczyny konfliktów (1–5),
  dyspozycje (`OMIT`/`REPLACE`/`ABORT`) oraz operacje na wierszach
  (`INSERT`/`UPDATE`/`DELETE`); `checkpoint_frame_range/{range, session}`
  opróżnia domknięte zakresy ramek numerowane od 1 przez fazy kopiowania,
  synchronizacji, obcinania i zakończenia; `cksm_file/{status, engine}` steruje
  przebiegami bajtów rezerwowych i wykrywania uszkodzeń `SQLITE_FCNTL_CKSM_FILE`;
  a `client_data/registry` przechowuje nazwane sloty uchwytów przypisane do
  połączenia z destruktorami zwalniającymi.
- **Kolacje, metadane kolumn/UTF-16, druga faza zatwierdzania, opcje kompilacji
  i wartości domyślne `CREATE TABLE` (`collation_policy_api`, `column_origin`,
  `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`
  implementuje `BINARY`, `NOCASE` z ujednolicaniem wielkości liter ASCII oraz
  `RTRIM` z obcinaniem końcowych spacji; `column_origin/{info, engine}` i
  `column_text16/{view, engine}` udostępniają metadane pochodzenia kolumn oraz
  akcesory bajtów i jednostek kodowych UTF-16;
  `commit_phasetwo/{phase, engine}` śledzi przejścia stanów
  `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`);
  `compile_option_detail/{category, flags}` indeksuje znane flagi kompilacji
  `SQLITE_*` bez uwzględniania wielkości liter; a
  `create_table_default_cols/{implicit, infer}` obsługuje aliasy
  `rowid`/`_rowid_`/`oid` oraz rozróżnianie kolizji `_N` w
  `CREATE TABLE ... AS SELECT`.

### Podsystemy odwołań międzybazowych, tabel wirtualnych CSV/dbpage/declare, uchwytów bazy danych, DQS, EQP/EXPLAIN, planistów wyrażeń i kodów rozszerzonych {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Dwadzieścia jeden dodatkowych podsystemów w czystym Verum uzupełnia
wieloplikowy katalog `c..e` w zakresie rozwiązywania schematów między bazami
danych, deklaracji tabel wirtualnych CSV/`sqlite_dbpage`/vtab, wskazówek
kursorów, metadanych obiektów plików i uchwytów baz danych, zwalniania pamięci
lookaside, wartości domyślnych, odroczonych kluczy obcych, destruktorów wiązań,
napisów w podwójnych cudzysłowach, planowania usuwania modułów, formatowania
`EXPLAIN`/`EXPLAIN QUERY PLAN`, wywołań zwrotnych wierszy exec, zwijania
stałych / dekorelacji / indeksowania / priorytetów wyrażeń oraz projekcji
rozszerzonych kodów wyników:

- **Odwołania międzybazowe, wskazówki kursorów, uchwyty bazy danych, obiekty
  plików i zwalnianie pamięci (`cross_db_ref_api`, `cursor_hint_codes`,
  `database_file_object`, `db_handle`, `db_release_memory_api`)** —
  `cross_db_ref_api/{reference, resolver}` rozwiązuje kwalifikowane i
  niekwalifikowane tabele w kolejności `main → temp → attached`;
  `cursor_hint_codes/{flag, hint}` koduje bity wyszukiwania/masowego ładowania
  `BTREE_*` oraz wskazówki zakresowe i flagowe; `database_file_object/{handle,
  registry}` oraz `db_handle/{handle, engine}` udostępniają mapowania
  schemat-plik i akcesory `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`;
  a `db_release_memory_api/{lookaside, engine}` opróżnia bloki (slabs)
  lookaside o stałym rozmiarze wraz z możliwymi do zwolnienia bajtami pamięci
  podręcznej stron.
- **Opcje/strażniki/deklaracje tabel wirtualnych i plany usuwania modułów
  (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`, `drop_modules`)** —
  `csv_vtab_api/{options, schema}` modeluje opcje separatorów/cudzysłowów CSV
  oraz wnioskowanie `CREATE TABLE x(c0 TEXT, ...)`; `dbpage_vtab_api/{row,
  write_guard}` egzekwuje strażniki zapisu dla trybu tylko do odczytu,
  `writable_schema` na stronie 1 i aktywnej transakcji;
  `declare_vtab_api/{declaration, engine}` waliduje deklaracje `CREATE` tabel
  wirtualnych; a `drop_modules/{keep_list, plan}` dzieli zarejestrowane moduły
  na zbiory do zachowania i usunięcia wokół `recommended_safe_keep`.
- **Wartości domyślne, odroczone klucze obce, destruktory i napisy w podwójnych
  cudzysłowach (`default_value_api`, `deferred_fk_api`, `destructor_api`,
  `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`
  rozróżnia stałe czasu wykonania `CURRENT_*`, literały oraz wyrażenia
  niedozwolone w `ADD COLUMN`; `deferred_fk_api/{constraint_mode,
  violation_set}` śledzi egzekwowanie kluczy obcych w momencie instrukcji lub
  zatwierdzania oraz liczniki oczekujących naruszeń; `destructor_api/{kind,
  engine}` modeluje wskaźniki `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` i
  rozliczanie wywołań; a `double_quoted_string_api/{context, resolver}`
  egzekwuje defensywne/starsze reguły awaryjne DQS, odrzucając starsze DQS w
  `PRAGMA`.
- **Wyjście planu zapytań / kodów operacji, wywołania zwrotne exec i
  rozszerzone kody wyników (`eqp_node_emitter`, `exec_row_callback`,
  `explain_opcode_dump`, `extended_codes`)** — `eqp_node_emitter/{node,
  render}` śledzi odporne na cykle głębokości węzłów `EXPLAIN QUERY PLAN` i
  renderuje drzewa wcinane znakami `|--`; `exec_row_callback/{row, verdict}`
  sprawdza arność wiersza wywołania zwrotnego i mapuje niezerowe wyniki na
  `SQLITE_ABORT` (`4`); `explain_opcode_dump/{row, formatter}` formatuje
  ośmiokolumnowe wiersze `EXPLAIN` rozdzielane pionową kreską; a
  `extended_codes/{state, engine}` rzutuje rozszerzone kody błędów lub maskuje
  je do podstawowego 8-bitowego kodu, gdy rozszerzone kody są wyłączone.
- **Zwijanie stałych w wyrażeniach, dekorelacja, indeksy wyrażeniowe i
  priorytety operatorów (`expr_const_folding`, `expr_decorrelation`,
  `expr_index_api`, `expr_precedence_api`)** — `expr_const_folding/{level,
  classify}` ocenia czteropoziomową kratę dolnego kresu zwijania stałych oraz
  kwalifikację do wynoszenia poza pętlę wierszy; `expr_decorrelation/{position,
  eligibility}` klasyfikuje werdykty dekorelacji podzapytań półzłączeniowych,
  antypółzłączeniowych, skalarnych i w klauzuli `FROM`;
  `expr_index_api/{expr_key, spec}` rozdziela indeksy zwykłe, mieszane i czysto
  wyrażeniowe; a `expr_precedence_api/{op, level}` koduje 32 operatory wyrażeń
  SQLite w 11 poziomach priorytetów wraz z łącznością lewostronną,
  prawostronną i brakiem łączności.

### Flagi VFS i jednoplikowe katalogi `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

Pięć katalogów flag VFS z warstwy L0 oraz trzydzieści cztery jednoplikowe
katalogi `a..c` rozszerzają zgodność w interpreterze na maski bitowe C-API
SQLite, bramki PRAGMA, reguły równoważenia i wyszukiwania B-drzew, akcesory
parametrów/kolumn oraz ewaluatory wyrażeń SQL:

- **Katalogi flag VFS L0 (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — kodują `SQLITE_ACCESS_*`, klasy rozmiarów
  zapisów atomowych `SQLITE_IOCAP_*`, przejścia podwyższania blokad §7.4
  `SQLITE_LOCK_*`, 8-gniazdowe `SQLITE_SHM_*` / zaokrąglanie regionów do
  32 KiB oraz maski bitowe `SQLITE_SYNC_*`.
- **Katalogi agregacji, wiązania parametrów, kopii zapasowych, autoincrement
  i filtrów Blooma (`aggregate_context_api/slot`,
  `aggregate_window_fn_api/hook`, `autoincrement_register_api/register_`,
  `backup_attach_api/init_spec`, `bind_clear_api/engine`,
  `bind_parameter_count_api/count`, `bind_parameter_index_api/lookup`,
  `bind_parameter_name_api/reverse`, `bind_pointer_destructor_api/slot`,
  `bloom_filter_api/spec`, `clear_bindings_api/clear`)** — utrwalają alokację
  gniazd agregujących, dyspozycję funkcji okienkowych
  `xStep`/`xFinal`/`xValue`/`xInverse`, monotoniczne pułapy `AUTOINCREMENT`,
  kontrole uchwytów inicjalizacji kopii zapasowych, reguły liczby/indeksu/nazwy/
  czyszczenia/destruktora wskaźnika parametrów oraz heurystyki FPR filtrów
  Blooma.
- **Równoważenie i wyszukiwanie B-drzew, wycofywanie busy i tabela wirtualna
  `carray()` (`btree_balance_invariant/invariant_`,
  `btree_balance_strategy/strategy`, `btree_seek_op_codes/op`,
  `busy_retry_policy/schedule`, `carray_vtab_api/vtab`)** — sprawdzają siedem
  niezmienników B-drzewa, wybór strategii `balance_quick`/`deeper`/`nonroot`,
  inwersje wyszukiwania `EQ`/`GE`/`LE`/`GT`/`LT`, 12-krokowy domyślny
  harmonogram procedury obsługi busy oraz kontrole typu elementów i filtrów
  `carray()`.
- **Bramki i dobór rozmiarów PRAGMA (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — obejmują
  magiczne wartości ASCII `application_id` w kolejności BE przy przesunięciu
  68, `auto_vacuum` dla pustej bazy, ostrzeżenia planera `automatic_index`,
  obliczenia `cache_size` w stronach/KiB, składanie wielkości liter ASCII w
  `LIKE`, `SQLITE_CORRUPT` (`11`) w `cell_size_check` oraz rozstrzyganie
  dostępności `compile_options`.
- **Wyrażenia SQL, akcesory kolumn, złożone SELECT oraz akcje konfliktów
  (`between_op_api/rewrite`, `case_when_api/shape`, `char_fn_api/fn_`,
  `check_tri_valued_api/verdict`, `column_count_api/count`,
  `column_decltype_api/decltype`, `column_origin_name_api/trace`,
  `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — obejmują trójwartościowe
  `BETWEEN`/`CHECK` (`275`), nullowalność `CASE`, arności
  `char`/`unicode`/`hex`/`unhex`, konwersje liczby/decltype/pochodzenia/typu
  kolumn, łączenie `UNION`/`INTERSECT`/`EXCEPT`, pomijanie NULL w `concat_ws`
  oraz kody `ON CONFLICT` (`ROLLBACK`..`REPLACE`).

### Jednoplikowe katalogi `d..j` {#d-j-single-file-catalogue-subsystems}

Czterdzieści jednoplikowych katalogów `d..j` rozszerza zgodność w
interpreterze na introspekcję połączenia, maszyny stanów PRAGMA i trybów
dziennika, walidację DDL/FK, reguły wyrażeń i wskazówek planera oraz wbudowane
funkcje SQL/FTS5/JSON1:

- **Introspekcja połączenia, błędy i zwalnianie pamięci
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — utrwalają fazy `sqlite3_data_count`,
  opróżnianie brudnych stron `cacheflush`, nazwy plików schematów i powody
  trybu tylko do odczytu, progi zwalniania pamięci podręcznej na połączenie,
  strażniki zapisu `dbpage`, 13 kodów operacji `SQLITE_DBSTATUS_*`,
  przesunięcia bajtowe błędów SQL i wyszukiwania podstawowych/rozszerzonych
  komunikatów `errstr` oraz czasy życia wskaźników
  `sql`/`expanded_sql`/`normalized_sql`.
- **Bramki PRAGMA, tryby dziennika i przyrostowy vacuum
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** —
  obejmują wykrywanie zewnętrznych zatwierdzeń, bramkowanie `foreign_keys` i
  ograniczonego do transakcji `defer_foreign_keys`, zalecenia dotyczące
  fragmentacji listy wolnych stron (freelist), ograniczanie kroków
  `incremental_vacuum(N)`, sześć profili `journal_mode`, planowanie przejść
  WAL/rollback pod blokadą wyłączną oraz przycinanie `journal_size_limit` po
  zatwierdzeniu transakcji.
- **DDL/DML, klucze obce, widoki i tryby konfliktów
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — testują parsowanie typów deklarowanych
  `(N, M)` z nasyceniem przy przepełnieniu, partycjonowanie zbiorów
  zachowywanych w `sqlite3_drop_modules`, kontrole `DROP VIEW [IF EXISTS]`,
  7-fazową kolejność zapisu wyzwalaczy/FK, wiersze `PRAGMA foreign_key_check`
  oraz czasowniki konfliktów `INSERT OR` (`1..5`).
- **Wyrażenia, wskazówki planera, literały i haszowanie identyfikatorów
  (`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`,
  `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`,
  `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`,
  `index_scan_hint_api/flag`)** — walidują jednostki i modyfikatory daty/czasu,
  powinowactwo wyrażeń §4.2 oraz pierwszeństwo przenoszenia `COLLATE`,
  strategie materializacji podzapytań `IN`, strażniki klas przechowywania
  REAL vs INTEGER, niewrażliwą na wielkość liter ASCII `HashTable`, wskazówki
  `INDEXED BY`/`NOT INDEXED` oraz maski bitowe wskazówek skanowania.
- **Funkcje SQL, agregacje JSON, FTS5 i tabele wirtualne
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — obejmują
  specyfikatory `%q`/`%Q` funkcji `printf`/`format`, 13 pomocniczych wywołań
  zwrotnych FTS5 i renderowanie trafień `offsets()`, wartości domyślne i
  kierunki `generate_series`, redukcje zakresów indeksowych `LIKE`/`GLOB`,
  trójwartościowe `iif()` oraz akumulatory
  `json_group_array`/`json_group_object` o podtypie `'J'` (`0x4A`).

### Jednoplikowe katalogi `j..r` {#j-r-single-file-catalogue-subsystems}

Czterdzieści jednoplikowych katalogów `j..r` rozszerza zgodność w
interpreterze na semantykę scalania i przechodzenia JSON1, reguły SQL dla
wartości NULL, liczb i sortowania, przełączniki trwałości i izolacji PRAGMA,
budżety pagera/pamięci podręcznej/mmap oraz kontrakty C-API dla otwierania,
przygotowywania i trybu tylko do odczytu:

- **JSON1, słowa kluczowe, operatory SQL oraz funkcje pomocnicze NULL/liczbowe
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — obejmują werdykty merge-patch RFC 7396, 8-kolumnowe mechanizmy przechodzenia
  `json_each`/`json_tree`, 147 słów kluczowych SQLite wraz z zaleceniami
  cytowania, walidację `LIKE ESCAPE`, strażniki przepełnienia `LIMIT`/`OFFSET`,
  `IS`/`IS DISTINCT FROM`, ewaluację `NULLIF`/`COALESCE`/`IFNULL`, koercje
  powinowactwa NUMERIC oraz parsowanie literałów dziesiętnych/`0x`/`0b`/naukowych.
- **Kolacje, sortowanie, długości bajtowe oraz wbudowane funkcje PRNG
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — walidują bajtowe
  składanie ASCII `NOCASE` względem polityk lokalizacji ICU, szerokości typów
  serializacji `octet_length()` (w tym 8-bajtową granicę `Int64.MIN`),
  `ORDER BY` `NULLS FIRST`/`LAST` i kontrole indeksów kolumn, progi inicjowania
  i ponownego ziarnowania `sqlite3_randomness` oraz ograniczanie
  `random()`/`randomblob(n)`.
- **Bramki PRAGMA, przełączniki oraz polityki trwałości
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — testują
  przepisywania `legacy_alter_table`, wersje formatu schematu `1..4`,
  `locking_mode` WAL-bez-SHM i leniwe przełączania, limity próbek
  `analysis_limit`, odroczone przełączanie `foreign_keys` na granicach
  transakcji, maski bitowe `optimize`, bramki `SQLITE_READONLY` (`8`) dla
  `query_only`, poziomy trwałości `synchronous` `OFF`..`EXTRA` oraz reguły
  współdzielonej pamięci podręcznej i WAL dla `read_uncommitted`.
- **Pamięć, pamięć podręczna stron, mmap, regulacja tempa kopii zapasowej i
  write-back (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — utrwalają rozdzielone kierowanie do pul
  lookaside małych/dużych, zaokrąglanie `mmap_size` do rozmiaru strony i
  górne limity, regulację tempa oraz wyznaczanie ETA w `sqlite3_backup_step`,
  liczbę stron dla `cache_size` w `-2000` KiB, walidację potęg dwójki w
  `page_count` (`512..65536`) oraz budżety zapisu zwrotnego (write-back) z
  wiadrem żetonów.
- **Flagi open/prepare, muteksy, tyknięcia postępu i tryby tylko do odczytu
  (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — obejmują 14 klas `SQLITE_MUTEX_*`, 11 flag
  `SQLITE_OPEN_*` i kontrole konfliktów trybów, przechodzenie ogona komentarzy
  i białych znaków SQL, flagi przypinania `SQLITE_PREPARE_*`, tyknięcia
  `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 rozszerzonych kodów
  `SQLITE_READONLY_*` oraz rozwiązywanie trybu awaryjnego `-shm` tylko do
  odczytu.

### Jednoplikowe katalogi `r..z` {#r-z-single-file-catalogue-subsystems}

Ostatnie sześćdziesiąt cztery jednoplikowe katalogi `r..z` domykają pokrycie
zgodności w interpreterze na całej powierzchni katalogów
`core.database.sqlite.native`:

- **Wyzwalacze, PRAGMA, trwałość i ustawienia temp/WAL
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — utrwalają limity głębokości
  rekurencyjnych wyzwalaczy (`SQLITE_TOOBIG = 18`), unieważnianie cookie
  schematu `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), ryzyka
  `synchronous` dla WAL/rollback, rozwiązywanie nośnika `temp_store`, migracje
  `user_version` przy przesunięciu 60, oszczędności z obcinania `VACUUM` oraz
  resetowanie `wal_autocheckpoint` co 1000 ramek.
- **Cykl życia instrukcji, scanstatus, telemetria i stan transakcji
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — testują 8 kodów
  operacji `SQLITE_SCANSTAT_*` oraz 9 `SQLITE_STMTSTATUS_*`, sondy
  busy/expired/EXPLAIN/readonly instrukcji, klasyfikatory errno POSIX i
  Windows, 64-bitowe liczniki zmian wierszy z nasyceniem 32-bitowym, maski
  `SQLITE_TRACE_*`, podwyższanie `txn_state` dla wielu schematów oraz zakresy
  baz danych dla `update_hook`.
- **Planer, statystyki, podzapytania, sortery i podprogramy VDBE
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — walidują migawki przed/po dla `RETURNING`,
  odwrotne skanowania indeksów, przebiegi zrzutu (spill) i scalania
  K-kierunkowego sortera, wiersze i bloby próbek `sqlite_stat1`/`sqlite_stat4`,
  równowagę zawieszania/wznawiania korutyn, strategie spłaszczania,
  materializacji i korutyny dla podzapytań, blokery obcinania dla `DELETE`,
  spłaszczanie `UNION ALL` oraz stosy wywołań podprogramów VDBE.
- **Wartości, kodowanie, konstruktory, funkcje SQL i parametry URI
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — obejmują
  wyszukiwanie `regexp(pattern, subject)`, podtypy `'J'`/`'B'` i
  `SUBTYPE_NOCHANGE`, typy serializacji rekordów `0..13+`, semantykę UTF-8 i
  `TOOBIG` (`18`) dla `sqlite3_str`, `string_agg`, ścisłe dekodery `Int64` i
  parametrów URI, `unixepoch()`, walidację UTF-8 według RFC 3629, znaczniki
  audytu `frombind` oraz typowane dopasowywanie `value_pointer`.
- **Konfiguracja C-API, autoryzacja, migawki, zegar/PRNG VFS i zerobloby
  (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — utrwalają 33 kody
  akcji autoryzatora, przestarzałe opakowania współdzielonej pamięci podręcznej
  i soft-heap, porównania soli (salt) migawek WAL, 20 przełączników
  `SQLITE_DBCONFIG_*` (`1000..1019`), formatowanie wersji `3045002`,
  `xCurrentTimeInt64`/`xRandomness`/`xSleep` warstwy VFS oraz obszary
  materializacji `zeroblob`.
- **Protokoły tabel wirtualnych, kody operacji kontroli plików i bariery SHM
  (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — walidują 16
  kodów operacji `SQLITE_INDEX_CONSTRAINT_*`, tryby `DISTINCT` `0..3`,
  strumieniowe `vtab_in_first`/`_next`, akcje pominięcia `vtab_nochange`,
  przeciążenia `xFindFunction`, `xRename`,
  `xSavepoint`/`xRelease`/`xRollbackTo`, klasyfikację `xUpdate`, 40 kodów
  operacji `SQLITE_FCNTL_*` oraz podwójnie sprawdzane bariery pamięci
  `xShmBarrier` z `MoSeqCst`.

## Jak przebiega INSERT (z dołu do góry) {#how-an-insert-flows-bottom-up}

Aby konkretnie pokazać, „co faktycznie robi silnik”:

1. **L7** odbiera `db.execute("INSERT INTO t VALUES (1)")`. Bramka uprawnień
   sprawdza, czy połączenie ma uprawnienia `CmWrite` lub `CmAdmin`.
2. **L6** pozyskuje pamięć podręczną przygotowanych instrukcji; jeśli SQL nie jest
   zbuforowany, wywołuje `compile(sql)` w **L5**.
3. **L5.lexer** tokenizuje `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`, `)`.
4. **L5.parser** składa `SqlStatement.SInsert(InsertStmt { … })` w drzewie AST.
5. **L5.resolver** wiąże `t` z identyfikatorem tabeli z pamięci podręcznej schematu,
   rozwiązuje typy kolumn, stosuje powinowactwo do literału `1`.
6. **L5.planner** wybiera „ścieżkę rowid” (indeks nie jest potrzebny dla wstawienia
   pojedynczego literału) i tworzy niewielki plan.
7. **L5.codegen** emituje `VdbeProgram` złożony z kodów operacji obejmujących
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** zasila kursory z połączenia; **L4.interpreter** wykonuje `step()`
   aż do `Done` lub `ExecError`.
9. **L4.opcodes** (`Insert`) zapisują dane do magazynu wierszy kursora lub — dla
   kursorów opartych na stronach przez `cursor_btree_bridge` — wywołują `op_insert`
   na zmaterializowanej stronie liścia (zwracając błąd zamiast podziału, gdyby
   liść miał się przepełnić).
10. Podczas utrwalania na dysk brudne strony przechodzą przy zatwierdzeniu przez
    **L1.page_cache**, **L1.pager** (ramka WAL lub dziennik wycofywania) oraz
    **L0.posix_vfs** (`pwrite` + `fsync`).
11. **L4** zwraca `Done` do **L6**, która zapisuje z powrotem pozycje kursorów
    oraz oczekujące zapisy wierszy do połączenia.
12. **L7** mapuje `Done` na `Result.Ok(())`.

Jeśli cokolwiek zawiedzie w warstwach L1..L4, błąd propaguje się w górę jako
`ExecError(code, msg)`, zostaje opakowany przez L6 jako `StmtError`, a L7
ujawnia go jako `SqliteApiDbError.DbStmtError(_)` (lub jeden z bardziej szczegółowych
wariantów L7, jeśli kod odpowiada dobrze znanej klasie — `SqliteApiDbError.DbConstraint`,
`SqliteApiDbError.DbBusy`, `SqliteApiDbError.DbReadonly`). Warstwa adaptera w
`core.database.sqlite.error` mapuje te wewnętrzne warianty L7 na wspólne
warianty `DbError.Adapter` oraz `DbError.QueryFailed` w Spindle.

### Możliwości wyprowadzania kluczy szyfrowania {#encryption-kdf-capabilities}

Szyfrowanie na poziomie stron w module `core.database.sqlite.native.encryption.kdf`
oddziela **semantyczne możliwości KDF** od kompletności archiwum:

| Algorytm | Konstruktor | `capability()` | Zachowanie `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Kopiuje klucz dostarczony przez wywołującego pasujący do `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Wyprowadza klucz zgodnie z RFC 8018 PBKDF2-HMAC-SHA256 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Waliduje granice parametrów i zwraca `KdfError.KeUnsupported(...)` bez cichego przejścia na tryb zastępczy |

Przed otwarciem zaszyfrowanej bazy danych wywołaj `supported_kdf_names()` lub
`kdf_capability_by_name(&name)`, gdy udostępniasz wywołującym wybór KDF:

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

Bliźniacze moduły w `core.database.sqlite.native.encryption` obejmują wybór stron, rotację kluczy oraz ramkowanie AEAD:

- **`encryption.policy`** — `EncryptionPolicy` wybiera przez `should_encrypt`, czy szyfrować każdą stronę (`EpEncryptAll`), strony użytkownika `>= 2` przy zachowaniu czytelności nagłówka SQLite na stronie 1 (`EpUserPagesOnly`), czy żadnej strony (`EpNone`).
- **`encryption.key_ring`** — `KeyRing` śledzi aktywny i historyczny materiał kluczy podczas rotacji: `install` zamyka okno ważności poprzedniego aktywnego klucza i zwraca monotoniczny `key_id`, `lookup` rozwiązuje klucze historyczne do deszyfrowania podczas rotacji, a `retire` usuwa wyłącznie klucze historyczne, odmawiając wycofania bieżącego klucza aktywnego.
- **`encryption.cipher`** — Implementacje `PageCipher` obejmują `null_cipher()` (przekazywanie z 0-bajtowym narzutem), `aes_gcm_cipher(key)` (AES-256-GCM) oraz `chacha20_cipher(key)` (ChaCha20-Poly1305); obie kodują ramki stron jako `nonce (12B) || ciphertext || tag (16B)` i zgłaszają `CeAuthFailure` przy błędnym kluczu lub zmodyfikowanych bajtach oraz `CeMalformedPage` przy obciętych ramkach.

## Strategia testowania poszczególnych warstw {#testing-strategy-per-layer}

| Warstwa | Testy dymne (typecheck-pass) | Testy uruchomieniowe | Testy własnościowe | Różnicowe względem C-SQLite |
|---------|------------------------------|----------------------|--------------------|-----------------------------|
| L0 | ✓ (katalogi dla każdej metody VFS) | ✓ `memdb_open_write_read.vr` | szkielet gotowy, brak jeszcze zaprzęgu | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (pojedyncza strona); wielostronicowe zdegradowane do typecheck-pass (wydajność interpretera) | wektory odtwarzania dziennika | — |
| L2 | ✓ (varint, powinowactwo, porównywanie, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | varint w obie strony | wektory bajtowe względem C |
| L3 | ✓ | — | szkielet gotowy | — |
| L4 | ✓ (dla każdego kodu operacji) | — | — | — |
| L5 | ✓ (dla każdej funkcji SQL) | — | — | Zestawy porównawcze różnicowe SQL między implementacjami względem C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Porównywanie zaobserwowanych wyników {#comparing-observed-results}

Komparator różnicowy przyjmuje dwie wartości `RunResult` oraz tryb porównania.
Dokładne wiersze zachowują kolejność. Równoważność zbioru wierszy dopuszcza zmianę
kolejności i wymaga takiej samej krotności dla każdego wiersza. Porównania klas
błędów wymagają, aby oba wykonania zgłosiły oczekiwaną klasę błędu.

Do porównania efektów ubocznych utwórz obserwację za pomocą
`side_effect(changes, last_insert_rowid, pragmas_after)`. Każdy element
`pragma_state(name, value)` rejestruje jedno zaobserwowane ustawienie. Komparator
sprawdza oba liczniki oraz zaobserwowane nazwy i wartości, wliczając powtórzone
obserwacje. Zmiana jednego ustawienia powoduje niezgodność nawet wtedy, gdy
liczba obserwacji pozostaje taka sama.

### Budowanie biblioteki {#building-the-library}

Prekompilator biblioteki standardowej sprawdza wybrane moduły źródłowe i obniża
ciała metod zgodnie z rygorystyczną polityką VBC (kodu bajtowego Verum).
Nierozwiązane odwołanie w metodzie bibliotecznej musi zostać naprawione w module
deklarującym wywołanie. Nieudane sprawdzenie semantyczne uniemożliwia publikację
archiwum biblioteki.

## Zobacz także {#see-also}

- [`core.database`](./database) — przegląd szkieletu Spindle, poziomy uprawnień,
  pulowanie połączeń oraz publiczne API SQLite.
- [`core.database.postgres`](./database-postgres) — sterownik PostgreSQL w czystym Verum.
- [`core.database.mysql`](./database-mysql) — sterownik MySQL 8 w czystym Verum.
- Reguła ochronna nazewnictwa katalogów — test CI, który przy każdym uruchomieniu
  przechodzi `core/database/sqlite/native/` i zapobiega przesłanianiu nazw biblioteki
  standardowej wewnątrz katalogów (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
