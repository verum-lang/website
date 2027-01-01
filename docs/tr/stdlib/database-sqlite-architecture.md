---
title: "Loom — SQLite motorunun derinlemesine incelemesi"
description: "VFS'ten genel API'ye kadar core.database.sqlite.native katman mimarisi; modül düzeyinde ayrıştırma, veri akışı ve katman değişmezleri."
status: partial
status_detail: "Halka 5 (domain). Yerel SQLite katmanları L0'dan L7'ye kadar l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}, l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}, l2_record/{affinity, collation, record, strict, type_coercion, varint}, l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}, l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}, l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}, l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}, l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection} ve alt sistemler alter/{delta, engine, op, validator}, auth/{action, decision, dispatch}, autovacuum_pages_api/{decision, engine, request}, backup/{policy, progress, state}, backup_api/{handle, outcome, request}, bind/{bindset, error, index, param}, bind_pointer/{engine, handle, tag}, builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}, busy_timeout/{engine, handler, timeout}, changegroup/{group, ingest, outcome}, changes/{counter, engine, snapshot}, changeset_iter/{apply, iter_state, op}, checkpoint_api/{autoconfig, progress, request}, close_api/{engine, mode, state}, column/{coerce, row, spec, value}, complete/{engine, scanner, state}, concurrency/{busy, deadlock, pool, snapshot, thread_safety}, config/{db_op, engine, global_op, value}, constraints/{conflict, enforce, spec}, context_api/{auxdata, context, result}, create_collation/{needed, outcome, spec}, create_function/{kind, outcome, spec}, cte_api/{clause, definition, materialization}, datetime/{format, instant, iso, julian, modifier}, dbstat/{foreign_key_info, index_info, page_stat, series, table_info}, deserialize/{engine, flags, image}, differential/{case, compare, oracle, result}, distribution/{features, manifest, version}, dst/{bridge, fault, generator, harness, op, oracle, seed}, encryption/{cipher, kdf, key_ring, policy}, errors/{code, engine, message}, exec/{callback, engine, row}, explain/{formatter, query_plan, vdbe_row}, export/{data_dump, restore, schema_dump, value}, ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}, file_control/{opcode, request, result}, filename_api/{engine, filename, uri}, finalize/{action, outcome}, free_api/{engine, ptr}, freelist_api/{kind, trunk}, fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}, fts5_api/{api, registration}, fts5_ranking_api/{params, score}, full_outer_join_api/{join_kind, pair, plan}, fuzz/{corpus, crash, format, grammar, mutation, wal}, generated_col_api/{spec, storage}, get_table_api/{engine, matrix}, having_clause_api/{reference, rule}, hooks_api/{callback_registry, dispatcher, engine, op, registration}, hot_journal_detector/{signal, verdict}, identifier_quote_api/{classify, style}, incrblob/{engine, error, flags, handle}, index_key_sort_api/{key_column, nulls_policy}, index_variants/{descriptor, estimator, kind}, initialize/{engine, phase}, integer_overflow_api/{arithmetic, policy}, integrity/{engine, error, mode, report}, integrity_walker_api/{finding, walker}, interrupt/{engine, token}, interrupt_deadline/{deadline, engine}, io_methods/{method_set, version}, iter/{collect, cursor, outcome}, journal_header_api/{constants, header}, journal_mode/{mode, semantics, transition}, json1_fn_taxonomy/{entry, kind}, json_each_api/{mode, row_shape}, json_path_api/{path, segment}, json_subtype/{dispatch, tag}, jsonb_binary_format/{element, header}, keyword_api/{engine, table}, keyword_conflict_table/{class_, entry}, limits/{breach, dimension, policy, tracker}, limits_api/{budget, category}, load_extension/{engine, entry_point, policy, request}, lockfile/{region, state, transition}, log/{engine, level, record, sink}, lookaside_allocator_api/{config, stats}, malloc_fault_injection/{engine, schedule}, master_btree_meta/{meta, row}, math_fn_package/{kind, registry}, mem_methods/{engine, stats, vtable}, memdb_vfs_api/{policy, uri}, memory_stats/{counter, engine, release}, mmap_region_api/{policy, region}, mutex/{kind, methods, state}, mutex_assertions/{engine, mode}, next_stmt/{engine, stmt_list}, observability/{exporter, metric, registry, span}, omit_join_ordering/{lattice, reason}, opcode_catalog/{effects, error_codes, metadata, operand_shape}, open_v2/{flags, result, target}, os_init_api/{engine, phase}, overflow_page_api/{chain, layout}, page_struct/{extra, page}, pager_state_machine/{state, transition}, partial_index_api/{applicability, spec}, pcache_api/{cache, engine, page_slot}, pcache_dirty_list/{list, state}, pcache_methods/{engine, flags, vtable}, planner_cost/{cost, explain, join_order, selectivity, stats}, pragma_op_list/{category, names}, pragmas/{config, dispatch, extended, registry}, prefix_like_opt/{pattern, range}, prepare/{flags, request, result}, preupdate_api/{context, value_view}, printf_api/{builder, conv, engine}, prng/{arc4, engine, seed}, progress/{engine, handler, tick}, pushdown_filter_api/{eligibility, target}, query_flattening_rule/{context, rule}, query_invariant_hoist/{dependency, plan}, randomness_api/{engine, request}, rebaser/{config, handle, outcome}, recursive_cte_queue/{mode, queue}, release_memory_global/{engine, request}, result_api/{engine, error, payload}, returning_clause_api/{engine, row, spec}, row_value_api/{compare, shape}, rowid_api/{kind, policy}, rtree_geom/{registration, verdict}, rtree_index_info/{bbox, node}, savepoint_ops_api/{op, stack}, scanstatus_v2/{fetch, flags, reset}, schema_migration_state/{phase, session}, schema_version_api/{counters, engine}, session_api/{handle, op, outcome}, session_attach_api/{mode, session}, shadow_vtab_meta_api/{fts5_family, rtree_family}, shutdown/{engine, phase, subsystem}, sleep_api/{engine, request}, snapshot_api/{handle, op, result}, snapshot_isolation_api/{handle, level}, soft_heap/{engine, limit, pressure}, sorter_api/{engine, pma, state}, sqlar_api/{compress, entry}, stmt_aggregate_api/{callback, lifecycle}, stmt_introspect/{counter, flags, sql_view}, stmt_param_mapping/{form, mapping}, strcmp_api/{compare, glob, like}, subjournal_api/{mark, record}, subprograms/{program, recursion, registry}, table_metadata/{column_info, query}, temp_path/{engine, slot}, test_control/{engine, opcode}, testing/{coverage, differential, dst, fuzz, test_vectors}, threadsafe/{engine, mode}, token_kind_api/{kind, properties}, tokenizer_interface_api/{method, token}, trace/{event, handler, payload}, trace_v1_legacy/{engine, kind}, trace_v2_api/{callback, engine, mask}, trigger_action_api/{event, spec, timing}, two_phase_commit_api/{coordinator, phase}, txn_rollback_ops/{mode, op, outcome}, unique_constraint_api/{constraint, fk_action, kind}, unix_vfs_lock_style/{decision, style}, unlock_notify/{engine, request}, update_from_api/{source, spec}, upsert_api/{action, clause, target}, utf16_codec/{byte_order, codec}, vacuum_into_api/{mode, spec}, value_api/{datatype, engine, value}, value_dup_api/{handle, registry}, vdbe_register_model/{cell, flags, kind}, verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}, version_api/{compile_option, engine, identity}, vfs_api/{entry, registry}, vfs_xshm_methods/{lock_op, method}, view_variants_api/{scope, spec}, virtual_column_api/{kind, spec}, vtab_collation/{engine, lookup}, vtab_in/{mode, registry}, vtab_module/{method_set, version}, wal2_mode_api/{engine, slot}, wal_frame_layout/{constants, file_header, frame_header}, walblock/{engine, mode, result}, where_clause_term_api/{clause, operator, term}, where_loop_cost_model/{logest, loop_}, win32_vfs_paths/{kind, prefix}, window_partition_api/{boundary, runner}, xfilter_argv_api/{frame, slot}, affinity_matrix_api/{affinity, classify}, alter_table_api/restriction, attach_detach_api/{directive, engine}, authorizer_api/{decision, engine}, bind_blob_v2/{engine, spec}, bind_parameter_api/{descriptor, table}, bind_text_v2/{engine, spec}, bind_zeroblob/{engine, spec}, bitvec_api/{bitvec, node}, bitvec_test_api/{bitvec, harness}, btree_cell_parse_api/{cell_kind, parsed}, changeset_apply_policy/{flags, policy}, changeset_op_codes/{conflict, row_op}, checkpoint_frame_range/{range, session}, cksm_file/{engine, status}, client_data/registry, collation_policy_api/{compare, policy}, column_origin/{engine, info}, column_text16/{engine, view}, commit_phasetwo/{engine, phase}, compile_option_detail/{category, flags}, create_table_default_cols/{implicit, infer}, cross_db_ref_api/{reference, resolver}, csv_vtab_api/{options, schema}, cursor_hint_codes/{flag, hint}, database_file_object/{handle, registry}, db_handle/{engine, handle}, db_release_memory_api/{engine, lookaside}, dbpage_vtab_api/{row, write_guard}, declare_vtab_api/{declaration, engine}, default_value_api/{current_marker, form}, deferred_fk_api/{constraint_mode, violation_set}, destructor_api/{engine, kind}, double_quoted_string_api/{context, resolver}, drop_modules/{keep_list, plan}, eqp_node_emitter/{node, render}, exec_row_callback/{row, verdict}, explain_opcode_dump/{formatter, row}, expr_const_folding/{classify, level}, expr_decorrelation/{eligibility, position}, expr_index_api/{expr_key, spec}, expr_precedence_api/{level, op}, extended_codes/{engine, state}, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api/slot, aggregate_window_fn_api/hook, application_id_pragma/field, auto_vacuum_pragma/mode, autoincrement_register_api/register_, automatic_index_pragma/gate, backup_attach_api/init_spec, between_op_api/rewrite, bind_clear_api/engine, bind_parameter_count_api/count, bind_parameter_index_api/lookup, bind_parameter_name_api/reverse, bind_pointer_destructor_api/slot, bloom_filter_api/spec, btree_balance_invariant/invariant_, btree_balance_strategy/strategy, btree_seek_op_codes/op, busy_retry_policy/schedule, cache_size_pragma/size, carray_vtab_api/vtab, case_sensitive_like_pragma/pragma_, case_when_api/shape, cell_size_check_pragma/gate, char_fn_api/fn_, check_tri_valued_api/verdict, clear_bindings_api/clear, column_count_api/count, column_decltype_api/decltype, column_origin_name_api/trace, column_type_api/type_, compile_options_pragma/flags, compound_select_api/op, concat_ws_fn/fn_, conflict_clause_api/action, data_count_api/probe, data_version_pragma/reading, date_modifier_grammar/modifier, db_cacheflush_api/flush, db_filename_api/lookup, db_readonly_api/check, db_release_memory_per_conn_api/release, dbpage_writeguard_api/guard, dbstatus_op_codes/op, declared_type_parser_api/parsed, defer_foreign_keys_pragma/gate, drop_modules_keepset_api/keepset, drop_view_api/spec, error_offset_api/offset, error_str_api/table, expanded_sql_api/forms, expr_affinity_resolver/node, expr_collation_carry/rule, expr_in_subquery_api/strategy, fk_trigger_interaction/phase, fkey_check_api/row, float_literal_guard/guard, foreign_keys_pragma/gate, format_fn/spec_, freelist_count_pragma/reading, fts5_auxiliary_api/method, fts5_offsets_fn_api/auxdata, generate_series_vtab/series, glob_pattern_api/pattern, hash_api/table, iif_three_arg_fn/fn_, incremental_vacuum_api/step, index_hint_api/hint, index_scan_hint_api/flag, insert_on_conflict_api/verb, journal_mode_pragma_api/mode_, journal_mode_transition/action, journal_size_limit_api/limit, json_group_array_fn/agg, json_group_object_fn/agg, json_patch_merge_api/rule, json_tree_vtab_api/walker, keyword_check_api/table, legacy_alter_table_pragma/gate, legacy_file_format_pragma/gate, like_escape_clause_api/clause, limit_clause_validator/clause, locking_mode_pragma/gate, lookaside_two_size_api/pool, mmap_size_pragma/size, mutex_class_api/classes, nocase_ascii_fold/fold, nocase_icu_compat_api/policy, null_op_api/ops, null_safe_compare_op_api/ops, nullif_coalesce_api/fn_, numeric_affinity_coerce_api/coerce, numeric_literal_parser_api/literal, octet_length_fn/fn_, online_backup_rate/pacing, open_v2_flags_api/flags, order_by_term_api/term, page_cache_sizing_api/cache_size, page_count_pragma/reading, page_write_back_budget_api/budget, pragma_analysis_limit_api/limit, pragma_foreign_keys_toggle/toggle, pragma_mmap_size_api/setting, pragma_optimize_api/mask, pragma_query_only_api/toggle, pragma_synchronous_mode/mode, prepare_tail_api/walker, prepare_v3_flags_api/flags, progress_handler_api/handler, query_only_pragma/gate, random_bytes_stream_api/stream, random_vtab_api/fn_, read_uncommitted_pragma/gate, readonly_db_detect/reason, readonly_shm_mode_api/mode, recursive_trigger_pragma/gate, regexp_fn_api/hook, result_subtype_api/subtype, returning_clause_shape/output, scan_direction_api/direction, scanstatus_v2_op_codes/op, schema_cookie_api/cookie, secure_delete_api/mode, secure_delete_pragma/gate, serial_type_api/kind, set_authorizer_codes/codes, shared_cache_api/state, snapshot_get_open_api/snap, soft_int_api/engine, sorter_config_api/config, sqlite3_str_builder_api/builder, sqlite_db_config_op/op, sqlite_version_fmt/version, stat1_schema_api/row, stat4_sample_api/sample, stat4_sample_blob/shape, stmt_busy_api/state, stmt_expired/engine, stmt_isexplain_api/probe, stmt_readonly_api/classify, stmt_status_op_codes/op, string_agg_fn/agg, subquery_coroutine_api/coroutine, subquery_materialization_api/strategy, synchronous_pragma/level, system_errno_api/probe, temp_store_policy/store, temp_store_pragma/store, text_to_int_strict_api/parse_, total_changes64_api/counters, trace_v2_payload_api/payload, trigger_recursion_limit/gate, truncate_optimization/eligibility, txn_state_api/state, union_all_flatten_api/rule, unixepoch_fn/fn_, update_hook_payload/event, uri_param_decode_api/decoder, user_version_pragma/field, utf8_validator/validator, vacuum_truncate_api/plan, value_frombind_api/probe, value_pointer_type_api/retrieve, vdbe_subprogram_api/frame, vfs_xcurrenttime_api/clock, vfs_xrandomness_api/method, vfs_xsleep_api/request, vtab_constraint_ops/op, vtab_distinct_api/mode, vtab_in_first_next_api/iter, vtab_nochange_api/detect, vtab_overload_function_api/request, vtab_rename_api/outcome, vtab_savepoint_methods/methods, vtab_update_api/op, wal_autocheckpoint_pragma/setting, xfilecontrol_opcodes/op, xshm_barrier_doc/memory_order, zeroblob_fill_api/region, profiler/{nodestat, opstat, report, session}, rbu/{handle, outcome, progress, stage}, recover/{config, handle, outcome, stats}, replication/{frame, lag, protocol, role, stream}, result_codes/{changeset, checkpoint, function, vtab}, rtree/{bbox, node, query, split, tree}, session/{apply, change, combinator, patch, recorder}, shadow_tables/{autoindex, master, sequence, temp}, sql_render/{expand, literal, normalize}, statistics/{analyze, histogram, selectivity, stat1}, status/{counter, database, kind, process, stmt}, stmt_cache/{cache, entry, key, policy}, test_vectors/{btree_cell, record_encoding, varint, wal_checksum}, text_encoding/{bom, detect_encoding, kind}, triggers/{fire, spec, store}, txn/{autocommit, engine, state}, uri/{decode, params, parser}, vacuum/{engine, incremental, mode, relocator}, views/{spec, store}, vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}, vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}, wal_index/{hash, header, reader, state} ile window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit} genelinde yorumlayıcı uyumluluk kapsamına sahiptir; tam çok sayfalı sayfalayıcı kalıcılığı, canlı disk kurtarma ve motorlar arası SQL diferansiyel doğrulama kısmi kalmaktadır."
sidebar_position: 2
locale: "tr"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/tr/docs/stdlib/database-sqlite-architecture"
---

# Loom — SQLite motorunun derinlemesine incelemesi {#loom-sqlite-engine-deep-dive}

Bu sayfa, [`core.database`](./database) içindeki üst düzey genel bakışı,
`core/database/sqlite/native/l*` altındaki her modülün katman katman
ayrıntılı bir incelemesiyle tamamlar. Katalog yüzeyinin aksine doğrudan
motorun kendisini öğrenmeye başlarken bu sayfayı bir okuma sırası
olarak kullanabilirsiniz.

Tasarım, L0'dan L7'ye kadar sekiz katmana ayrılır ve iki kesin kurala
dayanır: her katman yalnızca kendisinin altındaki katmanlara bağımlıdır ve
her katmanın yukarıya doğru tek bir kararlı sınırı vardır. Kataloglar
motorun *yanında* durur — çağrı zincirinin bir parçası değil, ilgili
özelliğe sahip olan katman tarafından tüketilen tiplenmiş belirtimlerdir.

Katman ayrımı (harici bir kaynağa ihtiyaç duymamanız için burada
özetlenmiştir):

| Katman | Sorumluluk | Üst katmana sunulan yukarı yönlü sözleşme |
|--------|------------|-------------------------------------------|
| L0 | VFS — dosya açma / pread / pwrite / fsync / kilitleme | sanal bir dosya üzerinde bayt düzeyinde sayfa G/Ç'si |
| L1 | Sayfalayıcı (Pager) — sayfa önbelleği, günlük modu (geri alma veya WAL), CRC | sağlama toplamı garantili tiplenmiş `PageFrame` tanıtıcıları |
| L2 | Kayıt kodlayıcı/çözücü — varint, sütunlu yerleşim, tür yakınlığı | `SerialType` üstbilgi kodlayıcı/çözücüsü + yakınlık/harmanlama kuralları |
| L3 | B-ağacı — dizin sayfaları, dengeleme, aralık taraması | `Btree` + `BtreeCursor` + hücre/sayfa yerleşimi yardımcıları |
| L4 | VDBE — bayt kodu yorumlayıcısı, yazmaç dosyası | `Opcode` akışı (`VdbeProgram`) → satır akışı |
| L5 | Derleyici — SQL → VDBE programı | SQL `Text` metninden `VdbeProgram` |
| L6 | Oturum — çoklu deyim durumu, kaydetme noktaları (savepoint), kancalar | oturum kapsamlı `SqliteNativeConnection` görünümü |
| L7 | Genel API — `Database`, `PreparedStatement` | her kullanıcının bağlandığı yüzey |

## Kuşbakışı görünüm {#bird-s-eye}

```text
                ┌────────────────────────────┐
                │  L7  Genel API             │  Database, PreparedStatement
                │     (cephe)                │  open_*, query_*, transaction
                └─────────────┬──────────────┘
                              ▼
                ┌────────────────────────────┐
                │  L6  Oturum                │  SqliteNativeConnection, SchemaCache,
                │     (bağlantı durumu)      │  L4 imleçleriyle çift yönlü köprü
                └─────────────┬──────────────┘
                              ▼
                ┌────────────────────────────┐
                │  L5  SQL ön ucu            │  lexer→parser→AST→resolver
                │     (metin → bayt kodu)    │  →planner→codegen
                └─────────────┬──────────────┘
                              ▼
                ┌────────────────────────────┐
                │  L4  VDBE                  │  VdbeProgram, Register,
                │     (bayt kodu VM)         │  Cursor tablosu
                └─────────────┬──────────────┘
                              ▼
                ┌────────────────────────────┐
                │  L3  B-ağacı               │  Cursor, Page, Balance,
                │     (anahtarlı sayfalar)   │  Taşma zinciri (Overflow chain)
                └─────────────┬──────────────┘
                              ▼
                ┌────────────────────────────┐
                │  L2  Kayıt                 │  Varint, tür yakınlığı,
                │     (satır kodlayıcı)      │  harmanlama, katı mod
                └─────────────┬──────────────┘
                              ▼
                ┌────────────────────────────┐
                │  L1  Sayfalayıcı           │  Actor, sayfa önbelleği,
                │     (kalıcı sayfalar)      │  WAL + geri alma günlüğü
                └─────────────┬──────────────┘
                              ▼
                ┌────────────────────────────┐
                │  L0  VFS                   │  VfsProtocol, MemDb,
                │     (ham baytlar)          │  Posix, Mock, kilitleme, shm
                └────────────────────────────┘
```

"Genel yüzey nedir?" sorusu için yukarıdan aşağıya; "bir INSERT işlemi
gerçekte ne yapar?" sorusu için aşağıdan yukarıya okuyun. Bu belgenin
geri kalanı katmanları aşağıdan yukarıya doğru inceler; çünkü garantilerin
birbirinin üzerine inşa edilme sırası budur.

## Hızlı başlangıç {#quick-start}

L0 bellek içi VFS'yi (`memdb_vfs`), L2 varint kodlaması (`varint`) ve SQLite §3.1 tür yakınlığı çıkarımıyla (`affinity`) doğrudan deneyin:

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: 64 bitlik bir rowid varint kodlayın ve SQLite sütun yakınlıklarını çıkarın.
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: kodlanmış varint değerini bellek içi bir VFS dosyasına yazın ve geri okuyun.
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

## L0 — sanal dosya sistemi {#l0-virtual-filesystem}

**Sorumluluk.** İşletim sistemini asgari bir kalıcı bayt depolama
protokolünün arkasına gizlemek. L0'ın üzerindeki her şey yalnızca
`VfsProtocol` ile konuşur. Bu katman sayfaları, işlemleri (transaction)
veya SQL'i BİLMEZ — yalnızca dosyaları ve baytları bilir.

**`core/database/sqlite/native/l0_vfs/` içindeki modüller**

| Dosya | Amaç |
|-------|------|
| `vfs_protocol.vr` | `VfsProtocol` protokol tanımı (`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`) ile `OpenFlags` bit alanı, `AccessKind` numaralandırması, `VfsError` |
| `file_vfs.vr` | Platform bağdaştırıcılarını destekleyen paylaşılan eşzamanlı dosya destekli VFS gerçeklemesi |
| `posix_vfs.vr` | Linux ve macOS arka ucu (`@cfg(any(target_os = "linux", target_os = "macos"))`); `core.sys.common` ve platform sistem çağrısı/`libSystem` modülleri üzerinde `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` yeniden dışa aktarımı |
| `win32_vfs.vr` | Windows arka ucu (`@cfg(target_os = "windows")`); `file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` yeniden dışa aktarımı |
| `memdb_vfs.vr` | `:memory:` veritabanları ve DST çalıştırmaları için saf RAM gerçeklemesi. Sayfa hizalı parça deposu; belirlenimci (deterministic) |
| `mock_vfs.vr` | Hata enjeksiyonu arka ucu (`inject_crash_after_fsync`, `inject_partial_write`, `set_disk_full_after`, `power_cycle`, `num_blobs`) — belirlenimci benzetim testleri tarafından kullanılır |
| `locking.vr` | SQLite'ın beş durumlu dosya düzeyi kilit durum makinesi (UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE) ve iyi bilinen bayt ofsetleri: `PENDING_BYTE = 0x40000000`, `RESERVED_BYTE = 0x40000001`, `SHARED_FIRST = 0x40000002`, `SHARED_SIZE = 510` |
| `shm.vr` | Bölge eşlemeli ve öneri kilitli, süreç içi WAL dizini kesimleri |
| `clock.vr` | `xCurrentTime` / `xCurrentTimeInt64` yüzeyleri; bkz. `vfs_xcurrenttime_api` kataloğu |
| `registry.vr` | Adlandırılmış VFS kayıt defteri (`sqlite3_vfs_register`); açılış sırasında VFS zincirini çözümler |
| `mod.vr` | Genel dışa aktarımlar |

`ShmSegment.map(index, size, extend)`, 32 KiB'lık bir bölgenin değiştirilebilir
bir dilimini döndürür. Yeni bir bölge sıfırlarla doldurulur. Dilim kapsam
dışına çıktığında, aynı dizini yeniden eşlemek o dilim üzerinden yazılan
baytları gösterir. `extend=false` ile eksik bir dizin istendiğinde `NotFound`
döner. Her iki kesim gerçeklemesi de bölgelerini süreç belleğinde tutar.
`MappedFileShm` ayrıca VFS yolunu da kaydeder.

**Yukarı yönlü sınır.** `SqliteFile` (açılmış bir dosya tanıtıcısı) ve
`VfsProtocol` örneği. L1 her ikisini de bağlantı açılışında edinir ve
bağlantı ömrü boyunca saklar.

**Değişmezler.**
- Bir dosya tanıtıcısı asla kendi VFS örneğinden daha uzun yaşamaz.
- Kilitleme geçişleri `locking.vr` içindeki doğrusal sırayı izler;
  kural dışı atlamalar (ör. doğrudan `SHARED → EXCLUSIVE`)
  `Result.Err(VfsError { kind: InvalidArgument, ... })` döndürür.
- `xRandomness` üretim kullanımı için belirlenimci olmayan baytlar üretmelidir;
  `vfs_xrandomness_api` kataloğu kaynakları kaliteye göre sınıflandırır,
  böylece üretim `PosixVfs` arka ucu sahte veya düşük kaliteli entropiyi
  reddeder.

**Çalışma zamanı duman denetimleri.**
- `memdb_open_write_read` — bellek içi bir dosyayı açar, 0 ve 4096 ofsetlerine
  128 bayt yazar, her ikisini bayt düzeyinde geri okur ve kapatır.

## L1 — sayfalayıcı (aktör) {#l1-pager-actor}

**Sorumluluk.** Ham bayt depolamasını kalıcı, işlemsel (transactional)
*sayfalara* dönüştürmek. Sayfa önbelleğinin, WAL veya geri alma günlüğünün
ve denetim noktası (checkpoint) döngüsünün sahibidir. L1'in üzerindeki
her şey sayfaları görür — asla baytları görmez.

**`core/database/sqlite/native/l1_pager/` içindeki modüller**

| Dosya | Amaç |
|-------|------|
| `pager.vr` | Genel yüzey — `PageFrame`, `pager_read`, `pager_write`, `pager_flush`, `pager_commit`, `pager_write_sync`, `pager_close` |
| `actor.vr` | Sayfalayıcı denetimli bir aktör olarak çalışır. Eşzamanlı okuyucular bir anlık görüntüyü paylaşır; yazmalar posta kutusu üzerinden sıralanır |
| `page_cache.vr` | Sahip olunan sayfa tamponlarının LRU önbelleği. Nesil damgaları bayat girdileri geçersiz kılar. Sabitlenmiş (pinned) sayfalar ve geçerli kirli sayfalar serbest bırakılabilene kadar yerleşik kalır. |
| `db_header.vr` | 100 baytlık SQLite veritabanı dosya üstbilgisi (`magic`, `page_size`, `file_change_counter`, `database_size`, `freelist_trunk`, 68. ofsette `application_id`, 60. ofsette `user_version`, vb.). Ofsetler `application_id_pragma` ve `user_version_pragma` kataloglarına bağlanır |
| `recovery.vr` | Bağlantı açılışında sıcak günlük (hot-journal) algılama ve geri alma. Bkz. `hot_journal_detector` kataloğu |
| `checkpointer.vr` | WAL modu denetim noktası döngüsü. Posta kutusu derinliği aracılığıyla geri basınç (backpressure) uygulayan kardeş aktör olarak çalışır |
| `savepoint.vr` | Sayfalayıcı içinde SAVEPOINT / RELEASE / ROLLBACK TO muhasebesi |
| `snapshot.vr` | sqlite3_snapshot_get / _open gerçeklemesi; `snapshot_get_open_api` ile bağlanır |
| `wal_index.vr` | Bellek içi `.shm` WAL dizini karma bölümleri, çift kopyalı üstbilgiler, okuyucu işaretleri ve sınırlı geriye doldurma (backfill) izleme |
| `wal_page_arena.vr` | WAL sayfa tamponları için nesil etiketli `PageSlab` arenası ve `PageHandleMap` |
| `wal_reader.vr` | Anlık görüntüyle sınırlı WAL çerçeve araması ve sağlama toplamı doğrulaması |
| `wal_state.vr` | WAL çerçeve sayısı, tuz (salt) ve geriye doldurma durum geçişleri |
| `wal_writer.vr` | WAL çerçevesi ekleme, `WalIndex` içine işleme (commit) yayımı, tuz döndüren sıfırlama ve kesme (truncation) |
| `wal_pager.vr` | Kendi yazmalarını okuma arabelleklemesini, dondurulmuş okuyucu anlık görüntülerini ve temel sayfalayıcıya `CheckpointMode` boşaltmasını birleştiren WAL destekli sayfalayıcı |
| `wal_actor_bridge.vr` | `WalPager` bileşenini sayfalayıcı aktör protokolü altında sunan `WalPagerActor` ileti köprüsü (`wal_pager_apply`, `wal_pager_apply_batch`) |
| `dst_wrapped_pager.vr` | `DstWrappedPager` çizelge güdümlü hata enjektörü (`FaultDiskFull`, sonlandırıcı `FaultPowerLoss`) ve çökme sonrası yeniden açma kancası |
| `vfs_injection.vr` | Sayfalayıcı açılışında destekleyici VFS seçimi için `VfsInjection` fabrikası (`ViMemory`, `ViPosixFile`, `ViDstWrapped`) |
| `journal/wal.vr` | WAL sağlama toplamı ve kablo biçimi. Her biri 24 baytlık bir üstbilgi ve bir sayfa veri içeren çerçevelerden önce 32 baytlık bir dosya üstbilgisi gelir. |
| `journal/rollback.vr` | Geri alma günlüğü yerleşimi — `journal_header_api` uyarınca kodlanır |
| `mod.vr` | Genel dışa aktarımlar |

`native.encryption.cipher` içindeki sayfa şifreleyicileri 32 baytlık bir
anahtar kullanır. AES-256-GCM ve ChaCha20-Poly1305; 12 baytlık bir tek
kullanımlık sayı (nonce), şifrelenmiş sayfa baytları ve 16 baytlık bir
kimlik doğrulama etiketi kodlar. Şifre çözme, yanlış anahtar veya değiştirilmiş
etiket için `CeAuthFailure`, tek kullanımlık sayıyı ve etiketi tutamayacak
kadar kısa bir çerçeve için ise `CeMalformedPage` döndürür. Şifreleme, tek
kullanımlık sayıyı sayfa numarasından türetir. Aynı sayfayı aynı anahtarla
yeniden yazmak o tek kullanımlık sayıyı yeniden kullanır; bu nedenle bu
kurucular böyle bir yeniden yazma için taze bir anahtar gerektirir.

**Sayfa erişimi.** `pager_read` sahip olunan bir `PageFrame` döndürür.
Bir çerçeveyi incelemek için `page_number()`, `bytes()` ve `is_dirty()`
yöntemlerini kullanın. Bir sayfayı değiştirmek için `pager_write` işlevine
`PageFrame.new(number, data)` geçirin. Yazmalar veritabanı dosyasına
`pager_flush` veya `pager_commit` sırasında ulaşır.

**Değişmezler.**
- Bir okumadan döndürülen çerçeve kendi sayfa görüntüsünün sahibidir.
  Sonraki önbellek değiştirmeleri ve denetim noktaları o çerçevedeki baytları
  korur.
- WAL sihirli sayısı (magic), iki yuvarlanan 32 bitlik toplam için
  little-endian veya big-endian girdi sözcüklerini seçer. Kurtarma,
  dosya üstbilgisinin ilk 24 baytını, ardından her çerçeve üstbilgisinin
  ilk sekiz baytını ve sayfa içeriğini denetler. Yeniden açılan bir
  yazıcı, doğrulanan son işlemden devam eder. [SQLite WAL dosya biçimi](https://www.sqlite.org/fileformat2.html#walformat)
- Sıcak günlük algılama her açılışta ilk okumadan önce çalışır.

**Davranışı sabitleyen kataloglar.** `pager_state_machine`,
`mmap_region_api`, `checkpoint_frame_range`,
`journal_mode_pragma_api`, `wal_index`, `walblock`,
`subjournal_api`.

## L2 — kayıt kodlayıcı/çözücü {#l2-record-codec}

**Sorumluluk.** SQLite'ın satır kayıt biçimini kodlamak/çözmek. Bir bayt
dizisini okur ve tiplenmiş yazmaç değerlerinden oluşan bir liste üretir;
bunları geri yazar.

**`core/database/sqlite/native/l2_record/` içindeki modüller**

| Dosya | Amaç |
|-------|------|
| `record.vr` | Kayıt üstbilgisi ayrıştırıcısı/oluşturucusu; ham yük baytlarının izlediği varint önekli tür kodları |
| `varint.vr` | SQLite varint kodlayıcı/çözücüsü (1..9 bayt; yüksek bit devamlılığı). `varint_roundtrip.vr` içinde C-SQLite vektörlerine karşı gidiş-dönüş testi yapılmıştır |
| `affinity.vr` | Tür yakınlığı sınıflandırıcısı (TEXT / NUMERIC / INTEGER / REAL / BLOB); `affinity_matrix_api` kataloğunu yansıtır |
| `type_coercion.vr` | Yakınlık güdümlü örtük dönüştürme (aritmetik için TEXT→NUMERIC; birleştirme için INTEGER→TEXT); 7 yönlü sınıflandırıcı |
| `collation.vr` | `Collation` kayıt yapısı (`CollationKind`, `UserCollationFn`, `CollationRegistry`); yerleşik olarak BINARY, NOCASE, RTRIM ile gelir |
| `strict.vr` | STRICT tablo sütun türü zorlaması; bildirilen türle eşleşmeyen değerleri reddeder |
| `mod.vr` | Genel dışa aktarımlar |

**Yukarı yönlü sınır.** `SerialType`, `RecordError`, `encode_record_header`
ve `decode_record_header` (ayrıca varint, yakınlık, harmanlama ve katı tür
sınıflandırıcıları) — L3 ve L4, kayıt yüklerini B-ağacı hücreleri içinde
saklar ve çözer.

**Değişmezler.**
- Gidiş-dönüş: `decode_record_header(encode_record_header(ts))` geçerli her
  `List<SerialType>` için `ts` değerini geri kazanır (L2 kayıt özellik
  paketi tarafından kapsanır).
- Varint asla 9 bayttan uzun bir kodlama üretmez; kurallı (canonical)
  asgariden asla daha kısa olmaz.
- Katı mod (Strict-mode), bir değeri ancak ve ancak yakınlık zorlaması
  onu değiştirecekse reddeder.

**Davranışı sabitleyen kataloglar.** `serial_type_api`,
`affinity_matrix_api`, `numeric_affinity_coerce_api`,
`collation_policy_api`, `text_to_int_strict_api`.

## L3 — B-ağacı {#l3-b-tree}

**Sorumluluk.** Sayfaları sıralı anahtarlı yapılara düzenlemek. Anahtara
göre ileri / geri tarama ve arama yapan imleçlerin yanı sıra ekleme/silme
sırasında sayfaları bölen ve birleştiren dengeleme algoritmasının da sahibidir.

`core/database/sqlite/native/l3_btree/` içindeki seçili modüller

| Dosya | Amaç |
|-------|------|
| `comparator.vr` | İşaretli 64 bitlik satır kimliklerini (rowid) karşılaştırır ve tek bir sayfada bir anahtarı veya ekleme konumunu bulur |
| `btree.vr` | Genel soysuz (non-generic) `Btree` yüzeyi — `btree_new`, `btree_root_page` |
| `btree_ops.vr` | Somutlaştırılmış `PageStore` sayfaları üzerinde üst düzey `btree_seek`, `btree_insert_at_cursor` ve `btree_delete_at_cursor` işlemleri |
| `cursor.vr` | `BtreeCursor` — `cursor_new`, `cursor_root`, `cursor_is_valid`, `cursor_is_at_end`, `cursor_depth`, `cursor_current_page`, `cursor_current_cell` (satır okuma/yazma köprüsü `op_insert`/`op_delete`/`op_column`/`op_rowid`, `l4_vdbe/cursor_btree_bridge.vr` içinde yaşar) |
| `cursor_seek.vr` | Kökten yaprağa iniş, ikili hücre araması ve ileri/geri sayfa ağacı gezintisi |
| `page_layout.vr` | 4 hücre türlü sayfa biçimi: yaprak-tablo (0x0D), iç-tablo (0x05), yaprak-dizin (0x0A), iç-dizin (0x02) |
| `balance.vr` | `btree_balance_strategy` uyarınca 3 stratejili dengeleyici (Quick / Deeper / Nonroot) |
| `overflow.vr` | Hücre-yükü taşma zinciri. En az/en çok yerel eşikler belirtim formülüyle eşleşir |
| `record_compare.vr` | SQLite depolama sınıfı sıralamasını izleyen Binary, NOCASE, RTRIM ve DESC kayıt karşılaştırıcısı |
| `integrity.vr` | Bir B-ağacı sayfası üzerinde yapısal denetimler ve ayrı bir boş liste (free-list) zinciri denetimi |
| `mod.vr` | Genel dışa aktarımlar |

`check_page(page_no, page_bytes, page_start)`, kesilmiş bir üstbilgi veya
işaretçi dizisi, geçersiz bir üstbilgi ofseti ya da bildirilen içerik
bölgesi dışındaki bir hücre işaretçisi için sayfa numarasını raporlar.
Bilinmeyen bir sayfa türü ham baytını korur. İşaretçi dizisi anahtar
sırasındadır, bu nedenle fiziksel ofsetleri artabilir veya azalabilir.
`check_tree` sağlanan kök sayfayı denetler. `check_freelist` boş liste
gövde zincirini izler ve sayısını bildirilen uzunlukla karşılaştırır.

**Yukarı yönlü sınır.** `BtreeCursor` — bir B-ağacı içindeki durumlu bir
konum; imleç yardımcı işlevleri ve L4 köprüsü dışında VDBE'ye kapalıdır.

`binary_search_cells`, sıralı bir sayfanın hücre sayısını, bir hedefi ve
belirli bir dizindeki hücre anahtarını okuyan bir geri çağrıyı alır. İsabet
halinde o dizini `Equal` ile döndürür. Iskalamada, ilk büyük hücreyi
`Greater` ile veya imleç sonun ötesine aitse hücre sayısını `Less` ile
döndürür. Boş bir sayfa `Less` ile sıfır dizinini döndürür.

`materialize_page(bytes, db_header_offset, budget)`, tek bir B-ağacı
sayfasındaki hücreleri okur. Veritabanı üstbilgi değerlerini kullanarak
`compute_local_payload_budget(page_size, reserved)` ile `budget` oluşturun.
Birinci sayfa için 100, diğer sayfalar için 0 ofsetini kullanın.
Kodlayıcı/çözücü sağlanan geometriyi denetler ve her fiziksel sayfanın
sonundaki ayrılmış baytları korur.

`op_column`, imlecin sayfa deposu aracılığıyla seçilen tablo veya dizin
kaydını okur. Taşma sayfalarını izler, ayrılmış son ek (trailer) baytlarına
uyar ve metni veritabanı üstbilgisinin UTF-8, UTF-16LE veya UTF-16BE
kodlamasıyla çözer. Saklanan bir SQL `NULL` değeri her sütunda null
kalır. Bir tablo hücresinin işaretli satır tanımlayıcısını okumak için
`op_rowid` kullanın. Eksik sayfalar, hatalı biçimlendirilmiş kayıtlar ve
geçersiz imleç konumları imleç hataları döndürür.

`serialize_page`, somutlaştırılmış bir sayfayı özgün sayfa boyutunda
yeniden paketler. Taşma yüküne sahip bir hücre için somutlaştırılmış hücre,
o sayfada saklanan baytları ve ilk taşma sayfasına giden dört baytlık
işaretçiyi içerir. Kaydın geri kalanını okumak taşma zincirini izlemeyi
gerektirir. Yerel yük uzunluğu seçimi hem B-ağacı sayfa türüne hem de
kullanılabilir sayfa boyutuna bağlıdır.
[SQLite B-ağacı sayfa biçimi](https://www.sqlite.org/fileformat2.html#b_tree_pages)

Yüksekliği değiştiğinde bir kök mevcut sayfa numarasında kalır.
`apply_balance_decision`, büyüme sırasında B-ağacı içeriğini ayrılmış
bir alt sayfaya taşır. Veritabanı ayrılmış alan kullanıyorsa hedef sayfa
tamponunu sağlayın. Küçülme sırasında işlem kökün tek alt sayfasını izler.
İçeriği köke sığarsa, sonuç değiştirilecek kökü ve kullanımdan kaldırılacak
alt sayfa numarasını içerir. Sığmazsa, sonuç hiçbir sayfa değişikliği içermez.
Döndürülen yazmalar ve kullanımdan kaldırmalar bir sayfalayıcı işleminde
birlikte uygulanmalıdır. Birinci sayfadaki veritabanı üstbilgisi ve mevcut
sayfa son ekleri fiziksel konumlarında kalır. Sağlama toplamlarını veya
kimliği doğrulanmış son ekleri sürdüren bir VFS uzantısı, bu son eklerin
gerektirdiği tüm değişikliklerin sahibidir.

`op_insert` ve `op_delete` VDBE imleç işlemleri, somutlaştırılmış bir
yaprağın kodlanmış hücrelerini yazar. Eklemeler, SQLite'ın sayfa içi
biçiminde eksiksiz bir hücre gerektirir. Sayfayı değiştirmeden önce
yazıcı geometrisini, imleç konumunu ve sonuç için yeterli alanı doğrular.
Birinci sayfa veritabanı üstbilgisini, her sayfa ise ayrılmış son ekini
korur. Bölme, kardeş sayfa, üst ayırıcı güncellemesi veya taşma zinciri
değişikliği gerektiren bir işlem hata döndürür ve saklanan sayfaya dokunmaz.

B-ağacı tasarımı şu değişmezlere sahiptir:
- B-ağacı derinliği asla `log_minfanout(table_size)` değerini aşmaz.
- `balance()` sonrasında tüm yaprak sayfalar ≥ min-local doluluğa sahiptir veya köktür.
- Taşma zincirleri çevrimsizdir (`l3_btree/overflow.vr` tarafından denetlenir).
- Hücre sıralaması tamdır: sayfanın harmanlamasına göre `key(cell[i]) < key(cell[i+1])`.

**Davranışı sabitleyen kataloglar.** `btree_balance_invariant`,
`btree_balance_strategy`, `btree_cell_parse_api`,
`btree_seek_op_codes`, `overflow_page_api`,
`master_btree_meta`, `integrity_walker_api`,
`bloom_filter_api`.

## L4 — VDBE {#l4-vdbe}

**Sorumluluk.** L5'in ürettiği bayt kodu programlarını çalıştırmak. Bu,
yazmaç-SSA (register-SSA) tabanlı bir sanal makinedir; komut kümesini
`core/database/sqlite/native/l4_vdbe/opcode.vr` tanımlar.

**`core/database/sqlite/native/l4_vdbe/` içindeki modüller**

| Dosya | Amaç |
|-------|------|
| `program.vr` | Derlenmiş `VdbeProgram` kapsayıcısı — işlem kodları dizisi, sabit havuzu, parametre eşlemi, imleç tanımlayıcıları |
| `opcode.vr` | `Opcode` numaralandırması. Her varyant kendi işlenen yazmacını/atlama hedefini satır içi kodlanmış olarak taşır |
| `register.vr` | `Register` değer türü — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | Deyim başına imleç tablosu — `cur_idx` ile dizinlenen N yuva; `cursor_table.vr` aracılığıyla L3 imleçlerine köprü kurar |
| `cursor_btree_bridge.vr` | L3 `PageStore` üzerinde sayfa destekli VDBE imleç işlemleri (`op_open_read`, `op_rewind`/`op_next`/`op_last`/`op_prev`, `op_rowid`, `op_column`, `op_seek`, `op_insert`, `op_delete`) |
| `cursor_btree_dispatch.vr` | `CskBtree` isteklerini `PageStore` deposuna ve `CskEphemeral` isteklerini satır deposuna yönlendiren çift arka uçlu imleç dağıtıcısı (`dispatch_rewind`, `dispatch_column`, `dispatch_next`, `dispatch_rowid`) |
| `interpreter.vr` | Adım tabanlı getir-çöz-yürüt döngüsü. `step(&mut VdbeState) → StepResult` çağrısı `Done` / `Row` / `Yield` / `ExecError` döndürür |
| `optimizer.vr` | Bayt kodu düzeyinde gözetleme deliği (peephole) eniyilemesi; bugün etkisiz |
| `mod.vr` | Genel dışa aktarımlar |

`ABS`, tam sayı ve gerçel sayı argümanlarının depolama sınıfını korur.
Metin ve blob'lar için ondalık bir öneki okur ve gerçel sayı döndürür.
Sayısal öneki olmayan bir argüman `0.0` verir. SQL NULL sonucu NULL üretir.
`-9223372036854775808` büyüklüğü işaretli tam sayı aralığını aştığından
deyim `integer overflow` hatası raporlar.

`min` ve `max` skaler biçimleri, herhangi bir argüman NULL ise NULL döndürür.
Sayıları, metinleri ve blob'ları SQLite depolama sınıfı sırasına göre
karşılaştırırlar. Tam sayı ve gerçel sayı karşılaştırmaları tüm 64 tam
sayı bitini korur. Değerler eşit karşılaştırıldığında, `min` son argümanı
ve `max` ilk argümanı alır. Örneğin, `min(7, 7.0)` bir gerçel sayı ve
`max(7, 7.0)` bir tam sayı döndürür.

`builtins.string_fns` içindeki skaler işlevler tüm işaretli 64 bitlik
aralığı korur. `-9223372036854775808` içeren bir tam sayı yazmacı için
`sql_quote` ondalık metni, `length` ise eksi işareti dahil 20 döndürür.
`builtins.datetime_fns` içinde `date_fn`, sıfır yılından önceki yılı
`-0001` olarak işler. `strftime` içindeki `%Y` biçimi, dört karakterlik
genişliği içinde işareti de sayar ve o yılı `-001` olarak işler. Hem `%s`
hem de `unixepoch`, `1969-12-31 23:59:59.750` için `-1` verir.

Bağımsız `ssa.builder` modülü, tiplenmiş komutlardan bir denetim akışı
grafiği oluşturur. Değer kimliği sıfır ayrılmıştır ve ilk taze değer bir
kimliğine sahiptir. Bir değer `id()` ve `kind()` aracılığıyla kimliğini ve
bildirilen türünü açığa çıkarır. `SsaProgram.value_count()` bir sonraki
değer kimliğini verir. Bir blok girişinde phi komutlarını, gövdesinde
olağan komutları ve bir sonlandırıcıyı kabul eder; bu nedenle boş bir blok
`total_instr_count()` değerine bir komutluk katkıda bulunur.

`Cfg.try_get_mut(id)`, grafik dışındaki bir blok için `None` döndürür.
`get(&id)` ve `get_mut(&id)` var olan bir blok gerektirir. Bir oluşturucuyu
sonuçlandırmak her ardılı denetler ve öncül listelerini hesaplar. Bunları
`prog.graph().get(&id).predecessor_count()` ve `predecessor_at(index)`
aracılığıyla okuyun.

`ssa.dominator.build_dom_tree(prog.graph())`, geçerli sonlandırıcıları
okur ve girişten itibaren ardıl kenarları izler. Ulaşılabilir bir blok
kendisini baskılar (dominate). `immediate_dominator(&id)` giriş, ulaşılamaz
bir blok veya bilinmeyen bir kimlik için `None` döndürür. `id`, ulaşılabilir
öncüllerinden birini baskılıyor ve bloğun kendisini kesin olarak
baskılamıyorsa, o blok `frontier_of(&id)` içinde görünür. Bir geri kenar
(backedge), bir döngü başlığını kendi sınırına yerleştirebilir. Ulaşılamaz
bloklar ve bilinmeyen kimlikler boş bir sınıra sahiptir ve hiçbir bloğu
baskılamaz.

Bağımsız SSA eniyileyicisi `ssa.optimizer.optimize_ssa(&mut prog)`, her
iki geçiş de sıfır düzenleme raporlayana kadar ölü kod giderme ve atlama
iş parçacığı oluşturmayı (jump threading) tekrarlar. Sonuç satırları,
geri çağrılar, dal koşulları ve dönüş adresleri tarafından kullanılan
değerler, döngü taşınan phi girdileri de dahil olmak üzere geçişli
tanımlarını canlı tutar.

Atlama iş parçacığı oluşturma (jump threading), sıfır için bir tam sayı
koşulunu yanlış koluna, diğer tüm değerler için ise doğru koluna katlar.
Null bir koşul yanlış kolunu alır. Bir kenarı kaldırmak, hedef bloktaki
her phi'den onun girdisini de kaldırır. Her iki kol da aynı bloğu
hedefliyorsa paylaşılan girdi kalır. Boş bir atlama zincirini geçirmek,
her phi değerini sağlayan öncülü korur.

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)`, SSA tanımlarına yazmaçlar
atar ve bir dalın her iki kolu için de açık hedefler üretir. Phi girdileri,
iki değeri takas eden geri kenarlar dahil olmak üzere gelen kenarları
çalıştığında birlikte kopyalanır. Tanımlanmamış bir işlenen veya eksik
bir phi girdisi alçaltmayı (lowering) iptal eder. Dönüştürücü ayrıca imleç
yan çıkışları, toplama (aggregate) işlemleri ve alt yordam dönüşleri
dahil çalıştıramadığı komutları da reddeder.

**Yukarı yönlü sınır.** `VdbeState` (program sayacı + yazmaç dosyası +
imleç tablosu) ve `step()` sürücüsü. L6 `step()` çağrısı yapar ve her
sonuç satırı için `Row(reg_start, n_cols)` alır.

**StepResult şekli** (`stmt_busy_api` kataloğunda yansıtılır):

```verum
public type StepResult is
    | Done                       // OP_Halt(0) noktasına ulaşıldı
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // eşyordam sınırı; çağıran yeniden girer
    | ExecError(code: Int, msg: Text);
```

**Değişmezler.**
- Yorumlayıcı hatalı biçimlendirilmiş bir programda asla paniklemez —
  geçersiz yazmaç başvuruları / aralık dışı atlamalar `ExecError` döndürür.
- Hata ile durdurma (halt-with-error) her zaman etkin işlemi geri alır
  (bu değişmez L1'in aktör protokolünde yaşar).

**Davranışı sabitleyen kataloglar.** `vdbe_register_model`,
`vdbe_subprogram_api`, `explain_opcode_dump`,
`progress_handler_api`.

## L5 — SQL ön ucu {#l5-sql-frontend}

**Sorumluluk.** SQL metnini bir VDBE programına dönüştürmek. Klasik altı
geçişli boru hattı: **lexer → parser → AST → resolver → planner →
codegen**.

**`core/database/sqlite/native/l5_sql/` içindeki modüller**

| Dosya | Amaç |
|-------|------|
| `lexer.vr` | Elle yazılmış DFA belirteçleştiricisi (tokeniser); konumlu (span) `Token` üretir; anahtar sözcükleri, tanımlayıcıları, sayısal değişmezleri, tek tırnaklı dizgeleri, çift tırnaklı tanımlayıcıları, köşeli parantezleri, parametreleri (`?`, `?N`, `:name`, `@name`, `$name`) anlar |
| `ast.vr` | Tam AST: `SqlStatement` (23 varyant: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA / vb.), `Expr` (19 varyant), `JoinClause` |
| `parser/stmt.vr` | Üst düzey deyim yönlendirmesi |
| `parser/ddl.vr` | CREATE / DROP / ALTER (tablo, dizin, görünüm, tetikleyici) |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT (FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, bileşik) |
| `parser/expr.vr` | İfadeler için Pratt ayrıştırıcısı; öncelik tablosu `expr_precedence_api` kataloğunu yansıtır |
| `parser/misc.vr` | PRAGMA, BEGIN / COMMIT / ROLLBACK, EXPLAIN |
| `parser/token_stream.vr` | İleri bakışlı (lookahead) belirteç imleci |
| `resolver.vr` | Ad çözümleme: sütun başvuruları, tablo takma adları, şema arama; yakınlıklar ve sütun türleriyle tam çözümlenmiş AST üretir |
| `planner.vr` | Maliyet tabanlı planlayıcı. Dizin mi tarama mı, birleştirme sırası ve somutlaştırma stratejisini seçer. `where_loop_cost_model`, `subquery_materialization_api`, `automatic_index_pragma` kataloglarını yansıtır |
| `access_planning.vr` | Rowid araması, dizin konumlandırma (index seek), aralık taraması, kapsayan tarama veya yeniden birleştirilmiş artık yüklemlerle tam tarama seçen saf yüklemden `AccessPlan`'a çözümleyici (`plan_access`, `full_scan_plan`, `RangeOp`) |
| `plan_passes.vr` | Yerleşik `PlanNode` yeniden yazmaları (`flatten_project_chains`, `merge_filter_chains`, `limit_pushdown_unsorted`, `unwrap_distinct_unique`) ve sabit nokta boru hattı çalıştırıcısı |
| `cost_annotated.vr` | `PlanNode` ağaçlarına seçicilik ve satır tahminleri ekleyen maliyet ek açıklamalı plan sarmalayıcıları |
| `codegen.vr` | Kod üreticisi. Çözümlenmiş AST'yi dolaşır ve yeri değiştirilebilir atlama hedefleriyle işlem kodları üretir |
| `compile.vr` | Üst düzey boru hattı sürücüsü — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | Genel dışa aktarımlar |

`run_plan_passes(plan, standard_pipeline(), max_iter)`, sahip olunan bir
`PlanNode` üzerinde dört yerleşik yeniden yazmayı çalıştırır. Ortaya çıkan
planı ve bir `PlanPassReport` döndürür. Rapor, tamamlanan taramaları
(`iterations`), tekil geçiş çağrılarını (`passes_run`) ve bildirilen
düzenlemeleri (`total_edits`) sayar. Sıfır düzenlemeli bir tarama
çalıştırmayı sonlandırır. `max_iter` sıfır veya negatif olduğunda sınır
varsayılan olarak sekiz taramadır. Örneğin, aynı satır genişliğine sahip
iki bitişik `DISTINCT` düğümü tek bir düğüme dönüşür. `DISTINCT`
üzerindeki bir `LIMIT`, sınır uygulanmadan önce hangi satırların
nitelendiğini koruyarak onun üzerinde kalır.

`standard_pipeline()`, bir `List<PlanPass>` döndürür. `PlanPass`
varyantları her yerleşik yeniden yazmayı adlandırır ve `PlanPass.Custom`
eşzamanlı bir `PlanPassFn` kabul eder. `PlanPassSequence` arayüzünün iki
standart gerçeklemesi bir `List<PlanPass>` veya bir `List<PlanPassFn>`
kabul eder. Her geçiş geçerli `PlanNode` düğümünü tüketir ve düzenleme
sayısıyla birlikte bir sonraki planı döndürür.

Bir işlev listesi için, listeyi oluşturmadan önce geri çağrıya `PlanPassFn`
türünü verin. Bu geçiş her çağrıda yedi düzenleme bildirir; bu nedenle
iki taramalık sınır on dört bildirilen düzenleme verir.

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

Paylaşılan bir başvuru üzerinden `Expr.ELit(SqlLiteral.LInt(value))`
eşleştirilirken `value` tam sayı yükünü ifade eder. Onu okumak için
`*value` kullanın. Örneğin, `3` ve `8` satırlarına sahip bir plan,
gereksiz `DISTINCT` elemesinden sonra ikinci satırda `8` değerini korur.
Yerel macOS üzerinde `value + 0` gibi aritmetik işlemlerde başvuruyu
doğrudan kullanmak hatalı bir sonuç üretebilir.

`planner_cost` API'si tekil sütunlar için gözlemleri kabul eder.
`table_stats_default(table_name, row_count)` ile bir `TableStats` oluşturun,
ardından `record_column_distribution(column_name, distinct, null_rows)`
çağırın. Her iki sayı da negatif olmamalıdır. NULL sayısı tablonun satır
sayısına, ayrık (distinct) sayısı ise NULL olmayan satırların sayısına
kadar çıkabilir. Geçersiz sayılar `false` döndürür ve önceki ölçümleri
korur. Eşitlik tahminleri pozitif bir ayrık sayının çarpmaya göre tersini
kullanır. Eksik veya sıfır ayrık sayısı 0.1 varsayılan tahminini kullanır.
`planner_cost` altındaki kardeş modüller `AccessMethod` maliyet tahmincileri
(`cost`: tam tarama, rowid araması, dizin konumlandırma, dizin aralığı,
kapsayan dizin), yüklem seçicilik birleştiricileri (`selectivity`: `estimate`,
`and_select`, `or_select`, `not_select`, `estimate_conjunction`), açgözlü ve
küçük N için dinamik programlama birleştirme sıralayıcıları (`join_order`:
`greedy`, `dp_choose`) ile yapılandırılmış sorgu planı ağaçları (`explain`:
`ExplainBuilder`) sağlar. SQL derleyicisi şu anda her derleme için boş bir
istatistik kataloğu oluşturur.

Sıralı STAT4 örnekleri için `Stat4Histogram.estimate_lt(key)`, tam bir
örnek anahtarın kesinlikle altındaki kayıtlı satır sayısını döndürür.
İki örnek arasında, önceki örneğin altındaki veya ona eşit satır sayısını
kullanır. `estimate_range(lo, hi)` alt sınırı dahil eder ve üst sınırı
hariç tutar.

Bir rowid tablosunda, gölgelenmemiş `rowid`, `_rowid_` veya `oid` üzerindeki
bir eşitlik rowid aramasını kullanabilir. Tek bir `INTEGER PRIMARY KEY`
sütunu da rowid için takma ad olur. SQLite bu tanımlayıcıları ASCII
büyük/küçük harf duyarsız olarak eşleştirir. Bir dizin bir `WHERE`
koşulunun bir bölümünü sağladığında, erişim planlayıcısı kalan SQL
ifadelerini işleçleri, nitelenmiş sütun adları ve alt sorguları dahil
kaynak sırasıyla korur.

**Yukarı yönlü sınır.** `VdbeProgram` (eksiksiz bir VDBE programı) ve
`CompileError` (yapılandırılmış tanılar).

**Davranışı sabitleyen kataloglar.** `numeric_literal_parser_api`,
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

### Kısıt tanımlayıcıları {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec`; CHECK, NOT NULL, UNIQUE,
PRIMARY KEY, FOREIGN KEY ve üretilen (generated) sütunlar için şema
kayıtlarını tanımlar. Alanları geneldir. Boş kısıt listeleri ve eksik bir
birincil anahtar ile başlamak için `constraint_set_new()` kullanın.
Kurucusu tarafından oluşturulan bir CHECK, NOT NULL, UNIQUE veya PRIMARY KEY
tanımlayıcısı `OcAbort` ile başlar. Başka bir ilke seçmek için
`on_conflict` alanını ayarlayın.

`constraints.conflict` modülü beş ASCII ilke adını büyük/küçük harf
duyarsız olarak ayrıştırır. Bilinmeyen bir ad `Maybe.None` verir.
`decision_for`; ABORT ve FAIL'i bir deyim hatasına, IGNORE'u atlanan bir
satıra, REPLACE'i değiştirmeye ve ROLLBACK'i bir işlem geri almasına eşler.
Kardeş `constraints.enforce` modülü `enforce_check`,
`enforce_not_null`, `enforce_unique`, `enforce_primary_key` ve
`enforce_foreign_key` işlevlerini sunar; koşul sağlandığında `Maybe.None`,
aksi halde tanımlayıcının `OnConflict` ilkesi (ve yabancı anahtarlar için
`OcAbort`) üzerinden yönlendirilen `Maybe.Some(ViolationDecision)` döndürür.

### ALTER TABLE işlemleri {#alter-table-operations}

`core.database.sqlite.native.alter`, şema doğrulamasını yürütmeden ayırır.
Doğrulama anlık görüntüsünü `validator.snapshot_new()`, `column_shape` ve
`table_shape` ile oluşturun. Doğrulamanın varsayılanı olmayan bir
`NOT NULL` sütunu eklenmesini reddedebilmesi için dolu bir tabloyu
`mark_non_empty()` ile işaretleyin.

`op` içinden bir işlemi `engine.engine_new` işlevine geçirin. Her `step`
adımında anlık görüntüyü ve bir SQL yürütücüsünü sağlayın. Motor, tablo ve
sütun adlarını içine gömülü tırnak işaretlerini çiftleyerek tırnak içine
alır. Yürütücüsü başarı durumunda `Maybe.None`, başarısızlık durumunda ise
`Maybe.Some(message)` döndürür. Başarılı bir yürütme bir şema deltası
üretir. Bir doğrulama hatası yürütmeyi atlar ve uç durumdaki bir motor
sonraki adımları yoksayar. Yürütücü, veritabanının hangi SQL deyimlerini
kabul edeceğini belirler.

Bir etki raporu için `delta.report_for` işlevine bir delta ve
`delta.dependent_object` değerlerinden oluşan bir liste geçirin. Rapor,
etkilenen nesne sayısını açığa çıkarır ve `add_hint` ile `rewrite_hint_count`
kullanarak yeniden yazma önerilerini kaydeder.

### R-ağacı aralık sorguları {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree` bağımsız bir bellek içi uzamsal
dizin sağlar. Birden beşe kadar boyutlar için `tree.rtree_new(dimensions)`
ile bir ağaç oluşturun. Aynı boyutta bir kutuyla bir satır kimliği ekleyin.
Uyumsuz boyutlu veya boş bir kutuyla yapılan ekleme, ağaç değişmeden önce
başarısız olur.

`search(&box)`, sınırına değen kutular dahil olmak üzere yoklama ile
örtüşen satır kimliklerini döndürür. Dizin, düğümler bölündüğünde veya
satırlar silindiğinde her alt öğenin sınırlayıcı kutusunu korur. Koordinat
yüklemlerinden oluşturulan bir sorgu adayları sağlar. Örneğin, 1 veya
altında başlaması ve 10 veya üzerinde bitmesi gereken bir satır 1'i
içermelidir. 1 noktasındaki bir yoklama adayları bulur ve çağıran bir
satırı kabul etmeden önce her iki uç noktayı da denetler. Aynı uç nokta
üzerindeki uyumsuz sınırlar boş bir sonuç üretir.

### FTS5 ters dizin sanal tablosu {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5`, sanal tablo tam metin arama
yığınını yedi modül genelinde gerçekleştirir:

- **`tokenizer`** — `Fts5VtabTokenizer` protokolü ve dört yerleşik
  belirteçleştirici: `simple_tokenizer` (ASCII noktalama bölmesi +
  büyük/küçük harf katlama), `porter_tokenizer` (son ek gövdeleme),
  `unicode61_tokenizer` (isteğe bağlı aksan temizlemeli UTF-8 duyarlı) ve
  `trigram_tokenizer` (alt dizge araması için örtüşen 3-gramlar).
- **`segment`, `index` ve `merger`** — `Fts5Index` içindeki düzeylere
  düzenlenmiş değişmez sıralı `(term → posting_list)` segmentleri
  (`segment_from_tokens`, `segment_lookup`, `segment_merge`) (`add_document`,
  segmentler arası `lookup`); arama yayılımını sınırlamak için dolu düzeyleri
  yükselten `compact_step` ve `compact_to_fixpoint` ile birlikte.
- **`query`, `dml` ve `functions`** — BM25 alaka düzeyi puanlamalı
  (`rank_bm25`, `bm25_for_row`), `highlight` / `snippet` alıntılı ve
  `delete_row` ile `optimize` üzerinden `TombstoneSet` geri kazanımlı
  özyinelemeli iniş `MATCH` ayrıştırıcısı ve yürütücüsü (`term`, tırnaklı
  ifadeler, `AND`, `OR`, `NOT`, `NEAR(N)`).

## L6 — oturum {#l6-session}

**Sorumluluk.** Bağlantı başına durum — açık VFS dosyası, sayfalayıcı
tanıtıcısı, şema önbelleği, işlem (transaction) durumu, hazırlanmış
deyim önbelleği.

**`core/database/sqlite/native/l6_session/` içindeki seçili dosyalar**

| Dosya | Amaç |
|-------|------|
| `connection.vr` | `SqliteNativeConnection` toplaması: `SqliteFile` + `Pager` + `SchemaCache` + `TxState` (`TxMode`) + bağlantı başına pragma torbası |
| `statement.vr` | `PreparedStatement` derlenmiş programın, yürütme durumunun ve parametre bağlamalarının sahibidir |
| `statement_lifecycle.vr` | Değerleri bağla, satırlar arasında adım at, sütunları incele, bir deyimi sıfırla veya sonlandır |
| `sql_value.vr` | Birinci sınıf `SqlValue` depolama sınıfı değerleri, `ColumnType` etiketleri, SQLite tür dönüşümleri ve UTF-16 yardımcıları |
| `sqlite_schema_parser.vr` | Beş sütunlu `sqlite_schema` satırlarını `TableMeta` ve `IndexMeta` katalog girdilerine çözer |
| `statement_cache.vr` | SQL metnine göre anahtarlanan ve `SchemaCache` nesliyle geçersiz kılınan sınırlı LRU hazırlanmış deyim önbelleği |
| `schema_cache.vr` | Tabloların / dizinlerin / tetikleyicilerin / görünümlerin bellek içi kataloğu; DDL üzerinde yeniden oluşturulur; işlem başına anlık görüntü |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — çoklu deyimli işlemlerde imleç konumlarını eşzamanlar |
| `mod.vr` | Genel dışa aktarımlar |

Her bağlantı kendi işlem ve satır geri çağrılarının sahibidir. Bir
onaylama (commit) kancası `CdAbort(reason)` döndürebilir. Bağlantı geri
alır, geri alma (rollback) kancasını bir kez çağırır ve çağırana
`IoFailure(reason)` döndürür. Boş onaylama yuvasına sahip bir bağlantı
onaylama ile devam eder.

`UpdateHook.on_update(op, db, table, rowid)`, veritabanı ve tablo
adlarının sahipliğini alır. L6 köprüsü, tamamlanan bir deyim satırlarını
yayımladığında kaydedilen değişiklikleri iletir. `hooks_api.engine.HooksEngine`
içindeki opak bir kayıt, sayısal bir kullanıcı verisi tanıtıcısı saklar.
`install`, o olay türü için önceki tanıtıcıyı döndürür. Dağıtıcı,
yürütülebilir geri çağrı nesnelerini içeren bir `HookCallbacks` kayıt
defterini kabul eder.

Her bağlantı uzantı verileri için büyük/küçük harfe duyarlı bir kayıt
defterine sahiptir. `sqlite3_set_clientdata(name, handle, destructor)`
ile adlandırılmış bir `Int64` tanıtıcısı kaydetmek için
`connection.registry_mut().client_data_mut()` kullanın. Yıkıcı (destructor)
isteğe bağlı bir `fn(Int64)` işlevidir. Bir tanıtıcıyı değiştirmek, adını
temizlemek veya bağlantıyı düşürmek (drop) o yıkıcıyı serbest bırakılan
tanıtıcıyla bir kez çağırır. Sıfır geçirmek adı temizler.
`sqlite3_get_clientdata` eksik bir ad için sıfır döndürür. Yeni kayıtlar
ayırma hatalarını çağırana bildirir.

`load_schema_from_rows`, beş sütunlu `sqlite_schema` satırlarından tablo
ve görünüm girdilerini yükler. Saklanan CREATE deyimini ayrıştırır,
nesne adını ve türünü denetler ve bir tablo için pozitif bir kök sayfa,
bir görünüm için ise sıfır gerektirir. Tablolar sağlanan şema adı altında
ayrıştırılmış sütunlarını, birincil anahtarlarını ve DDL'lerini korur.
Hatalı biçimlendirilmiş bir deyim veya tutarsız bir katalog girdisi,
raporun ayrıştırma hatası sayacını artırır.

Konumsal bağlamalar birden başlar. Bir satır hazır olduğunda `step_one`
`SoRowReady` döndürür. Bir sonraki adımdan önce sıfır tabanlı sütunlarını
okuyun. `column_value` bu pencere dışında veya geçersiz bir dizin için
null bir yazmaç döndürür. Sütun adları ve bildirilen türler adım
atmadan önce erişilebilirdir. Geçersiz üstveri dizinleri boş metin döndürür.

`reset(&mut stmt, false)` yürütmeyi geri sarar ve bağlı değerleri korur.
`reset(&mut stmt, true)` bunları SQL NULL'a temizler. `finalize` yürütme
durumunu ve bağlamaları serbest bırakır. Sonraki bağlama, sıfırlama ve
sonlandırma işlemleri `LeAlreadyFinalized` döndürür ve `step_one`
`SoErrored` döndürür.

`next_stmt.StmtList` canlı deyim tanıtıcılarını kayıt sırasına göre izler.
Sıfır ayrılmıştır. `sqlite3_next_stmt(&list, 0)` ilk tanıtıcıyı döndürür;
son tanıtıcıyı veya bilinmeyen bir tanıtıcıyı geçirmek ise sıfır döndürür.
Bir tanıtıcıyı sonlandırmak diğerlerinin sırasını korur. `walk_all` her
canlı tanıtıcıyı bir kez ziyaret eder.

`iter.collect_all`, deyim tanıtıcısını satır geri çağrısına geçirir ve
sayaçları `rows_yielded()`, `steps_taken()` ve `busy_count()` aracılığıyla
döndürür. Meşgul (busy) bir sonuç bu toplama girişimini sonlandırır. Uç
durumdaki bir `StmtCursor` üzerinde adım atmak, konağı tekrar çağırmadan
`RawMisuse` döndürür.

`ViewStore.lookup`, sahip olunan bir görünüm tanımı döndürür. Takma
adlarını düzenlemek saklanan tanımı bozulmadan bırakır. `if_not_exists`
bir yineleme durumunda ilk tanımı korur ve `names()` görünümleri ekleme
sırasına göre listeler. `BuildManifest.has_feature` bildirimde kayıtlı
olan tam özellik adını denetler.
`core.database.sqlite.native.distribution.features.feature_lookup` ASCII
büyük/küçük harf varyantlarını kabul eder.

`limits` modülü, kullanım bildiren çağıranlar için bir kota izleyicisi
sağlar. `policy_config` işlevine bir boyut, üst sınır ve ilke geçirin,
ardından yapılandırmayı `LimitTracker.configure` ile kaydedin. Üst sınıra
eşit bir değere izin verilir. Üst sınırın üzerinde; izin verici (permissive)
bir ilke her ihlali kaydeder ve izin verir, katı (strict) bir ilke bunu
reddeder ve yumuşak uyarı (soft-warning) ilkesi o boyuttaki sonraki
ihlalleri reddetmeden önce bir kez uyarır. Yeniden yapılandırma geçerli
değeri ve ihlal sayısını korur. `reset_running_values` kullanım toplamlarını
temizler. `rearm_soft_warn` yumuşak uyarı boyutları için ihlal sayılarını
temizler. Her iki işlem de ihlal günlüğünü korur.

`attach_detach_api` kataloğu bellek içinde yardımcı şemaları izler.
`AttachEngine.attach` işlevine sahip olunan bir yönerge geçirin. `get` ile
arama ve `detach` ile kaldırma aynı ASCII büyük/küçük harf duyarsız
karşılaştırmayı kullanır. Başarılı bir arama özgün takma adı, dosya adını
ve URI bayrağını ödünç alır. `main` ve `temp` adları ayrılmıştır.
Reddedilen işlemler kataloğu ve sayaçlarını korur.

`hash_api.table` modülü, tanımlayıcı adlarını `Int64` tanıtıcılarına eşler.
Her eşlem işleminden önce A–Z ASCII harflerini küçük harfe katlar ve
diğer tüm karakterleri korur. `find_value` ve `remove` `Maybe<Int64>`
döndürür; böylece saklanan bir sıfır, eksik bir anahtardan ayırt
edilebilir. Bir tanıtıcıyı değiştirmek ekleme sayısını değiştirmez.
Başarılı bir kaldırma, kaldırma sayacını bir kez artırır.

**İşlem (transaction) modu.** `TxState`, `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }` değerini izler.
Geçişler SQLite'ın klasik anlambilimiyle eşleşir:

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (yazma kilidini ayırır)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (münhasır kilidi alır)
Deferred    ──ilk yazma──────▶ Immediate
Immediate   ──şema değişikliği▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**Davranışı sabitleyen kataloglar.** `txn_state_api`,
`db_filename_api`, `db_readonly_api`,
`db_release_memory_per_conn_api`, `db_cacheflush_api`.

## L7 — genel API {#l7-public-api}

**Sorumluluk.** Bir uygulamanın gördüğü ince cephe. L6 hatalarını
kullanıcıya yönelik `DbError` hatalarına eşler, yetenek kapılarını
(`CmRead` / `CmWrite` / `CmAdmin`) tutar ve hazırla-adım-sonlandır
döngüsünün üzerinde ergonomik `execute` / `query_first_row` / `query_all`
kısayolları sağlar.

**Dosyalar.** `core/database/sqlite/native/l7_api/`.

| Dosya | Amaç |
|-------|------|
| `database.vr` | `Database` toplaması; `open_memory_db`, `open_readonly`, `open_readwrite`, `open_admin`, `open_path*`; üst düzey yüzey |
| `transaction.vr` | Doğrusal (affine) `SqliteTransaction` tanıtıcısı ve `TxKind`. Kapsamlı `Database.with_transaction` işlemi ve oturumu `database.vr` içinde yaşar. |
| `backup.vr` | Çevrimiçi yedekleme — doğrusal `BackupSession`, `backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`, `clear_commit_hook` ve `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }` üzerinde tiplenmiş `pragma_get` / `pragma_set`; şekillendirilmiş sarmalayıcılar `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | Artımlı BLOB G/Ç'si — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`, bellek içi ve dosya destekli kurucular ile yetenek daraltma |
| `hook_registry.vr` | Olay başına birden çok aboneyle bağımsız geri çağrı kayıt defteri |
| `capability.vr` | `ReadCap`, `WriteCap` ve `AdminCap` |
| `mod.vr` | Genel dışa aktarımlar |

`hook_handle_registry_new()` bağımsız bir kayıt defteri oluşturur. Her
kayıt o kayıt defterine kapsamlı bir tanıtıcı döndürür. `is_live` ve
`unregister`, her ikisi de aynı olay için aynı yuva numarasını vermiş olsa
bile başka bir kayıt defterinden gelen tanıtıcıları reddeder. Bir aboneyi
kaldırmak diğer tanıtıcıları geçerli bırakır. Onaylama geri çağrıları
kayıt sırasıyla çalışır ve herhangi bir veto birleşik kararı iptal eder.

`open_memory_readonly()`, `open_memory_readwrite()` ve `open_memory_admin()`
sırasıyla okuma, yazma ve yönetim erişimli tiplenmiş bağlantılar döndürür.
Dosya destekli eşdeğerleri `l7_api` içinde `open_typed_readonly(path)`,
`open_typed_readwrite(path)` ve `open_typed_admin(path)` işlevleridir.
Bir yönetici `demote_to_write()` veya `demote_to_read()` çağırabilir.
Bir yazıcı `demote_to_read()` çağırabilir. Her çağrı bağlantıyı tüketir
ve oturumunu daha dar modla korur. Paylaşılan bir `as_untyped()` ödünç
alması aynı modu `ensure_writable()` ve `ensure_admin()` işlevlerine açar.
Bir okuma bağlantısı bu korumalardan `NotWritable` ve `NotAdmin` döndürür.
Bir yazma bağlantısı yazma korumasından geçer ve yönetim korumasından
`NotAdmin` döndürür.

**Yukarı yönlü sınır.** `Database`, `PreparedStatement`, `SqliteTransaction`
(`core.database.sqlite` tarafından `Transaction` olarak yeniden dışa
aktarılır), `BackupSession`, `PragmaValue` ve `SqliteApiDbError`; sekiz kanca
protokolü (`CommitHook` / `RollbackHook` / `UpdateHook` / `PreUpdateHook` /
`AuthorizerHook` / `BusyHandler` / `ProgressHandler` / `TraceHook`)
`core.database.sqlite.native.ext.hooks` içinde yaşar.

`open_v2.target.parse_target(filename, uri_enabled)` kataloğu boş bir
adı geçici, tam `:memory:` adını ise bellek içi olarak sınıflandırır.
URI işleme etkinken küçük harfli `file:` öneki bir URI seçer. Döndürülen
hedef, kaçış dizileri ve sorgu parametreleri dahil özgün UTF-8 metnini
korur. `filename_api.filename.new_handle(path)` geleneksel yan (sidecar)
adlar oluşturur. `filename_api.engine` içindeki `sqlite3_filename_*`
erişimcileri, tanıtıcı kapsam dışına çıktıktan sonra da kullanılabilir
kalan sahip olunan metinler döndürür.
[SQLite URI dosya adları](https://www.sqlite.org/uri.html) · [Açılış hedefleri](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` üç SQLite erişim modunu tanır:
`SQLITE_OPEN_READONLY`, `SQLITE_OPEN_READWRITE` ve
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE`. Bu üç bitin diğer
birleşimleri `AmInvalid` döndürür. `open_v2.flags.is_valid` ayrıca
karşılıklı dışlayıcı mutex veya önbellek seçeneklerini de reddeder.
Bir `OpenResult.OrOpened`, `handle` ve `target` alanlarını açığa çıkarır.
Bir `OpenResult.OrFailed`, genişletilmiş `code` ve `reason` alanlarını
açığa çıkarır. `result_extended_code` başarıda sıfır, başarısızlıkta
sayısal genişletilmiş kodu döndürür. [SQLite açılış bayrakları](https://www.sqlite.org/c3ref/open.html)

`filename_api.engine.sqlite3_uri_boolean` ve `sqlite3_uri_int64`
erişimcileri eksik bir anahtar için çağıranın varsayılanını döndürür.
Tam sayı erişimcisi her iki `Int64` sınırına kadar işaretli ondalık
değerleri ve `0xffffffffffffffff` (−1) gibi onaltılık sözcükleri kabul
eder. Geçersiz ve taşan değerler varsayılanı döndürür. Boole erişimcisi
ASCII büyük/küçük harfinden bağımsız olarak `yes`, `true`, `on`, `no`,
`false` ve `off` değerlerini tanır. Metin bir rakamla başladığında katalog
SQLite 3.45.0 uyumluluk hedefini izler ve bir `Int32` içine sığan negatif
olmayan bir tam sayı önekinin düşük baytını sınar. Taşan bir sayısal
önek false verir. Örneğin, `22tail` true ve `256` false'tur. Bağımsız
`uri_param_decode_api.decoder` aynı dönüşümleri kullanır.
[SQLite URI parametre değerleri](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry`, şema adlarını
çağıran tarafından sağlanan opak dosya adreslerine eşler. Yinelenen kayıt
özgün adresi korur. Arama, bilinmeyen bir şema veya kayıtlı sıfır adresi
için `file_ptr()` değeri sıfır olan sahip olunan bir tanıtıcı döndürür.
Bir kaydı kaldırmak önceden döndürülen tanıtıcı değerlerini bozulmadan
bırakır. Alttaki dosya nesnesinin yaşam döngüsünü VFS denetler.
[Dosya nesnesi kayıt defteri](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

`schema_version_api.engine.VersionEngine` kataloğu şema çerezini
(cookie), kullanıcı sürümünü ve uygulama kimliğini işaretli 32 bitlik
üstbilgi sözcükleri olarak modeller. `bump_schema_version()` yazılabilir
bir şema değişikliğini `ddl_commits()` içinde sayar. Çerez 2147483647'den
−2147483648'e sarar. Salt okunur bir motor her üç sözcüğü de korur ve
her iki ayarlayıcıdan da `SoReadOnly` döndürür. Yazılabilir modda
`set_user_version` veya `set_application_id` işlevine geçirilen aralık
dışı bir tam sayı, SQLite'ın ondalık PRAGMA atamasıyla eşleşecek şekilde
sıfır saklar.
[SQLite veritabanı üstbilgisi](https://www.sqlite.org/fileformat2.html#the_database_header)

Bağımsız `bind_blob_v2.engine` ve `bind_text_v2.engine`, her bir tabanlı
parametre yuvasında kayıtlı belirtimi izler. Her iki motorda da
`bound_size(index)`, bağlı sıfır uzunluklu bir değer için `Some(0)` ve
boş veya aralık dışı bir yuva için `None` döndürür. Metin için `-1`
kayıtlı uzunluğu NUL sonlandırması ister. Yeniden bağlama o yuvayı
değiştirir ve `clear(index)` yalnızca o yuvayı temizler. Reddedilen bir
bağlama `rejection_count()` değerini artırır ve önceki bağlamayı korur.

Bağımsız `bind_zeroblob.engine`, her sıfırla doldurulmuş BLOB'un boyutunu
bir tabanlı parametre dizinine göre saklar. `bound_size(index)` boş bir
BLOB için `Some(0)` ve o parametreyi temizledikten sonra `None` döndürür.
Negatif işaretli 32 bitlik bir boyut boş bir BLOB bağlar. 64 bitlik bir
boyutla `bind_with_budget`, bağlamayı değiştirmeden önce bağlantının
geçerli uzunluk sınırını denetler. Aşırı büyük bir istek `SQLITE_TOOBIG`
döndürür ve önceki değeri korur.

`core.database.sqlite.native.unlock_notify` içindeki bağımsız kuyruk,
hangi bağlantıların hangi engelleyiciyi beklediğini izler.
`UnlockNotifyEngine.sqlite3_unlock_notify` ile bir istek kaydedin.
Başarıda sıfır, istek bir bekleme döngüsü oluşturacaksa altı
(`SQLITE_LOCKED`) döndürür. `cancel_request(blocked)` geçirmek o
bağlantının kaydını kaldırır. `blocker_released` o engelleyici için tüm
kayıtları kaldırır ve sayılarını döndürür. Diğer engelleyiciler için
kayıtlar kuyrukta kalır.

macOS'te yerel kod, bir tam sayı değeri üzerinde alt tür ve bağlama
bayraklarını ayarladıktan sonra hatalı bir `sqlite3_value_int64`
döndürebilir. Bağımsız bir `DbHandle` üzerinde şema adı, dosya adı ve
salt okunurluk sorgularından oluşan bir dizi de yerel programı
sonlandırabilir. Yorumlayıcı tam sayı yükünü döndürür ve bu şema
sorgularını tamamlar.

`core.database.sqlite.native.changes.counter` içindeki bağımsız bağlantı
sayacı, tamamlanan yazmaları `record_statement(direct_rows)` ile kaydeder.
Toplama tetikleyici ve yabancı anahtar yazmalarını dahil etmek için
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)` kullanın.
Bir okuma son tamamlanan deyim sayısını bozulmadan bırakır. Sıfır satırı
etkileyen sonraki bir güncelleme onu sıfıra ayarlar. İşaretli 32 bitlik
aralığın üzerindeki sayımlar için kardeş `engine` modülünden
`sqlite3_changes64` ve `sqlite3_total_changes64` işlevlerini kullanın.
`snapshot_of` deyim sayısını, toplamı ve son eklenen satır kimliğini
birlikte yakalar. [SQLite deyim sayıları](https://www.sqlite.org/c3ref/changes.html)
ve [bağlantı toplamları](https://www.sqlite.org/c3ref/total_changes.html).

`core.database.sqlite.native.status` içindeki bağımsız toplayıcılar
çağıranlarından olayları ve ölçümleri kabul eder. `ProcessStatus.note_allocation`
istenen boyutu ve ayırıcı tarafından ücretlendirilen boyutu alır. Bu
ayırmayı serbest bırakmak hem kullanımdaki baytları hem de bekleyen
sayıyı azaltır. Bir süreç sayacını okumak ve sıfırlamak eski zirveyi
döndürür ve bir sonraki aralığı geçerli değerden başlatır. Ayırma isteği
ve ayrıştırıcı derinliği zirveleri bir sonraki aralıklarını sıfırdan
başlatır. [SQLite süreç sayaçları](https://www.sqlite.org/c3ref/c_status_malloc_count.html).

`core.database.sqlite.native.free_api` içindeki ayırma modeli opak
tanıtıcılar döndürür. `FreeEngine.sqlite3_msize` bir tanıtıcının istenen
boyutunu okur. `FreeEngine.snapshot()` sırasıyla bekleyen baytları,
başarılı ayırmaları, serbest bırakmaları ve yeniden boyutlandırmaları
döndürür. Yapılandırılan sert sınırı aşan bir yeniden boyutlandırma,
özgün tanıtıcıyı ve muhasebesini korur.

`core.database.sqlite.native.db_release_memory_api` içindeki bağlantı
başına model hem dolu lookaside yuvalarını hem de serbest bırakılabilir
sayfa önbelleği baytlarını sayar. `DbReleaseEngine.sqlite3_db_release_memory()`
her ikisini de boşaltır. Kümülatif bayt sayısını `released_bytes()` ile
okuyun. İkinci bir boşaltma, daha fazla bellek kullanılabilir olana kadar
sayıyı değiştirmeden bırakır.

`cksm_file` doğrulama modeli bir sayfa denetiminin sonucunu kaydeder.
`CksmEngine.verification_status()` en son durumu ödünç alır. Sonucu
denetlemek için bunu `status.is_ok` veya `status.corrupt_count` ile
kullanın. Bozuk sayfalar içeren bir rapor `SQLITE_CORRUPT` (11) döndürür
ve o sayfaları kaydeder.

Bağımsız `deserialize` motoru boş bir görüntüyü veya pozitif olmayan bir
sayfa boyutunu reddeder. Pozitif sayfa boyutuna sahip boş olmayan bir
görüntüde salt okunurluk bayrağı yeniden boyutlandırılabilirlik bayrağına
göre önceliklidir.

`core.database.sqlite.native.soft_heap` içindeki yığın (heap) ilkesi
bekleyen baytları bir kez izler. Yumuşak bir eşik bir geri kazanım geri
çağrısını tetikler. Geri çağrı hiçbir şey serbest bırakmasa bile ayırma
hala başarılı olabilir. Sert bir eşik, geri kazanım sonrasında kendisini
aşacak bir ayırmayı reddeder. Ret durumunda bekleyen kullanım gerçekte
geri kazanılan bayt sayısı kadar düşer.

`memory_stats.engine` içinde `sqlite3_memory_highwater(&mut counter, true)`
önceki zirveyi döndürür ve geçerli kullanıma sıfırlar. Her iki yığın
sınırı ayarlayıcısına geçirilen negatif bir argüman geçerli sınırı okur.
[SQLite yığın sınırları](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
ve [ayırıcı istatistikleri](https://www.sqlite.org/c3ref/memory_highwater.html).

`core.database.sqlite.native.release_memory_global`, çağıran tarafından
sağlanan bir bayt bütçesini izler. `engine.new_engine()` ile bir
`ReleaseEngine` oluşturun ve kullanılabilir baytlarını `set_reclaimable`
ile ayarlayın. Negatif bir bütçe sıfır olur. `request.from_int` bir istek
oluşturur ve pozitif olmayan değerleri sıfır olarak ele alır.
`sqlite3_release_memory(&request)` istenen ve kullanılabilir bayt
sayılarının küçüğünü döndürür ve o miktarı bütçeden düşer.
`released_bytes()` kümülatif olarak serbest bırakılan baytları bildirir.
`call_count()` sıfır bayt serbest bırakan istekleri de içerir.

50 bayt kullanılabilirken sıfırlık bir istek sıfır bayt serbest bırakır.
Sonraki 20 baytlık bir istek 20 bayt serbest bırakır ve 30 bayt kullanılabilir
bırakır.

`DbStatus.read` bir ikili döndürür. Lookaside ayırma isabetleri ve iki
ıskalama nedeni ikinci bileşeninde görünür. Sayfalayıcı önbellek
isabetleri, ıskalamaları ve yazmaları birinci bileşeninde görünür.
`read_and_reset` seçilen olay sayacını temizler ve önceki değerini
döndürür. Bir bellek okuması canlı bayt sayısını bildirmeye devam eder.
`StmtStatus` içindeki sekiz olay seçicisi için her iki yöntem de tek
bir sayı döndürür. Sıralama sayacını sıfırlamak çalıştırma sayacını
bozulmadan bırakır. [SQLite bağlantı sayaçları](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
ve [hazırlanmış deyim sayaçları](https://www.sqlite.org/c3ref/stmt_status.html).

`core.database.sqlite.native.session.recorder` içindeki bellek içi
kaydedici `take_changeset()` çağrısından bir `ChangeSet` döndürür ve taze
bir küme başlatır. `entries()` kaydedilen olayları sırayla ödünç alır.
Her `Change` işlemini, tablo adını, birincil anahtarını ve eski ile yeni
sütun değerlerini açığa çıkarır. `iter()` bağımsız olarak sahip olunan
bir olay listesi döndürür.

Bir değişiklik kümesini (changeset) işlemek için `session.apply.apply`
işlevine değiştirilebilir bir çakışma çözümleyicisi geçirin. Depolama
geri çağrıları ve çözümleyici her olayı kayıt sırasıyla ödünç alır.
Durumlu bir çözümleyici tablo adını veya sahip olunan bir anlık görüntüyü
saklayabilir ve değişiklik kümesi kapsam dışına çıktıktan sonra onu
inceleyebilir. Rapor uygulanan, atlanan ve değiştirilen olayları sayar.
Her karar, atlama dahil o olayın başına ne geldiğini kaydeder. Bir iptal
bir sonraki olaydan önce durur.

Çoğaltma üreticisi her kayıtlı kopya (replica) için ayrı bir giden kutusu
tutar. Kuyruktaki bir konumu onaylamak o giden kutusundan öneki kaldırır.
Gelecekteki bir konum reddedilir. Bir kopyayı boşaltmak diğerlerini kendi
tüketicileri için erişilebilir bırakır. Tüketici, sağlanan sayfa
uygulayıcısı başarılı olduktan sonra konumu ve dönemi (epoch) kaydeder;
böylece başarısız olan bir yazma yeniden denenebilir. Kardeş çoğaltma
modülleri `ReplicationRole` yükseltme geçişlerini (`Primary ↔ Standby`,
`Replica → Primary`, `Standby → Primary | Replica`, `Witness` kilitli
olarak), el sıkışma doğrulamasını (`protocol.validate_hello`) ve
çerçeve/zaman gecikmesi önem derecesi izlemesini (`lag.LagTracker`)
tanımlar.

Oturumun `patch.from_changeset` işlevi güncellenen sütunları yama
hücrelerine yansıtır. `None` içeren bir hücre saklanan değeri korur.
`Some(Register.RNull)` içeren bir hücre SQL NULL yazar.
`session.combinator` içinde `invert`, olay sırasını tersine döndürür ve
eski ile yeni satır değerlerini takas eder; `concat`, `strip_table` ve
`filter` ise değişiklik kümelerini bellekte birleştirir, budar ve yükleme
göre filtreler.

Kullanıcı tanımlı SQL işlevleri ve yüklenebilir cog uzantıları
`core.database.sqlite.native.ext` altında yer alır: `fn_flags`,
`flags_default`, `flags_pure` (belirlenimci + zararsız) ve `flags_random`
(yalnızca doğrudan) sağlar; `scalar`, `ScalarFn` ve `ClosureScalar`'ı
tanımlar; `aggregate`, ilişkili `type State` ile `AggregateFn`'i
(`CountAll`, `SumInt`, `MaxInt`, `Concat`) tanımlar; `window`, çerçeveye
duyarlı `WindowFn`'i (`RowNumber` ve `step_forward` ile `step_back`
destekleyen kayan `WSum`) tanımlar; `loadable.LoadGate` ise Verum-cog
uzantı giriş noktalarını açık bir etkinleştirme (opt-in) anahtarının
arkasında denetler.

Yerleşik SQL işlevleri L4/L5 ile yan yana `core.database.sqlite.native.builtins`
altında yer alır: `registry` tek hat-kodu (wire-code) yetkilisidir
(`ScalarKind`, `kind_code`/`kind_from_code`, `kind_from_name`, `Arity`,
`AggregateKind`) ve `dispatch.eval_scalar`, VDBE `ScalarFn` işlem kodlarını
nitelenmiş çağrılar aracılığıyla `aggregate_fns`, `window_fns` ve
`json_fns`/`json_path` yanında `string_fns`, `numeric_fns`, `math_fns`,
`meta_fns` ve `datetime_fns` içine yönlendirir. Derleme zamanı özellik
anahtarları ve sürüm üstverisi `distribution/{version, features, manifest}`
altında yer alır (`ENABLE_LOAD_EXTENSION` varsayılan olarak devre dışıdır);
yerleşik sanal tablolar (`vtabs/{protocol, index_info, registry,
generate_series, csv, dbstat, json_each, pragma_table, rtree}`) ise
`Register` üzerinde eşzamanlı imleç protokolünü uygular.

Uygulamalar ayrıca `core.database.sqlite.native.observability.registry`
içinden bir `MetricRegistry` içine ölçümler kaydedebilir (`metric` içindeki
`MetricObsCounter`, `MetricObsGauge` ve gecikme kovalı `MetricObsHistogram`
kullanılarak). Kardeş `exporter` modülü `prometheus()` (Prometheus metin
sunum biçimi), `json_lines()` (metrik başına bir JSON nesnesi; tırnaklar,
ters eğik çizgiler, denetim karakterleri ve Unicode korunarak) ve
`otlp()` / `otlp_export` (yapılandırılmış `OtlpDataPoint` kayıtları)
işlevlerini sağlar. Aralık (span) korelasyonu için `observability.span`,
`TraceCtx`, `TracingSpan` ve `BufferingSink` sunar.

### Tetikleyiciler, çevrimiçi yedekleme ve belirlenimci benzetim {#triggers-backup-dst}

Üç ek alt sistem, çekirdek L0–L7 yığınının yanında çalışma zamanı yaşam
döngüsü ilkelerini modeller:

- **Tetikleyiciler (`core.database.sqlite.native.triggers`)** — `spec`,
  `has_old_row` / `has_new_row` yüklemlerinin yanında `TriggerTiming`
  (`BEFORE` / `AFTER` / `INSTEAD OF`) ve `TriggerEvent` (`INSERT`, `DELETE`,
  `UPDATE`, `UPDATE OF col…`) yapılarını modeller; `store.TriggerStore`
  tetikleyicileri tablo başına büyük/küçük harf duyarsız olarak dizinler ve
  kaldırır; `fire` ise `RowBinding` OLD/NEW arama kurallarını,
  `RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` çakışma semantiğini ve özyineleme
  derinliği sınırlarını (`check_fire`) uygular.
- **Çevrimiçi yedekleme (`core.database.sqlite.native.backup`)** —
  `state.BackupEngineHandle`, eşzamanlı yazmalar halihazırda kopyalanmış
  sayfaları kirlettiğinde `record_reread()` geri almasıyla
  `BpInitialised → BpStreaming → BpDone | BpFailed` sayfa kopyalama
  geçişlerini izler; `policy`, `UnlimitedThrottle`, `BoundedPagesThrottle` ve
  `AdaptiveThrottle` hız denetimi stratejilerini sunar;
  `progress.ProgressTracker` ise aktarım hızı/tahmini kalan süre (ETA) anlık
  görüntüleri ile tek satırlık `render` özetleri üretir.
- **Belirlenimci benzetim (`core.database.sqlite.native.dst`)** —
  `seed.DstSeed` (SplitMix64 ile tohumlanmış xoshiro256**), `op.DbOp` /
  `DstOpStream`, `fault.FaultSchedule` (`FaultPowerLoss` önceliğiyle ikili
  aranan hata noktaları), `generator.DstGenerator`, kalıcılık/atomiklik kahini
  `oracle.Oracle` (`oracle_replay`), `harness.DstHarness` (kalıcılık kesiti
  hesaplaması ve çökme kesilmesi) ve `bridge.drive` (`op_to_sql` ve
  depolamadan bağımsız yeniden oynatma sürücüsü). Sayfalayıcı düzeyinde VFS
  hata enjeksiyonu ve dosya destekli güç döngüsü (power-cycling) tamamlanana
  kadar `dst.bridge`, tam disk üzeri çökme kurtarma doğrulaması yerine
  yürütme-yeniden oynatma kipinde çalışır.

### Görünümler, istatistikler, bütünlük, vakum ve diferansiyel kahin {#maintenance-and-differential-subsystems}

Beş ek saf Verum alt sistemi şema görünümlerini, sorgu planlayıcısı
istatistiklerini, veritabanı bakımını ve motorlar arası testleri destekler:

- **Görünümler (`core.database.sqlite.native.views`)** — `spec.ViewDef`,
  görünüm SQL'ini, geçici/şema kapsamını ve isteğe bağlı sütun takma adı
  aritesini kaydeder; `store.ViewStore`, yineleme reddi (`VseDuplicateName`)
  veya `IF NOT EXISTS` eşgüçlülüğü (idempotency), arama, ad listeleme ve
  kaldırma semantiğiyle bağlantı başına kayıt sağlar.
- **Planlayıcı istatistikleri (`core.database.sqlite.native.statistics`)** —
  `stat1`, `sqlite_stat1` önek-yinelenme tablolarını (`Stat1Row.distinct_keys`,
  `is_unique_prefix`, `Stat1Table` araması) modeller; `histogram`,
  `sqlite_stat4` kümülatif örnek histogramlarını (`Stat4Histogram.estimate_eq`/
  `estimate_lt`/`estimate_range`) uygular; `analyze.AnalyzeEngine`, tablo
  başına `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone`
  durum makinesini yürütür; `selectivity` ise `PredicateShape` yüklemlerini
  `combine_and`/`combine_or` ile `[0.0, 1.0]` aralığına sıkıştırılmış oranlara
  dönüştürür.
- **Bütünlük denetimi (`core.database.sqlite.native.integrity`)** — `error`,
  beş `ErrorClass` kovasında (`EcStructural`, `EcBtree`, `EcRecord`,
  `EcForeignKey`, `EcIndex`) gruplanmış 15 varyantlı bir `IntegrityError`
  sınıflandırması tanımlar; `mode`, hataları `CheckMode` başına filtreler
  (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`);
  `report.IntegrityReport`, ziyaret edilen sayfaları, satırları, geçen süreyi
  ve sınıf başına sayımları tutar; `engine.IntegrityEngine` ise `CmIntegrity`
  için tam altı aşamalı diziyi veya `CmQuick` ile `CmCellSize` için
  kısaltılmış sayfa/B-ağacı geçişini çalıştırır.
- **Vakum ve boş liste kırpması (`core.database.sqlite.native.vacuum`)** —
  `mode`, `AutoVacuumMode` (`NONE`, `FULL`, `INCREMENTAL`) değerlerini ve
  `VacuumOp` eylemleri boyunca `mode_permits` yetkilendirmesini kodlar;
  `incremental.IncrementalSession`, boş liste sayfalarını SQLite LIFO
  sırasıyla sınırlı bir kotaya kadar boşaltır; `relocator.Relocator`, üst
  işaretçi yeniden yazımı için eşgüçlü `(src → dst)` sayfa eşlemelerini ve
  bırakılan sayfa kayıtlarını tutar; `engine.Engine` ise tam VACUUM işlemini
  `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone`
  üzerinden yürütür.
- **Diferansiyel kahin (`core.database.sqlite.native.differential`)** — `case`
  ve `result`, `DifferentialCase` kurulum eylemlerini, `CaseMode` katılık
  kiplerini ve `RunResult` satır/yan etki anlık görüntülerini tanımlar;
  `compare`, Loom ve referans C-SQLite gözlemlerini `CmExactRows`,
  `CmRowsetEquivalent`, `CmErrorClass` ve `CmSideEffect` boyunca eşleştirir;
  `oracle.DifferentialOracle` ise `CaseReport` sonuçlarını kaydeder,
  `first_mismatch()` izini sürer ve tek satırlık CI özetleri biçimlendirir.

### Yetkilendirme, bağlama, dışa aktarma, sınırlar, SQL oluşturma ve işlemler {#operational-and-wire-subsystems}

On operasyonel alt sistem; deyim bağlama, derleme zamanı yetkilendirme,
URI ve kodlama ayrıştırma, tarih/saat aritmetiği, EXPLAIN oluşturma, kaynak
kotaları, SQL genişletme/normalleştirme, döküm/geri yükleme ve şema başına
işlemleri yürütür:

- **Yetkilendirici (`core.database.sqlite.native.auth`)** — `action`, 21
  `AuthAction` varyantının tamamını biçimlendirir ve sınıflandırır
  (`is_dml`/`is_ddl`/`is_meta`/`is_read`); `decision`, SQLite'ın
  `Deny > Ignore > Allow` önceliğini zorunlu kılar; `dispatch` ise yerleşik
  `AllowAll` ve `AuthReadOnly` kancalarıyla `Authorizer` bileşenini sunar.
- **Parametre bağlama (`core.database.sqlite.native.bind`)** — `error`, beş
  `BindError` varyantını SQLite durum kodlarına (`25`/`21`/`18`/`5`) eşler;
  `param`, tembel `TpZeroBlob(n)` dahil `TypedParam` türünü modeller;
  `index.ParamIndex`, adsız (`?`), numaralı (`?N`) ve adlandırılmış
  (`:x`/`$x`/`@x`) yuvaları tekilleştirir; `bindset.BindSet` ise 1 tabanlı
  sınırları, meşgul deyim korumalarını, yük (payload) limitlerini ve
  SQLite'ın `reset` ile `clear` semantiğini uygular.
- **Döküm ve geri yükleme (`core.database.sqlite.native.export`)** — `value`,
  SQL değişmezlerini (literal) oluşturur ve `from_sql_value` üzerinden L6
  `SqlValue` değerlerini yükseltir; `schema_dump`, dahili `sqlite_*`
  tablolarını varsayılan olarak filtreleyerek bağımlılık sıralı DDL
  (`TABLE → INDEX → VIEW → TRIGGER`) yayar; `data_dump`, `DfInsert`,
  RFC-4180 `DfCsv` ve kaçışlanmış `DfJsonl` biçimlerini üretir;
  `restore.RestoreEngine` ise katı veya esnek yeniden oynatma için deyimleri
  tırnaklar ve yorumlar boyunca böler.
- **URI dosya adları ve metin kodlaması (`uri`, `text_encoding`)** —
  `uri/{decode, params, parser}`, `file:` URI'larını yüzde-kod çözümüyle
  ayrıştırır ve tanınan anahtarları (`vfs`, `mode`, `cache`, `psow`, `nolock`,
  `immutable`) `UriParams` içine birleştirir;
  `text_encoding/{kind, bom, detect_encoding}`, UTF-8/UTF-16LE/UTF-16BE
  BOM'larını algılar ve BOM'suz boş bayt (null-byte) buluşsallarına geri döner.
- **Tarih/saat, EXPLAIN, kotalar, SQL oluşturma ve işlemler (`datetime`,
  `explain`, `limits`, `sql_render`, `txn`)** — `datetime`, milisaniye
  hassasiyetli `DatetimeInstant`, Jülyen günü dönüşümleri, saat dilimi
  farklı ISO-8601 ayrıştırma, 14 değiştirici ve `strftime` sağlar; `explain`,
  VDBE işlem kodu tablolarını ve girintili sorgu planı ağaçlarını
  biçimlendirir; `limits.LimitTracker`, bir `BreachJournal` ile birlikte
  `Permissive`/`SoftWarn`/`Strict` politikaları altında yedi `LimitDimension`
  üst sınırını zorunlu kılar; `sql_render`, değişmez oluşturma, yer tutucu
  genişletme ve plan önbelleği normalleştirmesini uygular; `txn.TxnEngine`
  ise şema başına `TxNone`/`TxRead`/`TxWrite` durumlarını ve üst düzey
  `autocommit` durumunu izler.

### Eşzamanlılık, kilitleme, günlükleme, profilleme, gölge tablolar ve durum {#concurrency-logging-and-introspection-subsystems}

Dokuz ek çalışma zamanı alt sistemi satır erişimini, günlük/kilit
protokollerini, eşzamanlılık ilkellerini, gölge kataloglarını ve telemetriyi
modeller:

- **Sütun erişimi, SQL bütünlüğü ve günlükleme (`column`, `complete`, `log`)** —
  `column/{spec, value, coerce, row}`, `ColumnSpecList` yapısını, SQLite'ın beş
  depolama sınıfını, en iyi çaba (best-effort) `to_int64`/`to_double`/`to_text`/`to_blob`
  tür zorlamalarını ve `ResultRow` yapısını modeller;
  `complete/{state, scanner, engine}`, tırnaklar, yorumlar ve
  `CREATE TRIGGER ... BEGIN ... END;` iç içe geçmeleri boyunca
  `sqlite3_complete_bytes` işlevini uygular; `log/{level, record, sink, engine}`
  ise `sqlite3_log` bildirimlerini, uyarılarını ve hatalarını eşik filtreli
  sınırlı halka tamponları üzerinden yönlendirir.
- **Günlük kipleri ve bayt aralığı kilit dosyası protokolü (`journal_mode`, `lockfile`)** —
  `journal_mode/{mode, semantics, transition}`, SQLite'ın altı günlük kipinin
  tamamını (`delete`, `truncate`, `persist`, `memory`, `wal`, `off`)
  sınıflandırır ve WAL giriş/çıkışı için münhasır kilitli `TransitionPlan`
  adımlarını türetir; `lockfile/{region, state, transition}`, SQLite'ın 1 GiB
  bayt aralığı kilit ofsetlerini (`PENDING_BYTE`, `RESERVED_BYTE`,
  `SHARED_FIRST`), beş durumlu kilit düzeyi kafesini ve geçerli VFS bayt
  aralığı geçiş planlarını tanımlar.
- **Eşzamanlılık denetimi (`core.database.sqlite.native.concurrency`)** — `busy`,
  `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`) politikasını
  uygular; `deadlock.WaitForGraph`, DST çalıştırmaları için bekleme döngülerini
  yinelemeli olarak algılar; `pool.DbConnectionPool`, ABA sıra sayaçlarıyla
  LIFO kiralamalarını yönetir; `snapshot.SnapshotTable`, WAL filigranlarını
  (watermark) ve şema çerezi (schema-cookie) uyumluluğunu izler;
  `thread_safety` ise bağlantıları `SingleThread`, `MultiThread` veya
  `Serialized` olarak etiketler.
- **Profilleyici, gölge katalogları ve durum sayaçları (`profiler`,
  `shadow_tables`, `status`)** — `profiler/{nodestat, opstat, session, report}`,
  `EXPLAIN ANALYZE` raporları için plan düğümü başına ve işlem kodu başına
  gecikmeyi kaydeder; `shadow_tables/{autoindex, master, sequence, temp}`,
  `sqlite_master`, `sqlite_temp_master`, `sqlite_sequence` ve
  `sqlite_autoindex_<table>_<n>` üretimini yansıtır;
  `status/{kind, counter, database, process, stmt}` ise SQLite'ın süreç,
  bağlantı başına ve deyim başına yüksek eşik (high-water) durum API'lerini
  uygular.

### Yapılandırma, uzamsal dizinleme, artımlı G/Ç, kurtarma ve WAL dizini {#spatial-blob-recovery-and-config-subsystems}

Dokuz ek alt sistem içgözlem sanal tablolarını, uzamsal dizinlemeyi,
yapılandırma kapılarını, artımlı BLOB G/Ç'sini, uzantı yüklemeyi, toplu
kurtarmayı ve paylaşımlı bellekli WAL dizini kayıt tutmasını modeller:

- **Şema içgözlemi ve sanal tablo yardımcıları (`dbstat`, `vtab_helpers`)** —
  `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}`,
  sayfa başına doluluk oranları ile ek yükü (`DbStatTable`), `pragma_table_info`,
  `pragma_index_list`/`pragma_index_info`, `pragma_foreign_key_list` bileşik
  yabancı anahtar (FK) gruplarını ve satır sayısı tahminli akışlı
  `generate_series` imleçlerini modeller;
  `vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` ise
  `DistinctHint`, `sqlite3_vtab_in_first`/`_in_next` yineleyicileri,
  `NoChangeSignal`, `OnConflictAction` ile kesin/değişken argümanlı skaler
  `OverloadRegistry` bildirimlerini sağlar.
- **Bağımsız R-ağacı geometrisi ve motor yapılandırması (`rtree`, `config`)** —
  `rtree/{bbox, node, split, tree, query}`, N-boyutlu `BoundingBox` yüklemlerini,
  yaprak/iç `RNode` kapsayan MBB'lerini, Guttman `quadratic_split` bölmesini,
  bellek içi `RTree` ekleme/arama/silme işlemlerini ve
  `QmIntersect`/`QmCovers`/`QmContainedIn` aralık sorgularını sağlar;
  `config/{global_op, db_op, value, engine}` ise `SQLITE_CONFIG_*` ve
  `SQLITE_DBCONFIG_*` işlem kodlarını, türlendirilmiş `ConfigValue`
  zorlamalarını ve `ConfigEngine` ön-ilklendirme/çalışma/kapanma aşama
  kapılarını kodlar.
- **Artımlı BLOB'lar ve uzantı yükleme (`incrblob`, `load_extension`)** —
  `incrblob/{flags, error, handle, engine}`, `ro`/`rw` tutamaçlarını,
  `(offset, length)` sınır denetimlerini, `reopen` işlemini ve SQLite hata
  eşlemesini yönetir; `load_extension/{entry_point, policy, request, engine}`
  ise varsayılan `sqlite3_<stem>_init` sembollerini türetir, C düzeyi ile
  SQL düzeyi `LoadExtPolicy` anahtarlarını ayırır, `AutoExtensionRegistry`
  kaydını izler ve istekleri `LoadEngine` üzerinden denetler.
- **RBU, veritabanı kurtarma ve WAL dizini durumu (`rbu`, `recover`, `wal_index`)** —
  `rbu/{stage, progress, outcome, handle}`, Sürdürülebilir Toplu Güncelleme
  (Resumable Bulk Update) aşamalarını (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`)
  ve monotonik `BpProgress` sayaçlarını izler;
  `recover/{config, stats, outcome, handle}`, `SQLITE_RECOVER_*` seçeneklerini,
  `RecoveryStats` yapısını ve URI/SQL geri çağırım kurtarma tutamaçlarını
  modeller; `wal_index/{header, hash, reader, state}` ise 48 baytlık çift
  kopyalı `WalIndexHeader` serileştirmesini, 8192 yuvalı `HashGroup`
  sayfadan-çerçeveye tablolarını, beş yuvalı `ReaderMarks` denetim noktası
  alt eşik işaretlerini ve çok gruplu `WalIndexState` ters aramasını uygular.

### C-API yaşam döngüsü, hata/sonuç katalogları, pencere çerçeveleri ve fuzzing {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

On bir ek alt sistem SQLite C-API yaşam döngüsü kurallarını, tel biçimi
kataloglarını, pencere çerçevesi anlambilimini ve fuzzing koşumlarını sabitler:

- **Hatalar, satır değişiklikleri ve meşgul/kapatma yaşam döngüsü (`errors`,
  `changes`, `busy_timeout`, `close_api`)** — `errors/{code, message, engine}`,
  birincil ve 32-bit genişletilmiş SQLite hata kodlarını, ayrıştırma bayt
  ofsetlerini, sistem errno değerini ve `sqlite3_err*` yardımcılarını modeller;
  `changes/{counter, engine, snapshot}`, doğrudan/yardımcı satır mutasyonlarını,
  32/64-bit değişiklik sayılarını ve `ChangeSnapshot` farklarını izler;
  `busy_timeout/{handler, timeout, engine}`, SQLite'ın artan yeniden deneme
  takvimini ve tek yuvalı meşgul işleyici değişimini uygular;
  `close_api/{mode, state, engine}` ise `sqlite3_close` (`SQLITE_BUSY`) ile
  `sqlite3_close_v2` zombi boşaltmasının `CsClosed` durumuna geçişini modeller.
- **Bellek içi görüntüler ve heap istatistikleri (`deserialize`,
  `memory_stats`)** — `deserialize/{flags, image, engine}`,
  `SQLITE_DESERIALIZE_*` bit kümelerini, 1 tabanlı `DbImage` sayfalamasını,
  sıfır dolgulu `SerializeEngine` yapısını ve salt-okunur öncelikli
  `DeserializeEngine` sıralamasını yönetir;
  `memory_stats/{counter, engine, release}` ise yumuşak/sert heap sınırlarını,
  `sqlite3_memory_highwater` sıfırlama anlambilimini ve `RelaxationAttempt`
  serbest bırakma kotalarını sunar.
- **VDBE işlem kodu/sonuç katalogları ve pencere çerçeveleri
  (`opcode_catalog`, `result_codes`, `window_frame_api`)** —
  `opcode_catalog/{metadata, operand_shape, effects, error_codes}`, tel
  kodlarını, yuva yerleşimlerini, saflık/DML/yukarı taşıma etkilerini ve
  `OpcodeDbError` eşlemelerini dondurur;
  `result_codes/{changeset, checkpoint, function, vtab}`, C-API çakışma,
  denetim noktası, işlev bayrağı ve sanal tablo kısıt sabitlerini toplar;
  `window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}` ise
  `ROWS`/`RANGE`/`GROUPS` çerçevelerini, sınırlarını ve `EXCLUDE` tümcelerini
  doğrular.
- **Fuzzing koşumu ve kurallı test vektörleri (`fuzz`, `test_vectors`)** —
  `fuzz/{mutation, corpus, crash, grammar, format, wal}`, yaşlanan bir `Corpus`
  ve imza tekilleştiren bir `CrashBucket` yanında `DstSeed` üzerinde belirlenimci
  SQL dilbilgisi, dosya biçimi baytı ve WAL çerçevesi değiştiricileri sağlar;
  `test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` ise
  varint'ler, kayıtlar, WAL sağlama toplamları ve B-ağacı hücreleri genelinde
  kurallı tel biçimi test vektörleri sunar.

### C-API yedekleme, oturum akışı, uzantılar, CTE'ler ve VFS denetimi {#capi-session-extensions-and-vfs-control-subsystems}

On iki ek C-API alt sistemi artımlı bakımı, türlendirilmiş işaretçi
bağlamayı, değişiklik kümesi yinelemesini, kullanıcı işlevi/harmanlama
kaydını, CTE'leri, geri çağırım yürütmesini ve VFS dosya denetimini
modeller:

- **Bakım ve WAL denetim noktası C-API'leri (`autovacuum_pages_api`,
  `backup_api`, `checkpoint_api`)** — `autovacuum_pages_api/{request, decision, engine}`,
  boş sayfa oranlarını hesaplar ve geri kazanım politikalarını çağırır;
  `backup_api/{handle, outcome, request}`, `sqlite3_backup_step` sayfa
  bütçelerini, ilerleme yüzdelerini ve yeniden denenebilir/uç
  `BackupOutcome` değerlerini modeller;
  `checkpoint_api/{autoconfig, progress, request}` ise
  `sqlite3_wal_autocheckpoint` eşiklerini ve kalan WAL geriye doldurma
  (backfill) çerçevelerini izler.
- **Türlendirilmiş işaretçi bağlama ve oturum akışı (`bind_pointer`,
  `changegroup`, `changeset_iter`)** — `bind_pointer/{tag, handle, engine}`,
  1 tabanlı etiket kapılı `sqlite3_bind_pointer` / `sqlite3_value_pointer`
  yalıtımını zorunlu kılar; `changegroup/{group, ingest, outcome}`, şema
  bağlı değişiklik kümesi birleştirme girdilerini ve sonuçlarını izler;
  `changeset_iter/{op, iter_state, apply}` ise `INSERT`/`UPDATE`/`DELETE`
  sütun tablolarını, `SQLITE_ROW`/`SQLITE_DONE` yineleyici durumlarını,
  `FilterVerdict` ve `ApplyFlags` yapılarını modeller.
- **Kullanıcı işlevleri, harmanlamalar ve yürütme bağlamı (`context_api`,
  `create_collation`, `create_function`)** — `context_api/{auxdata, result, context}`,
  argüman başına `AuxRegistry` yuvalarını, `FnResult` değerlerini ve tek
  seferlik `sqlite3_aggregate_context` boyutlandırmasını yönetir;
  `create_collation/{spec, needed, outcome}`, kodlamayı ve
  `sqlite3_collation_needed` kancalarını doğrular;
  `create_function/{kind, spec, outcome}` ise skaler/toplama/pencere geri
  çağırımlarını sınıflandırır ve `n_arg` sınırlarını (`-1..=127`) denetler.
- **CTE'ler, `sqlite3_exec` ve VFS dosya denetimi (`cte_api`, `exec`,
  `file_control`)** — `cte_api/{materialization, definition, clause}`,
  `MATERIALIZED` / `NOT MATERIALIZED` ipuçlarını, açık sütun aritesini ve
  yinelenen CTE algılamasını izler; `exec/{callback, row, engine}`,
  `CallbackDecision`, türlendirilmiş `ExecRow` sütunlarını ve `ExecOutcome`
  yapısını modeller; `file_control/{opcode, request, result}` ise
  `SQLITE_FCNTL_*` kodlarını, yazılabilirliği ve `SQLITE_NOTFOUND` VFS
  zinciri basamaklamasını eşler.

### C-API yaşam döngüsü, FTS5, sorgu planlama, aritmetik ve bütünlük alt sistemleri {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

On yedi ek saf Verum alt sistemi; C-API dosya adları ve yaşam döngüsünü,
boş liste ve sıcak günlük depolama denetimlerini, FTS5 uzantı/sıralama
yüzeylerini, SQL planlayıcı/dizin/DDL modellerini ve denetimli tam sayı
taşması ile bütünlük taramasını kapsar:

- **Dosya adı, deyim/ayırıcı yaşam döngüsü ve çalışma zamanı ilklendirmesi
  (`filename_api`, `finalize`, `free_api`, `get_table_api`, `initialize`)** —
  `filename_api/{filename, uri, engine}`, `-journal`/`-wal`/`-mj` yan
  (sidecar) dosyalarını türetir ve
  `sqlite3_uri_{parameter,boolean,int64,key}` erişimcilerini uygular;
  `finalize/{action, outcome}`, `finalize`/`reset`/`clear_bindings`
  işlemlerini ve kalıcı son adım hata daraltmasını modeller;
  `free_api/{ptr, engine}`, OOM tutamaç korumasıyla birlikte
  `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` takibi sağlar;
  `get_table_api/{matrix, engine}`, `(nRow + 1) * nColumn` boyutlu
  `ResultMatrix` tabloları oluşturur; `initialize/{phase, engine}` ise
  eşgüçlü (idempotent) `sqlite3_initialize` alt sistem ayağa kaldırmasını
  yürütür.
- **FTS5 sanal tablo kaydı ve BM25 sıralaması (`fts5_api`,
  `fts5_ranking_api`)** — `fts5_api/{api, registration}`, `Fts5Api`
  `iVersion` kapısını (v2 belirteçleştiriciler için `>= 3`) ve yineleme
  denetimli belirteçleştirici ile yardımcı işlev kayıtlarını kodlar;
  `fts5_ranking_api/{params, score}` ise `Bm25Params` (`k1=1.2`,
  `b=0.75`), monotonik `idf_rank`, uzunluk normalleştirilmiş `term_score`
  ve ters çevrilmiş SQLite `bm25()` kutupluluğunu modeller.
- **Sorgu planlama, birleştirmeler, DDL ve dizin üstverisi
  (`full_outer_join_api`, `generated_col_api`, `having_clause_api`,
  `identifier_quote_api`, `index_key_sort_api`, `index_variants`)** —
  `full_outer_join_api/{join_kind, pair, plan}`, `FULL OUTER JOIN` için
  `JsLeftThenRightFillup` stratejisini seçer ve dış/CROSS yeniden sıralama
  kapılarını sabitler; `generated_col_api/{storage, spec}`, `VIRTUAL`
  üretilen sütunları disk tüketen `STORED` sütunlardan ayırır;
  `having_clause_api/{reference, rule}`, `GROUP BY` ve toplama
  geçerliliğini zorunlu kılar; `identifier_quote_api/{style, classify}`,
  SQL-92, MSSQL ve MySQL tanımlayıcı ayırıcılarını sınıflandırır;
  `index_key_sort_api/{nulls_policy, key_column}` ve
  `index_variants/{kind, descriptor, estimator}` ise
  `NULLS FIRST`/`LAST` çözümlemesini, dizin sütun kapsamını ve tür başına
  maliyet ayarlamalarını modeller.
- **Boş liste geometrisi, sıcak günlük algılama, taşma aritmetiği ve
  bütünlük taraması (`freelist_api`, `hot_journal_detector`,
  `integer_overflow_api`, `integrity_walker_api`)** —
  `freelist_api/{kind, trunk}`, 8 baytlık başlık / 4 baytlık yaprak yuvası
  gövde kapasitesini hesaplar; `hot_journal_detector/{signal, verdict}`,
  okuma/yeniden oynatma öncesinde beş günlük durumunu sınıflandırır;
  `integer_overflow_api/{policy, arithmetic}`,
  `OpPromoteReal`/`OpWrap`/`OpError` varsayılanlarını `INT64_MIN` dahil
  tam `Int64` taşma sondalarıyla eşler; `integrity_walker_api/{finding, walker}`
  ise yapısal/mantıksal bulguları derecelendirir ve
  `PRAGMA integrity_check` rapor sayılarını biçimlendirir.

### Kesmeler, G/Ç vtable'ları, JSON1/JSONB, anahtar sözcükler, sınırlar ve ayırıcı alt sistemleri {#interrupt-json-keyword-and-allocator-subsystems}

On sekiz ek saf Verum alt sistemi; işbirlikçi iptali, deyim imleçlerini ve
VFS G/Ç vtable'larını, JSON1/JSONB belirtim yüzeyini, SQLite anahtar sözcük
ve şema üstverisini, çalışma zamanı sınırlarını, matematik işlevi kayıt
defterlerini ve özel ayırıcı / hata enjeksiyonu kancalarını kapsar:

- **İptal, G/Ç vtable'ları, deyim yinelemesi ve günlük başlıkları
  (`interrupt`, `interrupt_deadline`, `io_methods`, `iter`,
  `journal_header_api`)** — `interrupt/{token, engine}`,
  `ItArmed` → `ItFiring` → `ItServed` iptal yaşam döngüsünü ve VDBE tik
  temposunu yürütür; `interrupt_deadline/{deadline, engine}`, tek atımlık
  nanosaniye son süreler ekler; `io_methods/{method_set, version}`, v1/v2/v3
  `sqlite3_io_methods` WAL ve mmap yeteneklerini doğrular;
  `iter/{outcome, cursor, collect}`, `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE`
  sonuçlarını sonlandırma güvenli `StmtCursor` ve `collect_all` döngülerinde
  sarmalar; `journal_header_api/{constants, header}` ise 28 baytlık geri alma
  günlüğü sihirli değerini, ikinin kuvveti sayfa/kesim boyutlarını ve
  `0xFFFFFFFF` eşitleme öncesi uzunluklarını doğrular.
- **JSON1 ve JSONB belirtim yüzeyi (`json1_fn_taxonomy`, `json_each_api`,
  `json_path_api`, `json_subtype`, `jsonb_binary_format`)** —
  `json1_fn_taxonomy/{kind, entry}`, 16 JSON1 işlevinin tümünü ve arite
  sınırlarını kataloglar; `json_each_api/{mode, row_shape}`,
  `json_each`/`json_tree` 8 sütunlu çıktılarını modeller;
  `json_path_api/{segment, path}`, yalnızca `$` köklü iyi biçimlendirme ile
  somut ve joker karakterli yol kurallarını zorunlu kılar;
  `json_subtype/{tag, dispatch}`, `'J'` (`0x4A`) alt tür yayılımını yönetir;
  `jsonb_binary_format/{element, header}` ise 13 JSONB öğe yarım baytını ve
  1 baytlık satır içi veya 1/2/4/8 baytlık genişletilmiş uzunluk başlıklarını
  kodlar/çözer.
- **Anahtar sözcükler, şema üstverisi ve matematik kayıt defteri
  (`keyword_api`, `keyword_conflict_table`, `master_btree_meta`,
  `math_fn_package`)** — `keyword_api/{table, engine}`, kurallı SQLite anahtar
  sözcük listesi üzerinde `sqlite3_keyword_{count,name,check}` işlevlerini
  açar; `keyword_conflict_table/{class_, entry}`, tam ayrılmış, bağlama özgü
  ayrılmış ve yedek anahtar sözcükleri dilbilgisi konumuna göre sınıflandırır;
  `master_btree_meta/{meta, row}`, başlık `MetaSlot` dizinlerini (`0..7`,
  `15`) ve `sqlite_schema` satırlarını / dahili otomatik dizinleri eşler;
  `math_fn_package/{kind, registry}` ise SQLite'ın 30 yerleşik matematik
  işlevini 7 grupta kaydeder.
- **Sınırlar, lookaside, özel bellek vtable'ları ve malloc hata enjeksiyonu
  (`limits_api`, `lookaside_allocator_api`, `mem_methods`,
  `malloc_fault_injection`)** — `limits_api/{category, budget}`, 12
  `SQLITE_LIMIT_*` üst sınırının tümünü `sqlite3_limit` sorgulama/düşürme/kırpma
  semantiğiyle zorunlu kılar; `lookaside_allocator_api/{config, stats}`,
  120 KB lookaside yuvalarını, isabet oranlarını ve tükenmeyi modeller;
  `mem_methods/{vtable, stats, engine}`, `sqlite3_mem_methods`
  uygulanabilirliğini ve 8 baytlık `default_roundup` işlevini denetler;
  `malloc_fault_injection/{schedule, engine}` ise belirlenimci
  `FsAfterNth`/`FsEveryNth`/`FsAlways` ENOMEM çizelgelerini yürütür.

### VFS/mmap, mutex'ler, sayfalayıcı/pcache, planlayıcı ipuçları ve hazırlama alt sistemleri {#vfs-mutex-pager-pcache-and-prepare-subsystems}

On sekiz ek saf Verum alt sistemi; bellek içi/mmap VFS politikalarını,
işletim sistemi ve mutex soyutlamasını, sayfalayıcı/pcache durum
makinelerini, SQL planlayıcı engel ve ön ek optimizasyonlarını, PRAGMA
envanterlerini ve `sqlite3_prepare` / `open_v2` bağlantı kurulumunu kapsar:

- **VFS bellek/mmap politikaları, işletim sistemi başlatma ve `open_v2`
  (`memdb_vfs_api`, `mmap_region_api`, `os_init_api`, `open_v2`)** —
  `memdb_vfs_api/{policy, uri}`, azami boyut/değişmezlik memdb üst
  sınırlarını ve `:memory:` / `file:/memdb` URI'lerini izler;
  `mmap_region_api/{policy, region}`, `SQLITE_MAX_MMAP_SIZE` tavanlarını ve
  bölge kapsama/örtüşme denetimlerini zorunlu kılar;
  `os_init_api/{phase, engine}`, `sqlite3_os_init` / `sqlite3_os_end`
  çağrılarını yürütür; `open_v2/{flags, target, result}` ise `SQLITE_OPEN_*`
  bayraklarını doğrular, hedef türlerini çözümler ve sonuçları sarmalar.
- **Mutex soyutlaması ve deyim kayıt defterleri (`mutex`, `mutex_assertions`,
  `next_stmt`, `prepare`, `pragma_op_list`)** — `mutex/{kind, state, methods}`,
  SQLite'ın 11 `MutexClass` kodunu, hızlı/özyinelemeli sahiplik durumunu ve
  `NoopMethods`/`TrackingMethods` türlerini uygular;
  `mutex_assertions/{mode, engine}`, hata ayıklama `sqlite3_mutex_held`/`notheld`
  doğrulamalarını sürüm boş işlemlerine karşı modeller;
  `next_stmt/{stmt_list, engine}`, canlı bağlantı deyimlerini dolaşır;
  `prepare/{flags, request, result}`, `sqlite3_prepare[_v2|_v3]` bayraklarını
  ve sonuçlarını yakalar; `pragma_op_list/{category, names}` ise SQLite'ın
  kurallı PRAGMA taksonomisini dizinler.
- **Sayfalayıcı durum makinesi, taşma sayfaları ve tam pcache yığını
  (`pager_state_machine`, `overflow_page_api`, `page_struct`, `pcache_api`,
  `pcache_dirty_list`, `pcache_methods`)** —
  `pager_state_machine/{state, transition}`, tüm 7 sayfalayıcı durumu boyunca
  kilit/yazma değişmezlerini doğrular; `overflow_page_api/{layout, chain}`,
  satır içi ve taşma yük bölünmelerini ve zincir sayılarını hesaplar;
  `page_struct/{extra, page}`, `PCACHE_HDRSZ` hizalamasını modeller;
  `pcache_api/{page_slot, cache, engine}`, LRU sabitleme, kirli izleme ve
  kesme işlemlerini uygular; `pcache_dirty_list/{state, list}`, MRU/LRU kirli
  tahliyesini yönetir; `pcache_methods/{flags, vtable, engine}` ise
  `sqlite3_pcache_methods2` ayırma taleplerini kapılar.
- **Birleştirme sırası engelleri, kısmi dizinler ve LIKE/GLOB ön ek
  optimizasyonu (`omit_join_ordering`, `partial_index_api`,
  `prefix_like_opt`)** — `omit_join_ordering/{reason, lattice}`, kesin ve
  tercihli birleştirme engellerini bir bit eşlemi kafesinde birleştirir;
  `partial_index_api/{spec, applicability}`, kısmi dizin gerektirmesini
  (`usable`/`unusable`/`inconclusive`) sınıflandırır;
  `prefix_like_opt/{pattern, range}` ise joker karaktersiz ön ekleri çıkarır
  ve yarı açık `[lo, hi)` planlayıcı tarama sınırlarını hesaplar.

### Preupdate, biçimlendirme/PRNG, planlayıcı kuralları, sonuç/RETURNING, R-tree ve savepoint alt sistemleri {#preupdate-planner-result-returning-and-savepoint-subsystems}

On sekiz ek saf Verum alt sistemi; ön güncelleme (preupdate) kancalarını,
SQLite `printf`/PRNG/rastgelelik API'lerini, VM ilerleme geri çağırımlarını,
alt sorgu planlayıcı dönüşümlerini, oturum yeniden temellendirmeyi (rebasing),
özyinelemeli CTE'leri, bellek serbest bırakmayı, işlev sonuç/`RETURNING`
API'lerini, satır değerlerini ve rowid'leri, R-tree geometri/dizin üstverilerini
ve kaydetme noktası (savepoint) yığınlarını kapsar:

- **Preupdate kancaları, ilerleme geri çağırımları, genel bellek serbest bırakma
  ve yeniden temellendirme (`preupdate_api`, `progress`, `release_memory_global`,
  `rebaser`)** — `preupdate_api/{context, value_view}`,
  `INSERT`/`DELETE`/`UPDATE` rowid/sütun ön güncelleme bağlamlarını ve
  `old`/`new` değer görünümü erişim korumalarını modeller;
  `progress/{handler, tick, engine}`, dönemsel VM-işlem kodu ilerleme geri
  çağırımlarını ve kesme kararlarını tetikler;
  `release_memory_global/{request, engine}`, `sqlite3_release_memory` geri
  kazanılabilir havuz muhasebesini yürütür; `rebaser/{config, handle, outcome}`
  ise oturum çakışması yeniden temellendirme yapılandırmasını, tutamaçlarını ve
  sonuçlarını yönetir.
- **SQLite `printf`, ARC4 PRNG ve rastgelelik API'si (`printf_api`, `prng`,
  `randomness_api`)** — `printf_api/{conv, builder, engine}`, sınırlı
  oluşturucular ve muhasebe ile SQLite dönüştürme belirteçlerini
  (`%q`/`%Q`/`%w`/`%z`) işler; `prng/{seed, arc4, engine}`, deterministik ARC4
  anahtar akışı çekimleri ve `reset_prng` sağlar;
  `randomness_api/{request, engine}` ise `sqlite3_randomness` boş işlem,
  yeniden tohumlama ve doldurma geçişlerini izler.
- **Alt sorgu planlayıcı dönüşümleri ve özyinelemeli CTE kuyrukları
  (`pushdown_filter_api`, `query_flattening_rule`, `query_invariant_hoist`,
  `recursive_cte_queue`)** — `pushdown_filter_api/{target, eligibility}`,
  `LIMIT`/pencere/`DISTINCT` engelleri boyunca WHERE aşağı itmesini kapılar;
  `query_flattening_rule/{rule, context}`, SQLite'ın 21 alt sorgu düzleştirme
  koşulunu değerlendirir; `query_invariant_hoist/{dependency, plan}`, yukarı
  taşıma için döngü değişmez ifadeleri uçucu ifadelerden ayırır;
  `recursive_cte_queue/{mode, queue}` ise BFS/DFS iş kuyruklarını ve tepe
  derinliği izler.
- **İşlev sonuçları, `RETURNING`, satır değerleri ve rowid'ler (`result_api`,
  `returning_clause_api`, `row_value_api`, `rowid_api`)** — `result_api/{error,
  payload, engine}`, `sqlite3_result_*` yüklerini, alt türlerini ve hata
  temizleyen üzerine yazmaları işler; `returning_clause_api/{spec, row, engine}`,
  `RETURNING` projeksiyonlarını (`*`/sütun/rowid/ifade) genişletir ve yayılan
  satır aritesini doğrular; `row_value_api/{shape, compare}`, demet arite
  denetimlerini, null güvenli karşılaştırmaları ve üç değerli `Tri` mantığını
  uygular; `rowid_api/{kind, policy}` ise klasik, `INTEGER PRIMARY KEY`,
  `AUTOINCREMENT` ve `WITHOUT ROWID` tablolarını ve ayırma şemalarını
  sınıflandırır.
- **R-tree geometri/dizin üstverisi ve savepoint yığınları (`rtree_geom`,
  `rtree_index_info`, `savepoint_ops_api`)** — `rtree_geom/{verdict,
  registration}`, `outside`/`partial`/`inside` alt ağaç budamasını ve
  `(name, kind)` ile tekilleştirilmiş geometri geri çağırım kayıt defterlerini
  kodlar; `rtree_index_info/{bbox, node}`, N-boyutlu sınırlayıcı kutu
  kesişimini/kapsamını ve sayfa dallanma eşiklerini hesaplar;
  `savepoint_ops_api/{op, stack}` ise iç içe kaydetme noktası (savepoint)
  yığınları üzerinde `BEGIN`, `ROLLBACK TO` ve `RELEASE` geri sarmasını
  uygular.

### Scanstatus, şema/oturum, kapatma, anlık görüntüler, sıralayıcı/heap ve deyim alt sistemleri {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

On sekiz ek saf Verum alt sistemi; `scanstatus_v2` profillemeyi, şema
geçişi ve başlık sürüm sayaçlarını, oturum ekleme ve gölge sanal tablo (vtab)
adlandırmasını, düzenli motor kapatmayı ve uyku süresi alt sınır kırpmasını,
WAL anlık görüntülerini ve yalıtım düzeylerini, yumuşak heap baskısını ve
harici sıralamayı, SQLAR arşivlerini, toplama/deyim iç gözlemini, parametre
eşlemesini, dizgi eşleştirmeyi ve alt günlük (sub-journal) kayıtlarını kapsar:

- **Scanstatus profilleme, şema geçişleri ve başlık sürüm sayaçları
  (`scanstatus_v2`, `schema_migration_state`, `schema_version_api`)** —
  `scanstatus_v2/{flags, fetch, reset}`, `SQLITE_SCANSTAT_*` alanlarını,
  karmaşık getirme isteklerini, değer biçimi denetimlerini ve sayaç
  sıfırlamalarını modeller; `schema_migration_state/{phase, session}`, 7
  aşamalı şema yeniden oluşturmalarını, yazma kilidi aşamalarını ve
  satır/dizin ilerlemesini izler; `schema_version_api/{counters, engine}` ise
  `schema_version`, `user_version`, `application_id` sihirli sayılarını ve
  salt okunur/yazılabilir korumalarını yönetir.
- **Oturum tutamaçları, ekleme kuralları ve sanal tablo gölge üstverisi
  (`session_api`, `session_attach_api`, `shadow_vtab_meta_api`)** —
  `session_api/{handle, op, outcome}`, tablo eklemeyi, 12 oturum API işlemini
  ve normalleştirilmiş sonuçları yürütür; `session_attach_api/{mode, session}`,
  açık/tümü/filtre ekleme kurallarını uygular ve sanal/WITHOUT ROWID
  tablolarını atlar; `shadow_vtab_meta_api/{fts5_family, rtree_family}` ise
  FTS5 ve R-tree gölge tablo son eklerini ve oluşturma kurallarını listeler.
- **Düzenli kapatma, uyku kırpma ve WAL anlık görüntü/yalıtım API'leri
  (`shutdown`, `sleep_api`, `snapshot_api`, `snapshot_isolation_api`)** —
  `shutdown/{subsystem, phase, engine}`, 5 alt sistemi başlatma sırasının
  tersine göre boşaltma/kapatma mikro adımları boyunca sonlandırır;
  `sleep_api/{request, engine}`, boş işlem isteklerini ve en küçük hassasiyet
  alt sınır kırpmasını işler; `snapshot_api/{handle, op, result}`, WAL eşik
  işaretlerini sıralar ve `sqlite3_snapshot_*` işlemlerini normalleştirir;
  `snapshot_isolation_api/{handle, level}` ise `READ COMMITTED`,
  `REPEATABLE READ` ve `SERIALIZABLE` okuma anormalliklerini ve anlık görüntü
  kimliğini sınıflandırır.
- **Yumuşak heap baskısı, harici PMA sıralaması, SQLAR arşivleri ve alt
  günlükler (`soft_heap`, `sorter_api`, `sqlar_api`, `subjournal_api`)** —
  `soft_heap/{limit, pressure, engine}`, yüksek eşik kullanımını, baskı geri
  çağırımlarını ve geri kazanım/sert sınır kabulünü izler;
  `sorter_api/{state, pma, engine}`, otomatik diske taşan PMA koşularını ve
  birleştirerek boşaltmayı yönetir; `sqlar_api/{compress, entry}`, sıkıştırma
  eşiklerine ve dosya/dizin arşiv oranlarına karar verir;
  `subjournal_api/{mark, record}` ise savepoint geri alma sayılarını, kesme
  işaretlerini ve disk üzerindeki alt günlük kayıt ofsetlerini hesaplar.
- **Toplama geri çağırımları, deyim iç gözlemi, parametre yuvaları ve dizgi
  eşleştirme (`stmt_aggregate_api`, `stmt_introspect`, `stmt_param_mapping`,
  `strcmp_api`)** — `stmt_aggregate_api/{callback, lifecycle}`, düz ve pencere
  `xStep`/`xFinal`/`xValue`/`xInverse` geri çağırımları ile canlı pencere
  satırlarını izler; `stmt_introspect/{counter, flags, sql_view}`,
  `SQLITE_STMTSTATUS_*` sayaçlarını, `busy`/`readonly`/`explain` bayraklarını
  ve özgün/genişletilmiş/normalleştirilmiş SQL görünümlerini sunar;
  `stmt_param_mapping/{form, mapping}`, `?`/`?NNN`/`:name`/`@name`/`$name` yer
  tutucularını 1 tabanlı yuvalara eşler; `strcmp_api/{compare, glob, like}`
  ise yinelemeli `stricmp`/`strnicmp`, `strglob` ve kaçış karakterli `strlike`
  eşleştirmesi sağlar.

### Alt programlar, test düzenekleri, izleme, tetikleyiciler, 2PC ve unlock-notify alt sistemleri {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

On sekiz ek saf Verum alt sistemi; VDBE alt programlarını, tablo yansımasını,
geçici/veri dizini yuvalarını, test-denetim işlem kodlarını, birleşik test
düzeneklerini, iş parçacığı güvenli kip düşürme kurallarını, SQL/FTS5
belirteçleştirmeyi, v1/v2 izleme geri çağırımlarını, tetikleyici belirtimlerini,
iki aşamalı onayı (2PC), işlem geri alma işlemlerini, benzersizlik/FK
kısıtlarını, Unix VFS kilit biçemlerini, unlock-notify kilitlenme algılamasını
ve `UPDATE ... FROM` doğrulamasını kapsar:

- **VDBE alt programları, tablo yansıması, geçici yollar ve iş parçacığı
  güvenliği (`subprograms`, `table_metadata`, `temp_path`, `threadsafe`)** —
  `subprograms/{program, recursion, registry}`, tetikleyici/CTE alt
  programlarını, sınırlı `RecursionGuard` döngü algılamasını ve `DROP TABLE`
  geçersiz kılmasını izler; `table_metadata/{column_info, query}`, otomatik
  artış tutarlılığını denetler ve SQLite tür yakınlıklarını türetir;
  `temp_path/{slot, engine}`, `sqlite3_initialize` sonrası geçici/veri
  yuvalarında dondurma kurallarını uygular; `threadsafe/{mode, engine}` ise
  SQLite'ın yalnızca alt kipe düşen iş parçacığı modelini zorunlu kılar.
- **Test-denetim işlem kodları, birleşik test düzenekleri ve belirteçleştiriciler
  (`test_control`, `testing`, `token_kind_api`, `tokenizer_interface_api`)** —
  `test_control/{opcode, engine}`, 29 `SQLITE_TESTCTRL_*` işlem kodunu üretim
  güvenliğine göre sınıflandırır; `testing/{coverage, differential, dst, fuzz, test_vectors}`,
  aşama kapsama kotalarını, satır kümesi/hata fark karşılaştırıcılarını,
  deterministik saatleri/zamanlayıcıları/kayıt defterlerini, `PropertyMutator`
  fuzzing araçlarını ve bayt vektörlerini bütünleştirir;
  `token_kind_api/{kind, properties}`, 13 SQL sözcük çözümleyici belirteç
  sınıfını ve bayt aralıklarını kategorize eder;
  `tokenizer_interface_api/{method, token}` ise FTS5 `xTokenize` kiplerini ve
  eş konumlandırılmış belirteç akışlarını modeller.
- **İzleme v1/v2 yüzeyleri (`trace`, `trace_v1_legacy`, `trace_v2_api`)** —
  `trace/{event, payload, handler}`, `TraceMask` bit kümelerini, tipli
  deyim/profil/satır/kapanış yüklerini ve `TraceHandler` gözlemcilerini
  birleştirir; `trace_v1_legacy/{kind, engine}`, kullanımdan kaldırılmış
  `sqlite3_trace` / `sqlite3_profile` kancalarını korur;
  `trace_v2_api/{mask, callback, engine}` ise `sqlite3_trace_v2`
  etkinleştirme/devre dışı bırakma geçişlerini ve teslim edilen ile düşürülen
  olay sayaçlarını izler.
- **Tetikleyiciler, 2PC, geri alma işlemleri ve benzersizlik/FK kısıtları
  (`trigger_action_api`, `two_phase_commit_api`, `txn_rollback_ops`,
  `unique_constraint_api`)** — `trigger_action_api/{timing, event, spec}`,
  `BEFORE`/`AFTER`/`INSTEAD OF` görünüm ile tablo kısıtlarını ve `OLD`/`NEW`
  görünürlüğünü modeller; `two_phase_commit_api/{phase, coordinator}`, çoklu
  veritabanı ana/alt günlük onay ve çökme kurtarma aşamalarını yönlendirir;
  `txn_rollback_ops/{mode, op, outcome}`, `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`
  kilitlemesini ve işlem sonuçlarını kodlar;
  `unique_constraint_api/{kind, fk_action, constraint}` ise `PRIMARY KEY`/
  `UNIQUE` anlambilimini, beş başvuru eylemini ve bileşik yabancı anahtar (FK)
  arite denetimlerini kapsar.
- **Unix VFS kilit biçemleri, unlock-notify kilitlenme denetimleri ve
  `UPDATE ... FROM` (`unix_vfs_lock_style`, `unlock_notify`,
  `update_from_api`)** — `unix_vfs_lock_style/{style, decision}`, dosya sistemi
  yeteneklerinden ve `unix-none` geçersiz kılmalarından `POSIX`/`FLOCK`/
  `DOTFILE`/`NONE`/`PROXY` kilitlemesini çözümler;
  `unlock_notify/{request, engine}`, bekleme çizgelerini izler, kendi kendine
  veya geçişli döngüleri `SQLITE_LOCKED` (`6`) ile reddeder ve engelleyici
  serbest bırakıldığında bekleyenleri boşaltır; `update_from_api/{source, spec}`
  ise kaynak türlerini denetler ve kendi kendine birleştirmeli hedef
  güncellemelerini reddeder.

### Upsert, değer/VDBE modelleri, değişmezler, VFS/vtab, WAL2/denetim noktası ve WHERE/pencere alt sistemleri {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

Yirmi üç ek saf Verum alt sistemi; UPSERT, UTF-16, VACUUM INTO,
`sqlite3_value` ve yazmaç modelleri, saf yapısal değişmezler, sürüm/VFS/SHM
API'leri, görünüm/sanal tablo üstverisi, WAL2/WAL çerçeve/denetim noktası
planlaması, WHERE maliyet modellemesi, Win32 VFS yolları, pencere bölümleri
ve `xFilter` argv çerçeveleri genelinde `u..z` katalog yüzeyini tamamlar:

- **UPSERT, UTF-16, `VACUUM INTO` ve `sqlite3_value` / VDBE yazmaç modelleri
  (`upsert_api`, `utf16_codec`, `vacuum_into_api`, `value_api`,
  `value_dup_api`, `vdbe_register_model`)** — `upsert_api/{action, target, clause}`,
  `ON CONFLICT` hedeflerini ve eylemlerini modeller;
  `utf16_codec/{byte_order, codec}`, LE/BE `u16` birimlerini kodlar/çözer ve
  çiftleri takas eder; `vacuum_into_api/{mode, spec}`, münhasır yerinde yeniden
  oluşturmaları eşzamanlı `VACUUM INTO` işlemlerinden ayırır;
  `value_api/{datatype, value, engine}` ve `value_dup_api/{handle, registry}`,
  `sqlite3_value_*` erişimcilerini ve çift serbest bırakmaya karşı güvenli
  çoğaltmayı sunar; `vdbe_register_model/{kind, flags, cell}` ise karşılıklı
  dışlayıcı `MEM_*` arabellek sahipliği bitlerini zorunlu kılar.
- **Yapısal değişmezler ve sürüm/VFS/SHM kayıt defterleri (`verify`,
  `version_api`, `vfs_api`, `vfs_xshm_methods`, `win32_vfs_paths`)** —
  `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}`,
  B-tree sıralama/doluluk, dosya başlığı geçerliliği, birleştirme/toplama
  sınırları, VDBE etiket kafesleri ve WAL kurtarma değişmezlerini sabitler;
  `version_api/{identity, compile_option, engine}`, `sqlite3_libversion` ve
  büyük/küçük harfe duyarsız `SQLITE_*` derleme seçeneklerini sunar;
  `vfs_api/{entry, registry}`, VFS kaydını ve varsayılan terfisini yönetir;
  `vfs_xshm_methods/{method, lock_op}`, 8 yuvalı `SQLITE_SHM_*` kilit
  aralıklarını doğrular; `win32_vfs_paths/{kind, prefix}` ise Win32 `MAX_PATH`
  uzun yol (`\\?\` / `\\?\UNC\`) ön eklemesini işler.
- **Görünüm varyantları ve sanal tablo üstverisi/dağıtımı (`view_variants_api`,
  `virtual_column_api`, `vtab_collation`, `vtab_in`, `vtab_module`,
  `xfilter_argv_api`)** — `view_variants_api/{scope, spec}`, `main`/`temp`/ekli
  görünüm kapsamlarını izler; `virtual_column_api/{kind, spec}`, normal,
  `HIDDEN` ve `VIRTUAL`/`STORED` üretilmiş sütunları ayırır;
  `vtab_collation/{lookup, engine}`, `BINARY` geri dönüşüyle kısıt bazında
  harmanlamaları çözümler; `vtab_in/{mode, registry}`, `sqlite3_vtab_in`
  sorgulama/onaylama/geri alma durumlarını izler;
  `vtab_module/{method_set, version}`, zorunlu sanal tablo yuvalarını ve
  `iVersion` 1–4 tutarlılığını doğrular; `xfilter_argv_api/{slot, frame}` ise
  `LIMIT`/`OFFSET` aşağı itme (pushdown) çerçevelerini denetler.
- **WAL2 çift yuvalı kip, WAL çerçeve düzeni ve denetim noktası planları
  (`wal2_mode_api`, `wal_frame_layout`, `walblock`)** — `wal2_mode_api/{slot, engine}`,
  tek yazıcılı `wal-0`/`wal-1` döndürmesini ve denetim noktası boşaltmasını
  koordine eder; `wal_frame_layout/{constants, file_header, frame_header}`,
  32 baytlık dosya başlıklarını, 24 baytlık çerçeve başlıklarını, sihirli
  değerleri, sayfa boyutlarını ve tuzları doğrular;
  `walblock/{mode, result, engine}` ise `PASSIVE`, `FULL`, `RESTART` ve
  `TRUNCATE` denetim noktaları için adım adım planlar oluşturur.
- **WHERE planlayıcı terimleri, log-est maliyet modellemesi ve pencere
  bölümleri (`where_clause_term_api`, `where_loop_cost_model`,
  `window_partition_api`)** — `where_clause_term_api/{operator, term, clause}`,
  sarglanabilir terimleri, imleç kapsamlarını ve birleştirme eşitliklerini
  sınıflandırır; `where_loop_cost_model/{logest, loop_}`, sabit noktalı
  log-tahmin maliyetlerini ve döngü baskınlığını hesaplar;
  `window_partition_api/{boundary, runner}` ise bölüm sınırlarını algılar ve
  bölüm bazında satır sayılarını izler.

### Yakınlık, bağlama, bit vektörü, B-ağacı hücresi, changeset, denetim noktası, harmanlama ve onay alt sistemleri {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

`a..c` kataloğu altındaki yirmi iki ek saf Verum alt sistemi; SQLite tür
yakınlığı, `ALTER TABLE` kısıtları, `ATTACH`/`DETACH` ve yetkilendirici
(authorizer) kancaları, parametre/blob/metin/zeroblob bağlama, sayfalayıcı bit
vektörleri ve B-ağacı hücre başlıkları, changeset uygulama ilkeleri ve işlem
kodları, denetim noktası aralıkları, dosya sağlama toplamları, istemci verisi
yuvaları, harmanlamalar, sütun kökeni/UTF-16 erişimcileri, iki aşamalı onay
bildirimleri, derleme seçeneği katalogları ve `CREATE TABLE` sütun çıkarımını
kapsar:

- **Yakınlık, şema değişikliği, `ATTACH`/`DETACH` ve yetkilendirici kancaları
  (`affinity_matrix_api`, `alter_table_api`, `attach_detach_api`,
  `authorizer_api`)** — `affinity_matrix_api/{affinity, classify}`, SQLite §3.1
  büyük/küçük harfe duyarsız yakınlık kurallarını, STRICT uyumluluğunu ve
  zorlama önceliklerini uygular; `alter_table_api/restriction`, `ADD COLUMN` ve
  `DROP COLUMN` şema redlerini sınıflandırır;
  `attach_detach_api/{directive, engine}`, ayrılmış `main`/`temp` takma
  adlarını, ekleme sınırlarını ve büyük/küçük harfe duyarsız aramaları zorunlu
  kılar; `authorizer_api/{decision, engine}` ise `SQLITE_OK`/`DENY`/`IGNORE`
  hazırlama engelleyici hükümlerini ve yuva durumunu modeller.
- **Parametre, blob, metin ve zeroblob bağlama (`bind_blob_v2`,
  `bind_parameter_api`, `bind_text_v2`, `bind_zeroblob`)** —
  `bind_blob_v2/{spec, engine}`, 32-bit v1 (`INT32_MAX`) ve 64-bit v2 blob
  boyutlarını doğrular ve ihlalleri `SQLITE_RANGE`/`MISUSE`/`TOOBIG` kodlarına
  eşler; `bind_parameter_api/{descriptor, table}`, `?`/`?NNN`/`:name`/`@name`/
  `$name` parametrelerini 1 tabanlı yuvalara eşler;
  `bind_text_v2/{spec, engine}`, UTF-16 bağlamaları için çift bayt sayılarını
  zorunlu kılar; `bind_zeroblob/{spec, engine}` ise negatif v1 boyutlarını
  sıfır uzunluklu blob'lara kırpar ve v2 bağlamalarında bağlantı `LimitBudget`
  sınırlarını uygular.
- **Bit vektörleri ve B-ağacı hücre ayrıştırma (`bitvec_api`,
  `bitvec_test_api`, `btree_cell_parse_api`)** — `bitvec_api/{node, bitvec}`,
  512 baytlık (4096 bitlik) yaprakları, 125 girdili karma düğümlerini ve 126
  elemanlı iç düğüm terfisini modeller; `bitvec_test_api/{bitvec, harness}`,
  yineleme/ıskalama sayaçlarıyla bayt-yuvarlamalı `PagerBitmap`
  set/clear/reset çizelgelerini yürütür; `btree_cell_parse_api/{cell_kind, parsed}`
  ise sayfa türü baytlarını (`0x0D`/`0x05`/`0x0A`/`0x02`), taşma zincirlerini
  ve yapısal değişmezleri doğrular.
- **Changeset ilkeleri/işlem kodları, denetim noktaları, sağlama toplamları ve
  istemci verisi (`changeset_apply_policy`, `changeset_op_codes`,
  `checkpoint_frame_range`, `cksm_file`, `client_data`)** —
  `changeset_apply_policy/{flags, policy}`, `SQLITE_CHANGESETAPPLY_*` bitlerini
  ve çakışma bazında sonuçları izler; `changeset_op_codes/{conflict, row_op}`,
  çakışma nedenlerini (1–5), hükümleri (`OMIT`/`REPLACE`/`ABORT`) ve satır
  işlemlerini (`INSERT`/`UPDATE`/`DELETE`) eşler;
  `checkpoint_frame_range/{range, session}`, kapsayıcı 1 tabanlı çerçeve
  aralıklarını kopyalama/eşitleme/kesme/tamamlandı aşamaları boyunca boşaltır;
  `cksm_file/{status, engine}`, `SQLITE_FCNTL_CKSM_FILE` ayrılmış bayt ve
  bozulma geçişlerini yürütür; `client_data/registry` ise serbest bırakma
  yıkıcılarıyla bağlantı başına adlandırılmış tutamaç yuvalarını saklar.
- **Harmanlamalar, sütun üstverisi/UTF-16, ikinci aşama onay, derleme
  seçenekleri ve `CREATE TABLE` varsayılanları (`collation_policy_api`,
  `column_origin`, `column_text16`, `commit_phasetwo`, `compile_option_detail`,
  `create_table_default_cols`)** — `collation_policy_api/{policy, compare}`,
  `BINARY`, ASCII katlamalı `NOCASE` ve sondaki boşlukları kırpan `RTRIM`
  harmanlamalarını uygular; `column_origin/{info, engine}` ve
  `column_text16/{view, engine}`, sütun köken üstverisini ve UTF-16 bayt/kod
  birimi erişimcilerini sunar; `commit_phasetwo/{phase, engine}`,
  `SQLITE_FCNTL_COMMIT_PHASETWO` (`22`) durum geçişlerini izler;
  `compile_option_detail/{category, flags}`, iyi bilinen `SQLITE_*` derleme
  bayraklarını büyük/küçük harfe duyarsız olarak dizinler;
  `create_table_default_cols/{implicit, infer}` ise `rowid`/`_rowid_`/`oid`
  takma adlarını ve `CREATE TABLE ... AS SELECT` `_N` çakışma belirsizliği
  giderimini işler.

### Veritabanları arası başvurular, CSV/dbpage/declare sanal tabloları, DB tutamaçları, DQS, EQP/EXPLAIN, ifade planlayıcıları ve genişletilmiş kod alt sistemleri {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

Yirmi bir ek saf Verum alt sistemi; veritabanları arası şema çözümlemesi,
CSV/`sqlite_dbpage`/sanal tablo bildirimleri, imleç ipuçları, dosya nesnesi ve
DB tutamacı üstverisi, lookaside bellek serbest bırakma, varsayılan değerler,
ertelenmiş yabancı anahtarlar, bağlama yıkıcıları, çift tırnaklı dizgiler,
modül bırakma planlaması, `EXPLAIN`/`EXPLAIN QUERY PLAN` biçimlendirmesi, exec
satır geri çağırımları, ifade sabit katlama/ilişkisizleştirme/dizinleme/öncelik
ve genişletilmiş sonuç kodu izdüşümü genelinde çok dosyalı `c..e` kataloğunu
tamamlar:

- **Veritabanları arası başvurular, imleç ipuçları, DB tutamaçları, dosya
  nesneleri ve bellek serbest bırakma (`cross_db_ref_api`,
  `cursor_hint_codes`, `database_file_object`, `db_handle`,
  `db_release_memory_api`)** — `cross_db_ref_api/{reference, resolver}`,
  nitelenmiş ve nitelenmemiş tabloları `main → temp → attached` sırasında
  çözümler; `cursor_hint_codes/{flag, hint}`, `BTREE_*` konumlandırma/toplu
  yükleme bitlerini ve aralık/bayrak ipuçlarını kodlar;
  `database_file_object/{handle, registry}` ile `db_handle/{handle, engine}`,
  şemadan dosyaya eşlemeleri ve
  `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` erişimcilerini sunar;
  `db_release_memory_api/{lookaside, engine}` ise serbest bırakılabilir sayfa
  önbelleği baytlarıyla birlikte sabit boyutlu lookaside dilimlerini boşaltır.
- **Sanal tablo seçenekleri/korumaları/bildirimleri ve modül bırakma planları
  (`csv_vtab_api`, `dbpage_vtab_api`, `declare_vtab_api`, `drop_modules`)** —
  `csv_vtab_api/{options, schema}`, CSV ayırıcı/tırnaklama seçeneklerini ve
  `CREATE TABLE x(c0 TEXT, ...)` çıkarımını modeller;
  `dbpage_vtab_api/{row, write_guard}`, salt okunur, sayfa-1 `writable_schema`
  ve etkin işlem yazma korumalarını zorunlu kılar;
  `declare_vtab_api/{declaration, engine}`, `CREATE` sanal tablo bildirimlerini
  doğrular; `drop_modules/{keep_list, plan}` ise kayıtlı modülleri
  `recommended_safe_keep` etrafında tutulacak ve bırakılacak kümelere böler.
- **Varsayılanlar, ertelenmiş yabancı anahtarlar, yıkıcılar ve çift tırnaklı
  dizgiler (`default_value_api`, `deferred_fk_api`, `destructor_api`,
  `double_quoted_string_api`)** — `default_value_api/{current_marker, form}`,
  `CURRENT_*` çalışma zamanı sabitlerini, sabit değerleri ve `ADD COLUMN`
  içinde izin verilmeyen ifadeleri ayırt eder;
  `deferred_fk_api/{constraint_mode, violation_set}`, deyim ile onay zamanlı
  yabancı anahtar (FK) uygulamasını ve bekleyen ihlal sayılarını izler;
  `destructor_api/{kind, engine}`, `SQLITE_STATIC`/`SQLITE_TRANSIENT`/
  `DCustom` işaretçilerini ve çağrı muhasebesini modeller;
  `double_quoted_string_api/{context, resolver}` ise `PRAGMA` içinde eski
  DQS'yi reddederken savunmacı/eski DQS geri dönüş kurallarını zorunlu kılar.
- **Sorgu planı / işlem kodu çıktısı, exec geri çağırımları ve genişletilmiş
  sonuç kodları (`eqp_node_emitter`, `exec_row_callback`,
  `explain_opcode_dump`, `extended_codes`)** — `eqp_node_emitter/{node,
  render}`, döngü-güvenli `EXPLAIN QUERY PLAN` düğüm derinliklerini izler ve
  `|--` girintili ağaçları işler; `exec_row_callback/{row, verdict}`, geri
  çağırım satır aritesini denetler ve sıfır dışı dönüşleri `SQLITE_ABORT` (`4`)
  koduna eşler; `explain_opcode_dump/{row, formatter}`, sekiz sütunlu dikey
  çizgiyle ayrılmış `EXPLAIN` satırlarını biçimlendirir;
  `extended_codes/{state, engine}` ise genişletilmiş hata kodlarını yansıtır
  veya devre dışı bırakıldığında bunları birincil 8-bit kodlarına maskeler.
- **İfade sabit katlama, ilişkisizleştirme, ifade dizinleri ve işleç önceliği
  (`expr_const_folding`, `expr_decorrelation`, `expr_index_api`,
  `expr_precedence_api`)** — `expr_const_folding/{level, classify}`, dört
  katmanlı sabit katlama alt sınır kafesini ve satır döngüsü yukarı taşıma
  uygunluğunu değerlendirir; `expr_decorrelation/{position, eligibility}`, yarı
  birleştirme, karşıt yarı birleştirme, skaler ve `FROM` alt sorgusu
  ilişkisizleştirme hükümlerini sınıflandırır; `expr_index_api/{expr_key,
  spec}`, düz, karma ve saf ifade dizinlerini ayırır;
  `expr_precedence_api/{op, level}` ise SQLite'ın 32 ifade işlecini 11 öncelik
  düzeyi ve sol/sağ/birleşmesiz birleşme özelliği boyunca kodlar.

### VFS bayrakları ve `a..c` tek dosyalı katalogları {#vfs-flags-and-a-c-catalogue-subsystems}

Beş L0 VFS bayrak kataloğu ve otuz dört tek dosyalı `a..c` kataloğu, SQLite'ın
C-API bit maskeleri, PRAGMA kapıları, B-ağacı dengeleme/konumlandırma kuralları,
parametre/sütun erişimcileri ve SQL ifade değerlendiricileri genelinde
yorumlayıcı uyumluluğunu genişletir:

- **L0 VFS bayrak katalogları (`access_flags`, `iocap_flags`, `lock_modes`,
  `shm_flags`, `sync_flags`)** — `SQLITE_ACCESS_*`, `SQLITE_IOCAP_*` atomik
  yazma boyut sınıflarını, §7.4 `SQLITE_LOCK_*` yükseltme geçişlerini, 8 yuvalı
  `SQLITE_SHM_*` / 32 KiB bölge yuvarlamasını ve `SQLITE_SYNC_*` bit
  maskelerini kodlar.
- **Toplama, bağlama, yedekleme, otomatik artım ve Bloom katalogları
  (`aggregate_context_api/slot`, `aggregate_window_fn_api/hook`,
  `autoincrement_register_api/register_`, `backup_attach_api/init_spec`,
  `bind_clear_api/engine`, `bind_parameter_count_api/count`,
  `bind_parameter_index_api/lookup`, `bind_parameter_name_api/reverse`,
  `bind_pointer_destructor_api/slot`, `bloom_filter_api/spec`,
  `clear_bindings_api/clear`)** — toplama yuvası ayırmasını, pencere işlevi
  `xStep`/`xFinal`/`xValue`/`xInverse` dağıtımını, monotonik `AUTOINCREMENT`
  üst sınırlarını, yedekleme başlatma tutamacı denetimlerini, parametre
  sayısı/dizini/adı/temizleme/işaretçi yıkıcı kurallarını ve Bloom filtresi FPR
  buluşsallarını sabitler.
- **B-ağacı dengeleme/konumlandırma, meşgul geri çekilmesi ve `carray()` sanal
  tablosu (`btree_balance_invariant/invariant_`,
  `btree_balance_strategy/strategy`, `btree_seek_op_codes/op`,
  `busy_retry_policy/schedule`, `carray_vtab_api/vtab`)** — yedi B-ağacı
  değişmezini, `balance_quick`/`deeper`/`nonroot` strateji seçimini,
  `EQ`/`GE`/`LE`/`GT`/`LT` konumlandırma ters çevirmelerini, 12 adımlı
  varsayılan meşgul işleyici çizelgesini ve `carray()` eleman türü ile filtre
  denetimlerini kontrol eder.
- **PRAGMA kapıları ve boyutlandırma (`application_id_pragma/field`,
  `auto_vacuum_pragma/mode`, `automatic_index_pragma/gate`,
  `cache_size_pragma/size`, `case_sensitive_like_pragma/pragma_`,
  `cell_size_check_pragma/gate`, `compile_options_pragma/flags`)** — ofset-68
  BE `application_id` ASCII sihirli değerlerini, boş veritabanı `auto_vacuum`
  kuralını, planlayıcı `automatic_index` uyarılarını, sayfa/KiB `cache_size`
  hesaplamalarını, ASCII `LIKE` büyük/küçük harf katlamasını, `cell_size_check`
  `SQLITE_CORRUPT` (`11`) denetimini ve `compile_options` kullanılabilirlik
  çözümlemesini kapsar.
- **SQL ifadeleri, sütun erişimcileri, bileşik SELECT ve çakışma eylemleri
  (`between_op_api/rewrite`, `case_when_api/shape`, `char_fn_api/fn_`,
  `check_tri_valued_api/verdict`, `column_count_api/count`,
  `column_decltype_api/decltype`, `column_origin_name_api/trace`,
  `column_type_api/type_`, `compound_select_api/op`, `concat_ws_fn/fn_`,
  `conflict_clause_api/action`)** — üç değerli `BETWEEN`/`CHECK` (`275`),
  `CASE` null olabilirliği, `char`/`unicode`/`hex`/`unhex` ariteleri, sütun
  sayısı/decltype/köken/tür zorlamaları, `UNION`/`INTERSECT`/`EXCEPT`
  zincirlemesi, `concat_ws` NULL atlama ve `ON CONFLICT` (`ROLLBACK`..`REPLACE`)
  kodlarını kapsar.

### `d..j` tek dosyalı katalogları {#d-j-single-file-catalogue-subsystems}

Kırk tek dosyalı `d..j` kataloğu; bağlantı içgözlemi, PRAGMA ve günlük modu
durum makineleri, DDL/FK doğrulaması, planlayıcı ifade/ipucu kuralları ve
SQL/FTS5/JSON1 yerleşik işlevleri genelinde yorumlayıcı uyumluluğunu
genişletir:

- **Bağlantı içgözlemi, hatalar ve bellek serbest bırakma
  (`data_count_api/probe`, `db_cacheflush_api/flush`,
  `db_filename_api/lookup`, `db_readonly_api/check`,
  `db_release_memory_per_conn_api/release`, `dbpage_writeguard_api/guard`,
  `dbstatus_op_codes/op`, `error_offset_api/offset`, `error_str_api/table`,
  `expanded_sql_api/forms`)** — `sqlite3_data_count` aşamalarını, kirli sayfa
  `cacheflush` işlemini, şema dosya adları ile salt okunur nedenlerini,
  bağlantı başına önbellek serbest bırakma eşiklerini, `dbpage` yazma
  korumalarını, 13 `SQLITE_DBSTATUS_*` işlem kodunu, SQL hata bayt ofsetleri
  ile birincil/genişletilmiş `errstr` aramalarını ve
  `sql`/`expanded_sql`/`normalized_sql` işaretçi yaşam sürelerini sabitler.
- **PRAGMA kapıları, günlük modları ve artımlı vacuum
  (`data_version_pragma/reading`, `defer_foreign_keys_pragma/gate`,
  `foreign_keys_pragma/gate`, `freelist_count_pragma/reading`,
  `incremental_vacuum_api/step`, `journal_mode_pragma_api/mode_`,
  `journal_mode_transition/action`, `journal_size_limit_api/limit`)** — dış
  onay algılamasını, `foreign_keys` ile işlem kapsamlı `defer_foreign_keys`
  kapılarını, boş liste parçalanma önerisini, `incremental_vacuum(N)` adım
  kırpmasını, altı `journal_mode` profilini, WAL/geri alma münhasır kilit
  geçiş planlamasını ve onay sonrası `journal_size_limit` kesmesini kapsar.
- **DDL/DML, yabancı anahtarlar, görünümler ve çakışma fiilleri
  (`declared_type_parser_api/parsed`, `drop_modules_keepset_api/keepset`,
  `drop_view_api/spec`, `fk_trigger_interaction/phase`, `fkey_check_api/row`,
  `insert_on_conflict_api/verb`)** — taşma doygunluğuyla `(N, M)` bildirilen
  tür ayrıştırmasını, `sqlite3_drop_modules` tutma kümesi bölümlemesini,
  `DROP VIEW [IF EXISTS]` denetimlerini, 7 aşamalı tetikleyici/FK yazma
  sıralamasını, `PRAGMA foreign_key_check` satırlarını ve `INSERT OR` çakışma
  fiillerini (`1..5`) test eder.
- **İfadeler, planlayıcı ipuçları, değişmezler ve tanımlayıcı karmalama
  (`date_modifier_grammar/modifier`, `expr_affinity_resolver/node`,
  `expr_collation_carry/rule`, `expr_in_subquery_api/strategy`,
  `float_literal_guard/guard`, `hash_api/table`, `index_hint_api/hint`,
  `index_scan_hint_api/flag`)** — tarih-saat birimlerini ve değiştiricilerini,
  §4.2 ifade yakınlığı ile `COLLATE` taşıma önceliğini, `IN` alt sorgusu
  somutlaştırma stratejilerini, REAL ile INTEGER depolama sınıfı korumalarını,
  ASCII büyük/küçük harfe duyarsız `HashTable` yapısını,
  `INDEXED BY`/`NOT INDEXED` ipuçlarını ve tarama ipucu bit maskelerini
  doğrular.
- **SQL işlevleri, JSON toplamaları, FTS5 ve sanal tablolar
  (`format_fn/spec_`, `fts5_auxiliary_api/method`,
  `fts5_offsets_fn_api/auxdata`, `generate_series_vtab/series`,
  `glob_pattern_api/pattern`, `iif_three_arg_fn/fn_`,
  `json_group_array_fn/agg`, `json_group_object_fn/agg`)** — `printf`/
  `format` `%q`/`%Q` belirteçlerini, 13 FTS5 yardımcı geri çağırımı ile
  `offsets()` eşleşme işlemesini, `generate_series` varsayılanları ile
  yönlerini, `LIKE`/`GLOB` dizin aralığı indirgemelerini, üç değerli `iif()`
  işlevini ve `'J'` alt türü (`0x4A`) `json_group_array`/`json_group_object`
  biriktiricilerini kapsar.

### `j..r` tek dosyalı katalogları {#j-r-single-file-catalogue-subsystems}

Kırk tek dosyalı `j..r` kataloğu; JSON1 birleştirme/gezgin anlambilimi, SQL
NULL/sayısal/sıralama kuralları, PRAGMA dayanıklılık ve yalıtım anahtarları,
sayfalayıcı/önbellek/mmap bütçeleri ve açma/hazırlama/salt okunur C-API
sözleşmeleri genelinde yorumlayıcı uyumluluğunu genişletir:

- **JSON1, anahtar sözcükler, SQL işleçleri ve NULL/sayısal yardımcılar
  (`json_patch_merge_api/rule`, `json_tree_vtab_api/walker`,
  `keyword_check_api/table`, `like_escape_clause_api/clause`,
  `limit_clause_validator/clause`, `null_op_api/ops`,
  `null_safe_compare_op_api/ops`, `nullif_coalesce_api/fn_`,
  `numeric_affinity_coerce_api/coerce`, `numeric_literal_parser_api/literal`)**
  — RFC 7396 birleştirme-yama kararlarını, `json_each`/`json_tree` 8 sütunlu
  gezginlerini, 147 SQLite anahtar sözcüğü ile tırnaklama önerilerini,
  `LIKE ESCAPE` doğrulamasını, `LIMIT`/`OFFSET` taşma korumalarını,
  `IS`/`IS DISTINCT FROM` işleçlerini, `NULLIF`/`COALESCE`/`IFNULL`
  değerlendirmesini, NUMERIC yakınlık zorlamalarını ve
  ondalık/`0x`/`0b`/bilimsel değişmez ayrıştırmasını kapsar.
- **Harmanlamalar, sıralama, bayt uzunlukları ve PRNG yerleşikleri
  (`nocase_ascii_fold/fold`, `nocase_icu_compat_api/policy`,
  `octet_length_fn/fn_`, `order_by_term_api/term`,
  `random_bytes_stream_api/stream`, `random_vtab_api/fn_`)** — ASCII `NOCASE`
  bayt katlaması ile ICU yerel ayar ilkelerini, `octet_length()` seri türü
  genişliklerini (8 baytlık `Int64.MIN` sınırı dahil), `ORDER BY`
  `NULLS FIRST`/`LAST` ile sütun dizini denetimlerini, `sqlite3_randomness`
  tohumlama/yeniden tohumlama eşiklerini ve `random()`/`randomblob(n)`
  kırpmasını doğrular.
- **PRAGMA kapıları, anahtarları ve dayanıklılık ilkeleri
  (`legacy_alter_table_pragma/gate`, `legacy_file_format_pragma/gate`,
  `locking_mode_pragma/gate`, `pragma_analysis_limit_api/limit`,
  `pragma_foreign_keys_toggle/toggle`, `pragma_optimize_api/mask`,
  `pragma_query_only_api/toggle`, `pragma_synchronous_mode/mode`,
  `query_only_pragma/gate`, `read_uncommitted_pragma/gate`)** —
  `legacy_alter_table` yeniden yazımlarını, şema biçimi sürümlerini `1..4`,
  `locking_mode` SHM'siz WAL ve tembel geçişlerini, `analysis_limit` örnek
  tavanlarını, ertelenmiş işlem sınırı `foreign_keys` değişimlerini,
  `optimize` bit maskelerini, `query_only` `SQLITE_READONLY` (`8`) kapılarını,
  `synchronous` `OFF`..`EXTRA` dayanıklılık kademelerini ve
  `read_uncommitted` paylaşımlı önbellek/WAL kurallarını test eder.
- **Bellek, sayfa önbelleği, mmap, yedekleme hız ayarı ve geri yazma
  (`lookaside_two_size_api/pool`, `mmap_size_pragma/size`,
  `online_backup_rate/pacing`, `page_cache_sizing_api/cache_size`,
  `page_count_pragma/reading`, `page_write_back_budget_api/budget`,
  `pragma_mmap_size_api/setting`)** — bölünmüş küçük/büyük lookaside
  yönlendirmesini, `mmap_size` sayfa boyutu yuvarlaması ve tavanlarını,
  `sqlite3_backup_step` hız ayarı ile ETA hesaplamalarını, `-2000` KiB
  `cache_size` sayfa sayılarını, ikinin kuvveti `page_count` doğrulamasını
  (`512..65536`) ve belirteç kovası geri yazma bütçelerini sabitler.
- **Açma/hazırlama bayrakları, mutex'ler, ilerleme tikleri ve salt okunur modlar
  (`mutex_class_api/classes`, `open_v2_flags_api/flags`,
  `prepare_tail_api/walker`, `prepare_v3_flags_api/flags`,
  `progress_handler_api/handler`, `readonly_db_detect/reason`,
  `readonly_shm_mode_api/mode`)** — 14 `SQLITE_MUTEX_*` sınıfını, 11
  `SQLITE_OPEN_*` bayrağı ve mod çakışması denetimlerini, yorum/boşluk SQL
  kuyruk gezinmesini, `SQLITE_PREPARE_*` sabitleme bayraklarını,
  `sqlite3_progress_handler` tiklerini (`SQLITE_INTERRUPT = 9`), 7
  genişletilmiş `SQLITE_READONLY_*` kodunu ve salt okunur `-shm` yedek
  çözümlemesini kapsar.

### `r..z` tek dosyalı katalogları {#r-z-single-file-catalogue-subsystems}

Son altmış dört tek dosyalı `r..z` kataloğu, `core.database.sqlite.native`
katalog yüzeyinin tamamında yorumlayıcı uyumluluk kapsamını tamamlar:

- **Tetikleyiciler, PRAGMA'lar, dayanıklılık ve geçici/WAL ayarları
  (`recursive_trigger_pragma/gate`, `schema_cookie_api/cookie`,
  `secure_delete_api/mode`, `secure_delete_pragma/gate`,
  `synchronous_pragma/level`, `temp_store_policy/store`,
  `temp_store_pragma/store`, `trigger_recursion_limit/gate`,
  `user_version_pragma/field`, `vacuum_truncate_api/plan`,
  `wal_autocheckpoint_pragma/setting`)** — özyinelemeli tetikleyici derinlik
  sınırlarını (`SQLITE_TOOBIG = 18`), `u32` şema çerezi geçersiz kılmasını,
  `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`) kiplerini, `synchronous`
  WAL/geri alma risklerini, `temp_store` depolama çözümlemesini, ofset-60
  `user_version` göçlerini, `VACUUM` kesme kazanımlarını ve 1000 çerçevelik
  `wal_autocheckpoint` sıfırlamalarını sabitler.
- **Deyim yaşam döngüsü, scanstatus, telemetri ve işlem durumu
  (`scanstatus_v2_op_codes/op`, `stmt_busy_api/state`, `stmt_expired/engine`,
  `stmt_isexplain_api/probe`, `stmt_readonly_api/classify`,
  `stmt_status_op_codes/op`, `system_errno_api/probe`,
  `total_changes64_api/counters`, `trace_v2_payload_api/payload`,
  `txn_state_api/state`, `update_hook_payload/event`)** — 8
  `SQLITE_SCANSTAT_*` ve 9 `SQLITE_STMTSTATUS_*` işlem kodunu, deyim meşgul/
  süresi dolmuş/EXPLAIN/salt okunur sondalarını, POSIX ve Windows errno
  sınıflandırıcılarını, 32-bit doygunluklu 64-bit satır değişikliği
  sayaçlarını, `SQLITE_TRACE_*` maskelerini, çok şemalı `txn_state`
  yükseltmelerini ve `update_hook` veritabanı kapsamlarını test eder.
- **Planlayıcı, istatistikler, alt sorgular, sıralayıcılar ve VDBE alt
  programları (`returning_clause_shape/output`, `scan_direction_api/direction`,
  `sorter_config_api/config`, `stat1_schema_api/row`,
  `stat4_sample_api/sample`, `stat4_sample_blob/shape`,
  `subquery_coroutine_api/coroutine`, `subquery_materialization_api/strategy`,
  `truncate_optimization/eligibility`, `union_all_flatten_api/rule`,
  `vdbe_subprogram_api/frame`)** — `RETURNING` öncesi/sonrası anlık
  görüntülerini, ters dizin taramalarını, K-yollu sıralayıcı taşma ve
  birleştirme geçişlerini, `sqlite_stat1`/`sqlite_stat4` satırları ile örnek
  blob'larını, eşyordam verim/sürdürme dengesini, alt sorgu düzleştirme/
  somutlaştırma/eşyordam stratejilerini, `DELETE` kesme engelleyicilerini,
  `UNION ALL` düzleştirmesini ve VDBE alt program çağrı yığınlarını doğrular.
- **Değerler, kodlama, oluşturucular, SQL işlevleri ve URI parametreleri
  (`regexp_fn_api/hook`, `result_subtype_api/subtype`, `serial_type_api/kind`,
  `sqlite3_str_builder_api/builder`, `string_agg_fn/agg`,
  `text_to_int_strict_api/parse_`, `unixepoch_fn/fn_`,
  `uri_param_decode_api/decoder`, `utf8_validator/validator`,
  `value_frombind_api/probe`, `value_pointer_type_api/retrieve`)** —
  `regexp(pattern, subject)` aramasını, `'J'`/`'B'` alt türleri ile
  `SUBTYPE_NOCHANGE` davranışını, kayıt seri türlerini `0..13+`,
  `sqlite3_str` UTF-8 ve `TOOBIG` (`18`) anlambilimini, `string_agg` işlevini,
  katı `Int64` ve URI parametresi çözücülerini, `unixepoch()` işlevini, RFC
  3629 UTF-8 doğrulamasını, `frombind` denetim etiketlerini ve türlendirilmiş
  `value_pointer` eşleştirmesini kapsar.
- **C-API yapılandırması, yetkilendirme, anlık görüntüler, VFS saati/PRNG ve
  zeroblob'lar (`set_authorizer_codes/codes`, `shared_cache_api/state`,
  `snapshot_get_open_api/snap`, `soft_int_api/engine`,
  `sqlite_db_config_op/op`, `sqlite_version_fmt/version`,
  `vfs_xcurrenttime_api/clock`, `vfs_xrandomness_api/method`,
  `vfs_xsleep_api/request`, `zeroblob_fill_api/region`)** — 33 yetkilendirici
  eylem kodunu, kullanımdan kaldırılmış paylaşımlı önbellek ve yumuşak heap
  sarmalayıcılarını, WAL anlık görüntü tuz karşılaştırmalarını, 20
  `SQLITE_DBCONFIG_*` anahtarını (`1000..1019`), `3045002` sürüm
  biçimlendirmesini, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`
  yöntemlerini ve `zeroblob` somutlaştırma bölgelerini sabitler.
- **Sanal tablo protokolleri, dosya denetimi işlem kodları ve SHM bariyerleri
  (`vtab_constraint_ops/op`, `vtab_distinct_api/mode`,
  `vtab_in_first_next_api/iter`, `vtab_nochange_api/detect`,
  `vtab_overload_function_api/request`, `vtab_rename_api/outcome`,
  `vtab_savepoint_methods/methods`, `vtab_update_api/op`,
  `xfilecontrol_opcodes/op`, `xshm_barrier_doc/memory_order`)** — 16
  `SQLITE_INDEX_CONSTRAINT_*` işlem kodunu, `DISTINCT` kiplerini `0..3`,
  akışlı `vtab_in_first`/`_next` yineleyicisini, `vtab_nochange` atlama
  eylemlerini, `xFindFunction` aşırı yüklemelerini, `xRename`,
  `xSavepoint`/`xRelease`/`xRollbackTo`, `xUpdate` sınıflandırmasını, 40
  `SQLITE_FCNTL_*` işlem kodunu ve `MoSeqCst` `xShmBarrier` çift denetimli
  çitlemesini doğrular.

## Bir INSERT işleminin akışı (aşağıdan yukarıya) {#how-an-insert-flows-bottom-up}

"Motor gerçekte ne yapar?" sorusunu netleştirmek için:

1. **L7** `db.execute("INSERT INTO t VALUES (1)")` çağrısını alır. Yetenek
   kapısı bağlantının `CmWrite` veya `CmAdmin` olduğunu denetler.
2. **L6** hazırlanmış deyim önbelleğini edinir; SQL önbellekte değilse
   **L5** üzerinde `compile(sql)` çağırır.
3. **L5.lexer** `INSERT`, `INTO`, `t`, `VALUES`, `(`, `1`, `)` belirteçlerini
   ayırır.
4. **L5.parser** AST içine `SqlStatement.SInsert(InsertStmt { … })` yapısını kurar.
5. **L5.resolver** `t` tablosunu şema önbellekli tablo kimliğine bağlar,
   sütun türlerini çözümler ve `1` değişmezine yakınlık uygular.
6. **L5.planner** "rowid yolu"nu seçer (tek değişmez değerli ekleme için
   dizin gerekmez) ve küçük bir plan üretir.
7. **L5.codegen**, içinde
   `Init` / `Transaction` / `Integer(1, r0)` / `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`
   işlem kodlarının yer aldığı bir `VdbeProgram` üretir.
8. **L6.bridge** imleçleri bağlantıdan tohumlar; **L4.interpreter** `Done`
   veya `ExecError` alana kadar `step()` çalıştırır.
9. **L4.opcodes** (`Insert`) imlecin satır deposuna yazar ya da sayfa
   destekli imleçler için `cursor_btree_bridge` aracılığıyla somutlaştırılmış
   yaprak sayfası üzerinde `op_insert` çağrısı yapar (yaprak taşacaksa
   bölmek yerine hata döndürür).
10. Diske kalıcı hale getirilirken kirli sayfalar onaylama (commit)
    sırasında **L1.page_cache**, **L1.pager** (WAL çerçevesi veya geri
    alma günlüğü) ve **L0.posix_vfs** (`pwrite` + `fsync`) üzerinden akar.
11. **L4**, imleç konumlarını ve bekleyen satır yazmalarını bağlantıya
    geri yazan **L6** katmanına `Done` döndürür.
12. **L7**, `Done` sonucunu `Result.Ok(())` olarak eşler.

L1..L4 arasında herhangi bir şey başarısız olursa hata `ExecError(code, msg)`
olarak yukarı kabarcıklanır, L6 tarafından `StmtError` olarak sarmalanır
ve L7 bunu `SqliteApiDbError.DbStmtError(_)` (veya kod iyi bilinen bir sınıfla —
`SqliteApiDbError.DbConstraint`, `SqliteApiDbError.DbBusy`,
`SqliteApiDbError.DbReadonly` — eşleşiyorsa daha belirli L7 varyantlarından
biri) olarak yüzeye çıkarır. `core.database.sqlite.error` içindeki
bağdaştırıcı katmanı bu iç L7 varyantlarını Spindle'ın ortak
`DbError.Adapter` ve `DbError.QueryFailed` varyantlarına eşler.

### Şifreleme anahtarı türetme yetenekleri {#encryption-kdf-capabilities}

`core.database.sqlite.native.encryption.kdf` altındaki sayfa düzeyinde şifreleme, **anlamsal KDF yeteneğini** arşiv bütünlüğünden ayırır:

| Algoritma | Kurucu | `capability()` | `derive(...)` davranışı |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | `params.key_len()` ile eşleşen çağıran tarafından sağlanmış bir anahtarı kopyalar |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | RFC 8018 PBKDF2-HMAC-SHA256 aracılığıyla bir anahtar türetir (`cost >= 1000`) |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | Parametre sınırlarını doğrular ve sessiz geri dönüş yapmadan `KdfError.KeUnsupported(...)` döndürür |

Çağıranlara KDF seçenekleri sunarken şifrelenmiş bir veritabanını açmadan önce `supported_kdf_names()` veya `kdf_capability_by_name(&name)` işlevlerini sorgulayın:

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

`core.database.sqlite.native.encryption` altındaki kardeş modüller sayfa seçimi, anahtar döndürme ve AEAD çerçevelemeyi kapsar:

- **`encryption.policy`** — `EncryptionPolicy`, `should_encrypt` aracılığıyla her sayfanın şifrelenip şifrelenmeyeceğini (`EpEncryptAll`), 1. sayfadaki SQLite üstbilgisini okunabilir bırakarak yalnızca `>= 2` kullanıcı sayfalarının şifreleneceğini (`EpUserPagesOnly`) veya hiçbir sayfanın şifrelenmeyeceğini (`EpNone`) seçer.
- **`encryption.key_ring`** — `KeyRing`, döndürmeler boyunca etkin ve geçmiş anahtar malzemesini izler: `install` önceki etkin anahtarın geçerlilik penceresini kapatır ve tekdüze bir `key_id` döndürür, `lookup` döndürme sırasında şifre çözme için geçmiş anahtarları çözümler ve `retire` geçerli etkin anahtarı kullanımdan kaldırmayı reddederken yalnızca geçmiş anahtarları düşürür.
- **`encryption.cipher`** — `PageCipher` gerçeklemeleri arasında `null_cipher()` (0 bayt ek yüklü doğrudan geçiş), `aes_gcm_cipher(key)` (AES-256-GCM) ve `chacha20_cipher(key)` (ChaCha20-Poly1305) yer alır; her ikisi de sayfaları `nonce (12B) || ciphertext || tag (16B)` olarak çerçeveler ve yanlış anahtarlar ya da değiştirilmiş baytlarda `CeAuthFailure`, kesilmiş çerçevelerde ise `CeMalformedPage` bildirir.

## Katman başına test stratejisi {#testing-strategy-per-layer}

| Katman | Duman (typecheck-pass) | Çalıştırma testleri | Özellik testleri | C-SQLite'a karşı diferansiyel |
|--------|------------------------|---------------------|------------------|-------------------------------|
| L0 | ✓ (her VFS yöntemi için kataloglar) | ✓ `memdb_open_write_read.vr` | iskelet hazır, henüz koşum yok | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (tek sayfa); çok sayfalı typecheck-pass düzeyine düşürüldü (yorumlayıcı perf) | günlük yeniden oynatma vektörleri | — |
| L2 | ✓ (varint, yakınlık, harmanlama, …) | ✓ `varint_roundtrip.vr`, `crc32_vectors.vr` | varint gidiş-dönüş | C'ye karşı bayt vektörleri |
| L3 | ✓ | — | iskelet hazır | — |
| L4 | ✓ (işlem kodu başına) | — | — | — |
| L5 | ✓ (SQL özelliği başına) | — | — | C-SQLite'a karşı çapraz gerçekleme SQL diferansiyel fikstürleri |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### Gözlemlenen sonuçları karşılaştırma {#comparing-observed-results}

Diferansiyel karşılaştırıcı iki `RunResult` değeri ve bir karşılaştırma
modu kabul eder. Birebir satırlar sırayı korur. Satır kümesi denkliği
yeniden sıralamaya izin verir ve her satır için aynı çokluğu gerektirir.
Hata sınıfı karşılaştırmaları her iki yürütmenin de beklenen hata sınıfını
bildirmesini gerektirir.

Bir yan etki karşılaştırması için gözlemi `side_effect(changes, last_insert_rowid, pragmas_after)`
ile oluşturun. Her `pragma_state(name, value)` gözlemlenen bir ayarı
kaydeder. Karşılaştırıcı hem sayaçları hem de yinelenen gözlemler dahil
gözlemlenen adları ve değerleri denetler. Bir ayarı değiştirmek, gözlem
sayısı aynı kalsa bile bir uyumsuzluk üretir.

### Kütüphaneyi derleme {#building-the-library}

Standart kütüphane ön derleyicisi seçilen kaynak modülleri denetler ve
yöntem gövdelerini katı VBC ilkesi altında alçaltır. Bir kütüphane
yöntemindeki çözümlenmemiş bir başvuru, çağrıyı bildiren modülde
düzeltilmelidir. Başarısız bir anlamsal denetim kütüphane arşivinin
yayımlanmasını engeller.

## Ayrıca bkz. {#see-also}

- [`core.database`](./database) — Spindle çatı genel bakışı, yetenek
  düzeyleri, bağlantı havuzlama ve genel SQLite API'si.
- [`core.database.postgres`](./database-postgres) — saf Verum PostgreSQL sürücüsü.
- [`core.database.mysql`](./database-mysql) — saf Verum MySQL 8 sürücüsü.
- Katalog adlandırma korkuluğu — her çalıştırmada
  `core/database/sqlite/native/` dizinini dolaşan ve kataloglar içinde
  standart kütüphane adlarının gölgelenmesini önleyen bir CI testi
  (`Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, …).
