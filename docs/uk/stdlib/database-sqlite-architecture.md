---
title: "Loom — поглиблений огляд рушія SQLite"
description: "Пошарова архітектура core.database.sqlite.native — від VFS до публічного API, з розбором модулів, потоком даних та інваріантами шарів."
status: partial
status_detail: "Кільце 5 (domain). Нативні шари SQLite від L0 до L7 мають покриття тестами відповідності в інтерпретаторі для l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} та підсистем alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} і window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; повна багатосторінкова персистентність пейджера, реальне відновлення на диску та міжрушійна диференційна валідація SQL залишаються частковими."
sidebar_position: 2
locale: "uk"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/uk/docs/stdlib/database-sqlite-architecture"
---

# Loom — поглиблений огляд рушія SQLite {#loom-sqlite-engine-deep-dive}

Ця сторінка доповнює високорівневий огляд у [`core.database`](./database)
пошаровим розбором кожного модуля в каталозі
`core/database/sqlite/native/l*`. Використовуйте її як порядок читання під час
ознайомлення із самим рушієм (на відміну від поверхні каталогів специфікацій).

Архітектура поділена на вісім шарів, від L0 до L7, із двома непорушними
правилами: кожен шар залежить лише від шарів нижче за нього, і кожен шар
має рівно одну стабільну межу догори. Каталоги розміщуються *поруч*
із рушієм — це типізовані специфікації, які споживає шар, відповідальний
за відповідну функцію, а не частина ланцюжка викликів.

Поділ на шари (повторений тут, щоб вам не знадобився жоден зовнішній
довідник):

| Шар | Відповідальність | Контракт догори для вищого шару |
|-----|------------------|---------------------------------|
| L0 | VFS — відкриття файлу / pread / pwrite / fsync / блокування | побайтове сторінкове введення-виведення на віртуальному файлі |
| L1 | Пейджер — кеш сторінок, режим журналювання (відкат або WAL), CRC | типізовані дескриптори `PageFrame` із гарантіями контрольних сум |
| L2 | Кодек записів — varint, стовпцеве розташування, спорідненість типів | кодек заголовків `SerialType` + правила спорідненості/зіставлення |
| L3 | B-дерево — індексні сторінки, балансування, діапазонний перегляд | `Btree` + `BtreeCursor` + допоміжні функції компонування комірок/сторінок |
| L4 | VDBE — інтерпретатор байткоду, регістровий файл | потік `Opcode` (`VdbeProgram`) → потік рядків |
| L5 | Компілятор — SQL → програма VDBE | `VdbeProgram` із `Text` SQL |
| L6 | Сесія — багатооператорний стан, точки збереження, перехоплювачі | представлення `SqliteNativeConnection` з областю видимості сесії |
| L7 | Публічний API — `Database`, `PreparedStatement` | поверхня, до якої прив'язується кожен користувач |

## Загальний огляд {#bird-s-eye}

```text
                ┌──────────────────────┐
                │  L7  Публічний API   │  Database, PreparedStatement
                │     (фасад)          │  open_*, query_*, transaction
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L6  Сесія           │  SqliteNativeConnection, SchemaCache,
                │     (стан з'єднання) │  міст до/від курсорів L4
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L5  Фронтенд SQL    │  лексер→парсер→AST→резолвер
                │     (текст → байткод)│  →планувальник→кодогенератор
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L4  VDBE            │  VdbeProgram, Register,
                │     (байткод-ВМ)     │  таблиця курсорів
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L3  B-дерево        │  Cursor, Page, Balance,
                │     (сторінки ключів)│  ланцюжок переповнення
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L2  Записи (Record) │  Varint, спорідненість типів,
                │     (кодек рядків)   │  зіставлення (collation), суворий режим
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L1  Пейджер         │  Actor, кеш сторінок,
                │     (надійні стор.)  │  WAL + журнал відкату
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L0  VFS             │  VfsProtocol, MemDb,
                │     (сирі байти)     │  Posix, Mock, блокування, shm
                └──────────────────────┘
```

Читайте зверху вниз, щоб зрозуміти «що становить публічна поверхня», і знизу вгору,
щоб зрозуміти «що насправді виконує INSERT». Решта цього документа розглядає
шари знизу вгору, адже саме в такому порядку компонуються гарантії.

## Швидкий старт {#quick-start}

Випробуйте в роботі VFS рівня L0 у пам'яті (`memdb_vfs`) разом із кодуванням varint рівня L2 (`varint`) та виведенням спорідненості типів SQLite §3.1 (`affinity`):

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: кодуємо 64-бітний varint ідентифікатора rowid і визначаємо спорідненість стовпців SQLite.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: записуємо закодований varint у файл VFS у пам'яті та зчитуємо його назад.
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

## L0 — віртуальна файлова система {#l0-virtual-filesystem}

**Відповідальність.** Приховати операційну систему за мінімальним
протоколом надійного зберігання байтів. Усе вище L0 взаємодіє виключно з
`VfsProtocol`. Цей шар НЕ знає про сторінки, транзакції
чи SQL — лише про файли та байти.

**Модулі в `core/database/sqlite/native/l0_vfs/`**

| Файл | Призначення |
|------|-------------|
| `vfs_protocol.vr` | Визначення протоколу `VfsProtocol` (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`), бітове поле `OpenFlags`, перелік `AccessKind`, `VfsError` |
| `file_vfs.vr` | Спільна синхронна файлова реалізація VFS, що підтримує платформні адаптери |
| `posix_vfs.vr` | Бекенд для Linux і macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); повторно експортує `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` поверх `core.sys.common` і платформних модулів системних викликів/`libSystem` |
| `win32_vfs.vr` | Бекенд для Windows (`@cfg(target_os = "windows")`); повторно експортує `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Реалізація суто в ОЗП для баз даних `:memory:` і прогонів DST. Вирівняне за сторінками блокове сховище; детерміноване |
| `mock_vfs.vr` | Бекенд впровадження несправностей (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — використовується для детермінованого імітаційного тестування |
| `locking.vr` | П'ятистановий скінченний автомат файлових блокувань SQLite (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) і відомі байтові зсуви `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Локальні для процесу сегменти індексу WAL із відображенням регіонів та рекомендаційними блокуваннями |
| `clock.vr` | Поверхні `xCurrentTime` / `xCurrentTimeInt64`; див. каталог `vfs_xcurrenttime_api` |
| `registry.vr` | Реєстр іменованих VFS (`sqlite3_vfs_register`); розв'язує ланцюжок VFS під час відкриття |
| `mod.vr` | Публічні повторні експорти |

`ShmSegment.map(index, size, extend)` повертає змінний зріз регіону розміром 32 КіБ.
Новий регіон заповнюється нулями. Коли зріз виходить з області видимості, повторне
відображення того самого індексу відкриває записані через нього байти. Відсутній індекс за
`extend=false` повертає `NotFound`. Обидві реалізації сегментів зберігають свої
регіони в пам'яті процесу. `MappedFileShm` також записує шлях VFS.

**Межа догори.** `SqliteFile` (дескриптор відкритого файлу) разом з
екземпляром `VfsProtocol`. L1 отримує обидва під час відкриття з'єднання та
утримує їх протягом усього часу життя з'єднання.

**Інваріанти.**
- Файловий дескриптор ніколи не переживає свій екземпляр VFS.
- Переходи блокувань слідують лінійній послідовності у `locking.vr`;
  неприпустимі стрибки (наприклад, напряму `SHARED → EXCLUSIVE`) повертають
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` має генерувати недетерміновані байти для продуктивного
  використання; каталог `vfs_xrandomness_api` класифікує джерела за
  якістю, тому продуктивний `PosixVfs` відхиляє фіктивну або низькоякісну
  ентропію.

**Димові перевірки часу виконання.**
- `memdb_open_write_read` — відкриває файл у пам'яті, записує 128 байтів за зсувом 0 і зсувом 4096, зчитує обидва назад із побайтовою точністю та закриває.

## L1 — пейджер (актор) {#l1-pager-actor}

**Відповідальність.** Перетворити сире байтове сховище на надійні транзакційні
*сторінки*. Володіє кешем сторінок, журналом WAL або журналом відкату, а також
циклом контрольних точок (checkpoint). Усе вище L1 бачить сторінки — ніколи байти.

**Модулі в `core/database/sqlite/native/l1_pager/`**

| Файл | Призначення |
|------|-------------|
| `pager.vr` | Публічна поверхня — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | Пейджер працює як актор під наглядом. Конкурентні читачі поділяють знімок; записи серіалізуються через поштову скриньку |
| `page_cache.vr` | LRU-кеш власних буферів сторінок. Мітки поколінь роблять недійсними застарілі записи. Закріплені (pinned) сторінки та поточні брудні сторінки залишаються резидентними, доки їх не можна буде звільнити. |
| `db_header.vr` | 100-байтовий заголовок файлу бази даних SQLite (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` за зсувом 68, `user_version` за зсувом 60 тощо). Зсуви прив'язані до каталогів `application_id_pragma` і `user_version_pragma` |
| `recovery.vr` | Виявлення гарячого журналу та відкат під час відкриття з'єднання. Див. каталог `hot_journal_detector` |
| `checkpointer.vr` | Цикл контрольних точок у режимі WAL. Працює як сусідній актор зі зворотним тиском через глибину поштової скриньки |
| `savepoint.vr` | Облік SAVEPOINT / RELEASE / ROLLBACK TO всередині пейджера |
| `snapshot.vr` | Реалізація sqlite3_snapshot_get / _open; підключається до `snapshot_get_open_api` |
| `wal_index.vr` | Хеш-секції WAL-індексу `.shm` у пам'яті, дубльовані заголовки, мітки читачів та обмежене відстеження зворотного заповнення (backfill) |
| `wal_page_arena.vr` | Арена `PageSlab` із мітками поколінь та `PageHandleMap` для буферів сторінок WAL |
| `wal_reader.vr` | Пошук кадрів WAL, обмежений знімком, і перевірка контрольних сум |
| `wal_state.vr` | Переходи станів лічильника кадрів, солі та зворотного заповнення (backfill) WAL |
| `wal_writer.vr` | Дописування кадрів WAL, публікація коміту у `WalIndex`, скидання з ротацією солі та обрізання |
| `wal_pager.vr` | Пейджер на основі WAL, що поєднує буферизацію читання власних записів (read-your-writes), заморожені знімки читачів і скидання до базового пейджера за `CheckpointMode` |
| `wal_actor_bridge.vr` | Міст повідомлень `WalPagerActor` (`wal_pager_apply`, `wal_pager_apply_batch`), що надає доступ до `WalPager` за протоколом актора пейджера |
| `dst_wrapped_pager.vr` | Інжектор збоїв за розкладом `DstWrappedPager` (`FaultDiskFull`, термінальний `FaultPowerLoss`) та хук повторного відкриття після збою |
| `vfs_injection.vr` | Фабрика `VfsInjection` (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) для вибору базової VFS під час відкриття пейджера |
| `journal/wal.vr` | Контрольна сума WAL і дротовий формат. 32-байтовий заголовок файлу передує кадрам, кожен із яких має 24-байтовий заголовок і одну сторінку даних. |
| `journal/rollback.vr` | Розташування журналу відкату — кодується згідно з `journal_header_api` |
| `mod.vr` | Публічні повторні експорти |

Шифри сторінок у `native.encryption.cipher` використовують 32-байтовий ключ.
AES-256-GCM і ChaCha20-Poly1305 кодують 12-байтовий nonce, зашифровані байти
сторінки та 16-байтовий тег автентифікації. Розшифрування повертає `CeAuthFailure`
за неправильного ключа або зміненого тегу, і `CeMalformedPage` для кадру, надто
короткого для вміщення nonce і тегу. Шифрування виводить nonce з номера
сторінки. Повторний запис тієї самої сторінки під тим самим ключем повторно використовує цей nonce, тому
ці конструктори вимагають свіжого ключа для такого перезапису.

**Доступ до сторінок.** `pager_read` повертає власний `PageFrame`. Використовуйте `page_number()`,
`bytes()` і `is_dirty()` для інспектування кадру. Щоб замінити сторінку, передайте
`PageFrame.new(number, data)` у `pager_write`. Записи досягають файлу бази даних
під час `pager_flush` або `pager_commit`.

**Інваріанти.**
- Кадр, повернений з операції читання, володіє образом своєї сторінки. Подальші заміни
  в кеші та контрольні точки зберігають байти в цьому кадрі.
- Магічне число WAL вибирає порядок байтів little-endian або big-endian для вхідних слів двох ковзних
  32-бітових сум. Відновлення перевіряє перші 24 байти заголовка файлу, потім
  перші вісім байтів кожного заголовка кадру та вміст його сторінки. Повторно відкритий
  записувач продовжує роботу з останнього підтвердженого коміту. [Формат файлу WAL SQLite](https://www.sqlite.org/fileformat2.html#walformat)
- Виявлення гарячого журналу запускається перед першим читанням під час кожного відкриття.

**Каталоги, що фіксують поведінку.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — кодек записів {#l2-record-codec}

**Відповідальність.** Кодувати й декодувати формат рядкового запису SQLite. Читає
послідовність байтів і створює список типізованих значень регістрів; записує
їх назад.

**Модулі в `core/database/sqlite/native/l2_record/`**

| Файл | Призначення |
|------|-------------|
| `record.vr` | Парсер/конструктор заголовка запису; коди типів із префіксом varint, за якими йдуть сирі байти корисного навантаження |
| `varint.vr` | Кодек varint SQLite (1..9 байтів; продовження за старшим бітом). Перевірено круговим перетворенням (round-trip) на векторах C-SQLite у `varint_roundtrip.vr` |
| `affinity.vr` | Класифікатор спорідненості типів (TEXT / NUMERIC / INTEGER / REAL / BLOB); відображає каталог `affinity_matrix_api` |
| `type_coercion.vr` | Неявне перетворення на основі спорідненості (TEXT→NUMERIC для арифметики; INTEGER→TEXT для конкатенації); 7-сторонній класифікатор |
| `collation.vr` | Структура-запис `Collation` (`CollationKind`, `UserCollationFn`, `CollationRegistry`); постачає BINARY, NOCASE, RTRIM у дереві |
| `strict.vr` | Забезпечення типів стовпців таблиць STRICT; відхиляє значення, які не відповідають оголошеному типу |
| `mod.vr` | Публічні повторні експорти |

**Межа догори.** `SerialType`, `RecordError`, `encode_record_header`
та `decode_record_header` (плюс класифікатори varint, спорідненості, зіставлення
та суворих типів) — L3 і L4 зберігають та декодують корисне навантаження записів усередині комірок B-дерева.

**Інваріанти.**
- Кругове перетворення: `decode_record_header(encode_record_header(ts))` відновлює `ts`
  для кожного коректного `List<SerialType>` (покрито набором тестів властивостей записів L2).
- Varint ніколи не створює кодування довше за 9 байтів; і ніколи —
  коротше за канонічний мінімум.
- Суворий режим (strict-mode) відхиляє значення тоді й лише тоді, коли зведення за спорідненістю
  змінило б його.

**Каталоги, що фіксують поведінку.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-дерево {#l3-b-tree}

**Відповідальність.** Упорядковувати сторінки в упорядковані структури з ключами.
Володіє курсорами, що сканують уперед / назад / шукають за ключем, а також
алгоритмом балансування, який розщеплює та зливає сторінки під час вставки/видалення.

Вибрані модулі в `core/database/sqlite/native/l3_btree/`

| Файл | Призначення |
|------|-------------|
| `comparator.vr` | Порівнює знакові 64-бітові rowid і знаходить ключ або його позицію вставки на одній сторінці |
| `btree.vr` | Публічна неузагальнена поверхня `Btree` — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Високорівневі операції `btree_seek`, `btree_insert_at_cursor` та `btree_delete_at_cursor` над матеріалізованими сторінками `PageStore` |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (міст читання/запису рядків `op_insert`/`op_delete`/`op_column`/`op_rowid` живе у `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Спуск від кореня до листка, двійковий пошук комірок і навігація деревом сторінок уперед/назад |
| `page_layout.vr` | Формат сторінки з 4 видами комірок: листкова таблиці (0x0D), внутрішня таблиці (0x05), листкова індексу (0x0A), внутрішня індексу (0x02) |
| `balance.vr` | Балансувальник із 3 стратегіями (Quick / Deeper / Nonroot) згідно з `btree_balance_strategy` |
| `overflow.vr` | Ланцюжок переповнення корисного навантаження комірки. Пороги min/max-local відповідають формулі специфікації |
| `record_compare.vr` | Компаратор записів Binary, NOCASE, RTRIM і DESC відповідно до порядку класів зберігання SQLite |
| `integrity.vr` | Структурні перевірки сторінки B-дерева та окрема перевірка ланцюжка списку вільних сторінок |
| `mod.vr` | Публічні повторні експорти |

`check_page(page_no, page_bytes, page_start)` повідомляє номер сторінки для обрізаного заголовка або масиву вказівників, неприпустимого зсуву заголовка чи вказівника комірки поза межами оголошеної області вмісту. Невідомий тип сторінки зберігає свій сирий байт. Масив вказівників упорядковано за ключем, тому його фізичні зсуви можуть зростати або спадати. `check_tree` перевіряє передану кореневу сторінку. `check_freelist` проходить магістральним ланцюжком списку вільних сторінок і порівнює його кількість з оголошеною довжиною.

**Межа догори.** `BtreeCursor` — позиція зі станом усередині B-дерева;
непрозора для VDBE, окрім як через допоміжні функції курсора та міст L4.

`binary_search_cells` приймає кількість комірок відсортованої сторінки, ціль і
зворотний виклик, що читає ключ комірки за індексом. У разі збігу повертає цей індекс
з `Equal`. У разі промаху повертає першу більшу комірку з `Greater`, або
кількість комірок з `Less`, якщо курсор належить розмістити за кінцем. Порожня сторінка
повертає індекс нуль із `Less`.

`materialize_page(bytes, db_header_offset, budget)` зчитує комірки на одній
сторінці B-дерева. Створіть `budget` за допомогою `compute_local_payload_budget(page_size,
reserved)`, використовуючи значення заголовка бази даних. Використовуйте зсув 100 для першої сторінки і 0
для інших сторінок. Кодек перевіряє передану геометрію і зберігає зарезервовані
байти в кінці кожної фізичної сторінки.

`op_column` читає вибраний запис таблиці або індексу через сховище сторінок
курсора. Він слідує за сторінками переповнення, дотримується зарезервованих завершальних байтів і
декодує текст із кодуванням заголовка бази даних UTF-8, UTF-16LE або UTF-16BE.
Збережений SQL `NULL` залишається null у кожному стовпці. Використовуйте `op_rowid` для читання
знакового ідентифікатора рядка комірки таблиці. Відсутні сторінки, пошкоджені записи та
неприпустимі позиції курсора повертають помилки курсора.

`serialize_page` перепаковує матеріалізовану сторінку з її початковим розміром сторінки. Для
комірки з переповненням корисного навантаження матеріалізована комірка містить байти, збережені на
цій сторінці, та чотирибайтовий вказівник на першу сторінку переповнення. Читання
решти запису вимагає проходження ланцюжка переповнення. Вибір локальної
довжини корисного навантаження залежить як від типу сторінки B-дерева, так і від корисного розміру сторінки.
[Формат сторінок B-дерева SQLite](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Корінь залишається за своїм наявним номером сторінки, коли змінюється його висота.
`apply_balance_decision` переміщує вміст B-дерева до виділеного нащадка
під час зростання. Надайте буфер цільової сторінки, коли база даних використовує
зарезервований простір. Під час стискання операція переходить до єдиного нащадка кореня.
Якщо його вміст уміщується в корені, результат містить замінний корінь
і номер дочірньої сторінки для виведення з експлуатації. Якщо не вміщується, результат не містить
жодних змін сторінок. Повернуті записи та вилучення мають застосовуватися
разом в одній транзакції пейджера. Заголовок бази даних на першій сторінці та наявні завершальні поля сторінок
залишаються на своїх фізичних місцях. Розширення VFS, що підтримує контрольні суми
або автентифіковані завершальні поля, володіє будь-якими змінами, яких ці поля потребують.

Операції курсора VDBE `op_insert` і `op_delete` записують закодовані
комірки матеріалізованого листка. Вставки вимагають повної комірки у сторінковому
форматі SQLite. Перед заміною сторінки записувач перевіряє її геометрію,
позицію курсора та простір для результату. Перша сторінка зберігає свій заголовок
бази даних, а кожна сторінка зберігає свій зарезервований хвіст. Операція, яка потребує
розщеплення, сусідньої сторінки, оновлення роздільника в батьківській сторінці або зміни ланцюжка переповнення, повертає помилку і
залишає збережену сторінку незмінною.

Архітектура B-дерева має такі інваріанти.
- Глибина B-дерева ніколи не перевищує `log_minfanout(table_size)`.
- Після `balance()` усі листкові сторінки мають заповнення ≥ min-local або є коренем.
- Ланцюжки переповнення ациклічні (перевіряється у `l3_btree/overflow.vr`).
- Упорядкування комірок повне: `key(cell[i]) < key(cell[i+1])` відповідно до
  зіставлення (collation) сторінки.

**Каталоги, що фіксують поведінку.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Відповідальність.** Виконувати програми байткоду, які генерує L5. Це
регістрова віртуальна машина в SSA-формі; `core/database/sqlite/native/l4_vdbe/opcode.vr`
визначає її набір інструкцій.

**Модулі в `core/database/sqlite/native/l4_vdbe/`**

| Файл | Призначення |
|------|-------------|
| `program.vr` | Скомпільований контейнер `VdbeProgram` — масив опкодів, пул констант, карта параметрів, дескриптори курсорів |
| `opcode.vr` | Перелік `Opcode`. Кожен варіант несе свій регістр операнда/ціль переходу вбудовано |
| `register.vr` | Тип значення `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | Таблиця курсорів на оператор — N слотів, індексованих за `cur_idx`; створює міст до курсорів L3 через `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Сторінкові операції курсора VDBE (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) поверх L3 `PageStore` |
| `cursor_btree_dispatch.vr` | Двобекендний диспетчер курсорів (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`), що спрямовує `CskBtree` до `PageStore`, а `CskEphemeral` — до сховища рядків |
| `interpreter.vr` | Покроковий цикл вибірки-декодування-виконання. `step(&mut VdbeState) → StepResult` повертає `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Оптимізація за вікном перегляду (peephole) на рівні байткоду; нині неактивна |
| `mod.vr` | Публічні повторні експорти |

`ABS` зберігає клас зберігання цілочисельних і дійсних аргументів. Для тексту та
BLOB вона зчитує десятковий префікс і повертає дійсне число. Аргумент без
числового префікса дає `0.0`. SQL NULL дає NULL. Модуль числа
`-9223372036854775808` перевищує діапазон знакового цілого, тому оператор
повідомляє `integer overflow`.

Скалярні форми `min` і `max` повертають NULL, якщо будь-який аргумент є NULL.
Вони порівнюють числа, текст і BLOB у порядку класів зберігання SQLite. Порівняння цілих
і дійсних чисел зберігають усі 64 біти цілого числа. Коли значення порівнюються як рівні,
`min` бере останній аргумент, а `max` — перший. Наприклад,
`min(7, 7.0)` повертає дійсне число, а `max(7, 7.0)` повертає ціле число.

Скалярні функції в `builtins.string_fns` зберігають увесь знаковий
64-бітовий діапазон. Для цілочисельного регістра, що містить `-9223372036854775808`,
`sql_quote` повертає десятковий текст, а `length` повертає 20, враховуючи
знак мінуса. У `builtins.datetime_fns` функція `date_fn` виводить рік перед
нульовим роком як `-0001`. Формат `%Y` у `strftime` рахує знак у межах
своєї чотирисимвольної ширини й виводить цей рік як `-001`. І `%s`, і
`unixepoch` дають `-1` для `1969-12-31 23:59:59.750`.

Автономний модуль `ssa.builder` будує граф потоку керування з типізованих
інструкцій. Ідентифікатор значення нуль зарезервовано, і перше свіже значення має ID
один. Значення надає свій ID та оголошений вид через `id()` і `kind()`.
`SsaProgram.value_count()` повертає наступний ID значення. Блок приймає phi-інструкції
на вході, звичайні інструкції в тілі та один
термінатор, тож порожній блок додає одну інструкцію до
`total_instr_count()`.

`Cfg.try_get_mut(id)` повертає `None` для блока поза графом.
`get(&id)` і `get_mut(&id)` вимагають наявного блока. Фіналізація конструктора
перевіряє кожного наступника й обчислює списки попередників. Читайте їх через
`prog.graph().get(&id).predecessor_count()` і `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` зчитує поточні термінатори й
проходить ребрами наступників від входу. Досяжний блок домінує сам над собою.
`immediate_dominator(&id)` повертає `None` для входу, недосяжного блока
або невідомого ID. Блок з'являється у `frontier_of(&id)`, коли `id` домінує над
одним із його досяжних попередників і строго не домінує над самим
блоком. Зворотне ребро може помістити заголовок циклу в його власну межу домінування. Недосяжні
блоки та невідомі ID мають порожню межу домінування й не домінують над жодними блоками.

Автономний оптимізатор SSA, `ssa.optimizer.optimize_ssa(&mut prog)`, повторює
видалення мертвого коду та протягування переходів (jump threading), доки обидва проходи не повідомлять про нуль редагувань.
Значення, які використовуються рядками результату, зворотними викликами, умовами розгалуження та адресами повернення,
зберігають свої транзитивні визначення живими, включно зі входами phi, що переносяться через цикл.

Протягування переходів згортає цілочисельну умову до хибної гілки для нуля та до
істинної гілки для будь-якого іншого значення. Умова null обирає хибну гілку. Видалення
ребра також видаляє його вхід із кожного phi у цільовому блоці. Коли
обидві гілки спрямовані на один і той самий блок, спільний вхід залишається. Протягування порожнього
ланцюжка переходів зберігає попередника, який постачає кожне phi-значення.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` призначає регістри визначенням
SSA та генерує явні призначення для обох гілок розгалуження. Входи phi
копіюються разом під час виконання їхнього вхідного ребра, включно зі зворотними
ребрами, що обмінюють два значення. Невизначений операнд або відсутній вхід phi
перериває пониження (lowering). Конвертер також відхиляє інструкції, які не може виконати,
включно з бічними виходами курсора, операціями агрегації та поверненнями з підпрограм.

**Межа догори.** `VdbeState` (лічильник програми + регістровий файл +
таблиця курсорів) плюс драйвер `step()`. L6 викликає `step()` і отримує
`Row(reg_start, n_cols)` для кожного рядка результату.

**Форма StepResult** (відображена в каталозі `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // досягнуто OP_Halt(0)
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // межа співпрограми; викликач входить повторно
    | ExecError(code: Int, msg: Text);
```

**Інваріанти.**
- Інтерпретатор ніколи не панікує на некоректній програмі — неприпустимі
  посилання на регістри / переходи поза межами повертають `ExecError`.
- Зупинка з помилкою завжди відкочує активну транзакцію (інваріант
  живе в акторному протоколі L1).

**Каталоги, що фіксують поведінку.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — фронтенд SQL {#l5-sql-frontend}

**Відповідальність.** Перетворити текст SQL на програму VDBE. Класичний
шестипрохідний конвеєр: **лексер → парсер → AST → резолвер → планувальник →
кодогенератор**.

**Модулі в `core/database/sqlite/native/l5_sql/`**

| Файл | Призначення |
|------|-------------|
| `lexer.vr` | Ручний DFA-токенізатор; створює `Token` із проміжком (span); розуміє ключові слова, ідентифікатори, числові літерали, рядки в одинарних лапках, ідентифікатори в подвійних лапках, квадратні дужки, параметри (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | Повний AST: `SqlStatement` (23 варіанти: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA тощо), `Expr` (19 варіантів), `JoinClause` |
| `parser/stmt.vr` | Диспетчеризація операторів верхнього рівня |
| `parser/ddl.vr` | CREATE / DROP / ALTER (таблиця, індекс, представлення, тригер) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, складені запити) |
| `parser/expr.vr` | Парсер Пратта для виразів; таблиця пріоритетів відображає `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Курсор токенів із передбаченням |
| `resolver.vr` | Розв'язання імен: посилання на стовпці, псевдоніми таблиць, пошук за схемою; створює повністю розв'язаний AST зі спорідненостями та типами стовпців |
| `planner.vr` | Планувальник на основі вартості. Обирає індекс проти сканування, порядок з'єднань, стратегію матеріалізації. Відображає каталоги `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Чистий аналізатор перетворення предикатів в `AccessPlan` (`plan_access`, `full_scan_plan`, `RangeOp`), що обирає пошук за rowid, пошук за індексом, діапазонне сканування, покривальне сканування або повне сканування з повторно об'єднаними залишковими предикатами |
| `plan_passes.vr` | Вбудовані переписування `PlanNode` (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) та виконавець конвеєра до нерухомої точки |
| `cost_annotated.vr` | Обгортки планів з анотаціями вартості, що прикріплюють оцінки селективності та кількості рядків до дерев `PlanNode` |
| `codegen.vr` | Генератор коду. Обходить розв'язаний AST і генерує опкоди з переміщуваними цілями переходів |
| `compile.vr` | Драйвер конвеєра верхнього рівня — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Публічні повторні експорти |

`run_plan_passes(plan, standard_pipeline(), max_iter)` запускає чотири вбудовані
переписування на власному `PlanNode`. Він повертає результуючий план і
`PlanPassReport`. Звіт підраховує завершені проходи (`iterations`), окремі
виклики проходів (`passes_run`) та зафіксовані редагування (`total_edits`). Прохід із
нулем редагувань завершує запуск. Ліміт за замовчуванням дорівнює восьми проходам, коли `max_iter`
дорівнює нулю або від'ємний. Наприклад, два суміжні вузли `DISTINCT` з однаковою
шириною рядка стають одним. `LIMIT` над `DISTINCT` залишається над ним, зберігаючи те,
які рядки кваліфікуються до застосування обмеження.

`standard_pipeline()` повертає `List<PlanPass>`. Варіанти `PlanPass`
називають кожне вбудоване переписування, а `PlanPass.Custom` приймає синхронну
`PlanPassFn`. Дві стандартні реалізації `PlanPassSequence`
приймають `List<PlanPass>` або `List<PlanPassFn>`. Кожен прохід споживає
поточний `PlanNode` і повертає наступний план із кількістю його редагувань.

Для списку функцій надайте зворотному виклику його тип `PlanPassFn` перед
побудовою списку. Цей прохід повідомляє сім редагувань під час кожного виклику, тому
обмеження у два проходи дає чотирнадцять зафіксованих редагувань.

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

Під час зіставлення `Expr.ELit(SqlLiteral.LInt(value))` через спільне посилання
`value` посилається на цілочисельне корисне навантаження. Використовуйте `*value` для його читання. Наприклад,
план із рядками `3` і `8` зберігає `8` у другому рядку після усунення надлишкового
`DISTINCT`. На нативній macOS безпосереднє використання посилання в
арифметиці на кшталт `value + 0` може дати неправильний результат.

API `planner_cost` приймає спостереження для окремих стовпців. Створіть
`TableStats` за допомогою `table_stats_default(table_name, row_count)`, потім викличте
`record_column_distribution(column_name, distinct, null_rows)`. Обидві кількості
мають бути невід'ємними. Кількість NULL може досягати кількості рядків таблиці, а
кількість різних значень — кількості не-NULL рядків. Неприпустимі кількості повертають
`false` і зберігають попередні вимірювання. Оцінки рівності використовують
обернене значення додатного лічильника різних значень. Відсутній або нульовий лічильник різних значень
використовує типову оцінку 0.1. Сусідні модулі у `planner_cost` надають
оцінювачі вартості `AccessMethod` (`cost`: повне сканування, пошук за rowid,
пошук за індексом, діапазонне сканування індексу, покривальний індекс),
комбінатори селективності предикатів (`selectivity`: `estimate`, `and_select`,
`or_select`, `not_select`, `estimate_conjunction`), жадібний алгоритм і
динамічне програмування для малих N при впорядкуванні з'єднань (`join_order`:
`greedy`, `dp_choose`), а також структуровані дерева планів запитів (`explain`:
`ExplainBuilder`). Нині компілятор SQL створює
порожній каталог статистики для кожної компіляції.

Для відсортованих вибірок STAT4 `Stat4Histogram.estimate_lt(key)` повертає
зафіксовану кількість рядків строго нижче точного ключа вибірки. Між двома
вибірками він використовує кількість рядків, менших або рівних попередній вибірці.
`estimate_range(lo, hi)` включає нижню межу та виключає верхню межу.

У таблиці з rowid рівність за незатіненим `rowid`, `_rowid_` або `oid`
може використовувати пошук за rowid. Одинарний стовпець `INTEGER PRIMARY KEY` також є псевдонімом
для rowid. SQLite зіставляє ці ідентифікатори без урахування регістру ASCII.
Коли індекс постачає частину умови `WHERE`, планувальник доступу зберігає
решту виразів SQL у вихідному порядку, включно з їхніми операторами,
кваліфікованими іменами стовпців та підзапитами.

**Межа догори.** `VdbeProgram` (повна програма VDBE) плюс
`CompileError` (структурована діагностика).

**Каталоги, що фіксують поведінку.** `numeric_literal_parser_api`,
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

### Дескриптори обмежень {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` визначає записи схеми
для CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY та згенерованих стовпців.
Їхні поля є публічними. Використовуйте `constraint_set_new()`, щоб почати з порожніх
списків обмежень і відсутнього первинного ключа. Дескриптор CHECK, NOT NULL, UNIQUE або
PRIMARY KEY, створений своїм конструктором, починається з `OcAbort`.
Встановіть його поле `on_conflict`, щоб вибрати іншу політику.

Модуль `constraints.conflict` розбирає п'ять ASCII-імен політик
без урахування регістру. Невідоме ім'я дає `Maybe.None`.
`decision_for` відображає ABORT і FAIL на помилку оператора, IGNORE — на пропущений
рядок, REPLACE — на заміну, а ROLLBACK — на відкат транзакції.
Сусідній модуль `constraints.enforce` надає `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` і
`enforce_foreign_key`, повертаючи `Maybe.None` за дотримання умови або
`Maybe.Some(ViolationDecision)`, спрямоване через політику `OnConflict`
дескриптора (та `OcAbort` для зовнішніх ключів).

### Операції ALTER TABLE {#alter-table-operations}

`core.database.sqlite.native.alter` відокремлює валідацію схеми від виконання.
Побудуйте знімок валідації за допомогою `validator.snapshot_new()`, `column_shape`
та `table_shape`. Позначте заповнену таблицю через `mark_non_empty()`, щоб валідація
могла відхилити доданий стовпець `NOT NULL` без значення за замовчуванням.

Передайте операцію з `op` до `engine.engine_new`. На кожному `step` надайте
знімок і виконавець SQL. Рушій бере в лапки імена таблиць і стовпців, подвоюючи
вбудовані лапки. Його виконавець повертає `Maybe.None` у разі успіху або
`Maybe.Some(message)` у разі збою. Успішне виконання дає дельту схеми.
Помилка валідації пропускає виконання, а термінальний рушій ігнорує подальші кроки.
Виконавець визначає, які оператори SQL приймає база даних.

Щоб отримати звіт про вплив, передайте дельту і список значень `delta.dependent_object`
до `delta.report_for`. Звіт показує кількість уражених об'єктів
і записує підказки щодо переписування за допомогою `add_hint` і `rewrite_hint_count`.

### Діапазонні запити R-дерева {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` надає автономний просторовий
індекс у пам'яті. Створіть дерево за допомогою `tree.rtree_new(dimensions)` для від одного до п'яти
вимірів. Вставте ID рядка з прямокутником тієї самої розмірності. Вставка
з невідповідною розмірністю або порожнім прямокутником зазнає невдачі до зміни дерева.

`search(&box)` повертає ID рядків, чиї прямокутники перекриваються із запитом, включно з прямокутниками,
що торкаються його межі. Індекс підтримує обмежувальний прямокутник кожного нащадка
під час розщеплення вузлів або видалення рядків. Запит, побудований з предикатів координат,
надає кандидатів. Наприклад, рядок, який має починатися на 1 або нижче й закінчуватися
на 10 або вище, повинен містити 1. Перевірка в точці 1 знаходить кандидатів, і викликач
перевіряє обидва кінці перед прийняттям рядка. Несумісні межі на одному й тому самому
кінці дають порожній результат.

### Віртуальна таблиця інвертованого індексу FTS5 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` реалізує стек повнотекстового пошуку
на базі віртуальної таблиці в семи модулях:

- **`tokenizer`** — протокол `Fts5VtabTokenizer` і чотири вбудовані
  токенізатори: `simple_tokenizer` (розбиття за пунктуацією ASCII +
  згортання регістру), `porter_tokenizer` (стемінг суфіксів),
  `unicode61_tokenizer` (підтримка UTF-8 з опційним вилученням діакритики) та
  `trigram_tokenizer` (триграми з перекриттям для пошуку підрядків).
- **`segment`, `index` і `merger`** — незмінні відсортовані сегменти
  `(term → posting_list)` (`segment_from_tokens`, `segment_lookup`,
  `segment_merge`), організовані за рівнями всередині `Fts5Index`
  (`add_document`, міжсегментний `lookup`), де `compact_step` і
  `compact_to_fixpoint` підвищують заповнені рівні для обмеження
  розгалуження пошуку.
- **`query`, `dml` і `functions`** — парсер рекурсивного спуску та виконавець
  `MATCH` (`term`, фрази в лапках, `AND`, `OR`, `NOT`, `NEAR(N)`) з оцінкою
  релевантності BM25 (`rank_bm25`, `bm25_for_row`), фрагментами `highlight` /
  `snippet` і вивільненням `TombstoneSet` через `delete_row` та `optimize`.

## L6 — сесія {#l6-session}

**Відповідальність.** Стан на рівні з'єднання — відкритий файл VFS, дескриптор
пейджера, кеш схеми, стан транзакції, кеш підготовлених операторів.

**Вибрані файли в `core/database/sqlite/native/l6_session/`**

| Файл | Призначення |
|------|-------------|
| `connection.vr` | Агрегат `SqliteNativeConnection`: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + набір pragma для з'єднання |
| `statement.vr` | `PreparedStatement` володіє скомпільованою програмою, станом виконання та прив'язками параметрів |
| `statement_lifecycle.vr` | Прив'язка значень, покроковий прохід рядків, інспектування їхніх стовпців, скидання або фіналізація оператора |
| `sql_value.vr` | Першокласні значення класів зберігання `SqlValue`, теги `ColumnType`, приведення типів SQLite та допоміжні функції UTF-16 |
| `sqlite_schema_parser.vr` | Декодує п'ятистовпцеві рядки `sqlite_schema` у записи каталогу `TableMeta` та `IndexMeta` |
| `statement_cache.vr` | Обмежений LRU-кеш підготовлених операторів із ключем за текстом SQL та інвалідацією за поколінням `SchemaCache` |
| `schema_cache.vr` | Каталог таблиць / індексів / тригерів / представлень у пам'яті; перебудовується на DDL; знімок на транзакцію |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — синхронізація позицій курсорів у багатооператорних транзакціях |
| `mod.vr` | Публічні повторні експорти |

Кожне з'єднання володіє своїми зворотними викликами транзакцій і рядків. Перехоплювач коміту може
повернути `CdAbort(reason)`. З'єднання виконує відкат, викликає свій перехоплювач відкату
один раз і повертає `IoFailure(reason)` викликачу. З'єднання з
порожнім слотом коміту продовжує коміт.

`UpdateHook.on_update(op, db, table, rowid)` бере у власність імена бази даних
і таблиці. Міст L6 доставляє зафіксовані зміни, коли завершений
оператор публікує свої рядки. Непрозора реєстрація в
`hooks_api.engine.HooksEngine` зберігає числовий дескриптор користувацьких даних.
`install` повертає попередній дескриптор для цього виду події. Диспетчер
приймає реєстр `HookCallbacks`, що містить виконувані об'єкти зворотних викликів.

Кожне з'єднання має чутливий до регістру реєстр для даних розширень. Використовуйте
`connection.registry_mut().client_data_mut()`, щоб зареєструвати іменований дескриптор `Int64`
за допомогою `sqlite3_set_clientdata(name, handle, destructor)`. Деструктор
є необов'язковим `fn(Int64)`. Заміна дескриптора, очищення його імені або знищення
з'єднання викликає цей деструктор один раз із вивільненим дескриптором. Передавання
нуля очищає ім'я. `sqlite3_get_clientdata` повертає нуль для відсутнього
імені. Нові реєстрації повідомляють викликача про помилки виділення пам'яті.

`load_schema_from_rows` завантажує записи таблиць і представлень із п'ятистовпцевих
рядків `sqlite_schema`. Він розбирає збережений оператор CREATE, перевіряє
ім'я та вид об'єкта і вимагає додатну кореневу сторінку для таблиці та
нуль для представлення. Таблиці зберігають свої розібрані стовпці, первинні ключі та DDL
під переданим іменем схеми. Некоректний оператор або неузгоджений
запис каталогу збільшує лічильник помилок розбору у звіті.

Позиційні прив'язки починаються з одиниці. `step_one` повертає `SoRowReady`, коли
рядок доступний. Читайте його стовпці з нумерацією від нуля перед наступним кроком.
`column_value` повертає регістр null поза межами цього вікна або для
неприпустимого індексу. Імена стовпців і оголошені типи доступні до
початку покрокового виконання. Неприпустимі індекси метаданих повертають порожній текст.

`reset(&mut stmt, false)` перемотує виконання назад і зберігає прив'язані значення.
`reset(&mut stmt, true)` очищає їх до SQL NULL. `finalize` звільняє
стан виконання та прив'язки. Подальші операції прив'язки, скидання та фіналізації
повертають `LeAlreadyFinalized`, а `step_one` повертає
`SoErrored`.

`next_stmt.StmtList` відстежує живі дескриптори операторів у порядку реєстрації.
Нуль зарезервовано. `sqlite3_next_stmt(&list, 0)` повертає перший дескриптор,
а передавання останнього або невідомого дескриптора повертає нуль. Фіналізація
одного дескриптора зберігає порядок інших. `walk_all` відвідує кожен живий
дескриптор один раз.

`iter.collect_all` передає дескриптор оператора зворотному виклику рядка та
повертає лічильники через `rows_yielded()`, `steps_taken()` і `busy_count()`.
Результат зайнятості (busy) завершує цю спробу збирання. Покроковий виклик термінального `StmtCursor`
повертає `RawMisuse` без повторного виклику хоста.

`ViewStore.lookup` повертає власне визначення представлення. Редагування його псевдонімів
залишає збережене визначення незмінним. `if_not_exists` зберігає перше
визначення за наявності дубліката, а `names()` перелічує представлення в порядку вставлення.
`BuildManifest.has_feature` перевіряє точне ім'я можливості, записане в
маніфесті. `core.database.sqlite.native.distribution.features.feature_lookup` приймає варіанти регістру ASCII.

Модуль `limits` надає відстежувач квот для викликачів, які повідомляють про використання.
Передайте вимір, межу та політику в `policy_config`, потім зареєструйте
конфігурацію за допомогою `LimitTracker.configure`. Значення, що дорівнює межі, є
допустимим. Понад межу дозвільна політика записує та дозволяє кожне порушення,
сувора політика забороняє його, а політика м'якого попередження попереджає один раз перед тим,
як забороняти подальші порушення в цьому вимірі. Повторна конфігурація зберігає
поточне значення та лічильник порушень. `reset_running_values` очищає підсумки використання.
`rearm_soft_warn` очищає лічильники порушень для вимірів із м'яким попередженням.
Обидві операції зберігають журнал порушень.

Каталог `attach_detach_api` відстежує допоміжні схеми в пам'яті.
Передайте власну директиву в `AttachEngine.attach`. Пошук через `get` і
вилучення через `detach` використовують те саме порівняння без урахування регістру ASCII.
Успішний пошук запозичує початковий псевдонім, ім'я файлу та прапорець URI.
Імена `main` і `temp` зарезервовані. Відхилені операції зберігають
каталог та його лічильники.

Модуль `hash_api.table` відображає імена ідентифікаторів на дескриптори `Int64`.
Він згортає літери ASCII A–Z перед кожною операцією над картою та зберігає
всі інші символи. `find_value` і `remove` повертають `Maybe<Int64>`,
тому збережений нуль відрізняється від відсутнього ключа. Заміна
дескриптора залишає лічильник вставок без змін. Успішне вилучення
збільшує лічильник вилучень на одиницю.

**Режим транзакції.** `TxState` відстежує `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Переходи відповідають класичній семантиці SQLite:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (резервує блокування запису)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (захоплює ексклюзивне блокування)
Deferred    ──перший запис───▶ Immediate
Immediate   ──зміна схеми────▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Каталоги, що фіксують поведінку.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — публічний API {#l7-public-api}

**Відповідальність.** Тонкий фасад, який бачить застосунок. Відображає помилки L6
на орієнтовану на користувача `DbError`, утримує шлюзи повноважень
(`CmRead` / `CmWrite` / `CmAdmin`) і надає ергономічні скорочення
`execute` / `query_first_row` / `query_all` поверх циклу
prepare-step-finalize.

**Файли.** `core/database/sqlite/native/l7_api/`.

| Файл | Призначення |
|------|-------------|
| `database.vr` | Агрегат `Database`; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; високорівнева поверхня |
| `transaction.vr` | Афінний дескриптор `SqliteTransaction` і `TxKind`. Операція `Database.with_transaction` з областю видимості та її сесія живуть у `database.vr`. |
| `backup.vr` | Онлайн-резервне копіювання — афінний `BackupSession`, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook` та `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | Типізовані `pragma_get` / `pragma_set` над `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; спеціалізовані обгортки `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | Інкрементальне введення-виведення BLOB — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, конструктори в пам'яті та на основі файлу, а також звуження повноважень |
| `hook_registry.vr` | Незалежний реєстр зворотних викликів із багатьма підписниками на подію |
| `capability.vr` | `ReadCap`, `WriteCap` та `AdminCap` |
| `mod.vr` | Публічні повторні експорти |

`hook_handle_registry_new()` створює незалежний реєстр. Кожна реєстрація
повертає дескриптор, прив'язаний до цього реєстру. `is_live` і `unregister` відхиляють
дескриптори з іншого реєстру, навіть якщо обидва видали той самий номер слота для
тієї самої події. Видалення підписника залишає інші дескриптори дійсними. Зворотні виклики коміту
виконуються в порядку реєстрації, і будь-яке вето скасовує спільне рішення.

`open_memory_readonly()`, `open_memory_readwrite()` та `open_memory_admin()`
повертають типізовані з'єднання з доступом на читання, запис і адміністрування
відповідно. Файлові еквіваленти — `open_typed_readonly(path)`,
`open_typed_readwrite(path)` і `open_typed_admin(path)` у `l7_api`.
Адміністратор може викликати `demote_to_write()` або
`demote_to_read()`. Записувач може викликати `demote_to_read()`. Кожен виклик поглинає
з'єднання і зберігає його сесію з вужчим режимом. Спільне запозичення
`as_untyped()` відкриває той самий режим для `ensure_writable()` і
`ensure_admin()`. З'єднання для читання повертає `NotWritable` і `NotAdmin`
із цих запобіжників. З'єднання для запису проходить запобіжник запису та повертає
`NotAdmin` з адміністративного запобіжника.

**Межа догори.** `Database`, `PreparedStatement`, `SqliteTransaction` (повторно експортується як `Transaction` модулем `core.database.sqlite`),
`BackupSession`, `PragmaValue` та `SqliteApiDbError`; вісім протоколів перехоплювачів
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) живуть у
`core.database.sqlite.native.ext.hooks`.

Каталог `open_v2.target.parse_target(filename, uri_enabled)` класифікує
порожнє ім'я як тимчасове, а точне ім'я `:memory:` як таке, що знаходиться в пам'яті. Коли
обробку URI увімкнено, префікс `file:` у нижньому регістрі вибирає URI. Повернута
ціль зберігає свій початковий текст UTF-8, включно з екрануванням і параметрами запиту.
`filename_api.filename.new_handle(path)` створює стандартні імена супровідних файлів.
Аксесори `sqlite3_filename_*` у `filename_api.engine` повертають власний текст,
який залишається придатним до використання після виходу дескриптора з області видимості.
[URI-імена файлів SQLite](https://www.sqlite.org/uri.html) · [Цілі відкриття](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` розпізнає три режими доступу SQLite:
`SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE` та
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Інші комбінації цих
трьох бітів повертають `AmInvalid`. `open_v2.flags.is_valid` також відхиляє взаємно
виключні параметри м'ютекса або кешу. `OpenResult.OrOpened` надає
поля `handle` і `target`. `OpenResult.OrFailed` надає розширений
код `code` та причину `reason`. `result_extended_code` повертає нуль у разі успіху і
числовий розширений код у разі помилки. [Прапорці відкриття SQLite](https://www.sqlite.org/c3ref/open.html)

Аксесори `filename_api.engine.sqlite3_uri_boolean` і `sqlite3_uri_int64`
повертають типове значення викликача для відсутнього ключа. Цілочисельний аксесор
приймає знакові десяткові значення в обох межах `Int64` і шістнадцяткові
слова на кшталт `0xffffffffffffffff` (−1). Неприпустимі та переповнені значення повертають
типове значення. Логічний аксесор розпізнає `yes`, `true`, `on`, `no`,
`false` та `off` незалежно від регістру ASCII. Коли текст починається з
цифри, каталог дотримується своєї сумісної цілі SQLite 3.45.0 і перевіряє
молодший байт невід'ємного цілочисельного префікса, який уміщується в `Int32`. Переповнений
числовий префікс дає false. Наприклад, `22tail` — це true, а `256` — це false. Автономний
`uri_param_decode_api.decoder` використовує ті самі перетворення.
[Значення параметрів URI SQLite](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` відображає імена схем на непрозорі
адреси файлів, передані викликачем. Повторна реєстрація зберігає
початкову адресу. Пошук повертає власний дескриптор, чий `file_ptr()` дорівнює нулю для
невідомої схеми або зареєстрованої нульової адреси. Видалення реєстрації залишає
раніше повернуті значення дескрипторів незмінними. VFS керує часом життя
базового файлового об'єкта. [Реєстр файлових об'єктів](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

Каталог `schema_version_api.engine.VersionEngine` моделює cookie
схеми, версію користувача та ідентифікатор застосунку як знакові 32-бітові слова заголовка.
`bump_schema_version()` підраховує записувану зміну схеми в `ddl_commits()`.
Cookie переноситься (wraps) з 2147483647 на −2147483648. Рушій лише для читання зберігає
всі три слова та повертає `SoReadOnly` з обох сетерів. У режимі запису
ціле число поза діапазоном, передане до `set_user_version` або `set_application_id`,
зберігає нуль, що відповідає десятковому присвоєнню PRAGMA в SQLite.
[Заголовок бази даних SQLite](https://www.sqlite.org/fileformat2.html#the_database_header)

Автономні `bind_blob_v2.engine` і `bind_text_v2.engine` відстежують
специфікацію, зареєстровану в кожному слоті параметра з нумерацією від одиниці. В обох рушіях
`bound_size(index)` повертає `Some(0)` для прив'язаного значення нульової довжини та
`None` для порожнього слота або слота поза межами. Для тексту зареєстрована довжина
`-1` вимагає завершення NUL-байтом. Повторне прив'язування замінює цей слот, а
`clear(index)` очищає лише цей слот. Відхилене прив'язування збільшує
`rejection_count()` і зберігає попередню прив'язку.

Автономний `bind_zeroblob.engine` зберігає розмір кожного заповненого нулями
BLOB за його індексом параметра з нумерацією від одиниці. `bound_size(index)` повертає
`Some(0)` для порожнього BLOB і `None` після очищення цього параметра.
Від'ємний знаковий 32-бітовий розмір прив'язує порожній BLOB. Із 64-бітовим розміром
`bind_with_budget` перевіряє поточне обмеження довжини з'єднання перед
заміною прив'язки. Надто великий запит повертає `SQLITE_TOOBIG`
і зберігає попереднє значення.

Автономна черга в `core.database.sqlite.native.unlock_notify` відстежує,
які з'єднання очікують на кожного блокувальника. Зареєструйте запит за допомогою
`UnlockNotifyEngine.sqlite3_unlock_notify`. Він повертає нуль у разі успіху та
шість (`SQLITE_LOCKED`), якщо запит створив би цикл очікування. Передавання
`cancel_request(blocked)` видаляє реєстрацію цього з'єднання.
`blocker_released` видаляє всі реєстрації для цього блокувальника та повертає
їхню кількість. Реєстрації для інших блокувальників залишаються в черзі.

На macOS нативний код може повертати неправильне значення `sqlite3_value_int64` після
встановлення підтипу та прапорців прив'язки для цілочисельного значення. Послідовність
запитів імені схеми, імені файлу та режиму лише для читання на автономному `DbHandle`
також може завершити нативну програму. Інтерпретатор повертає цілочисельне
корисне навантаження та завершує ці запити схеми.

Автономний лічильник з'єднання в `core.database.sqlite.native.changes.counter`
записує завершені записи за допомогою `record_statement(direct_rows)`. Використовуйте
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)`, щоб включити
записи тригерів і зовнішніх ключів до підсумку. Читання
залишає лічильник останнього завершеного оператора незмінним. Наступне оновлення, яке
зачіпає нуль рядків, встановлює його в нуль. Використовуйте `sqlite3_changes64` і
`sqlite3_total_changes64` із сусіднього модуля `engine` для підрахунків понад
знаковий 32-бітовий діапазон. `snapshot_of` фіксує лічильник оператора, загальний підсумок
і останній rowid вставки разом. [Лічильники змін оператора SQLite](https://www.sqlite.org/c3ref/changes.html)
та [загальні лічильники з'єднання](https://www.sqlite.org/c3ref/total_changes.html).

Автономні збирачі в `core.database.sqlite.native.status` приймають
події та вимірювання від свого викликача. `ProcessStatus.note_allocation`
приймає запитаний розмір і розмір, нарахований алокатором. Звільнення
цього виділення зменшує як байти у використанні, так і кількість активних виділень.
Читання та скидання лічильника процесу повертає його старий пік і починає
наступний інтервал із поточного значення. Піки запитів на виділення та глибини парсера
починають свій наступний інтервал з нуля. [Лічильники процесів SQLite](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

Модель виділення пам'яті в `core.database.sqlite.native.free_api` повертає
непрозорі дескриптори. `FreeEngine.sqlite3_msize` читає запитаний розмір дескриптора.
`FreeEngine.snapshot()` повертає невивільнені байти, успішні виділення,
звільнення та зміни розміру в такому порядку. Зміна розміру, що перевищує налаштовану жорстку
межу, зберігає початковий дескриптор та його облік.

Модель на рівні з'єднання в `core.database.sqlite.native.db_release_memory_api`
підраховує як зайняті слоти lookaside, так і байти кешу сторінок, що можуть бути вивільнені.
`DbReleaseEngine.sqlite3_db_release_memory()` спустошує обидва. Читайте
сукупну кількість байтів за допомогою `released_bytes()`. Повторне спустошення залишає
лічильник без змін, доки не з'явиться більше доступної пам'яті.

Модель верифікації `cksm_file` записує результат перевірки сторінки.
`CksmEngine.verification_status()` запозичує останній статус. Передайте його до
`status.is_ok` або `status.corrupt_count`, щоб перевірити результат. Звіт
із пошкодженими сторінками повертає `SQLITE_CORRUPT` (11) і записує ці сторінки.

Автономний рушій `deserialize` відхиляє порожній образ або
недодатний розмір сторінки. На непорожньому образі з додатним розміром сторінки
прапорець «лише для читання» має пріоритет над прапорцем можливості зміни розміру.

Політика купи в `core.database.sqlite.native.soft_heap` відстежує активні
байти один раз. М'який поріг запускає зворотний виклик вивільнення. Виділення
все одно може завершитися успішно, якщо зворотний виклик нічого не звільняє. Жорсткий поріг відхиляє
виділення, яке перевищило б його після вивільнення. У разі відмови активне використання зменшується на кількість фактично вивільнених байтів.

У `memory_stats.engine` функція `sqlite3_memory_highwater(&mut counter, true)` повертає
попередній пік і скидає його до поточного використання. Від'ємний аргумент до будь-якого
сетера ліміту купи зчитує поточний ліміт. [Обмеження купи SQLite](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
та [статистика алокатора](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` відстежує бюджет байтів,
наданий викликачем. Створіть `ReleaseEngine` за допомогою `engine.new_engine()`
і встановіть доступні байти за допомогою `set_reclaimable`. Від'ємний бюджет стає
нулем. `request.from_int` створює запит і трактує недодатні значення як
нуль. `sqlite3_release_memory(&request)` повертає
менше з запитаної та доступної кількостей байтів і віднімає цю суму
з бюджету. `released_bytes()` повідомляє сукупну кількість вивільнених байтів.
`call_count()` включає запити, які вивільняють нуль байтів.

За 50 доступних байтів нульовий запит вивільняє нуль байтів. Наступний
запит на 20 байтів вивільняє 20 байтів і залишає 30 доступними.

`DbStatus.read` повертає пару. Влучання виділень lookaside та дві
причини промахів з'являються в її другому компоненті. Влучання,
промахи та записи кешу пейджера з'являються в її першому компоненті. `read_and_reset` очищає
вибраний лічильник подій і повертає його попереднє значення. Показник пам'яті
продовжує повідомляти живу кількість байтів. Для восьми селекторів подій у
`StmtStatus` обидва методи повертають один лічильник. Скидання лічильника сортувань
залишає лічильник запусків незмінним. [Лічильники з'єднання SQLite](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
та [лічильники підготовленого оператора](https://www.sqlite.org/c3ref/stmt_status.html).

Записувач у пам'яті в `core.database.sqlite.native.session.recorder`
повертає `ChangeSet` із `take_changeset()` і починає свіжий набір.
`entries()` запозичує записані події по порядку. Кожен `Change` надає свою
операцію, ім'я таблиці, первинний ключ, а також старі й нові значення стовпців.
`iter()` повертає незалежно власний список подій.

Передайте змінний розв'язувач конфліктів до `session.apply.apply`, щоб обробити
набір змін. Зворотні виклики сховища та розв'язувач запозичують кожну подію в
порядку запису. Розв'язувач зі станом може зберегти ім'я таблиці або власний
знімок і перевірити його після того, як набір змін вийде з області видимості.
Звіт підраховує застосовані, пропущені та замінені події. Кожне рішення фіксує,
що сталося з цією подією, включно з пропуском. Переривання зупиняє обробку перед
наступною подією.

Виробник реплікації підтримує окрему вихідну чергу (outbox) для кожної зареєстрованої
репліки. Підтвердження позиції в черзі видаляє її префікс із цієї
вихідної черги. Майбутня позиція відхиляється. Спустошення однієї репліки залишає
інші доступними для їхніх власних споживачів. Споживач записує
позицію та епоху після того, як наданий застосовувач сторінок завершиться успішно, щоб невдалий
запис можна було повторити. Сусідні модулі реплікації визначають переходи
підвищення ролі `ReplicationRole` (`Primary ↔ Standby`, `Replica → Primary`,
`Standby → Primary | Replica`, із заблокованою роллю `Witness`), перевірку
рукостискання (`protocol.validate_hello`) та відстеження рівня серйозності
відставання за кадрами й часом (`lag.LagTracker`).

`patch.from_changeset` сесії проєктує оновлені стовпці в комірки
патча. Комірка, що містить `None`, зберігає збережене значення. Комірка, що
містить `Some(Register.RNull)`, записує SQL NULL. У `session.combinator`
функція `invert` змінює порядок подій на зворотний і міняє місцями старі та нові
значення рядків, тоді як `concat`, `strip_table` і `filter` компонують,
проріджують і фільтрують за предикатом набори змін у пам'яті.

Користувацькі функції SQL і завантажувані розширення cog розміщено в
`core.database.sqlite.native.ext`: `fn_flags` надає `flags_default`,
`flags_pure` (детерміновані + нешкідливі) і `flags_random` (лише прямий виклик);
`scalar` визначає `ScalarFn` і `ClosureScalar`; `aggregate` визначає
`AggregateFn` з асоційованим `type State` (`CountAll`, `SumInt`, `MaxInt`,
`Concat`); `window` визначає `WindowFn` з урахуванням віконного кадру
(`RowNumber` і ковзну `WSum` із підтримкою `step_forward` та `step_back`); а
`loadable.LoadGate` захищає точки входу розширень Verum-cog за явним
перемикачем увімкнення (opt-in).

Вбудовані функції SQL розташовані поруч із L4/L5 у
`core.database.sqlite.native.builtins`: `registry` є єдиним авторитетним
джерелом кодів (wire-кодів) (`ScalarKind`, `kind_code`/`kind_from_code`,
`kind_from_name`, `Arity`, `AggregateKind`), а `dispatch.eval_scalar`
маршрутизує опкоди VDBE `ScalarFn` через кваліфіковані виклики до
`string_fns`, `numeric_fns`, `math_fns`, `meta_fns` і `datetime_fns` поряд із
`aggregate_fns`, `window_fns` та `json_fns`/`json_path`. Перемикачі можливостей
етапу збирання й метадані версій розміщено в
`distribution/{version, features, manifest}` (де `ENABLE_LOAD_EXTENSION`
вимкнено за замовчуванням), тоді як вбудовані віртуальні таблиці
(`vtabs/{protocol, index_info, registry, generate_series, csv, dbstat,
json_each, pragma_table, rtree}`) реалізують синхронний протокол курсора поверх
`Register`.

Застосунки також можуть записувати вимірювання в `MetricRegistry` з
`core.database.sqlite.native.observability.registry` (використовуючи
`MetricObsCounter`, `MetricObsGauge` та гістограму з кошиками затримок
`MetricObsHistogram` із `metric`). Сусідній модуль `exporter` надає
`prometheus()` (текстовий формат експозиції Prometheus), `json_lines()`
(по одному об'єкту JSON на метрику зі збереженням лапок, зворотних скісних
рисок, керівних символів та Unicode) і `otlp()` / `otlp_export`
(структуровані записи `OtlpDataPoint`). Для кореляції діапазонів трасування
(spans) `observability.span` надає `TraceCtx`, `TracingSpan` і `BufferingSink`.

### Тригери, онлайн-резервне копіювання та детермінована симуляція {#triggers-backup-dst}

Три додаткові підсистеми моделюють політики життєвого циклу часу виконання
поруч з основним стеком L0–L7:

- **Тригери (`core.database.sqlite.native.triggers`)** — `spec` моделює
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) і `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) поряд із предикатами
  `has_old_row` / `has_new_row`; `store.TriggerStore` індексує та видаляє
  тригери без урахування регістру в межах таблиці; а `fire` забезпечує правила
  пошуку OLD/NEW у `RowBinding`, семантику конфліктів
  `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` і межі глибини рекурсії
  (`check_fire`).
- **Онлайн-резервне копіювання (`core.database.sqlite.native.backup`)** —
  `state.BackupEngineHandle` відстежує переходи копіювання сторінок
  `BpInitialised → BpStreaming → BpDone | BpFailed` із відкочуванням через
  `record_reread()`, коли конкурентні записи роблять брудними вже скопійовані
  сторінки; `policy` постачає стратегії регулювання темпу `UnlimitedThrottle`,
  `BoundedPagesThrottle` і `AdaptiveThrottle`; а `progress.ProgressTracker`
  видає знімки пропускної здатності/ETA та однорядкові зведення `render`.
- **Детермінована симуляція (`core.database.sqlite.native.dst`)** —
  `seed.DstSeed` (xoshiro256** з ініціалізацією SplitMix64), `op.DbOp` /
  `DstOpStream`, `fault.FaultSchedule` (точки збоїв із двійковим пошуком і
  пріоритетом `FaultPowerLoss`), `generator.DstGenerator`, `oracle.Oracle`
  довговічності/атомарності (`oracle_replay`), `harness.DstHarness`
  (обчислення межі довговічності та обрізання при збої) і `bridge.drive`
  (`op_to_sql` та незалежний від сховища драйвер відтворення). Доки не
  з'являться ін'єкція збоїв VFS на рівні пейджера та імітація циклів живлення
  для файлового сховища, `dst.bridge` працює в режимі відтворення виконання, а
  не повної перевірки аварійного відновлення на диску.

### Подання, статистика, цілісність, очищення та диференційний оракул {#maintenance-and-differential-subsystems}

П'ять додаткових підсистем чистою Verum підтримують подання схеми, статистику
планувальника запитів, обслуговування бази даних та міжрушійне тестування:

- **Подання (`core.database.sqlite.native.views`)** — `spec.ViewDef` записує
  SQL подання, тимчасову/схемну область видимості та опціональну арність
  псевдонімів стовпців; `store.ViewStore` забезпечує реєстрацію на рівні
  з'єднання з відхиленням дублікатів (`VseDuplicateName`) або ідемпотентністю
  `IF NOT EXISTS`, пошук, перелік імен і семантику видалення.
- **Статистика планувальника (`core.database.sqlite.native.statistics`)** —
  `stat1` моделює таблиці префіксних дублікатів `sqlite_stat1`
  (`Stat1Row.distinct_keys`, `is_unique_prefix`, пошук у `Stat1Table`);
  `histogram` реалізує кумулятивні гістограми вибірок `sqlite_stat4`
  (`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`);
  `analyze.AnalyzeEngine` керує потабличним скінченним автоматом
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`;
  а `selectivity` перетворює предикати `PredicateShape` в обмежені діапазоном
  `[0.0, 1.0]` частки за допомогою `combine_and`/`combine_or`.
- **Перевірка цілісності (`core.database.sqlite.native.integrity`)** — `error`
  визначає 15-варіантну таксономію `IntegrityError`, згруповану у п'ять
  категорій `ErrorClass` (`EcStructural`, `EcBtree`, `EcRecord`,
  `EcForeignKey`, `EcIndex`); `mode` фільтрує помилки за `CheckMode`
  (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`);
  `report.IntegrityReport` підраховує відвідані сторінки, рядки, витрачений
  час і лічильники за категоріями; а `engine.IntegrityEngine` виконує повну
  шестифазну послідовність для `CmIntegrity` або скорочений прохід по
  сторінках і B-дереву для `CmQuick` та `CmCellSize`.
- **Очищення та обрізання списку вільних сторінок (`core.database.sqlite.native.vacuum`)** —
  `mode` кодує `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) і перевірку
  дозволів `mode_permits` для дій `VacuumOp`; `incremental.IncrementalSession`
  вивільняє сторінки зі списку вільних сторінок у порядку LIFO SQLite в межах
  обмеженої квоти; `relocator.Relocator` підтримує ідемпотентні відображення
  сторінок `(src → dst)` і записи про видалені сторінки для перезапису
  батьківських вказівників; а `engine.Engine` проводить повний VACUUM через
  фази `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Диференційний оракул (`core.database.sqlite.native.differential`)** —
  `case` і `result` визначають дії налаштування `DifferentialCase`, режими
  суворості `CaseMode` та знімки рядків/побічних ефектів `RunResult`; `compare`
  зіставляє спостереження Loom і еталонного C-SQLite в режимах `CmExactRows`,
  `CmRowsetEquivalent`, `CmErrorClass` і `CmSideEffect`; а
  `oracle.DifferentialOracle` фіксує результати `CaseReport`, відстежує
  `first_mismatch()` і форматує однорядкові зведення CI.

### Авторизація, зв'язування параметрів, експорт, ліміти, рендеринг SQL і транзакції {#operational-and-wire-subsystems}

Десять операційних підсистем відповідають за зв'язування параметрів операторів,
авторизацію на етапі компіляції, розбір URI й кодувань, арифметику дати й часу,
рендеринг EXPLAIN, квоти ресурсів, розкриття/нормалізацію SQL,
вивантаження/відновлення та транзакції на рівні схем:

- **Авторизатор (`core.database.sqlite.native.auth`)** — `action` форматує й
  класифікує всі 21 варіант `AuthAction` (`is_dml`/`is_ddl`/`is_meta`/`is_read`);
  `decision` забезпечує пріоритет SQLite `Deny > Ignore > Allow`; а `dispatch`
  постачає `Authorizer` із вбудованими хуками `AllowAll` та `AuthReadOnly`.
- **Зв'язування параметрів (`core.database.sqlite.native.bind`)** — `error`
  відображає п'ять варіантів `BindError` на коди стану SQLite
  (`25`/`21`/`18`/`5`); `param` моделює `TypedParam`, включно з лінивим
  `TpZeroBlob(n)`; `index.ParamIndex` дедуплікує анонімні (`?`), нумеровані
  (`?N`) та іменовані (`:x`/`$x`/`@x`) слоти; а `bindset.BindSet` контролює
  межі з нумерацією від 1, перевірки зайнятого оператора, обмеження корисного
  навантаження та відмінність семантики `reset` і `clear` у SQLite.
- **Вивантаження та відновлення (`core.database.sqlite.native.export`)** —
  `value` рендерить SQL-літерали й піднімає `SqlValue` рівня L6 через
  `from_sql_value`; `schema_dump` генерує DDL у порядку залежностей
  (`TABLE → INDEX → VIEW → TRIGGER`), за замовчуванням відфільтровуючи
  внутрішні таблиці `sqlite_*`; `data_dump` рендерить `DfInsert`, `DfCsv` за
  RFC-4180 та екранований `DfJsonl`; а `restore.RestoreEngine` розділяє
  оператори з урахуванням лапок і коментарів для суворого або м'якого
  відтворення.
- **URI-імена файлів і текстові кодування (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` виконує відсоткове декодування URI `file:` і
  об'єднує розпізнані ключі (`vfs`, `mode`, `cache`, `psow`, `nolock`,
  `immutable`) в `UriParams`; `text_encoding/{kind, bom, detect_encoding}`
  виявляє маркери BOM UTF-8/UTF-16LE/UTF-16BE та за відсутності BOM переходить
  до евристик за нульовими байтами.
- **Дата/час, EXPLAIN, квоти, рендеринг SQL і транзакції (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` надає мілісекундний
  `DatetimeInstant`, перетворення юліанських днів, розбір ISO-8601 зі зміщеннями,
  14 модифікаторів і `strftime`; `explain` форматує таблиці опкодів VDBE та
  дерева планів запитів із відступами; `limits.LimitTracker` контролює сім
  обмежень `LimitDimension` за політиками `Permissive`/`SoftWarn`/`Strict` із
  журналом `BreachJournal`; `sql_render` реалізує рендеринг літералів,
  підстановку параметрів і нормалізацію для кешу планів; а `txn.TxnEngine`
  відстежує стани `TxNone`/`TxRead`/`TxWrite` за схемами та верхньорівневий
  `autocommit`.

### Конкурентність, блокування, логування, профілювання, тіньові таблиці та статус {#concurrency-logging-and-introspection-subsystems}

Ще дев'ять підсистем часу виконання моделюють доступ до рядків, протоколи
журналів і блокувань, примітиви конкурентності, тіньові каталоги та телеметрію:

- **Доступ до стовпців, завершеність SQL і логування (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}` моделює `ColumnSpecList`, п'ять класів
  зберігання SQLite, приведення з найкращим наближенням
  `to_int64`/`to_double`/`to_text`/`to_blob` і `ResultRow`;
  `complete/{state, scanner, engine}` реалізує `sqlite3_complete_bytes` з
  урахуванням лапок, коментарів і вкладеності `CREATE TRIGGER ... BEGIN ... END;`;
  а `log/{level, record, sink, engine}` спрямовує сповіщення, попередження й
  помилки `sqlite3_log` через обмежені кільцеві буфери з пороговою фільтрацією.
- **Режими журналу та протокол файлових блокувань діапазонів байтів (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}` класифікує всі шість режимів
  журналу SQLite (`delete`, `truncate`, `persist`, `memory`, `wal`, `off`) і
  виводить кроки `TransitionPlan` з ексклюзивним блокуванням для входу в WAL і
  виходу з нього; `lockfile/{region, state, transition}` визначає зміщення
  байтових блокувань SQLite на межі 1 ГіБ (`PENDING_BYTE`, `RESERVED_BYTE`,
  `SHARED_FIRST`), ґратку рангів блокувань із п'яти станів і допустимі плани
  переходів байтових діапазонів VFS.
- **Керування конкурентністю (`core.database.sqlite.native.concurrency`)** —
  `busy` реалізує `BusyPolicy` (`NoRetry`, `ConstantRetry`,
  `ExponentialRetry`); `deadlock.WaitForGraph` ітеративно виявляє цикли
  очікування для прогонів DST; `pool.DbConnectionPool` керує LIFO-орендою
  з'єднань із лічильниками послідовності ABA; `snapshot.SnapshotTable`
  відстежує водяні знаки WAL і сумісність cookie схеми; а `thread_safety`
  позначає з'єднання як `SingleThread`, `MultiThread` або `Serialized`.
- **Профілювальник, тіньові каталоги й лічильники статусу (`profiler`, `shadow_tables`, `status`)** —
  `profiler/{nodestat, opstat, session, report}` записує затримки за вузлами
  плану й опкодами для звітів `EXPLAIN ANALYZE`;
  `shadow_tables/{autoindex, master, sequence, temp}` віддзеркалює
  `sqlite_master`, `sqlite_temp_master`, `sqlite_sequence` і генерацію
  `sqlite_autoindex_<table>_<n>`; а `status/{kind, counter, database, process, stmt}`
  реалізує API статусу пікових значень (high-water) SQLite на рівні процесу,
  з'єднання та оператора.

### Конфігурація, просторова індексація, інкрементальне введення-виведення, відновлення та WAL-індекс {#spatial-blob-recovery-and-config-subsystems}

Ще дев'ять підсистем моделюють віртуальні таблиці інтроспекції, просторову
індексацію, шлюзи конфігурації, інкрементальне введення-виведення BLOB,
завантаження розширень, масове відновлення та облік WAL-індексу у спільній
пам'яті:

- **Інтроспекція схеми та помічники віртуальних таблиць (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` моделює
  посторінкові коефіцієнти заповнення й накладні витрати (`DbStatTable`),
  `pragma_table_info`, `pragma_index_list`/`pragma_index_info`, складені групи
  зовнішніх ключів `pragma_foreign_key_list` та потокові курсори
  `generate_series` з оцінкою кількості рядків;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` надає
  `DistinctHint`, ітератори `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`,
  `OnConflictAction` і точні/варіативні скалярні оголошення `OverloadRegistry`.
- **Автономна геометрія R-дерева та конфігурація рушія (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` надає N-вимірні предикати
  `BoundingBox`, охоплювальні MBB листкових/внутрішніх вузлів `RNode`,
  квадратичне розщеплення Гуттмана `quadratic_split`, вставку/пошук/видалення в
  `RTree` у пам'яті та діапазонні запити `QmIntersect`/`QmCovers`/`QmContainedIn`;
  `config/{global_op, db_op, value, engine}` кодує опкоди `SQLITE_CONFIG_*` і
  `SQLITE_DBCONFIG_*`, типізовані приведення `ConfigValue` та фазові шлюзи
  `ConfigEngine` (до ініціалізації / виконання / завершення).
- **Інкрементальні BLOB і завантаження розширень (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` керує дескрипторами `ro`/`rw`,
  перевірками меж `(offset, length)`, `reopen` і відображенням помилок SQLite;
  `load_extension/{entry_point, policy, request, engine}` виводить символи
  `sqlite3_<stem>_init` за замовчуванням, розділяє перемикачі `LoadExtPolicy`
  рівня C і SQL, відстежує `AutoExtensionRegistry` та пропускає запити через
  шлюз `LoadEngine`.
- **RBU, відновлення баз даних і стан WAL-індексу (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` відстежує етапи відновлюваного
  масового оновлення (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) і
  монотонні лічильники `BpProgress`; `recover/{config, stats, outcome, handle}`
  моделює параметри `SQLITE_RECOVER_*`, `RecoveryStats` і дескриптори
  відновлення через URI/SQL-зворотні виклики; а
  `wal_index/{header, hash, reader, state}` реалізує 48-байтову серіалізацію
  подвійної копії `WalIndexHeader`, таблиці відображення сторінок на кадри
  `HashGroup` на 8192 слоти, п'ятислотові нижні позначки контрольних точок
  `ReaderMarks` і зворотний пошук у багатогруповому `WalIndexState`.

### Життєвий цикл C-API, каталоги помилок/результатів, віконні фрейми та фазинг {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Ще одинадцять підсистем закріплюють правила життєвого циклу C-API SQLite,
каталоги бінарного формату, семантику віконних фреймів і стенди фазингу:

- **Помилки, зміни рядків і життєвий цикл busy/close (`errors`, `changes`,
  `busy_timeout`, `close_api`)** — `errors/{code, message, engine}` моделює
  первинні та 32-бітні розширені коди помилок SQLite, байтові зміщення розбору,
  системний errno й допоміжні функції `sqlite3_err*`;
  `changes/{counter, engine, snapshot}` відстежує прямі та допоміжні зміни
  рядків, 32/64-бітні лічильники змін і дельти `ChangeSnapshot`;
  `busy_timeout/{handler, timeout, engine}` реалізує прогресивний розклад
  повторів SQLite та однослотову заміну обробника зайнятості; а
  `close_api/{mode, state, engine}` моделює `sqlite3_close` (`SQLITE_BUSY`)
  порівняно з вичерпанням зомбі-стану `sqlite3_close_v2` із переходом у
  `CsClosed`.
- **Образи в пам'яті та статистика купи (`deserialize`, `memory_stats`)** —
  `deserialize/{flags, image, engine}` керує бітовими наборами
  `SQLITE_DESERIALIZE_*`, сторінковою адресацією `DbImage` із 1-базовою
  нумерацією, `SerializeEngine` із доповненням нулями та пріоритетом режиму
  лише-читання в `DeserializeEngine`; `memory_stats/{counter, engine, release}`
  відкриває м'які та жорсткі ліміти купи, семантику скидання
  `sqlite3_memory_highwater` і квоти звільнення `RelaxationAttempt`.
- **Каталоги опкодів/кодів результатів VDBE та віконні фрейми (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** — `opcode_catalog/{metadata, operand_shape, effects, error_codes}`
  фіксує wire-коди, розкладки слотів, ефекти чистоти/DML/винесення з циклу та
  відображення `OpcodeDbError`; `result_codes/{changeset, checkpoint, function, vtab}`
  збирає константи C-API для конфліктів, контрольних точок, прапорців функцій і
  обмежень віртуальних таблиць; а `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  перевіряє фрейми `ROWS`/`RANGE`/`GROUPS`, межі та конструкції `EXCLUDE`.
- **Стенд фазингу та канонічні тестові вектори (`fuzz`, `test_vectors`)** —
  `fuzz/{mutation, corpus, crash, grammar, format, wal}` надає детерміновані
  мутатори граматики SQL, байтів формату файлу й кадрів WAL поверх `DstSeed`
  разом зі старіючим `Corpus` і дедуплікувальним за сигнатурами `CrashBucket`;
  `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` постачає
  канонічні тестові вектори бінарного формату для varint, записів, контрольних
  сум WAL та комірок B-дерева.

### Резервне копіювання C-API, потокова обробка сесій, розширення, CTE та керування VFS {#capi-session-extensions-and-vfs-control-subsystems}

Ще дванадцять підсистем C-API моделюють інкрементальне обслуговування,
зв'язування типізованих вказівників, ітерацію по наборах змін (changeset),
реєстрацію користувацьких функцій і правил зіставлення (collation), CTE,
виконання зі зворотними викликами та керування файлами VFS:

- **C-API обслуговування та контрольних точок WAL (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  обчислює частку вільних сторінок і викликає політики повернення простору;
  `backup_api/{handle, outcome, request}` моделює бюджети сторінок
  `sqlite3_backup_step`, відсотки прогресу та повторювані/термінальні значення
  `BackupOutcome`; а `checkpoint_api/{autoconfig, progress, request}`
  відстежує пороги `sqlite3_wal_autocheckpoint` і залишкові кадри зворотного
  заповнення WAL.
- **Зв'язування типізованих вказівників і потокова обробка сесій (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  забезпечує ізоляцію `sqlite3_bind_pointer` / `sqlite3_value_pointer` із
  контролем тегів і 1-базовою нумерацією; `changegroup/{group, ingest, outcome}`
  відстежує вхідні дані та результати злиття прив'язаних до схеми наборів
  змін; а `changeset_iter/{op, iter_state, apply}` моделює таблиці стовпців
  `INSERT`/`UPDATE`/`DELETE`, стани ітератора `SQLITE_ROW`/`SQLITE_DONE`,
  `FilterVerdict` і `ApplyFlags`.
- **Користувацькі функції, правила зіставлення та контекст виконання (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  керує слотами `AuxRegistry` для кожного аргумента, значеннями `FnResult` та
  одноразовим визначенням розміру `sqlite3_aggregate_context`;
  `create_collation/{spec, needed, outcome}` перевіряє кодування й хуки
  `sqlite3_collation_needed`; а `create_function/{kind, spec, outcome}`
  класифікує скалярні/агрегатні/віконні зворотні виклики та перевіряє межі
  `n_arg` (`-1..=127`).
- **CTE, `sqlite3_exec` і керування файлами VFS (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}`
  відстежує підказки `MATERIALIZED` / `NOT MATERIALIZED`, явну арність
  стовпців і виявлення дублікатів CTE; `exec/{callback, row, engine}` моделює
  `CallbackDecision`, типізовані стовпці `ExecRow` і `ExecOutcome`; а
  `file_control/{opcode, request, result}` відображає коди `SQLITE_FCNTL_*`,
  можливість запису й каскадування `SQLITE_NOTFOUND` ланцюжком VFS.

### Підсистеми життєвого циклу C-API, FTS5, планування запитів, арифметики та цілісності {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Ще сімнадцять підсистем на чистому Verum охоплюють імена файлів і життєвий
цикл C-API, перевірки списку вільних сторінок та гарячих журналів сховища,
поверхні розширень і ранжування FTS5, моделі планувальника/індексів/DDL SQL, а
також контрольоване цілочисельне переповнення й обхід цілісності:

- **Імена файлів, життєвий цикл операторів/алокатора та ініціалізація середовища
  виконання (`filename_api`, `finalize`, `free_api`, `get_table_api`,
  `initialize`)** — `filename_api/{filename, uri, engine}` виводить супровідні
  файли `-journal`/`-wal`/`-mj` і реалізує
  `sqlite3_uri_{parameter,boolean,int64,key}`; `finalize/{action, outcome}`
  моделює `finalize`/`reset`/`clear_bindings` і згортання «липких» помилок
  останнього кроку; `free_api/{ptr, engine}` забезпечує облік
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` зі збереженням
  дескриптора за OOM; `get_table_api/{matrix, engine}` будує таблиці
  `ResultMatrix` розміром `(nRow + 1) * nColumn`; а `initialize/{phase, engine}`
  керує ідемпотентним запуском підсистем `sqlite3_initialize`.
- **Реєстрація віртуальних таблиць FTS5 та ранжування BM25 (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` кодує перевірку версії
  `iVersion` у `Fts5Api` (`>= 3` для токенізаторів v2) та реєстри токенізаторів
  і допоміжних функцій із перевіркою дублікатів;
  `fts5_ranking_api/{params, score}` моделює `Bm25Params` (`k1=1.2`, `b=0.75`),
  монотонний `idf_rank`, нормалізований за довжиною `term_score` та інвертовану
  полярність SQLite `bm25()`.
- **Планування запитів, з'єднання, DDL і метадані індексів
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` обирає `JsLeftThenRightFillup`
  для `FULL OUTER JOIN` і фіксує бар'єри перевпорядкування для зовнішніх та
  `CROSS`-з'єднань; `generated_col_api/{storage, spec}` відокремлює `VIRTUAL`
  від обчислюваних стовпців `STORED`, що займають місце на диску;
  `having_clause_api/{reference, rule}` забезпечує допустимість `GROUP BY` та
  агрегатів; `identifier_quote_api/{style, classify}` класифікує роздільники
  ідентифікаторів SQL-92, MSSQL і MySQL; а
  `index_key_sort_api/{nulls_policy, key_column}` разом із
  `index_variants/{kind, descriptor, estimator}` моделюють розв'язання
  `NULLS FIRST`/`LAST`, покриття стовпців індексу та коригування вартості за
  типом індексу.
- **Геометрія списку вільних сторінок, виявлення гарячих журналів, арифметика
  переповнення та обхід цілісності (`freelist_api`, `hot_journal_detector`,
  `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` обчислює місткість магістральної сторінки з
  8-байтовим заголовком і 4-байтовими слотами листків;
  `hot_journal_detector/{signal, verdict}` класифікує п'ять станів журналу
  перед читанням або відтворенням; `integer_overflow_api/{policy, arithmetic}`
  поєднує типові політики `OpPromoteReal`/`OpWrap`/`OpError` із точними
  перевірками переповнення `Int64`, включно з `INT64_MIN`; а
  `integrity_walker_api/{finding, walker}` ранжує структурні й логічні
  порушення та формує лічильники звіту `PRAGMA integrity_check`.

### Підсистеми переривань, vtable вводу-виводу, JSON1/JSONB, ключових слів, лімітів та алокаторів {#interrupt-json-keyword-and-allocator-subsystems}

Ще вісімнадцять підсистем на чистому Verum охоплюють кооперативне скасування,
курсори операторів і vtable вводу-виводу VFS, поверхню специфікації
JSON1/JSONB, метадані ключових слів і схеми SQLite, ліміти часу виконання,
реєстри математичних функцій, а також хуки користувацького алокатора та
впровадження збоїв:

- **Скасування, vtable вводу-виводу, ітерація операторів і заголовки журналів
  (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` керує життєвим циклом
  скасування `ItArmed` → `ItFiring` → `ItServed` і частотою тиків VDBE;
  `interrupt_deadline/{deadline, engine}` додає одноразові наносекундні
  дедлайни; `io_methods/{method_set, version}` перевіряє можливості WAL і mmap
  у v1/v2/v3 `sqlite3_io_methods`; `iter/{outcome, cursor, collect}` обгортає
  результати `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` у термінально-безпечні цикли
  `StmtCursor` і `collect_all`; а `journal_header_api/{constants, header}`
  перевіряє 28-байтову сигнатуру журналу відкату, розміри сторінок і секторів
  (степені двійки) та довжини до синхронізації `0xFFFFFFFF`.
- **Поверхня специфікації JSON1 і JSONB (`json1_fn_taxonomy`, `json_each_api`,
  `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` каталогізує всі 16 функцій JSON1 і межі
  їхньої арності; `json_each_api/{mode, row_shape}` моделює 8-стовпцевий вивід
  `json_each`/`json_tree`; `json_path_api/{segment, path}` забезпечує
  коректність шляхів із єдиним коренем `$` і правила розрізнення конкретних
  шляхів та шляхів із шаблонами підстановки; `json_subtype/{tag, dispatch}`
  керує поширенням підтипу `'J'` (`0x4A`); а
  `jsonb_binary_format/{element, header}` кодує й декодує 13 півбайтів
  елементів JSONB і 1-байтові вбудовані або 1/2/4/8-байтові розширені
  заголовки довжини.
- **Ключові слова, метадані схеми та реєстр математичних функцій
  (`keyword_api`, `keyword_conflict_table`, `master_btree_meta`,
  `math_fn_package`)** — `keyword_api/{table, engine}` надає
  `sqlite3_keyword_{count,name,check}` поверх канонічного списку ключових слів
  SQLite; `keyword_conflict_table/{class_, entry}` класифікує повністю
  зарезервовані, контекстно-зарезервовані та резервні ключові слова за
  граматичною позицією; `master_btree_meta/{meta, row}` відображає індекси
  заголовка `MetaSlot` (`0..7`, `15`) і рядки `sqlite_schema` / внутрішні
  автоіндекси; а `math_fn_package/{kind, registry}` реєструє 30 вбудованих
  математичних функцій SQLite у 7 групах.
- **Ліміти, lookaside, користувацькі vtable пам'яті та впровадження збоїв
  malloc (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` забезпечує всі
  12 жорстких обмежень `SQLITE_LIMIT_*` із семантикою запиту, зниження й
  обмеження `sqlite3_limit`; `lookaside_allocator_api/{config, stats}` моделює
  слоти lookaside обсягом 120 КБ, частку влучень і вичерпання;
  `mem_methods/{vtable, stats, engine}` перевіряє життєздатність
  `sqlite3_mem_methods` та 8-байтове вирівнювання `default_roundup`; а
  `malloc_fault_injection/{schedule, engine}` керує детермінованими розкладами
  ENOMEM `FsAfterNth`/`FsEveryNth`/`FsAlways`.

### Підсистеми VFS/mmap, м'ютексів, пейджера/pcache, підказок планувальника та prepare {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Ще вісімнадцять підсистем на чистому Verum охоплюють політики VFS у пам'яті
та mmap, абстракції ОС і м'ютексів, скінченні автомати пейджера й pcache,
бар'єри планувальника SQL та префіксні оптимізації, реєстри PRAGMA, а також
налаштування з'єднань `sqlite3_prepare` / `open_v2`:

- **Політики пам'яті/mmap VFS, ініціалізація ОС та `open_v2` (`memdb_vfs_api`,
  `mmap_region_api`, `os_init_api`, `open_v2`)** — `memdb_vfs_api/{policy, uri}`
  відстежує обмеження максимального розміру й незмінності memdb, а також URI
  `:memory:` / `file:/memdb`; `mmap_region_api/{policy, region}` забезпечує
  верхні межі `SQLITE_MAX_MMAP_SIZE` і перевірку вкладеності/перекриття
  областей; `os_init_api/{phase, engine}` керує `sqlite3_os_init` /
  `sqlite3_os_end`; а `open_v2/{flags, target, result}` валідує прапорці
  `SQLITE_OPEN_*`, розв'язує типи цілей та обгортає результати.
- **Абстракція м'ютексів і реєстри операторів (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`
  реалізує 11 кодів `MutexClass` SQLite, стан швидкого й рекурсивного
  володіння, а також `NoopMethods`/`TrackingMethods`;
  `mutex_assertions/{mode, engine}` моделює налагоджувальні твердження
  `sqlite3_mutex_held`/`notheld` проти порожніх операцій у релізі;
  `next_stmt/{stmt_list, engine}` обходить активні оператори з'єднання;
  `prepare/{flags, request, result}` фіксує прапорці й результати
  `sqlite3_prepare[_v2|_v3]`; а `pragma_op_list/{category, names}` індексує
  канонічну таксономію PRAGMA SQLite.
- **Скінченний автомат пейджера, сторінки переповнення та повний стек pcache
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** — `pager_state_machine/{state, transition}`
  перевіряє інваріанти блокувань і запису в усіх 7 станах пейджера;
  `overflow_page_api/{layout, chain}` обчислює поділ на вбудоване й
  переповнювальне корисне навантаження та довжину ланцюжків;
  `page_struct/{extra, page}` моделює вирівнювання `PCACHE_HDRSZ`;
  `pcache_api/{page_slot, cache, engine}` реалізує закріплення LRU,
  відстеження брудних сторінок і усічення; `pcache_dirty_list/{state, list}`
  керує витісненням брудних сторінок за MRU/LRU; а
  `pcache_methods/{flags, vtable, engine}` контролює запити на виділення
  пам'яті `sqlite3_pcache_methods2`.
- **Бар'єри порядку з'єднань, часткові індекси та префіксна оптимізація
  LIKE/GLOB (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` поєднує жорсткі й пріоритетні
  бар'єри з'єднань у бітовій ґратці; `partial_index_api/{spec, applicability}`
  класифікує застосовність часткових індексів
  (`usable`/`unusable`/`inconclusive`); а `prefix_like_opt/{pattern, range}`
  виділяє префікси без шаблонів підстановки та обчислює напіввідкриті межі
  сканування планувальника `[lo, hi)`.

### Підсистеми preupdate, форматування/PRNG, правил планувальника, result/RETURNING, R-дерева та точок збереження {#preupdate-planner-result-returning-and-savepoint-subsystems}

Ще вісімнадцять підсистем на чистому Verum охоплюють хуки preupdate,
`printf`/PRNG/генерацію випадкових чисел SQLite, зворотні виклики прогресу ВМ,
перетворення підзапитів у планувальнику, перебазування сеансів, рекурсивні CTE,
вивільнення пам'яті, API результатів функцій та `RETURNING`, рядкові значення й
rowid, метадані геометрії та індексів R-дерева, а також стеки точок збереження:

- **Хуки preupdate, зворотні виклики прогресу, глобальне вивільнення пам'яті та
  перебазування (`preupdate_api`, `progress`, `release_memory_global`,
  `rebaser`)** — `preupdate_api/{context, value_view}` моделює контексти
  preupdate за rowid і стовпцями для `INSERT`/`DELETE`/`UPDATE`, а також
  запобіжники доступу до подань значень `old`/`new`;
  `progress/{handler, tick, engine}` запускає періодичні зворотні виклики
  прогресу за опкодами ВМ і рішення щодо переривання;
  `release_memory_global/{request, engine}` керує обліком вивільнюваного пулу
  `sqlite3_release_memory`; а `rebaser/{config, handle, outcome}` керує
  конфігурацією, дескрипторами й результатами перебазування конфліктів сеансу.
- **`printf` SQLite, ГПВЧ ARC4 та API випадковості (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` обробляє
  специфікатори перетворення SQLite (`%q`/`%Q`/`%w`/`%z`) з обмеженими
  будівельниками й обліком; `prng/{seed, arc4, engine}` забезпечує детерміновану
  видачу потоку ключів ARC4 і `reset_prng`; а
  `randomness_api/{request, engine}` відстежує порожні операції, повторний засів
  і переходи заповнення `sqlite3_randomness`.
- **Перетворення підзапитів у планувальнику та черги рекурсивних CTE
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}`
  контролює проштовхування `WHERE` крізь бар'єри `LIMIT`, віконних функцій та
  `DISTINCT`; `query_flattening_rule/{rule, context}` перевіряє 21 умову
  спрощення (flattening) підзапитів SQLite;
  `query_invariant_hoist/{dependency, plan}` відокремлює інваріантні щодо циклу
  вирази від мінливих для винесення; а `recursive_cte_queue/{mode, queue}`
  відстежує робочі черги BFS/DFS та пікову глибину.
- **Результати функцій, `RETURNING`, рядкові значення та rowid (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` обробляє корисні навантаження
  `sqlite3_result_*`, підтипи та перезаписи зі скиданням помилок;
  `returning_clause_api/{spec, row, engine}` розгортає проєкції `RETURNING`
  (`*`/стовпець/rowid/вираз) і перевіряє арність виданих рядків;
  `row_value_api/{shape, compare}` реалізує перевірки арності кортежів,
  null-безпечні порівняння й тризначну логіку `Tri`; а
  `rowid_api/{kind, policy}` класифікує класичні таблиці, таблиці з
  `INTEGER PRIMARY KEY`, `AUTOINCREMENT` і `WITHOUT ROWID`, а також схеми
  виділення ідентифікаторів.
- **Метадані геометрії/індексів R-дерева та стеки точок збереження
  (`rtree_geom`, `rtree_index_info`, `savepoint_ops_api`)** —
  `rtree_geom/{verdict, registration}` кодує відсікання піддерев
  `outside`/`partial`/`inside` і реєстри зворотних викликів геометрії з
  дедуплікацією за `(name, kind)`; `rtree_index_info/{bbox, node}` обчислює
  перетин і охоплення N-вимірних обмежувальних прямокутників та пороги
  розгалуження сторінок; а `savepoint_ops_api/{op, stack}` застосовує
  розгортання `BEGIN`, `ROLLBACK TO` і `RELEASE` на вкладених стеках точок
  збереження.

### Підсистеми scanstatus, схеми/сеансів, завершення роботи, знімків, сортувальника/купи та операторів {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Ще вісімнадцять підсистем на чистому Verum охоплюють профілювання
`scanstatus_v2`, міграцію схеми та лічильники версій у заголовку, приєднання
таблиць до сеансів і іменування тіньових віртуальних таблиць, впорядковане
завершення роботи рушія й обмеження тривалості очікування, знімки WAL і рівні
ізоляції, тиск м'якого ліміту купи та зовнішнє сортування, архіви SQLAR,
інтроспекцію агрегатів і операторів, відображення параметрів, зіставлення рядків
і записи піджурналів:

- **Профілювання scanstatus, міграції схеми та лічильники версій заголовка
  (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}` моделює поля `SQLITE_SCANSTAT_*`,
  складні запити вибірки, перевірки форми значень і скидання лічильників;
  `schema_migration_state/{phase, session}` відстежує семифазну перебудову
  схеми, фази блокування запису та прогрес за рядками й індексами; а
  `schema_version_api/{counters, engine}` керує `schema_version`,
  `user_version`, магічними числами `application_id` і запобіжниками режимів
  лише читання та запису.
- **Дескриптори сеансів, правила приєднання та метадані тіньових віртуальних
  таблиць (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` керує приєднанням таблиць, 12 операціями
  API сеансів і нормалізованими результатами;
  `session_attach_api/{mode, session}` забезпечує явне, повне та фільтроване
  приєднання й пропускає віртуальні таблиці та таблиці WITHOUT ROWID; а
  `shadow_vtab_meta_api/{fts5_family, rtree_family}` перелічує суфікси та
  правила створення тіньових таблиць FTS5 і R-дерева.
- **Впорядковане завершення роботи, обмеження очікування та API знімків/ізоляції
  WAL (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` зупиняє 5 підсистем у порядку,
  зворотному до ініціалізації, через мікрокроки дренування й закриття;
  `sleep_api/{request, engine}` обробляє порожні запити й обмеження знизу за
  мінімальною гранулярністю; `snapshot_api/{handle, op, result}` впорядковує
  водяні знаки WAL і нормалізує операції `sqlite3_snapshot_*`; а
  `snapshot_isolation_api/{handle, level}` класифікує аномалії читання та
  ідентичність знімків для рівнів `READ COMMITTED`, `REPEATABLE READ` і
  `SERIALIZABLE`.
- **Тиск м'якого ліміту купи, зовнішнє сортування PMA, архіви SQLAR і
  піджурнали (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` відстежує пікове споживання пам'яті,
  зворотні виклики тиску й допуск із вивільненням або жорстким лімітом;
  `sorter_api/{state, pma, engine}` керує автоматично скидуваними на диск
  прогонами PMA та дренуванням злиття; `sqlar_api/{compress, entry}` визначає
  пороги стиснення й коефіцієнти стиснення файлів і каталогів архіву; а
  `subjournal_api/{mark, record}` обчислює лічильники відкоту точок збереження,
  позначки усічення та дискові зміщення записів піджурналу.
- **Зворотні виклики агрегатів, інтроспекція операторів, слоти параметрів і
  зіставлення рядків (`stmt_aggregate_api`, `stmt_introspect`,
  `stmt_param_mapping`, `strcmp_api`)** —
  `stmt_aggregate_api/{callback, lifecycle}` відстежує зворотні виклики
  `xStep`/`xFinal`/`xValue`/`xInverse` для звичайних і віконних агрегатів, а
  також активні рядки вікна; `stmt_introspect/{counter, flags, sql_view}`
  надає лічильники `SQLITE_STMTSTATUS_*`, прапорці `busy`/`readonly`/`explain`
  та оригінальне/розгорнуте/нормалізоване подання SQL;
  `stmt_param_mapping/{form, mapping}` відображає заповнювачі
  `?`/`?NNN`/`:name`/`@name`/`$name` у слоти з нумерацією від 1; а
  `strcmp_api/{compare, glob, like}` забезпечує ітеративне зіставлення
  `stricmp`/`strnicmp`, `strglob` і `strlike` з екрануванням.

### Підсистеми підпрограм, тестових стендів, трасування, тригерів, 2PC і unlock-notify {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Ще вісімнадцять підсистем на чистому Verum охоплюють підпрограми VDBE,
рефлексію таблиць, слоти каталогів тимчасових файлів і даних, опкоди
test-control, уніфіковані тестові стенди, правила зниження режиму
потокобезпечності, токенізацію SQL/FTS5, зворотні виклики трасування v1/v2,
специфікації тригерів, двофазну фіксацію (2PC), операції відкоту транзакцій,
обмеження унікальності й зовнішніх ключів, стилі блокувань Unix VFS, виявлення
взаємних блокувань unlock-notify та валідацію `UPDATE ... FROM`:

- **Підпрограми VDBE, рефлексія таблиць, тимчасові шляхи й потокобезпечність
  (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` відстежує підпрограми тригерів
  і CTE, обмежене виявлення циклів у `RecursionGuard` та інвалідацію за
  `DROP TABLE`; `table_metadata/{column_info, query}` перевіряє узгодженість
  автоінкремента й виводить спорідненість типів SQLite;
  `temp_path/{slot, engine}` забезпечує заморожування слотів каталогів
  тимчасових файлів і даних після `sqlite3_initialize`; а
  `threadsafe/{mode, engine}` забезпечує модель потокобезпечності SQLite, що
  допускає лише зниження рівня.
- **Опкоди test-control, уніфіковані тестові стенди й токенізатори
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}` класифікує 29 опкодів `SQLITE_TESTCTRL_*` за
  безпекою для промислової експлуатації;
  `testing/{coverage, differential, dst, fuzz, test_vectors}` поєднує квоти
  покриття за фазами, диференційні компаратори наборів рядків і помилок,
  детерміновані годинники/планувальники/журнали, фазери `PropertyMutator` та
  байтові вектори; `token_kind_api/{kind, properties}` категоризує 13 класів
  токенів лексера SQL і байтові діапазони; а
  `tokenizer_interface_api/{method, token}` моделює режими `xTokenize` FTS5 та
  потоки суміщених токенів.
- **Поверхні трасування v1/v2 (`trace`, `trace_v1_legacy`,
  `trace_v2_api`)** — `trace/{event, payload, handler}` об'єднує бітові набори
  `TraceMask`, типізовані корисні навантаження stmt/profile/row/close і
  спостерігачі `TraceHandler`; `trace_v1_legacy/{kind, engine}` зберігає
  застарілі хуки `sqlite3_trace` / `sqlite3_profile`; а
  `trace_v2_api/{mask, callback, engine}` відстежує переходи ввімкнення та
  вимкнення `sqlite3_trace_v2`, а також лічильники доставлених і відкинутих
  подій.
- **Тригери, 2PC, операції відкоту й обмеження унікальності/FK
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  моделює обмеження `BEFORE`/`AFTER`/`INSTEAD OF` для подань і таблиць та
  видимість `OLD`/`NEW`; `two_phase_commit_api/{phase, coordinator}` керує
  фазами фіксації кількох БД із головним журналом і піджурналами та відновлення
  після збоїв; `txn_rollback_ops/{mode, op, outcome}` кодує блокування
  `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` і результати транзакцій; а
  `unique_constraint_api/{kind, fk_action, constraint}` фіксує семантику
  `PRIMARY KEY`/`UNIQUE`, п'ять посилальних дій і перевірки арності складених
  зовнішніх ключів.
- **Стилі блокувань Unix VFS, перевірки взаємних блокувань unlock-notify та
  `UPDATE ... FROM` (`unix_vfs_lock_style`, `unlock_notify`,
  `update_from_api`)** — `unix_vfs_lock_style/{style, decision}` визначає
  блокування `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` на основі можливостей
  файлової системи та перевизначень `unix-none`;
  `unlock_notify/{request, engine}` веде графи очікування, відхиляє
  безпосередні й транзитивні цикли кодом `SQLITE_LOCKED` (`6`) і розблоковує
  очікувачів після звільнення блокувальника; а `update_from_api/{source, spec}`
  перевіряє види джерел і відхиляє оновлення цільової таблиці із
  самооб'єднанням.

### Підсистеми UPSERT, моделей значень/VDBE, інваріантів, VFS/vtab, WAL2/контрольних точок і WHERE/вікон {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Ще двадцять три підсистеми чистою мовою Verum завершують поверхню каталогу
`u..z`, охоплюючи UPSERT, UTF-16, VACUUM INTO, моделі `sqlite3_value` і
регістрів, чисті структурні інваріанти, API версій/VFS/SHM, метадані подань
і віртуальних таблиць, планування WAL2/кадрів WAL/контрольних точок,
моделювання вартості WHERE, шляхи Win32 VFS, віконні партиції та кадри
аргументів `xFilter`:

- **UPSERT, UTF-16, `VACUUM INTO` та моделі `sqlite3_value` / регістрів VDBE
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  моделює цілі та дії `ON CONFLICT`; `utf16_codec/{byte_order, codec}`
  кодує/декодує кодові одиниці `u16` у порядках LE/BE та переставляє пари;
  `vacuum_into_api/{mode, spec}` розділяє монопольну перебудову на місці й
  конкурентний `VACUUM INTO`; `value_api/{datatype, value, engine}` та
  `value_dup_api/{handle, registry}` надають функції доступу `sqlite3_value_*`
  і дублювання із захистом від подвійного звільнення; а
  `vdbe_register_model/{kind, flags, cell}` забезпечує взаємовиключність бітів
  володіння буфером `MEM_*`.
- **Структурні інваріанти та реєстри версій/VFS/SHM (`verify`, `version_api`,
  `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  закріплює впорядкування/заповнення B-дерева, коректність заголовка файлу,
  межі з'єднань/агрегацій, решітки тегів VDBE та інваріанти відновлення WAL;
  `version_api/{identity, compile_option, engine}` обслуговує
  `sqlite3_libversion` і регістронезалежні опції компіляції `SQLITE_*`;
  `vfs_api/{entry, registry}` керує реєстрацією VFS і підвищенням типової VFS;
  `vfs_xshm_methods/{method, lock_op}` валідує 8-слотові діапазони блокувань
  `SQLITE_SHM_*`; а `win32_vfs_paths/{kind, prefix}` обробляє префіксацію
  довгих шляхів Win32 понад `MAX_PATH` (`\\?\` / `\\?\UNC\`).
- **Варіанти подань і метадані/диспетчеризація віртуальних таблиць
  (`view_variants_api`, `virtual_column_api`, `vtab_collation`, `vtab_in`,
  `vtab_module`, `xfilter_argv_api`)** — `view_variants_api/{scope, spec}`
  відстежує області видимості подань `main`/`temp`/підключених БД;
  `virtual_column_api/{kind, spec}` розділяє звичайні, приховані (`HIDDEN`) та
  генеровані стовпці `VIRTUAL`/`STORED`; `vtab_collation/{lookup, engine}`
  визначає правила сортування за обмеженнями з відкатом до `BINARY`;
  `vtab_in/{mode, registry}` відстежує стани `sqlite3_vtab_in`
  (запит/фіксація/відкат); `vtab_module/{method_set, version}` валідує
  обов'язкові слоти віртуальних таблиць та узгодженість `iVersion` 1–4; а
  `xfilter_argv_api/{slot, frame}` перевіряє кадри проштовхування
  `LIMIT`/`OFFSET`.
- **Двослотовий режим WAL2, розмітка кадрів WAL і плани контрольних точок
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** —
  `wal2_mode_api/{slot, engine}` координує ротацію `wal-0`/`wal-1` з одним
  записувачем і скидання контрольних точок;
  `wal_frame_layout/{constants, file_header, frame_header}` валідує 32-байтові
  заголовки файлів, 24-байтові заголовки кадрів, сигнатури, розміри сторінок і
  солі; а `walblock/{mode, result, engine}` будує покрокові плани для
  контрольних точок `PASSIVE`, `FULL`, `RESTART` і `TRUNCATE`.
- **Терми планувальника WHERE, логарифмічна модель вартості та віконні партиції
  (`where_clause_term_api`, `where_loop_cost_model`,
  `window_partition_api`)** — `where_clause_term_api/{operator, term, clause}`
  класифікує терми, придатні до індексного пошуку (sargable), області курсорів
  і рівності з'єднань; `where_loop_cost_model/{logest, loop_}` обчислює
  логарифмічні оцінки вартості з фіксованою комою та домінування циклів; а
  `window_partition_api/{boundary, runner}` виявляє межі партицій і веде
  підрахунок рядків у кожній партиції.

### Підсистеми спорідненості, прив'язки, бітових векторів, комірок B-дерева, changeset, контрольних точок, зіставлення та фіксації {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Ще двадцять дві підсистеми чистою мовою Verum у каталозі `a..c` охоплюють
спорідненість типів SQLite, обмеження `ALTER TABLE`, хуки `ATTACH`/`DETACH` і
авторизатора, прив'язку параметрів/blob/тексту/zeroblob, бітові вектори
пейджера та заголовки комірок B-дерева, політики застосування й коди операцій
changeset, діапазони кадрів контрольних точок, контрольні суми файлів, слоти
клієнтських даних, правила зіставлення, функції доступу до походження стовпців
і UTF-16, сповіщення двофазної фіксації, каталоги опцій компіляції та виведення
стовпців `CREATE TABLE`:

- **Спорідненість, зміна схеми, `ATTACH`/`DETACH` і хуки авторизатора
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` реалізує
  регістронезалежні правила спорідненості SQLite §3.1, сумісність STRICT і
  пріоритети зведення; `alter_table_api/restriction` класифікує відхилення
  схеми під час `ADD COLUMN` і `DROP COLUMN`;
  `attach_detach_api/{directive, engine}` контролює зарезервовані псевдоніми
  `main`/`temp`, ліміти приєднання БД і регістронезалежний пошук; а
  `authorizer_api/{decision, engine}` моделює вердикти
  `SQLITE_OK`/`DENY`/`IGNORE`, що блокують підготовку запиту, та стан слота.
- **Прив'язка параметрів, blob, тексту й zeroblob (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` перевіряє 32-бітні розміри blob v1
  (`INT32_MAX`) і 64-бітні розміри v2 та зіставляє порушення з
  `SQLITE_RANGE`/`MISUSE`/`TOOBIG`; `bind_parameter_api/{descriptor, table}`
  відображає параметри `?`/`?NNN`/`:name`/`@name`/`$name` у слоти з нумерацією
  від 1; `bind_text_v2/{spec, engine}` вимагає парної кількості байтів для
  прив'язок UTF-16; а `bind_zeroblob/{spec, engine}` усікає від'ємні розміри v1
  до blob нульової довжини та контролює межі `LimitBudget` з'єднання для
  прив'язок v2.
- **Бітові вектори й розбір комірок B-дерева (`bitvec_api`, `bitvec_test_api`,
  `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}` моделює 512-байтові
  (4096-бітні) листки, 125-елементні хеш-вузли та підвищення за 126 елементів
  до внутрішніх вузлів; `bitvec_test_api/{bitvec, harness}` керує розкладами
  встановлення/очищення/скидання округленого до байтів `PagerBitmap` із
  лічильниками дублікатів і промахів; а
  `btree_cell_parse_api/{cell_kind, parsed}` валідує байти типу сторінки
  (`0x0D`/`0x05`/`0x0A`/`0x02`), ланцюжки переповнення та структурні
  інваріанти.
- **Політики/коди операцій changeset, контрольні точки, контрольні суми й
  клієнтські дані (`changeset_apply_policy`, `changeset_op_codes`,
  `checkpoint_frame_range`, `cksm_file`, `client_data`)** —
  `changeset_apply_policy/{flags, policy}` відстежує біти
  `SQLITE_CHANGESETAPPLY_*` і результати для кожного конфлікту;
  `changeset_op_codes/{conflict, row_op}` зіставляє причини конфліктів (1–5),
  рішення (`OMIT`/`REPLACE`/`ABORT`) і операції над рядками
  (`INSERT`/`UPDATE`/`DELETE`); `checkpoint_frame_range/{range, session}`
  дренує включні діапазони кадрів із нумерацією від 1 через фази
  копіювання/синхронізації/усічення/завершення; `cksm_file/{status, engine}`
  виконує проходи перевірки резервних байтів і пошкоджень
  `SQLITE_FCNTL_CKSM_FILE`; а `client_data/registry` зберігає іменовані слоти
  дескрипторів на з'єднання з деструкторами звільнення.
- **Правила зіставлення, метадані стовпців/UTF-16, друга фаза фіксації, опції
  компіляції та типові стовпці `CREATE TABLE` (`collation_policy_api`,
  `column_origin`, `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`
  реалізує `BINARY`, регістронезалежний для ASCII `NOCASE` і `RTRIM` з
  обрізанням кінцевих пробілів; `column_origin/{info, engine}` та
  `column_text16/{view, engine}` надають метадані походження стовпців і функції
  доступу до байтів/кодових одиниць UTF-16; `commit_phasetwo/{phase, engine}`
  відстежує переходи станів `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`);
  `compile_option_detail/{category, flags}` регістронезалежно індексує відомі
  прапорці збирання `SQLITE_*`; а
  `create_table_default_cols/{implicit, infer}` обробляє псевдоніми
  `rowid`/`_rowid_`/`oid` і розрізнення колізій суфіксом `_N` для
  `CREATE TABLE ... AS SELECT`.

### Міжбазові посилання, віртуальні таблиці CSV/dbpage/declare, дескриптори БД, DQS, EQP/EXPLAIN, планувальники виразів і розширені коди {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Двадцять одна додаткова підсистема на чистому Verum завершує багатофайловий
каталог `c..e`, охоплюючи міжбазове розв'язання схем, оголошення віртуальних
таблиць CSV/`sqlite_dbpage`/vtab, підказки курсора, метадані файлових об'єктів
і дескрипторів БД, вивільнення пам'яті lookaside, типові значення, відкладені
зовнішні ключі, деструктори прив'язок, рядки в подвійних лапках, планування
видалення модулів, форматування `EXPLAIN`/`EXPLAIN QUERY PLAN`, зворотні
виклики рядків exec, згортання констант / декореляцію / індексацію / пріоритети
виразів і проєкцію розширених кодів результату:

- **Міжбазові посилання, підказки курсора, дескриптори БД, файлові об'єкти та
  вивільнення пам'яті (`cross_db_ref_api`, `cursor_hint_codes`,
  `database_file_object`, `db_handle`, `db_release_memory_api`)** —
  `cross_db_ref_api/{reference, resolver}` розв'язує кваліфіковані й
  некваліфіковані таблиці в порядку `main → temp → attached`;
  `cursor_hint_codes/{flag, hint}` кодує біти пошуку/масового завантаження
  `BTREE_*` і підказки діапазонів/прапорців;
  `database_file_object/{handle, registry}` та `db_handle/{handle, engine}`
  надають відображення схем на файли й функції доступу
  `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`; а
  `db_release_memory_api/{lookaside, engine}` дренує сегменти lookaside
  фіксованого розміру разом із байтами кешу сторінок, які можна вивільнити.
- **Опції/захисти/оголошення віртуальних таблиць і плани видалення модулів
  (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`, `drop_modules`)** —
  `csv_vtab_api/{options, schema}` моделює опції роздільників і лапок CSV та
  виведення `CREATE TABLE x(c0 TEXT, ...)`;
  `dbpage_vtab_api/{row, write_guard}` контролює захисти запису для режиму лише
  для читання, `writable_schema` сторінки 1 та активної транзакції;
  `declare_vtab_api/{declaration, engine}` валідує оголошення віртуальних
  таблиць `CREATE`; а `drop_modules/{keep_list, plan}` розбиває зареєстровані
  модулі на множини збереження та видалення навколо `recommended_safe_keep`.
- **Типові значення, відкладені зовнішні ключі, деструктори та рядки в
  подвійних лапках (`default_value_api`, `deferred_fk_api`, `destructor_api`,
  `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`
  розрізняє константи часу виконання `CURRENT_*`, літерали та вирази,
  заборонені в `ADD COLUMN`; `deferred_fk_api/{constraint_mode, violation_set}`
  відстежує перевірку зовнішніх ключів на рівні оператора та під час фіксації,
  а також лічильники очікуваних порушень; `destructor_api/{kind, engine}`
  моделює вказівники `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` і облік
  викликів; а `double_quoted_string_api/{context, resolver}` забезпечує захисні
  й застарілі правила відкату DQS, відхиляючи застарілі DQS у `PRAGMA`.
- **Виведення плану запиту / опкодів, зворотні виклики exec і розширені коди
  результату (`eqp_node_emitter`, `exec_row_callback`, `explain_opcode_dump`,
  `extended_codes`)** — `eqp_node_emitter/{node, render}` відстежує безпечну
  щодо циклів глибину вузлів `EXPLAIN QUERY PLAN` і рендерить дерева з
  відступами `|--`; `exec_row_callback/{row, verdict}` перевіряє арність рядків
  зворотного виклику й відображає ненульові повернення в `SQLITE_ABORT` (`4`);
  `explain_opcode_dump/{row, formatter}` форматує восьмистовпцеві рядки
  `EXPLAIN`, розділені вертикальною рискою; а `extended_codes/{state, engine}`
  проєктує розширені коди помилок або маскує їх до первинного 8-бітного коду у
  вимкненому режимі.
- **Згортання констант у виразах, декореляція, індекси за виразами та пріоритет
  операторів (`expr_const_folding`, `expr_decorrelation`, `expr_index_api`,
  `expr_precedence_api`)** — `expr_const_folding/{level, classify}` обчислює
  чотирирівневу піврешітку перетину для згортання констант і допустимість
  винесення за цикл по рядках; `expr_decorrelation/{position, eligibility}`
  класифікує вердикти декореляції для напівз'єднань, антинапівз'єднань,
  скалярних підзапитів і підзапитів у `FROM`; `expr_index_api/{expr_key, spec}`
  розрізняє звичайні, змішані та суто виразові індекси; а
  `expr_precedence_api/{op, level}` кодує 32 оператори виразів SQLite за
  11 рівнями пріоритету з лівою, правою та відсутньою асоціативністю.

### Прапорці VFS та однофайлові каталоги `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

П'ять каталогів прапорців VFS рівня L0 та тридцять чотири однофайлові каталоги
`a..c` розширюють покриття відповідності інтерпретатора на бітові маски C-API
SQLite, шлюзи PRAGMA, правила балансування/пошуку B-дерева, функції доступу до
параметрів/стовпців та обчислювачі виразів SQL:

- **Каталоги прапорців VFS рівня L0 (`access_flags`, `iocap_flags`,
  `lock_modes`, `shm_flags`, `sync_flags`)** — кодують `SQLITE_ACCESS_*`,
  класи розмірів атомарного запису `SQLITE_IOCAP_*`, переходи підвищення
  блокувань `SQLITE_LOCK_*` за §7.4, 8-слотові `SQLITE_SHM_*` / округлення
  областей до 32 КіБ і бітові маски `SQLITE_SYNC_*`.
- **Каталоги агрегатів, прив'язки параметрів, резервного копіювання,
  автоінкременту й фільтрів Блума (`aggregate_context_api/slot`,
  `aggregate_window_fn_api/hook`, `autoincrement_register_api/register_`,
  `backup_attach_api/init_spec`, `bind_clear_api/engine`,
  `bind_parameter_count_api/count`, `bind_parameter_index_api/lookup`,
  `bind_parameter_name_api/reverse`, `bind_pointer_destructor_api/slot`,
  `bloom_filter_api/spec`, `clear_bindings_api/clear`)** — фіксують виділення
  слотів агрегатів, диспетчеризацію віконних функцій
  `xStep`/`xFinal`/`xValue`/`xInverse`, монотонні верхні межі
  `AUTOINCREMENT`, перевірки дескрипторів ініціалізації резервного
  копіювання, правила кількості/індексу/імені/очищення/деструкторів
  вказівників параметрів і евристики FPR фільтра Блума.
- **Балансування й пошук B-дерева, затримки за зайнятості та віртуальна
  таблиця `carray()` (`btree_balance_invariant/invariant_`,
  `btree_balance_strategy/strategy`, `btree_seek_op_codes/op`,
  `busy_retry_policy/schedule`, `carray_vtab_api/vtab`)** — перевіряють сім
  інваріантів B-дерева, вибір стратегії `balance_quick`/`deeper`/`nonroot`,
  інверсії пошуку `EQ`/`GE`/`LE`/`GT`/`LT`, 12-кроковий типовий розклад
  обробника зайнятості та перевірки типів елементів і фільтрів `carray()`.
- **Шлюзи та розміри PRAGMA (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** —
  охоплюють ASCII-сигнатури `application_id` у форматі BE за зміщенням 68,
  `auto_vacuum` для порожньої БД, попередження планувальника
  `automatic_index`, обчислення `cache_size` у сторінках/КіБ, згортання
  регістру ASCII у `LIKE`, `SQLITE_CORRUPT` (`11`) у `cell_size_check` та
  розв'язання доступності `compile_options`.
- **Вирази SQL, функції доступу до стовпців, складений SELECT і дії при
  конфліктах (`between_op_api/rewrite`, `case_when_api/shape`,
  `char_fn_api/fn_`, `check_tri_valued_api/verdict`,
  `column_count_api/count`, `column_decltype_api/decltype`,
  `column_origin_name_api/trace`, `column_type_api/type_`,
  `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — охоплюють тризначну логіку
  `BETWEEN`/`CHECK` (`275`), допустимість NULL у `CASE`, арності
  `char`/`unicode`/`hex`/`unhex`, зведення кількості/decltype/походження/типу
  стовпців, ланцюжки `UNION`/`INTERSECT`/`EXCEPT`, пропуск NULL у
  `concat_ws` та коди `ON CONFLICT` (`ROLLBACK`..`REPLACE`).

### Однофайлові каталоги `d..j` {#d-j-single-file-catalogue-subsystems}

Сорок однофайлових каталогів `d..j` розширюють покриття відповідності
інтерпретатора на інтроспекцію з'єднань, скінченні автомати PRAGMA та режимів
журналу, валідацію DDL/FK, правила виразів і підказок планувальника, а також
вбудовані функції SQL/FTS5/JSON1:

- **Інтроспекція з'єднання, помилки та вивільнення пам'яті
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — фіксують фази `sqlite3_data_count`, скидання
  брудних сторінок `cacheflush`, імена файлів схем і причини режиму лише для
  читання, пороги вивільнення кешу на з'єднання, захисти запису `dbpage`, 13
  опкодів `SQLITE_DBSTATUS_*`, байтові зміщення помилок SQL і пошук
  первинних/розширених рядків `errstr`, а також часи життя вказівників
  `sql`/`expanded_sql`/`normalized_sql`.
- **Шлюзи PRAGMA, режими журналу та інкрементальний vacuum
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** —
  охоплюють виявлення зовнішніх фіксацій, контроль `foreign_keys` та
  обмеженого транзакцією `defer_foreign_keys`, поради щодо фрагментації
  списку вільних сторінок, обмеження кроків `incremental_vacuum(N)`, шість
  профілів `journal_mode`, планування переходів WAL/відкату з ексклюзивним
  блокуванням та усічення `journal_size_limit` після фіксації.
- **DDL/DML, зовнішні ключі, подання та дієслова конфліктів
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — тестують розбір оголошених типів
  `(N, M)` із насиченням у разі переповнення, розбиття множин збереження
  `sqlite3_drop_modules`, перевірки `DROP VIEW [IF EXISTS]`, 7-фазний порядок
  запису тригерів/зовнішніх ключів, рядки `PRAGMA foreign_key_check` і
  дієслова конфліктів `INSERT OR` (`1..5`).
- **Вирази, підказки планувальника, літерали та хешування ідентифікаторів
  (`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`,
  `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`,
  `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`,
  `index_scan_hint_api/flag`)** — валідують одиниці та модифікатори
  дати/часу, спорідненість виразів за §4.2 і пріоритет перенесення `COLLATE`,
  стратегії матеріалізації підзапитів `IN`, запобіжники класів зберігання
  REAL і INTEGER, регістронезалежну за ASCII `HashTable`, підказки
  `INDEXED BY`/`NOT INDEXED` і бітові маски підказок сканування.
- **Функції SQL, агрегати JSON, FTS5 і віртуальні таблиці
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — охоплюють
  специфікатори `printf`/`format` `%q`/`%Q`, 13 допоміжних зворотних
  викликів FTS5 і рендеринг збігів `offsets()`, типові значення та напрямки
  `generate_series`, зведення `LIKE`/`GLOB` до індексних діапазонів,
  тризначну `iif()` та акумулятори `json_group_array`/`json_group_object` із
  підтипом `'J'` (`0x4A`).

### Однофайлові каталоги `j..r` {#j-r-single-file-catalogue-subsystems}

Сорок однофайлових каталогів `j..r` розширюють покриття відповідності
інтерпретатора на семантику злиття й обходу JSON1, правила NULL, чисел та
впорядкування в SQL, перемикачі довговічності й ізоляції PRAGMA, бюджети
пейджера, кешу та mmap, а також контракти C-API відкриття, підготовки й режиму
лише для читання:

- **JSON1, ключові слова, оператори SQL і допоміжні засоби NULL/чисел
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — охоплюють вердикти merge-patch за RFC 7396, 8-стовпцеві обхідники
  `json_each`/`json_tree`, 147 ключових слів SQLite і поради щодо взяття в
  лапки, валідацію `LIKE ESCAPE`, запобіжники переповнення `LIMIT`/`OFFSET`,
  обчислення `IS`/`IS DISTINCT FROM` і `NULLIF`/`COALESCE`/`IFNULL`, зведення
  спорідненості NUMERIC та розбір десяткових/`0x`/`0b`/експоненційних
  літералів.
- **Зіставлення, впорядкування, байтові довжини та вбудовані функції ГПВЧ
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — валідують
  побайтове згортання регістру ASCII `NOCASE` порівняно з локальними
  політиками ICU, ширини серіалізованих типів `octet_length()` (включно з
  8-байтовою межею `Int64.MIN`), перевірки `ORDER BY` `NULLS FIRST`/`LAST` та
  індексів стовпців, пороги засіву/повторного засіву `sqlite3_randomness`, а
  також обмеження діапазону `random()`/`randomblob(n)`.
- **Шлюзи PRAGMA, перемикачі та політики довговічності
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — тестують
  перезаписи `legacy_alter_table`, версії формату схеми `1..4`, WAL без SHM і
  ліниві перемикання `locking_mode`, обмеження вибірки `analysis_limit`,
  відкладені до межі транзакції перемикання `foreign_keys`, бітові маски
  `optimize`, шлюзи `query_only` із `SQLITE_READONLY` (`8`), ранги
  довговічності `synchronous` `OFF`..`EXTRA` та правила спільного кешу/WAL для
  `read_uncommitted`.
- **Пам'ять, кеш сторінок, mmap, регулювання резервного копіювання та
  відкладений запис (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — фіксують роздільну маршрутизацію
  малих/великих слотів lookaside, округлення до розміру сторінки та верхні межі
  `mmap_size`, регулювання темпу й обчислення ETA у `sqlite3_backup_step`,
  кількість сторінок `cache_size` за `-2000` КіБ, валідацію степеня двійки для
  `page_count` (`512..65536`) і бюджети відкладеного запису за алгоритмом
  кошика токенів.
- **Прапорці відкриття/підготовки, м'ютекси, тіки прогресу та режими лише для
  читання (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — охоплюють 14 класів `SQLITE_MUTEX_*`, 11
  прапорців `SQLITE_OPEN_*` і перевірки конфліктів режимів, обхід хвоста SQL із
  коментарями та пробілами, прапорці закріплення `SQLITE_PREPARE_*`, тіки
  `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 розширених кодів
  `SQLITE_READONLY_*` і розв'язання резервного режиму `-shm` лише для читання.

### Однофайлові каталоги `r..z` {#r-z-single-file-catalogue-subsystems}

Заключні шістдесят чотири однофайлові каталоги `r..z` завершують покриття
відповідності інтерпретатора по всій поверхні каталогів
`core.database.sqlite.native`:

- **Тригери, PRAGMA, довговічність і налаштування temp/WAL
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — фіксують обмеження глибини
  рекурсивних тригерів (`SQLITE_TOOBIG = 18`), інвалідацію `u32`
  schema-cookie, режими `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), ризики
  `synchronous` для WAL/журналу відкату, розв'язання сховища `temp_store`,
  міграції `user_version` за зміщенням 60, економію під час усічення `VACUUM`
  та скидання `wal_autocheckpoint` на 1000 кадрів.
- **Життєвий цикл операторів, scanstatus, телеметрія та стан транзакцій
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — тестують 8 опкодів
  `SQLITE_SCANSTAT_*` і 9 опкодів `SQLITE_STMTSTATUS_*`, перевірки стану
  busy/expired/EXPLAIN/readonly операторів, класифікатори errno для POSIX і
  Windows, 64-бітні лічильники змінених рядків із 32-бітним насиченням, маски
  `SQLITE_TRACE_*`, підвищення `txn_state` за кількома схемами та області
  видимості баз даних для `update_hook`.
- **Планувальник, статистика, підзапити, сортувальники та підпрограми VDBE
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — валідують знімки до/після `RETURNING`,
  зворотні індексні сканування, проходи скидання на диск і K-шляхового злиття
  сортувальника, рядки та blob-вибірки `sqlite_stat1`/`sqlite_stat4`, баланс
  призупинення/відновлення корутин, стратегії спрощення/матеріалізації/корутин
  для підзапитів, блокувальники усічення `DELETE`, спрощення `UNION ALL` і
  стеки викликів підпрограм VDBE.
- **Значення, кодування, будівники, функції SQL і параметри URI
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — охоплюють
  пошук `regexp(pattern, subject)`, підтипи `'J'`/`'B'` і `SUBTYPE_NOCHANGE`,
  типи серіалізації записів `0..13+`, семантику `sqlite3_str` для UTF-8 і
  `TOOBIG` (`18`), `string_agg`, суворі декодери `Int64` і параметрів URI,
  `unixepoch()`, валідацію UTF-8 за RFC 3629, теги аудиту `frombind` і
  типізоване зіставлення `value_pointer`.
- **Конфігурація C-API, авторизація, знімки, годинник/ГПВЧ VFS і zeroblob
  (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — фіксують 33 коди
  дій авторизатора, застарілі обгортки спільного кешу й м'якого ліміту купи,
  порівняння солей знімків WAL, 20 перемикачів `SQLITE_DBCONFIG_*`
  (`1000..1019`), форматування версії `3045002`, VFS
  `xCurrentTimeInt64`/`xRandomness`/`xSleep` та області матеріалізації
  `zeroblob`.
- **Протоколи віртуальних таблиць, опкоди керування файлами й бар'єри SHM
  (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — валідують
  16 опкодів `SQLITE_INDEX_CONSTRAINT_*`, режими `DISTINCT` `0..3`, потокові
  `vtab_in_first`/`_next`, дії пропуску `vtab_nochange`, перевантаження
  `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`,
  класифікацію `xUpdate`, 40 опкодів `SQLITE_FCNTL_*` і бар'єрне огородження
  `MoSeqCst` із подвійною перевіркою для `xShmBarrier`.

## Як виконується INSERT (знизу вгору) {#how-an-insert-flows-bottom-up}

Щоб точно зафіксувати, «що саме робить рушій»:

1. **L7** отримує `db.execute("INSERT INTO t VALUES (1)")`.
   Шлюз повноважень перевіряє, чи має з'єднання `CmWrite` або `CmAdmin`.
2. **L6** отримує кеш підготовлених операторів; якщо SQL не
   закешовано, викликає `compile(sql)` у **L5**.
3. **L5.lexer** токенізує `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`,
   `)`.
4. **L5.parser** збирає `SqlStatement.SInsert(InsertStmt { … })` в
   AST.
5. **L5.resolver** прив'язує `t` до ID таблиці з кешу схеми, розв'язує
   типи стовпців, застосовує спорідненість до літерала `1`.
6. **L5.planner** обирає «шлях rowid» (індекс не потрібен для вставки
   одного літерального значення) і формує невеликий план.
7. **L5.codegen** генерує `VdbeProgram` із низки опкодів, зокрема
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** заповнює курсори зі з'єднання; **L4.interpreter**
   виконує `step()` до `Done` або `ExecError`.
9. **L4.opcodes** (`Insert`) записують у сховище рядків курсора або, для
   курсорів із підтримкою сторінок через `cursor_btree_bridge`, викликають
   `op_insert` на матеріалізованій листковій сторінці (повертаючи помилку
   замість розщеплення, якщо листок переповниться).
10. Під час збереження на диск брудні сторінки проходять через **L1.page_cache**,
    **L1.pager** (кадр WAL або журнал відкату) та **L0.posix_vfs**
    (`pwrite` + `fsync`) під час фіксації.
11. **L4** повертає `Done` до **L6**, який записує назад позиції курсорів і
    відкладені записи рядків у з'єднання.
12. **L7** відображає `Done` на `Result.Ok(())`.

Якщо будь-що зазнає невдачі на L1..L4, помилка спливає як `ExecError(code,
msg)`, обгортається на L6 як `StmtError`, а L7 виводить її на поверхню як
`SqliteApiDbError.DbStmtError(_)` (або один із конкретніших варіантів L7, якщо
код відповідає відомому класу — `SqliteApiDbError.DbConstraint`,
`SqliteApiDbError.DbBusy`, `SqliteApiDbError.DbReadonly`). Шар адаптера в
`core.database.sqlite.error` відображає ці внутрішні варіанти L7 на спільні
для Spindle варіанти `DbError.Adapter` і `DbError.QueryFailed`.

### Можливості виведення ключів шифрування {#encryption-kdf-capabilities}

Шифрування на рівні сторінок у `core.database.sqlite.native.encryption.kdf` відокремлює **семантичну можливість KDF** від повноти архіву:

| Алгоритм | Конструктор | `capability()` | Поведінка `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Копіює наданий викликачем ключ відповідно до `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Виводить ключ через RFC 8018 PBKDF2-HMAC-SHA256 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Перевіряє межі параметрів і повертає `KdfError.KeUnsupported(...)` без тихого відкату |

Запитуйте `supported_kdf_names()` або `kdf_capability_by_name(&name)` перед відкриттям зашифрованої бази даних, коли пропонуєте викликачам вибір KDF:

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

Сусідні модулі в `core.database.sqlite.native.encryption` охоплюють вибір сторінок, ротацію ключів і кадрування AEAD:

- **`encryption.policy`** — `EncryptionPolicy` за допомогою `should_encrypt` визначає, чи шифрувати кожну сторінку (`EpEncryptAll`), користувацькі сторінки `>= 2`, залишаючи заголовок SQLite на першій сторінці читабельним (`EpUserPagesOnly`), чи жодної сторінки (`EpNone`).
- **`encryption.key_ring`** — `KeyRing` відстежує активний та історичний ключовий матеріал під час ротацій: `install` закриває вікно дії попереднього активного ключа й повертає монотонний `key_id`, `lookup` розв'язує історичні ключі для розшифрування під час ротації, а `retire` вилучає лише історичні ключі, відмовляючись виводити з обігу поточний активний ключ.
- **`encryption.cipher`** — реалізації `PageCipher` включають `null_cipher()` (наскрізне передавання з 0 байтів накладних витрат), `aes_gcm_cipher(key)` (AES-256-GCM) і `chacha20_cipher(key)` (ChaCha20-Poly1305); обидва кадрують сторінки як `nonce (12B) || ciphertext || tag (16B)` і повідомляють `CeAuthFailure` за неправильних ключів або змінених байтів та `CeMalformedPage` для обрізаних кадрів.

## Стратегія тестування за шарами {#testing-strategy-per-layer}

| Шар | Димовий тест (typecheck-pass) | Тести виконання (run-tests) | Тести властивостей | Диференційне порівняння з C-SQLite |
|-----|-------------------------------|-----------------------------|--------------------|------------------------------------|
| L0 | ✓ (каталоги для кожного методу VFS) | ✓ `memdb_open_write_read.vr` | підготовлено каркас, без тестової обв'язки | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (одна сторінка); багатосторінковий знижено до typecheck-pass (продуктивність інтерпретатора) | вектори відтворення журналу | — |
| L2 | ✓ (varint, спорідненість, зіставлення, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | кругове перетворення varint | байтові вектори проти C |
| L3 | ✓ | — | підготовлено каркас | — |
| L4 | ✓ (для кожного опкоду) | — | — | — |
| L5 | ✓ (для кожної можливості SQL) | — | — | Міжреалізаційні диференційні фікстури SQL проти C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Порівняння спостережуваних результатів {#comparing-observed-results}

Диференційний компаратор приймає два значення `RunResult` і режим порівняння. Точні рядки зберігають порядок. Еквівалентність множини рядків допускає перевпорядкування та вимагає однакової кратності для кожного рядка. Порівняння класів помилок вимагають, щоб обидва виконання повідомили очікуваний клас помилки.

Для порівняння побічних ефектів побудуйте спостереження за допомогою `side_effect(changes, last_insert_rowid, pragmas_after)`. Кожен `pragma_state(name, value)` записує одне спостережуване налаштування. Компаратор перевіряє обидва лічильники та спостережувані імена й значення, включно з повторними спостереженнями. Зміна одного налаштування призводить до невідповідності, навіть якщо кількість спостережень залишається незмінною.

### Збирання бібліотеки {#building-the-library}

Прекомпілятор стандартної бібліотеки перевіряє вибрані вихідні модулі та понижує тіла методів відповідно до суворої політики VBC. Нерозв'язане посилання в бібліотечному методі має бути виправлене в модулі, який оголошує виклик. Невдала семантична перевірка перешкоджає публікації архіву бібліотеки.

## Див. також {#see-also}

- [`core.database`](./database) — огляд фреймворку Spindle, рівні
  повноважень, пули з'єднань та публічний API SQLite.
- [`core.database.postgres`](./database-postgres) — драйвер PostgreSQL на чистому Verum.
- [`core.database.mysql`](./database-mysql) — драйвер MySQL 8 на чистому Verum.
- Запобіжник іменування каталогів — тест CI, який обходить
  `core/database/sqlite/native/` під час кожного запуску та запобігає
  перекриттю імен стандартної бібліотеки всередині каталогів
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
