---
title: "Loom — Exploration approfondie du moteur SQLite"
description: "Architecture couche par couche de core.database.sqlite.native — du VFS jusqu'à l'API publique, avec détail par module, flux de données et invariants des couches."
status: partial
status_detail: "Anneau 5 (domaine). Les couches SQLite natives L0 à L7 bénéficient d'une couverture de conformité sous l'interpréteur sur l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} et les sous-systèmes alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} et window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit} ; la persistance complète du pager multi-pages, la récupération sur disque en direct et la validation différentielle SQL inter-moteurs restent partielles."
sidebar_position: 2
locale: "fr"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/fr/docs/stdlib/database-sqlite-architecture"
---

# Loom — Exploration approfondie du moteur SQLite {#loom-sqlite-engine-deep-dive}

Cette page complète la présentation générale dans [`core.database`](./database)
par une dissection couche par couche de chaque module situé sous
`core/database/sqlite/native/l*`. Utilisez-la comme ordre de lecture pour
monter en compétence sur le moteur lui-même (par opposition à la surface des catalogues).

La conception se divise en huit couches, L0 à L7, selon deux règles
strictes : chaque couche ne dépend que des couches situées en dessous d'elle, et chaque couche
possède exactement une frontière montante stable. Les catalogues se tiennent *à côté*
du moteur — ce sont des spécifications typées consommées par la couche
qui possède la fonctionnalité correspondante, et non des maillons de la chaîne d'appels.

Le découpage en couches (rappelé ici afin que vous n'ayez besoin d'aucune référence
externe) :

| Couche | Responsabilité | Contrat montant vers la couche supérieure |
|--------|----------------|-------------------------------------------|
| L0 | VFS — ouverture de fichier / pread / pwrite / fsync / verrou | E/S de pages au niveau octet sur un fichier virtuel |
| L1 | Pager — cache de pages, mode journal (rollback ou WAL), CRC | descripteurs `PageFrame` typés avec garanties de somme de contrôle |
| L2 | Codec d'enregistrements — varint, disposition en colonnes, affinité de type | codec d'en-tête `SerialType` + règles d'affinité/collation |
| L3 | B-arbre — pages d'index, équilibrage, balayage par plage | `Btree` + `BtreeCursor` + utilitaires de disposition des cellules/pages |
| L4 | VDBE — interpréteur de bytecode, banc de registres | flux d'`Opcode` (`VdbeProgram`) → flux de lignes |
| L5 | Compilateur — SQL → programme VDBE | `VdbeProgram` à partir de `Text` SQL |
| L6 | Session — état multi-instructions, points de sauvegarde, hooks | vue `SqliteNativeConnection` à portée de session |
| L7 | API publique — `Database`, `PreparedStatement` | la surface contre laquelle chaque utilisateur se lie |

## Vue d'ensemble {#bird-s-eye}

```text
                ┌──────────────────────┐
                │  L7  API publique    │  Database, PreparedStatement
                │     (façade)         │  open_*, query_*, transaction
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L6  Session         │  SqliteNativeConnection, SchemaCache,
                │     (état par conn.) │  pont vers/depuis curseurs L4
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L5  Frontal SQL     │  lexer→parser→AST→resolver
                │    (texte → bytecode)│  →planner→codegen
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L4  VDBE            │  VdbeProgram, Register,
                │     (VM bytecode)    │  table Cursor         │
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L3  B-arbre         │  Cursor, Page, Balance,
                │     (pages indexées) │  chaîne d'overflow
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L2  Record          │  Varint, affinité de type,
                │    (codec de lignes) │  collation, mode strict
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L1  Pager           │  Acteur, cache de pages,
                │     (pages durables) │  WAL + journal rollback
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L0  VFS             │  VfsProtocol, MemDb,
                │     (octets bruts)   │  Posix, Mock, verrouillage, shm
                └──────────────────────┘
```

Lisez de haut en bas pour « quelle est la surface publique », lisez de bas en haut pour
« que fait réellement un INSERT ». Le reste de ce document parcourt
les couches de bas en haut, car c'est l'ordre dans lequel les garanties
se composent.

## Démarrage rapide {#quick-start}

Mettez directement à l'épreuve le VFS en mémoire L0 (`memdb_vfs`) ainsi que l'encodage varint L2 (`varint`) et l'inférence d'affinité de type SQLite §3.1 (`affinity`) :

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2 : encoder un varint rowid sur 64 bits et inférer les affinités de colonnes SQLite.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0 : écrire le varint encodé dans un fichier VFS en mémoire et le relire.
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

## L0 — système de fichiers virtuel {#l0-virtual-filesystem}

**Responsabilité.** Masquer le système d'exploitation derrière un protocole minimal
de stockage durable d'octets. Tout ce qui se trouve au-dessus de L0 ne dialogue jamais qu'avec
`VfsProtocol`. Cette couche ne connaît NI les pages, NI les transactions,
NI le SQL — uniquement les fichiers et les octets.

**Modules dans `core/database/sqlite/native/l0_vfs/`**

| Fichier | Rôle |
|---------|------|
| `vfs_protocol.vr` | La définition du protocole `VfsProtocol` (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) ainsi que le champ de bits `OpenFlags`, l'énumération `AccessKind`, `VfsError` |
| `file_vfs.vr` | Implémentation synchrone partagée de VFS adossée à un fichier soutenant les adaptateurs de plateforme |
| `posix_vfs.vr` | Backend Linux et macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`) ; réexporte `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` par-dessus `core.sys.common` et les modules d'appels système/`libSystem` de la plateforme |
| `win32_vfs.vr` | Backend Windows (`@cfg(target_os = "windows")`) ; réexporte `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Implémentation purement en RAM pour les bases `:memory:` et les exécutions DST. Stockage par blocs alignés sur la page ; déterministe |
| `mock_vfs.vr` | Backend d'injection de pannes (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — utilisé par les tests de simulation déterministe |
| `locking.vr` | Automate de verrouillage au niveau fichier à cinq états de SQLite (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) ainsi que les décalages d'octets bien connus `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Segments d'index WAL locaux au processus avec mappage de régions et verrous consultatifs |
| `clock.vr` | Surfaces `xCurrentTime` / `xCurrentTimeInt64` ; voir le catalogue `vfs_xcurrenttime_api` |
| `registry.vr` | Registre de VFS nommés (`sqlite3_vfs_register`) ; résout la chaîne VFS à l'ouverture |
| `mod.vr` | Ré-exports publics |

`ShmSegment.map(index, size, extend)` renvoie une tranche mutable d'une région
de 32 KiB. Une nouvelle région est remplie de zéros. Une fois la tranche sortie de portée, mapper
à nouveau le même index révèle les octets qui y ont été écrits. Un index manquant avec
`extend=false` renvoie `NotFound`. Les deux implémentations de segment conservent leurs
régions en mémoire de processus. `MappedFileShm` enregistre également le chemin VFS.

**Frontière montante.** `SqliteFile` (un descripteur de fichier ouvert) plus l'instance
de `VfsProtocol`. L1 acquiert les deux à l'ouverture de la connexion et les
conserve pendant toute la durée de vie de la connexion.

**Invariants.**
- Un descripteur de fichier ne survit jamais à son instance VFS.
- Les transitions de verrouillage suivent la séquence linéaire dans `locking.vr` ;
  les sauts illégaux (par ex. `SHARED → EXCLUSIVE` directement) renvoient
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` doit produire des octets non déterministes pour un usage en
  production ; le catalogue `vfs_xrandomness_api` classe les sources par
  qualité afin que `PosixVfs` en production rejette l'entropie simulée ou de faible
  qualité.

**Vérifications de fumée à l'exécution.**
- `memdb_open_write_read` — ouvre un fichier en mémoire, écrit 128 octets à l'offset 0 et à l'offset 4096, relit les deux octet par octet et ferme.

## L1 — pager (acteur) {#l1-pager-actor}

**Responsabilité.** Transformer le stockage brut d'octets en *pages* durables et
transactionnelles. Possède le cache de pages, le journal WAL ou rollback, ainsi que la
boucle de point de contrôle (checkpoint). Tout ce qui est au-dessus de L1 voit des pages — jamais des octets.

**Modules dans `core/database/sqlite/native/l1_pager/`**

| Fichier | Rôle |
|---------|------|
| `pager.vr` | Surface publique — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | Le pager s'exécute comme un acteur supervisé. Les lecteurs concurrents partagent un instantané ; les écritures sont sérialisées via la boîte aux lettres |
| `page_cache.vr` | Cache LRU de tampons de pages détenus. Des estampilles de génération invalident les entrées obsolètes. Les pages épinglées et les pages sales courantes restent résidentes jusqu'à pouvoir être libérées. |
| `db_header.vr` | L'en-tête de fichier de base de données SQLite de 100 octets (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` à l'offset 68, `user_version` à l'offset 60, etc.). Les offsets sont épinglés aux catalogues `application_id_pragma` et `user_version_pragma` |
| `recovery.vr` | Détection de journal actif (hot-journal) et annulation (rollback) à l'ouverture de connexion. Voir le catalogue `hot_journal_detector` |
| `checkpointer.vr` | Boucle de checkpoint en mode WAL. S'exécute comme un acteur frère avec contre-pression via la profondeur de boîte aux lettres |
| `savepoint.vr` | Tenue de comptes SAVEPOINT / RELEASE / ROLLBACK TO à l'intérieur du pager |
| `snapshot.vr` | Implémentation de sqlite3_snapshot_get / _open ; raccordée à `snapshot_get_open_api` |
| `wal_index.vr` | Sections de hachage d'index WAL `.shm` en mémoire, en-têtes à double copie, marques de lecteurs et suivi borné du backfill |
| `wal_page_arena.vr` | Arène `PageSlab` étiquetée par génération et `PageHandleMap` pour les tampons de pages WAL |
| `wal_reader.vr` | Recherche de trames WAL bornée par instantané et vérification de somme de contrôle |
| `wal_state.vr` | Transitions d'état du nombre de trames WAL, du sel et du backfill |
| `wal_writer.vr` | Ajout de trames WAL, publication des validations dans `WalIndex`, réinitialisation avec rotation du sel et troncature |
| `wal_pager.vr` | Pager adossé au WAL combinant mise en tampon « lecture de ses propres écritures », instantanés de lecteurs figés et drainage `CheckpointMode` vers le pager de base |
| `wal_actor_bridge.vr` | Passerelle de messages `WalPagerActor` (`wal_pager_apply`, `wal_pager_apply_batch`) exposant `WalPager` sous le protocole d'acteur du pager |
| `dst_wrapped_pager.vr` | Injecteur de pannes piloté par calendrier `DstWrappedPager` (`FaultDiskFull`, `FaultPowerLoss` terminal) et point d'accroche de réouverture après plantage |
| `vfs_injection.vr` | Fabrique `VfsInjection` (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) pour sélectionner le VFS sous-jacent à l'ouverture du pager |
| `journal/wal.vr` | Somme de contrôle et format filaire WAL. Un en-tête de fichier de 32 octets précède les trames, chacune dotée d'un en-tête de 24 octets et d'une page de données. |
| `journal/rollback.vr` | Disposition du journal rollback — encodée selon `journal_header_api` |
| `mod.vr` | Ré-exports publics |

Les chiffrements de pages dans `native.encryption.cipher` utilisent une clé de 32 octets.
AES-256-GCM et ChaCha20-Poly1305 encodent un nonce de 12 octets, les octets de page
chiffrés et une étiquette d'authentification de 16 octets. Le déchiffrement renvoie `CeAuthFailure`
pour une mauvaise clé ou une étiquette altérée, et `CeMalformedPage` pour une trame trop
courte pour contenir le nonce et l'étiquette. Le chiffrement dérive le nonce du numéro de
page. Réécrire la même page sous la même clé réutilise ce nonce ; par conséquent,
ces constructeurs exigent une nouvelle clé pour une telle réécriture.

**Accès aux pages.** `pager_read` renvoie une `PageFrame` détenue. Utilisez `page_number()`,
`bytes()` et `is_dirty()` pour inspecter une trame. Pour remplacer une page, passez
`PageFrame.new(number, data)` à `pager_write`. Les écritures atteignent le fichier de base
de données lors de `pager_flush` ou `pager_commit`.

**Invariants.**
- Une trame renvoyée par une lecture détient sa propre image de page. Les remplacements de cache
  et checkpoints ultérieurs préservent les octets contenus dans cette trame.
- Le mot magique WAL sélectionne des mots d'entrée petit-boutiste ou gros-boutiste pour deux sommes
  glissantes sur 32 bits. La récupération vérifie les 24 premiers octets de l'en-tête de fichier, puis les
  huit premiers octets de chaque en-tête de trame ainsi que le contenu de sa page. Un rédacteur réouvert
  reprend à la dernière validation vérifiée. [Format de fichier WAL SQLite](https://www.sqlite.org/fileformat2.html#walformat)
- La détection de journal actif s'exécute avant la première lecture à chaque ouverture.

**Catalogues qui épinglent le comportement.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — codec d'enregistrements {#l2-record-codec}

**Responsabilité.** Encoder/décoder le format d'enregistrement de ligne de SQLite. Lit une
séquence d'octets et produit une liste de valeurs de registre typées ; les réécrit
en retour.

**Modules dans `core/database/sqlite/native/l2_record/`**

| Fichier | Rôle |
|---------|------|
| `record.vr` | L'analyseur/constructeur d'en-tête d'enregistrement ; codes de type préfixés par varint suivis des octets bruts de charge utile |
| `varint.vr` | Codec varint SQLite (1..9 octets ; continuation par bit de poids fort). Testé en aller-retour contre les vecteurs C-SQLite dans `varint_roundtrip.vr` |
| `affinity.vr` | Classificateur d'affinité de type (TEXT / NUMERIC / INTEGER / REAL / BLOB) ; reflète le catalogue `affinity_matrix_api` |
| `type_coercion.vr` | Conversion implicite guidée par l'affinité (TEXT→NUMERIC pour l'arithmétique ; INTEGER→TEXT pour la concaténation) ; classificateur à 7 voies |
| `collation.vr` | Structure d'enregistrement `Collation` (`CollationKind`, `UserCollationFn`, `CollationRegistry`) ; fournit BINARY, NOCASE, RTRIM en interne |
| `strict.vr` | Application stricte des types de colonnes pour les tables STRICT ; rejette les valeurs qui ne correspondent pas au type déclaré |
| `mod.vr` | Ré-exports publics |

**Frontière montante.** `SerialType`, `RecordError`, `encode_record_header`
et `decode_record_header` (ainsi que les classificateurs varint, d'affinité, de
collation et de types stricts) — L3 et L4 stockent et décodent les charges utiles
d'enregistrement à l'intérieur des cellules de B-arbre.

**Invariants.**
- Aller-retour : `decode_record_header(encode_record_header(ts))` restitue `ts`
  pour tout `List<SerialType>` valide (couvert par la suite de propriétés de
  l'enregistrement L2).
- Varint ne produit jamais un encodage plus long que 9 octets ; jamais
  plus court que le minimum canonique.
- Le mode strict rejette une valeur si et seulement si la coercition d'affinité l'aurait
  modifiée.

**Catalogues qui épinglent le comportement.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-arbre {#l3-b-tree}

**Responsabilité.** Organiser les pages en structures ordonnées par clé.
Possède les curseurs qui parcourent en avant / en arrière / recherchent par clé, ainsi que
l'algorithme d'équilibrage qui scinde et fusionne les pages lors des insertions/suppressions.

Modules sélectionnés dans `core/database/sqlite/native/l3_btree/`

| Fichier | Rôle |
|---------|------|
| `comparator.vr` | Compare les rowids signés 64 bits et localise une clé ou sa position d'insertion sur une page |
| `btree.vr` | Surface publique non générique `Btree` — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Opérations de haut niveau `btree_seek`, `btree_insert_at_cursor` et `btree_delete_at_cursor` sur les pages matérialisées de `PageStore` |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (la passerelle de lecture/écriture de lignes `op_insert`/`op_delete`/`op_column`/`op_rowid` réside dans `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Descente racine-vers-feuille, recherche dichotomique de cellules et navigation avant/arrière dans l'arbre de pages |
| `page_layout.vr` | Le format de page à 4 sortes de cellules : table-feuille (0x0D), table-intérieure (0x05), index-feuille (0x0A), index-intérieure (0x02) |
| `balance.vr` | L'équilibreur à 3 stratégies (Quick / Deeper / Nonroot) selon `btree_balance_strategy` |
| `overflow.vr` | Chaîne de débordement (overflow) de charge utile de cellule. Les seuils min/max-local correspondent à la formule de spécification |
| `record_compare.vr` | Comparateur d'enregistrements binaire, NOCASE, RTRIM et DESC suivant l'ordre des classes de stockage SQLite |
| `integrity.vr` | Vérifications structurelles sur une page de B-arbre et vérification séparée de la chaîne de liste libre |
| `mod.vr` | Ré-exports publics |

`check_page(page_no, page_bytes, page_start)` signale le numéro de page pour un en-tête ou un tableau de pointeurs tronqué, un décalage d'en-tête invalide, ou un pointeur de cellule hors de la région de contenu déclarée. Un type de page inconnu conserve son octet brut. Le tableau de pointeurs est dans l'ordre des clés, de sorte que ses offsets physiques peuvent croître ou décroître. `check_tree` vérifie la page racine fournie. `check_freelist` suit la chaîne de troncs de liste libre et compare son décompte à la longueur déclarée.

**Frontière montante.** `BtreeCursor` — une position avec état à l'intérieur d'un B-arbre ;
opaque pour la VDBE sauf via les fonctions auxiliaires de curseur et la passerelle L4.

`binary_search_cells` prend le nombre de cellules d'une page triée, une cible et un
callback qui lit la clé de la cellule à un index donné. En cas de correspondance, il renvoie cet index
avec `Equal`. En cas d'absence, il renvoie la première cellule supérieure avec `Greater`, ou
le nombre de cellules avec `Less` si le curseur doit se placer après la fin. Une page vide
renvoie l'index zéro avec `Less`.

`materialize_page(bytes, db_header_offset, budget)` lit les cellules sur une
page de B-arbre. Construisez `budget` avec `compute_local_payload_budget(page_size,
reserved)` en utilisant les valeurs de l'en-tête de base de données. Utilisez l'offset 100 pour la page un et 0
pour les autres pages. Le codec vérifie la géométrie fournie et conserve les octets
réservés à la fin de chaque page physique.

`op_column` lit l'enregistrement de table ou d'index sélectionné via le stockage de pages
du curseur. Il suit les pages d'overflow, respecte les octets de fin réservés et
décode le texte avec l'encodage UTF-8, UTF-16LE ou UTF-16BE de l'en-tête de base de données.
Un `NULL` SQL stocké reste null dans chaque colonne. Utilisez `op_rowid` pour lire l'identifiant
de ligne signé d'une cellule de table. Les pages manquantes, enregistrements mal formés et
positions de curseur invalides renvoient des erreurs de curseur.

`serialize_page` recompacte une page matérialisée à sa taille de page d'origine. Pour une
cellule avec charge utile en overflow, la cellule matérialisée contient les octets stockés sur
cette page et le pointeur de quatre octets vers la première page d'overflow. Lire le
reste de l'enregistrement nécessite de suivre la chaîne d'overflow. Le choix de la longueur
de charge utile locale dépend à la fois du type de page de B-arbre et de la taille de page utilisable.
[Format de page B-arbre SQLite](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Une racine conserve son numéro de page existant lorsque sa hauteur change.
`apply_balance_decision` déplace le contenu du B-arbre vers un enfant alloué
lors d'une croissance. Fournissez le tampon de page de destination lorsque la base de données utilise
de l'espace réservé. Lors d'une contraction, l'opération suit l'unique enfant de la racine.
Si son contenu tient dans la racine, le résultat contient la racine de remplacement
et le numéro de page enfant à retirer. S'il ne tient pas, le résultat ne contient
aucune modification de page. Les écritures et retraits renvoyés doivent être appliqués
ensemble dans une transaction du pager. L'en-tête de base de données sur la page un et les pieds de page existants
restent à leurs emplacements physiques. Une extension VFS qui maintient des sommes de contrôle
ou des pieds de page authentifiés prend en charge toute modification requise par ces pieds de page.

Les opérations de curseur VDBE `op_insert` et `op_delete` écrivent les cellules
encodées d'une feuille matérialisée. Les insertions exigent une cellule complète au format sur page
de SQLite. Avant de remplacer la page, le rédacteur valide sa géométrie,
la position du curseur et l'espace disponible pour le résultat. La page un conserve son en-tête de base
de données et chaque page conserve son pied réservé. Une opération qui nécessite un
scindement (split), un nœud frère, une mise à jour de séparateur parent ou une modification de chaîne d'overflow renvoie une erreur et
laisse la page stockée intacte.

La conception du B-arbre respecte ces invariants.
- La profondeur du B-arbre ne dépasse jamais `log_minfanout(table_size)`.
- Après `balance()`, toutes les pages feuilles ont un remplissage ≥ min-local ou sont racines.
- Les chaînes d'overflow sont acycliques (vérifié par `l3_btree/overflow.vr`).
- L'ordre des cellules est total : `key(cell[i]) < key(cell[i+1])` selon la collation
  de la page.

**Catalogues qui épinglent le comportement.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Responsabilité.** Exécuter les programmes de bytecode émis par L5. Il s'agit d'une
machine virtuelle SSA à registres ; `core/database/sqlite/native/l4_vdbe/opcode.vr`
définit son jeu d'instructions.

**Modules dans `core/database/sqlite/native/l4_vdbe/`**

| Fichier | Rôle |
|---------|------|
| `program.vr` | Le conteneur `VdbeProgram` compilé — tableau d'opcodes, pool de constantes, table de paramètres, descripteurs de curseurs |
| `opcode.vr` | L'énumération `Opcode`. Chaque variante porte son registre opérande/cible de saut encodé en ligne |
| `register.vr` | Le type de valeur `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | La table de curseurs par instruction — N emplacements indexés par `cur_idx` ; assure la passerelle vers les curseurs L3 via `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Opérations de curseur VDBE adossées aux pages (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) au-dessus du `PageStore` L3 |
| `cursor_btree_dispatch.vr` | Répartiteur de curseurs double-backend (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) routant `CskBtree` vers `PageStore` et `CskEphemeral` vers le magasin de lignes |
| `interpreter.vr` | La boucle extraction-décodage-exécution pas à pas. `step(&mut VdbeState) → StepResult` renvoie `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Optimisation locale (peephole) au niveau bytecode ; inactive aujourd'hui |
| `mod.vr` | Ré-exports publics |

`ABS` préserve la classe de stockage des arguments entiers et réels. Pour le texte et
les blobs, il lit un préfixe décimal et renvoie un réel. Un argument sans
préfixe numérique donne `0.0`. SQL NULL produit NULL. La valeur absolue de
`-9223372036854775808` dépasse l'intervalle des entiers signés, l'instruction
signale donc `integer overflow`.

Les formes scalaires de `min` et `max` renvoient NULL si l'un des arguments est NULL.
Elles comparent les nombres, le texte et les blobs dans l'ordre des classes de stockage SQLite. Les comparaisons
d'entiers et de réels conservent tous les 64 bits entiers. Lorsque les valeurs sont égales,
`min` retient le dernier argument et `max` retient le premier. Par exemple,
`min(7, 7.0)` renvoie un réel et `max(7, 7.0)` renvoie un entier.

Les fonctions scalaires dans `builtins.string_fns` préservent l'intégralité de l'intervalle
signé 64 bits. Pour un registre entier contenant `-9223372036854775808`,
`sql_quote` renvoie le texte décimal et `length` renvoie 20, signe moins compris.
Dans `builtins.datetime_fns`, `date_fn` formate l'année précédant l'an zéro comme `-0001`.
Le format `%Y` dans `strftime` compte le signe dans sa largeur de quatre caractères
et formate cette année comme `-001`. Tant `%s` que `unixepoch` donnent `-1` pour
`1969-12-31 23:59:59.750`.

Le module autonome `ssa.builder` construit un graphe de flot de contrôle à partir d'instructions
typées. L'identifiant de valeur zéro est réservé, et la première valeur fraîche a l'identifiant
un. Une valeur expose son identifiant et sa sorte déclarée via `id()` et `kind()`.
`SsaProgram.value_count()` donne le prochain identifiant de valeur. Un bloc accepte des instructions phi
à son entrée, des instructions ordinaires dans son corps et un
terminateur, si bien qu'un bloc vide contribue une instruction à
`total_instr_count()`.

`Cfg.try_get_mut(id)` renvoie `None` pour un bloc hors du graphe.
`get(&id)` et `get_mut(&id)` requièrent un bloc existant. La finalisation d'un constructeur
vérifie chaque successeur et calcule les listes de prédécesseurs. Lisez-les via
`prog.graph().get(&id).predecessor_count()` et `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` lit les terminateurs courants et
suit les arêtes successeurs depuis l'entrée. Un bloc atteignable se domine lui-même.
`immediate_dominator(&id)` renvoie `None` pour l'entrée, un bloc inatteignable
ou un identifiant inconnu. Un bloc apparaît dans `frontier_of(&id)` lorsque `id` domine
l'un de ses prédécesseurs atteignables et ne domine pas strictement le bloc
lui-même. Une arête arrière peut placer un en-tête de boucle dans sa propre frontière. Les blocs
inatteignables et identifiants inconnus ont une frontière vide et ne dominent aucun bloc.

L'optimiseur SSA autonome, `ssa.optimizer.optimize_ssa(&mut prog)`, répète
l'élimination de code mort et le chaînage de sauts (jump threading) jusqu'à ce que les deux passes ne signalent aucune édition.
Les valeurs utilisées par les lignes de résultat, les callbacks, les conditions de branchement et les adresses de retour
maintiennent leurs définitions transitives en vie, y compris les entrées phi portées par les boucles.

Le chaînage de sauts replie une condition entière vers sa branche fausse pour zéro et sa
branche vraie pour toute autre valeur. Une condition nulle prend la branche fausse. Supprimer
une arête supprime également son entrée dans chaque phi du bloc de destination. Lorsque
les deux branches ciblent le même bloc, l'entrée partagée demeure. Le chaînage d'une chaîne
de sauts vide préserve le prédécesseur qui fournit chaque valeur phi.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` attribue des registres aux définitions SSA
et émet des destinations explicites pour les deux branches d'un saut conditionnel. Les entrées phi
sont copiées ensemble lorsque leur arête entrante s'exécute, y compris les arêtes arrière
qui échangent deux valeurs. Un opérande non défini ou une entrée phi manquante
interrompt l'abaissement. Le convertisseur rejette également les instructions qu'il ne peut exécuter,
notamment les sorties latérales de curseur, les opérations d'agrégation et les retours de sous-programme.

**Frontière montante.** `VdbeState` (compteur ordinal + banc de registres +
table de curseurs) ainsi que le pilote `step()`. L6 appelle `step()` et obtient
`Row(reg_start, n_cols)` pour chaque ligne de résultat.

**Forme de StepResult** (reflétée dans le catalogue `stmt_busy_api`) :

```verum
public type StepResult is
    | Done                       // OP_Halt(0) atteint
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // frontière de coroutine ; l'appelant ré-entre
    | ExecError(code: Int, msg: Text);
```

**Invariants.**
- L'interpréteur ne panique jamais sur un programme mal formé — les références de registres
  invalides / sauts hors limites renvoient `ExecError`.
- Un arrêt avec erreur annule toujours la transaction active (l'invariant
  réside dans le protocole d'acteur de L1).

**Catalogues qui épinglent le comportement.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — frontal SQL {#l5-sql-frontend}

**Responsabilité.** Transformer du texte SQL en un programme VDBE. Le pipeline
classique en six passes : **lexer → parser → AST → resolver → planner →
codegen**.

**Modules dans `core/database/sqlite/native/l5_sql/`**

| Fichier | Rôle |
|---------|------|
| `lexer.vr` | Lexeur DFA écrit à la main ; produit des `Token` avec position ; reconnaît mots-clés, identifiants, littéraux numériques, chaînes entre guillemets simples, identifiants entre guillemets doubles, crochets, paramètres (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | L'AST complet : `SqlStatement` (23 variantes : `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / etc.), `Expr` (19 variantes), `JoinClause` |
| `parser/stmt.vr` | Répartition des instructions de haut niveau |
| `parser/ddl.vr` | CREATE / DROP / ALTER (table, index, view, trigger) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, composé) |
| `parser/expr.vr` | Analyseur de Pratt pour les expressions ; la table de précédence reflète `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Curseur de jetons avec anticipation |
| `resolver.vr` | Résolution de noms : références de colonnes, alias de tables, consultation du schéma ; produit un AST entièrement résolu avec affinités et types de colonnes |
| `planner.vr` | Planificateur basé sur le coût. Choisit index vs balayage, ordre de jointure, stratégie de matérialisation. Reflète les catalogues `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Analyseur pur prédicat-vers-`AccessPlan` (`plan_access`, `full_scan_plan`, `RangeOp`) sélectionnant la recherche par rowid, la recherche sur index, le balayage par plage, le balayage couvrant ou le balayage complet avec prédicats résiduels recombinés |
| `plan_passes.vr` | Réécritures intégrées de `PlanNode` (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) et exécuteur de pipeline à point fixe |
| `cost_annotated.vr` | Enveloppes de plan annotées par le coût attachant des estimations de sélectivité et de nombre de lignes aux arbres `PlanNode` |
| `codegen.vr` | L'émetteur de code. Parcourt l'AST résolu et émet des opcodes avec cibles de saut relogeables |
| `compile.vr` | Pilote de pipeline de haut niveau — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Ré-exports publics |

`run_plan_passes(plan, standard_pipeline(), max_iter)` exécute les quatre réécritures
intégrées sur un `PlanNode` détenu. Il renvoie le plan résultant et un
`PlanPassReport`. Le rapport compte les balayages terminés (`iterations`), les appels
individuels de passe (`passes_run`) et les éditions signalées (`total_edits`). Un balayage sans
aucune édition termine l'exécution. La limite vaut huit balayages par défaut lorsque `max_iter`
est nul ou négatif. Par exemple, deux nœuds `DISTINCT` adjacents ayant la même
largeur de ligne deviennent un seul. Un `LIMIT` au-dessus de `DISTINCT` reste au-dessus, préservant
les lignes éligibles avant l'application de la limite.

`standard_pipeline()` renvoie un `List<PlanPass>`. Les variantes de `PlanPass`
nomment chaque réécriture intégrée, et `PlanPass.Custom` accepte un `PlanPassFn`
synchrone. Les deux implémentations standard de `PlanPassSequence`
acceptent un `List<PlanPass>` ou un `List<PlanPassFn>`. Chaque passe consomme le
`PlanNode` courant et renvoie le plan suivant accompagné de son nombre d'éditions.

Pour une liste de fonctions, donnez au callback son type `PlanPassFn` avant de
construire la liste. Cette passe signale sept éditions à chaque appel, de sorte que la
limite de deux balayages donne quatorze éditions signalées.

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

Lors du filtrage par motif sur `Expr.ELit(SqlLiteral.LInt(value))` via une référence partagée,
`value` désigne la charge utile entière. Utilisez `*value` pour la lire. Par exemple,
un plan contenant les lignes `3` et `8` conserve `8` dans la deuxième ligne après l'élimination
d'un `DISTINCT` redondant. Sur macOS natif, utiliser directement la référence dans une expression
arithmétique telle que `value + 0` peut produire un résultat incorrect.

L'API `planner_cost` accepte des observations pour des colonnes individuelles. Créez
un `TableStats` avec `table_stats_default(table_name, row_count)`, puis appelez
`record_column_distribution(column_name, distinct, null_rows)`. Les deux compteurs
doivent être positifs ou nuls. Le nombre de NULL peut atteindre le nombre de lignes de la table, et le
nombre de valeurs distinctes peut atteindre le nombre de lignes non NULL. Des compteurs invalides renvoient
`false` et conservent les mesures précédentes. Les estimations d'égalité utilisent
l'inverse d'un décompte distinct positif. Un décompte distinct manquant ou nul
utilise l'estimation par défaut de 0,1. Les modules frères sous `planner_cost`
fournissent des estimateurs de coût `AccessMethod` (`cost` : balayage complet,
recherche par rowid, recherche sur index, plage d'index, index couvrant), des
combinateurs de sélectivité de prédicats (`selectivity` : `estimate`,
`and_select`, `or_select`, `not_select`, `estimate_conjunction`), des
ordonnanceurs de jointures gloutons et par programmation dynamique pour petit N
(`join_order` : `greedy`, `dp_choose`), ainsi que des arbres de plan de requête
structurés (`explain` : `ExplainBuilder`). Le compilateur SQL crée actuellement un
catalogue de statistiques vide pour chaque compilation.

Pour les échantillons STAT4 triés, `Stat4Histogram.estimate_lt(key)` renvoie le
nombre enregistré de lignes strictement inférieures à une clé d'échantillon exacte. Entre deux
échantillons, il utilise le nombre de lignes inférieures ou égales à l'échantillon précédent.
`estimate_range(lo, hi)` inclut la borne inférieure et exclut la borne supérieure.

Sur une table à rowid, une égalité sur `rowid`, `_rowid_`, ou `oid` non masqué
peut utiliser une recherche par rowid. Une unique colonne `INTEGER PRIMARY KEY` sert également d'alias
au rowid. SQLite fait correspondre ces identifiants sans tenir compte de la casse ASCII.
Lorsqu'un index fournit une partie d'une condition `WHERE`, le planificateur d'accès conserve
les expressions SQL restantes dans l'ordre du source, y compris leurs opérateurs,
noms de colonnes qualifiés et sous-requêtes.

**Frontière montante.** `VdbeProgram` (un programme VDBE complet) plus
`CompileError` (diagnostics structurés).

**Catalogues qui épinglent le comportement.** `numeric_literal_parser_api`,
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

### Descripteurs de contraintes {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` définit les enregistrements de schéma
pour CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY et les colonnes générées.
Leurs champs sont publics. Utilisez `constraint_set_new()` pour commencer avec des listes de
contraintes vides et une clé primaire absente. Un descripteur CHECK, NOT NULL, UNIQUE ou
PRIMARY KEY créé par son constructeur démarre avec `OcAbort`.
Définissez son champ `on_conflict` pour sélectionner une autre politique.

Le module `constraints.conflict` analyse les cinq noms de politique ASCII
sans tenir compte de la casse. Un nom inconnu produit `Maybe.None`.
`decision_for` associe ABORT et FAIL à une erreur d'instruction, IGNORE à une ligne
ignorée, REPLACE à un remplacement et ROLLBACK à une annulation de transaction.
Le module frère `constraints.enforce` expose `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` et
`enforce_foreign_key`, renvoyant `Maybe.None` lorsque la contrainte est satisfaite ou
`Maybe.Some(ViolationDecision)` acheminé selon la politique `OnConflict` du
descripteur (et `OcAbort` pour les clés étrangères).

### Opérations ALTER TABLE {#alter-table-operations}

`core.database.sqlite.native.alter` sépare la validation du schéma de l'exécution.
Construisez l'instantané de validation avec `validator.snapshot_new()`, `column_shape`
et `table_shape`. Marquez une table peuplée avec `mark_non_empty()` afin que la validation
puisse rejeter l'ajout d'une colonne `NOT NULL` sans valeur par défaut.

Passez une opération issue de `op` à `engine.engine_new`. À chaque `step`, fournissez
l'instantané et un exécuteur SQL. Le moteur met les noms de tables et de colonnes entre guillemets, en doublant
les guillemets imbriqués. Son exécuteur renvoie `Maybe.None` en cas de succès ou
`Maybe.Some(message)` en cas d'échec. Une exécution réussie produit un delta de schéma.
Un échec de validation saute l'exécution, et un moteur terminal ignore les étapes suivantes.
L'exécuteur détermine quelles instructions SQL la base de données accepte.

Pour un rapport d'impact, passez un delta et une liste de valeurs `delta.dependent_object`
à `delta.report_for`. Le rapport expose le nombre d'objets affectés
et enregistre les suggestions de réécriture avec `add_hint` et `rewrite_hint_count`.

### Requêtes par plage R-tree {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` fournit un index spatial autonome en mémoire.
Créez un arbre avec `tree.rtree_new(dimensions)` pour une à cinq
dimensions. Insérez un identifiant de ligne avec une boîte de même dimension. Une insertion
avec une dimension incompatible ou une boîte vide échoue avant que l'arbre ne soit modifié.

`search(&box)` renvoie les identifiants de ligne dont les boîtes chevauchent la sonde, y compris les boîtes
qui touchent sa frontière. L'index maintient la boîte englobante de chaque enfant
lorsque des nœuds sont scindés ou que des lignes sont supprimées. Une requête construite à partir de prédicats
de coordonnées fournit des candidats. Par exemple, une ligne devant commencer à 1 ou moins et se terminer
à 10 ou plus doit contenir 1. Une sonde en 1 trouve des candidats, et l'appelant
vérifie les deux extrémités avant d'accepter une ligne. Des bornes incompatibles sur la même
extrémité produisent un résultat vide.

### Table virtuelle à index inversé FTS5 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` implémente la pile de recherche plein
texte sur table virtuelle répartie en sept modules :

- **`tokenizer`** — protocole `Fts5VtabTokenizer` et quatre tokenizers intégrés :
  `simple_tokenizer` (découpage sur la ponctuation ASCII + mise en minuscules),
  `porter_tokenizer` (racinisation par suffixes), `unicode61_tokenizer` (sensible
  à l'UTF-8 avec suppression optionnelle des signes diacritiques) et
  `trigram_tokenizer` (3-grammes chevauchants pour la recherche de sous-chaînes).
- **`segment`, `index` et `merger`** — segments immuables triés `(term → posting_list)`
  (`segment_from_tokens`, `segment_lookup`, `segment_merge`) organisés en niveaux
  au sein de `Fts5Index` (`add_document`, `lookup` inter-segments), avec
  `compact_step` et `compact_to_fixpoint` qui promeuvent les niveaux pleins afin
  de borner la dispersion des recherches.
- **`query`, `dml` et `functions`** — analyseur syntaxique à descente récursive
  et exécuteur `MATCH` (`term`, expressions entre guillemets, `AND`, `OR`, `NOT`,
  `NEAR(N)`) avec calcul de pertinence BM25 (`rank_bm25`, `bm25_for_row`),
  extraits `highlight` / `snippet` et récupération via `TombstoneSet` à l'aide de
  `delete_row` et `optimize`.

## L6 — session {#l6-session}

**Responsabilité.** État par connexion — le fichier VFS ouvert, le descripteur de
pager, le cache de schéma, l'état de transaction, le cache d'instructions préparées.

**Fichiers sélectionnés dans `core/database/sqlite/native/l6_session/`**

| Fichier | Rôle |
|---------|------|
| `connection.vr` | Agrégat `SqliteNativeConnection` : `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + ensemble de pragmas par connexion |
| `statement.vr` | `PreparedStatement` détient le programme compilé, l'état d'exécution et les liaisons de paramètres |
| `statement_lifecycle.vr` | Lier des valeurs, parcourir les lignes pas à pas, inspecter leurs colonnes, réinitialiser ou finaliser une instruction |
| `sql_value.vr` | Valeurs de classe de stockage `SqlValue` de première classe, étiquettes `ColumnType`, coercitions de types SQLite et utilitaires UTF-16 |
| `sqlite_schema_parser.vr` | Décode les lignes à cinq colonnes de `sqlite_schema` en entrées de catalogue `TableMeta` et `IndexMeta` |
| `statement_cache.vr` | Cache LRU borné d'instructions préparées indexé par le texte SQL et invalidé par la génération de `SchemaCache` |
| `schema_cache.vr` | Catalogue en mémoire des tables / index / déclencheurs / vues ; reconstruit lors du DDL ; instantané par transaction |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — synchronise les positions des curseurs entre transactions multi-instructions |
| `mod.vr` | Ré-exports publics |

Chaque connexion détient ses callbacks de transaction et de ligne. Un hook de validation (commit) peut
renvoyer `CdAbort(reason)`. La connexion annule la transaction, appelle son hook d'annulation (rollback)
une fois et renvoie `IoFailure(reason)` à l'appelant. Une connexion dont l'emplacement de commit
est vide poursuit la validation.

`UpdateHook.on_update(op, db, table, rowid)` prend possession des noms de base de données
et de table. La passerelle L6 délivre les modifications enregistrées lorsqu'une instruction
terminée publie ses lignes. Un enregistrement opaque dans
`hooks_api.engine.HooksEngine` stocke un descripteur numérique de données utilisateur.
`install` renvoie le descripteur précédent pour ce type d'événement. Le répartiteur
accepte un registre `HookCallbacks` contenant des objets de callback exécutables.

Chaque connexion possède un registre sensible à la casse pour les données d'extension. Utilisez
`connection.registry_mut().client_data_mut()` pour enregistrer un descripteur `Int64` nommé
avec `sqlite3_set_clientdata(name, handle, destructor)`. Le destructeur
est une fonction optionnelle `fn(Int64)`. Remplacer un descripteur, effacer son nom ou libérer
la connexion appelle ce destructeur une fois avec le descripteur libéré. Passer
zéro efface le nom. `sqlite3_get_clientdata` renvoie zéro pour un nom
manquant. Les nouveaux enregistrements signalent les erreurs d'allocation à l'appelant.

`load_schema_from_rows` charge les entrées de tables et de vues à partir des lignes à cinq colonnes
de `sqlite_schema`. Il analyse l'instruction CREATE stockée, vérifie le
nom et la sorte de l'objet, et exige une page racine positive pour une table et
zéro pour une vue. Les tables conservent leurs colonnes analysées, clés primaires et DDL
sous le nom de schéma fourni. Une instruction mal formée ou une entrée de catalogue
incohérente incrémente le compteur d'erreurs d'analyse du rapport.

Les liaisons positionnelles commencent à un. `step_one` renvoie `SoRowReady` lorsqu'une
ligne est disponible. Lisez ses colonnes indexées à partir de zéro avant l'étape suivante.
`column_value` renvoie un registre nul en dehors de cette fenêtre ou pour un
index invalide. Les noms de colonnes et types déclarés sont disponibles avant
l'exécution pas à pas. Les indices de métadonnées invalides renvoient du texte vide.

`reset(&mut stmt, false)` rembobine l'exécution et conserve les valeurs liées.
`reset(&mut stmt, true)` les réinitialise à SQL NULL. `finalize` libère
l'état d'exécution et les liaisons. Les opérations ultérieures de liaison, réinitialisation et finalisation
renvoient `LeAlreadyFinalized`, et `step_one` renvoie
`SoErrored`.

`next_stmt.StmtList` suit les descripteurs d'instructions actifs dans l'ordre d'enregistrement.
Zéro est réservé. `sqlite3_next_stmt(&list, 0)` renvoie le premier descripteur,
et passer le dernier descripteur ou un descripteur inconnu renvoie zéro. La finalisation
d'un descripteur préserve l'ordre des autres. `walk_all` visite chaque descripteur
actif une fois.

`iter.collect_all` passe le descripteur d'instruction au callback de ligne et
renvoie les compteurs via `rows_yielded()`, `steps_taken()` et `busy_count()`.
Un résultat occupé met fin à cette tentative de collecte. Faire avancer un `StmtCursor` terminal
renvoie `RawMisuse` sans appeler l'hôte à nouveau.

`ViewStore.lookup` renvoie une définition de vue détenue. La modification de ses alias
laisse la définition stockée intacte. `if_not_exists` préserve la première
définition en cas de doublon, et `names()` liste les vues dans l'ordre d'insertion.
`BuildManifest.has_feature` vérifie le nom exact de fonctionnalité enregistré dans le
manifeste. `core.database.sqlite.native.distribution.features.feature_lookup` accepte les variantes de casse ASCII.

Le module `limits` fournit un suivi de quotas pour les appelants qui déclarent leur consommation.
Passez une dimension, un plafond et une politique à `policy_config`, puis enregistrez la
configuration avec `LimitTracker.configure`. Une valeur égale au plafond est
autorisée. Au-dessus du plafond, une politique permissive enregistre et autorise chaque dépassement,
une politique stricte le refuse, et une politique d'avertissement souple avertit une fois avant de
refuser les dépassements suivants dans cette dimension. La reconfiguration préserve la
valeur courante et le compteur de dépassements. `reset_running_values` efface les totaux d'utilisation.
`rearm_soft_warn` efface les compteurs de dépassements pour les dimensions à avertissement souple.
Les deux opérations préservent le journal des dépassements.

Le catalogue `attach_detach_api` suit les schémas auxiliaires en mémoire.
Passez une directive détenue à `AttachEngine.attach`. La recherche avec `get` et
le détachement avec `detach` utilisent la même comparaison insensible à la casse ASCII.
Une recherche réussie emprunte l'alias, le nom de fichier et le drapeau URI d'origine.
Les noms `main` et `temp` sont réservés. Les opérations rejetées préservent
le catalogue et ses compteurs.

Le module `hash_api.table` associe des noms d'identifiants à des descripteurs `Int64`.
Il convertit en minuscules les lettres ASCII A–Z avant chaque opération de table associative et préserve
tous les autres caractères. `find_value` et `remove` renvoient `Maybe<Int64>`,
de sorte qu'un zéro stocké soit distinguable d'une clé absente. Le remplacement d'un
descripteur laisse le compteur d'insertions inchangé. Une suppression réussie
incrémente le compteur de suppressions une fois.

**Mode de transaction.** `TxState` suit `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Les transitions correspondent à la sémantique classique de SQLite :

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (réserve le verrou d'écriture)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (acquiert le verrou exclusif)
Deferred    ──1re écriture───▶ Immediate
Immediate   ──modif. schéma──▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Catalogues qui épinglent le comportement.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — API publique {#l7-public-api}

**Responsabilité.** La fine façade que voit une application. Associe les erreurs L6
à des `DbError` destinées à l'utilisateur, détient les portes de capacités
(`CmRead` / `CmWrite` / `CmAdmin`), et fournit les raccourcis ergonomiques
`execute` / `query_first_row` / `query_all` par-dessus le cycle
prepare-step-finalize.

**Fichiers.** `core/database/sqlite/native/l7_api/`.

| Fichier | Rôle |
|---------|------|
| `database.vr` | Agrégat `Database` ; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*` ; la surface de haut niveau |
| `transaction.vr` | Descripteur affine `SqliteTransaction` et `TxKind`. L'opération à portée `Database.with_transaction` et sa session vivent dans `database.vr`. |
| `backup.vr` | Sauvegarde en ligne — descripteur affine `BackupSession`, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook`, et `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | `pragma_get` / `pragma_set` typés sur `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }` ; enveloppes typées `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | E/S BLOB incrémentales — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, constructeurs en mémoire et sur fichier, et restriction de capacité |
| `hook_registry.vr` | Registre de callbacks indépendant avec plusieurs abonnés par événement |
| `capability.vr` | `ReadCap`, `WriteCap` et `AdminCap` |
| `mod.vr` | Ré-exports publics |

`hook_handle_registry_new()` crée un registre indépendant. Chaque enregistrement
renvoie un descripteur rattaché à ce registre. `is_live` et `unregister` rejettent
les descripteurs provenant d'un autre registre même lorsque les deux ont attribué le même numéro d'emplacement pour
le même événement. Retirer un abonné laisse les autres descripteurs valides. Les callbacks de
validation s'exécutent dans l'ordre d'enregistrement et tout veto annule la décision combinée.

`open_memory_readonly()`, `open_memory_readwrite()` et `open_memory_admin()`
renvoient des connexions typées avec accès en lecture, écriture et administration,
respectivement. Les équivalents sur fichier sont `open_typed_readonly(path)`,
`open_typed_readwrite(path)` et `open_typed_admin(path)` dans `l7_api`.
Un administrateur peut appeler `demote_to_write()` ou
`demote_to_read()`. Un rédacteur peut appeler `demote_to_read()`. Chaque appel consomme
la connexion et préserve sa session avec le mode plus restreint. Un emprunt partagé
`as_untyped()` expose le même mode à `ensure_writable()` et
`ensure_admin()`. Une connexion en lecture renvoie `NotWritable` et `NotAdmin`
depuis ces gardes. Une connexion en écriture passe la garde d'écriture et renvoie
`NotAdmin` depuis la garde d'administration.

**Frontière montante.** `Database`, `PreparedStatement`, `SqliteTransaction` (réexporté en tant que `Transaction` par `core.database.sqlite`),
`BackupSession`, `PragmaValue` et `SqliteApiDbError` ; les huit protocoles de hooks
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) résident dans
`core.database.sqlite.native.ext.hooks`.

Le catalogue `open_v2.target.parse_target(filename, uri_enabled)` classe
un nom vide comme temporaire et le nom exact `:memory:` comme en mémoire. Avec la
gestion des URI activée, un préfixe `file:` en minuscules sélectionne une URI. La cible
renvoyée conserve son texte UTF-8 d'origine, y compris les séquences d'échappement et les paramètres de requête.
`filename_api.filename.new_handle(path)` construit les noms de fichiers annexes conventionnels.
Les accesseurs `sqlite3_filename_*` dans `filename_api.engine` renvoient du texte détenu
qui reste utilisable après la sortie de portée du descripteur.
[Noms de fichiers URI SQLite](https://www.sqlite.org/uri.html) · [Cibles d'ouverture](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` reconnaît les trois modes d'accès
SQLite `SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE` et
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Les autres combinaisons de ces
trois bits renvoient `AmInvalid`. `open_v2.flags.is_valid` rejette également les options
de mutex ou de cache mutuellement exclusives. Un `OpenResult.OrOpened` expose les
champs `handle` et `target`. Un `OpenResult.OrFailed` expose le code étendu
`code` et la raison `reason`. `result_extended_code` renvoie zéro en cas de succès et
le code étendu numérique en cas d'échec. [Drapeaux d'ouverture SQLite](https://www.sqlite.org/c3ref/open.html)

Les accesseurs `filename_api.engine.sqlite3_uri_boolean` et `sqlite3_uri_int64`
renvoient la valeur par défaut de l'appelant pour une clé manquante. L'accesseur entier
accepte les valeurs décimales signées jusqu'aux deux limites de `Int64` ainsi que les mots
hexadécimaux tels que `0xffffffffffffffff` (−1). Les valeurs invalides ou en dépassement renvoient
la valeur par défaut. L'accesseur booléen reconnaît `yes`, `true`, `on`, `no`,
`false` et `off` quelle que soit la casse ASCII. Lorsque le texte commence par un
chiffre, le catalogue suit sa cible de compatibilité SQLite 3.45.0 et teste
l'octet de poids faible d'un préfixe entier positif ou nul qui tient dans un `Int32`. Un préfixe
numérique en dépassement donne false. Par exemple, `22tail` est true et `256` est false. Le décodeur
autonome `uri_param_decode_api.decoder` utilise les mêmes conversions.
[Valeurs de paramètres URI SQLite](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` associe des noms de schémas à des adresses
de fichiers opaques fournies par l'appelant. Un enregistrement en doublon préserve
l'adresse d'origine. La recherche renvoie un descripteur détenu dont `file_ptr()` vaut zéro pour
un schéma inconnu ou une adresse zéro enregistrée. Retirer un enregistrement laisse
les valeurs de descripteurs précédemment renvoyées intactes. Le VFS contrôle la durée de vie de
l'objet fichier sous-jacent. [Registre d'objets fichiers](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

Le catalogue `schema_version_api.engine.VersionEngine` modélise le cookie de
schéma, la version utilisateur et l'identifiant d'application comme des mots d'en-tête signés sur 32 bits.
`bump_schema_version()` comptabilise une modification de schéma accessible en écriture dans `ddl_commits()`.
Le cookie reboucle de 2147483647 à −2147483648. Un moteur en lecture seule préserve
les trois mots et renvoie `SoReadOnly` depuis les deux mutateurs. En mode écriture,
un entier hors limites passé à `set_user_version` ou `set_application_id`
stocke zéro, conformément à l'affectation PRAGMA décimale de SQLite.
[En-tête de base de données SQLite](https://www.sqlite.org/fileformat2.html#the_database_header)

Les modules autonomes `bind_blob_v2.engine` et `bind_text_v2.engine` suivent la
spécification enregistrée à chaque emplacement de paramètre indexé à partir de un. Dans les deux moteurs,
`bound_size(index)` renvoie `Some(0)` pour une valeur liée de longueur nulle et
`None` pour un emplacement vide ou hors limites. Pour le texte, une longueur enregistrée de
`-1` demande une terminaison NUL. Une nouvelle liaison remplace cet emplacement, et
`clear(index)` efface uniquement cet emplacement. Une liaison rejetée incrémente
`rejection_count()` et préserve la liaison précédente.

Le module autonome `bind_zeroblob.engine` stocke la taille de chaque BLOB rempli de
zéros selon son indice de paramètre commençant à un. `bound_size(index)` renvoie
`Some(0)` pour un BLOB vide et `None` après l'effacement de ce paramètre.
Une taille négative signée sur 32 bits lie un BLOB vide. Avec une taille sur 64 bits,
`bind_with_budget` vérifie la limite de longueur courante de la connexion avant de
remplacer la liaison. Une requête trop grande renvoie `SQLITE_TOOBIG`
et préserve la valeur antérieure.

La file autonome dans `core.database.sqlite.native.unlock_notify` suit
quelles connexions attendent chaque bloqueur. Enregistrez une demande avec
`UnlockNotifyEngine.sqlite3_unlock_notify`. Elle renvoie zéro en cas de succès et
six (`SQLITE_LOCKED`) si la demande créerait un cycle d'attente. Passer
`cancel_request(blocked)` supprime l'enregistrement de cette connexion.
`blocker_released` supprime tous les enregistrements pour ce bloqueur et renvoie
leur nombre. Les enregistrements pour d'autres bloqueurs restent en file d'attente.

Sur macOS, le code natif peut renvoyer une valeur `sqlite3_value_int64` incorrecte après
avoir défini le sous-type et les drapeaux de liaison sur une valeur entière. Une séquence de
requêtes de nom de schéma, nom de fichier et lecture seule sur un `DbHandle` autonome
peut également interrompre le programme natif. L'interpréteur renvoie la charge utile
entière et achève ces requêtes de schéma.

Le compteur de connexion autonome dans `core.database.sqlite.native.changes.counter`
enregistre les écritures terminées avec `record_statement(direct_rows)`. Utilisez
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)` pour inclure les
écritures de déclencheurs et de clés étrangères dans le total. Une lecture
laisse intact le compteur de la dernière instruction terminée. Une mise à jour ultérieure qui
affecte zéro ligne le met à zéro. Utilisez `sqlite3_changes64` et
`sqlite3_total_changes64` du module frère `engine` pour les compteurs dépassant
l'intervalle des entiers signés sur 32 bits. `snapshot_of` capture ensemble le compteur d'instruction,
le total et le dernier rowid inséré. [Compteurs d'instructions SQLite](https://www.sqlite.org/c3ref/changes.html)
et [totaux de connexion](https://www.sqlite.org/c3ref/total_changes.html).

Les collecteurs autonomes dans `core.database.sqlite.native.status` acceptent
des événements et des mesures de leur appelant. `ProcessStatus.note_allocation`
prend la taille demandée et la taille facturée par l'allocateur. La libération de
cette allocation réduit à la fois les octets utilisés et le décompte en cours.
Lire et réinitialiser un compteur de processus renvoie son ancien pic et démarre
l'intervalle suivant à la valeur courante. Les pics de requêtes d'allocation et de profondeur d'analyseur
démarrent leur intervalle suivant à zéro. [Compteurs de processus SQLite](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

Le modèle d'allocation dans `core.database.sqlite.native.free_api` renvoie des
descripteurs opaques. `FreeEngine.sqlite3_msize` lit la taille demandée d'un descripteur.
`FreeEngine.snapshot()` renvoie les octets en cours, les allocations réussies,
les libérations et les redimensionnements dans cet ordre. Un redimensionnement qui dépasse la limite stricte
configurée préserve le descripteur d'origine et sa comptabilité.

Le modèle par connexion dans `core.database.sqlite.native.db_release_memory_api`
compte à la fois les emplacements lookaside occupés et les octets libérables du cache de pages.
`DbReleaseEngine.sqlite3_db_release_memory()` draine les deux. Lisez le
nombre cumulé d'octets avec `released_bytes()`. Un second drainage laisse le
compteur inchangé jusqu'à ce que davantage de mémoire devienne disponible.

Le modèle de vérification `cksm_file` enregistre le résultat d'un contrôle de page.
`CksmEngine.verification_status()` emprunte le dernier statut. Passez-le à
`status.is_ok` ou `status.corrupt_count` pour vérifier l'issue. Un rapport
avec des pages corrompues renvoie `SQLITE_CORRUPT` (11) et enregistre ces pages.

Le moteur autonome `deserialize` rejette une image vide ou une
taille de page négative ou nulle. Sur une image non vide avec une taille de page positive,
le drapeau lecture seule prévaut sur le drapeau redimensionnable.

La politique de tas dans `core.database.sqlite.native.soft_heap` suit les octets en cours
une seule fois. Un seuil souple déclenche un callback de récupération. L'allocation
peut tout de même réussir lorsque le callback ne libère rien. Un seuil strict refuse
une allocation qui le dépasserait après récupération. En cas de refus, l'utilisation en cours diminue du nombre d'octets effectivement récupérés.

Dans `memory_stats.engine`, `sqlite3_memory_highwater(&mut counter, true)` renvoie le
pic précédent et le réinitialise à l'utilisation courante. Un argument négatif passé à l'un ou l'autre
des mutateurs de limite de tas lit la limite courante. [Limites de tas SQLite](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
et [statistiques d'allocateur](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` suit un budget d'octets
fourni par l'appelant. Créez un `ReleaseEngine` avec `engine.new_engine()`
et définissez ses octets disponibles avec `set_reclaimable`. Un budget négatif devient
zéro. `request.from_int` crée une requête et traite les valeurs négatives ou nulles comme
zéro. `sqlite3_release_memory(&request)` renvoie le
minimum entre les octets demandés et disponibles et déduit ce montant
du budget. `released_bytes()` indique le cumul des octets libérés.
`call_count()` inclut les requêtes qui libèrent zéro octet.

Avec 50 octets disponibles, une requête de zéro libère zéro octet. Une requête suivante
de 20 octets libère 20 octets et en laisse 30 disponibles.

`DbStatus.read` renvoie une paire. Les succès d'allocation lookaside et les deux
motifs d'échec apparaissent dans sa seconde composante. Les succès, échecs et écritures
du cache du pager apparaissent dans sa première composante. `read_and_reset` efface
le compteur d'événements sélectionné et renvoie sa valeur précédente. Une lecture mémoire
continue d'indiquer le décompte d'octets en direct. Pour les huit sélecteurs d'événements dans
`StmtStatus`, les deux méthodes renvoient un compteur unique. Réinitialiser le compteur de tri
laisse intact le compteur d'exécutions. [Compteurs de connexion SQLite](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
et [compteurs d'instructions préparées](https://www.sqlite.org/c3ref/stmt_status.html).

L'enregistreur en mémoire dans `core.database.sqlite.native.session.recorder`
renvoie un `ChangeSet` depuis `take_changeset()` et démarre un nouvel ensemble.
`entries()` emprunte les événements enregistrés dans l'ordre. Chaque `Change` expose son
opération, nom de table, clé primaire, ainsi que ses anciennes et nouvelles valeurs de colonnes.
`iter()` renvoie une liste d'événements détenue de façon indépendante.

Passez un résolveur de conflits mutable à `session.apply.apply` pour traiter un
ensemble de modifications. Les callbacks de stockage et le résolveur empruntent chaque événement dans
l'ordre d'enregistrement. Un résolveur avec état peut conserver le nom de table ou un instantané
détenu et l'inspecter après que l'ensemble de modifications soit sorti de portée. Le
rapport compte les événements appliqués, ignorés et remplacés. Chaque décision enregistre
ce qu'il est advenu de cet événement, y compris son omission. Un abandon s'arrête avant
l'événement suivant.

Le producteur de réplication maintient une boîte d'envoi distincte pour chaque réplica
enregistré. Acquitter une position en file retire son préfixe de cette
boîte d'envoi. Une position future est refusée. Drainer un réplica laisse les
autres disponibles pour leurs propres consommateurs. Le consommateur enregistre la
position et l'époque après le succès de l'applicateur de pages fourni, afin qu'une écriture
échouée puisse être réessayée. Les modules frères de réplication définissent les transitions
de promotion de `ReplicationRole` (`Primary ↔ Standby`, `Replica → Primary`,
`Standby → Primary | Replica`, avec `Witness` verrouillé), la validation de la
poignée de main (`protocol.validate_hello`) et le suivi de la gravité du retard en
trames et en temps (`lag.LagTracker`).

Le module `patch.from_changeset` de la session projette les colonnes mises à jour dans des cellules
de correctif. Une cellule contenant `None` préserve la valeur stockée. Une cellule
contenant `Some(Register.RNull)` écrit SQL NULL. Dans `session.combinator`,
`invert` inverse l'ordre des événements et échange les anciennes et nouvelles valeurs de lignes,
tandis que `concat`, `strip_table` et `filter` composent, élaguent et filtrent par prédicat
les ensembles de modifications en mémoire.

Les fonctions SQL définies par l'utilisateur et les extensions cog chargeables résident sous
`core.database.sqlite.native.ext` : `fn_flags` fournit `flags_default`,
`flags_pure` (déterministe + inoffensif) et `flags_random` (direct uniquement) ;
`scalar` définit `ScalarFn` et `ClosureScalar` ; `aggregate` définit
`AggregateFn` avec le type associé `type State` (`CountAll`, `SumInt`, `MaxInt`,
`Concat`) ; `window` définit `WindowFn` sensible au cadre (`RowNumber` et
`WSum` glissant prenant en charge `step_forward` et `step_back`) ; et `loadable.LoadGate`
protège les points d'entrée d'extension cog Verum derrière un commutateur d'activation explicite.

Les fonctions SQL intégrées résident aux côtés de L4/L5 sous
`core.database.sqlite.native.builtins` : `registry` constitue l'autorité unique
des codes filaires (`ScalarKind`, `kind_code`/`kind_from_code`, `kind_from_name`,
`Arity`, `AggregateKind`), et `dispatch.eval_scalar` achemine les opcodes VDBE
`ScalarFn` via des appels qualifiés vers `string_fns`, `numeric_fns`, `math_fns`,
`meta_fns` et `datetime_fns`, aux côtés d'`aggregate_fns`, `window_fns` et
`json_fns`/`json_path`. Les commutateurs de fonctionnalités à la compilation et
les métadonnées de version résident sous `distribution/{version, features, manifest}`
(avec `ENABLE_LOAD_EXTENSION` désactivé par défaut), tandis que les tables
virtuelles intégrées (`vtabs/{protocol, index_info, registry, generate_series,
csv, dbstat, json_each, pragma_table, rtree}`) implémentent le protocole de
curseur synchrone au-dessus de `Register`.

Les applications peuvent également enregistrer des mesures dans un `MetricRegistry` issu de
`core.database.sqlite.native.observability.registry` (à l'aide de `MetricObsCounter`,
`MetricObsGauge` et `MetricObsHistogram` à compartiments de latence issus de `metric`). Le
module frère `exporter` fournit `prometheus()` (format texte d'exposition Prometheus),
`json_lines()` (un objet JSON par métrique, préservant les guillemets, barres obliques
inverses, caractères de contrôle et Unicode), ainsi que `otlp()` / `otlp_export`
(enregistrements structurés `OtlpDataPoint`). Pour la corrélation de spans,
`observability.span` fournit `TraceCtx`, `TracingSpan` et `BufferingSink`.

### Déclencheurs, sauvegarde en ligne et simulation déterministe {#triggers-backup-dst}

Trois sous-systèmes supplémentaires modélisent les politiques de cycle de vie à
l'exécution à côté de la pile centrale L0–L7 :

- **Déclencheurs (`core.database.sqlite.native.triggers`)** — `spec` modélise
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) et `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) aux côtés des prédicats
  `has_old_row` / `has_new_row` ; `store.TriggerStore` indexe et supprime les
  déclencheurs par table sans tenir compte de la casse ; et `fire` applique les
  règles de consultation `OLD`/`NEW` de `RowBinding`, la sémantique de conflit
  `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` et les limites de profondeur de
  récursion (`check_fire`).
- **Sauvegarde en ligne (`core.database.sqlite.native.backup`)** — `state.BackupEngineHandle`
  suit les transitions de copie de pages `BpInitialised → BpStreaming → BpDone | BpFailed`
  avec retour arrière `record_reread()` lorsque des écritures concurrentes
  salissent des pages déjà copiées ; `policy` fournit les stratégies de régulation
  `UnlimitedThrottle`, `BoundedPagesThrottle` et `AdaptiveThrottle` ; et
  `progress.ProgressTracker` émet des instantanés débit/ETA ainsi que des résumés
  `render` sur une seule ligne.
- **Simulation déterministe (`core.database.sqlite.native.dst`)** — `seed.DstSeed`
  (xoshiro256** amorcé par SplitMix64), `op.DbOp` / `DstOpStream`,
  `fault.FaultSchedule` (sites de pannes recherchés par dichotomie avec priorité
  de `FaultPowerLoss`), `generator.DstGenerator`, `oracle.Oracle` de
  durabilité/atomicité (`oracle_replay`), `harness.DstHarness` (calcul de coupe
  de durabilité et troncature après plantage) et `bridge.drive` (`op_to_sql` et
  pilote de rejeu indépendant du stockage). Tant que l'injection de pannes VFS au
  niveau du pager et le redémarrage électrique sur fichier ne sont pas en place,
  `dst.bridge` fonctionne en mode rejeu d'exécution plutôt qu'en vérification
  complète de récupération après plantage sur disque.

### Vues, statistiques, intégrité, vacuum et oracle différentiel {#maintenance-and-differential-subsystems}

Cinq sous-systèmes supplémentaires en pur Verum prennent en charge les vues de schéma,
les statistiques du planificateur de requêtes, la maintenance de la base de données et les
tests inter-moteurs :

- **Vues (`core.database.sqlite.native.views`)** — `spec.ViewDef` enregistre
  le SQL de la vue, la portée temporaire/schéma et l'arité optionnelle des alias
  de colonnes ; `store.ViewStore` assure l'enregistrement par connexion avec rejet
  des doublons (`VseDuplicateName`) ou idempotence `IF NOT EXISTS`, recherche,
  listage des noms et sémantique de suppression.
- **Statistiques du planificateur (`core.database.sqlite.native.statistics`)** — `stat1`
  modélise les tables de préfixes dupliqués `sqlite_stat1` (`Stat1Row.distinct_keys`,
  `is_unique_prefix`, recherche `Stat1Table`) ; `histogram` implémente les histogrammes
  d'échantillons cumulés `sqlite_stat4` (`Stat4Histogram.estimate_eq`/`estimate_lt`/
  `estimate_range`) ; `analyze.AnalyzeEngine` pilote la machine à états par table
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone` ;
  et `selectivity` convertit les prédicats `PredicateShape` en ratios bornés à
  `[0.0, 1.0]` avec `combine_and`/`combine_or`.
- **Vérification d'intégrité (`core.database.sqlite.native.integrity`)** — `error`
  définit une taxonomie `IntegrityError` à 15 variantes regroupées en cinq catégories
  `ErrorClass` (`EcStructural`, `EcBtree`, `EcRecord`, `EcForeignKey`, `EcIndex`) ;
  `mode` filtre les erreurs selon `CheckMode` (`integrity_check`, `quick_check`,
  `foreign_key_check`, `cell_size_check`) ; `report.IntegrityReport` comptabilise
  les pages visitées, les lignes, le temps écoulé et les totaux par catégorie ; et
  `engine.IntegrityEngine` exécute la séquence complète en six phases pour `CmIntegrity`
  ou la passe abrégée pages/B-arbre pour `CmQuick` et `CmCellSize`.
- **Vacuum et élagage de la liste libre (`core.database.sqlite.native.vacuum`)** —
  `mode` encode `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) et l'autorisation
  `mode_permits` à travers les actions `VacuumOp` ; `incremental.IncrementalSession`
  draine les pages de la liste libre dans l'ordre LIFO de SQLite jusqu'à un quota borné ;
  `relocator.Relocator` maintient des correspondances de pages idempotentes `(src → dst)`
  et les enregistrements de pages abandonnées pour la réécriture des pointeurs parents ;
  et `engine.Engine` pilote le VACUUM complet selon
  `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Oracle différentiel (`core.database.sqlite.native.differential`)** — `case`
  et `result` définissent les actions de préparation `DifferentialCase`, les modes
  de rigueur `CaseMode` et les instantanés de lignes et d'effets de bord `RunResult` ;
  `compare` apparie les observations de Loom et de C-SQLite de référence selon
  `CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass` et `CmSideEffect` ; et
  `oracle.DifferentialOracle` enregistre les résultats `CaseReport`, suit
  `first_mismatch()` et formate des résumés CI sur une seule ligne.

### Autorisation, liaison, export, limites, rendu SQL et transactions {#operational-and-wire-subsystems}

Dix sous-systèmes opérationnels prennent en charge la liaison des instructions,
l'autorisation à la compilation, l'analyse des URI et de l'encodage,
l'arithmétique date/heure, le rendu EXPLAIN, les quotas de ressources,
l'expansion/normalisation SQL, l'export/restauration (dump/restore) et les
transactions par schéma :

- **Autoriseur (`core.database.sqlite.native.auth`)** — `action` formate et
  classe l'ensemble des 21 variantes d'`AuthAction`
  (`is_dml`/`is_ddl`/`is_meta`/`is_read`) ; `decision` applique la priorité
  `Deny > Ignore > Allow` de SQLite ; et `dispatch` fournit `Authorizer` avec
  les hooks intégrés `AllowAll` et `AuthReadOnly`.
- **Liaison de paramètres (`core.database.sqlite.native.bind`)** — `error`
  associe cinq variantes de `BindError` aux codes d'état SQLite
  (`25`/`21`/`18`/`5`) ; `param` modélise `TypedParam`, y compris
  `TpZeroBlob(n)` évalué paresseusement ; `index.ParamIndex` déduplique les
  emplacements anonymes (`?`), numérotés (`?N`) et nommés (`:x`/`$x`/`@x`) ; et
  `bindset.BindSet` applique les bornes indexées à 1, les gardes d'instruction
  occupée, les limites de charge utile et la sémantique SQLite `reset` contre
  `clear`.
- **Export et restauration (`core.database.sqlite.native.export`)** — `value`
  effectue le rendu des littéraux SQL et convertit `SqlValue` de L6 via
  `from_sql_value` ; `schema_dump` émet du DDL ordonné par dépendances
  (`TABLE → INDEX → VIEW → TRIGGER`) en filtrant par défaut les tables internes
  `sqlite_*` ; `data_dump` produit `DfInsert`, `DfCsv` conforme à la RFC-4180
  et `DfJsonl` échappé ; et `restore.RestoreEngine` découpe les instructions à
  travers les guillemets et les commentaires pour un rejeu strict ou permissif.
- **Noms de fichiers URI et encodage de texte (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` applique le décodage pourcent aux URI `file:`
  et fusionne les clés reconnues (`vfs`, `mode`, `cache`, `psow`, `nolock`,
  `immutable`) dans `UriParams` ; `text_encoding/{kind, bom, detect_encoding}`
  détecte les BOM UTF-8/UTF-16LE/UTF-16BE et se replie sur des heuristiques
  d'octets nuls en l'absence de BOM.
- **Date/heure, EXPLAIN, quotas, rendu SQL et transactions (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` fournit
  `DatetimeInstant` à la milliseconde, les conversions en jours juliens,
  l'analyse ISO-8601 avec décalages horaires, 14 modificateurs et `strftime` ;
  `explain` formate les tables d'opcodes VDBE et les arbres de plans de requête
  indentés ; `limits.LimitTracker` applique sept plafonds `LimitDimension` sous
  les politiques `Permissive`/`SoftWarn`/`Strict` avec un `BreachJournal` ;
  `sql_render` implémente le rendu de littéraux, l'expansion de paramètres et la
  normalisation pour le cache de plans ; et `txn.TxnEngine` suit les états par
  schéma `TxNone`/`TxRead`/`TxWrite` ainsi que l'`autocommit` de niveau
  supérieur.

### Concurrence, verrouillage, journalisation, profilage, tables fantômes et statut {#concurrency-logging-and-introspection-subsystems}

Neuf autres sous-systèmes d'exécution modélisent l'accès aux lignes, les
protocoles de journal et de verrouillage, les primitives de concurrence, les
catalogues fantômes et la télémétrie :

- **Accès aux colonnes, complétude SQL et journalisation (`column`, `complete`,
  `log`)** — `column/{spec, value, coerce, row}` modélise `ColumnSpecList`, les
  cinq classes de stockage de SQLite, les coercitions au mieux
  `to_int64`/`to_double`/`to_text`/`to_blob` et `ResultRow` ;
  `complete/{state, scanner, engine}` implémente `sqlite3_complete_bytes` à
  travers les guillemets, les commentaires et l'imbrication
  `CREATE TRIGGER ... BEGIN ... END;` ; et `log/{level, record, sink, engine}`
  achemine les avis, avertissements et erreurs `sqlite3_log` via des tampons
  circulaires bornés filtrés par seuil.
- **Modes de journal et protocole de fichier de verrouillage par plage d'octets
  (`journal_mode`, `lockfile`)** — `journal_mode/{mode, semantics, transition}`
  classe l'ensemble des six modes de journal de SQLite (`delete`, `truncate`,
  `persist`, `memory`, `wal`, `off`) et dérive les étapes `TransitionPlan` à
  verrou exclusif pour l'entrée/sortie WAL ;
  `lockfile/{region, state, transition}` définit les décalages de verrouillage
  par plage d'octets à 1 GiB de SQLite (`PENDING_BYTE`, `RESERVED_BYTE`,
  `SHARED_FIRST`), le treillis de rangs de verrouillage à cinq états et les
  plans de transition par plage d'octets VFS valides.
- **Contrôle de concurrence (`core.database.sqlite.native.concurrency`)** —
  `busy` implémente `BusyPolicy` (`NoRetry`, `ConstantRetry`,
  `ExponentialRetry`) ; `deadlock.WaitForGraph` détecte les cycles d'attente de
  manière itérative pour les exécutions DST ; `pool.DbConnectionPool` gère des
  baux LIFO avec compteurs de séquence ABA ; `snapshot.SnapshotTable` suit les
  niveaux WAL et la compatibilité des cookies de schéma ; et `thread_safety`
  étiquette les connexions comme `SingleThread`, `MultiThread` ou `Serialized`.
- **Profileur, catalogues fantômes et compteurs de statut (`profiler`,
  `shadow_tables`, `status`)** — `profiler/{nodestat, opstat, session, report}`
  enregistre la latence par nœud de plan et par opcode pour les rapports
  `EXPLAIN ANALYZE` ; `shadow_tables/{autoindex, master, sequence, temp}`
  reflète `sqlite_master`, `sqlite_temp_master`, `sqlite_sequence` et la
  génération de `sqlite_autoindex_<table>_<n>` ; et
  `status/{kind, counter, database, process, stmt}` implémente les API SQLite de
  statut de pic par processus, par connexion et par instruction.

### Configuration, indexation spatiale, E/S incrémentales, récupération et index WAL {#spatial-blob-recovery-and-config-subsystems}

Neuf sous-systèmes supplémentaires modélisent les tables virtuelles
d'introspection, l'indexation spatiale, les portes de configuration, les E/S
BLOB incrémentales, le chargement d'extensions, la récupération en masse et la
tenue d'état de l'index WAL en mémoire partagée :

- **Introspection de schéma et assistants de tables virtuelles (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` modélise
  les taux de remplissage et surcoûts par page (`DbStatTable`), `pragma_table_info`,
  `pragma_index_list`/`pragma_index_info`, les groupes de clés étrangères composites
  `pragma_foreign_key_list` et les curseurs `generate_series` en flux continu avec
  estimation du nombre de lignes ;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` fournit
  `DistinctHint`, les itérateurs `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`,
  `OnConflictAction` et les déclarations scalaires exactes/variadiques d'`OverloadRegistry`.
- **Géométrie R-tree autonome et configuration du moteur (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` fournit des prédicats `BoundingBox` à
  N dimensions, des MBB englobantes de nœuds feuilles/intérieurs `RNode`, le
  `quadratic_split` de Guttman, les opérations d'insertion/recherche/suppression
  `RTree` en mémoire et les requêtes par plage `QmIntersect`/`QmCovers`/`QmContainedIn` ;
  `config/{global_op, db_op, value, engine}` encode les opcodes `SQLITE_CONFIG_*`
  et `SQLITE_DBCONFIG_*`, les coercitions typées `ConfigValue` et les portes de
  phase pré-initialisation/exécution/arrêt de `ConfigEngine`.
- **BLOB incrémentaux et chargement d'extensions (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` gère les descripteurs `ro`/`rw`,
  les vérifications de bornes `(offset, length)`, `reopen` et la correspondance
  des erreurs SQLite ;
  `load_extension/{entry_point, policy, request, engine}` dérive les symboles par
  défaut `sqlite3_<stem>_init`, sépare les commutateurs `LoadExtPolicy` niveau C
  et niveau SQL, suit `AutoExtensionRegistry` et filtre les requêtes via `LoadEngine`.
- **RBU, récupération de base de données et état de l'index WAL (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` suit les étapes de Resumable Bulk Update
  (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) et les compteurs monotones
  `BpProgress` ; `recover/{config, stats, outcome, handle}` modélise les options
  `SQLITE_RECOVER_*`, `RecoveryStats` et les descripteurs de récupération par
  URI/callback SQL ; et `wal_index/{header, hash, reader, state}` implémente la
  sérialisation double copie sur 48 octets de `WalIndexHeader`, les tables
  page-vers-trame `HashGroup` de 8192 emplacements, les marques de niveau bas de
  point de contrôle à cinq emplacements `ReaderMarks` et la recherche inverse
  multi-groupes de `WalIndexState`.

### Cycle de vie API C, catalogues d'erreurs/résultats, cadres de fenêtre et fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Onze sous-systèmes supplémentaires figent les règles de cycle de vie de l'API C
SQLite, les catalogues de format filaire, la sémantique des cadres de fenêtre
et les harnais de fuzzing :

- **Erreurs, modifications de lignes et cycle de vie busy/close (`errors`,
  `changes`, `busy_timeout`, `close_api`)** — `errors/{code, message, engine}`
  modélise les codes d'erreur SQLite primaires et étendus sur 32 bits, les
  décalages d'octets d'analyse, l'errno système et les assistants
  `sqlite3_err*` ; `changes/{counter, engine, snapshot}` suit les mutations de
  lignes directes/auxiliaires, les compteurs de modifications 32/64 bits et les
  deltas `ChangeSnapshot` ; `busy_timeout/{handler, timeout, engine}` implémente
  le calendrier progressif de nouvelles tentatives de SQLite et le remplacement
  à emplacement unique du gestionnaire d'occupation ; et
  `close_api/{mode, state, engine}` modélise `sqlite3_close` (`SQLITE_BUSY`)
  par opposition au drainage zombie de `sqlite3_close_v2` vers `CsClosed`.
- **Images en mémoire et statistiques de tas (`deserialize`, `memory_stats`)** —
  `deserialize/{flags, image, engine}` gère les champs de bits
  `SQLITE_DESERIALIZE_*`, la pagination `DbImage` indexée à 1,
  `SerializeEngine` avec remplissage par zéros et la priorité lecture seule en
  premier de `DeserializeEngine` ; `memory_stats/{counter, engine, release}`
  expose les limites de tas souple/stricte, la sémantique de réinitialisation
  de `sqlite3_memory_highwater` et les quotas de libération
  `RelaxationAttempt`.
- **Catalogues d'opcodes/résultats VDBE et cadres de fenêtre (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** —
  `opcode_catalog/{metadata, operand_shape, effects, error_codes}` fige les
  codes filaires, les dispositions d'emplacements, les effets de
  pureté/DML/hissage et les correspondances `OpcodeDbError` ;
  `result_codes/{changeset, checkpoint, function, vtab}` rassemble les
  constantes d'API C pour les conflits, points de contrôle, drapeaux de
  fonctions et contraintes de tables virtuelles ; et
  `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  valide les cadres `ROWS`/`RANGE`/`GROUPS`, les bornes et les clauses
  `EXCLUDE`.
- **Harnais de fuzzing et vecteurs de test canoniques (`fuzz`,
  `test_vectors`)** — `fuzz/{mutation, corpus, crash, grammar, format, wal}`
  fournit des mutateurs déterministes de grammaire SQL, d'octets de format de
  fichier et de trames WAL sur `DstSeed`, accompagnés d'un `Corpus` à
  vieillissement et d'un `CrashBucket` à déduplication par signature ;
  `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` fournit
  des vecteurs de test canoniques de format filaire pour les varints, les
  enregistrements, les sommes de contrôle WAL et les cellules d'arbre B.

### Sauvegarde API C, diffusion de session, extensions, CTE et contrôle VFS {#capi-session-extensions-and-vfs-control-subsystems}

Douze sous-systèmes d'API C supplémentaires modélisent la maintenance
incrémentale, la liaison de pointeurs typés, l'itération de changesets,
l'enregistrement de fonctions utilisateur/collations, les CTE, l'exécution par
callback et le contrôle de fichiers VFS :

- **API C de maintenance et de point de contrôle WAL (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  calcule les ratios de pages libres et invoque les politiques de récupération ;
  `backup_api/{handle, outcome, request}` modélise les budgets de pages
  `sqlite3_backup_step`, les pourcentages de progression et les valeurs
  `BackupOutcome` réessayables/terminales ; et
  `checkpoint_api/{autoconfig, progress, request}` suit les seuils
  `sqlite3_wal_autocheckpoint` ainsi que les trames de backfill WAL restantes.
- **Liaison de pointeurs typés et diffusion de session (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  applique l'isolation `sqlite3_bind_pointer` / `sqlite3_value_pointer` indexée
  à 1 et filtrée par étiquette ; `changegroup/{group, ingest, outcome}` suit les
  entrées et issues de fusion de changesets rattachés au schéma ; et
  `changeset_iter/{op, iter_state, apply}` modélise les tables de colonnes
  `INSERT`/`UPDATE`/`DELETE`, les états d'itérateur `SQLITE_ROW`/`SQLITE_DONE`,
  `FilterVerdict` et `ApplyFlags`.
- **Fonctions utilisateur, collations et contexte d'exécution (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  gère les emplacements `AuxRegistry` par argument, les valeurs `FnResult` et le
  dimensionnement en une fois de `sqlite3_aggregate_context` ;
  `create_collation/{spec, needed, outcome}` valide l'encodage et les hooks
  `sqlite3_collation_needed` ; et `create_function/{kind, spec, outcome}`
  classifie les callbacks scalaires/d'agrégation/de fenêtre et vérifie les
  bornes `n_arg` (`-1..=127`).
- **CTE, `sqlite3_exec` et contrôle de fichiers VFS (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}` suit les
  indications `MATERIALIZED` / `NOT MATERIALIZED`, l'arité explicite des
  colonnes et la détection des CTE en doublon ; `exec/{callback, row, engine}`
  modélise `CallbackDecision`, les colonnes typées `ExecRow` et `ExecOutcome` ;
  et `file_control/{opcode, request, result}` associe les codes
  `SQLITE_FCNTL_*`, l'accessibilité en écriture et la cascade sur la chaîne VFS
  `SQLITE_NOTFOUND`.

### Cycle de vie API C, FTS5, planification de requêtes, arithmétique et sous-systèmes d'intégrité {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Dix-sept sous-systèmes supplémentaires en pur Verum couvrent les noms de
fichiers et le cycle de vie de l'API C, les contrôles de stockage de la liste
libre et des journaux actifs (hot-journal), les surfaces d'extension/classement
FTS5, les modèles de planificateur/index/DDL SQL ainsi que le dépassement
d'entiers vérifié et le parcours d'intégrité :

- **Noms de fichiers, cycle de vie des instructions/allocateurs et
  initialisation du runtime (`filename_api`, `finalize`, `free_api`,
  `get_table_api`, `initialize`)** — `filename_api/{filename, uri, engine}`
  dérive les fichiers annexes `-journal`/`-wal`/`-mj` et implémente
  `sqlite3_uri_{parameter,boolean,int64,key}` ; `finalize/{action, outcome}`
  modélise `finalize`/`reset`/`clear_bindings` ainsi que la réduction d'erreur
  persistante du dernier step ; `free_api/{ptr, engine}` assure le suivi
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` avec préservation du
  descripteur en cas d'OOM ; `get_table_api/{matrix, engine}` construit des
  tables `ResultMatrix` de taille `(nRow + 1) * nColumn` ; et
  `initialize/{phase, engine}` pilote l'amorçage idempotent des sous-systèmes
  `sqlite3_initialize`.
- **Enregistrement de table virtuelle FTS5 et classement BM25 (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` encode le filtrage
  `iVersion` de `Fts5Api` (`>= 3` pour les tokenizers v2) et les registres de
  tokenizers et de fonctions auxiliaires avec détection de doublons ;
  `fts5_ranking_api/{params, score}` modélise `Bm25Params` (`k1=1.2`,
  `b=0.75`), `idf_rank` monotone, `term_score` normalisé par la longueur et la
  polarité inversée de `bm25()` dans SQLite.
- **Planification de requêtes, jointures, DDL et métadonnées d'index
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` sélectionne
  `JsLeftThenRightFillup` pour `FULL OUTER JOIN` et fige les portes de
  réordonnancement des jointures externes/CROSS ;
  `generated_col_api/{storage, spec}` distingue les colonnes générées `VIRTUAL`
  des colonnes `STORED` consommant du disque ; `having_clause_api/{reference, rule}`
  fait respecter la légalité de `GROUP BY` et des agrégats ;
  `identifier_quote_api/{style, classify}` classe les délimiteurs d'identifiants
  SQL-92, MSSQL et MySQL ; et `index_key_sort_api/{nulls_policy, key_column}`
  ainsi que `index_variants/{kind, descriptor, estimator}` modélisent la
  résolution `NULLS FIRST`/`LAST`, la couverture de colonnes d'index et les
  ajustements de coût par sorte d'index.
- **Géométrie de la liste libre, détection de journal actif, arithmétique de
  dépassement et parcours d'intégrité (`freelist_api`, `hot_journal_detector`,
  `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` calcule la capacité d'un tronc à en-tête de
  8 octets / emplacements de feuille de 4 octets ;
  `hot_journal_detector/{signal, verdict}` classe cinq états de journal avant
  lecture/rejeu ; `integer_overflow_api/{policy, arithmetic}` associe les
  valeurs par défaut `OpPromoteReal`/`OpWrap`/`OpError` aux sondes exactes de
  dépassement `Int64`, y compris `INT64_MIN` ; et
  `integrity_walker_api/{finding, walker}` classe les anomalies structurelles et
  logiques et met en forme les décomptes de rapport `PRAGMA integrity_check`.

### Interruptions, vtables d'E/S, JSON1/JSONB, mots-clés, limites et sous-systèmes d'allocation {#interrupt-json-keyword-and-allocator-subsystems}

Dix-huit sous-systèmes supplémentaires en pur Verum couvrent l'annulation
coopérative, les curseurs d'instruction et vtables d'E/S VFS, la surface de
spécification JSON1/JSONB, les métadonnées de mots-clés et de schéma SQLite,
les limites d'exécution, les registres de fonctions mathématiques ainsi que les
allocateurs personnalisés et les points d'injection de pannes :

- **Annulation, vtables d'E/S, itération d'instructions et en-têtes de journal
  (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` pilote le cycle de vie
  d'annulation `ItArmed` → `ItFiring` → `ItServed` et la cadence des ticks
  VDBE ; `interrupt_deadline/{deadline, engine}` ajoute des échéances en
  nanosecondes à déclenchement unique ; `io_methods/{method_set, version}`
  valide les capacités WAL et mmap de `sqlite3_io_methods` v1/v2/v3 ;
  `iter/{outcome, cursor, collect}` encapsule les issues
  `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` dans des boucles `StmtCursor` et
  `collect_all` protégées contre les appels post-terminaison ; et
  `journal_header_api/{constants, header}` valide le nombre magique de
  28 octets du journal de rollback, les tailles de page/secteur puissances de
  deux ainsi que les longueurs pré-synchronisation `0xFFFFFFFF`.
- **Surface de spécification JSON1 et JSONB (`json1_fn_taxonomy`,
  `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` répertorie les 16 fonctions JSON1 et leurs
  bornes d'arité ; `json_each_api/{mode, row_shape}` modélise les sorties à
  8 colonnes de `json_each`/`json_tree` ; `json_path_api/{segment, path}` fait
  respecter la bonne formation à racine unique `$` ainsi que les règles de
  chemins concrets contre jokers ; `json_subtype/{tag, dispatch}` gère la
  propagation du sous-type `'J'` (`0x4A`) ; et
  `jsonb_binary_format/{element, header}` encode et décode les 13 quartets
  d'éléments JSONB ainsi que les en-têtes de longueur en ligne sur 1 octet ou
  étendus sur 1/2/4/8 octets.
- **Mots-clés, métadonnées de schéma et registre mathématique (`keyword_api`,
  `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** —
  `keyword_api/{table, engine}` expose `sqlite3_keyword_{count,name,check}` sur
  la liste canonique des mots-clés SQLite ;
  `keyword_conflict_table/{class_, entry}` classe les mots-clés entièrement
  réservés, réservés selon le contexte et de repli par position grammaticale ;
  `master_btree_meta/{meta, row}` associe les indices `MetaSlot` d'en-tête
  (`0..7`, `15`) ainsi que les lignes `sqlite_schema` et les auto-index
  internes ; et `math_fn_package/{kind, registry}` enregistre les 30 fonctions
  mathématiques intégrées de SQLite réparties en 7 groupes.
- **Limites, lookaside, vtables mémoire personnalisées et injection de pannes
  malloc (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` applique les
  12 plafonds stricts `SQLITE_LIMIT_*` selon la sémantique de consultation,
  d'abaissement et d'écrêtage de `sqlite3_limit` ;
  `lookaside_allocator_api/{config, stats}` modélise les emplacements lookaside
  de 120 Ko, les taux de succès et l'épuisement ;
  `mem_methods/{vtable, stats, engine}` vérifie la viabilité de
  `sqlite3_mem_methods` et `default_roundup` sur 8 octets ; et
  `malloc_fault_injection/{schedule, engine}` pilote les plans ENOMEM
  déterministes `FsAfterNth`/`FsEveryNth`/`FsAlways`.

### Sous-systèmes VFS/mmap, mutex, pager/pcache, indications de planificateur et préparation {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Dix-huit sous-systèmes supplémentaires en pur Verum couvrent les politiques VFS
en mémoire/mmap, l'abstraction OS et mutex, les machines à états pager/pcache,
les barrières et optimisations de préfixe du planificateur SQL, les inventaires
PRAGMA et la configuration de connexion `sqlite3_prepare` / `open_v2` :

- **Politiques mémoire/mmap VFS, initialisation OS et `open_v2`
  (`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** —
  `memdb_vfs_api/{policy, uri}` suit les plafonds de taille maximale et
  d'immuabilité memdb ainsi que les URI `:memory:` / `file:/memdb` ;
  `mmap_region_api/{policy, region}` applique les plafonds
  `SQLITE_MAX_MMAP_SIZE` ainsi que l'inclusion et le chevauchement de régions ;
  `os_init_api/{phase, engine}` pilote `sqlite3_os_init` / `sqlite3_os_end` ;
  et `open_v2/{flags, target, result}` valide les drapeaux `SQLITE_OPEN_*`,
  résout les types de cible et encapsule les résultats.
- **Abstraction mutex et registres d'instructions (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`
  implémente les 11 codes `MutexClass` de SQLite, l'état de possession rapide
  ou récursive et `NoopMethods`/`TrackingMethods` ;
  `mutex_assertions/{mode, engine}` modélise les assertions de débogage
  `sqlite3_mutex_held`/`notheld` par opposition aux opérations nulles en
  production ; `next_stmt/{stmt_list, engine}` parcourt les instructions
  actives de la connexion ; `prepare/{flags, request, result}` capture les
  drapeaux et résultats `sqlite3_prepare[_v2|_v3]` ; et
  `pragma_op_list/{category, names}` indexe la taxonomie canonique des PRAGMA
  de SQLite.
- **Machine à états du pager, pages de débordement et pile pcache complète
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** — `pager_state_machine/{state, transition}`
  vérifie les invariants de verrouillage et d'écriture sur l'ensemble des
  7 états du pager ; `overflow_page_api/{layout, chain}` calcule les découpages
  de charge utile en ligne contre débordement ainsi que le nombre de pages
  chaînées ; `page_struct/{extra, page}` modélise l'alignement `PCACHE_HDRSZ` ;
  `pcache_api/{page_slot, cache, engine}` implémente l'épinglage LRU, le suivi
  des pages modifiées et la troncature ; `pcache_dirty_list/{state, list}` gère
  l'éviction des pages modifiées MRU/LRU ; et
  `pcache_methods/{flags, vtable, engine}` filtre les demandes d'allocation de
  `sqlite3_pcache_methods2`.
- **Barrières d'ordre de jointure, index partiels et optimisation de préfixe
  LIKE/GLOB (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` combine les barrières de jointure
  strictes et de préférence dans un treillis de bits ;
  `partial_index_api/{spec, applicability}` classe l'implication d'index
  partiel (`usable`/`unusable`/`inconclusive`) ; et
  `prefix_like_opt/{pattern, range}` extrait les préfixes sans jokers et
  calcule les bornes semi-ouvertes `[lo, hi)` de balayage du planificateur.

### Sous-systèmes preupdate, formatage/PRNG, règles du planificateur, result/RETURNING, R-tree et points de sauvegarde {#preupdate-planner-result-returning-and-savepoint-subsystems}

Dix-huit sous-systèmes supplémentaires en pur Verum couvrent les hooks
preupdate, SQLite `printf`/PRNG/aléatoire, les rappels de progression de la VM,
les transformations de sous-requêtes du planificateur, le rebasage de session,
les CTE récursives, la libération de mémoire, les API de résultats de
fonction/RETURNING, les valeurs de ligne et rowids, la géométrie/métadonnées
d'index R-tree et les piles de points de sauvegarde :

- **Hooks preupdate, rappels de progression, libération globale de mémoire et
  rebasage (`preupdate_api`, `progress`, `release_memory_global`, `rebaser`)** —
  `preupdate_api/{context, value_view}` modélise les contextes preupdate de
  rowid/colonnes pour `INSERT`/`DELETE`/`UPDATE` et les gardes d'accès aux vues
  de valeurs `old`/`new` ; `progress/{handler, tick, engine}` déclenche les
  rappels périodiques de progression sur les opcodes VM et les décisions
  d'interruption ; `release_memory_global/{request, engine}` pilote la
  comptabilisation du pool récupérable de `sqlite3_release_memory` ; et
  `rebaser/{config, handle, outcome}` gère la configuration, les descripteurs
  et les résultats du rebasage de conflits de session.
- **SQLite `printf`, PRNG ARC4 et API d'aléatoire (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` traite les
  spécificateurs de conversion SQLite (`%q`/`%Q`/`%w`/`%z`) avec des
  constructeurs bornés et leur comptabilisation ; `prng/{seed, arc4, engine}`
  fournit des tirages déterministes sur flot de clés ARC4 ainsi que
  `reset_prng` ; et `randomness_api/{request, engine}` suit les transitions
  d'opération nulle, de réinitialisation de graine et de remplissage de
  `sqlite3_randomness`.
- **Transformations de sous-requêtes du planificateur et files de CTE
  récursives (`pushdown_filter_api`, `query_flattening_rule`,
  `query_invariant_hoist`, `recursive_cte_queue`)** —
  `pushdown_filter_api/{target, eligibility}` conditionne la poussée de filtres
  WHERE au travers des barrières `LIMIT`/fenêtrage/`DISTINCT` ;
  `query_flattening_rule/{rule, context}` évalue les 21 conditions
  d'aplatissement de sous-requêtes de SQLite ;
  `query_invariant_hoist/{dependency, plan}` sépare les expressions invariantes
  de boucle des expressions volatiles en vue de leur remontée ; et
  `recursive_cte_queue/{mode, queue}` suit les files de travail BFS/DFS ainsi
  que la profondeur maximale atteinte.
- **Résultats de fonction, `RETURNING`, valeurs de ligne et rowids
  (`result_api`, `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` gère les charges utiles
  `sqlite3_result_*`, les sous-types et les écrasements qui effacent les
  erreurs ; `returning_clause_api/{spec, row, engine}` déploie les projections
  `RETURNING` (`*`/colonne/rowid/expression) et valide l'arité des lignes
  émises ; `row_value_api/{shape, compare}` implémente les contrôles d'arité
  de tuples, les comparaisons sûres vis-à-vis de NULL et la logique trivaluée
  `Tri` ; et `rowid_api/{kind, policy}` classe les tables classiques,
  `INTEGER PRIMARY KEY`, `AUTOINCREMENT` et `WITHOUT ROWID` ainsi que leurs
  schémas d'allocation.
- **Géométrie/métadonnées d'index R-tree et piles de points de sauvegarde
  (`rtree_geom`, `rtree_index_info`, `savepoint_ops_api`)** —
  `rtree_geom/{verdict, registration}` encode l'élagage de sous-arbres
  `outside`/`partial`/`inside` et les registres de rappels géométriques
  dédupliqués par `(name, kind)` ; `rtree_index_info/{bbox, node}` calcule
  l'intersection/étendue des boîtes englobantes à N dimensions et les seuils
  de facteur de branchement par page ; et `savepoint_ops_api/{op, stack}`
  applique le dépilement `BEGIN`, `ROLLBACK TO` et `RELEASE` sur les piles de
  points de sauvegarde imbriquées.

### Sous-systèmes scanstatus, schéma/session, arrêt, instantanés, trieur/tas et instructions {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Dix-huit sous-systèmes supplémentaires en pur Verum couvrent le profilage
`scanstatus_v2`, la migration de schéma et les compteurs de version d'en-tête,
le rattachement de session et le nommage des tables virtuelles fantômes,
l'arrêt ordonné du moteur et le bornage du délai d'attente, les instantanés WAL
et les niveaux d'isolation, la pression du tas souple et le tri externe, les
archives SQLAR, l'introspection d'agrégats et d'instructions, le mappage de
paramètres, la correspondance de chaînes et les enregistrements de sous-journal :

- **Profilage scanstatus, migrations de schéma et compteurs de version
  d'en-tête (`scanstatus_v2`, `schema_migration_state`,
  `schema_version_api`)** — `scanstatus_v2/{flags, fetch, reset}` modélise les
  champs `SQLITE_SCANSTAT_*`, les requêtes de récupération complexes, les
  vérifications de forme de valeur et les compteurs de réinitialisation ;
  `schema_migration_state/{phase, session}` suit les reconstructions de schéma
  en 7 phases, les phases de verrouillage en écriture et l'avancement par
  ligne/index ; et `schema_version_api/{counters, engine}` gère
  `schema_version`, `user_version`, les nombres magiques `application_id` ainsi
  que les gardes en lecture seule/écriture.
- **Descripteurs de session, règles de rattachement et métadonnées fantômes de
  tables virtuelles (`session_api`, `session_attach_api`,
  `shadow_vtab_meta_api`)** — `session_api/{handle, op, outcome}` pilote le
  rattachement de tables, 12 opérations d'API de session et leurs résultats
  normalisés ; `session_attach_api/{mode, session}` applique le rattachement
  explicite/complet/filtré et ignore les tables virtuelles/WITHOUT ROWID ; et
  `shadow_vtab_meta_api/{fts5_family, rtree_family}` énumère les suffixes et
  règles de création des tables fantômes FTS5 et R-tree.
- **Arrêt ordonné, bornage du délai d'attente et API d'instantanés/d'isolation
  WAL (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` démonte les 5 sous-systèmes dans
  l'ordre inverse d'initialisation à travers des micro-étapes de
  vidange/fermeture ; `sleep_api/{request, engine}` gère les requêtes sans
  effet et le bornage plancher à la granularité minimale ;
  `snapshot_api/{handle, op, result}` ordonne les niveaux WAL et normalise les
  opérations `sqlite3_snapshot_*` ; et `snapshot_isolation_api/{handle, level}`
  classe les anomalies de lecture `READ COMMITTED`, `REPEATABLE READ` et
  `SERIALIZABLE` ainsi que l'identité des instantanés.
- **Pression du tas souple, tri PMA externe, archives SQLAR et sous-journaux
  (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` suit le pic d'utilisation, les rappels
  de pression et l'admission de récupération/limite stricte ;
  `sorter_api/{state, pma, engine}` gère les séquences PMA à débordement
  automatique et la vidange par fusion ; `sqlar_api/{compress, entry}` décide
  des seuils de compression et des ratios d'archive fichier/répertoire ; et
  `subjournal_api/{mark, record}` calcule les comptes d'annulation de points de
  sauvegarde, les marques de troncature et les décalages d'enregistrements de
  sous-journal sur disque.
- **Rappels d'agrégats, introspection d'instructions, emplacements de
  paramètres et correspondance de chaînes (`stmt_aggregate_api`,
  `stmt_introspect`, `stmt_param_mapping`, `strcmp_api`)** —
  `stmt_aggregate_api/{callback, lifecycle}` suit les rappels
  `xStep`/`xFinal`/`xValue`/`xInverse` simples vs fenêtrés ainsi que les lignes
  de fenêtre actives ; `stmt_introspect/{counter, flags, sql_view}` expose les
  compteurs `SQLITE_STMTSTATUS_*`, les drapeaux `busy`/`readonly`/`explain` et
  les vues SQL d'origine/développée/normalisée ;
  `stmt_param_mapping/{form, mapping}` associe les espaces réservés
  `?`/`?NNN`/`:name`/`@name`/`$name` à des emplacements indexés à partir de 1 ;
  et `strcmp_api/{compare, glob, like}` fournit la correspondance itérative
  `stricmp`/`strnicmp`, `strglob` et `strlike` avec échappement.

### Sous-systèmes sous-programmes, harnais de test, traçage, déclencheurs, 2PC et notification de déverrouillage {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Dix-huit sous-systèmes supplémentaires en pur Verum couvrent les sous-programmes
VDBE, la réflexion de tables, les emplacements de répertoires temporaires/de
données, les opcodes de contrôle de test, les harnais de test unifiés, les
règles de rétrogradation du mode threadsafe, la tokenisation SQL/FTS5, les
rappels de trace v1/v2, les spécifications de déclencheurs, la validation en
deux phases (2PC), les opérations d'annulation de transaction, les contraintes
d'unicité/clés étrangères, les styles de verrouillage VFS Unix, la détection
d'interblocage par notification de déverrouillage et la validation de
`UPDATE ... FROM` :

- **Sous-programmes VDBE, réflexion de tables, chemins temporaires et sûreté
  multithread (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` suit les sous-programmes de
  déclencheurs/CTE, la détection de cycles bornée via `RecursionGuard` et
  l'invalidation lors de `DROP TABLE` ; `table_metadata/{column_info, query}`
  vérifie la cohérence d'auto-incrémentation et dérive les affinités de type
  SQLite ; `temp_path/{slot, engine}` applique le gel post-`sqlite3_initialize`
  sur les emplacements temporaires/de données ; et `threadsafe/{mode, engine}`
  applique le modèle de threading à rétrogradation uniquement de SQLite.
- **Opcodes de contrôle de test, harnais de test unifiés et tokeniseurs
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}` classe 29 opcodes `SQLITE_TESTCTRL_*` selon
  leur sûreté en production ;
  `testing/{coverage, differential, dst, fuzz, test_vectors}` intègre les quotas
  de couverture par phase, les comparateurs différentiels d'ensembles de
  lignes/d'erreurs, les horloges/ordonnanceurs/journaux déterministes, les
  fuzzeurs `PropertyMutator` et les vecteurs d'octets ;
  `token_kind_api/{kind, properties}` catégorise 13 classes de jetons du lexeur
  SQL et leurs plages d'octets ; et `tokenizer_interface_api/{method, token}`
  modélise les modes `xTokenize` FTS5 et les flux de jetons colocalisés.
- **Surfaces de traçage v1/v2 (`trace`, `trace_v1_legacy`, `trace_v2_api`)** —
  `trace/{event, payload, handler}` compose les ensembles de bits `TraceMask`,
  les charges utiles typées instruction/profil/ligne/fermeture et les
  observateurs `TraceHandler` ; `trace_v1_legacy/{kind, engine}` préserve les
  hooks dépréciés `sqlite3_trace` / `sqlite3_profile` ; et
  `trace_v2_api/{mask, callback, engine}` suit les transitions
  d'activation/désactivation de `sqlite3_trace_v2` ainsi que les compteurs
  d'événements remis vs abandonnés.
- **Déclencheurs, 2PC, opérations d'annulation et contraintes d'unicité/clés
  étrangères (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  modélise les contraintes de vue vs table pour `BEFORE`/`AFTER`/`INSTEAD OF`
  ainsi que la visibilité `OLD`/`NEW` ;
  `two_phase_commit_api/{phase, coordinator}` pilote les phases de validation
  et de récupération après panne multi-bases avec journal maître et
  sous-journaux ; `txn_rollback_ops/{mode, op, outcome}` encode le verrouillage
  `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` et les résultats de transaction ; et
  `unique_constraint_api/{kind, fk_action, constraint}` capture la sémantique
  `PRIMARY KEY`/`UNIQUE`, cinq actions référentielles et les vérifications
  d'arité des clés étrangères composites.
- **Styles de verrouillage VFS Unix, détection d'interblocage unlock-notify et
  `UPDATE ... FROM` (`unix_vfs_lock_style`, `unlock_notify`,
  `update_from_api`)** — `unix_vfs_lock_style/{style, decision}` résout le
  verrouillage `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` à partir des capacités
  du système de fichiers et des surcharges `unix-none` ;
  `unlock_notify/{request, engine}` suit les graphes d'attente, rejette les
  cycles directs ou transitifs avec `SQLITE_LOCKED` (`6`) et vide la file
  d'attente à la libération du bloqueur ; et `update_from_api/{source, spec}`
  vérifie les types de sources et rejette les mises à jour de cible par
  auto-jointure.

### Sous-systèmes upsert, modèles valeur/VDBE, invariants, VFS/vtab, WAL2/point de contrôle et WHERE/fenêtres {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Vingt-trois sous-systèmes supplémentaires en pur Verum complètent la surface du
catalogue `u..z` pour UPSERT, UTF-16, VACUUM INTO, les modèles `sqlite3_value`
et de registres, les invariants structurels purs, les API de version/VFS/SHM,
les métadonnées de vues/tables virtuelles, la planification WAL2/trames WAL/points
de contrôle, la modélisation de coût WHERE, les chemins VFS Win32, les
partitions de fenêtres et les trames argv `xFilter` :

- **UPSERT, UTF-16, `VACUUM INTO` et modèles `sqlite3_value` / registres VDBE
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  modélise les cibles et actions `ON CONFLICT` ; `utf16_codec/{byte_order, codec}`
  encode/décode les unités `u16` LE/BE et permute les paires ;
  `vacuum_into_api/{mode, spec}` sépare les reconstructions sur place exclusives
  du `VACUUM INTO` concurrent ; `value_api/{datatype, value, engine}` et
  `value_dup_api/{handle, registry}` exposent les accesseurs `sqlite3_value_*`
  et une duplication protégée contre la double libération ; et
  `vdbe_register_model/{kind, flags, cell}` impose l'exclusion mutuelle des bits
  de propriété de tampon `MEM_*`.
- **Invariants structurels et registres version/VFS/SHM (`verify`,
  `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  fige l'ordre et le remplissage des arbres B, la validité de l'en-tête de
  fichier, les bornes de jointure/d'agrégation, les treillis d'étiquettes VDBE
  et les invariants de récupération WAL ; `version_api/{identity, compile_option, engine}`
  fournit `sqlite3_libversion` et les options de compilation `SQLITE_*`
  insensibles à la casse ; `vfs_api/{entry, registry}` gère l'enregistrement VFS
  et la promotion du VFS par défaut ; `vfs_xshm_methods/{method, lock_op}`
  valide les plages de verrous `SQLITE_SHM_*` sur 8 emplacements ; et
  `win32_vfs_paths/{kind, prefix}` gère le préfixage de chemins longs Win32
  `MAX_PATH` (`\\?\` / `\\?\UNC\`).
- **Variantes de vues et métadonnées/répartition des tables virtuelles
  (`view_variants_api`, `virtual_column_api`, `vtab_collation`, `vtab_in`,
  `vtab_module`, `xfilter_argv_api`)** — `view_variants_api/{scope, spec}` suit
  les portées de vue `main`/`temp`/attachée ; `virtual_column_api/{kind, spec}`
  distingue les colonnes normales, `HIDDEN` et générées `VIRTUAL`/`STORED` ;
  `vtab_collation/{lookup, engine}` résout les collations par contrainte avec
  repli sur `BINARY` ; `vtab_in/{mode, registry}` suit les états requête/validation/annulation
  de `sqlite3_vtab_in` ; `vtab_module/{method_set, version}` valide les
  emplacements vtab obligatoires et la cohérence `iVersion` 1–4 ; et
  `xfilter_argv_api/{slot, frame}` vérifie les trames de poussée vers le bas
  `LIMIT`/`OFFSET`.
- **Mode WAL2 à double emplacement, disposition de trame WAL et plans de point
  de contrôle (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** —
  `wal2_mode_api/{slot, engine}` coordonne la rotation mono-rédacteur
  `wal-0`/`wal-1` et la vidange de point de contrôle ;
  `wal_frame_layout/{constants, file_header, frame_header}` valide les en-têtes
  de fichier de 32 octets, les en-têtes de trame de 24 octets, les nombres
  magiques, les tailles de page et les sels ; et `walblock/{mode, result, engine}`
  construit des plans étape par étape pour les points de contrôle `PASSIVE`,
  `FULL`, `RESTART` et `TRUNCATE`.
- **Termes du planificateur WHERE, modélisation de coût log-est et partitions
  de fenêtres (`where_clause_term_api`, `where_loop_cost_model`,
  `window_partition_api`)** — `where_clause_term_api/{operator, term, clause}`
  classe les termes exploitables par index (sargables), les portées de curseurs
  et les égalités de jointure ; `where_loop_cost_model/{logest, loop_}` calcule
  les coûts d'estimation logarithmique en virgule fixe et la dominance de boucle ;
  et `window_partition_api/{boundary, runner}` détecte les frontières de
  partition et suit le nombre de lignes par partition.

### Sous-systèmes d'affinité, de liaison, de bitvec, de cellule d'arbre B, de changeset, de point de contrôle, de collation et de validation {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Vingt-deux sous-systèmes supplémentaires en pur Verum dans le catalogue `a..c`
couvrent l'affinité de type SQLite, les restrictions `ALTER TABLE`, `ATTACH`/`DETACH`
et les hooks d'autorisation, la liaison de paramètres/blob/texte/zeroblob, les
bitvecs du pager et les en-têtes de cellules d'arbre B, les politiques
d'application et opcodes de changeset, les plages de point de contrôle, les
sommes de contrôle de fichiers, les emplacements de données client, les
collations, les accesseurs d'origine de colonne/UTF-16, les notifications de
validation en deux phases, les catalogues d'options de compilation et
l'inférence de colonnes `CREATE TABLE` :

- **Affinité, modification de schéma, `ATTACH`/`DETACH` et hooks d'autorisation
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` implémente
  les règles d'affinité SQLite §3.1 insensibles à la casse, la compatibilité
  STRICT et les priorités de coercition ; `alter_table_api/restriction` classe
  les rejets de schéma `ADD COLUMN` et `DROP COLUMN` ;
  `attach_detach_api/{directive, engine}` applique les alias réservés
  `main`/`temp`, les limites d'attachement et les recherches insensibles à la
  casse ; et `authorizer_api/{decision, engine}` modélise les verdicts de
  blocage de préparation `SQLITE_OK`/`DENY`/`IGNORE` ainsi que l'état des
  emplacements.
- **Liaison de paramètres, de blobs, de texte et de zeroblobs (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` valide les tailles de blob 32 bits v1
  (`INT32_MAX`) et 64 bits v2 et associe les violations à
  `SQLITE_RANGE`/`MISUSE`/`TOOBIG` ; `bind_parameter_api/{descriptor, table}`
  associe les paramètres `?`/`?NNN`/`:name`/`@name`/`$name` à des emplacements
  indexés à 1 ; `bind_text_v2/{spec, engine}` impose des nombres pairs d'octets
  pour les liaisons UTF-16 ; et `bind_zeroblob/{spec, engine}` borne les tailles
  v1 négatives à des blobs de longueur nulle et applique les limites
  `LimitBudget` de connexion sur les liaisons v2.
- **Bitvecs et analyse de cellules d'arbre B (`bitvec_api`, `bitvec_test_api`,
  `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}` modélise des feuilles
  de 512 octets (4096 bits), des nœuds de hachage à 125 entrées et la promotion
  à 126 éléments vers des nœuds internes ; `bitvec_test_api/{bitvec, harness}`
  pilote des séquences set/clear/reset de `PagerBitmap` arrondi à l'octet avec
  compteurs de doublons/manquements ; et
  `btree_cell_parse_api/{cell_kind, parsed}` valide les octets de type de page
  (`0x0D`/`0x05`/`0x0A`/`0x02`), les chaînes de débordement et les invariants
  structurels.
- **Politiques/opcodes de changeset, points de contrôle, sommes de contrôle et
  données client (`changeset_apply_policy`, `changeset_op_codes`,
  `checkpoint_frame_range`, `cksm_file`, `client_data`)** —
  `changeset_apply_policy/{flags, policy}` suit les bits
  `SQLITE_CHANGESETAPPLY_*` et les résultats par conflit ;
  `changeset_op_codes/{conflict, row_op}` associe les motifs de conflit (1–5),
  les dispositions (`OMIT`/`REPLACE`/`ABORT`) et les opérations de ligne
  (`INSERT`/`UPDATE`/`DELETE`) ; `checkpoint_frame_range/{range, session}` vide
  des plages inclusives de trames indexées à 1 à travers les phases
  copy/sync/truncate/done ; `cksm_file/{status, engine}` pilote les passes
  d'octets réservés et de détection de corruption `SQLITE_FCNTL_CKSM_FILE` ; et
  `client_data/registry` stocke des emplacements de handles nommés par connexion
  avec destructeurs de libération.
- **Collations, métadonnées de colonne/UTF-16, validation phase deux, options de
  compilation et valeurs par défaut `CREATE TABLE` (`collation_policy_api`,
  `column_origin`, `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`
  implémente `BINARY`, `NOCASE` avec repli de casse ASCII et `RTRIM` avec
  suppression des espaces de fin ; `column_origin/{info, engine}` et
  `column_text16/{view, engine}` exposent les métadonnées d'origine de colonne
  et les accesseurs d'octets/unités de code UTF-16 ;
  `commit_phasetwo/{phase, engine}` suit les transitions d'état
  `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`) ; `compile_option_detail/{category,
  flags}` indexe les drapeaux de compilation `SQLITE_*` bien connus de façon
  insensible à la casse ; et `create_table_default_cols/{implicit, infer}` gère
  les alias `rowid`/`_rowid_`/`oid` ainsi que la désambiguïsation des collisions
  `_N` pour `CREATE TABLE ... AS SELECT`.

### Références inter-bases, vtabs CSV/dbpage/declare, handles DB, DQS, EQP/EXPLAIN, planificateurs d'expressions et codes étendus {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Vingt et un sous-systèmes supplémentaires en pur Verum complètent le catalogue
multi-fichiers `c..e` pour la résolution de schémas inter-bases, les
déclarations CSV/`sqlite_dbpage`/vtab, les indications de curseur, les
métadonnées d'objets fichiers et de handles DB, la libération de mémoire
lookaside, les valeurs par défaut, les clés étrangères différées, les
destructeurs de liaison, les chaînes entre guillemets doubles, la planification
de suppression de modules, le formatage `EXPLAIN`/`EXPLAIN QUERY PLAN`, les
rappels de ligne exec, le repliement de constantes/décorrélation/indexation/
précédence d'expressions et la projection des codes de résultat étendus :

- **Références inter-bases, indications de curseur, handles DB, objets fichiers
  et libération mémoire (`cross_db_ref_api`, `cursor_hint_codes`,
  `database_file_object`, `db_handle`, `db_release_memory_api`)** —
  `cross_db_ref_api/{reference, resolver}` résout les tables qualifiées et non
  qualifiées dans l'ordre `main → temp → attached` ;
  `cursor_hint_codes/{flag, hint}` encode les bits `BTREE_*` de recherche/
  chargement en masse et les indications de plage/drapeaux ;
  `database_file_object/{handle, registry}` et `db_handle/{handle, engine}`
  exposent les correspondances schéma-vers-fichier et les accesseurs
  `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` ; et
  `db_release_memory_api/{lookaside, engine}` vide les dalles lookaside à
  taille fixe parallèlement aux octets libérables du cache de pages.
- **Options/gardes/déclarations de tables virtuelles et plans de suppression de
  modules (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`,
  `drop_modules`)** — `csv_vtab_api/{options, schema}` modélise les options de
  délimiteur/guillemets CSV et l'inférence `CREATE TABLE x(c0 TEXT, ...)` ;
  `dbpage_vtab_api/{row, write_guard}` applique les gardes d'écriture en
  lecture seule, `writable_schema` sur la page 1 et transaction active ;
  `declare_vtab_api/{declaration, engine}` valide les déclarations `CREATE` de
  vtab ; et `drop_modules/{keep_list, plan}` partitionne les modules enregistrés
  en ensembles conservés et supprimés autour de `recommended_safe_keep`.
- **Valeurs par défaut, clés étrangères différées, destructeurs et chaînes
  entre guillemets doubles (`default_value_api`, `deferred_fk_api`,
  `destructor_api`, `double_quoted_string_api`)** —
  `default_value_api/{current_marker, form}` distingue les constantes d'exécution
  `CURRENT_*`, les littéraux et les expressions interdites dans `ADD COLUMN` ;
  `deferred_fk_api/{constraint_mode, violation_set}` suit l'application des clés
  étrangères à l'instruction par opposition à la validation et les comptes de
  violations en attente ; `destructor_api/{kind, engine}` modélise les pointeurs
  `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` et la comptabilisation des
  appels ; et `double_quoted_string_api/{context, resolver}` applique les règles
  de repli DQS défensif/hérité tout en rejetant le DQS hérité dans `PRAGMA`.
- **Sortie plan de requête / opcodes, rappels exec et codes de résultat étendus
  (`eqp_node_emitter`, `exec_row_callback`, `explain_opcode_dump`,
  `extended_codes`)** — `eqp_node_emitter/{node, render}` suit les profondeurs
  de nœuds `EXPLAIN QUERY PLAN` de façon sûre vis-à-vis des cycles et rend des
  arbres indentés par `|--` ; `exec_row_callback/{row, verdict}` vérifie
  l'arité des lignes de rappel et associe les retours non nuls à `SQLITE_ABORT`
  (`4`) ; `explain_opcode_dump/{row, formatter}` formate les lignes `EXPLAIN` à
  huit colonnes délimitées par des barres verticales ; et
  `extended_codes/{state, engine}` projette les codes d'erreur étendus ou les
  masque sur leur code primaire de 8 bits lorsque l'option est désactivée.
- **Repliement de constantes, décorrélation, index d'expressions et précédence
  des opérateurs (`expr_const_folding`, `expr_decorrelation`, `expr_index_api`,
  `expr_precedence_api`)** — `expr_const_folding/{level, classify}` évalue le
  treillis de borne inférieure à quatre niveaux du repliement de constantes et
  l'éligibilité à la remontée hors boucle de lignes ;
  `expr_decorrelation/{position, eligibility}` classe les verdicts de
  décorrélation pour les sous-requêtes semi-jointure, anti-semi-jointure,
  scalaires et `FROM` ; `expr_index_api/{expr_key, spec}` sépare les index
  simples, mixtes et purement d'expressions ; et
  `expr_precedence_api/{op, level}` encode les 32 opérateurs d'expression de
  SQLite sur 11 niveaux de précédence et les associativités gauche/droite/non.

### Drapeaux VFS et catalogues mono-fichier `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

Cinq catalogues de drapeaux VFS L0 et trente-quatre catalogues mono-fichier
`a..c` étendent la conformité de l'interpréteur sur les masques de bits de
l'API C SQLite, les portes PRAGMA, les règles d'équilibrage et de recherche
d'arbre B, les accesseurs de paramètres et de colonnes ainsi que les
évaluateurs d'expressions SQL :

- **Catalogues de drapeaux VFS L0 (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — encodent `SQLITE_ACCESS_*`, les classes de
  taille d'écriture atomique `SQLITE_IOCAP_*`, les transitions de promotion
  `SQLITE_LOCK_*` §7.4, l'arrondi de région sur 32 KiB / `SQLITE_SHM_*` à
  8 emplacements et les masques de bits `SQLITE_SYNC_*`.
- **Catalogues d'agrégats, de liaison, de sauvegarde, d'auto-incrémentation et
  de Bloom (`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`,
  `autoincrement_register_api/register_`, `backup_attach_api/init_spec`,
  `bind_clear_api/engine`, `bind_parameter_count_api/count`,
  `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`,
  `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`,
  `clear_bindings_api/clear`)** — figent l'allocation d'emplacements d'agrégats,
  la répartition `xStep`/`xFinal`/`xValue`/`xInverse` des fonctions de
  fenêtrage, les plafonds monotones d'`AUTOINCREMENT`, les vérifications de
  descripteurs d'initialisation de sauvegarde, les règles de décompte/index/
  nom/effacement/destructeur de pointeur de paramètres et les heuristiques de
  taux de faux positifs (FPR) de filtres de Bloom.
- **Équilibrage/recherche d'arbre B, temporisation busy et vtab `carray()`
  (`btree_balance_invariant/invariant_`, `btree_balance_strategy/strategy`,
  `btree_seek_op_codes/op`, `busy_retry_policy/schedule`,
  `carray_vtab_api/vtab`)** — vérifient sept invariants d'arbre B, la sélection
  de stratégie `balance_quick`/`deeper`/`nonroot`, les inversions de recherche
  `EQ`/`GE`/`LE`/`GT`/`LT`, le calendrier par défaut du gestionnaire busy en
  12 étapes ainsi que les contrôles de type d'élément et de filtre de
  `carray()`.
- **Portes et dimensionnement PRAGMA (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — couvrent
  les nombres magiques ASCII gros-boutistes (BE) d'`application_id` à l'offset
  68, `auto_vacuum` sur base vide, les avertissements `automatic_index` du
  planificateur, les calculs `cache_size` en pages/KiB, le repli de casse ASCII
  de `LIKE`, `SQLITE_CORRUPT` (`11`) de `cell_size_check` et la résolution de
  disponibilité de `compile_options`.
- **Expressions SQL, accesseurs de colonnes, SELECT composé et actions de
  conflit (`between_op_api/rewrite`, `case_when_api/shape`, `char_fn_api/fn_`,
  `check_tri_valued_api/verdict`, `column_count_api/count`,
  `column_decltype_api/decltype`, `column_origin_name_api/trace`,
  `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — couvrent `BETWEEN`/`CHECK` trivalués
  (`275`), la nullabilité de `CASE`, les arités de
  `char`/`unicode`/`hex`/`unhex`, les coercitions de décompte/decltype/origine/
  type de colonne, l'enchaînement `UNION`/`INTERSECT`/`EXCEPT`, l'omission des
  NULL dans `concat_ws` et les codes `ON CONFLICT` (`ROLLBACK`..`REPLACE`).

### Catalogues mono-fichier `d..j` {#d-j-single-file-catalogue-subsystems}

Quarante catalogues mono-fichier `d..j` étendent la conformité de
l'interpréteur sur l'introspection de connexion, les machines à états PRAGMA
et de mode de journalisation, la validation DDL/FK, les règles d'expressions
et d'indications du planificateur ainsi que les fonctions intégrées
SQL/FTS5/JSON1 :

- **Introspection de connexion, erreurs et libération de mémoire
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — figent les phases de `sqlite3_data_count`, le
  `cacheflush` des pages sales, les noms de fichiers de schémas et motifs de
  lecture seule, les seuils de libération de cache par connexion, les gardes
  d'écriture `dbpage`, les 13 opcodes `SQLITE_DBSTATUS_*`, les décalages
  d'octets d'erreur SQL et recherches `errstr` primaires/étendus, ainsi que les
  durées de vie de pointeurs `sql`/`expanded_sql`/`normalized_sql`.
- **Portes PRAGMA, modes de journalisation et vacuum incrémental
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** —
  couvrent la détection de validations externes, le contrôle `foreign_keys` et
  `defer_foreign_keys` à portée transactionnelle, le conseil de fragmentation
  de liste libre, le bornage d'étapes `incremental_vacuum(N)`, six profils
  `journal_mode`, la planification de transitions WAL/rollback sous verrou
  exclusif et la troncature `journal_size_limit` post-validation.
- **DDL/DML, clés étrangères, vues et verbes de conflit
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — testent l'analyse de types déclarés
  `(N, M)` avec saturation en cas de dépassement, le partitionnement
  d'ensembles conservés `sqlite3_drop_modules`, les vérifications
  `DROP VIEW [IF EXISTS]`, l'ordonnancement d'écriture déclencheurs/FK en
  7 phases, les lignes `PRAGMA foreign_key_check` et les verbes de conflit
  `INSERT OR` (`1..5`).
- **Expressions, indications du planificateur, littéraux et hachage
  d'identifiants (`date_modifier_grammar/modifier`,
  `expr_affinity_resolver/node`, `expr_collation_carry/rule`,
  `expr_in_subquery_api/strategy`, `float_literal_guard/guard`,
  `hash_api/table`, `index_hint_api/hint`, `index_scan_hint_api/flag`)** —
  valident les unités et modificateurs date/heure, l'affinité d'expression
  §4.2 et la priorité de propagation `COLLATE`, les stratégies de
  matérialisation de sous-requêtes `IN`, les gardes de classes de stockage
  REAL contre INTEGER, la table `HashTable` ASCII insensible à la casse, les
  indications `INDEXED BY`/`NOT INDEXED` et les masques de bits d'indications
  de balayage.
- **Fonctions SQL, agrégats JSON, FTS5 et tables virtuelles
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — couvrent les
  spécificateurs `%q`/`%Q` de `printf`/`format`, les 13 rappels auxiliaires
  FTS5 et le rendu des occurrences `offsets()`, les valeurs par défaut et
  directions de `generate_series`, les réductions de plage d'index
  `LIKE`/`GLOB`, `iif()` trivalué et les accumulateurs
  `json_group_array`/`json_group_object` de sous-type `'J'` (`0x4A`).

### Catalogues mono-fichier `j..r` {#j-r-single-file-catalogue-subsystems}

Quarante catalogues mono-fichier `j..r` étendent la conformité de
l'interpréteur sur la sémantique de fusion/parcours JSON1, les règles SQL
NULL/numériques/de tri, les bascules de durabilité et d'isolation PRAGMA, les
budgets de pager/cache/mmap et les contrats d'API C open/prepare/readonly :

- **JSON1, mots-clés, opérateurs SQL et assistants NULL/numériques
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — couvrent les verdicts JSON Merge Patch RFC 7396, les parcoureurs à
  8 colonnes `json_each`/`json_tree`, les 147 mots-clés SQLite et les conseils
  de mise entre guillemets, la validation `LIKE ESCAPE`, les gardes de
  dépassement `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, l'évaluation
  `NULLIF`/`COALESCE`/`IFNULL`, les coercitions d'affinité NUMERIC et l'analyse
  de littéraux décimaux/`0x`/`0b`/scientifiques.
- **Collations, tri, longueurs en octets et fonctions intégrées PRNG
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — valident le
  repli d'octets ASCII `NOCASE` par rapport aux politiques de locale ICU, les
  largeurs de type sériel `octet_length()` (y compris la borne de 8 octets de
  `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` et les vérifications d'indice
  de colonne, les seuils d'amorçage/réamorçage de `sqlite3_randomness` ainsi
  que le bornage de `random()`/`randomblob(n)`.
- **Portes PRAGMA, bascules et politiques de durabilité
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — testent les
  réécritures `legacy_alter_table`, les versions de format de schéma `1..4`,
  `locking_mode` WAL-sans-SHM et les bascules paresseuses, les plafonds
  d'échantillons `analysis_limit`, les basculements différés de `foreign_keys`
  à la frontière transactionnelle, les masques de bits `optimize`, les portes
  `query_only` `SQLITE_READONLY` (`8`), les rangs de durabilité `synchronous`
  `OFF`..`EXTRA` et les règles de cache partagé/WAL `read_uncommitted`.
- **Mémoire, cache de pages, mmap, cadencement de sauvegarde et réécriture
  (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — figent le routage lookaside scindé
  petit/grand, l'arrondi à la taille de page et les plafonds `mmap_size`, le
  cadencement et les calculs d'ETA de `sqlite3_backup_step`, le nombre de pages
  `cache_size` à `-2000` KiB, la validation en puissance de deux de
  `page_count` (`512..65536`) et les budgets de réécriture par seau à jetons.
- **Drapeaux d'ouverture/préparation, mutex, ticks de progression et modes
  lecture seule (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — couvrent les 14 classes `SQLITE_MUTEX_*`,
  les 11 drapeaux `SQLITE_OPEN_*` et les vérifications de conflits de modes, le
  parcours de queue SQL commentaires/espaces, les drapeaux d'épinglage
  `SQLITE_PREPARE_*`, les ticks `sqlite3_progress_handler`
  (`SQLITE_INTERRUPT = 9`), les 7 codes étendus `SQLITE_READONLY_*` et la
  résolution de repli `-shm` en lecture seule.

### Catalogues mono-fichier `r..z` {#r-z-single-file-catalogue-subsystems}

Les soixante-quatre derniers catalogues mono-fichier `r..z` complètent la
couverture de conformité de l'interpréteur sur l'ensemble de la surface de
catalogues de `core.database.sqlite.native` :

- **Déclencheurs, PRAGMA, durabilité et réglages temp/WAL
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — figent les limites de profondeur des
  déclencheurs récursifs (`SQLITE_TOOBIG = 18`), l'invalidation de cookie de
  schéma `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), les risques
  WAL/rollback de `synchronous`, la résolution du stockage `temp_store`, les
  migrations `user_version` au décalage 60, les économies de troncature
  `VACUUM` et les réinitialisations `wal_autocheckpoint` sur 1000 trames.
- **Cycle de vie des instructions, scanstatus, télémétrie et état des
  transactions (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`,
  `stmt_expired/engine`, `stmt_isexplain_api/probe`,
  `stmt_readonly_api/classify`, `stmt_status_op_codes/op`,
  `system_errno_api/probe`, `total_changes64_api/counters`,
  `trace_v2_payload_api/payload`, `txn_state_api/state`,
  `update_hook_payload/event`)** — testent les 8 opcodes `SQLITE_SCANSTAT_*` et
  9 `SQLITE_STMTSTATUS_*`, les sondes d'état d'instruction occupée/expirée/
  EXPLAIN/lecture seule, les classificateurs errno POSIX et Windows, les
  compteurs de modifications de lignes 64 bits avec saturation 32 bits, les
  masques `SQLITE_TRACE_*`, les promotions `txn_state` multi-schémas et les
  portées de base de données `update_hook`.
- **Planificateur, statistiques, sous-requêtes, trieurs et sous-programmes VDBE
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — valident les instantanés avant/après
  `RETURNING`, les balayages d'index inverses, les passes de déversement et de
  fusion du trieur K-voies, les lignes et blobs d'échantillons `sqlite_stat1`/
  `sqlite_stat4`, l'équilibre cession/reprise de coroutine, les stratégies
  d'aplatissement/matérialisation/coroutine de sous-requêtes, les blocages de
  troncature `DELETE`, l'aplatissement `UNION ALL` et les piles d'appels de
  sous-programmes VDBE.
- **Valeurs, encodage, constructeurs, fonctions SQL et paramètres URI
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — couvrent
  la recherche `regexp(pattern, subject)`, les sous-types `'J'`/`'B'` et
  `SUBTYPE_NOCHANGE`, les types sériels d'enregistrement `0..13+`, la
  sémantique UTF-8 et `TOOBIG` (`18`) de `sqlite3_str`, `string_agg`, les
  décodeurs stricts `Int64` et de paramètres URI, `unixepoch()`, la validation
  UTF-8 RFC 3629, les étiquettes d'audit `frombind` et la correspondance typée
  `value_pointer`.
- **Configuration API C, autorisation, instantanés, horloge/PRNG VFS et
  zeroblobs (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — figent les 33 codes
  d'action d'autorisation, les enveloppes dépréciées de cache partagé et de tas
  souple, les comparaisons de sels d'instantanés WAL, les 20 bascules
  `SQLITE_DBCONFIG_*` (`1000..1019`), le formatage de version `3045002`,
  `xCurrentTimeInt64`/`xRandomness`/`xSleep` VFS et les régions de
  matérialisation `zeroblob`.
- **Protocoles de tables virtuelles, opcodes de contrôle de fichier et
  barrières SHM (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — valident les
  16 opcodes `SQLITE_INDEX_CONSTRAINT_*`, les modes `DISTINCT` `0..3`, la
  diffusion en continu `vtab_in_first`/`_next`, les actions d'omission
  `vtab_nochange`, les surcharges `xFindFunction`, `xRename`,
  `xSavepoint`/`xRelease`/`xRollbackTo`, la classification `xUpdate`, les 40
  opcodes `SQLITE_FCNTL_*` et les barrières à double vérification `MoSeqCst`
  `xShmBarrier`.

## Cheminement d'un INSERT (de bas en haut) {#how-an-insert-flows-bottom-up}

Pour cerner « ce que fait réellement le moteur » :

1. **L7** reçoit `db.execute("INSERT INTO t VALUES (1)")`. La
   porte de capacité vérifie que la connexion est `CmWrite` ou `CmAdmin`.
2. **L6** acquiert le cache d'instructions préparées ; si le SQL n'est pas
   en cache, appelle `compile(sql)` sur **L5**.
3. **L5.lexer** segmente `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`,
   `)`.
4. **L5.parser** assemble `SqlStatement.SInsert(InsertStmt { … })` dans
   l'AST.
5. **L5.resolver** lie `t` à l'identifiant de table du cache de schéma, résout
   les types de colonnes, applique l'affinité au littéral `1`.
6. **L5.planner** choisit le « chemin rowid » (aucun index nécessaire pour une
   insertion d'une unique valeur littérale) et produit un petit plan.
7. **L5.codegen** émet un `VdbeProgram` composé d'opcodes incluant
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** initialise les curseurs depuis la connexion ; **L4.interpreter**
   exécute `step()` jusqu'à `Done` ou `ExecError`.
9. **L4.opcodes** (`Insert`) écrivent dans le stockage de lignes du curseur ou, pour
   les curseurs adossés à des pages via `cursor_btree_bridge`, appellent `op_insert` sur la
   page feuille matérialisée (renvoyant une erreur plutôt que de scinder si la
   feuille risque de déborder).
10. Lors de la persistance sur disque, les pages sales transitent par **L1.page_cache**,
    **L1.pager** (trame WAL ou journal rollback) et **L0.posix_vfs**
    (`pwrite` + `fsync`) à la validation.
11. **L4** renvoie `Done` à **L6** qui réécrit les positions des curseurs et
    les écritures de lignes en attente dans la connexion.
12. **L7** associe `Done` à `Result.Ok(())`.

Si quoi que ce soit échoue en L1..L4, l'erreur remonte sous forme d'`ExecError(code,
msg)`, est encapsulée par L6 en `StmtError`, et L7 l'expose comme
`SqliteApiDbError.DbStmtError(_)` (ou l'une des variantes L7 plus spécifiques si le
code correspond à une classe bien connue — `SqliteApiDbError.DbConstraint`,
`SqliteApiDbError.DbBusy`, `SqliteApiDbError.DbReadonly`). La couche d'adaptation dans
`core.database.sqlite.error` associe ces variantes L7 internes aux variantes
communes `DbError.Adapter` et `DbError.QueryFailed` de Spindle.

### Capacités de dérivation de clé de chiffrement {#encryption-kdf-capabilities}

Le chiffrement au niveau des pages sous `core.database.sqlite.native.encryption.kdf` sépare la **capacité KDF sémantique** de la complétude de l'archive :

| Algorithme | Constructeur | `capability()` | Comportement de `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Copie une clé fournie par l'appelant correspondant à `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Dérive une clé via PBKDF2-HMAC-SHA256 selon la RFC 8018 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Valide les bornes des paramètres et renvoie `KdfError.KeUnsupported(...)` sans repli silencieux |

Interrogez `supported_kdf_names()` ou `kdf_capability_by_name(&name)` avant d'ouvrir une base de données chiffrée lorsque vous présentez des choix de KDF aux appelants :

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

Les modules frères sous `core.database.sqlite.native.encryption` couvrent la sélection des pages, la rotation des clés et le cadrage AEAD :

- **`encryption.policy`** — `EncryptionPolicy` sélectionne via `should_encrypt` s'il faut chiffrer toutes les pages (`EpEncryptAll`), les pages utilisateur `>= 2` tout en laissant l'en-tête SQLite de la page 1 lisible (`EpUserPagesOnly`), ou aucune page (`EpNone`).
- **`encryption.key_ring`** — `KeyRing` suit le matériel de clé actif et historique au fil des rotations : `install` ferme la fenêtre de validité de la clé active précédente et renvoie un `key_id` monotone, `lookup` résout les clés historiques pour le déchiffrement pendant la rotation, et `retire` supprime uniquement les clés historiques tout en refusant de retirer la clé active courante.
- **`encryption.cipher`** — Les implémentations de `PageCipher` incluent `null_cipher()` (passage transparent sans surcoût d'octet), `aes_gcm_cipher(key)` (AES-256-GCM) et `chacha20_cipher(key)` (ChaCha20-Poly1305), ces deux dernières cadrant les pages sous la forme `nonce (12B) || ciphertext || tag (16B)` et signalant `CeAuthFailure` en cas de mauvaise clé ou d'octets altérés et `CeMalformedPage` en cas de trames tronquées.

## Stratégie de test par couche {#testing-strategy-per-layer}

| Couche | Fumée (typecheck-pass) | Tests d'exécution | Tests par propriétés | Différentiel vs C-SQLite |
|--------|------------------------|-------------------|----------------------|--------------------------|
| L0 | ✓ (catalogues par méthode VFS) | ✓ `memdb_open_write_read.vr` | échafaudé, pas encore de harnais | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (page unique) ; multi-pages rétrogradé en typecheck-pass (perf interpréteur) | vecteurs de rejeu de journal | — |
| L2 | ✓ (varint, affinité, collation, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | aller-retour varint | vecteurs d'octets contre C |
| L3 | ✓ | — | échafaudé | — |
| L4 | ✓ (par opcode) | — | — | — |
| L5 | ✓ (par fonctionnalité SQL) | — | — | Fixtures différentielles SQL inter-implémentations vs C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Comparaison des résultats observés {#comparing-observed-results}

Le comparateur différentiel accepte deux valeurs `RunResult` et un mode de comparaison. Les lignes exactes préservent l'ordre. L'équivalence d'ensemble de lignes autorise le réordonnancement et exige la même multiplicité pour chaque ligne. Les comparaisons de classes d'erreurs exigent que les deux exécutions signalent la classe d'erreur attendue.

Pour une comparaison d'effets de bord, construisez l'observation avec `side_effect(changes, last_insert_rowid, pragmas_after)`. Chaque `pragma_state(name, value)` enregistre un réglage observé. Le comparateur vérifie à la fois les compteurs ainsi que les noms et valeurs observés, y compris les observations répétées. Modifier un seul réglage produit une divergence même lorsque le nombre d'observations reste identique.

### Compilation de la bibliothèque {#building-the-library}

Le précompilateur de la bibliothèque standard vérifie les modules sources sélectionnés et abaisse les corps de méthodes selon la politique VBC stricte. Une référence non résolue dans une méthode de bibliothèque doit être corrigée dans le module qui déclare l'appel. Une vérification sémantique échouée empêche la publication de l'archive de bibliothèque.

## Voir aussi {#see-also}

- [`core.database`](./database) — présentation générale du framework Spindle, niveaux de
  capacité, mise en pool de connexions et API publique SQLite.
- [`core.database.postgres`](./database-postgres) — pilote PostgreSQL en pur Verum.
- [`core.database.mysql`](./database-mysql) — pilote MySQL 8 en pur Verum.
- Le garde-fou de nommage des catalogues — un test CI qui parcourt
  `core/database/sqlite/native/` à chaque exécution et empêche le
  masquage de noms de la stdlib à l'intérieur des catalogues
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
