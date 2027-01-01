---
title: Loom — Análisis en profundidad del motor SQLite
description: "Arquitectura por capas de core.database.sqlite.native — desde VFS hasta la API pública, con desglose por módulo, flujo de datos e invariantes de capa."
status: partial
status_detail: "Ring 5 (domain). Las capas nativas de SQLite L0 a L7 cuentan con cobertura de conformidad en el intérprete en l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} y los subsistemas alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} y window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; la persistencia multipágina completa del paginador, la recuperación en disco real y la validación diferencial SQL entre motores siguen siendo parciales."
sidebar_position: 2
locale: "es"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/es/docs/stdlib/database-sqlite-architecture"
---

# Loom — Análisis en profundidad del motor SQLite {#loom-sqlite-engine-deep-dive}

Esta página complementa la visión general de alto nivel en [`core.database`](./database)
con una disección capa por capa de cada módulo bajo
`core/database/sqlite/native/l*`. Úsela como orden de lectura al
familiarizarse con el motor en sí (en lugar de con la superficie del catálogo).

El diseño se divide en ocho capas, de L0 a L7, con dos reglas
firmes: cada capa depende únicamente de las capas inferiores y cada capa
tiene exactamente una frontera ascendente estable. Los catálogos se sitúan *junto*
al motor — son especificaciones tipadas consumidas por la capa
que posee la funcionalidad correspondiente, no parte de la cadena de llamadas.

La división por capas (resumida aquí para que no necesite ninguna referencia
externa):

| Capa | Responsabilidad | Contrato ascendente hacia la capa superior |
|------|-----------------|--------------------------------------------|
| L0 | VFS — apertura de archivo / pread / pwrite / fsync / bloqueo | E/S de páginas a nivel de bytes sobre un archivo virtual |
| L1 | Paginador — caché de páginas, modo de diario (reversión o WAL), CRC | manejadores `PageFrame` tipados con garantías de suma de verificación |
| L2 | Códec de registros — varint, disposición columnar, afinidad de tipos | códec de encabezado `SerialType` + reglas de afinidad/colación |
| L3 | Árbol B — páginas de índice, balanceo, recorrido por rango | `Btree` + `BtreeCursor` + auxiliares de disposición de celdas/páginas |
| L4 | VDBE — intérprete de bytecode, archivo de registros | flujo de `Opcode` (`VdbeProgram`) → flujo de filas |
| L5 | Compilador — SQL → programa VDBE | `VdbeProgram` a partir de `Text` SQL |
| L6 | Sesión — estado multisentencia, puntos de guardado, hooks | vista `SqliteNativeConnection` con ámbito de sesión |
| L7 | API pública — `Database`, `PreparedStatement` | la superficie contra la que todo usuario enlaza |

## Vista general {#bird-s-eye}

```text
                ┌──────────────────────┐
                │  L7  API pública     │  Database, PreparedStatement
                │     (fachada)        │  open_*, query_*, transaction
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L6  Sesión          │  SqliteNativeConnection, SchemaCache,
                │   (estado por conex.)│  puente hacia/desde cursores L4
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L5  Frontend SQL    │  lexer→parser→AST→resolver
                │    (texto → bytecode)│  →planner→codegen
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L4  VDBE            │  VdbeProgram, Register,
                │   (MV de bytecode)   │  tabla Cursor
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L3  Árbol B         │  Cursor, Page, Balance,
                │ (páginas con clave)  │  cadena de desbordamiento
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L2  Registros       │  Varint, afinidad de tipos,
                │  (códec de filas)    │  intercalación, modo estricto
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L1  Paginador       │  Actor, caché de páginas,
                │ (páginas durables)   │  WAL + diario de reversión
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L0  VFS             │  VfsProtocol, MemDb,
                │  (bytes en bruto)    │  Posix, Mock, bloqueo, shm
                └──────────────────────┘
```

Lea de arriba hacia abajo para saber «cuál es la superficie pública» y de abajo hacia arriba para
«qué hace realmente un INSERT». El resto de este documento recorre
las capas de abajo hacia arriba porque ese es el orden en que se componen
las garantías.

## Inicio rápido {#quick-start}

Pruebe directamente el VFS en memoria de L0 (`memdb_vfs`) junto con la codificación varint de L2 (`varint`) y la inferencia de afinidad de tipos de SQLite §3.1 (`affinity`):

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: codifica un varint de rowid de 64 bits e infiere afinidades de columna de SQLite.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: escribe el varint codificado en un archivo VFS en memoria y vuelve a leerlo.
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

## L0 — sistema de archivos virtual {#l0-virtual-filesystem}

**Responsabilidad.** Ocultar el sistema operativo detrás de un protocolo mínimo
de almacenamiento durable de bytes. Todo lo que está por encima de L0 habla únicamente con
`VfsProtocol`. Esta capa NO conoce páginas, transacciones
ni SQL — solo archivos y bytes.

**Módulos en `core/database/sqlite/native/l0_vfs/`**

| Archivo | Propósito |
|---------|-----------|
| `vfs_protocol.vr` | La definición del protocolo `VfsProtocol` (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) más el campo de bits `OpenFlags`, la enumeración `AccessKind` y `VfsError` |
| `file_vfs.vr` | Implementación síncrona compartida de VFS respaldada por archivos que da soporte a los adaptadores de plataforma |
| `posix_vfs.vr` | Backend para Linux y macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); reexporta `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` sobre `core.sys.common` y módulos de plataforma de llamadas al sistema/`libSystem` |
| `win32_vfs.vr` | Backend para Windows (`@cfg(target_os = "windows")`); reexporta `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Implementación pura en RAM para bases de datos `:memory:` y ejecuciones DST. Almacén de bloques alineados a página; determinista |
| `mock_vfs.vr` | Backend de inyección de fallos (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — utilizado por pruebas de simulación determinista |
| `locking.vr` | La máquina de estados de bloqueo a nivel de archivo de cinco estados de SQLite (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) más los desplazamientos de byte conocidos `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Segmentos del índice WAL locales al proceso con mapeo de regiones y bloqueos consultivos |
| `clock.vr` | Superficies `xCurrentTime` / `xCurrentTimeInt64`; véase el catálogo `vfs_xcurrenttime_api` |
| `registry.vr` | Registro de VFS con nombre (`sqlite3_vfs_register`); resuelve la cadena de VFS en tiempo de apertura |
| `mod.vr` | Reexportaciones públicas |

`ShmSegment.map(index, size, extend)` devuelve un fragmento mutable de una región de 32 KiB.
Una región nueva se rellena con ceros. Una vez que el fragmento sale de ámbito, mapear
el mismo índice nuevamente revela los bytes escritos a través de él. Un índice faltante con
`extend=false` devuelve `NotFound`. Ambas implementaciones de segmento mantienen sus
regiones en memoria de proceso. `MappedFileShm` también registra la ruta del VFS.

**Frontera ascendente.** `SqliteFile` (un manejador de archivo abierto) más la
instancia de `VfsProtocol`. L1 adquiere ambos al abrir la conexión y
los conserva durante toda la vida de la conexión.

**Invariantes.**
- Un manejador de archivo nunca sobrevive a su instancia de VFS.
- Las transiciones de bloqueo siguen la secuencia lineal en `locking.vr`;
  los saltos ilegales (p. ej., `SHARED → EXCLUSIVE` directamente) devuelven
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` debe producir bytes no deterministas para uso en producción;
  el catálogo `vfs_xrandomness_api` clasifica las fuentes por
  calidad para que el `PosixVfs` de producción rechace entropía simulada o de baja
  calidad.

**Comprobaciones de humo en tiempo de ejecución.**
- `memdb_open_write_read` — abre un archivo en memoria, escribe 128 bytes en el
  desplazamiento 0 y en el desplazamiento 4096, lee ambos de vuelta byte a byte y cierra.

## L1 — paginador (actor) {#l1-pager-actor}

**Responsabilidad.** Convertir el almacenamiento de bytes en bruto en *páginas*
durables y transaccionales. Posee la caché de páginas, el diario WAL o de reversión y el
bucle de punto de control. Todo lo que está por encima de L1 ve páginas — nunca bytes.

**Módulos en `core/database/sqlite/native/l1_pager/`**

| Archivo | Propósito |
|---------|-----------|
| `pager.vr` | Superficie pública — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | El paginador se ejecuta como un actor supervisado. Los lectores concurrentes comparten una instantánea; las escrituras se serializan a través del buzón |
| `page_cache.vr` | Caché LRU de búferes de página en propiedad. Las marcas de generación invalidan entradas obsoletas. Las páginas fijadas y las páginas sucias actuales permanecen residentes hasta que puedan liberarse. |
| `db_header.vr` | El encabezado de archivo de base de datos SQLite de 100 bytes (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` en el desplazamiento 68, `user_version` en el desplazamiento 60, etc.). Los desplazamientos se fijan en los catálogos `application_id_pragma` y `user_version_pragma` |
| `recovery.vr` | Detección de diario activo y reversión al abrir la conexión. Véase el catálogo `hot_journal_detector` |
| `checkpointer.vr` | Bucle de punto de control en modo WAL. Se ejecuta como actor hermano con contrapresión mediante la profundidad del buzón |
| `savepoint.vr` | Contabilidad de SAVEPOINT / RELEASE / ROLLBACK TO dentro del paginador |
| `snapshot.vr` | Implementación de sqlite3_snapshot_get / _open; conecta con `snapshot_get_open_api` |
| `wal_index.vr` | Secciones hash del índice WAL `.shm` en memoria, encabezados de doble copia, marcas de lector y seguimiento acotado de relleno (backfill) |
| `wal_page_arena.vr` | Arena `PageSlab` etiquetada por generación y `PageHandleMap` para búferes de páginas WAL |
| `wal_reader.vr` | Búsqueda de marcos WAL acotada por instantánea y verificación de sumas de verificación |
| `wal_state.vr` | Transiciones de estado del conteo de marcos, la sal y el relleno (backfill) del WAL |
| `wal_writer.vr` | Adición de marcos WAL, publicación de confirmaciones en `WalIndex`, reinicio con rotación de sal y truncamiento |
| `wal_pager.vr` | Paginador respaldado por WAL que combina almacenamiento en búfer de lectura de escrituras propias (read-your-writes), instantáneas de lector congeladas y drenaje al paginador base según `CheckpointMode` |
| `wal_actor_bridge.vr` | Puente de mensajes `WalPagerActor` (`wal_pager_apply`, `wal_pager_apply_batch`) que expone `WalPager` bajo el protocolo de actor del paginador |
| `dst_wrapped_pager.vr` | Inyector de fallos controlado por calendario `DstWrappedPager` (`FaultDiskFull`, `FaultPowerLoss` terminal) y gancho de reapertura tras fallos |
| `vfs_injection.vr` | Fábrica `VfsInjection` (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) para seleccionar la VFS subyacente al abrir el paginador |
| `journal/wal.vr` | Suma de verificación y formato de transmisión WAL. Un encabezado de archivo de 32 bytes precede a los marcos, cada uno con un encabezado de 24 bytes y una página de datos. |
| `journal/rollback.vr` | Disposición del diario de reversión — codificado según `journal_header_api` |
| `mod.vr` | Reexportaciones públicas |

Los cifradores de página en `native.encryption.cipher` usan una clave de 32 bytes.
AES-256-GCM y ChaCha20-Poly1305 codifican un nonce de 12 bytes, los bytes de página
cifrados y una etiqueta de autenticación de 16 bytes. El descifrado devuelve `CeAuthFailure`
para una clave incorrecta o una etiqueta alterada, y `CeMalformedPage` para un marco demasiado
corto para contener el nonce y la etiqueta. El cifrado deriva el nonce del número de
página. Reescribir la misma página bajo la misma clave reutiliza ese nonce, por lo que
estos constructores requieren una clave nueva para dicha reescritura.

**Acceso a páginas.** `pager_read` devuelve un `PageFrame` en propiedad. Use `page_number()`,
`bytes()` e `is_dirty()` para inspeccionar un marco. Para reemplazar una página, pase
`PageFrame.new(number, data)` a `pager_write`. Las escrituras llegan al archivo de base de datos
durante `pager_flush` o `pager_commit`.

**Invariantes.**
- Un marco devuelto por una lectura posee su imagen de página. Los reemplazos de caché
  y puntos de control posteriores preservan los bytes en ese marco.
- El número mágico del WAL selecciona palabras de entrada little-endian o big-endian para dos sumas
  rodantes de 32 bits. La recuperación verifica los primeros 24 bytes del encabezado de archivo, luego los
  primeros ocho bytes de cada encabezado de marco y el contenido de su página. Un escritor reabierto
  reanuda en la última confirmación verificada. [Formato de archivo WAL de SQLite](https://www.sqlite.org/fileformat2.html#walformat)
- La detección de diario activo se ejecuta antes de la primera lectura en cada apertura.

**Catálogos que fijan el comportamiento.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — códec de registros {#l2-record-codec}

**Responsabilidad.** Codificar/decodificar el formato de registro de filas de SQLite. Lee una
secuencia de bytes y produce una lista de valores de registro tipados; los vuelve
a escribir.

**Módulos en `core/database/sqlite/native/l2_record/`**

| Archivo | Propósito |
|---------|-----------|
| `record.vr` | El analizador/constructor de encabezados de registro; códigos de tipo prefijados con varint seguidos de bytes de carga útil en bruto |
| `varint.vr` | Códec varint de SQLite (1..9 bytes; continuación por bit alto). Probado en ida y vuelta contra vectores de C-SQLite en `varint_roundtrip.vr` |
| `affinity.vr` | Clasificador de afinidad de tipos (TEXT / NUMERIC / INTEGER / REAL / BLOB); refleja el catálogo `affinity_matrix_api` |
| `type_coercion.vr` | Conversión implícita guiada por afinidad (TEXT→NUMERIC para aritmética; INTEGER→TEXT para concatenación); clasificador de 7 vías |
| `collation.vr` | Estructura de registro `Collation` (`CollationKind`, `UserCollationFn`, `CollationRegistry`); incluye BINARY, NOCASE, RTRIM en el árbol |
| `strict.vr` | Aplicación de tipos de columna en tablas STRICT; rechaza valores que no coinciden con el tipo declarado |
| `mod.vr` | Reexportaciones públicas |

**Frontera ascendente.** `SerialType`, `RecordError`, `encode_record_header`
y `decode_record_header` (además de los clasificadores de varint, afinidad,
colación y tipos estrictos) — L3 y L4 almacenan y decodifican cargas útiles de
registro dentro de celdas del árbol B.

**Invariantes.**
- Ida y vuelta: `decode_record_header(encode_record_header(ts))` recupera `ts`
  para todo `List<SerialType>` válido (cubierto por la suite de propiedades de
  registros L2).
- Varint nunca produce una codificación mayor de 9 bytes; nunca
  menor que el mínimo canónico.
- El modo estricto rechaza un valor si y solo si la coerción de afinidad lo habría
  modificado.

**Catálogos que fijan el comportamiento.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — árbol B {#l3-b-tree}

**Responsabilidad.** Organizar páginas en estructuras ordenadas por clave.
Posee cursores que recorren hacia adelante / hacia atrás / buscan por clave, además del
algoritmo de balanceo que divide y fusiona páginas en inserciones/eliminaciones.

Módulos seleccionados en `core/database/sqlite/native/l3_btree/`

| Archivo | Propósito |
|---------|-----------|
| `comparator.vr` | Compara rowids con signo de 64 bits y localiza una clave o su posición de inserción en una página |
| `btree.vr` | Superficie pública no genérica `Btree` — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Operaciones de alto nivel `btree_seek`, `btree_insert_at_cursor` y `btree_delete_at_cursor` sobre páginas materializadas de `PageStore` |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (el puente de lectura/escritura de filas `op_insert`/`op_delete`/`op_column`/`op_rowid` reside en `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Descenso de raíz a hoja, búsqueda binaria de celdas y navegación hacia adelante/atrás por el árbol de páginas |
| `page_layout.vr` | El formato de página de 4 clases de celda: tabla hoja (0x0D), tabla interior (0x05), índice hoja (0x0A), índice interior (0x02) |
| `balance.vr` | El balanceador de 3 estrategias (Quick / Deeper / Nonroot) según `btree_balance_strategy` |
| `overflow.vr` | Cadena de desbordamiento de carga útil de celda. Los umbrales mínimo/máximo local coinciden con la fórmula de la especificación |
| `record_compare.vr` | Comparador de registros Binary, NOCASE, RTRIM y DESC según el orden de clases de almacenamiento de SQLite |
| `integrity.vr` | Comprobaciones estructurales en una página de árbol B y una comprobación separada de la cadena de lista libre |
| `mod.vr` | Reexportaciones públicas |

`check_page(page_no, page_bytes, page_start)` informa el número de página para un encabezado o arreglo de punteros truncado, un desplazamiento de encabezado inválido o un puntero de celda fuera de la región de contenido declarada. Un tipo de página desconocido conserva su byte en bruto. El arreglo de punteros está en orden de clave, por lo que sus desplazamientos físicos pueden aumentar o disminuir. `check_tree` comprueba la página raíz suministrada. `check_freelist` sigue la cadena troncal de la lista libre y compara su conteo con la longitud declarada.

**Frontera ascendente.** `BtreeCursor` — una posición con estado dentro de un árbol B;
opaca para la VDBE excepto a través de las funciones auxiliares del cursor y el puente L4.

`binary_search_cells` toma la cantidad de celdas de una página ordenada, un objetivo y un
callback que lee la clave de la celda en un índice. En caso de acierto devuelve ese índice
con `Equal`. En caso de fallo devuelve la primera celda mayor con `Greater`, o
la cantidad de celdas con `Less` si el cursor corresponde más allá del final. Una página vacía
devuelve el índice cero con `Less`.

`materialize_page(bytes, db_header_offset, budget)` lee las celdas de una
página de árbol B. Construya `budget` con `compute_local_payload_budget(page_size,
reserved)` usando los valores del encabezado de la base de datos. Use el desplazamiento 100 para la página uno y 0
para las demás páginas. El códec comprueba la geometría suministrada y conserva los bytes
reservados al final de cada página física.

`op_column` lee el registro de tabla o índice seleccionado a través del almacén de páginas
del cursor. Sigue las páginas de desbordamiento, respeta los bytes de cola reservados y
decodifica el texto con la codificación UTF-8, UTF-16LE o UTF-16BE del encabezado de la base de datos.
Un `NULL` SQL almacenado permanece nulo en cada columna. Use `op_rowid` para leer el
identificador de fila con signo de una celda de tabla. Las páginas faltantes, los registros mal formados y las
posiciones de cursor inválidas devuelven errores de cursor.

`serialize_page` reempaqueta una página materializada con su tamaño de página original. Para una
celda con carga útil de desbordamiento, la celda materializada contiene los bytes almacenados en
esa página y el puntero de cuatro bytes a la primera página de desbordamiento. Leer el
resto del registro requiere seguir la cadena de desbordamiento. La elección de la longitud
de carga útil local depende tanto del tipo de página del árbol B como del tamaño de página utilizable.
[Formato de página de árbol B de SQLite](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Una raíz permanece en su número de página existente cuando cambia su altura.
`apply_balance_decision` mueve el contenido del árbol B a un hijo asignado
al crecer. Suministre el búfer de página de destino cuando la base de datos use
espacio reservado. Al contraerse, la operación sigue al único hijo de la raíz.
Si su contenido cabe en la raíz, el resultado contiene la raíz de reemplazo
y el número de página del hijo a retirar. Si no cabe, el resultado no contiene
cambios de página. Las escrituras y retiros devueltos deben aplicarse
juntos en una transacción del paginador. El encabezado de base de datos en la página uno y las colas de página existentes
permanecen en sus ubicaciones físicas. Una extensión VFS que mantenga sumas de verificación
o colas autenticadas posee cualesquiera cambios que esas colas requieran.

Las operaciones de cursor de la VDBE `op_insert` y `op_delete` escriben las celdas
codificadas de una hoja materializada. Las inserciones requieren una celda completa en el formato
en página de SQLite. Antes de reemplazar la página, el escritor valida su geometría,
la posición del cursor y el espacio para el resultado. La página uno conserva su encabezado de base de datos
y cada página conserva su cola reservada. Una operación que necesite una
división, un hermano, una actualización de separador padre o un cambio en la cadena de desbordamiento devuelve un error y
deja intacta la página almacenada.

El diseño del árbol B tiene estas invariantes.
- La profundidad del árbol B nunca supera `log_minfanout(table_size)`.
- Después de `balance()`, todas las páginas hoja tienen ≥ relleno mínimo local o son la raíz.
- Las cadenas de desbordamiento son acíclicas (comprobado por `l3_btree/overflow.vr`).
- El ordenamiento de celdas es total: `key(cell[i]) < key(cell[i+1])` según la
  intercalación de la página.

**Catálogos que fijan el comportamiento.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Responsabilidad.** Ejecutar los programas de bytecode que emite L5. Esta es una
máquina virtual de registros SSA; `core/database/sqlite/native/l4_vdbe/opcode.vr`
define su conjunto de instrucciones.

**Módulos en `core/database/sqlite/native/l4_vdbe/`**

| Archivo | Propósito |
|---------|-----------|
| `program.vr` | El contenedor `VdbeProgram` compilado — arreglo de opcodes, grupo de constantes, mapa de parámetros, descriptores de cursor |
| `opcode.vr` | La enumeración `Opcode`. Cada variante lleva su registro operando/destino de salto codificado en línea |
| `register.vr` | El tipo de valor `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | La tabla de cursores por sentencia — N ranuras indexadas por `cur_idx`; enlaza con los cursores de L3 mediante `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Operaciones de cursor VDBE respaldadas por páginas (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) sobre `PageStore` de L3 |
| `cursor_btree_dispatch.vr` | Despachador de cursores de doble motor (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) que dirige `CskBtree` a `PageStore` y `CskEphemeral` al almacén de filas |
| `interpreter.vr` | El bucle fetch-decode-execute basado en pasos. `step(&mut VdbeState) → StepResult` devuelve `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Optimización de mirilla a nivel de bytecode; inerte actualmente |
| `mod.vr` | Reexportaciones públicas |

`ABS` preserva la clase de almacenamiento de los argumentos enteros y reales. Para texto y
blobs lee un prefijo decimal y devuelve un real. Un argumento sin prefijo
numérico da `0.0`. NULL de SQL produce NULL. La magnitud de
`-9223372036854775808` supera el rango entero con signo, por lo que la sentencia
informa `integer overflow`.

Las formas escalares de `min` y `max` devuelven NULL si cualquier argumento es NULL.
Comparan números, texto y blobs en el orden de clases de almacenamiento de SQLite. Las comparaciones
de enteros y reales conservan los 64 bits enteros completos. Cuando los valores se comparan iguales,
`min` toma el último argumento y `max` toma el primero. Por ejemplo,
`min(7, 7.0)` devuelve un real y `max(7, 7.0)` devuelve un entero.

Las funciones escalares en `builtins.string_fns` preservan todo el rango con signo
de 64 bits. Para un registro entero que contiene `-9223372036854775808`,
`sql_quote` devuelve el texto decimal y `length` devuelve 20, incluido el
signo menos. En `builtins.datetime_fns`, `date_fn` representa el año anterior al
año cero como `-0001`. El formato `%Y` en `strftime` cuenta el signo dentro de
su ancho de cuatro caracteres y representa ese año como `-001`. Tanto `%s` como
`unixepoch` dan `-1` para `1969-12-31 23:59:59.750`.

El módulo independiente `ssa.builder` construye un grafo de flujo de control a partir de instrucciones
tipadas. El ID de valor cero está reservado y el primer valor nuevo tiene el ID
uno. Un valor expone su ID y su clase declarada mediante `id()` y `kind()`.
`SsaProgram.value_count()` proporciona el siguiente ID de valor. Un bloque acepta instrucciones phi
en su entrada, instrucciones ordinarias en su cuerpo y un
terminador, por lo que un bloque vacío aporta una instrucción a
`total_instr_count()`.

`Cfg.try_get_mut(id)` devuelve `None` para un bloque fuera del grafo.
`get(&id)` y `get_mut(&id)` requieren un bloque existente. Finalizar un constructor
comprueba cada sucesor y calcula las listas de predecesores. Léalas mediante
`prog.graph().get(&id).predecessor_count()` y `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` lee los terminadores actuales y
sigue las aristas sucesoras desde la entrada. Un bloque alcanzable se domina a sí mismo.
`immediate_dominator(&id)` devuelve `None` para la entrada, un bloque inalcanzable
o un ID desconocido. Un bloque aparece en `frontier_of(&id)` cuando `id` domina
a uno de sus predecesores alcanzables y no domina estrictamente al bloque
mismo. Una arista de retorno puede poner una cabecera de bucle en su propia frontera. Los bloques
inalcanzables y los ID desconocidos tienen una frontera vacía y no dominan ningún bloque.

El optimizador SSA independiente, `ssa.optimizer.optimize_ssa(&mut prog)`, repite
la eliminación de código muerto y el enhebrado de saltos hasta que ambas pasadas informen cero ediciones.
Los valores usados por filas de resultado, callbacks, condiciones de bifurcación y direcciones de retorno
mantienen vivas sus definiciones transitivas, incluidas las entradas phi transportadas por bucles.

El enhebrado de saltos pliega una condición entera a su rama falsa para cero y a su
rama verdadera para cualquier otro valor. Una condición nula toma la rama falsa. Eliminar
una arista también elimina su entrada de cada phi en el bloque destino. Cuando
ambas ramas apuntan al mismo bloque, la entrada compartida permanece. Enhebrar una cadena
de saltos vacía conserva el predecesor que suministra cada valor phi.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` asigna registros a las definiciones
SSA y emite destinos explícitos para ambas ramas de una bifurcación. Las entradas phi
se copian juntas cuando se ejecuta su arista entrante, incluidas las aristas hacia atrás
que intercambian dos valores. Un operando no definido o una entrada phi faltante
aborta el descenso. El convertidor también rechaza instrucciones que no puede ejecutar,
incluidas salidas laterales de cursor, operaciones agregadas y retornos de subrutina.

**Frontera ascendente.** `VdbeState` (contador de programa + archivo de registros +
tabla de cursores) más el controlador `step()`. L6 llama a `step()` y obtiene
`Row(reg_start, n_cols)` por cada fila de resultado.

**Forma de StepResult** (reflejada en el catálogo `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // OP_Halt(0) alcanzado
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // límite de corrutina; el invocador reentra
    | ExecError(code: Int, msg: Text);
```

**Invariantes.**
- El intérprete nunca entra en pánico con un programa mal formado — las referencias
  de registro inválidas / los saltos fuera de rango devuelven `ExecError`.
- Detener con error siempre revierte la transacción activa (la
  invariante reside en el protocolo de actor de L1).

**Catálogos que fijan el comportamiento.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — frontend SQL {#l5-sql-frontend}

**Responsabilidad.** Convertir texto SQL en un programa VDBE. La tubería clásica
de seis pasadas: **lexer → parser → AST → resolver → planner →
codegen**.

**Módulos en `core/database/sqlite/native/l5_sql/`**

| Archivo | Propósito |
|---------|-----------|
| `lexer.vr` | Tokenizador DFA escrito a mano; produce `Token` con intervalo; comprende palabras clave, identificadores, literales numéricos, cadenas entre comillas simples, identificadores entre comillas dobles, corchetes, parámetros (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | El AST completo: `SqlStatement` (23 variantes: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / etc.), `Expr` (19 variantes), `JoinClause` |
| `parser/stmt.vr` | Despacho de sentencias de nivel superior |
| `parser/ddl.vr` | CREATE / DROP / ALTER (tabla, índice, vista, disparador) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, compuesta) |
| `parser/expr.vr` | Analizador Pratt para expresiones; la tabla de precedencia refleja `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Cursor de tokens con anticipación |
| `resolver.vr` | Resolución de nombres: referencias a columnas, alias de tabla, búsqueda en esquema; produce un AST completamente resuelto con afinidades y tipos de columna |
| `planner.vr` | Planificador basado en costos. Elige índice frente a recorrido, orden de unión, estrategia de materialización. Refleja los catálogos `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Analizador puro de predicados a `AccessPlan` (`plan_access`, `full_scan_plan`, `RangeOp`) que selecciona búsqueda por rowid, búsqueda en índice, recorrido por rango, recorrido de cobertura o recorrido completo con predicados residuales recombinados |
| `plan_passes.vr` | Reescrituras integradas de `PlanNode` (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) y ejecutor de tubería de punto fijo |
| `cost_annotated.vr` | Envoltorios de plan anotados con costos que adjuntan estimaciones de selectividad y filas a árboles `PlanNode` |
| `codegen.vr` | El emisor de código. Recorre el AST resuelto y emite opcodes con destinos de salto reubicables |
| `compile.vr` | Controlador de tubería de nivel superior — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Reexportaciones públicas |

`run_plan_passes(plan, standard_pipeline(), max_iter)` ejecuta las cuatro reescrituras
integradas sobre un `PlanNode` en propiedad. Devuelve el plan resultante y un
`PlanPassReport`. El informe cuenta los barridos completados (`iterations`), las llamadas
individuales a pasadas (`passes_run`) y las ediciones informadas (`total_edits`). Un barrido con
cero ediciones finaliza la ejecución. El límite toma por defecto ocho barridos cuando `max_iter`
es cero o negativo. Por ejemplo, dos nodos `DISTINCT` adyacentes con el mismo
ancho de fila se convierten en uno. Un `LIMIT` por encima de `DISTINCT` permanece por encima, preservando
qué filas califican antes de aplicar el límite.

`standard_pipeline()` devuelve un `List<PlanPass>`. Las variantes de `PlanPass`
nombran cada reescritura integrada y `PlanPass.Custom` acepta una función síncrona
`PlanPassFn`. Las dos implementaciones estándar de `PlanPassSequence`
aceptan un `List<PlanPass>` o un `List<PlanPassFn>`. Cada pasada consume el
`PlanNode` actual y devuelve el siguiente plan con su conteo de ediciones.

Para una lista de funciones, asigne al callback su tipo `PlanPassFn` antes de
construir la lista. Esta pasada informa siete ediciones en cada llamada, por lo que el
límite de dos barridos produce catorce ediciones informadas.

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

Al hacer coincidir `Expr.ELit(SqlLiteral.LInt(value))` mediante una referencia compartida,
`value` refiere a la carga útil entera. Use `*value` para leerla. Por ejemplo,
un plan con filas `3` y `8` conserva `8` en la segunda fila tras la eliminación de
`DISTINCT` redundante. En macOS nativo, usar la referencia directamente en
aritmética como `value + 0` puede producir un resultado incorrecto.

La API `planner_cost` acepta observaciones para columnas individuales. Cree
un `TableStats` con `table_stats_default(table_name, row_count)`, luego llame a
`record_column_distribution(column_name, distinct, null_rows)`. Ambos conteos
deben ser no negativos. El conteo de NULL puede alcanzar el conteo de filas de la tabla, y el
conteo de valores distintos puede alcanzar el número de filas no NULL. Los conteos inválidos devuelven
`false` y preservan las mediciones anteriores. Las estimaciones de igualdad usan el
recíproco de un conteo de valores distintos positivo. Un conteo distinto ausente o cero
usa la estimación predeterminada de 0.1. Los módulos hermanos bajo
`planner_cost` proporcionan estimadores de costo `AccessMethod` (`cost`:
recorrido completo, búsqueda por rowid, búsqueda en índice, rango de índice,
índice de cobertura), combinadores de selectividad de predicados
(`selectivity`: `estimate`, `and_select`, `or_select`, `not_select`,
`estimate_conjunction`), ordenadores de uniones voraces y de programación
dinámica para N pequeño (`join_order`: `greedy`, `dp_choose`), y árboles
estructurados de planes de consulta (`explain`: `ExplainBuilder`). El
compilador SQL actualmente crea un catálogo de estadísticas vacío para cada
compilación.

Para muestras STAT4 ordenadas, `Stat4Histogram.estimate_lt(key)` devuelve el
conteo registrado de filas estrictamente por debajo de una clave de muestra exacta. Entre dos
muestras, usa el número de filas iguales o inferiores a la muestra anterior.
`estimate_range(lo, hi)` incluye el límite inferior y excluye el límite superior.

En una tabla con rowid, una igualdad sobre un `rowid`, `_rowid_` u `oid` no oculto
puede usar una búsqueda por rowid. Una única columna `INTEGER PRIMARY KEY` también actúa como alias
del rowid. SQLite coincide con estos identificadores sin distinguir mayúsculas y minúsculas ASCII.
Cuando un índice suministra parte de una condición `WHERE`, el planificador de acceso conserva
las expresiones SQL restantes en orden fuente, incluidos sus operadores,
nombres de columna calificados y subconsultas.

**Frontera ascendente.** `VdbeProgram` (un programa VDBE completo) más
`CompileError` (diagnósticos estructurados).

**Catálogos que fijan el comportamiento.** `numeric_literal_parser_api`,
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

### Descriptores de restricciones {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` define los registros de esquema
para CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY y columnas generadas.
Sus campos son públicos. Use `constraint_set_new()` para comenzar con listas de
restricciones vacías y una clave primaria ausente. Un descriptor CHECK, NOT NULL, UNIQUE o
PRIMARY KEY creado por su constructor comienza con `OcAbort`.
Establezca su campo `on_conflict` para seleccionar otra política.

El módulo `constraints.conflict` analiza los cinco nombres de política ASCII
sin distinguir mayúsculas y minúsculas. Un nombre desconocido produce `Maybe.None`.
`decision_for` asigna ABORT y FAIL a un error de sentencia, IGNORE a una fila
omitida, REPLACE a reemplazo y ROLLBACK a una reversión de transacción.
El módulo hermano `constraints.enforce` expone `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` y
`enforce_foreign_key`, devolviendo `Maybe.None` cuando se satisface o
`Maybe.Some(ViolationDecision)` enrutado a través de la política `OnConflict`
del descriptor (y `OcAbort` para claves foráneas).

### Operaciones ALTER TABLE {#alter-table-operations}

`core.database.sqlite.native.alter` separa la validación de esquema de la ejecución.
Construya la instantánea de validación con `validator.snapshot_new()`, `column_shape`
y `table_shape`. Marque una tabla poblada con `mark_non_empty()` para que la validación
pueda rechazar una columna `NOT NULL` añadida sin un valor predeterminado.

Pase una operación desde `op` a `engine.engine_new`. En cada `step`, suministre la
instantánea y un ejecutor SQL. El motor entrecomilla los nombres de tabla y columna, duplicando
las comillas incrustadas. Su ejecutor devuelve `Maybe.None` en caso de éxito o
`Maybe.Some(message)` en caso de fallo. Una ejecución exitosa produce un delta de esquema.
Un fallo de validación omite la ejecución, y un motor terminal ignora pasos posteriores.
El ejecutor determina qué sentencias SQL acepta la base de datos.

Para un informe de impacto, pase un delta y una lista de valores `delta.dependent_object`
a `delta.report_for`. El informe expone el número de objetos afectados
y registra sugerencias de reescritura con `add_hint` y `rewrite_hint_count`.

### Consultas de rango en árbol R {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` proporciona un índice espacial independiente
en memoria. Cree un árbol con `tree.rtree_new(dimensions)` para una a cinco
dimensiones. Inserte un ID de fila con una caja de la misma dimensión. Una inserción
con una dimensión incompatible o una caja vacía falla antes de que el árbol cambie.

`search(&box)` devuelve los ID de fila cuyas cajas se superponen con la sonda, incluidas las cajas
que tocan su límite. El índice mantiene el cuadro delimitador de cada hijo
cuando los nodos se dividen o se eliminan filas. Una consulta construida a partir de predicados de coordenadas
proporciona candidatos. Por ejemplo, una fila que debe comenzar en 1 o menos y terminar
en 10 o más debe contener a 1. Una sonda en 1 encuentra candidatos, y el invocador
comprueba ambos extremos antes de aceptar una fila. Límites incompatibles en el mismo
extremo producen un resultado vacío.

### Tabla virtual de índice invertido FTS5 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` implementa la pila de búsqueda de
texto completo sobre tablas virtuales a lo largo de siete módulos:

- **`tokenizer`** — protocolo `Fts5VtabTokenizer` y cuatro tokenizadores
  integrados: `simple_tokenizer` (división por puntuación ASCII + plegado de
  mayúsculas y minúsculas), `porter_tokenizer` (derivación de sufijos),
  `unicode61_tokenizer` (con soporte UTF-8 y eliminación opcional de
  diacríticos) y `trigram_tokenizer` (trigramas superpuestos para búsqueda de
  subcadenas).
- **`segment`, `index` y `merger`** — segmentos ordenados inmutables
  `(term → posting_list)` (`segment_from_tokens`, `segment_lookup`,
  `segment_merge`) organizados en niveles dentro de `Fts5Index`
  (`add_document`, `lookup` entre segmentos), con `compact_step` y
  `compact_to_fixpoint` promoviendo niveles llenos para acotar el abanico de
  búsqueda.
- **`query`, `dml` y `functions`** — analizador de descenso recursivo y
  ejecutor de `MATCH` (`term`, frases entre comillas, `AND`, `OR`, `NOT`,
  `NEAR(N)`) con puntuación de relevancia BM25 (`rank_bm25`, `bm25_for_row`),
  extractos `highlight` / `snippet` y recuperación de `TombstoneSet` mediante
  `delete_row` y `optimize`.

## L6 — sesión {#l6-session}

**Responsabilidad.** Estado por conexión — el archivo VFS abierto, manejador del
paginador, caché de esquema, estado de transacción, caché de sentencias preparadas.

**Archivos seleccionados en `core/database/sqlite/native/l6_session/`**

| Archivo | Propósito |
|---------|-----------|
| `connection.vr` | Agregado `SqliteNativeConnection`: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + bolsa de pragmas por conexión |
| `statement.vr` | `PreparedStatement` posee el programa compilado, el estado de ejecución y los enlaces de parámetros |
| `statement_lifecycle.vr` | Enlazar valores, avanzar por las filas, inspeccionar sus columnas, restablecer o finalizar una sentencia |
| `sql_value.vr` | Valores de primera clase por clase de almacenamiento `SqlValue`, etiquetas `ColumnType`, coerciones de tipos de SQLite y auxiliares UTF-16 |
| `sqlite_schema_parser.vr` | Decodifica filas de cinco columnas de `sqlite_schema` en entradas de catálogo `TableMeta` e `IndexMeta` |
| `statement_cache.vr` | Caché LRU acotada de sentencias preparadas indexada por texto SQL e invalidada por generación de `SchemaCache` |
| `schema_cache.vr` | Catálogo en memoria de tablas / índices / disparadores / vistas; reconstruido en DDL; instantánea por transacción |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — sincronizan posiciones de cursor entre transacciones multisentencia |
| `mod.vr` | Reexportaciones públicas |

Cada conexión posee sus callbacks de transacción y de fila. Un hook de confirmación puede
devolver `CdAbort(reason)`. La conexión revierte, llama a su hook de reversión
una vez y devuelve `IoFailure(reason)` al invocador. Una conexión con una
ranura de confirmación vacía procede con la confirmación.

`UpdateHook.on_update(op, db, table, rowid)` toma propiedad de los nombres de la base de datos
y la tabla. El puente L6 entrega los cambios registrados cuando una sentencia
completada publica sus filas. Un registro opaco en
`hooks_api.engine.HooksEngine` almacena un manejador numérico de datos de usuario.
`install` devuelve el manejador anterior para esa clase de evento. El despachador
acepta un registro `HookCallbacks` que contiene objetos de callback ejecutables.

Cada conexión tiene un registro sensible a mayúsculas y minúsculas para datos de extensión. Use
`connection.registry_mut().client_data_mut()` para registrar un manejador `Int64` con nombre
mediante `sqlite3_set_clientdata(name, handle, destructor)`. El destructor
es un `fn(Int64)` opcional. Reemplazar un manejador, borrar su nombre o liberar
la conexión llama a ese destructor una vez con el manejador liberado. Pasar
cero borra el nombre. `sqlite3_get_clientdata` devuelve cero para un nombre
faltante. Los nuevos registros informan errores de asignación al invocador.

`load_schema_from_rows` carga entradas de tablas y vistas desde filas de cinco columnas de
`sqlite_schema`. Analiza la sentencia CREATE almacenada, comprueba el
nombre y la clase del objeto, y exige una página raíz positiva para una tabla y
cero para una vista. Las tablas conservan sus columnas analizadas, claves primarias y DDL
bajo el nombre de esquema suministrado. Una sentencia mal formada o una entrada de catálogo
inconsistente incrementa el conteo de errores de análisis del informe.

Los enlaces posicionales comienzan en uno. `step_one` devuelve `SoRowReady` cuando hay una
fila disponible. Lea sus columnas basadas en cero antes del siguiente paso.
`column_value` devuelve un registro nulo fuera de esa ventana o para un
índice inválido. Los nombres de columna y los tipos declarados están disponibles antes
de avanzar. Los índices de metadatos inválidos devuelven texto vacío.

`reset(&mut stmt, false)` rebobina la ejecución y conserva los valores enlazados.
`reset(&mut stmt, true)` los limpia a NULL SQL. `finalize` libera
el estado de ejecución y los enlaces. Las operaciones posteriores de enlace, restablecimiento y finalización
devuelven `LeAlreadyFinalized`, y `step_one` devuelve
`SoErrored`.

`next_stmt.StmtList` rastrea manejadores de sentencias activos en orden de registro.
El cero está reservado. `sqlite3_next_stmt(&list, 0)` devuelve el primer manejador,
y pasar el último manejador o un manejador desconocido devuelve cero. Finalizar
un manejador preserva el orden de los demás. `walk_all` visita cada manejador
activo una vez.

`iter.collect_all` pasa el manejador de sentencia al callback de fila y
devuelve contadores mediante `rows_yielded()`, `steps_taken()` y `busy_count()`.
Un resultado ocupado finaliza este intento de recolección. Avanzar un `StmtCursor`
terminal devuelve `RawMisuse` sin volver a llamar al anfitrión.

`ViewStore.lookup` devuelve una definición de vista en propiedad. Editar sus alias
deja intacta la definición almacenada. `if_not_exists` conserva la primera
definición ante un duplicado, y `names()` lista las vistas en orden de inserción.
`BuildManifest.has_feature` comprueba el nombre exacto de la funcionalidad registrado en el
manifiesto. `core.database.sqlite.native.distribution.features.feature_lookup` acepta variantes de mayúsculas y minúsculas ASCII.

El módulo `limits` proporciona un rastreador de cuotas para invocadores que informan uso.
Pase una dimensión, un tope y una política a `policy_config`, luego registre la
configuración con `LimitTracker.configure`. Un valor igual al tope está
permitido. Por encima del tope, una política permisiva registra y permite cada incumplimiento,
una política estricta lo deniega y una política de advertencia suave advierte una vez antes de
denegar incumplimientos posteriores en esa dimensión. La reconfiguración preserva el
valor actual y el conteo de incumplimientos. `reset_running_values` limpia los totales de uso.
`rearm_soft_warn` limpia los conteos de incumplimiento para dimensiones de advertencia suave.
Ambas operaciones preservan el diario de incumplimientos.

El catálogo `attach_detach_api` rastrea esquemas auxiliares en memoria.
Pase una directiva en propiedad a `AttachEngine.attach`. La búsqueda con `get` y
la eliminación con `detach` usan la misma comparación ASCII sin distinción entre mayúsculas y minúsculas.
Una búsqueda exitosa toma prestado el alias original, el nombre de archivo y la bandera URI.
Los nombres `main` y `temp` están reservados. Las operaciones rechazadas preservan
el catálogo y sus contadores.

El módulo `hash_api.table` mapea nombres de identificadores a manejadores `Int64`.
Pliega las letras ASCII A–Z antes de cada operación del mapa y preserva
todos los demás caracteres. `find_value` y `remove` devuelven `Maybe<Int64>`,
de modo que un cero almacenado se distingue de una clave ausente. Reemplazar un
manejador deja sin cambios el conteo de inserciones. Una eliminación exitosa
incrementa una vez el conteo de eliminaciones.

**Modo de transacción.** `TxState` rastrea `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Las transiciones coinciden con la semántica clásica de SQLite:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (reserva bloqueo de escritura)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (adquiere bloqueo exclusivo)
Deferred    ──primera escritura▶ Immediate
Immediate   ──cambio de esquema▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Catálogos que fijan el comportamiento.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — API pública {#l7-public-api}

**Responsabilidad.** La fachada delgada que ve una aplicación. Mapea los errores
de L6 a `DbError` orientados al usuario, mantiene compuertas de capacidad
(`CmRead` / `CmWrite` / `CmAdmin`) y proporciona atajos ergonómicos
`execute` / `query_first_row` / `query_all` sobre el ciclo
preparar-avanzar-finalizar.

**Archivos.** `core/database/sqlite/native/l7_api/`.

| Archivo | Propósito |
|---------|-----------|
| `database.vr` | Agregado `Database`; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; la superficie de alto nivel |
| `transaction.vr` | Manejador afín `SqliteTransaction` y `TxKind`. La operación con ámbito `Database.with_transaction` y su sesión residen en `database.vr`. |
| `backup.vr` | Respaldo en línea — `BackupSession` afín, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook` y `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | `pragma_get` / `pragma_set` tipados sobre `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; envoltorios tipificados `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | E/S incremental de BLOB — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, constructores en memoria y respaldados por archivo, y reducción de capacidades |
| `hook_registry.vr` | Registro independiente de callbacks con múltiples suscriptores por evento |
| `capability.vr` | `ReadCap`, `WriteCap` y `AdminCap` |
| `mod.vr` | Reexportaciones públicas |

`hook_handle_registry_new()` crea un registro independiente. Cada registro
devuelve un manejador con ámbito en ese registro. `is_live` y `unregister` rechazan
manejadores de otro registro incluso cuando ambos emitieron el mismo número de ranura para
el mismo evento. Eliminar un suscriptor deja válidos los demás manejadores. Los callbacks
de confirmación se ejecutan en orden de registro y cualquier veto aborta la decisión combinada.

`open_memory_readonly()`, `open_memory_readwrite()` y `open_memory_admin()`
devuelven conexiones tipadas con acceso de lectura, escritura y administración,
respectivamente. Los equivalentes respaldados por archivo son `open_typed_readonly(path)`,
`open_typed_readwrite(path)` y `open_typed_admin(path)` en `l7_api`.
Un administrador puede llamar a `demote_to_write()` o
`demote_to_read()`. Un escritor puede llamar a `demote_to_read()`. Cada llamada consume
la conexión y preserva su sesión con el modo más restringido. Un préstamo compartido
`as_untyped()` expone el mismo modo a `ensure_writable()` y
`ensure_admin()`. Una conexión de lectura devuelve `NotWritable` y `NotAdmin`
desde esas guardas. Una conexión de escritura pasa la guarda de escritura y devuelve
`NotAdmin` desde la guarda administrativa.

**Frontera ascendente.** `Database`, `PreparedStatement`, `SqliteTransaction` (reexportado como `Transaction` por `core.database.sqlite`),
`BackupSession`, `PragmaValue` y `SqliteApiDbError`; los ocho protocolos de hook
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) residen en
`core.database.sqlite.native.ext.hooks`.

El catálogo `open_v2.target.parse_target(filename, uri_enabled)` clasifica
un nombre vacío como temporal y el nombre exacto `:memory:` como en memoria. Con el
manejo de URI habilitado, un prefijo `file:` en minúsculas selecciona una URI. El destino
devuelto conserva su texto UTF-8 original, incluidos escapes y parámetros de consulta.
`filename_api.filename.new_handle(path)` construye nombres de archivos auxiliares convencionales.
Los accesores `sqlite3_filename_*` en `filename_api.engine` devuelven texto en propiedad
que sigue siendo utilizable después de que el manejador sale de ámbito.
[Nombres de archivo URI de SQLite](https://www.sqlite.org/uri.html) · [Destinos de apertura](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` reconoce los tres modos de acceso de SQLite
`SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE` y
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Otras combinaciones de esos
tres bits devuelven `AmInvalid`. `open_v2.flags.is_valid` también rechaza opciones
mutuamente excluyentes de mutex o caché. Un `OpenResult.OrOpened` expone los
campos `handle` y `target`. Un `OpenResult.OrFailed` expone el código extendido
`code` y `reason`. `result_extended_code` devuelve cero en caso de éxito y
el código extendido numérico en caso de fallo. [Banderas de apertura de SQLite](https://www.sqlite.org/c3ref/open.html)

Los accesores `filename_api.engine.sqlite3_uri_boolean` y `sqlite3_uri_int64`
devuelven el valor predeterminado del invocador para una clave faltante. El accesor entero
acepta valores decimales con signo hasta ambos límites de `Int64` y palabras hexadecimales
como `0xffffffffffffffff` (−1). Los valores inválidos y con desbordamiento devuelven
el valor predeterminado. El accesor booleano reconoce `yes`, `true`, `on`, `no`,
`false` y `off` sin importar las mayúsculas/minúsculas ASCII. Cuando el texto comienza con un
dígito, el catálogo sigue su objetivo de compatibilidad con SQLite 3.45.0 y comprueba el
byte bajo de un prefijo entero no negativo que quepa en un `Int32`. Un prefijo
numérico con desbordamiento da falso. Por ejemplo, `22tail` es verdadero y `256` es falso. El
`uri_param_decode_api.decoder` independiente usa las mismas conversiones.
[Valores de parámetros URI de SQLite](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` mapea nombres de esquema a direcciones
de archivo opacas suministradas por el invocador. El registro duplicado preserva la
dirección original. La búsqueda devuelve un manejador en propiedad cuyo `file_ptr()` es cero para
un esquema desconocido o una dirección cero registrada. Eliminar un registro deja
intactos los valores de manejador devueltos previamente. El VFS controla el tiempo de vida del
objeto de archivo subyacente. [Registro de objetos de archivo](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

El catálogo `schema_version_api.engine.VersionEngine` modela la cookie de
esquema, la versión de usuario y el ID de aplicación como palabras de encabezado de 32 bits con signo.
`bump_schema_version()` cuenta un cambio de esquema escribible en `ddl_commits()`.
La cookie da la vuelta de 2147483647 a −2147483648. Un motor de solo lectura preserva
las tres palabras y devuelve `SoReadOnly` desde ambos asignadores. En modo escribible,
un entero fuera de rango pasado a `set_user_version` o `set_application_id`
almacena cero, coincidiendo con la asignación decimal de PRAGMA en SQLite.
[Encabezado de base de datos de SQLite](https://www.sqlite.org/fileformat2.html#the_database_header)

Los módulos independientes `bind_blob_v2.engine` y `bind_text_v2.engine` rastrean la
especificación registrada en cada ranura de parámetro basada en uno. En ambos motores,
`bound_size(index)` devuelve `Some(0)` para un valor enlazado de longitud cero y
`None` para una ranura vacía o fuera de rango. Para texto, una longitud registrada de
`-1` solicita terminación NUL. Reenlazar reemplaza esa ranura y
`clear(index)` limpia solo esa ranura. Un enlace rechazado incrementa
`rejection_count()` y preserva el enlace anterior.

El módulo independiente `bind_zeroblob.engine` almacena el tamaño de cada BLOB
rellenado con ceros por su índice de parámetro basado en uno. `bound_size(index)` devuelve
`Some(0)` para un BLOB vacío y `None` después de limpiar ese parámetro.
Un tamaño negativo de 32 bits con signo enlaza un BLOB vacío. Con un tamaño de 64 bits,
`bind_with_budget` comprueba el límite de longitud actual de la conexión antes de
reemplazar el enlace. Una solicitud de tamaño excesivo devuelve `SQLITE_TOOBIG`
y preserva el valor previo.

La cola independiente en `core.database.sqlite.native.unlock_notify` rastrea
qué conexiones esperan a cada bloqueador. Registre una solicitud con
`UnlockNotifyEngine.sqlite3_unlock_notify`. Devuelve cero en caso de éxito y
seis (`SQLITE_LOCKED`) si la solicitud creara un ciclo de espera. Pasar
`cancel_request(blocked)` elimina el registro de esa conexión.
`blocker_released` elimina todos los registros para ese bloqueador y devuelve
su conteo. Los registros de otros bloqueadores permanecen en cola.

En macOS, el código nativo puede devolver un `sqlite3_value_int64` incorrecto después de
establecer el subtipo y las banderas de enlace en un valor entero. Una secuencia de
consultas de nombre de esquema, nombre de archivo y solo lectura en un `DbHandle` independiente
también puede terminar el programa nativo. El intérprete devuelve la carga útil
entera y completa estas consultas de esquema.

El contador de conexión independiente en `core.database.sqlite.native.changes.counter`
registra escrituras completadas con `record_statement(direct_rows)`. Use
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)` para incluir
escrituras de disparadores y claves foráneas en el total. Una lectura
deja intacto el conteo de la última sentencia completada. Una actualización posterior que
afecte cero filas lo establece en cero. Use `sqlite3_changes64` y
`sqlite3_total_changes64` del módulo hermano `engine` para conteos por encima
del rango con signo de 32 bits. `snapshot_of` captura juntos el conteo de la sentencia, el total
y el último rowid insertado. [Conteos de sentencias de SQLite](https://www.sqlite.org/c3ref/changes.html)
y [totales de conexión](https://www.sqlite.org/c3ref/total_changes.html).

Los recolectores independientes en `core.database.sqlite.native.status` aceptan
eventos y mediciones de su invocador. `ProcessStatus.note_allocation`
toma el tamaño solicitado y el tamaño cobrado por el asignador. Liberar
esa asignación reduce tanto los bytes en uso como el conteo pendiente.
Leer y restablecer un contador de proceso devuelve su pico anterior e inicia el
siguiente intervalo en el valor actual. Los picos de solicitud de asignación y profundidad
de análisis inician su siguiente intervalo en cero. [Contadores de proceso de SQLite](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

El modelo de asignación en `core.database.sqlite.native.free_api` devuelve
manejadores opacos. `FreeEngine.sqlite3_msize` lee el tamaño solicitado de un manejador.
`FreeEngine.snapshot()` devuelve bytes pendientes, asignaciones exitosas,
liberaciones y redimensionamientos en ese orden. Un redimensionamiento que supere el límite
estricto configurado preserva el manejador original y su contabilidad.

El modelo por conexión en `core.database.sqlite.native.db_release_memory_api`
cuenta tanto las ranuras lookaside ocupadas como los bytes liberables de caché de páginas.
`DbReleaseEngine.sqlite3_db_release_memory()` drena ambos. Lea el
conteo acumulado de bytes con `released_bytes()`. Un segundo drenaje deja el
conteo sin cambios hasta que haya más memoria disponible.

El modelo de verificación `cksm_file` registra el resultado de una comprobación de página.
`CksmEngine.verification_status()` toma prestado el estado más reciente. Páselo a
`status.is_ok` o `status.corrupt_count` para comprobar el resultado. Un informe
con páginas corruptas devuelve `SQLITE_CORRUPT` (11) y registra esas páginas.

El motor independiente `deserialize` rechaza una imagen vacía o un
tamaño de página no positivo. En una imagen no vacía con un tamaño de página positivo,
la bandera de solo lectura tiene precedencia sobre la bandera de redimensionable.

La política de montón en `core.database.sqlite.native.soft_heap` rastrea los bytes
pendientes una sola vez. Un umbral suave activa un callback de recuperación. La asignación
aún puede tener éxito cuando el callback no libera nada. Un umbral estricto rechaza
una asignación que lo superaría tras la recuperación. En caso de rechazo, el uso pendiente disminuye en el número de bytes realmente recuperados.

En `memory_stats.engine`, `sqlite3_memory_highwater(&mut counter, true)` devuelve el
pico anterior y lo restablece al uso actual. Un argumento negativo para cualquiera de los
establecedores de límite de montón lee el límite actual. [Límites de montón de SQLite](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
y [estadísticas del asignador](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` rastrea un presupuesto de bytes
suministrado por el invocador. Cree un `ReleaseEngine` con `engine.new_engine()`
y establezca sus bytes disponibles con `set_reclaimable`. Un presupuesto negativo se convierte en
cero. `request.from_int` crea una solicitud y trata los valores no positivos como
cero. `sqlite3_release_memory(&request)` devuelve el
menor entre los conteos de bytes solicitados y disponibles y deduce esa cantidad
del presupuesto. `released_bytes()` informa los bytes acumulados liberados.
`call_count()` incluye las solicitudes que liberan cero bytes.

Con 50 bytes disponibles, una solicitud de cero libera cero bytes. Una solicitud
posterior de 20 bytes libera 20 bytes y deja 30 disponibles.

`DbStatus.read` devuelve un par. Los aciertos de asignación lookaside y las dos
razones de fallos aparecen en su segundo componente. Los aciertos, fallos y escrituras de caché
del paginador aparecen en su primer componente. `read_and_reset` limpia
el conteo del evento seleccionado y devuelve su valor anterior. Una lectura de memoria
continúa informando el conteo de bytes en vivo. Para los ocho selectores de eventos en
`StmtStatus`, ambos métodos devuelven un único conteo. Restablecer el conteo de ordenamiento
deja intacto el conteo de ejecuciones. [Contadores de conexión de SQLite](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
y [contadores de sentencias preparadas](https://www.sqlite.org/c3ref/stmt_status.html).

El grabador en memoria en `core.database.sqlite.native.session.recorder`
devuelve un `ChangeSet` desde `take_changeset()` e inicia un conjunto nuevo.
`entries()` toma prestados los eventos registrados en orden. Cada `Change` expone su
operación, nombre de tabla, clave primaria y valores de columna antiguos y nuevos.
`iter()` devuelve una lista de eventos en propiedad independiente.

Pase un resolutor de conflictos mutable a `session.apply.apply` para procesar un
conjunto de cambios. Los callbacks de almacenamiento y el resolutor toman prestado cada evento en
orden de registro. Un resolutor con estado puede retener el nombre de la tabla o una instantánea
en propiedad e inspeccionarlos después de que el conjunto de cambios haya salido de ámbito. El
informe cuenta los eventos aplicados, omitidos y reemplazados. Cada decisión registra
qué ocurrió con ese evento, incluida su omisión. Un aborto se detiene antes
del siguiente evento.

El productor de replicación mantiene una bandeja de salida separada para cada réplica
registrada. Confirmar una posición en cola elimina su prefijo de esa
bandeja de salida. Se rechaza una posición futura. Vaciar una réplica deja las
demás disponibles para sus propios consumidores. El consumidor registra la
posición y la época después de que el aplicador de páginas suministrado tenga éxito, de modo que una
escritura fallida pueda reintentarse. Los módulos hermanos de replicación definen
las transiciones de promoción de `ReplicationRole` (`Primary ↔ Standby`,
`Replica → Primary`, `Standby → Primary | Replica`, con `Witness` bloqueado), la
validación del saludo inicial (`protocol.validate_hello`) y el seguimiento de la
severidad del retraso por marcos y tiempo (`lag.LagTracker`).

El `patch.from_changeset` de la sesión proyecta las columnas actualizadas en celdas
de parche. Una celda que contiene `None` preserva el valor almacenado. Una celda que
contiene `Some(Register.RNull)` escribe NULL SQL. En `session.combinator`,
`invert` invierte el orden de los eventos e intercambia los valores de fila
antiguos y nuevos, mientras que `concat`, `strip_table` y `filter` componen,
podan y filtran por predicado conjuntos de cambios en memoria.

Las funciones SQL definidas por el usuario y las extensiones cog cargables
residen bajo `core.database.sqlite.native.ext`: `fn_flags` suministra
`flags_default`, `flags_pure` (deterministas + inocuos) y `flags_random` (solo
invocación directa); `scalar` define `ScalarFn` y `ClosureScalar`; `aggregate`
define `AggregateFn` con tipo asociado `type State` (`CountAll`, `SumInt`,
`MaxInt`, `Concat`); `window` define `WindowFn` sensible al marco de ventana
(`RowNumber` y la función deslizante `WSum` con soporte para `step_forward` y
`step_back`); y `loadable.LoadGate` protege los puntos de entrada de extensiones
Verum-cog detrás de un interruptor explícito de habilitación (*opt-in*).

Las funciones SQL integradas residen junto a L4/L5 bajo
`core.database.sqlite.native.builtins`: `registry` es la autoridad única de
códigos de codificación (*wire codes*) (`ScalarKind`,
`kind_code`/`kind_from_code`, `kind_from_name`, `Arity`, `AggregateKind`), y
`dispatch.eval_scalar` enruta los opcodes `ScalarFn` de la VDBE mediante
llamadas cualificadas hacia `string_fns`, `numeric_fns`, `math_fns`, `meta_fns`
y `datetime_fns` junto con `aggregate_fns`, `window_fns` y
`json_fns`/`json_path`. Los interruptores de características en tiempo de
compilación y los metadatos de versión residen en
`distribution/{version, features, manifest}` (con `ENABLE_LOAD_EXTENSION`
deshabilitado por defecto), mientras que las tablas virtuales integradas
(`vtabs/{protocol, index_info, registry, generate_series, csv, dbstat,
json_each, pragma_table, rtree}`) implementan el protocolo síncrono de cursor
sobre `Register`.

Las aplicaciones también pueden registrar mediciones en un `MetricRegistry` de
`core.database.sqlite.native.observability.registry` (usando
`MetricObsCounter`, `MetricObsGauge` y `MetricObsHistogram` con cubetas de
latencia desde `metric`). El módulo hermano `exporter` proporciona
`prometheus()` (formato de exposición de texto de Prometheus), `json_lines()`
(un objeto JSON por métrica, preservando comillas, barras invertidas,
caracteres de control y Unicode) y `otlp()` / `otlp_export` (registros
estructurados `OtlpDataPoint`). Para la correlación de tramos (*spans*),
`observability.span` proporciona `TraceCtx`, `TracingSpan` y `BufferingSink`.

### Disparadores, copia de seguridad en línea y simulación determinista {#triggers-backup-dst}

Tres subsistemas adicionales modelan políticas del ciclo de vida en tiempo de
ejecución junto a la pila principal L0–L7:

- **Disparadores (`core.database.sqlite.native.triggers`)** — `spec` modela
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) y `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) junto con los predicados
  `has_old_row` / `has_new_row`; `store.TriggerStore` indexa y elimina
  disparadores sin distinguir mayúsculas ni minúsculas por tabla; y `fire`
  aplica las reglas de consulta OLD/NEW de `RowBinding`, la semántica de
  conflictos `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` y los límites de
  profundidad de recursión (`check_fire`).
- **Copia de seguridad en línea (`core.database.sqlite.native.backup`)** —
  `state.BackupEngineHandle` rastrea las transiciones de copia de páginas
  `BpInitialised → BpStreaming → BpDone | BpFailed` con reversión mediante
  `record_reread()` cuando las escrituras concurrentes ensucian páginas ya
  copiadas; `policy` ofrece las estrategias de regulación de ritmo
  `UnlimitedThrottle`, `BoundedPagesThrottle` y `AdaptiveThrottle`; y
  `progress.ProgressTracker` emite instantáneas de rendimiento/ETA y resúmenes
  `render` de una sola línea.
- **Simulación determinista (`core.database.sqlite.native.dst`)** —
  `seed.DstSeed` (xoshiro256** con semilla SplitMix64), `op.DbOp` /
  `DstOpStream`, `fault.FaultSchedule` (puntos de fallo con búsqueda binaria y
  precedencia de `FaultPowerLoss`), `generator.DstGenerator`, `oracle.Oracle`
  de durabilidad/atomicidad (`oracle_replay`), `harness.DstHarness` (cálculo
  de corte de durabilidad y truncamiento tras fallo) y `bridge.drive`
  (`op_to_sql` y controlador de reproducción independiente del almacenamiento).
  Hasta que lleguen la inyección de fallos VFS a nivel de paginador y el
  ciclado de energía respaldado por archivos, `dst.bridge` opera en modo de
  reproducción de ejecución en lugar de verificación completa de recuperación
  tras fallos en disco.

### Vistas, estadísticas, integridad, compactación y oráculo diferencial {#maintenance-and-differential-subsystems}

Cinco subsistemas adicionales en Verum puro dan soporte a vistas de esquema,
estadísticas del planificador de consultas, mantenimiento de bases de datos y
pruebas entre motores:

- **Vistas (`core.database.sqlite.native.views`)** — `spec.ViewDef` registra
  el SQL de la vista, el ámbito temporal o de esquema y la aridad opcional de
  alias de columna; `store.ViewStore` ofrece registro por conexión con rechazo
  de duplicados (`VseDuplicateName`) o idempotencia `IF NOT EXISTS`, búsqueda,
  listado de nombres y semántica de eliminación.
- **Estadísticas del planificador (`core.database.sqlite.native.statistics`)** —
  `stat1` modela tablas de duplicados de prefijo `sqlite_stat1`
  (`Stat1Row.distinct_keys`, `is_unique_prefix`, consulta en `Stat1Table`);
  `histogram` implementa histogramas acumulados de muestras `sqlite_stat4`
  (`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`);
  `analyze.AnalyzeEngine` dirige la máquina de estados por tabla
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`;
  y `selectivity` convierte predicados `PredicateShape` en proporciones
  acotadas a `[0.0, 1.0]` mediante `combine_and`/`combine_or`.
- **Comprobación de integridad (`core.database.sqlite.native.integrity`)** —
  `error` define una taxonomía `IntegrityError` de 15 variantes agrupadas en
  cinco categorías `ErrorClass` (`EcStructural`, `EcBtree`, `EcRecord`,
  `EcForeignKey`, `EcIndex`); `mode` filtra los errores según `CheckMode`
  (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`);
  `report.IntegrityReport` contabiliza páginas visitadas, filas, tiempo
  transcurrido y recuentos por categoría; y `engine.IntegrityEngine` ejecuta la
  secuencia completa de seis fases para `CmIntegrity` o la pasada abreviada de
  páginas/árbol B para `CmQuick` y `CmCellSize`.
- **Compactación y recorte de la lista libre (`core.database.sqlite.native.vacuum`)** —
  `mode` codifica `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) y la
  autorización `mode_permits` sobre acciones `VacuumOp`;
  `incremental.IncrementalSession` drena páginas de la lista libre en orden
  LIFO de SQLite hasta una cuota acotada; `relocator.Relocator` mantiene
  correspondencias idempotentes de páginas `(src → dst)` y registros de páginas
  descartadas para reescribir punteros padre; y `engine.Engine` conduce un
  VACUUM completo a través de
  `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Oráculo diferencial (`core.database.sqlite.native.differential`)** — `case`
  y `result` definen acciones de configuración `DifferentialCase`, modos de
  rigor `CaseMode` e instantáneas de filas/efectos secundarios `RunResult`;
  `compare` empareja observaciones de Loom y de C-SQLite de referencia en
  `CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass` y `CmSideEffect`; y
  `oracle.DifferentialOracle` registra resultados `CaseReport`, rastrea
  `first_mismatch()` y formatea resúmenes de CI de una sola línea.

### Autorización, enlace de parámetros, exportación, límites, renderizado SQL y transacciones {#operational-and-wire-subsystems}

Diez subsistemas operativos gestionan el enlace de parámetros de sentencias, la
autorización en tiempo de compilación, el análisis de URI y codificaciones, la
aritmética de fecha y hora, el renderizado de EXPLAIN, las cuotas de recursos,
la expansión/normalización de SQL, el volcado/restauración y las transacciones
por esquema:

- **Autorizador (`core.database.sqlite.native.auth`)** — `action` renderiza y
  clasifica las 21 variantes de `AuthAction` (`is_dml`/`is_ddl`/`is_meta`/`is_read`);
  `decision` aplica la precedencia de SQLite `Deny > Ignore > Allow`; y `dispatch`
  proporciona `Authorizer` con los ganchos integrados `AllowAll` y `AuthReadOnly`.
- **Enlace de parámetros (`core.database.sqlite.native.bind`)** — `error` asigna
  cinco variantes de `BindError` a códigos de estado de SQLite
  (`25`/`21`/`18`/`5`); `param` modela `TypedParam` incluido el `TpZeroBlob(n)`
  diferido; `index.ParamIndex` deduplica ranuras anónimas (`?`), numeradas
  (`?N`) y con nombre (`:x`/`$x`/`@x`); y `bindset.BindSet` exige límites
  basados en 1, guardas de sentencia ocupada, topes de carga útil y la semántica
  `reset` frente a `clear` de SQLite.
- **Volcado y restauración (`core.database.sqlite.native.export`)** — `value`
  renderiza literales SQL y eleva `SqlValue` de L6 mediante `from_sql_value`;
  `schema_dump` emite DDL ordenado por dependencias
  (`TABLE → INDEX → VIEW → TRIGGER`) filtrando por defecto las tablas internas
  `sqlite_*`; `data_dump` renderiza `DfInsert`, `DfCsv` conforme a RFC-4180 y
  `DfJsonl` escapado; y `restore.RestoreEngine` separa sentencias a través de
  comillas y comentarios para una reproducción estricta o tolerante.
- **Nombres de archivo URI y codificación de texto (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` decodifica por porcentaje los URI `file:` y
  fusiona las claves reconocidas (`vfs`, `mode`, `cache`, `psow`, `nolock`,
  `immutable`) en `UriParams`; `text_encoding/{kind, bom, detect_encoding}`
  detecta BOM UTF-8/UTF-16LE/UTF-16BE y recurre a heurísticas de bytes nulos
  sin BOM.
- **Fecha/hora, EXPLAIN, cuotas, renderizado SQL y transacciones (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` ofrece
  `DatetimeInstant` en milisegundos, conversiones de día juliano, análisis
  ISO-8601 con desplazamientos horarios, 14 modificadores y `strftime`; `explain`
  formatea tablas de opcodes de la VDBE y árboles indentados de planes de
  consulta; `limits.LimitTracker` aplica siete topes de `LimitDimension` bajo
  las políticas `Permissive`/`SoftWarn`/`Strict` con un `BreachJournal`;
  `sql_render` implementa el renderizado de literales, la expansión de
  marcadores de posición y la normalización para caché de planes; y
  `txn.TxnEngine` rastrea los estados `TxNone`/`TxRead`/`TxWrite` por esquema y
  el indicador `autocommit` de nivel superior.

### Concurrencia, bloqueo, registro, perfilado, tablas sombra y estado {#concurrency-logging-and-introspection-subsystems}

Otros nueve subsistemas de tiempo de ejecución modelan el acceso a filas, los
protocolos de diario y bloqueo, las primitivas de concurrencia, los catálogos
sombra y la telemetría:

- **Acceso a columnas, completitud SQL y registro (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}` modela `ColumnSpecList`, las cinco clases
  de almacenamiento de SQLite, coerciones de mejor esfuerzo
  `to_int64`/`to_double`/`to_text`/`to_blob` y `ResultRow`;
  `complete/{state, scanner, engine}` implementa `sqlite3_complete_bytes` a
  través de comillas, comentarios y anidamiento de `CREATE TRIGGER ... BEGIN ... END;`;
  y `log/{level, record, sink, engine}` enruta avisos, advertencias y errores
  de `sqlite3_log` a través de búferes circulares acotados filtrados por umbral.
- **Modos de diario y protocolo de archivos de bloqueo por rango de bytes (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}` clasifica los seis modos de
  diario de SQLite (`delete`, `truncate`, `persist`, `memory`, `wal`, `off`) y
  deriva pasos de `TransitionPlan` con bloqueo exclusivo para entrar y salir de
  WAL; `lockfile/{region, state, transition}` define los desplazamientos de
  bloqueo por rango de bytes a 1 GiB de SQLite (`PENDING_BYTE`,
  `RESERVED_BYTE`, `SHARED_FIRST`), el retículo de rangos de bloqueo de cinco
  estados y los planes válidos de transición por rango de bytes del VFS.
- **Control de concurrencia (`core.database.sqlite.native.concurrency`)** —
  `busy` implementa `BusyPolicy` (`NoRetry`, `ConstantRetry`,
  `ExponentialRetry`); `deadlock.WaitForGraph` detecta ciclos de espera de
  forma iterativa para ejecuciones de DST; `pool.DbConnectionPool` gestiona
  préstamos LIFO con contadores de secuencia ABA; `snapshot.SnapshotTable`
  rastrea marcas de agua de WAL y compatibilidad de cookie de esquema; y
  `thread_safety` etiqueta las conexiones como `SingleThread`, `MultiThread` o
  `Serialized`.
- **Perfilador, catálogos sombra y contadores de estado (`profiler`, `shadow_tables`, `status`)** —
  `profiler/{nodestat, opstat, session, report}` registra latencias por nodo
  del plan y por opcode para informes `EXPLAIN ANALYZE`;
  `shadow_tables/{autoindex, master, sequence, temp}` refleja `sqlite_master`,
  `sqlite_temp_master`, `sqlite_sequence` y la generación de
  `sqlite_autoindex_<table>_<n>`; y `status/{kind, counter, database, process, stmt}`
  implementa las API de estado de marca máxima (*high-water*) de SQLite a nivel
  de proceso, por conexión y por sentencia.

### Configuración, indexación espacial, E/S incremental, recuperación e índice WAL {#spatial-blob-recovery-and-config-subsystems}

Nueve subsistemas adicionales modelan tablas virtuales de introspección,
indexación espacial, compuertas de configuración, E/S incremental de BLOB,
carga de extensiones, recuperación masiva y contabilidad del índice WAL en
memoria compartida:

- **Introspección de esquema y auxiliares de tablas virtuales (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` modela
  tasas de llenado y sobrecarga por página (`DbStatTable`), `pragma_table_info`,
  `pragma_index_list`/`pragma_index_info`, grupos compuestos de clave foránea
  `pragma_foreign_key_list` y cursores de flujo `generate_series` con estimación
  de recuento de filas; `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}`
  proporciona `DistinctHint`, iteradores `sqlite3_vtab_in_first`/`_in_next`,
  `NoChangeSignal`, `OnConflictAction` y declaraciones escalares exactas/variádicas
  de `OverloadRegistry`.
- **Geometría R-tree independiente y configuración del motor (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` ofrece predicados `BoundingBox`
  N-dimensionales, MBB de cobertura de `RNode` hoja/interior, `quadratic_split`
  de Guttman, inserción/búsqueda/eliminación en `RTree` en memoria y consultas
  de rango `QmIntersect`/`QmCovers`/`QmContainedIn`;
  `config/{global_op, db_op, value, engine}` codifica opcodes `SQLITE_CONFIG_*`
  y `SQLITE_DBCONFIG_*`, coerciones tipadas `ConfigValue` y compuertas de fase
  de `ConfigEngine` (preinicialización / ejecución / apagado).
- **BLOBs incrementales y carga de extensiones (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` gestiona manejadores `ro`/`rw`,
  comprobaciones de límites `(offset, length)`, `reopen` y mapeo de errores de
  SQLite; `load_extension/{entry_point, policy, request, engine}` deriva los
  símbolos predeterminados `sqlite3_<stem>_init`, separa los interruptores
  `LoadExtPolicy` a nivel C y SQL, rastrea `AutoExtensionRegistry` y filtra
  solicitudes mediante `LoadEngine`.
- **RBU, recuperación de bases de datos y estado del índice WAL (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` rastrea las fases de Resumable Bulk
  Update (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) y los contadores
  monótonos `BpProgress`; `recover/{config, stats, outcome, handle}` modela las
  opciones `SQLITE_RECOVER_*`, `RecoveryStats` y manejadores de recuperación
  por URI/callback SQL; y `wal_index/{header, hash, reader, state}` implementa
  la serialización de doble copia de 48 bytes de `WalIndexHeader`, tablas
  página-a-marco `HashGroup` de 8192 ranuras, marcas bajas de punto de control
  `ReaderMarks` de cinco ranuras y búsqueda inversa multigrupo en `WalIndexState`.

### Ciclo de vida de la API C, catálogos de errores/resultados, marcos de ventana y fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Once subsistemas adicionales fijan las reglas del ciclo de vida de la API C de
SQLite, los catálogos de formato binario (*wire*), la semántica de marcos de
ventana y los bancos de pruebas de *fuzzing*:

- **Errores, cambios de filas y ciclo de vida busy/close (`errors`, `changes`,
  `busy_timeout`, `close_api`)** — `errors/{code, message, engine}` modela los
  códigos de error primarios y extendidos de 32 bits de SQLite, los
  desplazamientos en bytes de análisis, el errno del sistema y los auxiliares
  `sqlite3_err*`; `changes/{counter, engine, snapshot}` rastrea mutaciones de
  filas directas/auxiliares, contadores de cambios de 32/64 bits y deltas
  `ChangeSnapshot`; `busy_timeout/{handler, timeout, engine}` implementa el
  esquema de reintentos progresivos de SQLite y el reemplazo de manejador de
  ocupación de ranura única; y `close_api/{mode, state, engine}` modela
  `sqlite3_close` (`SQLITE_BUSY`) frente al drenado en estado zombi de
  `sqlite3_close_v2` hasta `CsClosed`.
- **Imágenes en memoria y estadísticas del montón (`deserialize`,
  `memory_stats`)** — `deserialize/{flags, image, engine}` gestiona conjuntos de
  bits `SQLITE_DESERIALIZE_*`, paginación `DbImage` con numeración desde 1,
  `SerializeEngine` con relleno de ceros y precedencia de solo lectura en
  `DeserializeEngine`; `memory_stats/{counter, engine, release}` expone límites
  blandos y duros del montón, semántica de reinicio de `sqlite3_memory_highwater`
  y cuotas de liberación `RelaxationAttempt`.
- **Catálogos de opcodes/resultados VDBE y marcos de ventana (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** — `opcode_catalog/{metadata, operand_shape, effects, error_codes}`
  congela códigos wire, disposiciones de ranuras, efectos de pureza/DML/elevación
  de bucles y mapeos `OpcodeDbError`; `result_codes/{changeset, checkpoint, function, vtab}`
  reúne constantes de la API C para conflictos, puntos de control, indicadores de
  función y restricciones de tablas virtuales; y `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  valida marcos `ROWS`/`RANGE`/`GROUPS`, límites y cláusulas `EXCLUDE`.
- **Banco de pruebas de fuzzing y vectores de prueba canónicos (`fuzz`,
  `test_vectors`)** — `fuzz/{mutation, corpus, crash, grammar, format, wal}`
  proporciona mutadores deterministas de gramática SQL, bytes de formato de
  archivo y marcos WAL sobre `DstSeed`, junto con un `Corpus` con envejecimiento
  y un `CrashBucket` con deduplicación por firma; `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}`
  suministra vectores de prueba canónicos de formato binario (*wire*) para
  varints, registros, sumas de comprobación WAL y celdas de árbol B.

### Copia de seguridad de la API C, flujo de sesiones, extensiones, CTE y control VFS {#capi-session-extensions-and-vfs-control-subsystems}

Doce subsistemas adicionales de la API C modelan el mantenimiento incremental,
el enlace de punteros tipados, la iteración de conjuntos de cambios
(*changesets*), el registro de funciones de usuario y colaciones, las CTE, la
ejecución con callbacks y el control de archivos del VFS:

- **APIs C de mantenimiento y puntos de control WAL (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  calcula proporciones de páginas libres e invoca políticas de recuperación;
  `backup_api/{handle, outcome, request}` modela presupuestos de páginas de
  `sqlite3_backup_step`, porcentajes de progreso y valores `BackupOutcome`
  reintentables o terminales; y `checkpoint_api/{autoconfig, progress, request}`
  rastrea los umbrales de `sqlite3_wal_autocheckpoint` y los marcos restantes
  de relleno WAL.
- **Enlace de punteros tipados y flujo de sesiones (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  aplica el aislamiento filtrado por etiqueta con numeración desde 1 para
  `sqlite3_bind_pointer` / `sqlite3_value_pointer`;
  `changegroup/{group, ingest, outcome}` rastrea entradas y resultados de
  fusión de conjuntos de cambios asociados al esquema; y
  `changeset_iter/{op, iter_state, apply}` modela tablas de columnas
  `INSERT`/`UPDATE`/`DELETE`, estados de iterador `SQLITE_ROW`/`SQLITE_DONE`,
  `FilterVerdict` y `ApplyFlags`.
- **Funciones de usuario, colaciones y contexto de ejecución (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  gestiona ranuras `AuxRegistry` por argumento, valores `FnResult` y el
  dimensionado de un solo uso de `sqlite3_aggregate_context`;
  `create_collation/{spec, needed, outcome}` valida la codificación y los
  ganchos `sqlite3_collation_needed`; y `create_function/{kind, spec, outcome}`
  clasifica callbacks escalares/agregados/de ventana y comprueba los límites
  de `n_arg` (`-1..=127`).
- **CTE, `sqlite3_exec` y control de archivos VFS (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}` rastrea
  las sugerencias `MATERIALIZED` / `NOT MATERIALIZED`, la aridad explícita de
  columnas y la detección de CTE duplicadas; `exec/{callback, row, engine}`
  modela `CallbackDecision`, columnas tipadas `ExecRow` y `ExecOutcome`; y
  `file_control/{opcode, request, result}` mapea códigos `SQLITE_FCNTL_*`,
  capacidad de escritura y cascada de `SQLITE_NOTFOUND` en la cadena VFS.

### Subsistemas de ciclo de vida de la API C, FTS5, planificación de consultas, aritmética e integridad {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Diecisiete subsistemas adicionales en Verum puro cubren los nombres de archivo
y el ciclo de vida de la API C, las comprobaciones de almacenamiento de lista
libre y diario activo, las superficies de extensión y clasificación FTS5, los
modelos de planificador/índices/DDL SQL, además del desbordamiento de enteros
comprobado y el recorrido de integridad:

- **Nombres de archivo, ciclo de vida de sentencias/asignador e inicialización
  del tiempo de ejecución (`filename_api`, `finalize`, `free_api`,
  `get_table_api`, `initialize`)** — `filename_api/{filename, uri, engine}`
  deriva archivos auxiliares `-journal`/`-wal`/`-mj` e implementa
  `sqlite3_uri_{parameter,boolean,int64,key}`; `finalize/{action, outcome}`
  modela `finalize`/`reset`/`clear_bindings` y la consolidación de errores
  persistentes del último paso; `free_api/{ptr, engine}` ofrece seguimiento de
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` con preservación del
  manejador ante OOM; `get_table_api/{matrix, engine}` construye tablas
  `ResultMatrix` de `(nRow + 1) * nColumn`; e `initialize/{phase, engine}`
  dirige la puesta en marcha idempotente de subsistemas en
  `sqlite3_initialize`.
- **Registro de tablas virtuales FTS5 y clasificación BM25 (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` codifica el control de
  versión `iVersion` de `Fts5Api` (`>= 3` para tokenizadores v2) y registros de
  tokenizadores y funciones auxiliares con comprobación de duplicados;
  `fts5_ranking_api/{params, score}` modela `Bm25Params` (`k1=1.2`, `b=0.75`),
  `idf_rank` monótono, `term_score` normalizado por longitud y la polaridad
  invertida de `bm25()` en SQLite.
- **Planificación de consultas, uniones, DDL y metadatos de índices
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` selecciona
  `JsLeftThenRightFillup` para `FULL OUTER JOIN` y fija las barreras de
  reordenamiento de uniones externas y `CROSS`;
  `generated_col_api/{storage, spec}` separa las columnas generadas `VIRTUAL`
  de las `STORED` que consumen disco; `having_clause_api/{reference, rule}`
  aplica la legalidad de `GROUP BY` y de los agregados;
  `identifier_quote_api/{style, classify}` clasifica los delimitadores de
  identificadores SQL-92, MSSQL y MySQL; e
  `index_key_sort_api/{nulls_policy, key_column}` junto con
  `index_variants/{kind, descriptor, estimator}` modelan la resolución de
  `NULLS FIRST`/`LAST`, la cobertura de columnas de índice y los ajustes de
  costo por tipo de índice.
- **Geometría de la lista libre, detección de diario activo, aritmética de
  desbordamiento y recorrido de integridad (`freelist_api`,
  `hot_journal_detector`, `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` calcula la capacidad troncal con encabezado de 8
  bytes y ranuras de hoja de 4 bytes; `hot_journal_detector/{signal, verdict}`
  clasifica cinco estados del diario antes de leer o reproducir;
  `integer_overflow_api/{policy, arithmetic}` combina los valores
  predeterminados `OpPromoteReal`/`OpWrap`/`OpError` con sondeos exactos de
  desbordamiento `Int64`, incluido `INT64_MIN`; e
  `integrity_walker_api/{finding, walker}` clasifica hallazgos estructurales y
  lógicos y formatea los conteos de informe de `PRAGMA integrity_check`.

### Subsistemas de interrupciones, vtables de E/S, JSON1/JSONB, palabras clave, límites y asignadores {#interrupt-json-keyword-and-allocator-subsystems}

Dieciocho subsistemas adicionales en Verum puro cubren la cancelación
cooperativa, los cursores de sentencias y las vtables de E/S del VFS, la
superficie de especificación JSON1/JSONB, los metadatos de palabras clave y de
esquema de SQLite, los límites en tiempo de ejecución, los registros de
funciones matemáticas y los ganchos de asignador personalizado / inyección de
fallos:

- **Cancelación, vtables de E/S, iteración de sentencias y encabezados de
  diario (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` dirige el ciclo de vida
  de cancelación `ItArmed` → `ItFiring` → `ItServed` y la cadencia de ticks de
  VDBE; `interrupt_deadline/{deadline, engine}` añade plazos límite en
  nanosegundos de disparo único; `io_methods/{method_set, version}` valida las
  capacidades WAL y mmap v1/v2/v3 de `sqlite3_io_methods`;
  `iter/{outcome, cursor, collect}` envuelve los resultados
  `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` en bucles seguros ante estados terminales
  `StmtCursor` y `collect_all`; y `journal_header_api/{constants, header}`
  valida la firma mágica de 28 bytes del diario de reversión, tamaños de
  página/sector como potencias de dos y longitudes previas a la sincronización
  `0xFFFFFFFF`.
- **Superficie de especificación JSON1 y JSONB (`json1_fn_taxonomy`,
  `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` cataloga las 16 funciones JSON1 y los
  límites de aridad; `json_each_api/{mode, row_shape}` modela las salidas de 8
  columnas de `json_each`/`json_tree`; `json_path_api/{segment, path}` aplica
  la buena formación con raíz exclusiva `$` y las reglas entre rutas concretas
  y con comodines; `json_subtype/{tag, dispatch}` gestiona la propagación del
  subtipo `'J'` (`0x4A`); y `jsonb_binary_format/{element, header}` codifica y
  decodifica los 13 nibbles de elementos JSONB y encabezados de longitud en
  línea de 1 byte o extendidos de 1/2/4/8 bytes.
- **Palabras clave, metadatos de esquema y registro matemático (`keyword_api`,
  `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** —
  `keyword_api/{table, engine}` expone `sqlite3_keyword_{count,name,check}`
  sobre la lista canónica de palabras clave de SQLite;
  `keyword_conflict_table/{class_, entry}` clasifica las palabras clave
  totalmente reservadas, reservadas por contexto y de respaldo según su
  posición gramatical; `master_btree_meta/{meta, row}` mapea los índices
  `MetaSlot` del encabezado (`0..7`, `15`) y las filas de `sqlite_schema` /
  autoíndices internos; y `math_fn_package/{kind, registry}` registra las 30
  funciones matemáticas integradas de SQLite en 7 grupos.
- **Límites, lookaside, vtables de memoria personalizadas e inyección de fallos
  de malloc (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` aplica los 12
  límites máximos `SQLITE_LIMIT_*` con la semántica de consulta/reducción/acotación
  de `sqlite3_limit`; `lookaside_allocator_api/{config, stats}` modela ranuras
  lookaside de 120 KB, tasas de aciertos y agotamiento;
  `mem_methods/{vtable, stats, engine}` comprueba la viabilidad de
  `sqlite3_mem_methods` y `default_roundup` de 8 bytes; y
  `malloc_fault_injection/{schedule, engine}` ejecuta planificaciones
  deterministas ENOMEM `FsAfterNth`/`FsEveryNth`/`FsAlways`.

### Subsistemas de VFS/mmap, mutex, paginador/pcache, sugerencias del planificador y prepare {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Dieciocho subsistemas adicionales en Verum puro cubren políticas de VFS en
memoria y mmap, abstracción del SO y mutex, máquinas de estados del paginador
y pcache, barreras del planificador SQL y optimizaciones de prefijo,
inventarios de PRAGMA y configuración de conexiones `sqlite3_prepare` /
`open_v2`:

- **Políticas de memoria/mmap del VFS, inicialización del SO y `open_v2`
  (`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** —
  `memdb_vfs_api/{policy, uri}` registra los límites de tamaño máximo e
  inmutabilidad de memdb y las URI `:memory:` / `file:/memdb`;
  `mmap_region_api/{policy, region}` aplica los techos `SQLITE_MAX_MMAP_SIZE`
  y la contención/solapamiento de regiones; `os_init_api/{phase, engine}`
  dirige `sqlite3_os_init` / `sqlite3_os_end`; y `open_v2/{flags, target, result}`
  valida los indicadores `SQLITE_OPEN_*`, resuelve tipos de destino y envuelve
  los resultados.
- **Abstracción de mutex y registros de sentencias (`mutex`,
  `mutex_assertions`, `next_stmt`, `prepare`, `pragma_op_list`)** —
  `mutex/{kind, state, methods}` implementa los 11 códigos `MutexClass` de
  SQLite, el estado de propiedad rápida/recursiva y
  `NoopMethods`/`TrackingMethods`; `mutex_assertions/{mode, engine}` modela
  las aserciones de depuración `sqlite3_mutex_held`/`notheld` frente a
  operaciones nulas en lanzamiento; `next_stmt/{stmt_list, engine}` recorre
  las sentencias activas de la conexión; `prepare/{flags, request, result}`
  captura los indicadores y resultados de `sqlite3_prepare[_v2|_v3]`; y
  `pragma_op_list/{category, names}` indexa la taxonomía canónica de PRAGMA de
  SQLite.
- **Máquina de estados del paginador, páginas de desbordamiento y pila
  completa de pcache (`pager_state_machine`, `overflow_page_api`,
  `page_struct`, `pcache_api`, `pcache_dirty_list`, `pcache_methods`)** —
  `pager_state_machine/{state, transition}` verifica las invariantes de
  bloqueo y escritura en los 7 estados del paginador;
  `overflow_page_api/{layout, chain}` calcula divisiones de carga útil en
  línea frente a desbordamiento y longitudes de cadena;
  `page_struct/{extra, page}` modela la alineación `PCACHE_HDRSZ`;
  `pcache_api/{page_slot, cache, engine}` implementa fijación LRU, seguimiento
  de páginas sucias y truncamiento; `pcache_dirty_list/{state, list}` gestiona
  la expulsión MRU/LRU de páginas sucias; y `pcache_methods/{flags, vtable, engine}`
  controla las demandas de asignación de `sqlite3_pcache_methods2`.
- **Barreras de orden de unión, índices parciales y optimización de prefijos
  LIKE/GLOB (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` combina barreras de unión estrictas y
  de preferencia en un retículo de mapa de bits;
  `partial_index_api/{spec, applicability}` clasifica la implicación de
  índices parciales (`usable`/`unusable`/`inconclusive`); y
  `prefix_like_opt/{pattern, range}` extrae prefijos sin comodines y calcula
  los límites semiabiertos `[lo, hi)` de recorrido del planificador.

### Subsistemas de preupdate, formato/PRNG, reglas del planificador, result/RETURNING, R-tree y puntos de guardado {#preupdate-planner-result-returning-and-savepoint-subsystems}

Dieciocho subsistemas adicionales en Verum puro cubren ganchos (*hooks*)
preupdate, `printf`/PRNG/aleatoriedad de SQLite, callbacks de progreso de la VM,
transformaciones de subconsultas en el planificador, rebasado de sesiones, CTE
recursivas, liberación de memoria, API de resultados de funciones y `RETURNING`,
valores de fila y rowid, metadatos de geometría/índice R-tree y pilas de puntos
de guardado (*savepoints*):

- **Ganchos preupdate, callbacks de progreso, liberación global de memoria y
  rebasado (`preupdate_api`, `progress`, `release_memory_global`, `rebaser`)** —
  `preupdate_api/{context, value_view}` modela contextos preupdate de
  rowid/columnas para `INSERT`/`DELETE`/`UPDATE` y guardas de acceso a vistas de
  valores `old`/`new`; `progress/{handler, tick, engine}` dispara callbacks
  periódicos de progreso por opcode de la VM y decisiones de interrupción;
  `release_memory_global/{request, engine}` gestiona la contabilidad del grupo
  recuperable de `sqlite3_release_memory`; y `rebaser/{config, handle, outcome}`
  administra la configuración, manejadores y resultados del rebasado de
  conflictos de sesión.
- **`printf` de SQLite, PRNG ARC4 y API de aleatoriedad (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` procesa los
  especificadores de conversión de SQLite (`%q`/`%Q`/`%w`/`%z`) con
  constructores acotados y contabilidad; `prng/{seed, arc4, engine}` ofrece
  extracciones deterministas de flujo de clave ARC4 y `reset_prng`; y
  `randomness_api/{request, engine}` registra las transiciones de operación
  nula, resembrado y relleno de `sqlite3_randomness`.
- **Transformaciones de subconsultas del planificador y colas de CTE recursivas
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}`
  controla el empuje hacia abajo (*pushdown*) de `WHERE` a través de barreras
  `LIMIT`, funciones de ventana o `DISTINCT`;
  `query_flattening_rule/{rule, context}` evalúa las 21 condiciones de
  aplanamiento de subconsultas de SQLite;
  `query_invariant_hoist/{dependency, plan}` separa expresiones invariantes de
  bucle de las volátiles para su elevación (*hoisting*); y
  `recursive_cte_queue/{mode, queue}` rastrea colas de trabajo BFS/DFS y su
  profundidad máxima.
- **Resultados de funciones, `RETURNING`, valores de fila y rowid (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` gestiona cargas útiles de
  `sqlite3_result_*`, subtipos y sobrescrituras que limpian errores;
  `returning_clause_api/{spec, row, engine}` expande proyecciones `RETURNING`
  (`*`/columna/rowid/expresión) y valida la aridad de las filas emitidas;
  `row_value_api/{shape, compare}` implementa comprobaciones de aridad de
  tuplas, comparaciones seguras ante nulos y lógica trivaluada `Tri`; y
  `rowid_api/{kind, policy}` clasifica tablas clásicas, `INTEGER PRIMARY KEY`,
  `AUTOINCREMENT` y `WITHOUT ROWID`, junto con sus esquemas de asignación.
- **Metadatos de geometría/índice R-tree y pilas de puntos de guardado
  (`rtree_geom`, `rtree_index_info`, `savepoint_ops_api`)** —
  `rtree_geom/{verdict, registration}` codifica la poda de subárboles
  `outside`/`partial`/`inside` y registros de callbacks de geometría
  deduplicados por `(name, kind)`; `rtree_index_info/{bbox, node}` calcula la
  intersección y extensión de cajas delimitadoras N-dimensionales y los umbrales
  de abanico de páginas; y `savepoint_ops_api/{op, stack}` aplica el
  desenrollado de `BEGIN`, `ROLLBACK TO` y `RELEASE` en pilas anidadas de puntos
  de guardado.

### Subsistemas de scanstatus, esquema/sesión, apagado, instantáneas, ordenador/heap y sentencias {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Dieciocho subsistemas adicionales en Verum puro cubren el perfilado con
`scanstatus_v2`, la migración de esquemas y los contadores de versión de
cabecera, la asociación de sesiones y la nomenclatura de tablas virtuales sombra,
el apagado ordenado del motor y el acotado de espera (*sleep clamping*), las
instantáneas WAL y los niveles de aislamiento, la presión de límite blando de
*heap* y la ordenación externa, los archivos SQLAR, la introspección de
agregados/sentencias, el mapeo de parámetros, la coincidencia de cadenas y los
registros de subdiario:

- **Perfilado scanstatus, migraciones de esquema y contadores de versión de
  cabecera (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}` modela los campos `SQLITE_SCANSTAT_*`,
  las solicitudes complejas de lectura, las comprobaciones de forma de valores y
  el reinicio de contadores; `schema_migration_state/{phase, session}` rastrea
  reconstrucciones de esquema en 7 fases, fases de bloqueo de escritura y el
  progreso por filas e índices; y `schema_version_api/{counters, engine}`
  gestiona `schema_version`, `user_version`, los números mágicos de
  `application_id` y las guardas de solo lectura/escritura.
- **Manejadores de sesión, reglas de asociación y metadatos sombra de tablas
  virtuales (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` controla la asociación de tablas, 12
  operaciones de la API de sesiones y resultados normalizados;
  `session_attach_api/{mode, session}` aplica la asociación explícita, total o
  filtrada y omite tablas virtuales y tablas WITHOUT ROWID; y
  `shadow_vtab_meta_api/{fts5_family, rtree_family}` enumera los sufijos y las
  reglas de creación de tablas sombra de FTS5 y R-tree.
- **Apagado ordenado, acotado de espera y APIs de instantáneas/aislamiento WAL
  (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` detiene los 5 subsistemas en orden
  inverso al de inicialización mediante micropasos de drenado y cierre;
  `sleep_api/{request, engine}` gestiona solicitudes nulas y el acotado al
  límite mínimo de granularidad; `snapshot_api/{handle, op, result}` ordena
  marcas de agua WAL y normaliza operaciones `sqlite3_snapshot_*`; y
  `snapshot_isolation_api/{handle, level}` clasifica las anomalías de lectura y
  la identidad de instantáneas para `READ COMMITTED`, `REPEATABLE READ` y
  `SERIALIZABLE`.
- **Presión de límite blando de *heap*, ordenación externa PMA, archivos SQLAR y
  subdiarios (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` rastrea el consumo máximo, los callbacks
  de presión y la admisión con recuperación o límite estricto;
  `sorter_api/{state, pma, engine}` gestiona corridas PMA con volcado automático
  y drenado de fusión; `sqlar_api/{compress, entry}` decide los umbrales de
  compresión y las razones de archivo/directorio; y
  `subjournal_api/{mark, record}` calcula recuentos de reversión de puntos de
  guardado, marcas de truncado y desplazamientos en disco de registros del
  subdiario.
- **Callbacks de agregados, introspección de sentencias, ranuras de parámetros y
  coincidencia de cadenas (`stmt_aggregate_api`, `stmt_introspect`,
  `stmt_param_mapping`, `strcmp_api`)** —
  `stmt_aggregate_api/{callback, lifecycle}` rastrea callbacks
  `xStep`/`xFinal`/`xValue`/`xInverse` de agregados simples frente a de ventana
  y filas activas de la ventana; `stmt_introspect/{counter, flags, sql_view}`
  expone contadores `SQLITE_STMTSTATUS_*`, indicadores
  `busy`/`readonly`/`explain` y vistas SQL original, expandida y normalizada;
  `stmt_param_mapping/{form, mapping}` asigna marcadores
  `?`/`?NNN`/`:name`/`@name`/`$name` a ranuras basadas en 1; y
  `strcmp_api/{compare, glob, like}` proporciona coincidencia iterativa
  `stricmp`/`strnicmp`, `strglob` y `strlike` con escape.

### Subsistemas de subprogramas, entornos de pruebas, trazado, disparadores, 2PC y unlock-notify {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Dieciocho subsistemas adicionales en Verum puro cubren subprogramas VDBE,
reflexión de tablas, ranuras de directorios temporales y de datos, opcodes de
control de pruebas (*test-control*), entornos unificados de pruebas, reglas de
degradación del modo seguro para hilos (*threadsafe*), tokenización SQL/FTS5,
callbacks de trazado v1/v2, especificaciones de disparadores, confirmación en
dos fases (2PC), operaciones de reversión de transacciones, restricciones de
unicidad y clave foránea, estilos de bloqueo Unix VFS, detección de
interbloqueos *unlock-notify* y validación de `UPDATE ... FROM`:

- **Subprogramas VDBE, reflexión de tablas, rutas temporales y seguridad entre
  hilos (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` rastrea subprogramas de
  disparadores/CTE, detección acotada de ciclos con `RecursionGuard` e
  invalidación ante `DROP TABLE`; `table_metadata/{column_info, query}`
  comprueba la consistencia de autoincremento y deriva afinidades de tipos de
  SQLite; `temp_path/{slot, engine}` aplica congelaciones posteriores a
  `sqlite3_initialize` sobre las ranuras de directorios temporales/de datos; y
  `threadsafe/{mode, engine}` aplica el modelo de hilos de SQLite de solo
  degradación.
- **Opcodes de control de pruebas, entornos unificados de pruebas y
  tokenizadores (`test_control`, `testing`, `token_kind_api`,
  `tokenizer_interface_api`)** — `test_control/{opcode, engine}` clasifica 29
  opcodes `SQLITE_TESTCTRL_*` según su seguridad en producción;
  `testing/{coverage, differential, dst, fuzz, test_vectors}` integra cuotas de
  cobertura por fase, comparadores diferenciales de conjuntos de filas/errores,
  relojes/planificadores/registros deterministas, *fuzzers* `PropertyMutator` y
  vectores de bytes; `token_kind_api/{kind, properties}` categoriza 13 clases
  de tokens del analizador léxico SQL y rangos de bytes; y
  `tokenizer_interface_api/{method, token}` modela los modos de `xTokenize` de
  FTS5 y flujos de tokens colocados.
- **Superficies de trazado v1/v2 (`trace`, `trace_v1_legacy`,
  `trace_v2_api`)** — `trace/{event, payload, handler}` compone conjuntos de
  bits `TraceMask`, cargas útiles tipadas de sentencia/perfil/fila/cierre y
  observadores `TraceHandler`; `trace_v1_legacy/{kind, engine}` conserva los
  ganchos obsoletos `sqlite3_trace` / `sqlite3_profile`; y
  `trace_v2_api/{mask, callback, engine}` rastrea las transiciones de
  habilitación/deshabilitación de `sqlite3_trace_v2` y los contadores de
  eventos entregados frente a descartados.
- **Disparadores, 2PC, operaciones de reversión y restricciones de unicidad/FK
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  modela las restricciones `BEFORE`/`AFTER`/`INSTEAD OF` entre vistas y tablas
  y la visibilidad de `OLD`/`NEW`; `two_phase_commit_api/{phase, coordinator}`
  dirige las fases de confirmación con diario maestro/subdiarios en múltiples
  BD y de recuperación tras fallos; `txn_rollback_ops/{mode, op, outcome}`
  codifica el bloqueo `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` y los resultados de
  transacciones; y `unique_constraint_api/{kind, fk_action, constraint}`
  captura la semántica de `PRIMARY KEY`/`UNIQUE`, cinco acciones referenciales
  y las comprobaciones de aridad de claves foráneas compuestas.
- **Estilos de bloqueo Unix VFS, comprobaciones de interbloqueo unlock-notify y
  `UPDATE ... FROM` (`unix_vfs_lock_style`, `unlock_notify`,
  `update_from_api`)** — `unix_vfs_lock_style/{style, decision}` resuelve el
  bloqueo `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` a partir de las capacidades
  del sistema de archivos y las anulaciones `unix-none`;
  `unlock_notify/{request, engine}` rastrea grafos de espera, rechaza ciclos
  propios/transitivos con `SQLITE_LOCKED` (`6`) y libera los procesos en espera
  al soltarse el bloqueador; y `update_from_api/{source, spec}` comprueba los
  tipos de origen y rechaza actualizaciones del objetivo con auto-unión.

### Subsistemas de upsert, modelos de valores/VDBE, invariantes, VFS/vtab, WAL2/puntos de control y WHERE/ventanas {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Veintitrés subsistemas adicionales en Verum puro completan la superficie del
catálogo `u..z` abarcando UPSERT, UTF-16, VACUUM INTO, modelos de
`sqlite3_value` y registros, invariantes estructurales puros, APIs de
versión/VFS/SHM, metadatos de vistas y tablas virtuales, planificación de
WAL2/marcos WAL/puntos de control, modelado de costos WHERE, rutas Win32 VFS,
particiones de ventana y marcos argv de `xFilter`:

- **UPSERT, UTF-16, `VACUUM INTO` y modelos de `sqlite3_value` / registros VDBE
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  modela objetivos y acciones de `ON CONFLICT`; `utf16_codec/{byte_order, codec}`
  codifica/decodifica unidades `u16` en LE/BE e intercambia pares;
  `vacuum_into_api/{mode, spec}` separa las reconstrucciones exclusivas en el
  lugar de `VACUUM INTO` concurrente; `value_api/{datatype, value, engine}` y
  `value_dup_api/{handle, registry}` exponen los accesores `sqlite3_value_*` y
  duplicación segura frente a doble liberación; y
  `vdbe_register_model/{kind, flags, cell}` hace cumplir la exclusión mutua de
  los bits de propiedad de búfer `MEM_*`.
- **Invariantes estructurales y registros de versión/VFS/SHM (`verify`,
  `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  fija los invariantes de ordenación/ocupación de árboles B, validez de
  cabeceras de archivo, cotas de uniones/agregados, retículos de etiquetas VDBE
  y recuperación WAL; `version_api/{identity, compile_option, engine}` sirve
  `sqlite3_libversion` y opciones de compilación `SQLITE_*` sin distinción de
  mayúsculas; `vfs_api/{entry, registry}` gestiona el registro de VFS y la
  promoción del VFS predeterminado; `vfs_xshm_methods/{method, lock_op}` valida
  rangos de bloqueo `SQLITE_SHM_*` de 8 ranuras; y `win32_vfs_paths/{kind, prefix}`
  gestiona el prefijado de rutas largas en Win32 (`\\?\` / `\\?\UNC\`) por
  encima de `MAX_PATH`.
- **Variantes de vistas y metadatos/despacho de tablas virtuales
  (`view_variants_api`, `virtual_column_api`, `vtab_collation`, `vtab_in`,
  `vtab_module`, `xfilter_argv_api`)** — `view_variants_api/{scope, spec}`
  rastrea los ámbitos de vista `main`/`temp`/adjuntos;
  `virtual_column_api/{kind, spec}` separa columnas normales, ocultas
  (`HIDDEN`) y generadas `VIRTUAL`/`STORED`; `vtab_collation/{lookup, engine}`
  resuelve colaciones por restricción con respaldo a `BINARY`;
  `vtab_in/{mode, registry}` rastrea los estados de consulta/confirmación/reversión
  de `sqlite3_vtab_in`; `vtab_module/{method_set, version}` valida las ranuras
  obligatorias de tablas virtuales y la consistencia de `iVersion` 1–4; y
  `xfilter_argv_api/{slot, frame}` comprueba los marcos de empuje descendente
  (*pushdown*) de `LIMIT`/`OFFSET`.
- **Modo WAL2 de doble ranura, disposición de marcos WAL y planes de puntos de
  control (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** —
  `wal2_mode_api/{slot, engine}` coordina la rotación `wal-0`/`wal-1` de
  escritor único y el vaciado mediante puntos de control;
  `wal_frame_layout/{constants, file_header, frame_header}` valida cabeceras de
  archivo de 32 bytes, cabeceras de marco de 24 bytes, números mágicos, tamaños
  de página y sales; y `walblock/{mode, result, engine}` construye planes paso
  a paso para puntos de control `PASSIVE`, `FULL`, `RESTART` y `TRUNCATE`.
- **Términos del planificador WHERE, modelado de costos log-est y particiones
  de ventana (`where_clause_term_api`, `where_loop_cost_model`,
  `window_partition_api`)** — `where_clause_term_api/{operator, term, clause}`
  clasifica términos sargables, ámbitos de cursor e igualdades de unión;
  `where_loop_cost_model/{logest, loop_}` calcula costos de estimación
  logarítmica en punto fijo y dominancia de bucles; y
  `window_partition_api/{boundary, runner}` detecta límites de partición y
  lleva el recuento de filas por partición.

### Subsistemas de afinidad, vinculación, bitvec, celdas de árbol B, changeset, puntos de control, colaciones y confirmación {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Veintidós subsistemas adicionales en Verum puro bajo el catálogo `a..c` cubren
la afinidad de tipos de SQLite, restricciones de `ALTER TABLE`, hooks de
`ATTACH`/`DETACH` y autorizador, vinculación de parámetros/blobs/texto/zeroblobs,
vectores de bits del paginador y cabeceras de celdas de árbol B, políticas de
aplicación y códigos de operación de changeset, rangos de puntos de control,
sumas de verificación de archivos, ranuras de datos de cliente, colaciones,
accesores de origen de columna/UTF-16, notificaciones de confirmación en dos
fases, catálogos de opciones de compilación e inferencia de columnas de
`CREATE TABLE`:

- **Afinidad, alteración de esquema, `ATTACH`/`DETACH` y hooks de autorizador
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` implementa
  las reglas de afinidad insensibles a mayúsculas de SQLite §3.1, la
  compatibilidad STRICT y las prioridades de coerción;
  `alter_table_api/restriction` clasifica los rechazos de esquema en
  `ADD COLUMN` y `DROP COLUMN`; `attach_detach_api/{directive, engine}` hace
  cumplir los alias reservados `main`/`temp`, los límites de bases de datos
  adjuntas y las búsquedas insensibles a mayúsculas; y
  `authorizer_api/{decision, engine}` modela los veredictos
  `SQLITE_OK`/`DENY`/`IGNORE` que bloquean la preparación y el estado de la
  ranura.
- **Vinculación de parámetros, blobs, texto y zeroblobs (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` valida tamaños de blob v1 de 32 bits
  (`INT32_MAX`) y v2 de 64 bits y asigna las infracciones a
  `SQLITE_RANGE`/`MISUSE`/`TOOBIG`; `bind_parameter_api/{descriptor, table}`
  asigna parámetros `?`/`?NNN`/`:name`/`@name`/`$name` a ranuras basadas en 1;
  `bind_text_v2/{spec, engine}` exige conteos pares de bytes para vinculaciones
  UTF-16; y `bind_zeroblob/{spec, engine}` acota los tamaños v1 negativos a
  blobs de longitud cero y hace cumplir los límites `LimitBudget` de la
  conexión en vinculaciones v2.
- **Vectores de bits y análisis de celdas de árbol B (`bitvec_api`,
  `bitvec_test_api`, `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}`
  modela hojas de 512 bytes (4096 bits), nodos hash de 125 entradas y promoción
  a nodos internos al alcanzar 126 elementos;
  `bitvec_test_api/{bitvec, harness}` ejecuta secuencias de
  activación/limpieza/reinicio sobre `PagerBitmap` redondeado a bytes con
  contadores de duplicados y fallos; y
  `btree_cell_parse_api/{cell_kind, parsed}` valida bytes de tipo de página
  (`0x0D`/`0x05`/`0x0A`/`0x02`), cadenas de desbordamiento e invariantes
  estructurales.
- **Políticas y códigos de operación de changeset, puntos de control, sumas de
  verificación y datos de cliente (`changeset_apply_policy`,
  `changeset_op_codes`, `checkpoint_frame_range`, `cksm_file`,
  `client_data`)** — `changeset_apply_policy/{flags, policy}` rastrea los bits
  `SQLITE_CHANGESETAPPLY_*` y los resultados por conflicto;
  `changeset_op_codes/{conflict, row_op}` mapea motivos de conflicto (1–5),
  disposiciones (`OMIT`/`REPLACE`/`ABORT`) y operaciones de fila
  (`INSERT`/`UPDATE`/`DELETE`); `checkpoint_frame_range/{range, session}` drena
  rangos de marcos inclusivos basados en 1 a través de las fases de
  copia/sincronización/truncado/finalización; `cksm_file/{status, engine}`
  ejecuta pasadas de bytes de reserva y corrupción de
  `SQLITE_FCNTL_CKSM_FILE`; y `client_data/registry` almacena ranuras de
  manejadores nombrados por conexión con destructores de liberación.
- **Colaciones, metadatos de columna/UTF-16, confirmación de fase dos, opciones
  de compilación y valores predeterminados de `CREATE TABLE`
  (`collation_policy_api`, `column_origin`, `column_text16`, `commit_phasetwo`,
  `compile_option_detail`, `create_table_default_cols`)** —
  `collation_policy_api/{policy, compare}` implementa `BINARY`, `NOCASE` con
  plegado ASCII y `RTRIM` con recorte de espacios finales;
  `column_origin/{info, engine}` y `column_text16/{view, engine}` exponen
  metadatos de origen de columna y accesores de bytes/unidades de código
  UTF-16; `commit_phasetwo/{phase, engine}` rastrea las transiciones de estado
  de `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`);
  `compile_option_detail/{category, flags}` indexa de forma insensible a
  mayúsculas los indicadores conocidos de compilación `SQLITE_*`; y
  `create_table_default_cols/{implicit, infer}` gestiona los alias
  `rowid`/`_rowid_`/`oid` y la desambiguación de colisiones `_N` en
  `CREATE TABLE ... AS SELECT`.

### Referencias entre bases de datos, tablas virtuales CSV/dbpage/declare, manejadores de BD, DQS, EQP/EXPLAIN, planificadores de expresiones y códigos extendidos {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Veintiún subsistemas adicionales en Verum puro completan el catálogo
multifichero `c..e` a través de la resolución de esquemas entre bases de datos,
declaraciones de tablas virtuales CSV/`sqlite_dbpage`/vtab, sugerencias de
cursor, metadatos de objetos de archivo y manejadores de BD, liberación de
memoria lookaside, valores predeterminados, claves foráneas diferidas,
destructores de vinculación, cadenas entre comillas dobles, planificación de
eliminación de módulos, formato de `EXPLAIN`/`EXPLAIN QUERY PLAN`,
retrollamadas de filas exec, plegado de constantes / descorrelación /
indexación / precedencia de expresiones y proyección de códigos de resultado
extendidos:

- **Referencias entre bases de datos, sugerencias de cursor, manejadores de BD,
  objetos de archivo y liberación de memoria (`cross_db_ref_api`,
  `cursor_hint_codes`, `database_file_object`, `db_handle`,
  `db_release_memory_api`)** — `cross_db_ref_api/{reference, resolver}`
  resuelve tablas calificadas y no calificadas en orden
  `main → temp → attached`; `cursor_hint_codes/{flag, hint}` codifica bits de
  búsqueda/carga masiva `BTREE_*` y sugerencias de rango/indicadores;
  `database_file_object/{handle, registry}` y `db_handle/{handle, engine}`
  exponen mapeos de esquema a archivo y accesores
  `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`; y
  `db_release_memory_api/{lookaside, engine}` drena bloques lookaside de tamaño
  fijo junto con bytes liberables de la caché de páginas.
- **Opciones, guardas y declaraciones de tablas virtuales y planes de
  eliminación de módulos (`csv_vtab_api`, `dbpage_vtab_api`,
  `declare_vtab_api`, `drop_modules`)** — `csv_vtab_api/{options, schema}`
  modela opciones de delimitador y comillas CSV e inferencia de
  `CREATE TABLE x(c0 TEXT, ...)`; `dbpage_vtab_api/{row, write_guard}` hace
  cumplir guardas de escritura para solo lectura, `writable_schema` de página 1
  y transacción activa; `declare_vtab_api/{declaration, engine}` valida
  declaraciones `CREATE` de tablas virtuales; y `drop_modules/{keep_list, plan}`
  particiona los módulos registrados en conjuntos a conservar y eliminar en
  torno a `recommended_safe_keep`.
- **Valores predeterminados, claves foráneas diferidas, destructores y cadenas
  entre comillas dobles (`default_value_api`, `deferred_fk_api`,
  `destructor_api`, `double_quoted_string_api`)** —
  `default_value_api/{current_marker, form}` distingue constantes en tiempo de
  ejecución `CURRENT_*`, literales y expresiones no permitidas en `ADD COLUMN`;
  `deferred_fk_api/{constraint_mode, violation_set}` rastrea la verificación de
  claves foráneas por sentencia frente al momento de confirmación y los
  recuentos de infracciones pendientes; `destructor_api/{kind, engine}` modela
  punteros `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` y la contabilización de
  invocaciones; y `double_quoted_string_api/{context, resolver}` hace cumplir
  las reglas de respaldo defensivas y heredadas de DQS al tiempo que rechaza
  DQS heredado en `PRAGMA`.
- **Salida de planes de consulta y opcodes, retrollamadas exec y códigos de
  resultado extendidos (`eqp_node_emitter`, `exec_row_callback`,
  `explain_opcode_dump`, `extended_codes`)** —
  `eqp_node_emitter/{node, render}` rastrea profundidades de nodos de
  `EXPLAIN QUERY PLAN` seguras ante ciclos y renderiza árboles con sangría
  `|--`; `exec_row_callback/{row, verdict}` comprueba la aridad de filas de
  retrollamada y mapea retornos distintos de cero a `SQLITE_ABORT` (`4`);
  `explain_opcode_dump/{row, formatter}` formatea filas `EXPLAIN` de ocho
  columnas delimitadas por barras verticales; y
  `extended_codes/{state, engine}` proyecta códigos de error extendidos o los
  enmascara a su código primario de 8 bits cuando están desactivados.
- **Plegado de constantes en expresiones, descorrelación, índices de
  expresiones y precedencia de operadores (`expr_const_folding`,
  `expr_decorrelation`, `expr_index_api`, `expr_precedence_api`)** —
  `expr_const_folding/{level, classify}` evalúa el semirretículo de ínfimo de
  cuatro niveles para plegado de constantes y la elegibilidad de extracción
  fuera del bucle de filas; `expr_decorrelation/{position, eligibility}`
  clasifica veredictos de descorrelación para subconsultas de semiunión,
  antisemiunión, escalares y en `FROM`; `expr_index_api/{expr_key, spec}`
  separa índices simples, mixtos y de expresiones puras; y
  `expr_precedence_api/{op, level}` codifica los 32 operadores de expresión de
  SQLite en 11 niveles de precedencia con asociatividad izquierda, derecha o
  nula.

### Banderas VFS y catálogos de un solo archivo `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

Cinco catálogos de banderas VFS de L0 y treinta y cuatro catálogos de un solo
archivo `a..c` amplían la conformidad del intérprete sobre las máscaras de bits
de la C-API de SQLite, las compuertas PRAGMA, las reglas de equilibrio y
búsqueda de árboles B, los accesores de parámetros y columnas y los evaluadores
de expresiones SQL:

- **Catálogos de banderas VFS de L0 (`access_flags`, `iocap_flags`,
  `lock_modes`, `shm_flags`, `sync_flags`)** — codifican `SQLITE_ACCESS_*`,
  las clases de tamaño de escritura atómica `SQLITE_IOCAP_*`, las
  transiciones de escalado `SQLITE_LOCK_*` de §7.4, el redondeo de regiones
  de 32 KiB / `SQLITE_SHM_*` de 8 ranuras y las máscaras de bits
  `SQLITE_SYNC_*`.
- **Catálogos de agregados, vinculación, copia de seguridad, autoincremento y
  Bloom (`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`,
  `autoincrement_register_api/register_`, `backup_attach_api/init_spec`,
  `bind_clear_api/engine`, `bind_parameter_count_api/count`,
  `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`,
  `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`,
  `clear_bindings_api/clear`)** — fijan la asignación de ranuras de agregado,
  el despacho de funciones de ventana `xStep`/`xFinal`/`xValue`/`xInverse`,
  los techos monotónicos de `AUTOINCREMENT`, las comprobaciones de
  manejadores de inicialización de copia de seguridad, las reglas de
  recuento/índice/nombre/limpieza/destructor de puntero de parámetros y las
  heurísticas de FPR de filtros de Bloom.
- **Equilibrio y búsqueda de árbol B, retroceso ante ocupación y tabla
  virtual `carray()` (`btree_balance_invariant/invariant_`,
  `btree_balance_strategy/strategy`, `btree_seek_op_codes/op`,
  `busy_retry_policy/schedule`, `carray_vtab_api/vtab`)** — comprueban siete
  invariantes de árbol B, la selección de estrategia
  `balance_quick`/`deeper`/`nonroot`, las inversiones de búsqueda
  `EQ`/`GE`/`LE`/`GT`/`LT`, la programación predeterminada de 12 pasos del
  manejador de ocupación y las comprobaciones de tipo de elemento y filtros
  de `carray()`.
- **Compuertas y dimensionamiento de PRAGMA (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — cubren
  los números mágicos ASCII de `application_id` en desplazamiento 68 BE,
  `auto_vacuum` en BD vacía, advertencias de `automatic_index` del
  planificador, cálculos de `cache_size` en páginas/KiB, plegado de
  mayúsculas ASCII en `LIKE`, `SQLITE_CORRUPT` (`11`) en `cell_size_check` y
  resolución de disponibilidad de `compile_options`.
- **Expresiones SQL, accesores de columna, SELECT compuesto y acciones de
  conflicto (`between_op_api/rewrite`, `case_when_api/shape`,
  `char_fn_api/fn_`, `check_tri_valued_api/verdict`,
  `column_count_api/count`, `column_decltype_api/decltype`,
  `column_origin_name_api/trace`, `column_type_api/type_`,
  `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — cubren `BETWEEN`/`CHECK` (`275`)
  trivaluado, la nulabilidad de `CASE`, las aridades de
  `char`/`unicode`/`hex`/`unhex`, las coerciones de recuento/decltype/origen/
  tipo de columna, el encadenamiento de `UNION`/`INTERSECT`/`EXCEPT`, la
  omisión de NULL en `concat_ws` y los códigos `ON CONFLICT`
  (`ROLLBACK`..`REPLACE`).

### Catálogos de un solo archivo `d..j` {#d-j-single-file-catalogue-subsystems}

Cuarenta catálogos de un solo archivo `d..j` amplían la conformidad del
intérprete sobre la introspección de conexiones, las máquinas de estados de
PRAGMA y modos de diario, la validación de DDL/FK, las reglas de expresiones
y sugerencias del planificador y las funciones integradas de SQL/FTS5/JSON1:

- **Introspección de conexión, errores y liberación de memoria
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — fijan las fases de `sqlite3_data_count`, el
  volcado de páginas sucias `cacheflush`, los nombres de archivo de esquema y
  los motivos de solo lectura, los umbrales de liberación de caché por
  conexión, las guardas de escritura de `dbpage`, 13 opcodes
  `SQLITE_DBSTATUS_*`, los desplazamientos en bytes de errores SQL y las
  búsquedas primarias/extendidas de `errstr`, y los tiempos de vida de los
  punteros `sql`/`expanded_sql`/`normalized_sql`.
- **Compuertas PRAGMA, modos de diario y compactación incremental
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** —
  cubren la detección de confirmaciones externas, el control de
  `foreign_keys` y de `defer_foreign_keys` con ámbito de transacción, las
  recomendaciones de fragmentación de la lista libre, el acotado de pasos de
  `incremental_vacuum(N)`, seis perfiles de `journal_mode`, la planificación
  de transiciones WAL/reversión con bloqueo exclusivo y el truncado de
  `journal_size_limit` tras la confirmación.
- **DDL/DML, claves foráneas, vistas y verbos de conflicto
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — prueban el análisis de tipos declarados
  `(N, M)` con saturación por desbordamiento, la partición de conjuntos a
  conservar de `sqlite3_drop_modules`, las comprobaciones de
  `DROP VIEW [IF EXISTS]`, el ordenamiento de escritura en 7 fases de
  disparadores/claves foráneas, las filas de `PRAGMA foreign_key_check` y
  los verbos de conflicto `INSERT OR` (`1..5`).
- **Expresiones, sugerencias del planificador, literales y hash de
  identificadores (`date_modifier_grammar/modifier`,
  `expr_affinity_resolver/node`, `expr_collation_carry/rule`,
  `expr_in_subquery_api/strategy`, `float_literal_guard/guard`,
  `hash_api/table`, `index_hint_api/hint`, `index_scan_hint_api/flag`)** —
  validan unidades y modificadores de fecha/hora, la afinidad de expresiones
  de §4.2 y la precedencia de propagación de `COLLATE`, las estrategias de
  materialización de subconsultas `IN`, las guardas de clase de
  almacenamiento REAL frente a INTEGER, `HashTable` insensible a mayúsculas
  ASCII, las sugerencias `INDEXED BY`/`NOT INDEXED` y las máscaras de bits
  de sugerencias de escaneo.
- **Funciones SQL, agregados JSON, FTS5 y tablas virtuales
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — cubren los
  especificadores `%q`/`%Q` de `printf`/`format`, 13 retrollamadas auxiliares
  de FTS5 y el renderizado de coincidencias de `offsets()`, los valores
  predeterminados y direcciones de `generate_series`, las reducciones a
  rangos de índice de `LIKE`/`GLOB`, `iif()` trivaluado y los acumuladores
  `json_group_array`/`json_group_object` con subtipo `'J'` (`0x4A`).

### Catálogos de un solo archivo `j..r` {#j-r-single-file-catalogue-subsystems}

Cuarenta catálogos de un solo archivo `j..r` amplían la conformidad del
intérprete sobre la semántica de fusión y recorrido de JSON1, las reglas SQL
de NULL, valores numéricos y ordenación, los conmutadores PRAGMA de
durabilidad y aislamiento, los presupuestos de paginador, caché y mmap y los
contratos de la API en C de apertura, preparación y solo lectura:

- **JSON1, palabras clave, operadores SQL y auxiliares NULL/numéricos
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — cubren los veredictos merge-patch de RFC 7396, los recorredores de 8
  columnas de `json_each`/`json_tree`, 147 palabras clave de SQLite y
  recomendaciones de entrecomillado, la validación de `LIKE ESCAPE`, las
  guardas de desbordamiento de `LIMIT`/`OFFSET`, la evaluación de
  `IS`/`IS DISTINCT FROM` y `NULLIF`/`COALESCE`/`IFNULL`, las coerciones de
  afinidad NUMERIC y el análisis de literales decimales/`0x`/`0b`/científicos.
- **Colaciones, ordenación, longitudes en bytes y funciones PRNG integradas
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — validan el
  plegado de bytes ASCII `NOCASE` frente a las políticas de configuración
  regional ICU, los anchos de tipo serial de `octet_length()` (incluido el
  límite de 8 bytes de `Int64.MIN`), las comprobaciones de `ORDER BY`
  `NULLS FIRST`/`LAST` e índices de columna, los umbrales de sembrado/resembrado
  de `sqlite3_randomness` y la acotación de `random()`/`randomblob(n)`.
- **Compuertas PRAGMA, conmutadores y políticas de durabilidad
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — prueban las
  reescrituras de `legacy_alter_table`, las versiones de formato de esquema
  `1..4`, WAL sin SHM y cambios diferidos de `locking_mode`, los topes de
  muestreo de `analysis_limit`, las conmutaciones diferidas de `foreign_keys`
  en límites de transacción, las máscaras de bits de `optimize`, las compuertas
  `query_only` con `SQLITE_READONLY` (`8`), los rangos de durabilidad
  `synchronous` `OFF`..`EXTRA` y las reglas de caché compartida/WAL de
  `read_uncommitted`.
- **Memoria, caché de páginas, mmap, ritmo de copias de seguridad y escritura
  diferida (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — fijan el enrutamiento dividido de ranuras
  lookaside pequeñas/grandes, el redondeo al tamaño de página y los techos de
  `mmap_size`, el control de ritmo y los cálculos de ETA de
  `sqlite3_backup_step`, el recuento de páginas de `cache_size` con `-2000`
  KiB, la validación de potencias de dos de `page_count` (`512..65536`) y los
  presupuestos de escritura diferida por cubo de tokens.
- **Banderas de apertura/preparación, mutex, pulsos de progreso y modos de solo
  lectura (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — cubren 14 clases `SQLITE_MUTEX_*`, 11
  banderas `SQLITE_OPEN_*` y comprobaciones de conflicto de modos, el recorrido
  de cola SQL con comentarios y espacios en blanco, las banderas de fijación
  `SQLITE_PREPARE_*`, los pulsos de `sqlite3_progress_handler`
  (`SQLITE_INTERRUPT = 9`), 7 códigos extendidos `SQLITE_READONLY_*` y la
  resolución alternativa de `-shm` en modo de solo lectura.

### Catálogos de un solo archivo `r..z` {#r-z-single-file-catalogue-subsystems}

Los últimos sesenta y cuatro catálogos de un solo archivo `r..z` completan la
cobertura de conformidad del intérprete sobre toda la superficie de catálogos
de `core.database.sqlite.native`:

- **Disparadores, PRAGMAs, durabilidad y ajustes temp/WAL
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — fijan los límites de profundidad de
  disparadores recursivos (`SQLITE_TOOBIG = 18`), la invalidación de
  schema-cookie `u32`, los modos `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`),
  los riesgos de `synchronous` en WAL/diario de reversión, la resolución del
  almacenamiento de respaldo de `temp_store`, las migraciones de `user_version`
  en el desplazamiento 60, el ahorro por truncado de `VACUUM` y los reinicios
  de `wal_autocheckpoint` de 1000 marcos.
- **Ciclo de vida de sentencias, scanstatus, telemetría y estado de transacción
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — prueban 8 opcodes
  `SQLITE_SCANSTAT_*` y 9 `SQLITE_STMTSTATUS_*`, sondeos de sentencia
  busy/expired/EXPLAIN/readonly, clasificadores errno de POSIX y Windows,
  contadores de cambios de filas de 64 bits con saturación de 32 bits, máscaras
  `SQLITE_TRACE_*`, promociones multi-esquema de `txn_state` y ámbitos de base
  de datos de `update_hook`.
- **Planificador, estadísticas, subconsultas, ordenadores y subprogramas VDBE
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — validan instantáneas previas/posteriores de
  `RETURNING`, recorridos inversos de índice, pasadas de volcado y fusión de
  K vías del ordenador, filas y blobs de muestra de `sqlite_stat1`/
  `sqlite_stat4`, equilibrio de cesión/reanudación de corrutinas, estrategias
  de aplanamiento/materialización/corrutina para subconsultas, bloqueadores de
  truncado de `DELETE`, aplanamiento de `UNION ALL` y pilas de llamadas de
  subprogramas VDBE.
- **Valores, codificación, constructores, funciones SQL y parámetros URI
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — cubren la
  búsqueda `regexp(pattern, subject)`, los subtipos `'J'`/`'B'` y
  `SUBTYPE_NOCHANGE`, los tipos seriales de registro `0..13+`, la semántica de
  UTF-8 y `TOOBIG` (`18`) de `sqlite3_str`, `string_agg`, decodificadores
  estrictos de `Int64` y parámetros URI, `unixepoch()`, la validación UTF-8
  según RFC 3629, las etiquetas de auditoría `frombind` y el emparejamiento
  tipado de `value_pointer`.
- **Configuración de C-API, autorización, instantáneas, reloj/PRNG de VFS y
  zeroblobs (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — fijan 33 códigos de
  acción de autorizador, envoltorios obsoletos de caché compartida y límite
  blando de montón, comparaciones de sales de instantáneas WAL, 20 conmutadores
  `SQLITE_DBCONFIG_*` (`1000..1019`), formateo de versión `3045002`, VFS
  `xCurrentTimeInt64`/`xRandomness`/`xSleep` y regiones de materialización de
  `zeroblob`.
- **Protocolos de tablas virtuales, opcodes de control de archivos y barreras
  SHM (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — validan 16
  opcodes `SQLITE_INDEX_CONSTRAINT_*`, modos `DISTINCT` `0..3`,
  `vtab_in_first`/`_next` en flujo, acciones de omisión de `vtab_nochange`,
  sobrecargas de `xFindFunction`, `xRename`,
  `xSavepoint`/`xRelease`/`xRollbackTo`, clasificación de `xUpdate`, 40 opcodes
  `SQLITE_FCNTL_*` y barreras de memoria `MoSeqCst` con doble comprobación de
  `xShmBarrier`.

## Cómo fluye un INSERT (de abajo hacia arriba) {#how-an-insert-flows-bottom-up}

Para fijar «qué hace realmente el motor»:

1. **L7** recibe `db.execute("INSERT INTO t VALUES (1)")`. La
   compuerta de capacidad comprueba que la conexión sea `CmWrite` o `CmAdmin`.
2. **L6** adquiere la caché de sentencias preparadas; si el SQL no está
   en caché, llama a `compile(sql)` en **L5**.
3. **L5.lexer** tokeniza `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`,
   `)`.
4. **L5.parser** ensambla `SqlStatement.SInsert(InsertStmt { … })` en el
   AST.
5. **L5.resolver** enlaza `t` al id de tabla en la caché de esquema, resuelve
   tipos de columna y aplica afinidad al literal `1`.
6. **L5.planner** elige la «ruta rowid» (no se necesita índice para una sola
   inserción de valor literal) y produce un plan pequeño.
7. **L5.codegen** emite un `VdbeProgram` de opcodes que incluye
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** inicializa los cursores desde la conexión; **L4.interpreter**
   ejecuta `step()` hasta `Done` o `ExecError`.
9. **L4.opcodes** (`Insert`) escriben en el almacén de filas del cursor o, para
   cursores respaldados por páginas a través de `cursor_btree_bridge`, llaman a `op_insert`
   en la página hoja materializada (devolviendo un error en lugar de dividirla si la
   hoja se desbordaría).
10. Al persistir en disco, las páginas sucias fluyen a través de **L1.page_cache**,
    **L1.pager** (marco WAL o diario de reversión) y **L0.posix_vfs**
    (`pwrite` + `fsync`) al confirmar.
11. **L4** devuelve `Done` a **L6**, que vuelve a escribir las posiciones del cursor y
    las escrituras de filas pendientes en la conexión.
12. **L7** mapea `Done` a `Result.Ok(())`.

Si algo falla en L1..L4, el error asciende como `ExecError(code,
msg)`, es envuelto por L6 como `StmtError`, y L7 lo expone como
`SqliteApiDbError.DbStmtError(_)` (o una de las variantes L7 más específicas si el
código coincide con una clase conocida — `SqliteApiDbError.DbConstraint`,
`SqliteApiDbError.DbBusy`, `SqliteApiDbError.DbReadonly`). La capa adaptadora en
`core.database.sqlite.error` asigna esas variantes internas de L7 a las variantes
comunes `DbError.Adapter` y `DbError.QueryFailed` de Spindle.

### Capacidades de derivación de claves de cifrado {#encryption-kdf-capabilities}

El cifrado a nivel de página en `core.database.sqlite.native.encryption.kdf` separa la **capacidad semántica de KDF** de la completitud del archivo:

| Algoritmo | Constructor | `capability()` | Comportamiento de `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Copia una clave suministrada por el llamador que coincida con `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Deriva una clave mediante PBKDF2-HMAC-SHA256 de RFC 8018 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Valida los límites de los parámetros y devuelve `KdfError.KeUnsupported(...)` sin respaldo silencioso |

Consulta `supported_kdf_names()` o `kdf_capability_by_name(&name)` antes de abrir una base de datos cifrada cuando presentes opciones de KDF a los llamadores:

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

Los módulos hermanos bajo `core.database.sqlite.native.encryption` cubren la selección de páginas, la rotación de claves y el entramado AEAD:

- **`encryption.policy`** — `EncryptionPolicy` selecciona mediante `should_encrypt` si cifrar todas las páginas (`EpEncryptAll`), las páginas de usuario `>= 2` dejando legible el encabezado de SQLite en la página 1 (`EpUserPagesOnly`) o ninguna página (`EpNone`).
- **`encryption.key_ring`** — `KeyRing` rastrea el material de claves activo e histórico a lo largo de las rotaciones: `install` cierra la ventana de validez de la clave activa anterior y devuelve un `key_id` monótono, `lookup` resuelve claves históricas para el descifrado durante la rotación y `retire` descarta únicamente claves históricas mientras rechaza retirar la clave activa actual.
- **`encryption.cipher`** — las implementaciones de `PageCipher` incluyen `null_cipher()` (paso directo con 0 bytes de sobrecarga), `aes_gcm_cipher(key)` (AES-256-GCM) y `chacha20_cipher(key)` (ChaCha20-Poly1305), ambos entramando las páginas como `nonce (12B) || ciphertext || tag (16B)` e informando `CeAuthFailure` ante claves incorrectas o bytes alterados y `CeMalformedPage` ante marcos truncados.

## Estrategia de pruebas por capa {#testing-strategy-per-layer}

| Capa | Pruebas de humo (typecheck-pass) | Pruebas de ejecución | Pruebas de propiedades | Diferencial frente a C-SQLite |
|------|----------------------------------|----------------------|------------------------|-------------------------------|
| L0 | ✓ (catálogos por método VFS) | ✓ `memdb_open_write_read.vr` | andamiaje preparado, aún sin arnés | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (página única); multipágina degradada a typecheck-pass (rendimiento del intérprete) | vectores de reproducción de diario | — |
| L2 | ✓ (varint, afinidad, intercalación, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | ida y vuelta de varint | vectores de bytes contra C |
| L3 | ✓ | — | andamiaje preparado | — |
| L4 | ✓ (por opcode) | — | — | — |
| L5 | ✓ (por funcionalidad SQL) | — | — | Casos de prueba diferenciales SQL entre implementaciones frente a C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Comparación de resultados observados {#comparing-observed-results}

El comparador diferencial acepta dos valores `RunResult` y un modo de comparación. Las filas exactas preservan el orden. La equivalencia de conjuntos de filas permite reordenamiento y exige la misma multiplicidad para cada fila. Las comparaciones de clase de error exigen que ambas ejecuciones informen la clase de error esperada.

Para una comparación de efectos secundarios, construya la observación con `side_effect(changes, last_insert_rowid, pragmas_after)`. Cada `pragma_state(name, value)` registra una configuración observada. El comparador comprueba tanto los contadores como los nombres y valores observados, incluidas las observaciones repetidas. Cambiar una configuración produce una discrepancia incluso cuando el número de observaciones permanece igual.

### Compilación de la biblioteca {#building-the-library}

El precompilador de la biblioteca estándar comprueba los módulos fuente seleccionados y desciende los cuerpos de métodos bajo la política estricta de VBC. Una referencia no resuelta en un método de biblioteca debe corregirse en el módulo que declara la llamada. Una comprobación semántica fallida impide la publicación del archivo de biblioteca.

## Véase también {#see-also}

- [`core.database`](./database) — visión general del marco Spindle, niveles de
  capacidad, agrupación de conexiones y API pública de SQLite.
- [`core.database.postgres`](./database-postgres) — controlador PostgreSQL en Verum puro.
- [`core.database.mysql`](./database-mysql) — controlador MySQL 8 en Verum puro.
- La barandilla de nomenclatura de catálogos — una prueba de CI que recorre
  `core/database/sqlite/native/` en cada ejecución e impide el
  sombreamiento de nombres de la biblioteca estándar dentro de los catálogos
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
