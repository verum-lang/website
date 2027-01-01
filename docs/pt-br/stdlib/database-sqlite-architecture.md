---
title: "Loom — Análise aprofundada do motor SQLite"
description: "Arquitetura por camadas de core.database.sqlite.native — do VFS à API pública, com detalhamento por módulo, fluxo de dados e invariantes de camada."
status: partial
status_detail: "Anel 5 (domain). As camadas nativas L0 a L7 do SQLite possuem cobertura de conformidade no interpretador em l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} e nos subsistemas alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} e window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit}; a persistência completa de paginador multipágina, a recuperação em disco ao vivo e a validação diferencial SQL entre motores permanecem parciais."
sidebar_position: 2
locale: "pt-br"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/pt-br/docs/stdlib/database-sqlite-architecture"
---

# Loom — Análise aprofundada do motor SQLite {#loom-sqlite-engine-deep-dive}

Esta página complementa a visão geral de alto nível em [`core.database`](./database)
com uma dissecação camada por camada de cada módulo em
`core/database/sqlite/native/l*`. Use-a como guia de leitura ao se
familiarizar com o motor em si (em oposição à superfície dos catálogos).

O design divide-se em oito camadas, de L0 a L7, com duas regras
firmes: cada camada depende apenas das camadas abaixo dela, e cada
camada possui exatamente uma fronteira ascendente estável. Os catálogos
ficam *ao lado* do motor — são especificações tipadas consumidas pela
camada detentora do recurso correspondente, não parte da cadeia de chamadas.

A divisão em camadas (recapitulada aqui para que você não precise de
nenhuma referência externa):

| Camada | Responsabilidade | Contrato ascendente para a camada acima |
|--------|------------------|-----------------------------------------|
| L0 | VFS — abertura de arquivo / pread / pwrite / fsync / bloqueio | E/S de página em nível de byte sobre um arquivo virtual |
| L1 | Paginador — cache de páginas, modo de diário (rollback ou WAL), CRC | handles tipados `PageFrame` com garantias de soma de verificação |
| L2 | Codec de registros — varint, layout colunar, afinidade de tipos | codec de cabeçalho `SerialType` + regras de afinidade/colação |
| L3 | Árvore B — páginas de índice, balanceamento, varredura por intervalo | `Btree` + `BtreeCursor` + auxiliares de layout de célula/página |
| L4 | VDBE — interpretador de bytecode, arquivo de registradores | fluxo de `Opcode` (`VdbeProgram`) → fluxo de linhas |
| L5 | Compilador — SQL → programa VDBE | `VdbeProgram` a partir de `Text` SQL |
| L6 | Sessão — estado multi-instrução, pontos de salvamento, ganchos | visão `SqliteNativeConnection` no escopo da sessão |
| L7 | API Pública — `Database`, `PreparedStatement` | a superfície à qual todo usuário se vincula |

## Visão geral {#bird-s-eye}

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

Leia de cima para baixo para entender «qual é a superfície pública» e
de baixo para cima para entender «o que um INSERT realmente faz». O
restante deste documento percorre as camadas de baixo para cima porque
é nessa ordem que as garantias se compõem.

## Início rápido {#quick-start}

Exercite diretamente o VFS em memória da camada L0 (`memdb_vfs`) em conjunto com a codificação varint da camada L2 (`varint`) e a inferência de afinidade de tipos §3.1 do SQLite (`affinity`):

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: codifica um rowid varint de 64 bits e infere as afinidades de coluna do SQLite.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: grava o varint codificado em um arquivo VFS em memória e faz a leitura de volta.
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

## L0 — sistema de arquivos virtual {#l0-virtual-filesystem}

**Responsabilidade.** Ocultar o sistema operacional por trás de um
protocolo mínimo de armazenamento durável de bytes. Tudo acima de L0
conversa exclusivamente com `VfsProtocol`. Esta camada NÃO conhece
páginas, transações nem SQL — apenas arquivos e bytes.

**Módulos em `core/database/sqlite/native/l0_vfs/`**

| Arquivo | Finalidade |
|---------|------------|
| `vfs_protocol.vr` | A definição do protocolo `VfsProtocol` (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`), além do campo de bits `OpenFlags`, do enum `AccessKind` e de `VfsError` |
| `file_vfs.vr` | Implementação síncrona compartilhada de VFS respaldada por arquivo que sustenta os adaptadores de plataforma |
| `posix_vfs.vr` | Backend Linux e macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); reexporta `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` sobre `core.sys.common` e módulos de chamada de sistema/`libSystem` da plataforma |
| `win32_vfs.vr` | Backend Windows (`@cfg(target_os = "windows")`); reexporta `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` |
| `memdb_vfs.vr` | Implementação puramente em RAM para bancos `:memory:` e execuções de DST. Armazenamento em blocos alinhados a páginas; determinístico |
| `mock_vfs.vr` | Backend de injeção de falhas (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — usado por testes de simulação determinística |
| `locking.vr` | A máquina de estados de bloqueio em nível de arquivo de cinco estados do SQLite (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE), além dos deslocamentos de bytes conhecidos `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Segmentos de índice WAL locais ao processo com mapeamento de regiões e bloqueios consultivos |
| `clock.vr` | Superfícies `xCurrentTime` / `xCurrentTimeInt64`; consulte o catálogo `vfs_xcurrenttime_api` |
| `registry.vr` | Registro de VFS nomeado (`sqlite3_vfs_register`); resolve a cadeia de VFS no momento da abertura |
| `mod.vr` | Reexportações públicas |

`ShmSegment.map(index, size, extend)` retorna uma fatia mutável de uma
região de 32 KiB. Uma nova região é preenchida com zeros. Assim que a
fatia sai de escopo, mapear o mesmo índice novamente revela os bytes
escritos por meio dela. Um índice ausente com `extend=false` retorna
`NotFound`. Ambas as implementações de segmento mantêm suas regiões na
memória do processo. `MappedFileShm` também registra o caminho do VFS.

**Fronteira ascendente.** `SqliteFile` (um handle de arquivo aberto)
mais a instância de `VfsProtocol`. L1 adquire ambos no momento da
abertura da conexão e os mantém durante todo o tempo de vida da conexão.

**Invariantes.**
- Um handle de arquivo nunca sobrevive à sua instância de VFS.
- As transições de bloqueio seguem a sequência linear em `locking.vr`;
  saltos ilegais (ex.: `SHARED → EXCLUSIVE` diretamente) retornam
  `Result.Err(VfsError { kind: InvalidArgument, ... })`.
- `xRandomness` deve produzir bytes não determinísticos para uso em
  produção; o catálogo `vfs_xrandomness_api` classifica as fontes por
  qualidade para que o `PosixVfs` de produção rejeite entropia simulada
  ou de baixa qualidade.

**Verificações smoke em tempo de execução.**
- `memdb_open_write_read` — abre um arquivo em memória, escreve 128 bytes
  no deslocamento 0 e no deslocamento 4096, lê ambos de volta byte a byte
  e fecha.

## L1 — paginador (ator) {#l1-pager-actor}

**Responsabilidade.** Transformar o armazenamento bruto de bytes em
*páginas* transacionais duráveis. Detém o cache de páginas, o diário WAL
ou de rollback e o laço de checkpoint. Tudo acima de L1 enxerga páginas —
nunca bytes.

**Módulos em `core/database/sqlite/native/l1_pager/`**

| Arquivo | Finalidade |
|---------|------------|
| `pager.vr` | Superfície pública — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | O paginador executa como um ator supervisionado. Leitores concorrentes compartilham um snapshot; escritas serializam-se pela caixa de entrada |
| `page_cache.vr` | Cache LRU de buffers de página próprios. Marcas de geração invalidam entradas obsoletas. Páginas fixadas e páginas sujas atuais permanecem residentes até poderem ser liberadas. |
| `db_header.vr` | O cabeçalho de arquivo de banco de dados SQLite de 100 bytes (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, `application_id` no deslocamento 68, `user_version` no deslocamento 60 etc.). Os deslocamentos vinculam-se aos catálogos `application_id_pragma` e `user_version_pragma` |
| `recovery.vr` | Detecção de hot-journal e rollback na abertura da conexão. Consulte o catálogo `hot_journal_detector` |
| `checkpointer.vr` | Laço de checkpoint no modo WAL. Executa como ator irmão com contrapressão via profundidade da caixa de entrada |
| `savepoint.vr` | Contabilidade de SAVEPOINT / RELEASE / ROLLBACK TO dentro do paginador |
| `snapshot.vr` | Implementação de sqlite3_snapshot_get / _open; conecta-se a `snapshot_get_open_api` |
| `wal_index.vr` | Seções hash de índice WAL `.shm` em memória, cabeçalhos em cópia dupla, marcas de leitor e rastreamento limitado de backfill |
| `wal_page_arena.vr` | Arena `PageSlab` marcada por geração e `PageHandleMap` para buffers de página do WAL |
| `wal_reader.vr` | Consulta de quadros WAL limitada a snapshot e verificação de soma de verificação |
| `wal_state.vr` | Transições de estado de contagem de quadros, salt e backfill do WAL |
| `wal_writer.vr` | Anexação de quadros WAL, publicação de commit em `WalIndex`, reinicialização com rotação de salt e truncamento |
| `wal_pager.vr` | Paginador respaldado por WAL combinando buffer read-your-writes, snapshots congelados de leitores e drenagem via `CheckpointMode` para o paginador base |
| `wal_actor_bridge.vr` | Ponte de mensagens `WalPagerActor` (`wal_pager_apply`, `wal_pager_apply_batch`) expondo `WalPager` sob o protocolo de ator do paginador |
| `dst_wrapped_pager.vr` | Injetor de falhas guiado por agenda `DstWrappedPager` (`FaultDiskFull`, `FaultPowerLoss` terminal) e gancho de reabertura pós-falha |
| `vfs_injection.vr` | Fábrica `VfsInjection` (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) para selecionar o VFS subjacente na abertura do paginador |
| `journal/wal.vr` | Soma de verificação e formato de fio do WAL. Um cabeçalho de arquivo de 32 bytes precede os quadros, cada um com um cabeçalho de 24 bytes e uma página de dados. |
| `journal/rollback.vr` | Layout do diário de rollback — codificado conforme `journal_header_api` |
| `mod.vr` | Reexportações públicas |

As cifras de página em `native.encryption.cipher` usam uma chave de 32 bytes.
AES-256-GCM e ChaCha20-Poly1305 codificam um nonce de 12 bytes, os bytes
cifrados da página e uma tag de autenticação de 16 bytes. A decifragem
retorna `CeAuthFailure` para uma chave incorreta ou tag alterada, e
`CeMalformedPage` para um quadro curto demais para conter o nonce e a tag.
A cifragem deriva o nonce a partir do número da página. Reescrever a mesma
página sob a mesma chave reutiliza esse nonce, portanto esses construtores
exigem uma chave nova para tal reescrita.

**Acesso a páginas.** `pager_read` retorna um `PageFrame` próprio. Use
`page_number()`, `bytes()` e `is_dirty()` para inspecionar um quadro. Para
substituir uma página, passe `PageFrame.new(number, data)` para
`pager_write`. As escritas alcançam o arquivo do banco de dados durante
`pager_flush` ou `pager_commit`.

**Invariantes.**
- Um quadro retornado por uma leitura é dono de sua imagem de página.
  Substituições posteriores no cache e checkpoints preservam os bytes
  naquele quadro.
- A assinatura mágica do WAL seleciona palavras de entrada little-endian
  ou big-endian para duas somas rolantes de 32 bits. A recuperação verifica
  os primeiros 24 bytes do cabeçalho do arquivo, depois os primeiros oito
  bytes de cada cabeçalho de quadro e o conteúdo de sua página. Um escritor
  reaberto retoma no último commit verificado. [Formato de arquivo WAL do SQLite](https://www.sqlite.org/fileformat2.html#walformat)
- A detecção de hot-journal executa antes da primeira leitura em cada abertura.

**Catálogos que fixam o comportamento.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — codec de registros {#l2-record-codec}

**Responsabilidade.** Codificar/decodificar o formato de registro de linha
do SQLite. Lê uma sequência de bytes e produz uma lista de valores tipados
de registrador; escreve-os de volta.

**Módulos em `core/database/sqlite/native/l2_record/`**

| Arquivo | Finalidade |
|---------|------------|
| `record.vr` | O analisador/construtor de cabeçalho de registro; códigos de tipo prefixados por varint seguidos pelos bytes brutos de carga útil |
| `varint.vr` | Codec de varint do SQLite (1..9 bytes; continuação por bit alto). Testado em ida e volta contra vetores do C-SQLite em `varint_roundtrip.vr` |
| `affinity.vr` | Classificador de afinidade de tipos (TEXT / NUMERIC / INTEGER / REAL / BLOB); espelha o catálogo `affinity_matrix_api` |
| `type_coercion.vr` | Conversão implícita orientada por afinidade (TEXT→NUMERIC para aritmética; INTEGER→TEXT para concatenação); classificador de 7 vias |
| `collation.vr` | Estrutura de registro `Collation` (`CollationKind`, `UserCollationFn`, `CollationRegistry`); inclui BINARY, NOCASE, RTRIM na árvore |
| `strict.vr` | Imposição de tipo de coluna em tabelas STRICT; rejeita valores que não correspondam ao tipo declarado |
| `mod.vr` | Reexportações públicas |

**Fronteira ascendente.** `SerialType`, `RecordError`, `encode_record_header`
e `decode_record_header` (além de classificadores de varint, afinidade, colação
e tipo estrito) — L3 e L4 armazenam e decodificam cargas úteis de registro dentro
de células de árvore B.

**Invariantes.**
- Ida e volta: `decode_record_header(encode_record_header(ts))` recupera `ts`
  para toda `List<SerialType>` válida (coberta pela suíte de propriedades de
  registros L2).
- O varint nunca produz uma codificação maior que 9 bytes; nunca menor
  que o mínimo canônico.
- O modo estrito rejeita um valor se e somente se a coerção de afinidade
  o teria alterado.

**Catálogos que fixam o comportamento.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — árvore B {#l3-b-tree}

**Responsabilidade.** Organizar páginas em estruturas ordenadas por chave.
Detém cursores que percorrem para frente / para trás / buscam por chave,
além do algoritmo de balanceamento que divide e mescla páginas na
inserção/remoção.

Módulos selecionados em `core/database/sqlite/native/l3_btree/`

| Arquivo | Finalidade |
|---------|------------|
| `comparator.vr` | Compara rowids de 64 bits com sinal e localiza uma chave ou sua posição de inserção em uma página |
| `btree.vr` | Superfície pública não genérica `Btree` — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Operações de alto nível `btree_seek`, `btree_insert_at_cursor` e `btree_delete_at_cursor` sobre páginas materializadas de `PageStore` |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (a ponte de leitura/escrita de linha `op_insert`/`op_delete`/`op_column`/`op_rowid` reside em `l4_vdbe/cursor_btree_bridge.vr`) |
| `cursor_seek.vr` | Descida da raiz até a folha, busca binária de células e navegação para frente/trás na árvore de páginas |
| `page_layout.vr` | O formato de página de 4 tipos de célula: tabela-folha (0x0D), tabela-interior (0x05), índice-folha (0x0A), índice-interior (0x02) |
| `balance.vr` | O balanceador de 3 estratégias (Quick / Deeper / Nonroot) conforme `btree_balance_strategy` |
| `overflow.vr` | Cadeia de estouro (overflow) de carga útil de célula. Os limiares min/max-local correspondem à fórmula da especificação |
| `record_compare.vr` | Comparador de registros binário, NOCASE, RTRIM e DESC seguindo a ordenação de classes de armazenamento do SQLite |
| `integrity.vr` | Verificações estruturais em uma página de árvore B e uma verificação separada da cadeia de lista livre |
| `mod.vr` | Reexportações públicas |

`check_page(page_no, page_bytes, page_start)` relata o número da página
para um cabeçalho ou array de ponteiros truncado, um deslocamento de
cabeçalho inválido ou um ponteiro de célula fora da região de conteúdo
declarada. Um tipo de página desconhecido retém seu byte bruto. O array
de ponteiros está em ordem de chave, portanto seus deslocamentos físicos
podem aumentar ou diminuir. `check_tree` verifica a página raiz fornecida.
`check_freelist` percorre a cadeia de troncos da lista livre e compara sua
contagem com o comprimento declarado.

**Fronteira ascendente.** `BtreeCursor` — uma posição com estado dentro de uma
árvore B; opaca para o VDBE exceto por meio das funções auxiliares de cursor e
da ponte L4.

`binary_search_cells` recebe a contagem de células de uma página ordenada,
um alvo e um callback que lê a chave da célula em um índice. Em um acerto,
retorna esse índice com `Equal`. Em um erro, retorna a primeira célula maior
com `Greater`, ou a contagem de células com `Less` se o cursor pertencer
após o fim. Uma página vazia retorna índice zero com `Less`.

`materialize_page(bytes, db_header_offset, budget)` lê as células em uma
página de árvore B. Construa `budget` com
`compute_local_payload_budget(page_size, reserved)` usando os valores do
cabeçalho do banco de dados. Use o deslocamento 100 para a página um e 0
para outras páginas. O codec verifica a geometria fornecida e retém os
bytes reservados ao final de cada página física.

`op_column` lê o registro de tabela ou índice selecionado por meio do
armazenamento de páginas do cursor. Ele segue páginas de estouro, respeita
os bytes reservados no rodapé e decodifica texto com a codificação UTF-8,
UTF-16LE ou UTF-16BE do cabeçalho do banco de dados. Um `NULL` SQL
armazenado permanece nulo em todas as colunas. Use `op_rowid` para ler o
identificador de linha com sinal de uma célula de tabela. Páginas ausentes,
registros malformados e posições inválidas do cursor retornam erros de
cursor.

`serialize_page` reempacota uma página materializada em seu tamanho de
página original. Para uma célula com carga útil em estouro, a célula
materializada contém os bytes armazenados naquela página e o ponteiro de
quatro bytes para a primeira página de estouro. Ler o restante do registro
exige percorrer a cadeia de estouro. A escolha do comprimento de carga útil
local depende tanto do tipo de página da árvore B quanto do tamanho útil de
página. [Formato de página B-tree do SQLite](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Uma raiz permanece em seu número de página existente quando sua altura muda.
`apply_balance_decision` move o conteúdo da árvore B para um filho alocado
ao crescer. Forneça o buffer da página de destino quando o banco de dados
usar espaço reservado. Na contração, a operação segue o único filho da raiz.
Se seu conteúdo couber na raiz, o resultado contém a raiz substituta e o
número da página filha a ser aposentada. Se não couber, o resultado não
contém alterações de página. As escritas e aposentadorias retornadas devem
ser aplicadas juntas em uma transação do paginador. O cabeçalho do banco de
dados na página um e os rodapés de página existentes permanecem em suas
localizações físicas. Uma extensão de VFS que mantenha somas de verificação
ou rodapés autenticados detém quaisquer alterações exigidas por esses rodapés.

As operações de cursor do VDBE `op_insert` e `op_delete` escrevem as células
codificadas de uma folha materializada. Inserções exigem uma célula completa
no formato em página do SQLite. Antes de substituir a página, o escritor
valida sua geometria, a posição do cursor e o espaço para o resultado. A
página um retém seu cabeçalho de banco de dados e cada página retém seu
rodapé reservado. Uma operação que exija divisão, irmão, atualização de
separador pai ou alteração na cadeia de estouro retorna um erro e deixa a
página armazenada intacta.

O design da árvore B possui estas invariantes.
- A profundidade da árvore B nunca excede `log_minfanout(table_size)`.
- Após `balance()`, todas as páginas folha possuem preenchimento ≥ min-local
  ou são raiz.
- As cadeias de estouro são acíclicas (verificadas por `l3_btree/overflow.vr`).
- A ordenação de células é total: `key(cell[i]) < key(cell[i+1])` conforme
  a colação da página.

**Catálogos que fixam o comportamento.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Responsabilidade.** Executar os programas em bytecode que L5 emite. Esta
é uma máquina virtual de registradores SSA;
`core/database/sqlite/native/l4_vdbe/opcode.vr` define seu conjunto de
instruções.

**Módulos em `core/database/sqlite/native/l4_vdbe/`**

| Arquivo | Finalidade |
|---------|------------|
| `program.vr` | O contêiner `VdbeProgram` compilado — array de opcodes, pool de constantes, mapa de parâmetros, descritores de cursor |
| `opcode.vr` | O enum `Opcode`. Cada variante carrega seu registrador operando/alvo de salto codificado inline |
| `register.vr` | O tipo de valor `Register` — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | A tabela de cursores por instrução — N slots indexados por `cur_idx`; faz ponte para os cursores de L3 via `cursor_table.vr` |
| `cursor_btree_bridge.vr` | Operações de cursor VDBE respaldadas por páginas (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) sobre `PageStore` de L3 |
| `cursor_btree_dispatch.vr` | Despachante de cursor com backend duplo (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) roteando `CskBtree` para `PageStore` e `CskEphemeral` para o armazenamento de linhas |
| `interpreter.vr` | O laço fetch-decode-execute baseado em passos. `step(&mut VdbeState) → StepResult` retorna `Done` / `Row` / `Yield` / `ExecError` |
| `optimizer.vr` | Otimização peephole em nível de bytecode; inerte atualmente |
| `mod.vr` | Reexportações públicas |

`ABS` preserva a classe de armazenamento de argumentos inteiros e reais.
Para texto e blobs, lê um prefixo decimal e retorna um real. Um argumento
sem prefixo numérico gera `0.0`. NULL SQL produz NULL. A magnitude de
`-9223372036854775808` excede o intervalo de inteiros com sinal, portanto
a instrução relata `integer overflow`.

As formas escalares de `min` e `max` retornam NULL se qualquer argumento
for NULL. Elas comparam números, texto e blobs na ordem de classes de
armazenamento do SQLite. Comparações entre inteiros e reais retêm todos os
64 bits inteiros. Quando valores comparam-se como iguais, `min` toma o
último argumento e `max` toma o primeiro. Por exemplo, `min(7, 7.0)`
retorna um real e `max(7, 7.0)` retorna um inteiro.

As funções escalares em `builtins.string_fns` preservam todo o intervalo
de 64 bits com sinal. Para um registrador inteiro contendo
`-9223372036854775808`, `sql_quote` retorna o texto decimal e `length`
retorna 20, incluindo o sinal de menos. Em `builtins.datetime_fns`,
`date_fn` renderiza o ano anterior ao ano zero como `-0001`. O formato `%Y`
em `strftime` conta o sinal dentro de sua largura de quatro caracteres e
renderiza esse ano como `-001`. Tanto `%s` quanto `unixepoch` resultam em
`-1` para `1969-12-31 23:59:59.750`.

O módulo autônomo `ssa.builder` constrói um grafo de fluxo de controle a
partir de instruções tipadas. O ID de valor zero é reservado, e o primeiro
valor novo tem ID um. Um valor expõe seu ID e seu tipo declarado por meio
de `id()` e `kind()`. `SsaProgram.value_count()` fornece o próximo ID de
valor. Um bloco aceita instruções phi em sua entrada, instruções comuns
em seu corpo e um terminador, de modo que um bloco vazio contribui com uma
instrução para `total_instr_count()`.

`Cfg.try_get_mut(id)` retorna `None` para um bloco fora do grafo.
`get(&id)` e `get_mut(&id)` exigem um bloco existente. Finalizar um
construtor verifica cada sucessor e calcula as listas de predecessores.
Leia-as por meio de `prog.graph().get(&id).predecessor_count()` e
`predecessor_at(index)`.

`ssa.dominator.build_dom_tree(prog.graph())` lê os terminadores atuais e
segue as arestas sucessoras a partir da entrada. Um bloco alcançável domina
a si mesmo. `immediate_dominator(&id)` retorna `None` para a entrada, um
bloco inalcançável ou um ID desconhecido. Um bloco aparece em
`frontier_of(&id)` quando `id` domina um de seus predecessores alcançáveis
e não domina estritamente o próprio bloco. Uma aresta de retorno pode
colocar um cabeçalho de laço em sua própria fronteira. Blocos inalcançáveis
e IDs desconhecidos têm fronteira vazia e não dominam nenhum bloco.

O otimizador SSA autônomo, `ssa.optimizer.optimize_ssa(&mut prog)`, repete
a eliminação de código morto e o encadeamento de saltos (jump threading)
até que ambos os passos relatem zero edições. Valores usados por linhas de
resultado, callbacks, condições de desvio e endereços de retorno mantêm
suas definições transitivas vivas, incluindo entradas phi carregadas pelo
laço.

O encadeamento de saltos dobra uma condição inteira para seu ramo falso
para zero e seu ramo verdadeiro para qualquer outro valor. Uma condição
nula toma o ramo falso. Remover uma aresta também remove sua entrada de
cada phi no bloco de destino. Quando ambos os ramos têm como alvo o mesmo
bloco, a entrada compartilhada permanece. Encadear uma cadeia de saltos
vazia preserva o predecessor que fornece cada valor phi.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` atribui registradores às
definições SSA e emite destinos explícitos para ambos os ramos de um desvio.
As entradas phi são copiadas juntas quando sua aresta de entrada executa,
incluindo arestas reversas que trocam dois valores. Um operando indefinido
ou uma entrada phi ausente aborta o rebaixamento. O conversor também
rejeita instruções que não consegue executar, incluindo saídas laterais de
cursor, operações de agregação e retornos de sub-rotina.

**Fronteira ascendente.** `VdbeState` (contador de programa + arquivo de
registradores + tabela de cursores) mais o acionador `step()`. L6 chama
`step()` e obtém `Row(reg_start, n_cols)` para cada linha de resultado.

**Formato de StepResult** (espelhado no catálogo `stmt_busy_api`):

```verum
public type StepResult is
    | Done                       // OP_Halt(0) atingido
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // limite de corrotina; o chamador reentra
    | ExecError(code: Int, msg: Text);
```

**Invariantes.**
- O interpretador nunca entra em pânico em um programa malformado —
  referências de registrador inválidas / saltos fora dos limites retornam
  `ExecError`.
- Halt com erro sempre faz rollback da transação ativa (a invariante
  vive no protocolo de ator de L1).

**Catálogos que fixam o comportamento.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — frontend SQL {#l5-sql-frontend}

**Responsabilidade.** Transformar texto SQL em um programa VDBE. O pipeline
clássico de seis passos: **lexer → parser → AST → resolver → planner →
codegen**.

**Módulos em `core/database/sqlite/native/l5_sql/`**

| Arquivo | Finalidade |
|---------|------------|
| `lexer.vr` | Tokenizador DFA escrito à mão; produz `Token` com span; compreende palavras-chave, identificadores, literais numéricos, strings entre aspas simples, identificadores entre aspas duplas, colchetes e parâmetros (`?`, `?N`, `:name`, `@name`, `$name`) |
| `ast.vr` | A AST completa: `SqlStatement` (23 variantes: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / etc.), `Expr` (19 variantes), `JoinClause` |
| `parser/stmt.vr` | Despacho de instruções de nível superior |
| `parser/ddl.vr` | CREATE / DROP / ALTER (tabela, índice, visão, gatilho) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, composto) |
| `parser/expr.vr` | Analisador Pratt para expressões; a tabela de precedência espelha `expr_precedence_api` |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | Cursor de tokens com lookahead |
| `resolver.vr` | Resolução de nomes: referências de colunas, aliases de tabela, consulta ao esquema; produz AST totalmente resolvida com afinidades e tipos de coluna |
| `planner.vr` | Planejador baseado em custo. Escolhe índice vs varredura, ordem de junção e estratégia de materialização. Espelha os catálogos `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` |
| `access_planning.vr` | Analisador puro de predicado para `AccessPlan` (`plan_access`, `full_scan_plan`, `RangeOp`) que seleciona busca por rowid, posicionamento em índice (index seek), varredura de intervalo, varredura de cobertura (covering scan) ou varredura completa com predicados residuais recombinados |
| `plan_passes.vr` | Reescritas integradas de `PlanNode` (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) e executor de pipeline de ponto fixo |
| `cost_annotated.vr` | Wrappers de plano anotados com custo que anexam estimativas de seletividade e de linhas a árvores `PlanNode` |
| `codegen.vr` | O emissor de código. Percorre a AST resolvida e emite opcodes com alvos de salto relocáveis |
| `compile.vr` | Acionador de pipeline de nível superior — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Reexportações públicas |

`run_plan_passes(plan, standard_pipeline(), max_iter)` executa as quatro
reescritas integradas sobre um `PlanNode` próprio. Ele retorna o plano
resultante e um `PlanPassReport`. O relatório contabiliza varreduras
concluídas (`iterations`), chamadas individuais de passos (`passes_run`)
e edições relatadas (`total_edits`). Uma varredura com zero edições encerra
a execução. O limite assume o padrão de oito varreduras quando `max_iter`
é zero ou negativo. Por exemplo, dois nós `DISTINCT` adjacentes com a mesma
largura de linha tornam-se um só. Um `LIMIT` acima de `DISTINCT` permanece
acima dele, preservando quais linhas se qualificam antes de o limite ser
aplicado.

`standard_pipeline()` retorna uma `List<PlanPass>`. As variantes de
`PlanPass` nomeiam cada reescrita integrada, e `PlanPass.Custom` aceita
um `PlanPassFn` síncrono. As duas implementações padrão de
`PlanPassSequence` aceitam uma `List<PlanPass>` ou uma `List<PlanPassFn>`.
Cada passo consome o `PlanNode` atual e retorna o próximo plano com sua
contagem de edições.

Para uma lista de funções, atribua ao callback seu tipo `PlanPassFn` antes
de construir a lista. Este passo relata sete edições a cada chamada,
portanto o limite de duas varreduras resulta em quatorze edições relatadas.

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

Ao fazer correspondência de `Expr.ELit(SqlLiteral.LInt(value))` por meio de
uma referência compartilhada, `value` refere-se à carga útil inteira. Use
`*value` para lê-la. Por exemplo, um plano com linhas `3` e `8` retém `8`
na segunda linha após a eliminação redundante de `DISTINCT`. No macOS nativo,
usar a referência diretamente em aritmética como `value + 0` pode produzir
um resultado incorreto.

A API `planner_cost` aceita observações para colunas individuais. Crie um
`TableStats` com `table_stats_default(table_name, row_count)` e chame
`record_column_distribution(column_name, distinct, null_rows)`. Ambas as
contagens devem ser não negativas. A contagem de NULL pode chegar à
contagem de linhas da tabela, e a contagem de distintos pode chegar ao
número de linhas não NULL. Contagens inválidas retornam `false` e preservam
as medições anteriores. Estimativas de igualdade usam o recíproco de uma
contagem de distintos positiva. Uma contagem de distintos ausente ou zero
usa a estimativa padrão de 0,1. Módulos irmãos sob `planner_cost` fornecem
estimadores de custo de `AccessMethod` (`cost`: varredura completa, busca por
rowid, posicionamento em índice, intervalo de índice, índice de cobertura),
combinadores de seletividade de predicados (`selectivity`: `estimate`,
`and_select`, `or_select`, `not_select`, `estimate_conjunction`), ordenadores
de junção gananciosos e por programação dinâmica para N pequeno (`join_order`:
`greedy`, `dp_choose`) e árvores estruturadas de plano de consulta (`explain`:
`ExplainBuilder`). Atualmente, o compilador SQL cria um
catálogo de estatísticas vazio para cada compilação.

Para amostras STAT4 ordenadas, `Stat4Histogram.estimate_lt(key)` retorna
a contagem registrada de linhas estritamente abaixo de uma chave de amostra
exata. Entre duas amostras, ele usa o número de linhas igual ou inferior
à amostra anterior. `estimate_range(lo, hi)` inclui o limite inferior e
exclui o limite superior.

Em uma tabela rowid, uma igualdade em `rowid`, `_rowid_` ou `oid` não
sombreado pode usar uma busca por rowid. Uma única coluna
`INTEGER PRIMARY KEY` também cria um alias para o rowid. O SQLite compara
esses identificadores sem distinção de maiúsculas e minúsculas ASCII.
Quando um índice supre parte de uma condição `WHERE`, o planejador de acesso
mantém as expressões SQL restantes na ordem de origem, incluindo seus
operadores, nomes qualificados de coluna e subconsultas.

**Fronteira ascendente.** `VdbeProgram` (um programa VDBE completo) mais
`CompileError` (diagnósticos estruturados).

**Catálogos que fixam o comportamento.** `numeric_literal_parser_api`,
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

### Descritores de restrição {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` define os registros de
esquema para CHECK, NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY e colunas
geradas. Seus campos são públicos. Use `constraint_set_new()` para começar
com listas de restrições vazias e uma chave primária ausente. Um descritor
CHECK, NOT NULL, UNIQUE ou PRIMARY KEY criado por seu construtor inicia com
`OcAbort`. Defina seu campo `on_conflict` para selecionar outra política.

O módulo `constraints.conflict` analisa os cinco nomes de política ASCII
sem distinção de maiúsculas e minúsculas. Um nome desconhecido produz
`Maybe.None`. `decision_for` mapeia ABORT e FAIL para um erro de instrução,
IGNORE para uma linha ignorada, REPLACE para substituição e ROLLBACK para
um rollback de transação.
O módulo irmão `constraints.enforce` expõe `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` e
`enforce_foreign_key`, retornando `Maybe.None` quando satisfeito ou
`Maybe.Some(ViolationDecision)` roteado pela política `OnConflict` do
descritor (e `OcAbort` para chaves estrangeiras).

### Operações ALTER TABLE {#alter-table-operations}

`core.database.sqlite.native.alter` separa a validação de esquema da
execução. Construa o snapshot de validação com `validator.snapshot_new()`,
`column_shape` e `table_shape`. Marque uma tabela populada com
`mark_non_empty()` para que a validação possa rejeitar uma coluna `NOT NULL`
adicionada sem valor padrão.

Passe uma operação de `op` para `engine.engine_new`. Em cada `step`, forneça
o snapshot e um executor SQL. O motor coloca os nomes de tabela e coluna
entre aspas, duplicando aspas embutidas. Seu executor retorna `Maybe.None`
em sucesso ou `Maybe.Some(message)` em falha. Uma execução bem-sucedida
produz um delta de esquema. Uma falha de validação ignora a execução, e um
motor terminal ignora passos adicionais. O executor determina quais
instruções SQL o banco de dados aceita.

Para um relatório de impacto, passe um delta e uma lista de valores
`delta.dependent_object` para `delta.report_for`. O relatório expõe o
número de objetos afetados e registra sugestões de reescrita com `add_hint`
e `rewrite_hint_count`.

### Consultas por intervalo R-tree {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` fornece um índice espacial em
memória autônomo. Crie uma árvore com `tree.rtree_new(dimensions)` para uma
a cinco dimensões. Insira um ID de linha com uma caixa de mesma dimensão.
Uma inserção com dimensão incompatível ou caixa vazia falha antes que a
árvore seja alterada.

`search(&box)` retorna IDs de linha cujas caixas se sobrepõem à sonda,
incluindo caixas que tocam seu limite. O índice mantém a caixa delimitadora
de cada filho quando nós são divididos ou linhas são excluídas. Uma consulta
construída a partir de predicados de coordenadas fornece candidatos. Por
exemplo, uma linha que deva começar em ou abaixo de 1 e terminar em ou acima
de 10 deve conter 1. Uma sonda em 1 encontra candidatos, e o chamador
verifica ambas as extremidades antes de aceitar uma linha. Limites
incompatíveis na mesma extremidade produzem um resultado vazio.

### Tabela virtual de índice invertido FTS5 {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` implementa a pilha de busca de texto
completo em tabela virtual ao longo de sete módulos:

- **`tokenizer`** — protocolo `Fts5VtabTokenizer` e quatro tokenizadores
  integrados: `simple_tokenizer` (divisão por pontuação ASCII + conversão de
  caixa), `porter_tokenizer` (stemming de sufixos), `unicode61_tokenizer`
  (compatível com UTF-8 com remoção opcional de diacríticos) e
  `trigram_tokenizer` (3-gramas sobrepostos para busca de substrings).
- **`segment`, `index` e `merger`** — segmentos ordenados imutáveis
  `(term → posting_list)` (`segment_from_tokens`, `segment_lookup`,
  `segment_merge`) organizados em níveis dentro de `Fts5Index` (`add_document`,
  `lookup` entre segmentos), com `compact_step` e `compact_to_fixpoint`
  promovendo níveis cheios para limitar o fan-out das buscas.
- **`query`, `dml` e `functions`** — analisador sintático por descida
  recursiva e executor de `MATCH` (`term`, frases entre aspas, `AND`, `OR`,
  `NOT`, `NEAR(N)`) com pontuação de relevância BM25 (`rank_bm25`,
  `bm25_for_row`), excertos `highlight` / `snippet` e recuperação de espaço
  com `TombstoneSet` via `delete_row` e `optimize`.

## L6 — sessão {#l6-session}

**Responsabilidade.** Estado por conexão — o arquivo VFS aberto, handle do
paginador, cache de esquema, estado de transação e cache de instruções
preparadas.

**Arquivos selecionados em `core/database/sqlite/native/l6_session/`**

| Arquivo | Finalidade |
|---------|------------|
| `connection.vr` | Agregado `SqliteNativeConnection`: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + conjunto de pragmas por conexão |
| `statement.vr` | `PreparedStatement` detém o programa compilado, o estado de execução e as vinculações de parâmetros |
| `statement_lifecycle.vr` | Vincular valores, avançar pelas linhas, inspecionar suas colunas, redefinir ou finalizar uma instrução |
| `sql_value.vr` | Valores de classe de armazenamento `SqlValue` de primeira classe, tags `ColumnType`, coerções de tipo do SQLite e auxiliares UTF-16 |
| `sqlite_schema_parser.vr` | Decodifica linhas de cinco colunas de `sqlite_schema` em entradas de catálogo `TableMeta` e `IndexMeta` |
| `statement_cache.vr` | Cache LRU limitado de instruções preparadas indexado por texto SQL e invalidado pela geração de `SchemaCache` |
| `schema_cache.vr` | Catálogo em memória de tabelas / índices / gatilhos / visões; reconstruído em DDL; snapshot por transação |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — sincronizam posições de cursor entre transações multi-instrução |
| `mod.vr` | Reexportações públicas |

Cada conexão detém seus callbacks de transação e de linha. Um gancho de
commit pode retornar `CdAbort(reason)`. A conexão faz rollback, chama seu
gancho de rollback uma vez e retorna `IoFailure(reason)` ao chamador. Uma
conexão com um slot de commit vazio prossegue com o commit.

`UpdateHook.on_update(op, db, table, rowid)` assume a posse dos nomes do
banco de dados e da tabela. A ponte de L6 entrega as alterações registradas
quando uma instrução concluída publica suas linhas. Um registro opaco em
`hooks_api.engine.HooksEngine` armazena um handle numérico de dados do
usuário. `install` retorna o handle anterior para aquele tipo de evento.
O despachante aceita um registro `HookCallbacks` contendo objetos de
callback executáveis.

Cada conexão possui um registro sensível a maiúsculas e minúsculas para
dados de extensão. Use `connection.registry_mut().client_data_mut()` para
registrar um handle `Int64` nomeado com
`sqlite3_set_clientdata(name, handle, destructor)`. O destrutor é um
`fn(Int64)` opcional. Substituir um handle, limpar seu nome ou descartar a
conexão chama esse destrutor uma vez com o handle liberado. Passar zero
limpa o nome. `sqlite3_get_clientdata` retorna zero para um nome ausente.
Novos registros relatam erros de alocação ao chamador.

`load_schema_from_rows` carrega entradas de tabela e visão a partir de
linhas de cinco colunas de `sqlite_schema`. Ele analisa a instrução CREATE
armazenada, verifica o nome e o tipo do objeto e exige uma página raiz
positiva para uma tabela e zero para uma visão. Tabelas retêm suas
colunas analisadas, chaves primárias e DDL sob o nome de esquema fornecido.
Uma instrução malformada ou entrada inconsistente no catálogo incrementa a
contagem de erros de análise do relatório.

Vinculações posicionais começam em um. `step_one` retorna `SoRowReady`
quando uma linha está disponível. Leia suas colunas baseadas em zero antes
do próximo passo. `column_value` retorna um registrador nulo fora dessa
janela ou para um índice inválido. Nomes de coluna e tipos declarados ficam
disponíveis antes de avançar o passo. Índices de metadados inválidos
retornam texto vazio.

`reset(&mut stmt, false)` retrocede a execução e mantém os valores
vinculados. `reset(&mut stmt, true)` limpa-os para SQL NULL. `finalize`
libera o estado de execução e as vinculações. Operações posteriores de
vinculação, redefinição e finalização retornam `LeAlreadyFinalized`, e
`step_one` retorna `SoErrored`.

`next_stmt.StmtList` acompanha handles de instruções vivas em ordem de
registro. Zero é reservado. `sqlite3_next_stmt(&list, 0)` retorna o
primeiro handle, e passar o último handle ou um handle desconhecido retorna
zero. Finalizar um handle preserva a ordem dos demais. `walk_all` visita
cada handle vivo uma vez.

`iter.collect_all` passa o handle da instrução para o callback de linha e
retorna contadores por meio de `rows_yielded()`, `steps_taken()` e
`busy_count()`. Um resultado ocupado encerra esta tentativa de coleta.
Avançar um `StmtCursor` terminal retorna `RawMisuse` sem chamar o host
novamente.

`ViewStore.lookup` retorna uma definição de visão própria. Editar seus
aliases deixa a definição armazenada intacta. `if_not_exists` preserva a
primeira definição em caso de duplicata, e `names()` lista as visões em
ordem de inserção. `BuildManifest.has_feature` verifica o nome exato do recurso registrado no
manifesto. `core.database.sqlite.native.distribution.features.feature_lookup`
aceita variantes de maiúsculas e minúsculas ASCII.

O módulo `limits` fornece um rastreador de cota para chamadores que relatam
uso. Passe uma dimensão, um teto e uma política para `policy_config`, e
então registre a configuração com `LimitTracker.configure`. Um valor igual
ao teto é permitido. Acima do teto, uma política permissiva registra e
permite cada violação, uma política estrita a nega, e uma política de aviso
suave emite um aviso uma vez antes de negar violações subsequentes nessa
dimensão. A reconfiguração preserva o valor atual e a contagem de violações.
`reset_running_values` limpa os totais de uso. `rearm_soft_warn` limpa as
contagens de violação para dimensões de aviso suave. Ambas as operações
preservam o registro de violações.

O catálogo `attach_detach_api` rastreia esquemas auxiliares em memória.
Passe uma diretiva própria para `AttachEngine.attach`. A busca com `get` e
a remoção com `detach` usam a mesma comparação ASCII sem distinção de
maiúsculas e minúsculas. Uma busca bem-sucedida toma emprestado o alias
original, o nome de arquivo e a flag de URI. Os nomes `main` e `temp` são
reservados. Operações rejeitadas preservam o catálogo e seus contadores.

O módulo `hash_api.table` mapeia nomes de identificadores para handles
`Int64`. Ele converte as letras ASCII A–Z antes de cada operação de mapa e
preserva todos os outros caracteres. `find_value` e `remove` retornam
`Maybe<Int64>`, portanto um zero armazenado é distinguível de uma chave
ausente. Substituir um handle deixa inalterada a contagem de inserções. Uma
remoção bem-sucedida incrementa a contagem de remoções uma vez.

**Modo de transação.** `TxState` rastreia `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }`.
As transições correspondem à semântica clássica do SQLite:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (reserves write lock)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (acquires exclusive lock)
Deferred    ──first write────▶ Immediate
Immediate   ──schema change──▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Catálogos que fixam o comportamento.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — API pública {#l7-public-api}

**Responsabilidade.** A fachada fina que uma aplicação enxerga. Mapeia erros
de L6 para `DbError` voltados ao usuário, mantém portas de capacidade
(`CmRead` / `CmWrite` / `CmAdmin`) e fornece atalhos ergonômicos `execute` /
`query_first_row` / `query_all` sobre o ciclo preparar-executar-finalizar.

**Arquivos.** `core/database/sqlite/native/l7_api/`.

| Arquivo | Finalidade |
|---------|------------|
| `database.vr` | Agregado `Database`; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; a superfície de alto nível |
| `transaction.vr` | Handle afim `SqliteTransaction` e `TxKind`. A operação escopada `Database.with_transaction` e sua sessão residem em `database.vr`. |
| `backup.vr` | Backup online — `BackupSession` afim, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook` e `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | `pragma_get` / `pragma_set` tipados sobre `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }`; wrappers moldados `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | E/S incremental de BLOB — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, construtores em memória e respaldados por arquivo, e estreitamento de capacidades |
| `hook_registry.vr` | Registro independente de callbacks com múltiplos assinantes por evento |
| `capability.vr` | `ReadCap`, `WriteCap` e `AdminCap` |
| `mod.vr` | Reexportações públicas |

`hook_handle_registry_new()` cria um registro independente. Cada registro
retorna um handle no escopo daquele registro. `is_live` e `unregister`
rejeitam handles de outro registro mesmo quando ambos emitiram o mesmo
número de slot para o mesmo evento. Remover um assinante deixa outros
handles válidos. Callbacks de commit executam na ordem de registro e
qualquer veto aborta a decisão combinada.

`open_memory_readonly()`, `open_memory_readwrite()` e `open_memory_admin()`
retornam conexões tipadas com acesso de leitura, escrita e administrativo,
respectivamente. Os equivalentes respaldados por arquivo são
`open_typed_readonly(path)`, `open_typed_readwrite(path)` e
`open_typed_admin(path)` em `l7_api`. Um administrador pode chamar
`demote_to_write()` ou `demote_to_read()`. Um escritor pode chamar
`demote_to_read()`. Cada chamada consome a conexão e preserva sua sessão
com o modo mais restrito. Um empréstimo compartilhado `as_untyped()` expõe o
mesmo modo para `ensure_writable()` e `ensure_admin()`. Uma conexão de
leitura retorna `NotWritable` e `NotAdmin` dessas guardas. Uma conexão de
escrita passa na guarda de escrita e retorna `NotAdmin` da guarda
administrativa.

**Fronteira ascendente.** `Database`, `PreparedStatement`, `SqliteTransaction` (reexportada como `Transaction` por `core.database.sqlite`),
`BackupSession`, `PragmaValue` e `SqliteApiDbError`; os oito protocolos de gancho
(`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`) residem em
`core.database.sqlite.native.ext.hooks`.

O catálogo `open_v2.target.parse_target(filename, uri_enabled)` classifica
um nome vazio como temporário e o nome exato `:memory:` como em memória. Com
o tratamento de URI habilitado, um prefixo `file:` em minúsculas seleciona
uma URI. O alvo retornado retém seu texto UTF-8 original, incluindo escapes
e parâmetros de consulta. `filename_api.filename.new_handle(path)` constrói
nomes auxiliares convencionais. Os acessores `sqlite3_filename_*` em
`filename_api.engine` retornam texto próprio que permanece utilizável após
o handle sair de escopo.
[Nomes de arquivo URI do SQLite](https://www.sqlite.org/uri.html) · [Alvos de abertura](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` reconhece os três modos de
acesso do SQLite `SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE` e
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Outras combinações desses
três bits retornam `AmInvalid`. `open_v2.flags.is_valid` também rejeita
opções de mutex ou cache mutuamente exclusivas. Um `OpenResult.OrOpened`
expõe os campos `handle` e `target`. Um `OpenResult.OrFailed` expõe o
`code` estendido e o `reason`. `result_extended_code` retorna zero em caso
de sucesso e o código estendido numérico em caso de falha.
[Flags de abertura do SQLite](https://www.sqlite.org/c3ref/open.html)

Os acessores `filename_api.engine.sqlite3_uri_boolean` e
`sqlite3_uri_int64` retornam o valor padrão do chamador para uma chave
ausente. O acessor inteiro aceita valores decimais com sinal em ambos os
limites de `Int64` e palavras hexadecimais como `0xffffffffffffffff` (−1).
Valores inválidos ou com estouro retornam o padrão. O acessor booleano
reconhece `yes`, `true`, `on`, `no`, `false` e `off` independentemente de
maiúsculas e minúsculas ASCII. Quando o texto começa com um dígito, o
catálogo segue seu alvo de compatibilidade SQLite 3.45.0 e testa o byte
inferior de um prefixo inteiro não negativo que caiba em um `Int32`. Um
prefixo numérico com estouro resulta em falso. Por exemplo, `22tail` é
verdadeiro e `256` é falso. O `uri_param_decode_api.decoder` autônomo usa
as mesmas conversões.
[Valores de parâmetros URI do SQLite](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry` mapeia nomes de esquema
para endereços de arquivo opacos fornecidos pelo chamador. O registro
duplicado preserva o endereço original. A busca retorna um handle próprio
cujo `file_ptr()` é zero para um esquema desconhecido ou um endereço zero
registrado. Remover um registro deixa intactos os valores de handle
retornados anteriormente. O VFS controla o tempo de vida do objeto de
arquivo subjacente.
[Registro de objetos de arquivo](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

O catálogo `schema_version_api.engine.VersionEngine` modela o cookie de
esquema, a versão de usuário e o ID de aplicação como palavras de cabeçalho
de 32 bits com sinal. `bump_schema_version()` contabiliza uma alteração de
esquema gravável em `ddl_commits()`. O cookie dá a volta de 2147483647 para
−2147483648. Um motor somente leitura preserva todas as três palavras e
retorna `SoReadOnly` de ambos os setters. Em modo gravável, um inteiro fora
do intervalo passado para `set_user_version` ou `set_application_id`
armazena zero, correspondendo à atribuição PRAGMA decimal do SQLite.
[Cabeçalho do banco de dados SQLite](https://www.sqlite.org/fileformat2.html#the_database_header)

Os módulos autônomos `bind_blob_v2.engine` e `bind_text_v2.engine`
acompanham a especificação registrada em cada slot de parâmetro baseado em
um. Em ambos os motores, `bound_size(index)` retorna `Some(0)` para um
valor vinculado de comprimento zero e `None` para um slot vazio ou fora dos
limites. Para texto, um comprimento registrado de `-1` solicita terminação
NUL. Revincular substitui aquele slot, e `clear(index)` limpa apenas aquele
slot. Uma vinculação rejeitada incrementa `rejection_count()` e preserva a
vinculação anterior.

O módulo autônomo `bind_zeroblob.engine` armazena o tamanho de cada BLOB
preenchido com zeros por seu índice de parâmetro baseado em um.
`bound_size(index)` retorna `Some(0)` para um BLOB vazio e `None` após
limpar aquele parâmetro. Um tamanho negativo de 32 bits com sinal vincula
um BLOB vazio. Com um tamanho de 64 bits, `bind_with_budget` verifica o
limite de comprimento atual da conexão antes de substituir a vinculação. Uma
solicitação acima do tamanho retorna `SQLITE_TOOBIG` e preserva o valor
anterior.

A fila autônoma em `core.database.sqlite.native.unlock_notify` acompanha
quais conexões estão aguardando cada bloqueador. Registre uma solicitação
com `UnlockNotifyEngine.sqlite3_unlock_notify`. Ele retorna zero em caso de
sucesso e seis (`SQLITE_LOCKED`) se a solicitação criar um ciclo de espera.
Passar `cancel_request(blocked)` remove o registro daquela conexão.
`blocker_released` remove todos os registros daquele bloqueador e retorna
sua contagem. Registros de outros bloqueadores permanecem na fila.

No macOS, o código nativo pode retornar um `sqlite3_value_int64` incorreto
após definir o subtipo e as flags de vinculação em um valor inteiro. Uma
sequência de consultas de nome de esquema, nome de arquivo e somente leitura
em um `DbHandle` autônomo também pode encerrar o programa nativo. O
interpretador retorna a carga útil inteira e conclui essas consultas de
esquema.

O contador de conexão autônomo em
`core.database.sqlite.native.changes.counter` registra escritas concluídas
com `record_statement(direct_rows)`. Use
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)` para incluir
escritas de gatilhos e chaves estrangeiras no total. Uma leitura deixa
intacta a contagem da última instrução concluída. Uma atualização
subsequente que afete zero linhas define-a como zero. Use
`sqlite3_changes64` e `sqlite3_total_changes64` do módulo irmão `engine`
para contagens acima do intervalo de 32 bits com sinal. `snapshot_of`
captura juntos a contagem da instrução, o total e o último rowid inserido.
[Contagens de instrução do SQLite](https://www.sqlite.org/c3ref/changes.html)
e [totais da conexão](https://www.sqlite.org/c3ref/total_changes.html).

Os coletores autônomos em `core.database.sqlite.native.status` aceitam
eventos e medições de seu chamador. `ProcessStatus.note_allocation` recebe
o tamanho solicitado e o tamanho cobrado pelo alocador. Liberar essa
alocação reduz tanto os bytes em uso quanto a contagem pendente. Ler e
redefinir um contador de processo retorna seu pico anterior e inicia o
próximo intervalo no valor atual. Picos de solicitação de alocação e de
profundidade do analisador iniciam seu próximo intervalo em zero.
[Contadores de processo do SQLite](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

O modelo de alocação em `core.database.sqlite.native.free_api` retorna
handles opacos. `FreeEngine.sqlite3_msize` lê o tamanho solicitado de um
handle. `FreeEngine.snapshot()` retorna bytes pendentes, alocações
bem-sucedidas, liberações e redimensionamentos nessa ordem. Um
redimensionamento que exceda o limite rígido configurado preserva o handle
original e sua contabilização.

O modelo por conexão em
`core.database.sqlite.native.db_release_memory_api` contabiliza tanto
slots lookaside ocupados quanto bytes liberáveis do cache de páginas.
`DbReleaseEngine.sqlite3_db_release_memory()` drena ambos. Leia a contagem
cumulativa de bytes com `released_bytes()`. Uma segunda drenagem deixa a
contagem inalterada até que mais memória se torne disponível.

O modelo de verificação `cksm_file` registra o resultado de uma verificação
de página. `CksmEngine.verification_status()` toma emprestado o status mais
recente. Passe-o para `status.is_ok` ou `status.corrupt_count` para
verificar o desfecho. Um relatório com páginas corrompidas retorna
`SQLITE_CORRUPT` (11) e registra essas páginas.

O motor autônomo `deserialize` rejeita uma imagem vazia ou um tamanho de
página não positivo. Em uma imagem não vazia com tamanho de página positivo,
a flag somente leitura tem precedência sobre a flag redimensionável.

A política de heap em `core.database.sqlite.native.soft_heap` acompanha os
bytes pendentes uma única vez. Um limiar suave aciona um callback de
recuperação. A alocação ainda pode ter sucesso quando o callback não libera
nada. Um limiar rígido recusa uma alocação que o excederia após a
recuperação. Na recusa, o uso pendente cai pelo número de bytes
efetivamente recuperados.

Em `memory_stats.engine`, `sqlite3_memory_highwater(&mut counter, true)`
retorna o pico anterior e o redefine para o uso atual. Um argumento
negativo para qualquer setter de limite de heap lê o limite atual.
[Limites de heap do SQLite](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
e [estatísticas do alocador](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global` rastreia um orçamento
de bytes fornecido pelo chamador. Crie um `ReleaseEngine` com
`engine.new_engine()` e defina seus bytes disponíveis com
`set_reclaimable`. Um orçamento negativo torna-se zero. `request.from_int`
cria uma solicitação e trata valores não positivos como zero.
`sqlite3_release_memory(&request)` retorna o menor entre as contagens de
bytes solicitada e disponível e deduz esse montante do orçamento.
`released_bytes()` relata os bytes acumulados liberados. `call_count()`
inclui solicitações que liberam zero bytes.

Com 50 bytes disponíveis, uma solicitação de zero libera zero bytes. Uma
solicitação subsequente de 20 bytes libera 20 bytes e deixa 30 disponíveis.

`DbStatus.read` retorna um par. Acertos de alocação lookaside e os dois
motivos para erros aparecem em seu segundo componente. Acertos, erros e
escritas do cache do paginador aparecem em seu primeiro componente.
`read_and_reset` limpa a contagem do evento selecionado e retorna seu valor
anterior. Uma leitura de memória continua a relatar a contagem de bytes
vivos. Para os oito seletores de evento em `StmtStatus`, ambos os métodos
retornam uma única contagem. Redefinir a contagem de ordenação deixa a
contagem de execução intacta.
[Contadores de conexão do SQLite](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
e [contadores de instruções preparadas](https://www.sqlite.org/c3ref/stmt_status.html).

O gravador em memória em `core.database.sqlite.native.session.recorder`
retorna um `ChangeSet` de `take_changeset()` e inicia um novo conjunto.
`entries()` toma emprestados os eventos registrados em ordem. Cada `Change`
expõe sua operação, nome da tabela, chave primária e valores antigos e novos
de coluna. `iter()` retorna uma lista de eventos de propriedade independente.

Passe um resolvedor de conflitos mutável para `session.apply.apply` para
processar um changeset. Os callbacks de armazenamento e o resolvedor tomam
emprestado cada evento na ordem de registro. Um resolvedor com estado pode
reter o nome da tabela ou um snapshot próprio e inspecioná-lo após o
changeset ter saído de escopo. O relatório contabiliza eventos aplicados,
ignorados e substituídos. Cada decisão registra o que aconteceu com aquele
evento, incluindo omissão. Uma anulação interrompe antes do próximo evento.

O produtor de replicação mantém uma caixa de saída separada para cada
réplica registrada. Confirmar uma posição enfileirada remove seu prefixo
daquela caixa de saída. Uma posição futura é recusada. Drenar uma réplica
deixa as outras disponíveis para seus próprios consumidores. O consumidor
registra a posição e a época após o aplicador de páginas fornecido ter
sucesso, de modo que uma escrita com falha possa ser tentada novamente.
Módulos irmãos de replicação definem transições de promoção de
`ReplicationRole` (`Primary ↔ Standby`, `Replica → Primary`,
`Standby → Primary | Replica`, com `Witness` bloqueado), validação de
handshake (`protocol.validate_hello`) e rastreamento de severidade de
atraso de quadros/tempo (`lag.LagTracker`).

O `patch.from_changeset` da sessão projeta colunas atualizadas em células
de patch. Uma célula contendo `None` preserva o valor armazenado. Uma
célula contendo `Some(Register.RNull)` escreve SQL NULL. Em
`session.combinator`, `invert` reverte a ordem dos eventos e troca os
valores antigos e novos das linhas, enquanto `concat`, `strip_table` e
`filter` compõem, podam e filtram changesets por predicado em memória.

Funções SQL definidas pelo usuário e extensões carregáveis de cog residem
em `core.database.sqlite.native.ext`: `fn_flags` fornece `flags_default`,
`flags_pure` (determinística + inócua) e `flags_random` (somente chamada
direta); `scalar` define `ScalarFn` e `ClosureScalar`; `aggregate` define
`AggregateFn` com `type State` associado (`CountAll`, `SumInt`, `MaxInt`,
`Concat`); `window` define `WindowFn` sensível a quadros (`RowNumber` e
`WSum` deslizante com suporte a `step_forward` e `step_back`); e
`loadable.LoadGate` condiciona os pontos de entrada de extensões de cogs
Verum a uma chave explícita de habilitação (opt-in).

As funções SQL integradas residem ao lado de L4/L5 em
`core.database.sqlite.native.builtins`: `registry` é a única autoridade de
códigos wire (`ScalarKind`, `kind_code`/`kind_from_code`, `kind_from_name`,
`Arity`, `AggregateKind`), e `dispatch.eval_scalar` roteia opcodes `ScalarFn`
da VDBE por meio de chamadas qualificadas para `string_fns`, `numeric_fns`,
`math_fns`, `meta_fns` e `datetime_fns`, ao lado de `aggregate_fns`,
`window_fns` e `json_fns`/`json_path`. Sinalizadores de recursos em tempo de
compilação e metadados de versão residem em
`distribution/{version, features, manifest}` (com `ENABLE_LOAD_EXTENSION`
desabilitado por padrão), enquanto as tabelas virtuais integradas
(`vtabs/{protocol, index_info, registry, generate_series, csv, dbstat,
json_each, pragma_table, rtree}`) implementam o protocolo de cursor síncrono
sobre `Register`.

Aplicações também podem registrar medições em um `MetricRegistry` de
`core.database.sqlite.native.observability.registry` (usando `MetricObsCounter`,
`MetricObsGauge` e `MetricObsHistogram` com buckets de latência de `metric`). O
módulo irmão `exporter` fornece `prometheus()` (formato textual de exposição do
Prometheus), `json_lines()` (um objeto JSON por métrica, preservando aspas,
barras invertidas, caracteres de controle e Unicode) e `otlp()` / `otlp_export`
(registros `OtlpDataPoint` estruturados). Para correlação de spans,
`observability.span` fornece `TraceCtx`, `TracingSpan` e `BufferingSink`.

### Gatilhos, backup on-line e simulação determinística {#triggers-backup-dst}

Três subsistemas adicionais modelam políticas de ciclo de vida em tempo de
execução ao lado da pilha principal L0–L7:

- **Gatilhos (`core.database.sqlite.native.triggers`)** — `spec` modela
  `TriggerTiming` (`BEFORE` / `AFTER` / `INSTEAD OF`) e `TriggerEvent`
  (`INSERT`, `DELETE`, `UPDATE`, `UPDATE OF col…`) junto aos predicados
  `has_old_row` / `has_new_row`; `store.TriggerStore` indexa e remove gatilhos
  sem distinção entre maiúsculas e minúsculas por tabela; e `fire` impõe as
  regras de consulta OLD/NEW de `RowBinding`, a semântica de conflito de
  `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` e limites de profundidade de
  recursão (`check_fire`).
- **Backup on-line (`core.database.sqlite.native.backup`)** — `state.BackupEngineHandle`
  acompanha as transições de cópia de páginas
  `BpInitialised → BpStreaming → BpDone | BpFailed` com reversão
  `record_reread()` quando escritas concorrentes sujam páginas já copiadas;
  `policy` fornece as estratégias de cadenciamento `UnlimitedThrottle`,
  `BoundedPagesThrottle` e `AdaptiveThrottle`; e `progress.ProgressTracker`
  emite snapshots de vazão/ETA e resumos `render` em linha única.
- **Simulação determinística (`core.database.sqlite.native.dst`)** — `seed.DstSeed`
  (xoshiro256** semeado por SplitMix64), `op.DbOp` / `DstOpStream`,
  `fault.FaultSchedule` (pontos de falha consultados por busca binária com
  precedência de `FaultPowerLoss`), `generator.DstGenerator`,
  `oracle.Oracle` de durabilidade/atomicidade (`oracle_replay`),
  `harness.DstHarness` (cálculo de corte de durabilidade e truncamento por
  falha abrupta) e `bridge.drive` (`op_to_sql` e driver de reprodução
  independente de armazenamento). Até que a injeção de falhas no VFS em nível
  de paginador e o ciclo de energia respaldado por arquivo sejam concluídos,
  `dst.bridge` opera em modo de reprodução de execução em vez de verificação
  completa de recuperação de falha em disco.

### Visões, estatísticas, integridade, vacuum e oráculo diferencial {#maintenance-and-differential-subsystems}

Cinco subsistemas adicionais em Verum puro dão suporte a visões de esquema,
estatísticas do planejador de consultas, manutenção de banco de dados e testes
entre motores:

- **Visões (`core.database.sqlite.native.views`)** — `spec.ViewDef` registra o
  SQL da visão, o escopo temporário/de esquema e a aridade opcional de aliases
  de coluna; `store.ViewStore` fornece registro por conexão com rejeição de
  duplicatas (`VseDuplicateName`) ou idempotência de `IF NOT EXISTS`, consulta,
  listagem de nomes e semântica de remoção.
- **Estatísticas do planejador (`core.database.sqlite.native.statistics`)** —
  `stat1` modela tabelas de duplicatas de prefixo `sqlite_stat1`
  (`Stat1Row.distinct_keys`, `is_unique_prefix`, consulta em `Stat1Table`);
  `histogram` implementa histogramas cumulativos de amostras `sqlite_stat4`
  (`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`);
  `analyze.AnalyzeEngine` conduz a máquina de estados por tabela
  `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`;
  e `selectivity` converte predicados `PredicateShape` em razões limitadas a
  `[0.0, 1.0]` com `combine_and`/`combine_or`.
- **Verificação de integridade (`core.database.sqlite.native.integrity`)** —
  `error` define uma taxonomia `IntegrityError` de 15 variantes agrupadas em
  cinco grupos `ErrorClass` (`EcStructural`, `EcBtree`, `EcRecord`,
  `EcForeignKey`, `EcIndex`); `mode` filtra erros conforme `CheckMode`
  (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`);
  `report.IntegrityReport` totaliza páginas visitadas, linhas, tempo decorrido
  e contagens por classe; e `engine.IntegrityEngine` executa a sequência
  completa de seis fases para `CmIntegrity` ou a passagem reduzida de
  página/árvore B para `CmQuick` e `CmCellSize`.
- **Vacuum e redução da lista livre (`core.database.sqlite.native.vacuum`)** —
  `mode` codifica `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) e a
  autorização `mode_permits` entre ações `VacuumOp`;
  `incremental.IncrementalSession` drena páginas da lista livre na ordem LIFO
  do SQLite até uma cota limitada; `relocator.Relocator` mantém mapeamentos
  idempotentes de páginas `(src → dst)` e registros de páginas descartadas para
  reescrita de ponteiros pai; e `engine.Engine` conduz o VACUUM completo por
  `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`.
- **Oráculo diferencial (`core.database.sqlite.native.differential`)** — `case`
  e `result` definem ações de preparação `DifferentialCase`, modos de rigor
  `CaseMode` e snapshots de linhas/efeitos colaterais `RunResult`; `compare`
  emparelha observações do Loom e do C-SQLite de referência em `CmExactRows`,
  `CmRowsetEquivalent`, `CmErrorClass` e `CmSideEffect`; e
  `oracle.DifferentialOracle` registra resultados `CaseReport`, rastreia
  `first_mismatch()` e formata resumos de CI em uma linha.

### Autorização, vinculação, exportação, limites, renderização SQL e transações {#operational-and-wire-subsystems}

Dez subsistemas operacionais cuidam da vinculação de instruções, autorização em
tempo de compilação, análise de URI e codificação, aritmética de data/hora,
renderização de EXPLAIN, cotas de recursos, expansão/normalização SQL,
exportação/restauração e transações por esquema:

- **Autorizador (`core.database.sqlite.native.auth`)** — `action` renderiza e
  classifica todas as 21 variantes de `AuthAction` (`is_dml`/`is_ddl`/`is_meta`/`is_read`);
  `decision` impõe a precedência `Deny > Ignore > Allow` do SQLite; e `dispatch`
  fornece `Authorizer` com ganchos integrados `AllowAll` e `AuthReadOnly`.
- **Vinculação de parâmetros (`core.database.sqlite.native.bind`)** — `error`
  mapeia cinco variantes de `BindError` para códigos de status do SQLite
  (`25`/`21`/`18`/`5`); `param` modela `TypedParam`, incluindo o preguiçoso
  `TpZeroBlob(n)`; `index.ParamIndex` deduplica slots anônimos (`?`), numerados
  (`?N`) e nomeados (`:x`/`$x`/`@x`); e `bindset.BindSet` impõe limites baseados
  em 1, proteções de instrução ocupada, limites de carga útil e a semântica de
  `reset` versus `clear` do SQLite.
- **Exportação e restauração (`core.database.sqlite.native.export`)** — `value`
  renderiza literais SQL e eleva `SqlValue` de L6 via `from_sql_value`;
  `schema_dump` emite DDL ordenado por dependências (`TABLE → INDEX → VIEW → TRIGGER`),
  filtrando tabelas internas `sqlite_*` por padrão; `data_dump` renderiza
  `DfInsert`, `DfCsv` conforme RFC-4180 e `DfJsonl` com escape; e
  `restore.RestoreEngine` divide instruções respeitando aspas e comentários para
  reprodução estrita ou tolerante.
- **Nomes de arquivo URI e codificação de texto (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}` realiza decodificação percentual de URIs `file:`
  e mescla chaves reconhecidas (`vfs`, `mode`, `cache`, `psow`, `nolock`,
  `immutable`) em `UriParams`; `text_encoding/{kind, bom, detect_encoding}`
  detecta BOMs UTF-8/UTF-16LE/UTF-16BE e recorre a heurísticas de bytes nulos
  quando não há BOM.
- **Data/hora, EXPLAIN, cotas, renderização SQL e transações (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime` fornece
  `DatetimeInstant` com precisão de milissegundos, conversões de dia juliano,
  análise ISO-8601 com deslocamentos de fuso, 14 modificadores e `strftime`;
  `explain` formata tabelas de opcodes da VDBE e árvores indentadas de plano de
  consulta; `limits.LimitTracker` impõe sete tetos `LimitDimension` sob as
  políticas `Permissive`/`SoftWarn`/`Strict` com um `BreachJournal`; `sql_render`
  implementa renderização de literais, expansão de placeholders e normalização
  para cache de planos; e `txn.TxnEngine` rastreia estados `TxNone`/`TxRead`/`TxWrite`
  por esquema e `autocommit` de nível superior.

### Concorrência, bloqueios, logging, profiling, tabelas sombra e status {#concurrency-logging-and-introspection-subsystems}

Nove subsistemas adicionais de tempo de execução modelam acesso a linhas,
protocolos de journal/bloqueio, primitivas de concorrência, catálogos sombra e
telemetria:

- **Acesso a colunas, completude SQL e logging (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}` modela `ColumnSpecList`, as cinco classes
  de armazenamento do SQLite, coerções de melhor esforço
  `to_int64`/`to_double`/`to_text`/`to_blob` e `ResultRow`;
  `complete/{state, scanner, engine}` implementa `sqlite3_complete_bytes`
  respeitando aspas, comentários e aninhamento de
  `CREATE TRIGGER ... BEGIN ... END;`; e `log/{level, record, sink, engine}`
  encaminha avisos, alertas e erros de `sqlite3_log` por meio de buffers
  circulares limitados com filtragem por limiar.
- **Modos de journal e protocolo de bloqueio por faixa de bytes (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}` classifica todos os seis modos de
  journal do SQLite (`delete`, `truncate`, `persist`, `memory`, `wal`, `off`) e
  deriva etapas de `TransitionPlan` com bloqueio exclusivo para entrada/saída de
  WAL; `lockfile/{region, state, transition}` define os deslocamentos de bloqueio
  por faixa de bytes de 1 GiB do SQLite (`PENDING_BYTE`, `RESERVED_BYTE`,
  `SHARED_FIRST`), o reticulado de níveis de bloqueio de cinco estados e planos
  de transição válidos de faixas de bytes no VFS.
- **Controle de concorrência (`core.database.sqlite.native.concurrency`)** —
  `busy` implementa `BusyPolicy` (`NoRetry`, `ConstantRetry`,
  `ExponentialRetry`); `deadlock.WaitForGraph` detecta ciclos de espera de forma
  iterativa para execuções de DST; `pool.DbConnectionPool` gerencia concessões
  LIFO com contadores de sequência ABA; `snapshot.SnapshotTable` rastreia marcas
  d'água WAL e compatibilidade de schema-cookie; e `thread_safety` marca
  conexões como `SingleThread`, `MultiThread` ou `Serialized`.
- **Profiler, catálogos sombra e contadores de status (`profiler`,
  `shadow_tables`, `status`)** — `profiler/{nodestat, opstat, session, report}`
  registra latência por nó de plano e por opcode para relatórios
  `EXPLAIN ANALYZE`; `shadow_tables/{autoindex, master, sequence, temp}` espelha
  `sqlite_master`, `sqlite_temp_master`, `sqlite_sequence` e a geração de
  `sqlite_autoindex_<table>_<n>`; e `status/{kind, counter, database, process, stmt}`
  implementa as APIs de status de pico (high-water) do SQLite por processo, por
  conexão e por instrução.

### Configuração, indexação espacial, E/S incremental, recuperação e índice WAL {#spatial-blob-recovery-and-config-subsystems}

Nove subsistemas adicionais modelam tabelas virtuais de introspecção,
indexação espacial, travas de configuração, E/S incremental de BLOB,
carregamento de extensões, recuperação em massa e controle contábil do índice
WAL em memória compartilhada:

- **Introspecção de esquema e auxiliares de tabela virtual (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` modela
  taxas de preenchimento e sobrecarga por página (`DbStatTable`),
  `pragma_table_info`, `pragma_index_list`/`pragma_index_info`, grupos de chave
  estrangeira composta de `pragma_foreign_key_list` e cursores `generate_series`
  em streaming com estimativa de contagem de linhas;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` fornece
  `DistinctHint`, iteradores `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`,
  `OnConflictAction` e declarações escalares exatas/variádicas de
  `OverloadRegistry`.
- **Geometria R-tree autônoma e configuração do motor (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}` fornece predicados `BoundingBox`
  N-dimensionais, MBBs de cobertura de nós folha/interiores `RNode`,
  `quadratic_split` de Guttman, inserção/busca/exclusão em `RTree` em memória
  e consultas por intervalo `QmIntersect`/`QmCovers`/`QmContainedIn`;
  `config/{global_op, db_op, value, engine}` codifica opcodes
  `SQLITE_CONFIG_*` e `SQLITE_DBCONFIG_*`, coerções tipadas de `ConfigValue` e
  travas de fase pré-inicialização/execução/encerramento de `ConfigEngine`.
- **BLOBs incrementais e carregamento de extensões (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}` gerencia handles `ro`/`rw`,
  verificações de limites `(offset, length)`, `reopen` e mapeamento de erros do
  SQLite; `load_extension/{entry_point, policy, request, engine}` deriva
  símbolos padrão `sqlite3_<stem>_init`, separa chaves de `LoadExtPolicy` em
  nível C e em nível SQL, rastreia `AutoExtensionRegistry` e filtra requisições
  por meio de `LoadEngine`.
- **RBU, recuperação de banco de dados e estado do índice WAL (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}` acompanha os estágios de Resumable
  Bulk Update (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`) e contadores
  monotônicos `BpProgress`; `recover/{config, stats, outcome, handle}` modela
  opções `SQLITE_RECOVER_*`, `RecoveryStats` e handles de recuperação por
  URI/callback SQL; e `wal_index/{header, hash, reader, state}` implementa
  serialização em cópia dupla de 48 bytes de `WalIndexHeader`, tabelas
  página-para-quadro `HashGroup` de 8192 slots, marcas mínimas de checkpoint
  em cinco slots `ReaderMarks` e busca reversa multigrupo em `WalIndexState`.

### Ciclo de vida da C-API, catálogos de erros/resultados, quadros de janela e fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

Onze subsistemas adicionais fixam as regras de ciclo de vida da C-API do
SQLite, catálogos de formato wire, semântica de quadros de janela e estruturas
de fuzzing:

- **Erros, alterações de linhas e ciclo de vida de espera/fechamento (`errors`,
  `changes`, `busy_timeout`, `close_api`)** — `errors/{code, message, engine}`
  modela códigos de erro primários e estendidos de 32 bits do SQLite,
  deslocamentos em bytes de análise, errno do sistema e auxiliares
  `sqlite3_err*`; `changes/{counter, engine, snapshot}` rastreia mutações de
  linhas diretas e auxiliares, contagens de alterações de 32/64 bits e deltas
  `ChangeSnapshot`; `busy_timeout/{handler, timeout, engine}` implementa o
  cronograma progressivo de retentativas do SQLite e a substituição de
  manipulador de espera de slot único; e `close_api/{mode, state, engine}`
  modela `sqlite3_close` (`SQLITE_BUSY`) em contraste com a drenagem zumbi de
  `sqlite3_close_v2` até `CsClosed`.
- **Imagens em memória e estatísticas de heap (`deserialize`, `memory_stats`)** —
  `deserialize/{flags, image, engine}` gerencia conjuntos de bits
  `SQLITE_DESERIALIZE_*`, paginação `DbImage` baseada em 1, `SerializeEngine`
  com preenchimento por zeros e precedência somente leitura primeiro em
  `DeserializeEngine`; `memory_stats/{counter, engine, release}` expõe limites
  suave/rígido de heap, semântica de redefinição de `sqlite3_memory_highwater`
  e cotas de liberação `RelaxationAttempt`.
- **Catálogos de opcodes/resultados da VDBE e quadros de janela
  (`opcode_catalog`, `result_codes`, `window_frame_api`)** —
  `opcode_catalog/{metadata, operand_shape, effects, error_codes}` congela
  códigos wire, layouts de slots, efeitos de pureza/DML/içamento (hoist) e
  mapeamentos `OpcodeDbError`;
  `result_codes/{changeset, checkpoint, function, vtab}` reúne constantes da
  C-API de conflito, checkpoint, flags de função e restrições de tabela virtual;
  e `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}`
  valida quadros `ROWS`/`RANGE`/`GROUPS`, limites e cláusulas `EXCLUDE`.
- **Estrutura de fuzzing e vetores de teste canônicos (`fuzz`,
  `test_vectors`)** — `fuzz/{mutation, corpus, crash, grammar, format, wal}`
  fornece mutadores determinísticos de gramática SQL, bytes de formato de
  arquivo e quadros WAL sobre `DstSeed`, junto a um `Corpus` com envelhecimento
  e um `CrashBucket` com deduplicação por assinatura;
  `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` fornece
  vetores de teste canônicos de formato wire para varints, registros, checksums
  de WAL e células de árvore B.

### Backup da C-API, streaming de sessão, extensões, CTEs e controle de VFS {#capi-session-extensions-and-vfs-control-subsystems}

Doze subsistemas adicionais da C-API modelam manutenção incremental, vinculação
de ponteiros tipados, iteração de changesets, registro de funções de usuário e
colações, CTEs, execução por callback e controle de arquivos VFS:

- **C-APIs de manutenção e checkpoint WAL (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`
  calcula razões de páginas livres e invoca políticas de recuperação;
  `backup_api/{handle, outcome, request}` modela orçamentos de páginas de
  `sqlite3_backup_step`, percentuais de progresso e valores `BackupOutcome`
  passíveis de retentativa ou terminais; e
  `checkpoint_api/{autoconfig, progress, request}` rastreia limiares de
  `sqlite3_wal_autocheckpoint` e quadros restantes de preenchimento (backfill)
  do WAL.
- **Vinculação de ponteiros tipados e streaming de sessão (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`
  impõe isolamento baseado em 1 e restrito por tag para `sqlite3_bind_pointer` /
  `sqlite3_value_pointer`; `changegroup/{group, ingest, outcome}` rastreia
  entradas e resultados de fusão de changesets vinculados ao esquema; e
  `changeset_iter/{op, iter_state, apply}` modela tabelas de colunas para
  `INSERT`/`UPDATE`/`DELETE`, estados de iterador `SQLITE_ROW`/`SQLITE_DONE`,
  `FilterVerdict` e `ApplyFlags`.
- **Funções de usuário, colações e contexto de execução (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`
  gerencia slots `AuxRegistry` por argumento, valores `FnResult` e dimensionamento
  único de `sqlite3_aggregate_context`; `create_collation/{spec, needed, outcome}`
  valida codificações e ganchos `sqlite3_collation_needed`; e
  `create_function/{kind, spec, outcome}` classifica callbacks escalares, de
  agregação e de janela e verifica limites de `n_arg` (`-1..=127`).
- **CTEs, `sqlite3_exec` e controle de arquivos VFS (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}` rastreia
  dicas `MATERIALIZED` / `NOT MATERIALIZED`, aridade explícita de colunas e
  detecção de CTEs duplicadas; `exec/{callback, row, engine}` modela
  `CallbackDecision`, colunas tipadas `ExecRow` e `ExecOutcome`; e
  `file_control/{opcode, request, result}` mapeia códigos `SQLITE_FCNTL_*`,
  capacidade de escrita e propagação em cascata `SQLITE_NOTFOUND` na cadeia VFS.

### Ciclo de vida da C-API, FTS5, planejamento de consultas, aritmética e subsistemas de integridade {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

Dezessete subsistemas adicionais em Verum puro cobrem nomes de arquivos e ciclo
de vida da C-API, verificações de armazenamento de freelist e hot-journal,
superfícies de extensão e ranqueamento FTS5, modelos de planejador SQL, índices
e DDL, além de verificação de estouro de inteiros e percurso de integridade:

- **Nomes de arquivos, ciclo de vida de instruções/alocador e inicialização de
  tempo de execução (`filename_api`, `finalize`, `free_api`, `get_table_api`,
  `initialize`)** — `filename_api/{filename, uri, engine}` deriva arquivos
  auxiliares `-journal`/`-wal`/`-mj` e implementa
  `sqlite3_uri_{parameter,boolean,int64,key}`; `finalize/{action, outcome}`
  modela `finalize`/`reset`/`clear_bindings` e o colapso do último erro
  persistente de step; `free_api/{ptr, engine}` fornece rastreamento de
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` com preservação de
  handles em OOM; `get_table_api/{matrix, engine}` constrói tabelas
  `ResultMatrix` de `(nRow + 1) * nColumn`; e `initialize/{phase, engine}`
  conduz a inicialização idempotente de subsistemas de `sqlite3_initialize`.
- **Registro de vtables FTS5 e ranqueamento BM25 (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}` codifica o controle de
  versão `iVersion` de `Fts5Api` (`>= 3` para tokenizadores v2) e registros de
  tokenizadores e funções auxiliares com verificação de duplicatas;
  `fts5_ranking_api/{params, score}` modela `Bm25Params` (`k1=1.2`, `b=0.75`),
  `idf_rank` monotônico, `term_score` normalizado por comprimento e a
  polaridade invertida de `bm25()` do SQLite.
- **Planejamento de consultas, junções, DDL e metadados de índices
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}` seleciona
  `JsLeftThenRightFillup` para `FULL OUTER JOIN` e fixa portas de reordenação
  para junções externas/CROSS; `generated_col_api/{storage, spec}` separa
  colunas geradas `VIRTUAL` de `STORED` que consomem disco;
  `having_clause_api/{reference, rule}` impõe a legalidade de `GROUP BY` e
  agregações; `identifier_quote_api/{style, classify}` classifica delimitadores
  de identificadores SQL-92, MSSQL e MySQL; e
  `index_key_sort_api/{nulls_policy, key_column}` junto com
  `index_variants/{kind, descriptor, estimator}` modelam a resolução de
  `NULLS FIRST`/`LAST`, a cobertura de colunas de índice e os ajustes de custo
  por tipo.
- **Geometria de freelist, detecção de hot-journal, aritmética de estouro e
  percurso de integridade (`freelist_api`, `hot_journal_detector`,
  `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}` calcula a capacidade de tronco com cabeçalho de
  8 bytes / slot de folha de 4 bytes; `hot_journal_detector/{signal, verdict}`
  classifica cinco estados de journal antes de leitura/reprodução;
  `integer_overflow_api/{policy, arithmetic}` combina os padrões
  `OpPromoteReal`/`OpWrap`/`OpError` com sondas exatas de estouro `Int64`,
  incluindo `INT64_MIN`; e `integrity_walker_api/{finding, walker}` classifica
  achados estruturais/lógicos e formata contagens de relatórios de
  `PRAGMA integrity_check`.

### Interrupções, vtables de E/S, JSON1/JSONB, palavras-chave, limites e subsistemas de alocador {#interrupt-json-keyword-and-allocator-subsystems}

Dezoito subsistemas adicionais em Verum puro cobrem cancelamento cooperativo,
cursores de instruções e vtables de E/S do VFS, a superfície de especificação
JSON1/JSONB, metadados de palavras-chave e esquema do SQLite, limites em tempo
de execução, registros de funções matemáticas e ganchos de alocador
personalizado / injeção de falhas:

- **Cancelamento, vtables de E/S, iteração de instruções e cabeçalhos de
  journal (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}` conduz o ciclo de vida
  de cancelamento `ItArmed` → `ItFiring` → `ItServed` e a cadência de ticks da
  VDBE; `interrupt_deadline/{deadline, engine}` adiciona prazos em
  nanossegundos de disparo único; `io_methods/{method_set, version}` valida as
  capacidades WAL e mmap v1/v2/v3 de `sqlite3_io_methods`;
  `iter/{outcome, cursor, collect}` envolve resultados
  `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` em laços `StmtCursor` e `collect_all`
  seguros quanto ao estado terminal; e
  `journal_header_api/{constants, header}` valida o número mágico de 28 bytes
  do rollback-journal, tamanhos de página/setor em potência de dois e
  comprimentos pré-sincronização `0xFFFFFFFF`.
- **Superfície de especificação JSON1 e JSONB (`json1_fn_taxonomy`,
  `json_each_api`, `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}` cataloga todas as 16 funções JSON1 e seus
  limites de aridade; `json_each_api/{mode, row_shape}` modela as saídas de 8
  colunas de `json_each`/`json_tree`; `json_path_api/{segment, path}` impõe a
  boa formação apenas na raiz `$` e as regras de caminhos concretos vs curingas;
  `json_subtype/{tag, dispatch}` gerencia a propagação do subtipo `'J'`
  (`0x4A`); e `jsonb_binary_format/{element, header}` codifica/decodifica os 13
  nibbles de elemento JSONB e cabeçalhos de comprimento embutidos de 1 byte ou
  estendidos de 1/2/4/8 bytes.
- **Palavras-chave, metadados de esquema e registro matemático (`keyword_api`,
  `keyword_conflict_table`, `master_btree_meta`, `math_fn_package`)** —
  `keyword_api/{table, engine}` expõe `sqlite3_keyword_{count,name,check}`
  sobre a lista canônica de palavras-chave do SQLite;
  `keyword_conflict_table/{class_, entry}` classifica palavras-chave totalmente
  reservadas, reservadas por contexto e de fallback por posição gramatical;
  `master_btree_meta/{meta, row}` mapeia índices `MetaSlot` do cabeçalho
  (`0..7`, `15`) e linhas de `sqlite_schema` / autoíndices internos; e
  `math_fn_package/{kind, registry}` registra as 30 funções matemáticas
  integradas do SQLite em 7 grupos.
- **Limites, lookaside, vtables de memória personalizadas e injeção de falhas
  de malloc (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}` impõe todos os
  12 tetos rígidos `SQLITE_LIMIT_*` com semântica de consulta/redução/limitação
  de `sqlite3_limit`; `lookaside_allocator_api/{config, stats}` modela slots de
  lookaside de 120 KB, taxas de acertos e esgotamento;
  `mem_methods/{vtable, stats, engine}` verifica a viabilidade de
  `sqlite3_mem_methods` e o `default_roundup` de 8 bytes; e
  `malloc_fault_injection/{schedule, engine}` conduz agendas determinísticas de
  ENOMEM `FsAfterNth`/`FsEveryNth`/`FsAlways`.

### Subsistemas de VFS/mmap, mutexes, paginador/pcache, dicas do planejador e preparação {#vfs-mutex-pager-pcache-and-prepare-subsystems}

Dezoito subsistemas adicionais em Verum puro cobrem políticas de VFS em
memória/mmap, abstração de SO e mutex, máquinas de estado do paginador/pcache,
otimizações de barreiras e prefixos do planejador SQL, inventários de PRAGMAs e
configuração de conexões `sqlite3_prepare` / `open_v2`:

- **Políticas de memória/mmap do VFS, inicialização de SO e `open_v2`
  (`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** —
  `memdb_vfs_api/{policy, uri}` rastreia limites de tamanho máximo/imutabilidade
  de memdb e URIs `:memory:` / `file:/memdb`; `mmap_region_api/{policy, region}`
  impõe tetos `SQLITE_MAX_MMAP_SIZE` e contenção/sobreposição de regiões;
  `os_init_api/{phase, engine}` conduz `sqlite3_os_init` / `sqlite3_os_end`; e
  `open_v2/{flags, target, result}` valida flags `SQLITE_OPEN_*`, resolve tipos
  de destino e envolve resultados.
- **Abstração de mutex e registros de instruções (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`
  implementa os 11 códigos `MutexClass` do SQLite, estado de propriedade rápida
  ou recursiva e `NoopMethods`/`TrackingMethods`;
  `mutex_assertions/{mode, engine}` modela asserções de depuração
  `sqlite3_mutex_held`/`notheld` vs operações nulas em release;
  `next_stmt/{stmt_list, engine}` percorre instruções ativas da conexão;
  `prepare/{flags, request, result}` captura flags e resultados de
  `sqlite3_prepare[_v2|_v3]`; e `pragma_op_list/{category, names}` indexa a
  taxonomia canônica de PRAGMAs do SQLite.
- **Máquina de estados do paginador, páginas de overflow e pilha completa de
  pcache (`pager_state_machine`, `overflow_page_api`, `page_struct`,
  `pcache_api`, `pcache_dirty_list`, `pcache_methods`)** —
  `pager_state_machine/{state, transition}` verifica invariantes de
  bloqueio/escrita em todos os 7 estados do paginador;
  `overflow_page_api/{layout, chain}` calcula divisões de carga útil em linha vs
  overflow e contagens de cadeias; `page_struct/{extra, page}` modela o
  alinhamento `PCACHE_HDRSZ`; `pcache_api/{page_slot, cache, engine}` implementa
  fixação LRU, rastreamento de páginas sujas e truncamento;
  `pcache_dirty_list/{state, list}` gerencia despejo de páginas sujas MRU/LRU; e
  `pcache_methods/{flags, vtable, engine}` controla demandas de alocação de
  `sqlite3_pcache_methods2`.
- **Barreiras de ordem de junção, índices parciais e otimização de prefixo
  LIKE/GLOB (`omit_join_ordering`, `partial_index_api`, `prefix_like_opt`)** —
  `omit_join_ordering/{reason, lattice}` combina barreiras de junção rígidas vs
  de preferência em um reticulado de bitmap;
  `partial_index_api/{spec, applicability}` classifica a implicação de índices
  parciais (`usable`/`unusable`/`inconclusive`); e
  `prefix_like_opt/{pattern, range}` extrai prefixos livres de curingas e
  calcula limites semiabertos `[lo, hi)` de varredura do planejador.

### Subsistemas de preupdate, formatação/PRNG, regras do planejador, resultados/RETURNING, R-tree e savepoints {#preupdate-planner-result-returning-and-savepoint-subsystems}

Dezoito subsistemas adicionais em Verum puro cobrem hooks de preupdate,
`printf`/PRNG/aleatoriedade do SQLite, callbacks de progresso da VM,
transformações de subconsultas do planejador, rebasing de sessão, CTEs
recursivas, liberação de memória, APIs de resultado de função/RETURNING, valores
de linha e rowids, metadados de geometria/índice R-tree e pilhas de savepoints:

- **Hooks de preupdate, callbacks de progresso, liberação global de memória e
  rebasing (`preupdate_api`, `progress`, `release_memory_global`, `rebaser`)** —
  `preupdate_api/{context, value_view}` modela contextos de preupdate de
  rowid/coluna para `INSERT`/`DELETE`/`UPDATE` e guardas de acesso de visão de
  valores `old`/`new`; `progress/{handler, tick, engine}` dispara callbacks
  periódicos de progresso por opcode da VM e decisões de interrupção;
  `release_memory_global/{request, engine}` conduz a contabilização do pool
  recuperável de `sqlite3_release_memory`; e `rebaser/{config, handle, outcome}`
  gerencia a configuração, handles e resultados do rebasing de conflitos de
  sessão.
- **`printf` do SQLite, PRNG ARC4 e API de aleatoriedade (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}` trata
  especificadores de conversão do SQLite (`%q`/`%Q`/`%w`/`%z`) com construtores
  limitados e contabilização; `prng/{seed, arc4, engine}` fornece extrações
  determinísticas de fluxo de chave ARC4 e `reset_prng`; e
  `randomness_api/{request, engine}` rastreia transições de operação nula,
  ressemeadura e preenchimento de `sqlite3_randomness`.
- **Transformações de subconsultas do planejador e filas de CTEs recursivas
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}`
  controla o pushdown de WHERE através de barreiras de `LIMIT`/janela/`DISTINCT`;
  `query_flattening_rule/{rule, context}` avalia as 21 condições de achatamento
  de subconsultas do SQLite; `query_invariant_hoist/{dependency, plan}` separa
  expressões invariantes de laço das voláteis para içamento; e
  `recursive_cte_queue/{mode, queue}` rastreia filas de trabalho BFS/DFS e
  profundidade de pico.
- **Resultados de função, `RETURNING`, valores de linha e rowids (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** —
  `result_api/{error, payload, engine}` trata cargas úteis `sqlite3_result_*`,
  subtipos e sobrescritas com limpeza de erro;
  `returning_clause_api/{spec, row, engine}` expande projeções `RETURNING`
  (`*`/coluna/rowid/expressão) e valida a aridade das linhas emitidas;
  `row_value_api/{shape, compare}` implementa verificações de aridade de tuplas,
  comparações seguras para nulos e lógica trivalorada `Tri`; e
  `rowid_api/{kind, policy}` classifica tabelas clássicas, `INTEGER PRIMARY KEY`,
  `AUTOINCREMENT` e `WITHOUT ROWID`, além dos esquemas de alocação.
- **Metadados de geometria/índice R-tree e pilhas de savepoints (`rtree_geom`,
  `rtree_index_info`, `savepoint_ops_api`)** —
  `rtree_geom/{verdict, registration}` codifica poda de subárvores
  `outside`/`partial`/`inside` e registros de callbacks geométricos deduplicados
  por `(name, kind)`; `rtree_index_info/{bbox, node}` calcula interseção e
  extensão de caixas delimitadoras N-dimensionais e limiares de ramificação de
  páginas; e `savepoint_ops_api/{op, stack}` aplica o desenrolamento de `BEGIN`,
  `ROLLBACK TO` e `RELEASE` em pilhas aninhadas de savepoints.

### Subsistemas de scanstatus, esquema/sessão, encerramento, snapshots, ordenador/heap e instruções {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

Dezoito subsistemas adicionais em Verum puro cobrem perfilamento `scanstatus_v2`,
migração de esquema e contadores de versão de cabeçalho, anexação de sessão e
nomenclatura de tabelas virtuais shadow, encerramento ordenado do motor e
limitação de espera, snapshots WAL e níveis de isolamento, pressão de soft-heap
e ordenação externa, arquivos SQLAR, introspecção de agregações/instruções,
mapeamento de parâmetros, correspondência de strings e registros de sub-journal:

- **Perfilamento scanstatus, migrações de esquema e contadores de versão de
  cabeçalho (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}` modela campos `SQLITE_SCANSTAT_*`,
  requisições complexas de busca, verificações de formato de valores e
  redefinição de contadores; `schema_migration_state/{phase, session}` rastreia
  reconstruções de esquema em 7 fases, fases de bloqueio de escrita e progresso
  de linhas/índices; e `schema_version_api/{counters, engine}` gerencia
  `schema_version`, `user_version`, números mágicos `application_id` e guardas
  somente leitura/gravável.
- **Handles de sessão, regras de anexação e metadados shadow de tabelas virtuais
  (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}` conduz a anexação de tabelas, 12 operações
  da API de sessão e resultados normalizados; `session_attach_api/{mode, session}`
  impõe anexação explícita/total/por filtro e ignora tabelas virtuais e
  WITHOUT ROWID; e `shadow_vtab_meta_api/{fts5_family, rtree_family}` enumera
  sufixos de tabelas shadow FTS5 e R-tree e regras de criação.
- **Encerramento ordenado, limitação de espera e APIs de snapshot/isolamento WAL
  (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}` desmonta os 5 subsistemas na ordem
  inversa de inicialização em microetapas de drenagem/fechamento;
  `sleep_api/{request, engine}` trata requisições no-op e limitação ao piso de
  granularidade mínima; `snapshot_api/{handle, op, result}` ordena marcas d'água
  WAL e normaliza operações `sqlite3_snapshot_*`; e
  `snapshot_isolation_api/{handle, level}` classifica anomalias de leitura e
  identidade de snapshot em `READ COMMITTED`, `REPEATABLE READ` e
  `SERIALIZABLE`.
- **Pressão de soft-heap, ordenação externa PMA, arquivos SQLAR e sub-journals
  (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}` rastreia uso de marca d'água máxima,
  callbacks de pressão e admissão de recuperação/limite rígido;
  `sorter_api/{state, pma, engine}` gerencia execuções PMA com spill automático
  e drenagem por mesclagem; `sqlar_api/{compress, entry}` decide limiares de
  compressão e taxas de arquivo/diretório no arquivo compactado; e
  `subjournal_api/{mark, record}` calcula contagens de rollback de savepoints,
  marcas de truncamento e deslocamentos em disco de registros de sub-journal.
- **Callbacks de agregação, introspecção de instruções, slots de parâmetros e
  correspondência de strings (`stmt_aggregate_api`, `stmt_introspect`,
  `stmt_param_mapping`, `strcmp_api`)** — `stmt_aggregate_api/{callback, lifecycle}`
  rastreia callbacks simples vs. janela `xStep`/`xFinal`/`xValue`/`xInverse` e
  linhas de janela ativas; `stmt_introspect/{counter, flags, sql_view}` expõe
  contadores `SQLITE_STMTSTATUS_*`, flags `busy`/`readonly`/`explain` e visões
  SQL original/expandida/normalizada; `stmt_param_mapping/{form, mapping}`
  mapeia marcadores `?`/`?NNN`/`:name`/`@name`/`$name` para slots indexados em
  1; e `strcmp_api/{compare, glob, like}` fornece correspondência iterativa
  `stricmp`/`strnicmp`, `strglob` e `strlike` com escape.

### Subsistemas de subprogramas, estruturas de teste, rastreamento, gatilhos, 2PC e unlock-notify {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

Dezoito subsistemas adicionais em Verum puro cobrem subprogramas VDBE, reflexão
de tabelas, slots de diretórios temporários/de dados, opcodes de controle de
teste, estruturas de teste unificadas, regras de rebaixamento do modo
threadsafe, tokenização SQL/FTS5, callbacks de rastreamento v1/v2,
especificações de gatilhos, commit em duas fases, operações de rollback de
transação, restrições de unicidade/chave estrangeira, estilos de bloqueio VFS
Unix, detecção de deadlock em unlock-notify e validação de `UPDATE ... FROM`:

- **Subprogramas VDBE, reflexão de tabelas, caminhos temporários e segurança de
  threads (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}` rastreia subprogramas de
  gatilhos/CTEs, detecção limitada de ciclos em `RecursionGuard` e invalidação
  por `DROP TABLE`; `table_metadata/{column_info, query}` verifica a
  consistência de autoincremento e deriva afinidades de tipos do SQLite;
  `temp_path/{slot, engine}` impõe congelamentos pós-`sqlite3_initialize` em
  slots temporários/de dados; e `threadsafe/{mode, engine}` impõe o modelo de
  threading somente de rebaixamento do SQLite.
- **Opcodes de controle de teste, estruturas de teste unificadas e
  tokenizadores (`test_control`, `testing`, `token_kind_api`,
  `tokenizer_interface_api`)** — `test_control/{opcode, engine}` classifica 29
  opcodes `SQLITE_TESTCTRL_*` segundo a segurança em produção;
  `testing/{coverage, differential, dst, fuzz, test_vectors}` integra cotas de
  cobertura por fase, comparadores diferenciais de conjuntos de linhas/erros,
  relógios/escalonadores/registros determinísticos, fuzzers `PropertyMutator` e
  vetores de bytes; `token_kind_api/{kind, properties}` categoriza 13 classes
  de tokens do lexer SQL e intervalos de bytes; e
  `tokenizer_interface_api/{method, token}` modela modos `xTokenize` do FTS5 e
  fluxos de tokens colocalizados.
- **Superfícies de rastreamento v1/v2 (`trace`, `trace_v1_legacy`,
  `trace_v2_api`)** — `trace/{event, payload, handler}` compõe conjuntos de
  bits `TraceMask`, payloads tipados de instrução/perfil/linha/fechamento e
  observadores `TraceHandler`; `trace_v1_legacy/{kind, engine}` preserva os
  ganchos obsoletos `sqlite3_trace` / `sqlite3_profile`; e
  `trace_v2_api/{mask, callback, engine}` rastreia transições de
  ativação/desativação de `sqlite3_trace_v2` e contadores de eventos entregues
  vs. descartados.
- **Gatilhos, 2PC, operações de rollback e restrições de unicidade/FK
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`
  modela restrições `BEFORE`/`AFTER`/`INSTEAD OF` em visões vs. tabelas e
  visibilidade `OLD`/`NEW`; `two_phase_commit_api/{phase, coordinator}` conduz
  fases de commit multi-BD com master/sub-journal e recuperação de falhas;
  `txn_rollback_ops/{mode, op, outcome}` codifica bloqueios
  `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` e resultados de transação; e
  `unique_constraint_api/{kind, fk_action, constraint}` captura semântica de
  `PRIMARY KEY`/`UNIQUE`, cinco ações referenciais e verificações de aridade de
  FKs compostas.
- **Estilos de bloqueio VFS Unix, verificações de deadlock em unlock-notify e
  `UPDATE ... FROM` (`unix_vfs_lock_style`, `unlock_notify`,
  `update_from_api`)** — `unix_vfs_lock_style/{style, decision}` resolve
  bloqueios `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` a partir das capacidades
  do sistema de arquivos e sobrescritas `unix-none`;
  `unlock_notify/{request, engine}` rastreia grafos de espera (waits-for),
  rejeita ciclos próprios/transitivos com `SQLITE_LOCKED` (`6`) e drena os
  aguardadores na liberação do bloqueador; e `update_from_api/{source, spec}`
  verifica tipos de fonte e rejeita atualizações de alvo com autojunção.

### Subsistemas de upsert, modelos de valor/VDBE, invariantes, VFS/vtab, WAL2/checkpoint e WHERE/janela {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Vinte e três subsistemas adicionais em Verum puro completam a superfície de
catálogo `u..z` abrangendo UPSERT, UTF-16, VACUUM INTO, modelos de
`sqlite3_value` e registradores, invariantes estruturais puros, APIs de
versão/VFS/SHM, metadados de visões/tabelas virtuais, planejamento de
WAL2/quadros WAL/checkpoint, modelagem de custo de WHERE, caminhos VFS Win32,
partições de janela e quadros argv de `xFilter`:

- **UPSERT, UTF-16, `VACUUM INTO` e modelos de `sqlite3_value` / registradores
  VDBE (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`
  modela alvos e ações de `ON CONFLICT`; `utf16_codec/{byte_order, codec}`
  codifica/decodifica unidades `u16` LE/BE e troca pares;
  `vacuum_into_api/{mode, spec}` separa reconstruções exclusivas in-place de
  `VACUUM INTO` concorrente; `value_api/{datatype, value, engine}` e
  `value_dup_api/{handle, registry}` expõem acessores `sqlite3_value_*` e
  duplicação segura contra liberação dupla; e
  `vdbe_register_model/{kind, flags, cell}` impõe bits de posse de buffer
  `MEM_*` mutuamente exclusivos.
- **Invariantes estruturais e registros de versão/VFS/SHM (`verify`,
  `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`
  fixa invariantes de ordenação/preenchimento de B-tree, validade de cabeçalho
  de arquivo, limites de junção/agregação, reticulados de tags VDBE e
  recuperação WAL; `version_api/{identity, compile_option, engine}` serve
  `sqlite3_libversion` e opções de compilação `SQLITE_*` insensíveis a
  maiúsculas/minúsculas; `vfs_api/{entry, registry}` gerencia registro de VFS e
  promoção do padrão; `vfs_xshm_methods/{method, lock_op}` valida intervalos de
  bloqueio `SQLITE_SHM_*` de 8 slots; e `win32_vfs_paths/{kind, prefix}` trata
  a prefixação de caminhos longos `MAX_PATH` do Win32 (`\\?\` / `\\?\UNC\`).
- **Variantes de visão e metadados/despacho de tabelas virtuais
  (`view_variants_api`, `virtual_column_api`, `vtab_collation`, `vtab_in`,
  `vtab_module`, `xfilter_argv_api`)** — `view_variants_api/{scope, spec}`
  rastreia escopos de visão `main`/`temp`/anexados;
  `virtual_column_api/{kind, spec}` separa colunas normais, `HIDDEN` e geradas
  `VIRTUAL`/`STORED`; `vtab_collation/{lookup, engine}` resolve ordenações por
  restrição com fallback `BINARY`; `vtab_in/{mode, registry}` rastreia estados
  de consulta/commit/reversão de `sqlite3_vtab_in`;
  `vtab_module/{method_set, version}` valida slots obrigatórios de vtab e
  consistência de `iVersion` 1–4; e `xfilter_argv_api/{slot, frame}` verifica
  quadros de pushdown `LIMIT`/`OFFSET`.
- **Modo WAL2 de slot duplo, layout de quadros WAL e planos de checkpoint
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** —
  `wal2_mode_api/{slot, engine}` coordena rotação `wal-0`/`wal-1` de escritor
  único e drenagem de checkpoint;
  `wal_frame_layout/{constants, file_header, frame_header}` valida cabeçalhos de
  arquivo de 32 bytes, cabeçalhos de quadro de 24 bytes, números mágicos,
  tamanhos de página e salts; e `walblock/{mode, result, engine}` constrói
  planos passo a passo para checkpoints `PASSIVE`, `FULL`, `RESTART` e
  `TRUNCATE`.
- **Termos do planejador WHERE, modelagem de custo log-est e partições de janela
  (`where_clause_term_api`, `where_loop_cost_model`, `window_partition_api`)** —
  `where_clause_term_api/{operator, term, clause}` classifica termos sargáveis,
  escopos de cursor e igualdades de junção;
  `where_loop_cost_model/{logest, loop_}` calcula custos de estimativa
  logarítmica em ponto fixo e dominância de laços; e
  `window_partition_api/{boundary, runner}` detecta fronteiras de partição e
  rastreia contagens de linhas por partição.

### Subsistemas de afinidade, vinculação, bitvec, célula B-tree, changeset, checkpoint, colação e commit {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

Vinte e dois subsistemas adicionais em Verum puro sob o catálogo `a..c` cobrem
afinidade de tipos do SQLite, restrições de `ALTER TABLE`, `ATTACH`/`DETACH` e
ganchos de autorizador, vinculação de parâmetros/blobs/texto/zeroblobs, bitvecs
do paginador e cabeçalhos de células B-tree, políticas e códigos de operação de
aplicação de changesets, intervalos de checkpoint, somas de verificação de
arquivos, slots de dados de cliente, colações, acessores de origem de coluna e
UTF-16, notificações de commit em duas fases, catálogos de opções de compilação
e inferência de colunas em `CREATE TABLE`:

- **Afinidade, alteração de esquema, `ATTACH`/`DETACH` e ganchos de autorizador
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}` implementa
  as regras de afinidade insensíveis a maiúsculas/minúsculas da §3.1 do SQLite,
  compatibilidade STRICT e prioridades de coerção; `alter_table_api/restriction`
  classifica rejeições de esquema em `ADD COLUMN` e `DROP COLUMN`;
  `attach_detach_api/{directive, engine}` impõe aliases reservados
  `main`/`temp`, limites de anexação e buscas insensíveis a
  maiúsculas/minúsculas; e `authorizer_api/{decision, engine}` modela vereditos
  de bloqueio de prepare `SQLITE_OK`/`DENY`/`IGNORE` e o estado dos slots.
- **Vinculação de parâmetros, blobs, texto e zeroblobs (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}` valida tamanhos de blob v1 de 32 bits
  (`INT32_MAX`) e v2 de 64 bits e mapeia violações para
  `SQLITE_RANGE`/`MISUSE`/`TOOBIG`; `bind_parameter_api/{descriptor, table}`
  mapeia parâmetros `?`/`?NNN`/`:name`/`@name`/`$name` para slots indexados em
  1; `bind_text_v2/{spec, engine}` impõe contagens pares de bytes para
  vinculações UTF-16; e `bind_zeroblob/{spec, engine}` limita tamanhos v1
  negativos a blobs de comprimento zero e impõe limites `LimitBudget` de
  conexão em vinculações v2.
- **Bitvecs e análise de células B-tree (`bitvec_api`, `bitvec_test_api`,
  `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}` modela folhas de 512
  bytes (4096 bits), nós hash de 125 entradas e promoção a partir de 126
  elementos para nós internos; `bitvec_test_api/{bitvec, harness}` conduz
  agendas de set/clear/reset em `PagerBitmap` arredondado a bytes com
  contadores de duplicatas/falhas; e `btree_cell_parse_api/{cell_kind, parsed}`
  valida bytes de tipo de página (`0x0D`/`0x05`/`0x0A`/`0x02`), cadeias de
  overflow e invariantes estruturais.
- **Políticas/opcodes de changeset, checkpoints, checksums e dados de cliente
  (`changeset_apply_policy`, `changeset_op_codes`, `checkpoint_frame_range`,
  `cksm_file`, `client_data`)** — `changeset_apply_policy/{flags, policy}`
  rastreia bits `SQLITE_CHANGESETAPPLY_*` e resultados por conflito;
  `changeset_op_codes/{conflict, row_op}` mapeia razões de conflito (1–5),
  disposições (`OMIT`/`REPLACE`/`ABORT`) e operações de linha
  (`INSERT`/`UPDATE`/`DELETE`); `checkpoint_frame_range/{range, session}` drena
  intervalos inclusivos de quadros indexados em 1 pelas fases de cópia,
  sincronização, truncamento e conclusão; `cksm_file/{status, engine}` conduz
  passagens de bytes reservados e corrupção de `SQLITE_FCNTL_CKSM_FILE`; e
  `client_data/registry` armazena slots de handles nomeados por conexão com
  destrutores de liberação.
- **Colações, metadados de coluna/UTF-16, commit em duas fases, opções de
  compilação e padrões de `CREATE TABLE` (`collation_policy_api`,
  `column_origin`, `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`
  implementa `BINARY`, `NOCASE` com dobramento ASCII e `RTRIM` com remoção de
  espaços à direita; `column_origin/{info, engine}` e
  `column_text16/{view, engine}` expõem metadados de origem de coluna e
  acessores UTF-16 de bytes/unidades de código;
  `commit_phasetwo/{phase, engine}` rastreia transições de estado de
  `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`);
  `compile_option_detail/{category, flags}` indexa flags de compilação
  conhecidas `SQLITE_*` de forma insensível a maiúsculas/minúsculas; e
  `create_table_default_cols/{implicit, infer}` trata aliases
  `rowid`/`_rowid_`/`oid` e a desambiguação de colisões `_N` em
  `CREATE TABLE ... AS SELECT`.

### Subsistemas de referências entre bancos, vtabs CSV/dbpage/declare, handles de banco, DQS, EQP/EXPLAIN, planejadores de expressão e códigos estendidos {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Vinte e um subsistemas adicionais em Verum puro completam o catálogo multiarquivo
`c..e` abrangendo resolução de esquemas entre bancos de dados, declarações de
vtabs CSV/`sqlite_dbpage`/vtab, dicas de cursor, metadados de objetos de arquivo
e handles de banco de dados, liberação de memória lookaside, valores padrão,
chaves estrangeiras adiadas, destrutores de vinculação, strings entre aspas
duplas, planejamento de descarte de módulos, formatação de `EXPLAIN`/`EXPLAIN
QUERY PLAN`, callbacks de linha de exec, dobramento de constantes/descorrelação/
indexação/precedência de expressões e projeção de códigos de resultado
estendidos:

- **Referências entre bancos, dicas de cursor, handles de banco, objetos de
  arquivo e liberação de memória (`cross_db_ref_api`, `cursor_hint_codes`,
  `database_file_object`, `db_handle`, `db_release_memory_api`)** —
  `cross_db_ref_api/{reference, resolver}` resolve tabelas qualificadas e não
  qualificadas na ordem `main → temp → attached`;
  `cursor_hint_codes/{flag, hint}` codifica bits de busca/carga em lote
  `BTREE_*` e dicas de intervalo/flag; `database_file_object/{handle, registry}`
  e `db_handle/{handle, engine}` expõem mapeamentos esquema-para-arquivo e
  acessores `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`; e
  `db_release_memory_api/{lookaside, engine}` drena slabs lookaside de tamanho
  fixo juntamente com bytes liberáveis do cache de páginas.
- **Opções/guardas/declarações de tabelas virtuais e planos de descarte de
  módulos (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`,
  `drop_modules`)** — `csv_vtab_api/{options, schema}` modela opções de
  delimitador/aspas CSV e inferência `CREATE TABLE x(c0 TEXT, ...)`;
  `dbpage_vtab_api/{row, write_guard}` impõe guardas de escrita somente leitura,
  `writable_schema` na página 1 e transação ativa;
  `declare_vtab_api/{declaration, engine}` valida declarações `CREATE` de
  tabelas virtuais; e `drop_modules/{keep_list, plan}` particiona módulos
  registrados em conjuntos de manutenção e descarte em torno de
  `recommended_safe_keep`.
- **Valores padrão, chaves estrangeiras adiadas, destrutores e strings entre
  aspas duplas (`default_value_api`, `deferred_fk_api`, `destructor_api`,
  `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`
  distingue constantes de tempo de execução `CURRENT_*`, literais e expressões
  não permitidas em `ADD COLUMN`; `deferred_fk_api/{constraint_mode,
  violation_set}` rastreia a aplicação de chaves estrangeiras no nível de
  instrução vs commit e contagens de violações pendentes;
  `destructor_api/{kind, engine}` modela ponteiros
  `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` e contabilização de invocações;
  e `double_quoted_string_api/{context, resolver}` impõe regras de fallback DQS
  defensivas/legadas enquanto rejeita DQS legado em `PRAGMA`.
- **Saída de plano de consulta / opcodes, callbacks de exec e códigos de
  resultado estendidos (`eqp_node_emitter`, `exec_row_callback`,
  `explain_opcode_dump`, `extended_codes`)** — `eqp_node_emitter/{node,
  render}` rastreia profundidades de nós `EXPLAIN QUERY PLAN` seguras contra
  ciclos e renderiza árvores indentadas com `|--`;
  `exec_row_callback/{row, verdict}` verifica a aridade da linha de callback e
  mapeia retornos diferentes de zero para `SQLITE_ABORT` (`4`);
  `explain_opcode_dump/{row, formatter}` formata linhas `EXPLAIN` de oito
  colunas delimitadas por pipe; e `extended_codes/{state, engine}` projeta
  códigos de erro estendidos ou os mascara para seu código primário de 8 bits
  quando desabilitados.
- **Dobramento de constantes de expressão, descorrelação, índices de expressão
  e precedência de operadores (`expr_const_folding`, `expr_decorrelation`,
  `expr_index_api`, `expr_precedence_api`)** — `expr_const_folding/{level,
  classify}` avalia o reticulado de ínfimo de dobramento de constantes em
  quatro níveis e a elegibilidade para içamento de laço de linhas;
  `expr_decorrelation/{position, eligibility}` classifica vereditos de
  descorrelação de subconsultas semi-join, anti-semi-join, escalares e `FROM`;
  `expr_index_api/{expr_key, spec}` separa índices simples, mistos e puramente
  de expressão; e `expr_precedence_api/{op, level}` codifica os 32 operadores
  de expressão do SQLite em 11 níveis de precedência e associatividade
  esquerda/direita/não associativa.

### Flags VFS e catálogos de arquivo único `a..c` {#vfs-flags-and-a-c-catalogue-subsystems}

Cinco catálogos de flags VFS de L0 e trinta e quatro catálogos de arquivo
único `a..c` estendem a conformidade no interpretador sobre máscaras de bits
da C-API do SQLite, portas de PRAGMA, regras de balanceamento/busca em árvore
B, acessores de parâmetros/colunas e avaliadores de expressões SQL:

- **Catálogos de flags VFS de L0 (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — codificam `SQLITE_ACCESS_*`, classes de
  tamanho de escrita atômica `SQLITE_IOCAP_*`, transições de promoção §7.4 de
  `SQLITE_LOCK_*`, 8 slots `SQLITE_SHM_*` / arredondamento de região de 32 KiB
  e máscaras de bits `SQLITE_SYNC_*`.
- **Catálogos de agregação, vinculação, backup, autoincrement e Bloom
  (`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`,
  `autoincrement_register_api/register_`, `backup_attach_api/init_spec`,
  `bind_clear_api/engine`, `bind_parameter_count_api/count`,
  `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`,
  `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`,
  `clear_bindings_api/clear`)** — fixam a alocação de slots de agregação, o
  despacho `xStep`/`xFinal`/`xValue`/`xInverse` de funções de janela, tetos
  monotônicos de `AUTOINCREMENT`, verificações de handle de inicialização de
  backup, regras de contagem/índice/nome/limpeza/destrutor de ponteiro de
  parâmetros e heurísticas de FPR de filtro de Bloom.
- **Balanceamento/busca em árvore B, backoff de busy e vtab `carray()`
  (`btree_balance_invariant/invariant_`, `btree_balance_strategy/strategy`,
  `btree_seek_op_codes/op`, `busy_retry_policy/schedule`,
  `carray_vtab_api/vtab`)** — verificam sete invariantes de árvore B, seleção
  de estratégia `balance_quick`/`deeper`/`nonroot`, inversões de busca
  `EQ`/`GE`/`LE`/`GT`/`LT`, a agenda padrão de 12 etapas do manipulador busy e
  verificações de tipo de elemento e filtro de `carray()`.
- **Portas e dimensionamento de PRAGMA (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — cobrem
  números mágicos ASCII de `application_id` BE no deslocamento 68,
  `auto_vacuum` em banco vazio, avisos de `automatic_index` no planejador,
  cálculos de `cache_size` em páginas/KiB, dobramento de caixa ASCII em `LIKE`,
  `SQLITE_CORRUPT` (`11`) em `cell_size_check` e resolução de disponibilidade
  de `compile_options`.
- **Expressões SQL, acessores de coluna, SELECT composto e ações de conflito
  (`between_op_api/rewrite`, `case_when_api/shape`, `char_fn_api/fn_`,
  `check_tri_valued_api/verdict`, `column_count_api/count`,
  `column_decltype_api/decltype`, `column_origin_name_api/trace`,
  `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — cobrem `BETWEEN`/`CHECK` (`275`)
  trivalorado, nulabilidade de `CASE`, aridades de
  `char`/`unicode`/`hex`/`unhex`, coerções de contagem/decltype/origem/tipo de
  coluna, encadeamento `UNION`/`INTERSECT`/`EXCEPT`, salto de NULL em
  `concat_ws` e códigos `ON CONFLICT` (`ROLLBACK`..`REPLACE`).

### Catálogos de arquivo único `d..j` {#d-j-single-file-catalogue-subsystems}

Quarenta catálogos de arquivo único `d..j` estendem a conformidade no
interpretador sobre introspecção de conexão, máquinas de estado de PRAGMA e
modo de journal, validação de DDL/FK, regras de expressão/dica do planejador
e funções integradas de SQL/FTS5/JSON1:

- **Introspecção de conexão, erros e liberação de memória
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — fixam as fases de `sqlite3_data_count`,
  `cacheflush` de páginas sujas, nomes de arquivo de esquema e motivos de
  somente leitura, limiares de liberação de cache por conexão, guardas de
  escrita de `dbpage`, 13 opcodes `SQLITE_DBSTATUS_*`, deslocamentos em bytes
  de erros SQL e consultas primárias/estendidas de `errstr`, além dos tempos
  de vida dos ponteiros `sql`/`expanded_sql`/`normalized_sql`.
- **Portas de PRAGMA, modos de journal e vacuum incremental
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** — cobrem
  a detecção de commits externos, controle de `foreign_keys` e de
  `defer_foreign_keys` com escopo de transação, recomendações de fragmentação
  de freelist, limitação de passos de `incremental_vacuum(N)`, seis perfis de
  `journal_mode`, planejamento de transição WAL/rollback sob bloqueio
  exclusivo e truncamento pós-commit de `journal_size_limit`.
- **DDL/DML, chaves estrangeiras, views e verbos de conflito
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — testam a análise sintática de tipos
  declarados `(N, M)` com saturação de overflow, particionamento de conjuntos
  de preservação em `sqlite3_drop_modules`, verificações de
  `DROP VIEW [IF EXISTS]`, ordenação de escrita de triggers/FK em 7 fases,
  linhas de `PRAGMA foreign_key_check` e verbos de conflito `INSERT OR`
  (`1..5`).
- **Expressões, dicas do planejador, literais e hashing de identificadores
  (`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`,
  `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`,
  `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`,
  `index_scan_hint_api/flag`)** — validam unidades e modificadores de
  data/hora, afinidade de expressão §4.2 e precedência de propagação de
  `COLLATE`, estratégias de materialização de subconsultas `IN`, guardas de
  classe de armazenamento REAL vs INTEGER, `HashTable` ASCII insensível a
  maiúsculas/minúsculas, dicas `INDEXED BY`/`NOT INDEXED` e máscaras de bits
  de dicas de varredura.
- **Funções SQL, agregações JSON, FTS5 e tabelas virtuais
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — cobrem os
  especificadores `%q`/`%Q` de `printf`/`format`, 13 callbacks auxiliares
  FTS5 e renderização de ocorrências de `offsets()`, valores padrão e
  direções de `generate_series`, reduções de intervalo de índice de
  `LIKE`/`GLOB`, `iif()` trivalorado e acumuladores
  `json_group_array`/`json_group_object` de subtipo `'J'` (`0x4A`).

### Catálogos de arquivo único `j..r` {#j-r-single-file-catalogue-subsystems}

Quarenta catálogos de arquivo único `j..r` estendem a conformidade no
interpretador sobre semântica de mesclagem/percurso JSON1, regras SQL de
NULL/numéricos/ordenação, alternadores de durabilidade e isolamento de PRAGMA,
orçamentos de paginador/cache/mmap e contratos da C-API de
open/prepare/somente leitura:

- **JSON1, palavras-chave, operadores SQL e auxiliares NULL/numéricos
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — cobrem vereditos de merge-patch RFC 7396, percorredores de 8 colunas
  `json_each`/`json_tree`, 147 palavras-chave do SQLite e orientações de
  citação, validação de `LIKE ESCAPE`, guardas de overflow em
  `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, avaliação de
  `NULLIF`/`COALESCE`/`IFNULL`, coerções de afinidade NUMERIC e análise de
  literais decimais/`0x`/`0b`/científicos.
- **Colações, ordenação, comprimentos em bytes e funções integradas de PRNG
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — validam o
  dobramento de bytes ASCII `NOCASE` versus políticas de localidade ICU,
  larguras de tipo serial de `octet_length()` (incluindo o limite de 8 bytes de
  `Int64.MIN`), `NULLS FIRST`/`LAST` em `ORDER BY` e verificações de índice de
  coluna, limiares de semeadura/ressemeadura de `sqlite3_randomness` e
  limitação de `random()`/`randomblob(n)`.
- **Portas de PRAGMA, alternadores e políticas de durabilidade
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** — testam
  reescritas de `legacy_alter_table`, versões de formato de esquema `1..4`,
  `locking_mode` WAL-sem-SHM e trocas tardias, limites de amostragem de
  `analysis_limit`, alternâncias adiadas de `foreign_keys` em fronteiras de
  transação, máscaras de bits de `optimize`, portas `SQLITE_READONLY` (`8`) de
  `query_only`, níveis de durabilidade `OFF`..`EXTRA` de `synchronous` e regras
  de cache compartilhado/WAL de `read_uncommitted`.
- **Memória, cache de páginas, mmap, ritmo de backup e write-back
  (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — fixam o roteamento dividido de lookaside
  pequeno/grande, arredondamento por tamanho de página e tetos de `mmap_size`,
  cálculos de ritmo e ETA de `sqlite3_backup_step`, contagens de páginas de
  `cache_size` em `-2000` KiB, validação de potência de dois de `page_count`
  (`512..65536`) e orçamentos de write-back em balde de tokens.
- **Flags de open/prepare, mutexes, ticks de progresso e modos somente leitura
  (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — cobrem 14 classes `SQLITE_MUTEX_*`, 11
  flags `SQLITE_OPEN_*` e verificações de conflito de modo, percurso de cauda
  de comentários/espaços em branco em SQL, flags de fixação `SQLITE_PREPARE_*`,
  ticks de `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 códigos
  estendidos `SQLITE_READONLY_*` e resolução de fallback de `-shm` somente
  leitura.

### Catálogos de arquivo único `r..z` {#r-z-single-file-catalogue-subsystems}

Os sessenta e quatro catálogos finais de arquivo único `r..z` completam a
cobertura de conformidade no interpretador em toda a superfície de catálogos de
`core.database.sqlite.native`:

- **Triggers, PRAGMAs, durabilidade e configurações de temp/WAL
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — fixam limites de profundidade de
  triggers recursivos (`SQLITE_TOOBIG = 18`), invalidação de cookie de esquema
  `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), riscos de `synchronous`
  em WAL/rollback, resolução do armazenamento de suporte de `temp_store`,
  migrações de `user_version` no deslocamento 60, ganhos de truncamento de
  `VACUUM` e redefinições de `wal_autocheckpoint` a cada 1000 quadros.
- **Ciclo de vida de instruções, scanstatus, telemetria e estado de transação
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — testam 8 opcodes
  `SQLITE_SCANSTAT_*` e 9 `SQLITE_STMTSTATUS_*`, sondas de instrução
  busy/expired/EXPLAIN/readonly, classificadores de errno POSIX e Windows,
  contadores de alterações de linhas de 64 bits com saturação em 32 bits,
  máscaras `SQLITE_TRACE_*`, promoções de `txn_state` multiesquema e escopos
  de banco de dados de `update_hook`.
- **Planejador, estatísticas, subconsultas, ordenadores e subprogramas VDBE
  (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — validam snapshots pré/pós de `RETURNING`,
  varreduras reversas de índice, passagens de spill e mesclagem de ordenador
  K-way, linhas e blobs de amostra de `sqlite_stat1`/`sqlite_stat4`, equilíbrio
  de yield/resume de corrotinas, estratégias de achatamento/materialização/
  corrotina de subconsultas, bloqueadores de truncamento em `DELETE`,
  achatamento de `UNION ALL` e pilhas de chamada de subprogramas VDBE.
- **Valores, codificação, construtores, funções SQL e parâmetros URI
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** — cobrem a
  consulta de `regexp(pattern, subject)`, subtipos `'J'`/`'B'` e
  `SUBTYPE_NOCHANGE`, tipos seriais de registro `0..13+`, semântica UTF-8 e
  `TOOBIG` (`18`) de `sqlite3_str`, `string_agg`, decodificadores estritos de
  `Int64` e de parâmetros URI, `unixepoch()`, validação UTF-8 conforme
  RFC 3629, tags de auditoria `frombind` e correspondência tipada de
  `value_pointer`.
- **Configuração C-API, autorização, snapshots, relógio/PRNG de VFS e zeroblobs
  (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — fixam 33 códigos de
  ação do autorizador, wrappers obsoletos de cache compartilhado e soft-heap,
  comparações de salt de snapshots WAL, 20 alternadores `SQLITE_DBCONFIG_*`
  (`1000..1019`), formatação de versão `3045002`,
  `xCurrentTimeInt64`/`xRandomness`/`xSleep` do VFS e regiões de materialização
  de `zeroblob`.
- **Protocolos de tabela virtual, opcodes de controle de arquivo e barreiras
  SHM (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — validam 16
  opcodes `SQLITE_INDEX_CONSTRAINT_*`, modos `DISTINCT` `0..3`,
  `vtab_in_first`/`_next` em streaming, ações de salto de `vtab_nochange`,
  sobrecargas de `xFindFunction`, `xRename`,
  `xSavepoint`/`xRelease`/`xRollbackTo`, classificação de `xUpdate`, 40 opcodes
  `SQLITE_FCNTL_*` e barreiras `xShmBarrier` com `MoSeqCst` em dupla
  verificação.

## Como um INSERT flui (de baixo para cima) {#how-an-insert-flows-bottom-up}

Para fixar «o que o motor realmente faz»:

1. **L7** recebe `db.execute("INSERT INTO t VALUES (1)")`. A porta de
   capacidade verifica se a conexão é `CmWrite` ou `CmAdmin`.
2. **L6** adquire o cache de instruções preparadas; se o SQL não estiver
   em cache, chama `compile(sql)` em **L5**.
3. **L5.lexer** tokeniza `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`, `)`.
4. **L5.parser** monta `SqlStatement.SInsert(InsertStmt { … })` na AST.
5. **L5.resolver** vincula `t` ao ID de tabela em cache de esquema, resolve
   tipos de coluna e aplica afinidade ao literal `1`.
6. **L5.planner** escolhe o «caminho por rowid» (nenhum índice necessário
   para uma única inserção de valor literal) e produz um plano pequeno.
7. **L5.codegen** emite um `VdbeProgram` de opcodes incluindo
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`.
8. **L6.bridge** semeia cursores a partir da conexão; **L4.interpreter**
   executa `step()` até `Done` ou `ExecError`.
9. **L4.opcodes** (`Insert`) gravam no armazenamento de linhas do cursor ou,
   para cursores respaldados por página via `cursor_btree_bridge`, chamam
   `op_insert` na página folha materializada (retornando um erro em vez de
   dividir caso a folha estoure).
10. Ao persistir em disco, páginas sujas fluem por **L1.page_cache**,
    **L1.pager** (quadro WAL ou diário de rollback) e **L0.posix_vfs**
    (`pwrite` + `fsync`) no commit.
11. **L4** retorna `Done` para **L6**, que grava de volta as posições dos
    cursores e as escritas de linhas pendentes na conexão.
12. **L7** mapeia `Done` para `Result.Ok(())`.

Se qualquer coisa falhar em L1..L4, o erro sobe como `ExecError(code, msg)`,
é envolvido por L6 como `StmtError`, e L7 o expõe como
`SqliteApiDbError.DbStmtError(_)` (ou uma das variantes L7 mais específicas
se o código corresponder a uma classe conhecida —
`SqliteApiDbError.DbConstraint`, `SqliteApiDbError.DbBusy`,
`SqliteApiDbError.DbReadonly`). A camada adaptadora em
`core.database.sqlite.error` mapeia essas variantes internas L7 para as
variantes comuns do Spindle `DbError.Adapter` e `DbError.QueryFailed`.

### Capacidades de derivação de chaves de criptografia {#encryption-kdf-capabilities}

A criptografia em nível de página em `core.database.sqlite.native.encryption.kdf` separa **capacidade semântica de KDF** da completude do arquivo:

| Algoritmo | Construtor | `capability()` | Comportamento de `derive(...)` |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | Copia uma chave fornecida pelo chamador que corresponda a `params.key_len()` |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | Deriva uma chave via RFC 8018 PBKDF2-HMAC-SHA256 (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Valida limites de parâmetros e retorna `KdfError.KeUnsupported(...)` sem fallback silencioso |

Consulte `supported_kdf_names()` ou `kdf_capability_by_name(&name)` antes de abrir um banco de dados criptografado ao apresentar opções de KDF aos chamadores:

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

Módulos irmãos em `core.database.sqlite.native.encryption` cobrem seleção de páginas, rotação de chaves e enquadramento AEAD:

- **`encryption.policy`** — `EncryptionPolicy` seleciona via `should_encrypt` se todas as páginas serão criptografadas (`EpEncryptAll`), apenas páginas de usuário `>= 2` mantendo legível o cabeçalho SQLite da página 1 (`EpUserPagesOnly`), ou nenhuma página (`EpNone`).
- **`encryption.key_ring`** — `KeyRing` rastreia o material de chave ativo e histórico entre rotações: `install` encerra a janela de validade da chave ativa anterior e retorna um `key_id` monotônico, `lookup` resolve chaves históricas para descriptografia durante a rotação e `retire` remove apenas chaves históricas, recusando-se a aposentar a chave ativa atual.
- **`encryption.cipher`** — As implementações de `PageCipher` incluem `null_cipher()` (repasse com 0 byte de sobrecarga), `aes_gcm_cipher(key)` (AES-256-GCM) e `chacha20_cipher(key)` (ChaCha20-Poly1305), ambas enquadrando páginas como `nonce (12B) || ciphertext || tag (16B)` e reportando `CeAuthFailure` em chaves incorretas ou bytes adulterados e `CeMalformedPage` em quadros truncados.

## Estratégia de testes por camada {#testing-strategy-per-layer}

| Camada | Smoke (typecheck-pass) | Testes de execução | Testes de propriedade | Diferencial vs C-SQLite |
|--------|------------------------|--------------------|-----------------------|-------------------------|
| L0 | ✓ (catálogos por método VFS) | ✓ `memdb_open_write_read.vr` | estruturado, ainda sem harness | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (página única); multipágina rebaixado para typecheck-pass (desempenho do interpretador) | vetores de reprodução de diário | — |
| L2 | ✓ (varint, afinidade, colação, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | ida e volta de varint | vetores de bytes contra C |
| L3 | ✓ | — | estruturado | — |
| L4 | ✓ (por opcode) | — | — | — |
| L5 | ✓ (por recurso SQL) | — | — | Fixtures diferenciais SQL entre implementações vs C-SQLite |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Comparando resultados observados {#comparing-observed-results}

O comparador diferencial aceita dois valores `RunResult` e um modo de
comparação. Linhas exatas preservam a ordem. Equivalência de conjunto de
linhas permite reordenamento e exige a mesma multiplicidade para cada
linha. Comparações de classe de erro exigem que ambas as execuções relatem
a classe de erro esperada.

Para uma comparação de efeitos colaterais, construa a observação com
`side_effect(changes, last_insert_rowid, pragmas_after)`. Cada
`pragma_state(name, value)` registra uma configuração observada. O
comparador verifica ambos os contadores e os nomes e valores observados,
incluindo observações repetidas. Alterar uma configuração produz uma
incompatibilidade mesmo quando o número de observações permanece o mesmo.

### Construindo a biblioteca {#building-the-library}

O pré-compilador da biblioteca padrão verifica os módulos-fonte
selecionados e rebaixa os corpos de métodos sob a política estrita de VBC.
Uma referência não resolvida em um método de biblioteca deve ser corrigida
no módulo que declara a chamada. Uma verificação semântica malsucedida
impede a publicação do arquivo da biblioteca.

## Veja também {#see-also}

- [`core.database`](./database) — visão geral do framework Spindle, níveis
  de capacidade, pool de conexões e API pública do SQLite.
- [`core.database.postgres`](./database-postgres) — driver PostgreSQL em Verum puro.
- [`core.database.mysql`](./database-mysql) — driver MySQL 8 em Verum puro.
- A barreira de nomenclatura de catálogos — um teste de CI que percorre
  `core/database/sqlite/native/` a cada execução e impede o sombreamento
  de nomes da biblioteca padrão dentro de catálogos
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
