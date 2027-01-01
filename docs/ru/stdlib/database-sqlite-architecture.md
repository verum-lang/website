---
title: Loom — углублённый разбор движка SQLite
description: Поуровневая архитектура core.database.sqlite.native — от VFS до публичного API, с разбором по модулям, потоком данных и инвариантами уровней.
status: partial
status_detail: "Кольцо 5 (domain). Нативные уровни SQLite с L0 по L7 имеют покрытие тестами соответствия в интерпретаторе по модулям l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection}, а также подсистемам alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} и window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; полная многостраничная персистентность пейджера, восстановление с реального диска и междвижковая дифференциальная валидация SQL остаются частичными."
sidebar_position: 2
locale: "ru"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/ru/docs/stdlib/database-sqlite-architecture"
---

# Loom — углублённый разбор движка SQLite {#loom-sqlite-engine-deep-dive}

Эта страница дополняет высокоуровневый обзор в [`core.database`](./database)
поуровневым разбором каждого модуля в
`core/database/sqlite/native/l*`. Используйте её как порядок чтения при
знакомстве с самим движком (в отличие от поверхности каталогов).

Архитектура разделена на восемь уровней, от L0 до L7, с двумя жёсткими
правилами: каждый уровень зависит только от уровней ниже него, и каждый
уровень имеет ровно одну стабильную восходящую границу. Каталоги располагаются
*рядом* с движком — это типизированные спецификации, потребляемые тем уровнем,
который владеет соответствующей функцией, а не часть цепочки вызовов.

Разделение на уровни (приведено здесь, чтобы не требовалось обращаться к
внешним источникам):

| Уровень | Ответственность | Восходящий контракт к следующему уровню |
|---------|-----------------|-----------------------------------------|
| L0 | VFS — открытие файла / pread / pwrite / fsync / блокировка | байтовый страничный ввод-вывод на виртуальном файле |
| L1 | Пейджер — кэш страниц, режим журнала (откат или WAL), CRC | типизированные дескрипторы `PageFrame` с гарантиями контрольной суммы |
| L2 | Кодек записей — varint, колоночное размещение, сродство типов | кодек заголовков `SerialType` + правила аффинности и сортировки |
| L3 | B-дерево — индексные страницы, балансировка, сканирование диапазонов | `Btree` + `BtreeCursor` + вспомогательные функции разметки ячеек/страниц |
| L4 | VDBE — интерпретатор байткода, регистровый файл | поток `Opcode` (`VdbeProgram`) → поток строк |
| L5 | Компилятор — SQL → программа VDBE | `VdbeProgram` из SQL `Text` |
| L6 | Сессия — состояние между операторами, точки сохранения, перехватчики | представление `SqliteNativeConnection` в области видимости сессии |
| L7 | Публичный API — `Database`, `PreparedStatement` | поверхность, к которой привязывается каждый пользователь |

## Общий обзор {#bird-s-eye}

```text
                ┌──────────────────────┐
                │  L7  Публичный API   │  Database, PreparedStatement
                │     (фасад)          │  open_*, query_*, transaction
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L6  Сессия          │  SqliteNativeConnection, SchemaCache,
                │     (сост. соед.)    │  мост к/от курсоров L4
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L5  Фронтенд SQL    │  лексер→парсер→AST→резолвер
                │     (текст→байткод)  │  →планировщик→кодогенератор
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L4  VDBE            │  VdbeProgram, Register,
                │     (байткод-ВМ)     │  таблица курсоров
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L3  B-дерево        │  Cursor, Page, Balance,
                │     (ключ. страницы) │  цепочка переполнения
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L2  Записи          │  Varint, сродство типов,
                │     (кодек строк)    │  сортировка, строгий режим
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L1  Пейджер         │  актор, кэш страниц,
                │     (надёжн. стр.)   │  WAL + журнал отката
                └──────────┬───────────┘
                           ▼
                ┌──────────────────────┐
                │  L0  VFS             │  VfsProtocol, MemDb,
                │     (сырые байты)    │  Posix, Mock, блокировки, shm
                └──────────────────────┘
```

Читайте сверху вниз, чтобы понять «что представляет собой публичная
поверхность», и снизу вверх, чтобы понять «что на самом деле делает INSERT».
Далее в этом документе уровни рассматриваются снизу вверх, потому что именно
в таком порядке композируются гарантии.

## Быстрый старт {#quick-start}

Проверьте в работе VFS уровня L0 в памяти (`memdb_vfs`) вместе с кодированием varint уровня L2 (`varint`) и выводом сродства типов SQLite §3.1 (`affinity`):

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: кодируем 64-битный varint идентификатора rowid и определяем сродство столбцов SQLite.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: записываем закодированный varint в файл VFS в памяти и считываем его обратно.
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

## L0 — виртуальная файловая система {#l0-virtual-filesystem}

**Ответственность.** Скрыть операционную систему за минимальным протоколом
надёжного байтового хранилища. Всё выше L0 взаимодействует только с
`VfsProtocol`. Этот уровень НЕ знает о страницах, транзакциях или SQL —
только о файлах и байтах.

**Модули в `core/database/sqlite/native/l0_vfs/`**

| Файл | Назначение |
|------|------------|
| `vfs_protocol.vr` | Определение протокола `VfsProtocol` (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`), а также битовое поле `OpenFlags`, перечисление `AccessKind`, `VfsError` |
| `file_vfs.vr` | Общая синхронная файловая реализация VFS, лежащая в основе платформенных адаптеров |
| `posix_vfs.vr` | Бэкенд для Linux и macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); реэкспортирует `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` поверх `core.sys.common` и платформенных модулей системных вызовов/`libSystem` |
| `win32_vfs.vr` | Бэкенд для Windows (`@cfg(target_os = "windows")`); реэкспортирует `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Чистая реализация в оперативной памяти для баз `:memory:` и прогонов DST. Выровненное по страницам хранилище чанков; детерминированное |
| `mock_vfs.vr` | Бэкенд с внедрением сбоев (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — используется при детерминированном симуляционном тестировании |
| `locking.vr` | Пятисостоянийный конечный автомат файловых блокировок SQLite (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) и известные байтовые смещения `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Локальные для процесса сегменты WAL-индекса с отображением областей и рекомендательными блокировками |
| `clock.vr` | Поверхности `xCurrentTime` / `xCurrentTimeInt64`; см. каталог `vfs_xcurrenttime_api` |
| `registry.vr` | Реестр именованных VFS (`sqlite3_vfs_register`); разрешает цепочку VFS при открытии |
| `mod.vr` | Публичный реэкспорт |

`ShmSegment.map(index, size, extend)` возвращает изменяемый срез области
размером 32 КиБ. Новая область заполняется нулями. После выхода среза из
области видимости повторное отображение того же индекса показывает байты,
записанные через него. Отсутствующий индекс при `extend=false` возвращает
`NotFound`. Обе реализации сегментов хранят свои области в памяти процесса.
`MappedFileShm` также записывает путь VFS.

**Восходящая граница.** `SqliteFile` (дескриптор открытого файла) и экземпляр
`VfsProtocol`. L1 получает оба при открытии соединения и хранит их на
протяжении всего времени жизни соединения.

**Инварианты.**
- Дескриптор файла никогда не переживает свой экземпляр VFS.
- Переходы блокировок следуют линейной последовательности в `locking.vr`;
  недопустимые скачки (например, `SHARED → EXCLUSIVE` напрямую) возвращают
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` должен выдавать недетерминированные байты для промышленного
  использования; каталог `vfs_xrandomness_api` классифицирует источники по
  качеству, чтобы промышленный `PosixVfs` отклонял mock-энтропию и энтропию
  низкого качества.

**Дымовые проверки во время выполнения.**
- `memdb_open_write_read` — открывает файл в памяти, записывает 128 байт по смещению 0 и смещению 4096, читает оба обратно побайтово и закрывает.

## L1 — пейджер (актор) {#l1-pager-actor}

**Ответственность.** Превратить сырое байтовое хранилище в надёжные,
транзакционные *страницы*. Владеет кэшем страниц, журналом WAL или отката и
циклом контрольных точек (checkpoint). Всё выше L1 видит только страницы —
никогда байты.

**Модули в `core/database/sqlite/native/l1_pager/`**

| Файл | Назначение |
|------|------------|
| `pager.vr` | Публичная поверхность — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | Пейджер работает как супервизируемый актор. Конкурентные читатели разделяют снимок; записи сериализуются через почтовый ящик |
| `page_cache.vr` | LRU-кэш принадлежащих буферов страниц. Метки поколений аннулируют устаревшие записи. Закреплённые страницы и текущие грязные страницы остаются резидентными, пока не смогут быть освобождены. |
| `db_header.vr` | 100-байтовый заголовок файла базы данных SQLite (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` по смещению 68, `user_version` по смещению 60 и т. д.). Смещения закреплены в каталогах `application_id_pragma` и `user_version_pragma` |
| `recovery.vr` | Обнаружение горячего журнала и откат при открытии соединения. См. каталог `hot_journal_detector` |
| `checkpointer.vr` | Цикл контрольных точек в режиме WAL. Работает как соседний актор с обратным давлением по глубине почтового ящика |
| `savepoint.vr` | Учёт SAVEPOINT / RELEASE / ROLLBACK TO внутри пейджера |
| `snapshot.vr` | Реализация sqlite3_snapshot_get / _open; подключается к `snapshot_get_open_api` |
| `wal_index.vr` | Хеш-секции WAL-индекса `.shm` в памяти, дублированные заголовки, метки читателей и ограниченное отслеживание обратного заполнения (backfill) |
| `wal_page_arena.vr` | Арена `PageSlab` с тегами поколений и `PageHandleMap` для буферов страниц WAL |
| `wal_reader.vr` | Поиск кадров WAL, ограниченный снимком, и проверка контрольных сумм |
| `wal_state.vr` | Переходы состояний счётчика кадров, соли и обратного заполнения (backfill) WAL |
| `wal_writer.vr` | Добавление кадров WAL, публикация фиксации в `WalIndex`, сброс с ротацией соли и усечение |
| `wal_pager.vr` | Пейджер на базе WAL, объединяющий буферизацию чтения собственных записей (read-your-writes), замороженные снимки читателей и сброс в базовый пейджер по `CheckpointMode` |
| `wal_actor_bridge.vr` | Мост сообщений `WalPagerActor` (`wal_pager_apply`, `wal_pager_apply_batch`), открывающий `WalPager` по протоколу актора пейджера |
| `dst_wrapped_pager.vr` | Инжектор сбоев по расписанию `DstWrappedPager` (`FaultDiskFull`, терминальный `FaultPowerLoss`) и хук повторного открытия после сбоя |
| `vfs_injection.vr` | Фабрика `VfsInjection` (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) для выбора нижележащей VFS при открытии пейджера |
| `journal/wal.vr` | Контрольная сумма и сетевой/файловый формат WAL. 32-байтовый заголовок файла предшествует кадрам, каждый из которых содержит 24-байтовый заголовок и одну страницу данных. |
| `journal/rollback.vr` | Макет журнала отката — кодируется согласно `journal_header_api` |
| `mod.vr` | Публичный реэкспорт |

Шифры страниц в `native.encryption.cipher` используют 32-байтовый ключ.
AES-256-GCM и ChaCha20-Poly1305 кодируют 12-байтовый nonce, зашифрованные
байты страницы и 16-байтовый тег аутентификации. Расшифровка возвращает
`CeAuthFailure` при неверном ключе или изменённом теге и `CeMalformedPage` для
кадра, слишком короткого для хранения nonce и тега. Шифрование выводит nonce
из номера страницы. Повторная запись той же страницы под тем же ключом
повторно использует этот nonce, поэтому данные конструкторы требуют свежий
ключ для такой перезаписи.

**Доступ к страницам.** `pager_read` возвращает принадлежащий `PageFrame`.
Используйте `page_number()`, `bytes()` и `is_dirty()` для инспекции кадра.
Чтобы заменить страницу, передайте `PageFrame.new(number, data)` в
`pager_write`. Записи попадают в файл базы данных во время `pager_flush` или
`pager_commit`.

**Инварианты.**
- Кадр, возвращённый чтением, владеет образом своей страницы. Последующие
  замены в кэше и контрольные точки сохраняют байты в этом кадре.
- Магическое число WAL выбирает порядок слов little-endian или big-endian для
  двух скользящих 32-битных сумм. Восстановление проверяет первые 24 байта
  заголовка файла, затем первые восемь байт каждого заголовка кадра и
  содержимое его страницы. Повторно открытый писатель возобновляет работу с
  последней проверенной фиксации. [Формат файла WAL SQLite](https://www.sqlite.org/fileformat2.html#walformat)
- Обнаружение горячего журнала выполняется перед первым чтением при каждом
  открытии.

**Каталоги, закрепляющие поведение.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — кодек записей {#l2-record-codec}

**Ответственность.** Кодировать и декодировать формат строковых записей SQLite.
Читает последовательность байтов и выдаёт список типизированных регистровых
значений; записывает их обратно.

**Модули в `core/database/sqlite/native/l2_record/`**

| Файл | Назначение |
|------|------------|
| `record.vr` | Парсер/конструктор заголовка записи; коды типов с префиксом varint, за которыми следуют сырые байты полезной нагрузки |
| `varint.vr` | Кодек varint SQLite (1..9 байт; старший бит продолжения). Протестирован на обратимость по векторам C-SQLite в `varint_roundtrip.vr` |
| `affinity.vr` | Классификатор сродства типов (TEXT / NUMERIC / INTEGER / REAL / BLOB); зеркалирует каталог `affinity_matrix_api` |
| `type_coercion.vr` | Неявное преобразование на основе сродства (TEXT→NUMERIC для арифметики; INTEGER→TEXT для конкатенации); 7-позиционный классификатор |
| `collation.vr` | Структура-запись `Collation` (`CollationKind`, `UserCollationFn`, `CollationRegistry`); поставляется с BINARY, NOCASE, RTRIM в дереве исходников |
| `strict.vr` | Принудительная проверка типов столбцов таблиц STRICT; отклоняет значения, не соответствующие объявленному типу |
| `mod.vr` | Публичный реэкспорт |

**Восходящая граница.** `SerialType`, `RecordError`, `encode_record_header`
и `decode_record_header` (а также классификаторы varint, аффинности, сортировки
и строгих типов) — L3 и L4 хранят и декодируют полезную нагрузку записей
внутри ячеек B-дерева.

**Инварианты.**
- Обратимость: `decode_record_header(encode_record_header(ts))` восстанавливает `ts`
  для каждого допустимого `List<SerialType>` (покрыто набором property-тестов
  записей L2).
- Varint никогда не порождает кодировку длиннее 9 байт и никогда не короче
  канонического минимума.
- Строгий режим (strict-mode) отклоняет значение тогда и только тогда, когда
  приведение по сродству изменило бы его.

**Каталоги, закрепляющие поведение.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-дерево {#l3-b-tree}

**Ответственность.** Организовать страницы в упорядоченные структуры с
ключами. Владеет курсорами, которые сканируют вперёд / назад / выполняют поиск
по ключу, а также алгоритмом балансировки, который расщепляет и объединяет
страницы при вставке и удалении.

Избранные модули в `core/database/sqlite/native/l3_btree/`

| Файл | Назначение |
|------|------------|
| `comparator.vr` | Сравнивает знаковые 64-битные rowid и находит ключ или позицию его вставки на одной странице |
| `btree.vr` | Публичная необобщённая поверхность `Btree` — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Высокоуровневые операции `btree_seek`, `btree_insert_at_cursor` и `btree_delete_at_cursor` над материализованными страницами `PageStore` |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (мост чтения/записи строк `op_insert`/`op_delete`/`op_column`/`op_rowid` находится в `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Спуск от корня к листу, двоичный поиск ячеек и прямая/обратная навигация по дереву страниц |
| `page_layout.vr` | Формат страниц с 4 видами ячеек: leaf-table (0x0D), interior-table (0x05), leaf-index (0x0A), interior-index (0x02) |
| `balance.vr` | Балансировщик с 3 стратегиями (Quick / Deeper / Nonroot) согласно `btree_balance_strategy` |
| `overflow.vr` | Цепочка переполнения полезной нагрузки ячейки. Пороги min/max-local соответствуют формуле спецификации |
| `record_compare.vr` | Компаратор записей Binary, NOCASE, RTRIM и DESC в соответствии с порядком классов хранения SQLite |
| `integrity.vr` | Структурные проверки страницы B-дерева и отдельная проверка цепочки списка свободных страниц |
| `mod.vr` | Публичный реэкспорт |

`check_page(page_no, page_bytes, page_start)` сообщает номер страницы при
усечённом заголовке или массиве указателей, недопустимом смещении в заголовке
или указателе ячейки за пределами объявленной области содержимого. Неизвестный
тип страницы сохраняет свой сырой байт. Массив указателей упорядочен по
ключам, поэтому его физические смещения могут возрастать или убывать.
`check_tree` проверяет переданную корневую страницу. `check_freelist`
проходит по магистральной цепочке списка свободных страниц и сравнивает её
длину с объявленным значением.

**Восходящая граница.** `BtreeCursor` — позиция с состоянием внутри B-дерева;
непрозрачна для VDBE, за исключением вспомогательных функций курсора и моста L4.

`binary_search_cells` принимает количество ячеек отсортированной страницы,
целевой ключ и обратный вызов, читающий ключ ячейки по индексу. При
совпадении возвращается этот индекс с `Equal`. При промахе возвращается
первая большая ячейка с `Greater`, либо количество ячеек с `Less`, если курсор
должен располагаться за концом. Пустая страница возвращает нулевой индекс с
`Less`.

`materialize_page(bytes, db_header_offset, budget)` читает ячейки на одной
странице B-дерева. Сформируйте `budget` с помощью
`compute_local_payload_budget(page_size, reserved)`, используя значения из
заголовка базы данных. Используйте смещение 100 для первой страницы и 0 для
остальных страниц. Кодек проверяет переданную геометрию и сохраняет
зарезервированные байты в конце каждой физической страницы.

`op_column` читает выбранную табличную или индексную запись через хранилище
страниц курсора. Она переходит по страницам переполнения, учитывает
зарезервированные байты в конце страницы и декодирует текст в кодировке UTF-8,
UTF-16LE или UTF-16BE из заголовка базы данных. Сохранённый SQL `NULL`
остаётся null в каждом столбце. Используйте `op_rowid` для чтения знакового
идентификатора строки табличной ячейки. Отсутствующие страницы, некорректные
записи и недопустимые позиции курсора возвращают ошибки курсора.

`serialize_page` переупаковывает материализованную страницу с её исходным
размером страницы. Для ячейки с полезной нагрузкой переполнения
материализованная ячейка содержит байты, хранящиеся на этой странице, и
четырёхбайтовый указатель на первую страницу переполнения. Чтение остальной
части записи требует прохода по цепочке переполнения. Выбор длины локальной
полезной нагрузки зависит как от типа страницы B-дерева, так и от полезного
размера страницы.
[Формат страниц B-дерева SQLite](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Корень остаётся на своём прежнем номере страницы при изменении высоты.
`apply_balance_decision` переносит содержимое B-дерева в выделенный дочерний
узел при росте. Передайте буфер целевой страницы, если база данных использует
зарезервированное пространство. При сжатии операция следует за единственным
дочерним узлом корня. Если его содержимое помещается в корень, результат
содержит заменяющий корень и номер дочерней страницы для вывода из обращения.
Если не помещается, результат не содержит изменений страниц. Возвращённые
записи и выводы из обращения должны применяться вместе в транзакции пейджера.
Заголовок базы данных на первой странице и существующие завершающие области
страниц (trailers) остаются на своих физических местах. Расширение VFS,
поддерживающее контрольные суммы или аутентифицированные завершающие области,
отвечает за любые изменения, которых требуют эти области.

Курсорные операции VDBE `op_insert` и `op_delete` записывают закодированные
ячейки материализованного листа. Вставки требуют полной ячейки в постраничном
формате SQLite. Перед заменой страницы модуль записи проверяет её геометрию,
позицию курсора и место для результата. Первая страница сохраняет свой
заголовок базы данных, а каждая страница сохраняет свою зарезервированную
завершающую область. Операция, требующая расщепления, соседней страницы,
обновления разделителя у родителя или изменения цепочки переполнения,
возвращает ошибку и оставляет сохранённую страницу нетронутой.

Конструкция B-дерева обладает следующими инвариантами.
- Глубина B-дерева никогда не превышает `log_minfanout(table_size)`.
- После `balance()` все листовые страницы заполнены не менее чем на
  min-local или являются корнем.
- Цепочки переполнения ацикличны (проверяется в `l3_btree/overflow.vr`).
- Упорядочение ячеек тотально: `key(cell[i]) < key(cell[i+1])` согласно
  правилам сортировки (collation) страницы.

**Каталоги, закрепляющие поведение.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Ответственность.** Выполнять программы байткода, которые порождает L5. Это
регистровая виртуальная машина в форме SSA; её набор инструкций определён в
`core/database/sqlite/native/l4_vdbe/opcode.vr`.

**Модули в `core/database/sqlite/native/l4_vdbe/`**

| Файл | Назначение |
|------|------------|
| `program.vr` | Скомпилированный контейнер `VdbeProgram` — массив опкодов, пул констант, карта параметров, дескрипторы курсоров |
| `opcode.vr` | Перечисление `Opcode`. Каждый вариант несёт свой регистр операнда/цель перехода встроенно |
| `register.vr` | Тип значения `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | Таблица курсоров для каждого оператора — N слотов, индексируемых через `cur_idx`; связывается с курсорами L3 через `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Страничные операции курсора VDBE (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) поверх L3 `PageStore` |
| `cursor_btree_dispatch.vr` | Двухбэкендный диспетчер курсоров (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`), направляющий `CskBtree` в `PageStore`, а `CskEphemeral` — в хранилище строк |
| `interpreter.vr` | Пошаговый цикл выборки-декодирования-выполнения. `step(&mut VdbeState) → StepResult` возвращает `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Оптимизация окна (peephole) на уровне байткода; на сегодня неактивна |
| `mod.vr` | Публичный реэкспорт |

`ABS` сохраняет класс хранения целочисленных и вещественных аргументов. Для
текста и BLOB она читает десятичный префикс и возвращает вещественное число.
Аргумент без числового префикса даёт `0.0`. SQL NULL даёт NULL. Модуль
`-9223372036854775808` превышает диапазон знаковых целых, поэтому оператор
сообщает `integer overflow`.

Скалярные формы `min` и `max` возвращают NULL, если любой из аргументов равен
NULL. Они сравнивают числа, текст и BLOB в порядке классов хранения SQLite.
Сравнения целых и вещественных чисел сохраняют все 64 бита целого числа.
Когда значения сравниваются как равные, `min` берёт последний аргумент, а
`max` берёт первый. Например, `min(7, 7.0)` возвращает вещественное число, а
`max(7, 7.0)` возвращает целое.

Скалярные функции в `builtins.string_fns` сохраняют весь знаковый 64-битный
диапазон. Для целочисленного регистра, содержащего `-9223372036854775808`,
`sql_quote` возвращает десятичный текст, а `length` возвращает 20, включая
знак минуса. В `builtins.datetime_fns` функция `date_fn` выводит год перед
нулевым годом как `-0001`. Формат `%Y` в `strftime` учитывает знак в пределах
своей четырёхсимвольной ширины и выводит этот год как `-001`. И `%s`, и
`unixepoch` дают `-1` для `1969-12-31 23:59:59.750`.

Отдельный модуль `ssa.builder` строит граф потока управления из типизированных
инструкций. Идентификатор значения 0 зарезервирован, а первое свежее значение
имеет ID 1. Значение предоставляет свой ID и объявленный вид через `id()` и
`kind()`. `SsaProgram.value_count()` даёт следующий идентификатор значения.
Блок принимает фи-инструкции (phi) на входе, обычные инструкции в теле и один
терминатор, поэтому пустой блок вносит одну инструкцию в
`total_instr_count()`.

`Cfg.try_get_mut(id)` возвращает `None` для блока вне графа. `get(&id)` и
`get_mut(&id)` требуют существующий блок. Финализация конструктора проверяет
каждого преемника и вычисляет списки предшественников. Читайте их через
`prog.graph().get(&id).predecessor_count()` и `predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` читает текущие терминаторы и
следует по рёбрам преемников от входа. Достижимый блок доминирует сам над
собой. `immediate_dominator(&id)` возвращает `None` для входа, недостижимого
блока или неизвестного ID. Блок попадает в `frontier_of(&id)`, когда `id`
доминирует над одним из его достижимых предшественников и строго не
доминирует над самим блоком. Обратное ребро может поместить заголовок цикла в
его собственный фронт доминирования. Недостижимые блоки и неизвестные ID имеют
пустой фронт и не доминируют ни над какими блоками.

Отдельный SSA-оптимизатор, `ssa.optimizer.optimize_ssa(&mut prog)`, повторяет
удаление мёртвого кода и протягивание переходов (jump threading), пока оба
прохода не сообщат о нуле правок. Значения, используемые строками результатов,
обратными вызовами, условиями ветвления и адресами возврата, сохраняют свои
транзитивные определения живыми, включая переносимые через цикл входы phi.

Протягивание переходов сворачивает целочисленное условие к ложной ветви при
нуле и к истинной ветви при любом другом значении. Условие null выбирает
ложную ветвь. Удаление ребра также удаляет его вход из каждой фи-инструкции в
целевом блоке. Когда обе ветви ведут к одному и тому же блоку, общий вход
сохраняется. Протягивание пустой цепочки переходов сохраняет предшественника,
который поставляет каждое значение phi.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` назначает регистры определениям
SSA и порождает явные цели для обеих ветвей перехода. Входы phi копируются
вместе при срабатывании входящего ребра, включая обратные рёбра, которые
обменивают два значения. Неопределённый операнд или отсутствующий вход phi
прерывают понижение. Конвертер также отклоняет инструкции, которые он не
может выполнить, включая боковые выходы курсора, агрегатные операции и возвраты
из подпрограмм.

**Восходящая граница.** `VdbeState` (счётчик программы + регистровый файл +
таблица курсоров) и драйвер `step()`. L6 вызывает `step()` и получает
`Row(reg_start, n_cols)` для каждой результирующей строки.

**Форма StepResult** (зеркалируется в каталоге `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // Достигнут OP_Halt(0)
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // граница сопрограммы; вызывающий код входит повторно
    | ExecError(code: Int, msg: Text);
```

**Инварианты.**
- Интерпретатор никогда не паникует на некорректной программе — недопустимые
  ссылки на регистры / выходящие за пределы переходы возвращают `ExecError`.
- Завершение с ошибкой (halt-with-error) всегда откатывает активную транзакцию
  (инвариант живёт в протоколе актора L1).

**Каталоги, закрепляющие поведение.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — фронтенд SQL {#l5-sql-frontend}

**Ответственность.** Превратить текст SQL в программу VDBE. Классический
шестипроходный конвейер: **лексер → парсер → AST → резолвер → планировщик →
кодогенератор**.

**Модули в `core/database/sqlite/native/l5_sql/`**

| Файл | Назначение |
|------|------------|
| `lexer.vr` | Рукописный DFA-токенизатор; порождает `Token` со span; распознаёт ключевые слова, идентификаторы, числовые литералы, строки в одинарных кавычках, идентификаторы в двойных кавычках, скобки, параметры (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | Полное AST: `SqlStatement` (23 варианта: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / и т. д.), `Expr` (19 вариантов), `JoinClause` |
| `parser/stmt.vr` | Диспетчеризация операторов верхнего уровня |
| `parser/ddl.vr` | CREATE / DROP / ALTER (таблица, индекс, представление, триггер) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, составные запросы) |
| `parser/expr.vr` | Парсер Пратта для выражений; таблица приоритетов зеркалирует `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Курсор токенов с опережающим просмотром |
| `resolver.vr` | Разрешение имён: ссылки на столбцы, псевдонимы таблиц, поиск по схеме; порождает полностью разрешённое AST со сродством и типами столбцов |
| `planner.vr` | Стоимостный планировщик. Выбирает индекс или сканирование, порядок соединений, стратегию материализации. Зеркалирует каталоги `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Чистый анализатор преобразования предикатов в `AccessPlan` (`plan_access`, `full_scan_plan`, `RangeOp`), выбирающий поиск по rowid, поиск по индексу, диапазонное сканирование, покрывающее сканирование или полное сканирование с повторно объединёнными остаточными предикатами |
| `plan_passes.vr` | Встроенные переписывания `PlanNode` (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) и исполнитель конвейера до неподвижной точки |
| `cost_annotated.vr` | Обёртки планов с аннотациями стоимости, прикрепляющие оценки селективности и числа строк к деревьям `PlanNode` |
| `codegen.vr` | Генератор кода. Обходит разрешённое AST и порождает опкоды с перемещаемыми целями переходов |
| `compile.vr` | Драйвер конвейера верхнего уровня — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Публичный реэкспорт |

`run_plan_passes(plan, standard_pipeline(), max_iter)` запускает четыре
встроенных переписывания на принадлежащем `PlanNode`. Она возвращает итоговый
план и `PlanPassReport`. Отчёт подсчитывает завершённые прогоны
(`iterations`), отдельные вызовы проходов (`passes_run`) и зафиксированные
правки (`total_edits`). Прогон с нулём правок завершает выполнение. Предел по
умолчанию равен восьми прогонам, если `max_iter` равен нулю или отрицателен.
Например, два смежных узла `DISTINCT` с одинаковой шириной строки становятся
одним. `LIMIT` над `DISTINCT` остаётся над ним, сохраняя то, какие строки
проходят отбор до применения ограничения.

`standard_pipeline()` возвращает `List<PlanPass>`. Варианты `PlanPass`
именуют каждое встроенное переписывание, а `PlanPass.Custom` принимает
синхронную функцию `PlanPassFn`. Две стандартные реализации `PlanPassSequence`
принимают `List<PlanPass>` или `List<PlanPassFn>`. Каждый проход поглощает
текущий `PlanNode` и возвращает следующий план со счётчиком своих правок.

Для списка функций задайте обратному вызову тип `PlanPassFn` до построения
списка. Этот проход сообщает семь правок при каждом вызове, поэтому предел в
два прогона даёт четырнадцать зафиксированных правок.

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

При сопоставлении `Expr.ELit(SqlLiteral.LInt(value))` через разделяемую ссылку
`value` ссылается на целочисленную полезную нагрузку. Используйте `*value`,
чтобы прочитать её. Например, план со строками `3` и `8` сохраняет `8` во
второй строке после устранения избыточного `DISTINCT`. На нативной macOS
использование ссылки напрямую в арифметике вроде `value + 0` может дать
неверный результат.

API `planner_cost` принимает наблюдения для отдельных столбцов. Создайте
`TableStats` с помощью `table_stats_default(table_name, row_count)`, затем
вызовите `record_column_distribution(column_name, distinct, null_rows)`. Оба
счётчика должны быть неотрицательными. Количество NULL может достигать
количества строк таблицы, а количество различных значений может достигать
количества не-NULL строк. Недопустимые счётчики возвращают `false` и
сохраняют предыдущие измерения. Оценки равенства используют величину,
обратную положительному количеству различных значений. Отсутствующий или
нулевой счётчик различных значений использует оценку по умолчанию 0.1.
Соседние модули в `planner_cost` предоставляют оценщики стоимости `AccessMethod`
(`cost`: полное сканирование, поиск по rowid, поиск по индексу, диапазонное
сканирование индекса, покрывающий индекс), комбинаторы селективности предикатов
(`selectivity`: `estimate`, `and_select`, `or_select`, `not_select`,
`estimate_conjunction`), жадный планировщик и планировщик динамического
программирования для малых N при выборе порядка соединений (`join_order`:
`greedy`, `dp_choose`), а также структурированные деревья планов запросов
(`explain`: `ExplainBuilder`). Компилятор SQL в настоящее время создаёт пустой
каталог статистики для каждой компиляции.

Для отсортированных выборок STAT4 `Stat4Histogram.estimate_lt(key)` возвращает
записанное количество строк строго ниже точного ключа выборки. Между двумя
выборками используется количество строк на уровне более ранней выборки или
ниже неё. `estimate_range(lo, hi)` включает нижнюю границу и исключает верхнюю.

В таблице с rowid равенство по незатенённому `rowid`, `_rowid_` или `oid`
может использовать поиск по rowid. Единственный столбец `INTEGER PRIMARY KEY`
также является псевдонимом rowid. SQLite сопоставляет эти идентификаторы без
учёта регистра ASCII. Когда индекс обеспечивает часть условия `WHERE`,
планировщик доступа сохраняет оставшиеся SQL-выражения в исходном порядке,
включая их операторы, квалифицированные имена столбцов и подзапросы.

**Восходящая граница.** `VdbeProgram` (полная программа VDBE) и `CompileError`
(структурированная диагностика).

**Каталоги, закрепляющие поведение.** `numeric_literal_parser_api`,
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

### Дескрипторы ограничений {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` определяет записи схемы для
CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY и вычисляемых столбцов. Их
поля публичны. Используйте `constraint_set_new()`, чтобы начать с пустых
списков ограничений и отсутствующего первичного ключа. Дескриптор CHECK,
NOT NULL, UNIQUE или PRIMARY KEY, созданный своим конструктором, начинается с
`OcAbort`. Установите его поле `on_conflict`, чтобы выбрать другую политику.

Модуль `constraints.conflict` разбирает пять имён политик в ASCII без учёта
регистра. Неизвестное имя даёт `Maybe.None`. `decision_for` отображает ABORT
и FAIL в ошибку оператора, IGNORE — в пропущенную строку, REPLACE — в замену,
а ROLLBACK — в откат транзакции.
Соседний модуль `constraints.enforce` предоставляет `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` и
`enforce_foreign_key`, возвращая `Maybe.None` при выполнении условия или
`Maybe.Some(ViolationDecision)`, направленное через политику `OnConflict`
дескриптора (и `OcAbort` для внешних ключей).

### Операции ALTER TABLE {#alter-table-operations}

`core.database.sqlite.native.alter` отделяет валидацию схемы от выполнения.
Соберите снимок валидации с помощью `validator.snapshot_new()`,
`column_shape` и `table_shape`. Отметьте непустую таблицу через
`mark_non_empty()`, чтобы валидация могла отклонить добавленный столбец
`NOT NULL` без значения по умолчанию.

Передайте операцию из `op` в `engine.engine_new`. На каждом `step` передавайте
снимок и исполнитель SQL. Движок экранирует имена таблиц и столбцов
кавычками, удваивая встроенные кавычки. Его исполнитель возвращает
`Maybe.None` при успехе или `Maybe.Some(message)` при сбое. Успешное
выполнение даёт дельту схемы. Сбой валидации пропускает выполнение, а
терминальный движок игнорирует дальнейшие шаги. Исполнитель определяет, какие
операторы SQL принимает база данных.

Для отчёта о влиянии передайте дельту и список значений
`delta.dependent_object` в `delta.report_for`. Отчёт раскрывает количество
затронутых объектов и записывает подсказки по переписыванию с помощью
`add_hint` и `rewrite_hint_count`.

### Диапазонные запросы R-дерева {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` предоставляет автономный
пространственный индекс в памяти. Создайте дерево с помощью
`tree.rtree_new(dimensions)` для размерности от одной до пяти. Вставьте
идентификатор строки с ограничивающим параллелепипедом (box) той же
размерности. Вставка с несовпадающей размерностью или пустым box завершается
неудачей до изменения дерева.

`search(&box)` возвращает идентификаторы строк, чьи box пересекаются с
пробным, включая box, касающиеся его границы. Индекс поддерживает
ограничивающий box каждого дочернего узла при расщеплении узлов или удалении
строк. Запрос, построенный из предикатов координат, даёт кандидатов.
Например, строка, которая должна начинаться не выше 1 и заканчиваться не ниже
10, обязана содержать 1. Проба в точке 1 находит кандидатов, и вызывающий код
проверяет обе конечные точки перед принятием строки. Несовместимые границы на
одной и той же конечной точке дают пустой результат.

### Виртуальная таблица инвертированного индекса FTS5 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` реализует стек полнотекстового поиска
на базе виртуальной таблицы в семи модулях:

- **`tokenizer`** — протокол `Fts5VtabTokenizer` и четыре встроенных
  токенизатора: `simple_tokenizer` (разбиение по знакам пунктуации ASCII +
  приведение к одному регистру), `porter_tokenizer` (стемминг суффиксов),
  `unicode61_tokenizer` (поддержка UTF-8 с опциональным удалением диакритики)
  и `trigram_tokenizer` (перекрывающиеся триграммы для поиска подстрок).
- **`segment`, `index` и `merger`** — неизменяемые отсортированные сегменты
  `(term → posting_list)` (`segment_from_tokens`, `segment_lookup`,
  `segment_merge`), организованные по уровням внутри `Fts5Index`
  (`add_document`, межсегментный `lookup`), где `compact_step` и
  `compact_to_fixpoint` переводят заполненные уровни выше для ограничения
  разветвления поиска.
- **`query`, `dml` и `functions`** — парсер рекурсивного спуска и исполнитель
  `MATCH` (`term`, фразы в кавычках, `AND`, `OR`, `NOT`, `NEAR(N)`) с оценкой
  релевантности BM25 (`rank_bm25`, `bm25_for_row`), фрагментами `highlight` /
  `snippet` и очисткой `TombstoneSet` через `delete_row` и `optimize`.

## L6 — сессия {#l6-session}

**Ответственность.** Состояние на одно соединение — открытый файл VFS,
дескриптор пейджера, кэш схемы, состояние транзакции, кэш подготовленных
операторов.

**Избранные файлы в `core/database/sqlite/native/l6_session/`**

| Файл | Назначение |
|------|------------|
| `connection.vr` | Агрегат `SqliteNativeConnection`: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + набор pragma на соединение |
| `statement.vr` | `PreparedStatement` владеет скомпилированной программой, состоянием выполнения и привязками параметров |
| `statement_lifecycle.vr` | Привязка значений, пошаговый проход по строкам, инспекция их столбцов, сброс или финализация оператора |
| `sql_value.vr` | Первоклассные значения классов хранения `SqlValue`, теги `ColumnType`, приведения типов SQLite и вспомогательные функции UTF-16 |
| `sqlite_schema_parser.vr` | Декодирует пятистолбцовые строки `sqlite_schema` в записи каталога `TableMeta` и `IndexMeta` |
| `statement_cache.vr` | Ограниченный LRU-кэш подготовленных операторов с ключом по тексту SQL и инвалидацией по поколению `SchemaCache` |
| `schema_cache.vr` | Каталог таблиц / индексов / триггеров / представлений в памяти; перестраивается при DDL; снимок на транзакцию |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — синхронизация позиций курсоров между транзакциями с несколькими операторами |
| `mod.vr` | Публичный реэкспорт |

Каждое соединение владеет своими обратными вызовами транзакций и строк.
Перехватчик фиксации (commit hook) может вернуть `CdAbort(reason)`. Соединение
откатывает транзакцию, однократно вызывает свой перехватчик отката (rollback
hook) и возвращает вызывающему коду `IoFailure(reason)`. Соединение с пустым
слотом фиксации продолжает фиксацию.

`UpdateHook.on_update(op, db, table, rowid)` принимает владение именами базы
данных и таблицы. Мост L6 доставляет записанные изменения, когда завершённый
оператор публикует свои строки. Непрозрачная регистрация в
`hooks_api.engine.HooksEngine` хранит числовой дескриптор пользовательских
данных. `install` возвращает предыдущий дескриптор для этого вида события.
Диспетчер принимает реестр `HookCallbacks`, содержащий исполняемые объекты
обратных вызовов.

Каждое соединение имеет регистрозависимый реестр для данных расширений.
Используйте `connection.registry_mut().client_data_mut()`, чтобы
зарегистрировать именованный дескриптор `Int64` через
`sqlite3_set_clientdata(name, handle, destructor)`. Деструктор является
необязательной функцией `fn(Int64)`. Замена дескриптора, очистка его имени или
удаление соединения однократно вызывают этот деструктор с освобождённым
дескриптором. Передача нуля очищает имя. `sqlite3_get_clientdata` возвращает
ноль для отсутствующего имени. Новые регистрации сообщают вызывающему коду
об ошибках выделения памяти.

`load_schema_from_rows` загружает записи таблиц и представлений из
пятистолбцовых строк `sqlite_schema`. Она разбирает сохранённый оператор
CREATE, проверяет имя и вид объекта и требует положительный номер корневой
страницы для таблицы и ноль для представления. Таблицы сохраняют свои
разобранные столбцы, первичные ключи и DDL под переданным именем схемы.
Некорректный оператор или несогласованная запись каталога увеличивают
счётчик ошибок разбора в отчёте.

Позиционные привязки начинаются с единицы. `step_one` возвращает `SoRowReady`,
когда доступна строка. Прочитайте её столбцы (с нумерацией с нуля) до
следующего шага. `column_value` возвращает нулевой регистр вне этого окна или
при недопустимом индексе. Имена столбцов и объявленные типы доступны до
начала пошагового выполнения. Недопустимые индексы метаданных возвращают
пустой текст.

`reset(&mut stmt, false)` перематывает выполнение и сохраняет привязанные
значения. `reset(&mut stmt, true)` сбрасывает их в SQL NULL. `finalize`
освобождает состояние выполнения и привязки. Дальнейшие операции привязки,
сброса и финализации возвращают `LeAlreadyFinalized`, а `step_one` возвращает
`SoErrored`.

`next_stmt.StmtList` отслеживает живые дескрипторы операторов в порядке
регистрации. Ноль зарезервирован. `sqlite3_next_stmt(&list, 0)` возвращает
первый дескриптор, а передача последнего дескриптора или неизвестного
дескриптора возвращает ноль. Финализация одного дескриптора сохраняет порядок
остальных. `walk_all` посещает каждый живой дескриптор один раз.

`iter.collect_all` передаёт дескриптор оператора обратному вызову строки и
возвращает счётчики через `rows_yielded()`, `steps_taken()` и `busy_count()`.
Исход «занято» (busy) завершает эту попытку сбора. Пошаговое выполнение
терминального `StmtCursor` возвращает `RawMisuse` без повторного вызова хоста.

`ViewStore.lookup` возвращает принадлежащее определение представления.
Редактирование его псевдонимов оставляет сохранённое определение
нетронутым. `if_not_exists` сохраняет первое определение при дублировании, а
`names()` перечисляет представления в порядке вставки.
`BuildManifest.has_feature` проверяет точное имя возможности, записанное в
манифесте. `core.database.sqlite.native.distribution.features.feature_lookup` принимает варианты в разном регистре ASCII.

Модуль `limits` предоставляет трекер квот для вызывающих, сообщающих об
использовании. Передайте измерение, потолок и политику в `policy_config`,
затем зарегистрируйте конфигурацию в `LimitTracker.configure`. Значение,
равное потолку, разрешено. Выше потолка разрешающая политика записывает и
разрешает каждое нарушение, строгая политика отклоняет его, а политика мягкого
предупреждения предупреждает один раз перед отклонением дальнейших нарушений в
этом измерении. Повторная настройка сохраняет текущее значение и счётчик
нарушений. `reset_running_values` очищает текущие итоги использования.
`rearm_soft_warn` очищает счётчики нарушений для измерений с мягким
предупреждением. Обе операции сохраняют журнал нарушений.

Каталог `attach_detach_api` отслеживает вспомогательные схемы в памяти.
Передайте принадлежащую директиву в `AttachEngine.attach`. Поиск с помощью
`get` и удаление с помощью `detach` используют одинаковое регистронезависимое
сравнение ASCII. Успешный поиск заимствует исходный псевдоним, имя файла и
флаг URI. Имена `main` и `temp` зарезервированы. Отклонённые операции сохраняют
каталог и его счётчики.

Модуль `hash_api.table` сопоставляет имена идентификаторов с дескрипторами
`Int64`. Он приводит буквы ASCII A–Z к одному регистру перед каждой операцией
с отображением и сохраняет все остальные символы. `find_value` и `remove`
возвращают `Maybe<Int64>`, поэтому сохранённый ноль отличим от отсутствующего
ключа. Замена дескриптора оставляет счётчик вставок неизменным. Успешное
удаление увеличивает счётчик удалений на единицу.

**Режим транзакции.** `TxState` отслеживает `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
Переходы соответствуют классической семантике SQLite:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (резервирует блокировку записи)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (захватывает эксклюзивную блокировку)
Deferred    ──первая запись──▶ Immediate
Immediate   ──изменение схемы▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Каталоги, закрепляющие поведение.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — публичный API {#l7-public-api}

**Ответственность.** Тонкий фасад, который видит приложение. Отображает
ошибки L6 в пользовательский `DbError`, удерживает шлюзы возможностей
(`CmRead` / `CmWrite` / `CmAdmin`) и предоставляет удобные сокращения
`execute` / `query_first_row` / `query_all` поверх цикла
подготовки-шага-финализации (prepare-step-finalize).

**Файлы.** `core/database/sqlite/native/l7_api/`.

| Файл | Назначение |
|------|------------|
| `database.vr` | Агрегат `Database`; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; высокоуровневая поверхность |
| `transaction.vr` | Аффинный дескриптор `SqliteTransaction` и `TxKind`. Операция с областью видимости `Database.with_transaction` и её сессия находятся в `database.vr`. |
| `backup.vr` | Онлайн-резервное копирование — аффинный `BackupSession`, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook` и `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | Типизированные `pragma_get` / `pragma_set` над `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; типизированные обёртки `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | Инкрементальный ввод-вывод BLOB — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, конструкторы в памяти и на основе файла, а также сужение возможностей |
| `hook_registry.vr` | Независимый реестр обратных вызовов с несколькими подписчиками на событие |
| `capability.vr` | `ReadCap`, `WriteCap` и `AdminCap` |
| `mod.vr` | Публичный реэкспорт |

`hook_handle_registry_new()` создаёт независимый реестр. Каждая регистрация
возвращает дескриптор, привязанный к этому реестру. `is_live` и `unregister`
отклоняют дескрипторы из другого реестра, даже если оба выдали один и тот же
номер слота для одного и того же события. Удаление подписчика оставляет
остальные дескрипторы действительными. Обратные вызовы фиксации выполняются
в порядке регистрации, и любое вето отменяет общее решение.

`open_memory_readonly()`, `open_memory_readwrite()` и `open_memory_admin()`
возвращают типизированные соединения с правами чтения, записи и
администрирования соответственно. Файловые эквиваленты — это
`open_typed_readonly(path)`, `open_typed_readwrite(path)` и
`open_typed_admin(path)` в `l7_api`. Администратор может вызвать
`demote_to_write()` или `demote_to_read()`. Писатель может вызвать
`demote_to_read()`. Каждый вызов поглощает соединение и сохраняет его сессию
с более узким режимом. Разделяемое заимствование `as_untyped()` открывает тот
же режим для `ensure_writable()` и `ensure_admin()`. Соединение для чтения
возвращает `NotWritable` и `NotAdmin` из этих проверок. Соединение для записи
проходит проверку записи и возвращает `NotAdmin` из административной проверки.

**Восходящая граница.** `Database`, `PreparedStatement`, `SqliteTransaction` (реэкспортируется как `Transaction` модулем `core.database.sqlite`),
`BackupSession`, `PragmaValue` и `SqliteApiDbError`; восемь протоколов перехватчиков
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) находятся в
`core.database.sqlite.native.ext.hooks`.

Каталог `open_v2.target.parse_target(filename, uri_enabled)` классифицирует
пустое имя как временное, а точное имя `:memory:` — как базу в памяти. При
включённой обработке URI строчный префикс `file:` выбирает URI. Возвращаемая
цель сохраняет свой исходный текст UTF-8, включая экранирование и параметры
запроса. `filename_api.filename.new_handle(path)` формирует стандартные
сопутствующие имена файлов (sidecar). Методы доступа `sqlite3_filename_*` в
`filename_api.engine` возвращают принадлежащий текст, который остаётся
пригодным для использования после выхода дескриптора из области видимости.
[Имена файлов URI SQLite](https://www.sqlite.org/uri.html) · [Цели открытия](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` распознаёт три режима доступа
SQLite: `SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE` и
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Другие комбинации этих трёх
битов возвращают `AmInvalid`. `open_v2.flags.is_valid` также отклоняет
взаимоисключающие параметры мьютекса или кэша. `OpenResult.OrOpened` открывает
поля `handle` и `target`. `OpenResult.OrFailed` открывает расширенный код
`code` и причину `reason`. `result_extended_code` возвращает ноль при успехе и
числовой расширенный код при сбое. [Флаги открытия SQLite](https://www.sqlite.org/c3ref/open.html)

Методы доступа `filename_api.engine.sqlite3_uri_boolean` и `sqlite3_uri_int64`
возвращают значение по умолчанию вызывающего кода для отсутствующего ключа.
Целочисленный метод доступа принимает знаковые десятичные значения вплоть до
обоих пределов `Int64` и шестнадцатеричные слова, такие как
`0xffffffffffffffff` (−1). Недопустимые и переполняющиеся значения возвращают
значение по умолчанию. Булев метод доступа распознаёт `yes`, `true`, `on`,
`no`, `false` и `off` независимо от регистра ASCII. Когда текст начинается с
цифры, каталог следует целевой совместимости с SQLite 3.45.0 и проверяет
младший байт неотрицательного целочисленного префикса, умещающегося в `Int32`.
Переполняющийся числовой префикс даёт false. Например, `22tail` истинно, а
`256` ложно. Отдельный `uri_param_decode_api.decoder` использует те же
преобразования.
[Значения параметров URI SQLite](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` сопоставляет имена схем с
непрозрачными адресами файлов, переданными вызывающим кодом. Повторная
регистрация сохраняет исходный адрес. Поиск возвращает принадлежащий
дескриптор, чей `file_ptr()` равен нулю для неизвестной схемы или
зарегистрированного нулевого адреса. Удаление регистрации оставляет ранее
возвращённые значения дескрипторов нетронутыми. VFS управляет временем жизни
лежащего в основе файлового объекта. [Реестр файловых объектов](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

Каталог `schema_version_api.engine.VersionEngine` моделирует cookie схемы,
версию пользователя (user version) и идентификатор приложения (application ID)
как знаковые 32-битные слова заголовка. `bump_schema_version()` учитывает
записываемое изменение схемы в `ddl_commits()`. Счётчик cookie переполняется с
2147483647 на −2147483648. Движок только для чтения сохраняет все три слова и
возвращает `SoReadOnly` из обоих сеттеров. В режиме записи целое число вне
диапазона, переданное в `set_user_version` или `set_application_id`,
записывает ноль, что соответствует десятичному присваиванию PRAGMA в SQLite.
[Заголовок базы данных SQLite](https://www.sqlite.org/fileformat2.html#the_database_header)

Отдельные `bind_blob_v2.engine` и `bind_text_v2.engine` отслеживают
спецификацию, зарегистрированную в каждом слоте параметров с нумерацией от
единицы. В обоих движках `bound_size(index)` возвращает `Some(0)` для
привязанного значения нулевой длины и `None` для пустого или выходящего за
пределы слота. Для текста зарегистрированная длина `-1` запрашивает
завершение нулевым байтом NUL. Повторная привязка заменяет этот слот, а
`clear(index)` очищает только этот слот. Отклонённая привязка увеличивает
`rejection_count()` и сохраняет предыдущую привязку.

Отдельный `bind_zeroblob.engine` хранит размер каждого заполненного нулями
BLOB по его индексу параметра, начиная с единицы. `bound_size(index)`
возвращает `Some(0)` для пустого BLOB и `None` после очистки этого параметра.
Отрицательный знаковый 32-битный размер привязывает пустой BLOB. При
64-битном размере `bind_with_budget` проверяет текущий лимит длины соединения
перед заменой привязки. Слишком большой запрос возвращает `SQLITE_TOOBIG` и
сохраняет прежнее значение.

Отдельная очередь в `core.database.sqlite.native.unlock_notify` отслеживает,
какие соединения ожидают каждого блокирующего (blocker). Зарегистрируйте
запрос с помощью `UnlockNotifyEngine.sqlite3_unlock_notify`. Она возвращает
ноль при успехе и шесть (`SQLITE_LOCKED`), если запрос создал бы цикл
ожидания. Вызов `cancel_request(blocked)` удаляет регистрацию этого
соединения. `blocker_released` удаляет все регистрации для этого блокирующего
и возвращает их количество. Регистрации для других блокирующих остаются в
очереди.

На macOS нативный код может возвращать неверное значение `sqlite3_value_int64`
после установки флагов подтипа и привязки на целочисленном значении.
Последовательность запросов имени схемы, имени файла и режима «только для
чтения» на отдельном `DbHandle` также может завершить нативную программу.
Интерпретатор возвращает целочисленную полезную нагрузку и корректно завершает
эти запросы схемы.

Отдельный счётчик соединения в `core.database.sqlite.native.changes.counter`
записывает завершённые записи с помощью `record_statement(direct_rows)`.
Используйте `record_statement_with_auxiliary(direct_rows, auxiliary_rows)`,
чтобы включить в итог записи триггеров и внешних ключей. Чтение оставляет
счётчик последнего завершённого оператора нетронутым. Последующее обновление,
затрагивающее ноль строк, устанавливает его в ноль. Используйте
`sqlite3_changes64` и `sqlite3_total_changes64` из соседнего модуля `engine`
для счётчиков, превышающих знаковый 32-битный диапазон. `snapshot_of`
захватывает счётчик оператора, общий итог и последний вставленный rowid
вместе. [Счётчики операторов SQLite](https://www.sqlite.org/c3ref/changes.html)
и [итоги соединения](https://www.sqlite.org/c3ref/total_changes.html).

Отдельные сборщики в `core.database.sqlite.native.status` принимают события и
измерения от вызывающего кода. `ProcessStatus.note_allocation` принимает
запрошенный размер и размер, начисленный аллокатором. Освобождение этого
выделения уменьшает как объём используемых байтов, так и количество
незакрытых выделений. Чтение и сброс счётчика процесса возвращает его прежний
пик и начинает следующий интервал с текущего значения. Пики запросов
выделения и глубины парсера начинают свой следующий интервал с нуля.
[Счётчики процессов SQLite](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

Модель выделения памяти в `core.database.sqlite.native.free_api` возвращает
непрозрачные дескрипторы. `FreeEngine.sqlite3_msize` читает запрошенный
размер дескриптора. `FreeEngine.snapshot()` возвращает незакрытые байты,
успешные выделения, освобождения и изменения размера в указанном порядке.
Изменение размера, превышающее настроенный жёсткий предел, сохраняет исходный
дескриптор и его учёт.

Посоединенческая модель в `core.database.sqlite.native.db_release_memory_api`
подсчитывает как занятые слоты lookaside, так и освобождаемые байты кэша
страниц. `DbReleaseEngine.sqlite3_db_release_memory()` дренирует оба.
Прочитайте накопленное количество байтов с помощью `released_bytes()`.
Повторное дренирование оставляет счётчик неизменным до появления новой
доступной памяти.

Модель проверки `cksm_file` записывает результат проверки страницы.
`CksmEngine.verification_status()` заимствует последний статус. Передайте его
в `status.is_ok` или `status.corrupt_count`, чтобы проверить результат. Отчёт
с повреждёнными страницами возвращает `SQLITE_CORRUPT` (11) и записывает эти
страницы.

Отдельный движок `deserialize` отклоняет пустой образ или неположительный
размер страницы. Для непустого образа с положительным размером страницы флаг
«только для чтения» имеет приоритет над флагом изменяемости размера.

Политика кучи в `core.database.sqlite.native.soft_heap` однократно учитывает
незакрытые байты. Мягкий порог запускает обратный вызов высвобождения.
Выделение всё ещё может завершиться успешно, если обратный вызов ничего не
освобождает. Жёсткий порог отклоняет выделение, которое превысило бы его после
высвобождения. При отказе объём незакрытого использования снижается на
количество фактически высвобожденных байтов.

В `memory_stats.engine` функция `sqlite3_memory_highwater(&mut counter, true)`
возвращает предыдущий пик и сбрасывает его до текущего использования.
Отрицательный аргумент для любого из сеттеров предела кучи считывает текущий
предел. [Пределы кучи SQLite](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
и [статистика аллокатора](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` отслеживает бюджет
байтов, заданный вызывающим кодом. Создайте `ReleaseEngine` с помощью
`engine.new_engine()` и задайте доступные байты через `set_reclaimable`.
Отрицательный бюджет становится нулём. `request.from_int` создаёт запрос и
трактует неположительные значения как ноль. `sqlite3_release_memory(&request)`
возвращает меньшее из запрошенного и доступного количества байтов и вычитает
эту сумму из бюджета. `released_bytes()` сообщает накопленные освобождённые
байты. `call_count()` включает запросы, освободившие ноль байтов.

При 50 доступных байтах нулевой запрос освобождает ноль байтов. Последующий
запрос на 20 байт освобождает 20 байт и оставляет 30 доступными.

`DbStatus.read` возвращает пару. Попадания выделения lookaside и две причины
промахов появляются в её втором компоненте. Попадания, промахи и записи кэша
пейджера появляются в её первом компоненте. `read_and_reset` очищает выбранный
счётчик событий и возвращает его предыдущее значение. Показание памяти
продолжает сообщать текущее количество байтов. Для восьми селекторов событий
в `StmtStatus` оба метода возвращают единственный счётчик. Сброс счётчика
сортировки оставляет счётчик прогонов нетронутым. [Счётчики соединений SQLite](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
и [счётчики подготовленных операторов](https://www.sqlite.org/c3ref/stmt_status.html).

Регистратор в памяти в `core.database.sqlite.native.session.recorder`
возвращает `ChangeSet` из `take_changeset()` и начинает новый набор.
`entries()` заимствует записанные события по порядку. Каждый `Change`
открывает свою операцию, имя таблицы, первичный ключ, а также старые и новые
значения столбцов. `iter()` возвращает независимо принадлежащий список
событий.

Передайте изменяемый разрешитель конфликтов в `session.apply.apply` для
обработки набора изменений (changeset). Обратные вызовы хранилища и
разрешитель заимствуют каждое событие в порядке записи. Разрешитель с
состоянием может сохранить имя таблицы или принадлежащий снимок и
инспектировать его после выхода набора изменений из области видимости. Отчёт
подсчитывает применённые, пропущенные и заменённые события. Каждое решение
записывает то, что произошло с этим событием, включая пропуск. Прерывание
останавливает обработку до следующего события.

Производитель репликации поддерживает отдельную исходящую очередь (outbox) для
каждой зарегистрированной реплики. Подтверждение поставленной в очередь
позиции удаляет её префикс из этой исходящей очереди. Будущая позиция
отклоняется. Опустошение одной реплики оставляет другие доступными для их
собственных потребителей. Потребитель записывает позицию и эпоху после
успешного завершения переданного применителя страниц, поэтому неудачную
запись можно повторить. Соседние модули репликации определяют переходы
повышения роли `ReplicationRole` (`Primary ↔ Standby`, `Replica → Primary`,
`Standby → Primary | Replica`, с заблокированной ролью `Witness`), проверку
рукопожатия (`protocol.validate_hello`) и отслеживание степени серьёзности
отставания по кадрам и времени (`lag.LagTracker`).

`patch.from_changeset` сессии проецирует обновлённые столбцы в ячейки патча.
Ячейка, содержащая `None`, сохраняет сохранённое значение. Ячейка, содержащая
`Some(Register.RNull)`, записывает SQL NULL. В `session.combinator` функция
`invert` обращает порядок событий и меняет местами старые и новые значения
строк, тогда как `concat`, `strip_table` и `filter` компонуют, прореживают и
фильтруют по предикату наборы изменений в памяти.

Пользовательские функции SQL и загружаемые расширения cog находятся в
`core.database.sqlite.native.ext`: `fn_flags` предоставляет `flags_default`,
`flags_pure` (детерминированные + безвредные) и `flags_random` (только прямой
вызов); `scalar` определяет `ScalarFn` и `ClosureScalar`; `aggregate` определяет
`AggregateFn` с ассоциированным `type State` (`CountAll`, `SumInt`, `MaxInt`,
`Concat`); `window` определяет учитывающий оконный кадр `WindowFn` (`RowNumber`
и скользящую `WSum` с поддержкой `step_forward` и `step_back`); а
`loadable.LoadGate` защищает точки входа расширений Verum-cog за явным
переключателем включения (opt-in).

Встроенные функции SQL располагаются рядом с L4/L5 в
`core.database.sqlite.native.builtins`: `registry` служит единым авторитетным
источником кодов (wire-кодов) (`ScalarKind`, `kind_code`/`kind_from_code`,
`kind_from_name`, `Arity`, `AggregateKind`), а `dispatch.eval_scalar`
маршрутизирует опкоды VDBE `ScalarFn` через квалифицированные вызовы в
`string_fns`, `numeric_fns`, `math_fns`, `meta_fns` и `datetime_fns` наряду с
`aggregate_fns`, `window_fns` и `json_fns`/`json_path`. Переключатели
возможностей этапа сборки и метаданные версий находятся в
`distribution/{version, features, manifest}` (при этом `ENABLE_LOAD_EXTENSION`
отключён по умолчанию), тогда как встроенные виртуальные таблицы
(`vtabs/{protocol, index_info, registry, generate_series, csv, dbstat,
json_each, pragma_table, rtree}`) реализуют синхронный протокол курсора поверх
`Register`.

Приложения также могут записывать измерения в `MetricRegistry` из
`core.database.sqlite.native.observability.registry` (используя
`MetricObsCounter`, `MetricObsGauge` и гистограмму с корзинами задержек
`MetricObsHistogram` из `metric`). Соседний модуль `exporter` предоставляет
`prometheus()` (текстовый формат экспозиции Prometheus), `json_lines()`
(по одному JSON-объекту на метрику с сохранением кавычек, обратных косых
черт, управляющих символов и Юникода) и `otlp()` / `otlp_export`
(структурированные записи `OtlpDataPoint`). Для корреляции интервалов (spans)
`observability.span` предоставляет `TraceCtx`, `TracingSpan` и `BufferingSink`.

### Триггеры, онлайн-резервное копирование и детерминированная симуляция {#triggers-backup-dst}

Три дополнительные подсистемы моделируют политики жизненного цикла времени
выполнения рядом с основным стеком L0–L7:

- **Триггеры (`core.database.sqlite.native.triggers`)** — `spec` моделирует
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) и `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) наряду с предикатами
  `has_old_row` / `has_new_row`; `store.TriggerStore` индексирует и удаляет
  триггеры без учёта регистра в разрезе таблиц; а `fire` обеспечивает правила
  поиска OLD/NEW в `RowBinding`, семантику конфликтов
  `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` и ограничения глубины рекурсии
  (`check_fire`).
- **Онлайн-резервное копирование (`core.database.sqlite.native.backup`)** —
  `state.BackupEngineHandle` отслеживает переходы копирования страниц
  `BpInitialised → BpStreaming → BpDone | BpFailed` с откатом
  `record_reread()`, когда конкурентные записи делают грязными уже
  скопированные страницы; `policy` поставляет стратегии регулирования темпа
  `UnlimitedThrottle`, `BoundedPagesThrottle` и `AdaptiveThrottle`; а
  `progress.ProgressTracker` выдаёт снимки пропускной способности/ETA и
  однострочные сводки `render`.
- **Детерминированная симуляция (`core.database.sqlite.native.dst`)** —
  `seed.DstSeed` (xoshiro256** с инициализацией через SplitMix64), `op.DbOp` /
  `DstOpStream`, `fault.FaultSchedule` (точки сбоев с двоичным поиском и
  приоритетом `FaultPowerLoss`), `generator.DstGenerator`, `oracle.Oracle`
  долговечности/атомарности (`oracle_replay`), `harness.DstHarness`
  (вычисление границы долговечности и усечение при сбое) и `bridge.drive`
  (`op_to_sql` и независимый от хранилища драйвер воспроизведения). Пока не
  реализованы внедрение сбоев VFS на уровне пейджера и имитация сбоев питания
  для файлового хранилища, `dst.bridge` работает в режиме воспроизведения
  выполнения, а не полной проверки аварийного восстановления на диске.

### Представления, статистика, целостность, очистка и дифференциальный оракул {#maintenance-and-differential-subsystems}

Пять дополнительных подсистем на чистом Verum обеспечивают представления схемы,
статистику планировщика запросов, обслуживание базы данных и междвижковое
тестирование:

- **Представления (`core.database.sqlite.native.views`)** — `spec.ViewDef`
  фиксирует SQL представления, временную или схемную область видимости и
  опциональную арность псевдонимов столбцов; `store.ViewStore` обеспечивает
  регистрацию на уровне соединения с отклонением дубликатов
  (`VseDuplicateName`) или идемпотентностью `IF NOT EXISTS`, поиск, перечисление
  имён и семантику удаления.
- **Статистика планировщика (`core.database.sqlite.native.statistics`)** —
  `stat1` моделирует таблицы префиксных дубликатов `sqlite_stat1`
  (`Stat1Row.distinct_keys`, `is_unique_prefix`, поиск в `Stat1Table`);
  `histogram` реализует кумулятивные гистограммы выборок `sqlite_stat4`
  (`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`);
  `analyze.AnalyzeEngine` управляет потабличным конечным автоматом
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`;
  а `selectivity` преобразует предикаты `PredicateShape` в ограниченные
  диапазоном `[0.0, 1.0]` коэффициенты с помощью `combine_and`/`combine_or`.
- **Проверка целостности (`core.database.sqlite.native.integrity`)** — `error`
  определяет 15-вариантную таксономию `IntegrityError`, сгруппированную по пяти
  категориям `ErrorClass` (`EcStructural`, `EcBtree`, `EcRecord`,
  `EcForeignKey`, `EcIndex`); `mode` фильтрует ошибки согласно `CheckMode`
  (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`);
  `report.IntegrityReport` подсчитывает посещённые страницы, строки, затраченное
  время и счётчики по категориям; а `engine.IntegrityEngine` выполняет полную
  шестифазную последовательность для `CmIntegrity` либо сокращённый проход по
  страницам и B-дереву для `CmQuick` и `CmCellSize`.
- **Очистка и усечение списка свободных страниц (`core.database.sqlite.native.vacuum`)** —
  `mode` кодирует `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) и проверку
  разрешений `mode_permits` для действий `VacuumOp`;
  `incremental.IncrementalSession` освобождает страницы списка свободных страниц
  в порядке LIFO SQLite в пределах заданной квоты; `relocator.Relocator`
  поддерживает идемпотентные отображения страниц `(src → dst)` и записи об
  удалённых страницах для переписывания родительских указателей; а
  `engine.Engine` проводит полный VACUUM через фазы
  `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Дифференциальный оракул (`core.database.sqlite.native.differential`)** —
  `case` и `result` определяют действия подготовки `DifferentialCase`, режимы
  строгости `CaseMode` и снимки строк/побочных эффектов `RunResult`; `compare`
  сопоставляет наблюдения Loom и эталонного C-SQLite в режимах `CmExactRows`,
  `CmRowsetEquivalent`, `CmErrorClass` и `CmSideEffect`; а
  `oracle.DifferentialOracle` записывает результаты `CaseReport`, отслеживает
  `first_mismatch()` и форматирует однострочные сводки для CI.

### Авторизация, связывание параметров, экспорт, лимиты, рендеринг SQL и транзакции {#operational-and-wire-subsystems}

Десять операционных подсистем отвечают за связывание параметров операторов,
авторизацию на этапе компиляции, разбор URI и кодировок, арифметику даты и
времени, рендеринг EXPLAIN, квоты ресурсов, раскрытие/нормализацию SQL,
выгрузку/восстановление и транзакции на уровне схем:

- **Авторизатор (`core.database.sqlite.native.auth`)** — `action` форматирует и
  классифицирует все 21 вариант `AuthAction` (`is_dml`/`is_ddl`/`is_meta`/`is_read`);
  `decision` обеспечивает приоритет SQLite `Deny > Ignore > Allow`; а `dispatch`
  поставляет `Authorizer` со встроенными хуками `AllowAll` и `AuthReadOnly`.
- **Связывание параметров (`core.database.sqlite.native.bind`)** — `error`
  отображает пять вариантов `BindError` на коды состояния SQLite
  (`25`/`21`/`18`/`5`); `param` моделирует `TypedParam`, включая ленивый
  `TpZeroBlob(n)`; `index.ParamIndex` дедуплицирует анонимные (`?`),
  нумерованные (`?N`) и именованные (`:x`/`$x`/`@x`) слоты; а `bindset.BindSet`
  контролирует границы с индексацией от 1, проверки занятого оператора, пределы
  полезной нагрузки и различие семантики `reset` и `clear` в SQLite.
- **Выгрузка и восстановление (`core.database.sqlite.native.export`)** — `value`
  рендерит SQL-литералы и поднимает `SqlValue` уровня L6 через `from_sql_value`;
  `schema_dump` порождает DDL в порядке зависимостей
  (`TABLE → INDEX → VIEW → TRIGGER`), по умолчанию отфильтровывая внутренние
  таблицы `sqlite_*`; `data_dump` рендерит `DfInsert`, `DfCsv` по RFC-4180 и
  экранированный `DfJsonl`; а `restore.RestoreEngine` разбивает операторы с
  учётом кавычек и комментариев для строгого или мягкого воспроизведения.
- **URI-имена файлов и текстовые кодировки (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` выполняет процентное декодирование URI `file:`
  и объединяет распознанные ключи (`vfs`, `mode`, `cache`, `psow`, `nolock`,
  `immutable`) в `UriParams`; `text_encoding/{kind, bom, detect_encoding}`
  обнаруживает маркеры BOM UTF-8/UTF-16LE/UTF-16BE и при отсутствии BOM
  переходит к эвристикам по нулевым байтам.
- **Дата/время, EXPLAIN, квоты, рендеринг SQL и транзакции (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` предоставляет
  миллисекундный `DatetimeInstant`, преобразования юлианских дней, разбор
  ISO-8601 со смещениями, 14 модификаторов и `strftime`; `explain` форматирует
  таблицы опкодов VDBE и деревья планов запросов с отступами;
  `limits.LimitTracker` контролирует семь ограничений `LimitDimension` согласно
  политикам `Permissive`/`SoftWarn`/`Strict` с журналом `BreachJournal`;
  `sql_render` реализует рендеринг литералов, подстановку параметров и
  нормализацию для кэша планов; а `txn.TxnEngine` отслеживает состояния
  `TxNone`/`TxRead`/`TxWrite` по схемам и верхнеуровневый `autocommit`.

### Конкурентность, блокировки, логирование, профилирование, теневые таблицы и статус {#concurrency-logging-and-introspection-subsystems}

Ещё девять подсистем времени выполнения моделируют доступ к строкам, протоколы
журналов и блокировок, примитивы конкурентности, теневые каталоги и телеметрию:

- **Доступ к столбцам, завершённость SQL и логирование (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}` моделирует `ColumnSpecList`, пять классов
  хранения SQLite, приведения с наилучшим приближением
  `to_int64`/`to_double`/`to_text`/`to_blob` и `ResultRow`;
  `complete/{state, scanner, engine}` реализует `sqlite3_complete_bytes` с
  учётом кавычек, комментариев и вложенности `CREATE TRIGGER ... BEGIN ... END;`;
  а `log/{level, record, sink, engine}` направляет уведомления, предупреждения
  и ошибки `sqlite3_log` через ограниченные кольцевые буферы с пороговой
  фильтрацией.
- **Режимы журнала и протокол файловых блокировок диапазонов байтов (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}` классифицирует все шесть режимов
  журнала SQLite (`delete`, `truncate`, `persist`, `memory`, `wal`, `off`) и
  выводит шаги `TransitionPlan` с эксклюзивной блокировкой для входа в WAL и
  выхода из него; `lockfile/{region, state, transition}` определяет смещения
  байтовых блокировок SQLite на границе 1 ГиБ (`PENDING_BYTE`, `RESERVED_BYTE`,
  `SHARED_FIRST`), решётку рангов блокировок из пяти состояний и допустимые
  планы переходов байтовых диапазонов VFS.
- **Управление конкурентностью (`core.database.sqlite.native.concurrency`)** —
  `busy` реализует `BusyPolicy` (`NoRetry`, `ConstantRetry`,
  `ExponentialRetry`); `deadlock.WaitForGraph` итеративно обнаруживает циклы
  ожидания для прогонов DST; `pool.DbConnectionPool` управляет LIFO-арендой
  соединений со счётчиками последовательности ABA; `snapshot.SnapshotTable`
  отслеживает отметки WAL и совместимость cookie схемы; а `thread_safety`
  помечает соединения как `SingleThread`, `MultiThread` или `Serialized`.
- **Профилировщик, теневые каталоги и счётчики статуса (`profiler`, `shadow_tables`, `status`)** —
  `profiler/{nodestat, opstat, session, report}` записывает задержки по узлам
  плана и по опкодам для отчётов `EXPLAIN ANALYZE`;
  `shadow_tables/{autoindex, master, sequence, temp}` зеркалирует
  `sqlite_master`, `sqlite_temp_master`, `sqlite_sequence` и генерацию
  `sqlite_autoindex_<table>_<n>`; а `status/{kind, counter, database, process, stmt}`
  реализует API статуса максимумов (high-water) SQLite на уровне процесса,
  соединения и оператора.

### Конфигурация, пространственная индексация, инкрементальный ввод-вывод, восстановление и WAL-индекс {#spatial-blob-recovery-and-config-subsystems}

Ещё девять подсистем моделируют виртуальные таблицы интроспекции,
пространственную индексацию, шлюзы конфигурации, инкрементальный ввод-вывод
BLOB, загрузку расширений, массовое восстановление и учёт WAL-индекса в
разделяемой памяти:

- **Интроспекция схемы и помощники виртуальных таблиц (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` моделирует
  коэффициенты заполнения страниц и накладные расходы (`DbStatTable`),
  `pragma_table_info`, `pragma_index_list`/`pragma_index_info`, составные группы
  внешних ключей `pragma_foreign_key_list` и потоковые курсоры `generate_series` с
  оценкой числа строк; `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}`
  предоставляет `DistinctHint`, итераторы `sqlite3_vtab_in_first`/`_in_next`,
  `NoChangeSignal`, `OnConflictAction` и объявления точных/вариативных скалярных
  перегрузок `OverloadRegistry`.
- **Автономная геометрия R-дерева и конфигурация движка (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` предоставляет N-мерные предикаты
  `BoundingBox`, охватывающие MBB листовых/внутренних узлов `RNode`, квадратичное
  расщепление Гуттмана `quadratic_split`, вставку/поиск/удаление в `RTree` в памяти
  и запросы диапазона `QmIntersect`/`QmCovers`/`QmContainedIn`;
  `config/{global_op, db_op, value, engine}` кодирует опкоды `SQLITE_CONFIG_*` и
  `SQLITE_DBCONFIG_*`, типизированные приведения `ConfigValue` и фазовые шлюзы
  `ConfigEngine` (до инициализации / работа / завершение).
- **Инкрементальные BLOB и загрузка расширений (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` управляет дескрипторами `ro`/`rw`,
  проверками границ `(offset, length)`, `reopen` и отображением ошибок SQLite;
  `load_extension/{entry_point, policy, request, engine}` выводит символы
  `sqlite3_<stem>_init` по умолчанию, разделяет переключатели `LoadExtPolicy`
  уровня C и SQL, отслеживает `AutoExtensionRegistry` и пропускает запросы через
  шлюз `LoadEngine`.
- **RBU, восстановление баз данных и состояние WAL-индекса (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` отслеживает этапы возобновляемого
  массового обновления (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) и
  монотонные счётчики `BpProgress`; `recover/{config, stats, outcome, handle}`
  моделирует параметры `SQLITE_RECOVER_*`, `RecoveryStats` и дескрипторы
  восстановления через URI/SQL-обратные вызовы; а
  `wal_index/{header, hash, reader, state}` реализует 48-байтовую сериализацию
  двойной копии `WalIndexHeader`, таблицы отображения страниц в кадры `HashGroup`
  на 8192 слота, пятислотовые нижние отметки контрольных точек `ReaderMarks` и
  обратный поиск в многогрупповом `WalIndexState`.

### Жизненный цикл C-API, каталоги ошибок/результатов, оконные фреймы и фаззинг {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Ещё одиннадцать подсистем закрепляют правила жизненного цикла C-API SQLite,
каталоги бинарного формата, семантику оконных фреймов и стенды фаззинга:

- **Ошибки, изменения строк и жизненный цикл busy/close (`errors`, `changes`,
  `busy_timeout`, `close_api`)** — `errors/{code, message, engine}` моделирует
  первичные и 32-битные расширенные коды ошибок SQLite, байтовые смещения
  разбора, системный errno и вспомогательные функции `sqlite3_err*`;
  `changes/{counter, engine, snapshot}` отслеживает прямые и вспомогательные
  изменения строк, 32/64-битные счётчики изменений и дельты `ChangeSnapshot`;
  `busy_timeout/{handler, timeout, engine}` реализует прогрессивное расписание
  повторов SQLite и однослотовую замену обработчика занятости; а
  `close_api/{mode, state, engine}` моделирует `sqlite3_close` (`SQLITE_BUSY`)
  в сравнении с завершением зомби-состояния `sqlite3_close_v2` с переходом в
  `CsClosed`.
- **Образы в памяти и статистика кучи (`deserialize`, `memory_stats`)** —
  `deserialize/{flags, image, engine}` управляет битовыми наборами
  `SQLITE_DESERIALIZE_*`, страничной адресацией `DbImage` с нумерацией с 1,
  дополняющим нулями `SerializeEngine` и приоритетом режима только-чтения в
  `DeserializeEngine`; `memory_stats/{counter, engine, release}` предоставляет
  мягкие и жёсткие лимиты кучи, семантику сброса `sqlite3_memory_highwater` и
  квоты освобождения `RelaxationAttempt`.
- **Каталоги опкодов/кодов результатов VDBE и оконные фреймы (`opcode_catalog`,
  `result_codes`, `window_frame_api`)** — `opcode_catalog/{metadata, operand_shape, effects, error_codes}`
  фиксирует wire-коды, раскладки слотов, эффекты чистоты/DML/выноса из цикла и
  отображения `OpcodeDbError`; `result_codes/{changeset, checkpoint, function, vtab}`
  собирает константы C-API для конфликтов, контрольных точек, флагов функций и
  ограничений виртуальных таблиц; а `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  проверяет фреймы `ROWS`/`RANGE`/`GROUPS`, границы и предложения `EXCLUDE`.
- **Стенд фаззинга и канонические тестовые векторы (`fuzz`, `test_vectors`)** —
  `fuzz/{mutation, corpus, crash, grammar, format, wal}` предоставляет
  детерминированные мутаторы грамматики SQL, байтов формата файла и кадров WAL
  на основе `DstSeed` вместе со стареющим `Corpus` и дедуплицирующим по
  сигнатурам `CrashBucket`; `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}`
  поставляет канонические тестовые векторы бинарного формата для varint,
  записей, контрольных сумм WAL и ячеек B-дерева.

### Резервное копирование C-API, потоковая обработка сессий, расширения, CTE и управление VFS {#capi-session-extensions-and-vfs-control-subsystems}

Ещё двенадцать подсистем C-API моделируют инкрементальное обслуживание,
связывание типизированных указателей, итерацию по наборам изменений
(changeset), регистрацию пользовательских функций и правил сортировки
(collation), CTE, выполнение с обратными вызовами и управление файлами VFS:

- **C-API обслуживания и контрольных точек WAL (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  вычисляет долю свободных страниц и применяет политики возврата памяти;
  `backup_api/{handle, outcome, request}` моделирует бюджеты страниц
  `sqlite3_backup_step`, проценты прогресса и повторяемые/терминальные значения
  `BackupOutcome`; а `checkpoint_api/{autoconfig, progress, request}`
  отслеживает пороги `sqlite3_wal_autocheckpoint` и оставшиеся кадры обратного
  заполнения WAL.
- **Связывание типизированных указателей и потоковая обработка сессий (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  обеспечивает изоляцию `sqlite3_bind_pointer` / `sqlite3_value_pointer` с
  контролем тегов и нумерацией с 1; `changegroup/{group, ingest, outcome}`
  отслеживает входные данные и результаты слияния привязанных к схеме наборов
  изменений; а `changeset_iter/{op, iter_state, apply}` моделирует таблицы
  столбцов `INSERT`/`UPDATE`/`DELETE`, состояния итератора
  `SQLITE_ROW`/`SQLITE_DONE`, `FilterVerdict` и `ApplyFlags`.
- **Пользовательские функции, правила сортировки и контекст выполнения (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  управляет слотами `AuxRegistry` по аргументам, значениями `FnResult` и
  однократным определением размера `sqlite3_aggregate_context`;
  `create_collation/{spec, needed, outcome}` проверяет кодировку и хуки
  `sqlite3_collation_needed`; а `create_function/{kind, spec, outcome}`
  классифицирует скалярные/агрегатные/оконные обратные вызовы и проверяет
  границы `n_arg` (`-1..=127`).
- **CTE, `sqlite3_exec` и управление файлами VFS (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}`
  отслеживает подсказки `MATERIALIZED` / `NOT MATERIALIZED`, явную арность
  столбцов и обнаружение дубликатов CTE; `exec/{callback, row, engine}`
  моделирует `CallbackDecision`, типизированные столбцы `ExecRow` и
  `ExecOutcome`; а `file_control/{opcode, request, result}` отображает коды
  `SQLITE_FCNTL_*`, признак доступности для записи и каскадирование
  `SQLITE_NOTFOUND` по цепочке VFS.

### Подсистемы жизненного цикла C-API, FTS5, планирования запросов, арифметики и целостности {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Ещё семнадцать подсистем на чистом Verum охватывают имена файлов и жизненный
цикл C-API, проверки списка свободных страниц и горячих журналов хранилища,
поверхности расширений и ранжирования FTS5, модели планировщика/индексов/DDL
SQL, а также проверяемую целочисленную арифметику с контролем переполнения и
обход целостности:

- **Имена файлов, жизненный цикл операторов/аллокатора и инициализация среды
  выполнения (`filename_api`, `finalize`, `free_api`, `get_table_api`,
  `initialize`)** — `filename_api/{filename, uri, engine}` выводит сопутствующие
  файлы `-journal`/`-wal`/`-mj` и реализует
  `sqlite3_uri_{parameter,boolean,int64,key}`; `finalize/{action, outcome}`
  моделирует `finalize`/`reset`/`clear_bindings` и свёртку «липких» ошибок
  последнего шага; `free_api/{ptr, engine}` обеспечивает учёт
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` с сохранением
  дескриптора при OOM; `get_table_api/{matrix, engine}` строит таблицы
  `ResultMatrix` размером `(nRow + 1) * nColumn`; а `initialize/{phase, engine}`
  управляет идемпотентным запуском подсистем `sqlite3_initialize`.
- **Регистрация виртуальных таблиц FTS5 и ранжирование BM25 (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` кодирует проверку
  версии `iVersion` в `Fts5Api` (`>= 3` для токенизаторов v2) и реестры
  токенизаторов и вспомогательных функций с проверкой дубликатов;
  `fts5_ranking_api/{params, score}` моделирует `Bm25Params` (`k1=1.2`,
  `b=0.75`), монотонный `idf_rank`, нормализованный по длине `term_score` и
  инвертированную полярность SQLite `bm25()`.
- **Планирование запросов, соединения, DDL и метаданные индексов
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` выбирает
  `JsLeftThenRightFillup` для `FULL OUTER JOIN` и закрепляет барьеры
  переупорядочивания для внешних и `CROSS`-соединений;
  `generated_col_api/{storage, spec}` разделяет `VIRTUAL` и занимающие место на
  диске `STORED` вычисляемые столбцы; `having_clause_api/{reference, rule}`
  обеспечивает допустимость `GROUP BY` и агрегатов;
  `identifier_quote_api/{style, classify}` классифицирует разделители
  идентификаторов SQL-92, MSSQL и MySQL; а
  `index_key_sort_api/{nulls_policy, key_column}` вместе с
  `index_variants/{kind, descriptor, estimator}` моделируют разрешение
  `NULLS FIRST`/`LAST`, покрытие столбцов индекса и корректировки стоимости по
  типу индекса.
- **Геометрия списка свободных страниц, обнаружение горячих журналов,
  арифметика переполнения и обход целостности (`freelist_api`,
  `hot_journal_detector`, `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` вычисляет вместимость магистральной страницы с
  8-байтовым заголовком и 4-байтовыми слотами листьев;
  `hot_journal_detector/{signal, verdict}` классифицирует пять состояний
  журнала до чтения или воспроизведения;
  `integer_overflow_api/{policy, arithmetic}` сочетает политики по умолчанию
  `OpPromoteReal`/`OpWrap`/`OpError` с точными проверками переполнения `Int64`,
  включая `INT64_MIN`; а `integrity_walker_api/{finding, walker}` ранжирует
  структурные и логические нарушения и формирует счётчики отчёта
  `PRAGMA integrity_check`.

### Подсистемы прерываний, vtable ввода-вывода, JSON1/JSONB, ключевых слов, лимитов и аллокаторов {#interrupt-json-keyword-and-allocator-subsystems}

Ещё восемнадцать подсистем на чистом Verum охватывают кооперативную отмену,
курсоры операторов и vtable ввода-вывода VFS, поверхность спецификации
JSON1/JSONB, метаданные ключевых слов и схемы SQLite, лимиты времени
выполнения, реестры математических функций, а также хуки пользовательского
аллокатора и внедрения сбоев:

- **Отмена, vtable ввода-вывода, итерация операторов и заголовки журналов
  (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` управляет жизненным
  циклом отмены `ItArmed` → `ItFiring` → `ItServed` и периодичностью тиков
  VDBE; `interrupt_deadline/{deadline, engine}` добавляет одноразовые
  наносекундные дедлайны; `io_methods/{method_set, version}` проверяет
  возможности WAL и mmap в v1/v2/v3 `sqlite3_io_methods`;
  `iter/{outcome, cursor, collect}` оборачивает результаты
  `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` в терминально-безопасные циклы
  `StmtCursor` и `collect_all`; а `journal_header_api/{constants, header}`
  проверяет 28-байтовую сигнатуру журнала отката, размеры страниц и секторов
  (степени двойки) и длину до синхронизации `0xFFFFFFFF`.
- **Поверхность спецификации JSON1 и JSONB (`json1_fn_taxonomy`,
  `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` каталогизирует все 16 функций JSON1 и
  границы их арности; `json_each_api/{mode, row_shape}` моделирует 8-столбцовый
  вывод `json_each`/`json_tree`; `json_path_api/{segment, path}` обеспечивает
  корректность путей с единственным корнем `$` и правила различения конкретных
  путей и путей с подстановочными знаками; `json_subtype/{tag, dispatch}`
  управляет распространением подтипа `'J'` (`0x4A`); а
  `jsonb_binary_format/{element, header}` кодирует и декодирует 13 полубайтов
  элементов JSONB и 1-байтовые встроенные или 1/2/4/8-байтовые расширенные
  заголовки длины.
- **Ключевые слова, метаданные схемы и реестр математических функций
  (`keyword_api`, `keyword_conflict_table`, `master_btree_meta`,
  `math_fn_package`)** — `keyword_api/{table, engine}` предоставляет
  `sqlite3_keyword_{count,name,check}` поверх канонического списка ключевых
  слов SQLite; `keyword_conflict_table/{class_, entry}` классифицирует
  полностью зарезервированные, контекстно-зарезервированные и резервные
  ключевые слова по грамматической позиции; `master_btree_meta/{meta, row}`
  сопоставляет индексы заголовка `MetaSlot` (`0..7`, `15`) и строки
  `sqlite_schema` / внутренние автоиндексы; а
  `math_fn_package/{kind, registry}` регистрирует 30 встроенных математических
  функций SQLite в 7 группах.
- **Лимиты, lookaside, пользовательские vtable памяти и внедрение сбоев malloc
  (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` обеспечивает
  все 12 жёстких пределов `SQLITE_LIMIT_*` с семантикой запроса, понижения и
  ограничения `sqlite3_limit`; `lookaside_allocator_api/{config, stats}`
  моделирует слоты lookaside объёмом 120 КБ, долю попаданий и исчерпание;
  `mem_methods/{vtable, stats, engine}` проверяет жизнеспособность
  `sqlite3_mem_methods` и 8-байтовое выравнивание `default_roundup`; а
  `malloc_fault_injection/{schedule, engine}` управляет детерминированными
  расписаниями ENOMEM `FsAfterNth`/`FsEveryNth`/`FsAlways`.

### Подсистемы VFS/mmap, мьютексов, пейджера/pcache, подсказок планировщика и prepare {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Ещё восемнадцать подсистем на чистом Verum охватывают политики VFS в памяти
и mmap, абстракции ОС и мьютексов, конечные автоматы пейджера и pcache,
барьеры планировщика SQL и префиксные оптимизации, реестры PRAGMA, а также
настройку соединений `sqlite3_prepare` / `open_v2`:

- **Политики памяти/mmap VFS, инициализация ОС и `open_v2` (`memdb_vfs_api`,
  `mmap_region_api`, `os_init_api`, `open_v2`)** — `memdb_vfs_api/{policy, uri}`
  отслеживает ограничения максимального размера и неизменяемости memdb, а также
  URI `:memory:` / `file:/memdb`; `mmap_region_api/{policy, region}` обеспечивает
  верхние пределы `SQLITE_MAX_MMAP_SIZE` и проверку вложенности/пересечения
  областей; `os_init_api/{phase, engine}` управляет `sqlite3_os_init` /
  `sqlite3_os_end`; а `open_v2/{flags, target, result}` валидирует флаги
  `SQLITE_OPEN_*`, разрешает типы целей и оборачивает результаты.
- **Абстракция мьютексов и реестры операторов (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`
  реализует 11 кодов `MutexClass` SQLite, состояние быстрого и рекурсивного
  владения, а также `NoopMethods`/`TrackingMethods`;
  `mutex_assertions/{mode, engine}` моделирует отладочные утверждения
  `sqlite3_mutex_held`/`notheld` против пустых операций в релизе;
  `next_stmt/{stmt_list, engine}` обходит активные операторы соединения;
  `prepare/{flags, request, result}` фиксирует флаги и результаты
  `sqlite3_prepare[_v2|_v3]`; а `pragma_op_list/{category, names}` индексирует
  каноническую таксономию PRAGMA SQLite.
- **Конечный автомат пейджера, страницы переполнения и полный стек pcache
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** — `pager_state_machine/{state, transition}`
  проверяет инварианты блокировок и записи во всех 7 состояниях пейджера;
  `overflow_page_api/{layout, chain}` вычисляет разделение на встроенную и
  переполняющую полезную нагрузку и длину цепочек; `page_struct/{extra, page}`
  моделирует выравнивание `PCACHE_HDRSZ`; `pcache_api/{page_slot, cache, engine}`
  реализует закрепление LRU, отслеживание грязных страниц и усечение;
  `pcache_dirty_list/{state, list}` управляет вытеснением грязных страниц по
  MRU/LRU; а `pcache_methods/{flags, vtable, engine}` контролирует запросы
  выделения памяти `sqlite3_pcache_methods2`.
- **Барьеры порядка соединений, частичные индексы и префиксная оптимизация
  LIKE/GLOB (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` объединяет жёсткие и предпочтительные
  барьеры соединений в битовой решётке; `partial_index_api/{spec, applicability}`
  классифицирует применимость частичных индексов
  (`usable`/`unusable`/`inconclusive`); а `prefix_like_opt/{pattern, range}`
  извлекает префиксы без подстановочных знаков и вычисляет полуоткрытые границы
  сканирования планировщика `[lo, hi)`.

### Подсистемы preupdate, форматирования/PRNG, правил планировщика, result/RETURNING, R-дерева и точек сохранения {#preupdate-planner-result-returning-and-savepoint-subsystems}

Ещё восемнадцать подсистем на чистом Verum охватывают хуки preupdate,
`printf`/PRNG/генерацию случайных чисел SQLite, обратные вызовы прогресса ВМ,
преобразования подзапросов в планировщике, перебазирование сеансов,
рекурсивные CTE, освобождение памяти, API результатов функций и `RETURNING`,
строковые значения и rowid, метаданные геометрии и индексов R-дерева, а также
стеки точек сохранения:

- **Хуки preupdate, обратные вызовы прогресса, глобальное освобождение памяти и
  перебазирование (`preupdate_api`, `progress`, `release_memory_global`,
  `rebaser`)** — `preupdate_api/{context, value_view}` моделирует контексты
  preupdate по rowid и столбцам для `INSERT`/`DELETE`/`UPDATE`, а также стражи
  доступа к представлениям значений `old`/`new`;
  `progress/{handler, tick, engine}` запускает периодические обратные вызовы
  прогресса по опкодам ВМ и решения о прерывании;
  `release_memory_global/{request, engine}` управляет учётом освобождаемого пула
  `sqlite3_release_memory`; а `rebaser/{config, handle, outcome}` управляет
  конфигурацией, дескрипторами и результатами перебазирования конфликтов сеанса.
- **`printf` SQLite, ГПСЧ ARC4 и API случайных чисел (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` обрабатывает
  спецификаторы преобразования SQLite (`%q`/`%Q`/`%w`/`%z`) с ограниченными
  строителями и учётом; `prng/{seed, arc4, engine}` обеспечивает детерминированную
  выдачу ключевого потока ARC4 и `reset_prng`; а
  `randomness_api/{request, engine}` отслеживает пустые операции, переинициализацию
  и заполнение в `sqlite3_randomness`.
- **Преобразования подзапросов в планировщике и очереди рекурсивных CTE
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}`
  контролирует проталкивание `WHERE` через барьеры `LIMIT`, оконных функций и
  `DISTINCT`; `query_flattening_rule/{rule, context}` проверяет 21 условие
  разворачивания подзапросов SQLite; `query_invariant_hoist/{dependency, plan}`
  отделяет инвариантные относительно цикла выражения от изменчивых для выноса; а
  `recursive_cte_queue/{mode, queue}` отслеживает рабочие очереди BFS/DFS и
  пиковую глубину.
- **Результаты функций, `RETURNING`, строковые значения и rowid (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` обрабатывает полезные нагрузки
  `sqlite3_result_*`, подтипы и перезаписи со сбросом ошибок;
  `returning_clause_api/{spec, row, engine}` раскрывает проекции `RETURNING`
  (`*`/столбец/rowid/выражение) и проверяет арность выдаваемых строк;
  `row_value_api/{shape, compare}` реализует проверки арности кортежей,
  null-безопасные сравнения и трёхзначную логику `Tri`; а
  `rowid_api/{kind, policy}` классифицирует классические таблицы, таблицы с
  `INTEGER PRIMARY KEY`, `AUTOINCREMENT` и `WITHOUT ROWID`, а также схемы
  выделения идентификаторов.
- **Метаданные геометрии/индексов R-дерева и стеки точек сохранения
  (`rtree_geom`, `rtree_index_info`, `savepoint_ops_api`)** —
  `rtree_geom/{verdict, registration}` кодирует отсечение поддеревьев
  `outside`/`partial`/`inside` и реестры обратных вызовов геометрии с
  дедупликацией по `(name, kind)`; `rtree_index_info/{bbox, node}` вычисляет
  пересечение и охват N-мерных ограничивающих прямоугольников и пороги
  разветвления страниц; а `savepoint_ops_api/{op, stack}` применяет раскрутку
  `BEGIN`, `ROLLBACK TO` и `RELEASE` на вложенных стеках точек сохранения.

### Подсистемы scanstatus, схемы/сеансов, завершения работы, снимков, сортировщика/кучи и операторов {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Ещё восемнадцать подсистем на чистом Verum охватывают профилирование
`scanstatus_v2`, миграцию схемы и счётчики версий в заголовке, подключение
таблиц к сеансам и именование теневых виртуальных таблиц, упорядоченное
завершение работы движка и ограничение длительности ожидания, снимки WAL и
уровни изоляции, мягкие лимиты кучи и внешнюю сортировку, архивы SQLAR,
интроспекцию агрегатов и операторов, отображение параметров, сопоставление
строк и записи поджурналов:

- **Профилирование scanstatus, миграции схемы и счётчики версий заголовка
  (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}` моделирует поля `SQLITE_SCANSTAT_*`,
  составные запросы выборки, проверки формы значений и сброс счётчиков;
  `schema_migration_state/{phase, session}` отслеживает семифазную перестройку
  схемы, фазы блокировки записи и прогресс по строкам и индексам; а
  `schema_version_api/{counters, engine}` управляет `schema_version`,
  `user_version`, магическими числами `application_id` и стражами режимов
  только чтения и записи.
- **Дескрипторы сеансов, правила подключения и метаданные теневых виртуальных
  таблиц (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` управляет подключением таблиц, 12
  операциями API сеансов и нормализованными результатами;
  `session_attach_api/{mode, session}` применяет явное, полное и фильтруемое
  подключение и пропускает виртуальные таблицы и таблицы WITHOUT ROWID; а
  `shadow_vtab_meta_api/{fts5_family, rtree_family}` перечисляет суффиксы и
  правила создания теневых таблиц FTS5 и R-дерева.
- **Упорядоченное завершение работы, ограничение ожидания и API снимков/изоляции
  WAL (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` останавливает 5 подсистем в порядке,
  обратном инициализации, через микрошаги дренирования и закрытия;
  `sleep_api/{request, engine}` обрабатывает пустые запросы и ограничение снизу
  по минимальной гранулярности; `snapshot_api/{handle, op, result}` упорядочивает
  водяные знаки WAL и нормализует операции `sqlite3_snapshot_*`; а
  `snapshot_isolation_api/{handle, level}` классифицирует аномалии чтения и
  идентичность снимков для уровней `READ COMMITTED`, `REPEATABLE READ` и
  `SERIALIZABLE`.
- **Давление мягкого лимита кучи, внешняя сортировка PMA, архивы SQLAR и
  поджурналы (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` отслеживает пиковое потребление памяти,
  обратные вызовы давления и допуск с возвратом памяти или жёстким лимитом;
  `sorter_api/{state, pma, engine}` управляет автоматически сбрасываемыми на
  диск прогонами PMA и дренированием слияния;
  `sqlar_api/{compress, entry}` определяет пороги сжатия и коэффициенты сжатия
  файлов и каталогов архива; а `subjournal_api/{mark, record}` вычисляет
  счётчики отката точек сохранения, отметки усечения и дисковые смещения
  записей поджурнала.
- **Обратные вызовы агрегатов, интроспекция операторов, слоты параметров и
  сопоставление строк (`stmt_aggregate_api`, `stmt_introspect`,
  `stmt_param_mapping`, `strcmp_api`)** —
  `stmt_aggregate_api/{callback, lifecycle}` отслеживает обратные вызовы
  `xStep`/`xFinal`/`xValue`/`xInverse` для обычных и оконных агрегатов, а также
  активные строки окна; `stmt_introspect/{counter, flags, sql_view}`
  предоставляет счётчики `SQLITE_STMTSTATUS_*`, флаги
  `busy`/`readonly`/`explain` и исходное/развёрнутое/нормализованное
  представления SQL; `stmt_param_mapping/{form, mapping}` отображает
  плейсхолдеры `?`/`?NNN`/`:name`/`@name`/`$name` в слоты с нумерацией от 1; а
  `strcmp_api/{compare, glob, like}` реализует итеративное сопоставление
  `stricmp`/`strnicmp`, `strglob` и `strlike` с экранированием.

### Подсистемы подпрограмм, тестовых стендов, трассировки, триггеров, 2PC и unlock-notify {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Ещё восемнадцать подсистем на чистом Verum охватывают подпрограммы VDBE,
рефлексию таблиц, слоты каталогов временных файлов и данных, опкоды
test-control, унифицированные тестовые стенды, правила понижения режима
потокобезопасности, токенизацию SQL/FTS5, обратные вызовы трассировки v1/v2,
спецификации триггеров, двухфазную фиксацию (2PC), операции отката транзакций,
ограничения уникальности и внешних ключей, стили блокировок Unix VFS,
обнаружение взаимоблокировок unlock-notify и валидацию `UPDATE ... FROM`:

- **Подпрограммы VDBE, рефлексия таблиц, временные пути и потокобезопасность
  (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` отслеживает подпрограммы
  триггеров и CTE, ограниченное обнаружение циклов в `RecursionGuard` и
  инвалидацию по `DROP TABLE`; `table_metadata/{column_info, query}` проверяет
  согласованность автоинкремента и выводит сродство типов SQLite;
  `temp_path/{slot, engine}` обеспечивает заморозку слотов каталогов временных
  файлов и данных после `sqlite3_initialize`; а `threadsafe/{mode, engine}`
  обеспечивает модель потокобезопасности SQLite, допускающую только понижение
  уровня.
- **Опкоды test-control, унифицированные тестовые стенды и токенизаторы
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}` классифицирует 29 опкодов `SQLITE_TESTCTRL_*`
  по безопасности для промышленной эксплуатации;
  `testing/{coverage, differential, dst, fuzz, test_vectors}` объединяет квоты
  покрытия по фазам, дифференциальные компараторы наборов строк и ошибок,
  детерминированные часы/планировщики/журналы, фаззеры `PropertyMutator` и
  байтовые векторы; `token_kind_api/{kind, properties}` категоризирует 13
  классов токенов лексера SQL и байтовые диапазоны; а
  `tokenizer_interface_api/{method, token}` моделирует режимы `xTokenize` FTS5
  и потоки совмещённых токенов.
- **Поверхности трассировки v1/v2 (`trace`, `trace_v1_legacy`,
  `trace_v2_api`)** — `trace/{event, payload, handler}` объединяет битовые
  наборы `TraceMask`, типизированные полезные нагрузки stmt/profile/row/close и
  наблюдатели `TraceHandler`; `trace_v1_legacy/{kind, engine}` сохраняет
  устаревшие хуки `sqlite3_trace` / `sqlite3_profile`; а
  `trace_v2_api/{mask, callback, engine}` отслеживает переходы включения и
  отключения `sqlite3_trace_v2`, а также счётчики доставленных и отброшенных
  событий.
- **Триггеры, 2PC, операции отката и ограничения уникальности/FK
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  моделирует ограничения `BEFORE`/`AFTER`/`INSTEAD OF` для представлений и
  таблиц и видимость `OLD`/`NEW`; `two_phase_commit_api/{phase, coordinator}`
  управляет фазами фиксации нескольких БД с главным журналом и поджурналами и
  восстановлением после сбоев; `txn_rollback_ops/{mode, op, outcome}` кодирует
  блокировки `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` и исходы транзакций; а
  `unique_constraint_api/{kind, fk_action, constraint}` фиксирует семантику
  `PRIMARY KEY`/`UNIQUE`, пять ссылочных действий и проверки арности составных
  внешних ключей.
- **Стили блокировок Unix VFS, проверки взаимоблокировок unlock-notify и
  `UPDATE ... FROM` (`unix_vfs_lock_style`, `unlock_notify`,
  `update_from_api`)** — `unix_vfs_lock_style/{style, decision}` определяет
  блокировки `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` на основе возможностей
  файловой системы и переопределений `unix-none`;
  `unlock_notify/{request, engine}` ведёт графы ожидания, отклоняет
  непосредственные и транзитивные циклы кодом `SQLITE_LOCKED` (`6`) и
  пробуждает ожидающих при освобождении блокировки; а
  `update_from_api/{source, spec}` проверяет виды источников и отклоняет
  обновления целевой таблицы с самосоединением.

### Подсистемы UPSERT, моделей значений/VDBE, инвариантов, VFS/vtab, WAL2/контрольных точек и WHERE/окон {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Ещё двадцать три подсистемы на чистом Verum завершают поверхность каталога
`u..z`, охватывая UPSERT, UTF-16, VACUUM INTO, модели `sqlite3_value` и
регистров, чистые структурные инварианты, API версий/VFS/SHM, метаданные
представлений и виртуальных таблиц, планирование WAL2/кадров WAL/контрольных
точек, моделирование стоимости WHERE, пути Win32 VFS, оконные партиции и
кадры аргументов `xFilter`:

- **UPSERT, UTF-16, `VACUUM INTO` и модели `sqlite3_value` / регистров VDBE
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  моделирует цели и действия `ON CONFLICT`; `utf16_codec/{byte_order, codec}`
  кодирует/декодирует кодовые единицы `u16` в порядках LE/BE и переставляет
  пары; `vacuum_into_api/{mode, spec}` разделяет монопольную перестройку на
  месте и конкурентный `VACUUM INTO`; `value_api/{datatype, value, engine}` и
  `value_dup_api/{handle, registry}` предоставляют функции доступа
  `sqlite3_value_*` и дублирование с защитой от двойного освобождения; а
  `vdbe_register_model/{kind, flags, cell}` обеспечивает взаимоисключаемость
  битов владения буфером `MEM_*`.
- **Структурные инварианты и реестры версий/VFS/SHM (`verify`, `version_api`,
  `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  закрепляет упорядоченность/заполнение B-дерева, корректность заголовка файла,
  границы соединений/агрегаций, решётки тегов VDBE и инварианты восстановления
  WAL; `version_api/{identity, compile_option, engine}` обслуживает
  `sqlite3_libversion` и регистронезависимые опции компиляции `SQLITE_*`;
  `vfs_api/{entry, registry}` управляет регистрацией VFS и повышением VFS по
  умолчанию; `vfs_xshm_methods/{method, lock_op}` валидирует 8-слотовые
  диапазоны блокировок `SQLITE_SHM_*`; а `win32_vfs_paths/{kind, prefix}`
  обрабатывает префиксацию длинных путей Win32 сверх `MAX_PATH` (`\\?\` /
  `\\?\UNC\`).
- **Варианты представлений и метаданные/диспетчеризация виртуальных таблиц
  (`view_variants_api`, `virtual_column_api`, `vtab_collation`, `vtab_in`,
  `vtab_module`, `xfilter_argv_api`)** — `view_variants_api/{scope, spec}`
  отслеживает области видимости представлений `main`/`temp`/подключённых БД;
  `virtual_column_api/{kind, spec}` разделяет обычные, скрытые (`HIDDEN`) и
  вычисляемые столбцы `VIRTUAL`/`STORED`; `vtab_collation/{lookup, engine}`
  разрешает правила сортировки по ограничениям с откатом к `BINARY`;
  `vtab_in/{mode, registry}` отслеживает состояния `sqlite3_vtab_in`
  (запрос/фиксация/откат); `vtab_module/{method_set, version}` валидирует
  обязательные слоты виртуальных таблиц и согласованность `iVersion` 1–4; а
  `xfilter_argv_api/{slot, frame}` проверяет кадры проталкивания
  `LIMIT`/`OFFSET`.
- **Двухслотовый режим WAL2, разметка кадров WAL и планы контрольных точек
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** —
  `wal2_mode_api/{slot, engine}` координирует ротацию `wal-0`/`wal-1` с одним
  писателем и сброс контрольных точек;
  `wal_frame_layout/{constants, file_header, frame_header}` валидирует
  32-байтовые заголовки файлов, 24-байтовые заголовки кадров, сигнатуры,
  размеры страниц и соли; а `walblock/{mode, result, engine}` строит пошаговые
  планы для контрольных точек `PASSIVE`, `FULL`, `RESTART` и `TRUNCATE`.
- **Термы планировщика WHERE, логарифмическая модель стоимости и оконные
  партиции (`where_clause_term_api`, `where_loop_cost_model`,
  `window_partition_api`)** — `where_clause_term_api/{operator, term, clause}`
  классифицирует термы, пригодные к индексному поиску (sargable), области
  курсоров и равенства соединений; `where_loop_cost_model/{logest, loop_}`
  вычисляет логарифмические оценки стоимости с фиксированной точкой и
  доминирование циклов; а `window_partition_api/{boundary, runner}` определяет
  границы партиций и ведёт подсчёт строк в каждой партиции.

### Подсистемы аффинности, привязки, битовых векторов, ячеек B-дерева, changeset, контрольных точек, сортировки и фиксации {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Ещё двадцать две подсистемы на чистом Verum в каталоге `a..c` охватывают
аффинность типов SQLite, ограничения `ALTER TABLE`, хуки `ATTACH`/`DETACH` и
авторизатора, привязку параметров/blob/текста/zeroblob, битовые векторы
пейджера и заголовки ячеек B-дерева, политики применения и коды операций
changeset, диапазоны кадров контрольных точек, контрольные суммы файлов, слоты
клиентских данных, правила сортировки, функции доступа к происхождению столбцов
и UTF-16, уведомления двухфазной фиксации, каталоги опций компиляции и вывод
столбцов `CREATE TABLE`:

- **Аффинность, изменение схемы, `ATTACH`/`DETACH` и хуки авторизатора
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` реализует
  регистронезависимые правила аффинности SQLite §3.1, совместимость STRICT и
  приоритеты приведения; `alter_table_api/restriction` классифицирует отказы
  схемы при `ADD COLUMN` и `DROP COLUMN`; `attach_detach_api/{directive, engine}`
  обеспечивает проверку зарезервированных псевдонимов `main`/`temp`, лимиты
  подключения БД и регистронезависимый поиск; а
  `authorizer_api/{decision, engine}` моделирует блокирующие подготовку
  вердикты `SQLITE_OK`/`DENY`/`IGNORE` и состояние слота.
- **Привязка параметров, blob, текста и zeroblob (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` проверяет 32-битные размеры blob v1
  (`INT32_MAX`) и 64-битные размеры v2 и сопоставляет нарушения кодам
  `SQLITE_RANGE`/`MISUSE`/`TOOBIG`; `bind_parameter_api/{descriptor, table}`
  отображает параметры `?`/`?NNN`/`:name`/`@name`/`$name` в слоты с нумерацией
  от 1; `bind_text_v2/{spec, engine}` требует чётного числа байт для привязок
  UTF-16; а `bind_zeroblob/{spec, engine}` усекает отрицательные размеры v1 до
  blob нулевой длины и проверяет ограничения соединения `LimitBudget` для
  привязок v2.
- **Битовые векторы и разбор ячеек B-дерева (`bitvec_api`, `bitvec_test_api`,
  `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}` моделирует 512-байтовые
  (4096-битные) листья, 125-элементные хеш-узлы и повышение при 126 элементах во
  внутренние узлы; `bitvec_test_api/{bitvec, harness}` управляет расписаниями
  установки/очистки/сброса выровненного по байтам `PagerBitmap` со счётчиками
  дубликатов и промахов; а `btree_cell_parse_api/{cell_kind, parsed}` валидирует
  байты типа страницы (`0x0D`/`0x05`/`0x0A`/`0x02`), цепочки переполнения и
  структурные инварианты.
- **Политики/коды операций changeset, контрольные точки, контрольные суммы и
  клиентские данные (`changeset_apply_policy`, `changeset_op_codes`,
  `checkpoint_frame_range`, `cksm_file`, `client_data`)** —
  `changeset_apply_policy/{flags, policy}` отслеживает биты
  `SQLITE_CHANGESETAPPLY_*` и исходы по каждому конфликту;
  `changeset_op_codes/{conflict, row_op}` сопоставляет причины конфликтов (1–5),
  решения (`OMIT`/`REPLACE`/`ABORT`) и операции над строками
  (`INSERT`/`UPDATE`/`DELETE`); `checkpoint_frame_range/{range, session}`
  дренирует включительные диапазоны кадров с нумерацией от 1 через фазы
  копирования/синхронизации/усечения/завершения; `cksm_file/{status, engine}`
  выполняет проходы проверки резервных байт и повреждений
  `SQLITE_FCNTL_CKSM_FILE`; а `client_data/registry` хранит именованные слоты
  дескрипторов на соединение с деструкторами освобождения.
- **Правила сортировки, метаданные столбцов/UTF-16, вторая фаза фиксации, опции
  компиляции и столбцы по умолчанию `CREATE TABLE` (`collation_policy_api`,
  `column_origin`, `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`
  реализует `BINARY`, регистронезависимый по ASCII `NOCASE` и `RTRIM` с
  усечением конечных пробелов; `column_origin/{info, engine}` и
  `column_text16/{view, engine}` предоставляют метаданные происхождения столбцов
  и функции доступа к байтам/кодовым единицам UTF-16;
  `commit_phasetwo/{phase, engine}` отслеживает переходы состояний
  `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`);
  `compile_option_detail/{category, flags}` регистронезависимо индексирует
  известные флаги сборки `SQLITE_*`; а
  `create_table_default_cols/{implicit, infer}` обрабатывает псевдонимы
  `rowid`/`_rowid_`/`oid` и разрешение коллизий суффиксом `_N` для
  `CREATE TABLE ... AS SELECT`.

### Межбазовые ссылки, виртуальные таблицы CSV/dbpage/declare, дескрипторы БД, DQS, EQP/EXPLAIN, планировщики выражений и расширенные коды {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Двадцать одна дополнительная подсистема на чистом Verum завершает многофайловый
каталог `c..e`, охватывая межбазовое разрешение схем, объявления виртуальных
таблиц CSV/`sqlite_dbpage`/vtab, подсказки курсора, метаданные файловых
объектов и дескрипторов БД, освобождение памяти lookaside, значения по
умолчанию, отложенные внешние ключи, деструкторы привязок, строки в двойных
кавычках, планирование удаления модулей, форматирование
`EXPLAIN`/`EXPLAIN QUERY PLAN`, обратные вызовы строк exec, свёртку констант /
декорреляцию / индексацию / приоритеты выражений и проекцию расширенных кодов
результата:

- **Межбазовые ссылки, подсказки курсора, дескрипторы БД, файловые объекты и
  освобождение памяти (`cross_db_ref_api`, `cursor_hint_codes`,
  `database_file_object`, `db_handle`, `db_release_memory_api`)** —
  `cross_db_ref_api/{reference, resolver}` разрешает квалифицированные и
  неквалифицированные таблицы в порядке `main → temp → attached`;
  `cursor_hint_codes/{flag, hint}` кодирует биты поиска/массовой загрузки
  `BTREE_*` и подсказки диапазонов/флагов;
  `database_file_object/{handle, registry}` и `db_handle/{handle, engine}`
  предоставляют отображения схем на файлы и функции доступа
  `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`; а
  `db_release_memory_api/{lookaside, engine}` дренирует сегменты lookaside
  фиксированного размера вместе с освобождаемыми байтами кэша страниц.
- **Опции/защиты/объявления виртуальных таблиц и планы удаления модулей
  (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`, `drop_modules`)** —
  `csv_vtab_api/{options, schema}` моделирует опции разделителей и кавычек CSV
  и вывод `CREATE TABLE x(c0 TEXT, ...)`; `dbpage_vtab_api/{row, write_guard}`
  обеспечивает защиты записи для режима только для чтения, `writable_schema`
  страницы 1 и активной транзакции; `declare_vtab_api/{declaration, engine}`
  валидирует объявления виртуальных таблиц `CREATE`; а
  `drop_modules/{keep_list, plan}` разделяет зарегистрированные модули на
  множества сохранения и удаления вокруг `recommended_safe_keep`.
- **Значения по умолчанию, отложенные внешние ключи, деструкторы и строки в
  двойных кавычках (`default_value_api`, `deferred_fk_api`, `destructor_api`,
  `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`
  различает константы времени выполнения `CURRENT_*`, литералы и выражения,
  запрещённые в `ADD COLUMN`; `deferred_fk_api/{constraint_mode, violation_set}`
  отслеживает проверку внешних ключей на уровне оператора и при фиксации, а
  также счётчики ожидающих нарушений; `destructor_api/{kind, engine}` моделирует
  указатели `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` и учёт вызовов; а
  `double_quoted_string_api/{context, resolver}` обеспечивает защитные и
  устаревшие правила отката DQS, отклоняя устаревшие DQS в `PRAGMA`.
- **Вывод плана запроса / опкодов, обратные вызовы exec и расширенные коды
  результата (`eqp_node_emitter`, `exec_row_callback`, `explain_opcode_dump`,
  `extended_codes`)** — `eqp_node_emitter/{node, render}` отслеживает
  безопасную к циклам глубину узлов `EXPLAIN QUERY PLAN` и рендерит деревья с
  отступами `|--`; `exec_row_callback/{row, verdict}` проверяет арность строк
  обратного вызова и отображает ненулевые возвраты в `SQLITE_ABORT` (`4`);
  `explain_opcode_dump/{row, formatter}` форматирует восьмистолбцовые строки
  `EXPLAIN`, разделённые вертикальной чертой; а `extended_codes/{state, engine}`
  проецирует расширенные коды ошибок или маскирует их до первичного 8-битного
  кода при отключённом режиме.
- **Свёртка констант в выражениях, декорреляция, индексы по выражениям и
  приоритет операторов (`expr_const_folding`, `expr_decorrelation`,
  `expr_index_api`, `expr_precedence_api`)** —
  `expr_const_folding/{level, classify}` вычисляет четырёхуровневую
  полурешётку пересечения для свёртки констант и допустимость вынесения из
  цикла по строкам; `expr_decorrelation/{position, eligibility}` классифицирует
  вердикты декорреляции для полусоединений, антиполусоединений, скалярных
  подзапросов и подзапросов в `FROM`; `expr_index_api/{expr_key, spec}`
  разделяет обычные, смешанные и чисто выраженческие индексы; а
  `expr_precedence_api/{op, level}` кодирует 32 оператора выражений SQLite по
  11 уровням приоритета с левой, правой и отсутствующей ассоциативностью.

### Флаги VFS и однофайловые каталоги `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

Пять каталогов флагов VFS уровня L0 и тридцать четыре однофайловых каталога
`a..c` расширяют покрытие соответствия интерпретатора на битовые маски C-API
SQLite, переключатели PRAGMA, правила балансировки/поиска B-дерева, функции
доступа к параметрам/столбцам и вычислители выражений SQL:

- **Каталоги флагов VFS уровня L0 (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — кодируют `SQLITE_ACCESS_*`, классы размеров
  атомарной записи `SQLITE_IOCAP_*`, переходы повышения блокировок
  `SQLITE_LOCK_*` по §7.4, 8-слотовые `SQLITE_SHM_*` / округление областей до
  32 КиБ и битовые маски `SQLITE_SYNC_*`.
- **Каталоги агрегатов, привязки параметров, резервного копирования,
  автоинкремента и фильтров Блума (`aggregate_context_api/slot`,
  `aggregate_window_fn_api/hook`, `autoincrement_register_api/register_`,
  `backup_attach_api/init_spec`, `bind_clear_api/engine`,
  `bind_parameter_count_api/count`, `bind_parameter_index_api/lookup`,
  `bind_parameter_name_api/reverse`, `bind_pointer_destructor_api/slot`,
  `bloom_filter_api/spec`, `clear_bindings_api/clear`)** — закрепляют
  выделение слотов агрегатов, диспетчеризацию оконных функций
  `xStep`/`xFinal`/`xValue`/`xInverse`, монотонные верхние пределы
  `AUTOINCREMENT`, проверки дескрипторов инициализации резервного копирования,
  правила количества/индекса/имени/очистки/деструкторов указателей параметров
  и эвристики FPR фильтра Блума.
- **Балансировка и поиск B-дерева, задержки при занятости и виртуальная
  таблица `carray()` (`btree_balance_invariant/invariant_`,
  `btree_balance_strategy/strategy`, `btree_seek_op_codes/op`,
  `busy_retry_policy/schedule`, `carray_vtab_api/vtab`)** — проверяют семь
  инвариантов B-дерева, выбор стратегии `balance_quick`/`deeper`/`nonroot`,
  инверсии поиска `EQ`/`GE`/`LE`/`GT`/`LT`, 12-шаговое расписание обработчика
  занятости по умолчанию и проверки типов элементов и фильтров `carray()`.
- **Переключатели и размеры PRAGMA (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** —
  охватывают ASCII-сигнатуры `application_id` в формате BE по смещению 68,
  `auto_vacuum` для пустой БД, предупреждения планировщика
  `automatic_index`, расчёты `cache_size` в страницах/КиБ, свёртывание
  регистра ASCII в `LIKE`, `SQLITE_CORRUPT` (`11`) в `cell_size_check` и
  определение доступности `compile_options`.
- **Выражения SQL, функции доступа к столбцам, составной SELECT и действия
  при конфликтах (`between_op_api/rewrite`, `case_when_api/shape`,
  `char_fn_api/fn_`, `check_tri_valued_api/verdict`,
  `column_count_api/count`, `column_decltype_api/decltype`,
  `column_origin_name_api/trace`, `column_type_api/type_`,
  `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — охватывают трёхзначную логику
  `BETWEEN`/`CHECK` (`275`), допустимость NULL в `CASE`, арности
  `char`/`unicode`/`hex`/`unhex`, приведения количества/decltype/
  происхождения/типа столбцов, цепочки `UNION`/`INTERSECT`/`EXCEPT`, пропуск
  NULL в `concat_ws` и коды `ON CONFLICT` (`ROLLBACK`..`REPLACE`).

### Однофайловые каталоги `d..j` {#d-j-single-file-catalogue-subsystems}

Сорок однофайловых каталогов `d..j` расширяют покрытие соответствия
интерпретатора на интроспекцию соединений, конечные автоматы PRAGMA и режимов
журнала, валидацию DDL/FK, правила выражений и подсказок планировщика, а также
встроенные функции SQL/FTS5/JSON1:

- **Интроспекция соединения, ошибки и освобождение памяти
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — закрепляют фазы `sqlite3_data_count`, сброс
  грязных страниц `cacheflush`, имена файлов схем и причины режима только для
  чтения, пороги освобождения кэша на соединение, защиты записи `dbpage`, 13
  опкодов `SQLITE_DBSTATUS_*`, байтовые смещения ошибок SQL и поиск
  первичных/расширенных строк `errstr`, а также времена жизни указателей
  `sql`/`expanded_sql`/`normalized_sql`.
- **Переключатели PRAGMA, режимы журнала и инкрементальный vacuum
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** —
  охватывают обнаружение внешних фиксаций, контроль `foreign_keys` и
  ограниченного транзакцией `defer_foreign_keys`, рекомендации по
  фрагментации списка свободных страниц, ограничение шагов
  `incremental_vacuum(N)`, шесть профилей `journal_mode`, планирование
  переходов WAL/отката с эксклюзивной блокировкой и усечение
  `journal_size_limit` после фиксации.
- **DDL/DML, внешние ключи, представления и действия при конфликтах
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — тестируют разбор объявленных типов
  `(N, M)` с насыщением при переполнении, разбиение множеств сохранения
  `sqlite3_drop_modules`, проверки `DROP VIEW [IF EXISTS]`, 7-фазный порядок
  записи триггеров/внешних ключей, строки `PRAGMA foreign_key_check` и
  глаголы конфликтов `INSERT OR` (`1..5`).
- **Выражения, подсказки планировщика, литералы и хеширование идентификаторов
  (`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`,
  `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`,
  `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`,
  `index_scan_hint_api/flag`)** — валидируют единицы и модификаторы
  даты/времени, аффинность выражений по §4.2 и приоритет переноса `COLLATE`,
  стратегии материализации подзапросов `IN`, стражи классов хранения
  REAL и INTEGER, регистронезависимую по ASCII `HashTable`, подсказки
  `INDEXED BY`/`NOT INDEXED` и битовые маски подсказок сканирования.
- **Функции SQL, агрегаты JSON, FTS5 и виртуальные таблицы
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — охватывают
  спецификаторы `printf`/`format` `%q`/`%Q`, 13 вспомогательных обратных
  вызовов FTS5 и рендеринг совпадений `offsets()`, значения по умолчанию и
  направления `generate_series`, сведение `LIKE`/`GLOB` к индексным
  диапазонам, трёхзначную `iif()` и аккумуляторы
  `json_group_array`/`json_group_object` с подтипом `'J'` (`0x4A`).

### Однофайловые каталоги `j..r` {#j-r-single-file-catalogue-subsystems}

Сорок однофайловых каталогов `j..r` расширяют покрытие соответствия
интерпретатора на семантику слияния и обхода JSON1, правила NULL, чисел и
упорядочивания в SQL, переключатели долговечности и изоляции PRAGMA, бюджеты
пейджера, кэша и mmap, а также контракты C-API открытия, подготовки и режима
только для чтения:

- **JSON1, ключевые слова, операторы SQL и вспомогательные функции NULL/чисел
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — охватывают вердикты merge-patch по RFC 7396, 8-столбцовые обходчики
  `json_each`/`json_tree`, 147 ключевых слов SQLite и рекомендации по
  экранированию кавычками, валидацию `LIKE ESCAPE`, защиту от переполнения
  `LIMIT`/`OFFSET`, вычисление `IS`/`IS DISTINCT FROM` и
  `NULLIF`/`COALESCE`/`IFNULL`, приведения аффинности NUMERIC и разбор
  десятичных/`0x`/`0b`/экспоненциальных литералов.
- **Правила сортировки, упорядочивание, байтовые длины и встроенные функции
  ГПСЧ (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — валидируют
  побайтовое свёртывание регистра ASCII `NOCASE` в сравнении с локальными
  политиками ICU, ширины сериализованных типов `octet_length()` (включая
  8-байтовую границу `Int64.MIN`), проверки `ORDER BY` `NULLS FIRST`/`LAST` и
  индексов столбцов, пороги инициализации и переинициализации
  `sqlite3_randomness`, а также ограничение диапазона
  `random()`/`randomblob(n)`.
- **Шлюзы PRAGMA, переключатели и политики долговечности
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — тестируют
  перезаписи `legacy_alter_table`, версии формата схемы `1..4`, WAL без SHM и
  отложенные переключения `locking_mode`, ограничения выборки `analysis_limit`,
  отложенные на границу транзакции переключения `foreign_keys`, битовые маски
  `optimize`, шлюзы `query_only` с `SQLITE_READONLY` (`8`), уровни
  долговечности `synchronous` `OFF`..`EXTRA` и правила разделяемого кэша/WAL
  для `read_uncommitted`.
- **Память, кэш страниц, mmap, регулировка резервного копирования и отложенная
  запись (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — закрепляют раздельную маршрутизацию
  малых/больших слотов lookaside, округление до размера страницы и потолки
  `mmap_size`, регулировку темпа и расчёты ETA в `sqlite3_backup_step`,
  количество страниц `cache_size` при `-2000` КиБ, проверку степени двойки для
  `page_count` (`512..65536`) и бюджеты отложенной записи по алгоритму корзины
  токенов.
- **Флаги открытия/подготовки, мьютексы, тики прогресса и режимы только для
  чтения (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — охватывают 14 классов `SQLITE_MUTEX_*`,
  11 флагов `SQLITE_OPEN_*` и проверки конфликтов режимов, обход хвоста SQL с
  комментариями и пробелами, флаги закрепления `SQLITE_PREPARE_*`, тики
  `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 расширенных кодов
  `SQLITE_READONLY_*` и разрешение резервного режима `-shm` только для чтения.

### Однофайловые каталоги `r..z` {#r-z-single-file-catalogue-subsystems}

Заключительные шестьдесят четыре однофайловых каталога `r..z` завершают
покрытие соответствия интерпретатора по всей поверхности каталогов
`core.database.sqlite.native`:

- **Триггеры, PRAGMA, долговечность и настройки temp/WAL
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — закрепляют ограничения глубины
  рекурсивных триггеров (`SQLITE_TOOBIG = 18`), инвалидацию `u32`
  schema-cookie, режимы `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), риски
  `synchronous` для WAL/журнала отката, разрешение хранилища `temp_store`,
  миграции `user_version` по смещению 60, экономию при усечении `VACUUM` и
  сбросы `wal_autocheckpoint` на 1000 кадров.
- **Жизненный цикл операторов, scanstatus, телеметрия и состояние транзакций
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — тестируют 8 опкодов
  `SQLITE_SCANSTAT_*` и 9 опкодов `SQLITE_STMTSTATUS_*`, проверки состояния
  busy/expired/EXPLAIN/readonly операторов, классификаторы errno для POSIX и
  Windows, 64-битные счётчики изменённых строк с 32-битным насыщением, маски
  `SQLITE_TRACE_*`, повышения `txn_state` по нескольким схемам и области
  видимости баз данных для `update_hook`.
- **Планировщик, статистика, подзапросы, сортировщики и подпрограммы VDBE
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — валидируют снимки до/после `RETURNING`,
  обратные индексные сканирования, проходы сброса на диск и K-путевого слияния
  сортировщика, строки и blob-выборки `sqlite_stat1`/`sqlite_stat4`, баланс
  приостановки/возобновления сопрограмм, стратегии разворачивания/материализации/
  сопрограмм для подзапросов, блокировщики усечения `DELETE`, разворачивание
  `UNION ALL` и стеки вызовов подпрограмм VDBE.
- **Значения, кодировки, строители, функции SQL и параметры URI
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — охватывают
  поиск `regexp(pattern, subject)`, подтипы `'J'`/`'B'` и `SUBTYPE_NOCHANGE`,
  типы сериализации записей `0..13+`, семантику `sqlite3_str` для UTF-8 и
  `TOOBIG` (`18`), `string_agg`, строгие декодеры `Int64` и параметров URI,
  `unixepoch()`, валидацию UTF-8 по RFC 3629, теги аудита `frombind` и
  типизированное сопоставление `value_pointer`.
- **Конфигурация C-API, авторизация, снимки, часы/ГПСЧ VFS и zeroblob
  (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — закрепляют 33 кода
  действий авторизатора, устаревшие обёртки разделяемого кэша и мягкого лимита
  кучи, сравнение солей снимков WAL, 20 переключателей `SQLITE_DBCONFIG_*`
  (`1000..1019`), форматирование версии `3045002`, VFS
  `xCurrentTimeInt64`/`xRandomness`/`xSleep` и области материализации
  `zeroblob`.
- **Протоколы виртуальных таблиц, опкоды управления файлами и барьеры SHM
  (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — валидируют
  16 опкодов `SQLITE_INDEX_CONSTRAINT_*`, режимы `DISTINCT` `0..3`, потоковые
  `vtab_in_first`/`_next`, действия пропуска `vtab_nochange`, перегрузки
  `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`,
  классификацию `xUpdate`, 40 опкодов `SQLITE_FCNTL_*` и барьерное ограждение
  `MoSeqCst` с двойной проверкой для `xShmBarrier`.

## Как проходит INSERT (снизу вверх) {#how-an-insert-flows-bottom-up}

Чтобы точно закрепить, «что на самом деле делает движок»:

1. **L7** получает `db.execute("INSERT INTO t VALUES (1)")`. Шлюз
   возможностей проверяет, что соединение имеет `CmWrite` или `CmAdmin`.
2. **L6** обращается к кэшу подготовленных операторов; если SQL не
   кэширован, вызывает `compile(sql)` на **L5**.
3. **L5.lexer** токенизирует `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`,
   `)`.
4. **L5.parser** собирает `SqlStatement.SInsert(InsertStmt { … })` в AST.
5. **L5.resolver** привязывает `t` к идентификатору таблицы в кэше схемы,
   разрешает типы столбцов, применяет сродство к литералу `1`.
6. **L5.planner** выбирает «путь по rowid» (для вставки одного литерального
   значения индекс не нужен) и формирует небольшой план.
7. **L5.codegen** порождает `VdbeProgram` из опкодов, включая
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** инициализирует курсоры из соединения; **L4.interpreter**
   выполняет `step()` до получения `Done` или `ExecError`.
9. **L4.opcodes** (`Insert`) записывают в хранилище строк курсора либо, для
   курсоров на базе страниц через `cursor_btree_bridge`, вызывают `op_insert` на
   материализованной листовой странице (возвращая ошибку вместо расщепления, если
   лист переполнится).
10. При сохранении на диск грязные страницы проходят через **L1.page_cache**,
    **L1.pager** (кадр WAL или журнал отката) и **L0.posix_vfs**
    (`pwrite` + `fsync`) при фиксации транзакции.
11. **L4** возвращает `Done` в **L6**, который записывает позиции курсоров и
    ожидающие записи строк обратно в соединение.
12. **L7** отображает `Done` в `Result.Ok(())`.

Если на уровнях L1..L4 происходит какой-либо сбой, ошибка всплывает как
`ExecError(code, msg)`, оборачивается на L6 в `StmtError`, а L7 выводит её
наружу как `SqliteApiDbError.DbStmtError(_)` (или один из более специфичных
вариантов L7, если код соответствует известному классу —
`SqliteApiDbError.DbConstraint`, `SqliteApiDbError.DbBusy`,
`SqliteApiDbError.DbReadonly`). Слой адаптера в `core.database.sqlite.error`
отображает эти внутренние варианты L7 на общие варианты Spindle
`DbError.Adapter` и `DbError.QueryFailed`.

### Возможности формирования ключей шифрования {#encryption-kdf-capabilities}

Шифрование на уровне страниц в `core.database.sqlite.native.encryption.kdf` отделяет **семантическую поддержку KDF** от полноты архива:

| Алгоритм | Конструктор | `capability()` | Поведение `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Копирует переданный вызывающим кодом ключ, соответствующий `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Формирует ключ с помощью RFC 8018 PBKDF2-HMAC-SHA256 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Проверяет границы параметров и возвращает `KdfError.KeUnsupported(...)` без скрытого отката |

Вызывайте `supported_kdf_names()` или `kdf_capability_by_name(&name)` перед открытием зашифрованной базы данных, когда предоставляете вызывающему коду выбор KDF:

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

Соседние модули в `core.database.sqlite.native.encryption` охватывают выбор страниц, ротацию ключей и кадрирование AEAD:

- **`encryption.policy`** — `EncryptionPolicy` с помощью `should_encrypt` выбирает, шифровать ли все страницы (`EpEncryptAll`), пользовательские страницы `>= 2`, оставляя заголовок SQLite на первой странице читаемым (`EpUserPagesOnly`), или не шифровать ни одной страницы (`EpNone`).
- **`encryption.key_ring`** — `KeyRing` отслеживает активный и исторический ключевой материал при ротациях: `install` закрывает окно действия предыдущего активного ключа и возвращает монотонный `key_id`, `lookup` разрешает исторические ключи для расшифровки во время ротации, а `retire` удаляет только исторические ключи, отказываясь выводить из обращения текущий активный ключ.
- **`encryption.cipher`** — реализации `PageCipher` включают `null_cipher()` (сквозная передача с нулевыми накладными расходами), `aes_gcm_cipher(key)` (AES-256-GCM) и `chacha20_cipher(key)` (ChaCha20-Poly1305); оба шифра оформляют страницы как `nonce (12B) || ciphertext || tag (16B)` и сообщают `CeAuthFailure` при неверных ключах или изменённых байтах и `CeMalformedPage` при усечённых кадрах.

## Стратегия тестирования по уровням {#testing-strategy-per-layer}

| Уровень | Дымовые (typecheck-pass) | Тесты выполнения | Тесты свойств | Дифференциальные против C-SQLite |
|---------|--------------------------|------------------|---------------|----------------------------------|
| L0 | ✓ (каталоги по методам VFS) | ✓ `memdb_open_write_read.vr` | каркас создан, обвязки пока нет | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (одна страница); многостраничный переведён в typecheck-pass (производительность интерпретатора) | векторы воспроизведения журнала | — |
| L2 | ✓ (varint, сродство, сортировка, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | обратимость varint | байтовые векторы против C |
| L3 | ✓ | — | каркас создан | — |
| L4 | ✓ (по опкодам) | — | — | — |
| L5 | ✓ (по возможностям SQL) | — | — | Межреализационные дифференциальные фикстуры SQL против C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Сравнение наблюдаемых результатов {#comparing-observed-results}

Дифференциальный компаратор принимает два значения `RunResult` и режим
сравнения. Режим точных строк сохраняет порядок. Эквивалентность множеств
строк допускает перестановку и требует одинаковой кратности для каждой
строки. Сравнения классов ошибок требуют, чтобы оба выполнения сообщили
ожидаемый класс ошибки.

Для сравнения побочных эффектов постройте наблюдение с помощью
`side_effect(changes, last_insert_rowid, pragmas_after)`. Каждый
`pragma_state(name, value)` записывает одну наблюдаемую настройку.
Компаратор проверяет оба счётчика, а также наблюдаемые имена и значения,
включая повторяющиеся наблюдения. Изменение одной настройки вызывает
несоответствие даже тогда, когда количество наблюдений остаётся прежним.

### Сборка библиотеки {#building-the-library}

Предкомпилятор стандартной библиотеки проверяет выбранные исходные модули и
понижает тела методов в соответствии со строгой политикой VBC. Неразрешённая
ссылка в библиотечном методе должна быть исправлена в модуле, объявляющем
вызов. Неудачная семантическая проверка препятствует публикации архива
библиотеки.

## Смотрите также {#see-also}

- [`core.database`](./database) — обзор фреймворка Spindle, уровни возможностей,
  пулы соединений и публичный API SQLite.
- [`core.database.postgres`](./database-postgres) — драйвер PostgreSQL на чистом Verum.
- [`core.database.mysql`](./database-mysql) — драйвер MySQL 8 на чистом Verum.
- Страж именования каталогов — CI-тест, который обходит
  `core/database/sqlite/native/` при каждом запуске и предотвращает затенение
  имён стандартной библиотеки внутри каталогов
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
