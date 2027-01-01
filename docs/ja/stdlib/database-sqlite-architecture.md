---
title: "Loom — SQLite エンジンの詳細解説"
description: "core.database.sqlite.native のレイヤー別アーキテクチャ — VFS から公開 API まで、モジュール単位の内訳、データフロー、およびレイヤー不変条件を解説します。"
status: partial
status_detail: "Ring 5（domain）。ネイティブ SQLite の L0〜L7 レイヤーは、l0_vfs/{clock, file_vfs, locking, memdb_vfs, mock_vfs, registry, shm, vfs_protocol}、l1_pager/{actor, checkpointer, db_header, dst_wrapped_pager, journal/rollback, journal/wal, page_cache, pager, recovery, savepoint, snapshot, vfs_injection, wal_actor_bridge, wal_index, wal_page_arena, wal_pager, wal_reader, wal_state, wal_writer}、l2_record/{affinity, collation, record, strict, type_coercion, varint}、l3_btree/{balance, btree, btree_ops, comparator, cursor, cursor_seek, integrity, overflow, page_layout, record_compare}、l4_vdbe/{affinity_coerce, bindings, cursor_btree_bridge, cursor_btree_dispatch, cursor_table, interpreter, opcode, program, register, ssa/*}、l5_sql/{access_planning, ast, codegen, compile, cost_annotated, lexer, parser/ddl, parser/dml, parser/expr, parser/misc, parser/select, parser/stmt, parser/token_stream, plan_passes, planner, resolver}、l6_session/{connection, sql_value, sqlite_schema_parser, statement, statement_cache, statement_lifecycle}、l7_api/{backup, blob, capability, hook_registry, hooks, pragma_api, transaction, typed_connection}、およびサブシステム alter/{delta, engine, op, validator}、auth/{action, decision, dispatch}、autovacuum_pages_api/{decision, engine, request}、backup/{policy, progress, state}、backup_api/{handle, outcome, request}、bind/{bindset, error, index, param}、bind_pointer/{engine, handle, tag}、builtins/{aggregate_fns, datetime_fns, dispatch, json_fns, json_path, math_fns, meta_fns, numeric_fns, registry, string_fns, window_fns}、busy_timeout/{engine, handler, timeout}、changegroup/{group, ingest, outcome}、changes/{counter, engine, snapshot}、changeset_iter/{apply, iter_state, op}、checkpoint_api/{autoconfig, progress, request}、close_api/{engine, mode, state}、column/{coerce, row, spec, value}、complete/{engine, scanner, state}、concurrency/{busy, deadlock, pool, snapshot, thread_safety}、config/{db_op, engine, global_op, value}、constraints/{conflict, enforce, spec}、context_api/{auxdata, context, result}、create_collation/{needed, outcome, spec}、create_function/{kind, outcome, spec}、cte_api/{clause, definition, materialization}、datetime/{format, instant, iso, julian, modifier}、dbstat/{foreign_key_info, index_info, page_stat, series, table_info}、deserialize/{engine, flags, image}、differential/{case, compare, oracle, result}、distribution/{features, manifest, version}、dst/{bridge, fault, generator, harness, op, oracle, seed}、encryption/{cipher, kdf, key_ring, policy}、errors/{code, engine, message}、exec/{callback, engine, row}、explain/{formatter, query_plan, vdbe_row}、export/{data_dump, restore, schema_dump, value}、ext/{aggregate, fn_flags, hooks, loadable, registry, scalar, window}、file_control/{opcode, request, result}、filename_api/{engine, filename, uri}、finalize/{action, outcome}、free_api/{engine, ptr}、freelist_api/{kind, trunk}、fts5/{helpers, index, merger, posting, query/*, segment, tokenizer/*}、fts5_api/{api, registration}、fts5_ranking_api/{params, score}、full_outer_join_api/{join_kind, pair, plan}、fuzz/{corpus, crash, format, grammar, mutation, wal}、generated_col_api/{spec, storage}、get_table_api/{engine, matrix}、having_clause_api/{reference, rule}、hooks_api/{callback_registry, dispatcher, engine, op, registration}、hot_journal_detector/{signal, verdict}、identifier_quote_api/{classify, style}、incrblob/{engine, error, flags, handle}、index_key_sort_api/{key_column, nulls_policy}、index_variants/{descriptor, estimator, kind}、initialize/{engine, phase}、integer_overflow_api/{arithmetic, policy}、integrity/{engine, error, mode, report}、integrity_walker_api/{finding, walker}、interrupt/{engine, token}、interrupt_deadline/{deadline, engine}、io_methods/{method_set, version}、iter/{collect, cursor, outcome}、journal_header_api/{constants, header}、journal_mode/{mode, semantics, transition}、json1_fn_taxonomy/{entry, kind}、json_each_api/{mode, row_shape}、json_path_api/{path, segment}、json_subtype/{dispatch, tag}、jsonb_binary_format/{element, header}、keyword_api/{engine, table}、keyword_conflict_table/{class_, entry}、limits/{breach, dimension, policy, tracker}、limits_api/{budget, category}、load_extension/{engine, entry_point, policy, request}、lockfile/{region, state, transition}、log/{engine, level, record, sink}、lookaside_allocator_api/{config, stats}、malloc_fault_injection/{engine, schedule}、master_btree_meta/{meta, row}、math_fn_package/{kind, registry}、mem_methods/{engine, stats, vtable}、memdb_vfs_api/{policy, uri}、memory_stats/{counter, engine, release}、mmap_region_api/{policy, region}、mutex/{kind, methods, state}、mutex_assertions/{engine, mode}、next_stmt/{engine, stmt_list}、observability/{exporter, metric, registry, span}、omit_join_ordering/{lattice, reason}、opcode_catalog/{effects, error_codes, metadata, operand_shape}、open_v2/{flags, result, target}、os_init_api/{engine, phase}、overflow_page_api/{chain, layout}、page_struct/{extra, page}、pager_state_machine/{state, transition}、partial_index_api/{applicability, spec}、pcache_api/{cache, engine, page_slot}、pcache_dirty_list/{list, state}、pcache_methods/{engine, flags, vtable}、planner_cost/{cost, explain, join_order, selectivity, stats}、pragma_op_list/{category, names}、pragmas/{config, dispatch, extended, registry}、prefix_like_opt/{pattern, range}、prepare/{flags, request, result}、preupdate_api/{context, value_view}、printf_api/{builder, conv, engine}、prng/{arc4, engine, seed}、progress/{engine, handler, tick}、pushdown_filter_api/{eligibility, target}、query_flattening_rule/{context, rule}、query_invariant_hoist/{dependency, plan}、randomness_api/{engine, request}、rebaser/{config, handle, outcome}、recursive_cte_queue/{mode, queue}、release_memory_global/{engine, request}、result_api/{engine, error, payload}、returning_clause_api/{engine, row, spec}、row_value_api/{compare, shape}、rowid_api/{kind, policy}、rtree_geom/{registration, verdict}、rtree_index_info/{bbox, node}、savepoint_ops_api/{op, stack}、scanstatus_v2/{fetch, flags, reset}、schema_migration_state/{phase, session}、schema_version_api/{counters, engine}、session_api/{handle, op, outcome}、session_attach_api/{mode, session}、shadow_vtab_meta_api/{fts5_family, rtree_family}、shutdown/{engine, phase, subsystem}、sleep_api/{engine, request}、snapshot_api/{handle, op, result}、snapshot_isolation_api/{handle, level}、soft_heap/{engine, limit, pressure}、sorter_api/{engine, pma, state}、sqlar_api/{compress, entry}、stmt_aggregate_api/{callback, lifecycle}、stmt_introspect/{counter, flags, sql_view}、stmt_param_mapping/{form, mapping}、strcmp_api/{compare, glob, like}、subjournal_api/{mark, record}、subprograms/{program, recursion, registry}、table_metadata/{column_info, query}、temp_path/{engine, slot}、test_control/{engine, opcode}、testing/{coverage, differential, dst, fuzz, test_vectors}、threadsafe/{engine, mode}、token_kind_api/{kind, properties}、tokenizer_interface_api/{method, token}、trace/{event, handler, payload}、trace_v1_legacy/{engine, kind}、trace_v2_api/{callback, engine, mask}、trigger_action_api/{event, spec, timing}、two_phase_commit_api/{coordinator, phase}、txn_rollback_ops/{mode, op, outcome}、unique_constraint_api/{constraint, fk_action, kind}、unix_vfs_lock_style/{decision, style}、unlock_notify/{engine, request}、update_from_api/{source, spec}、upsert_api/{action, clause, target}、utf16_codec/{byte_order, codec}、vacuum_into_api/{mode, spec}、value_api/{datatype, engine, value}、value_dup_api/{handle, registry}、vdbe_register_model/{cell, flags, kind}、verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}、version_api/{compile_option, engine, identity}、vfs_api/{entry, registry}、vfs_xshm_methods/{lock_op, method}、view_variants_api/{scope, spec}、virtual_column_api/{kind, spec}、vtab_collation/{engine, lookup}、vtab_in/{mode, registry}、vtab_module/{method_set, version}、wal2_mode_api/{engine, slot}、wal_frame_layout/{constants, file_header, frame_header}、walblock/{engine, mode, result}、where_clause_term_api/{clause, operator, term}、where_loop_cost_model/{logest, loop_}、win32_vfs_paths/{kind, prefix}、window_partition_api/{boundary, runner}、xfilter_argv_api/{frame, slot}、affinity_matrix_api/{affinity, classify}、alter_table_api/restriction、attach_detach_api/{directive, engine}、authorizer_api/{decision, engine}、bind_blob_v2/{engine, spec}、bind_parameter_api/{descriptor, table}、bind_text_v2/{engine, spec}、bind_zeroblob/{engine, spec}、bitvec_api/{bitvec, node}、bitvec_test_api/{bitvec, harness}、btree_cell_parse_api/{cell_kind, parsed}、changeset_apply_policy/{flags, policy}、changeset_op_codes/{conflict, row_op}、checkpoint_frame_range/{range, session}、cksm_file/{engine, status}、client_data/registry、collation_policy_api/{compare, policy}、column_origin/{engine, info}、column_text16/{engine, view}、commit_phasetwo/{engine, phase}、compile_option_detail/{category, flags}、create_table_default_cols/{implicit, infer}、cross_db_ref_api/{reference, resolver}、csv_vtab_api/{options, schema}、cursor_hint_codes/{flag, hint}、database_file_object/{handle, registry}、db_handle/{engine, handle}、db_release_memory_api/{engine, lookaside}、dbpage_vtab_api/{row, write_guard}、declare_vtab_api/{declaration, engine}、default_value_api/{current_marker, form}、deferred_fk_api/{constraint_mode, violation_set}、destructor_api/{engine, kind}、double_quoted_string_api/{context, resolver}、drop_modules/{keep_list, plan}、eqp_node_emitter/{node, render}、exec_row_callback/{row, verdict}、explain_opcode_dump/{formatter, row}、expr_const_folding/{classify, level}、expr_decorrelation/{eligibility, position}、expr_index_api/{expr_key, spec}、expr_precedence_api/{level, op}、extended_codes/{engine, state}、access_flags、iocap_flags、lock_modes、shm_flags、sync_flags、aggregate_context_api/slot、aggregate_window_fn_api/hook、application_id_pragma/field、auto_vacuum_pragma/mode、autoincrement_register_api/register_、automatic_index_pragma/gate、backup_attach_api/init_spec、between_op_api/rewrite、bind_clear_api/engine、bind_parameter_count_api/count、bind_parameter_index_api/lookup、bind_parameter_name_api/reverse、bind_pointer_destructor_api/slot、bloom_filter_api/spec、btree_balance_invariant/invariant_、btree_balance_strategy/strategy、btree_seek_op_codes/op、busy_retry_policy/schedule、cache_size_pragma/size、carray_vtab_api/vtab、case_sensitive_like_pragma/pragma_、case_when_api/shape、cell_size_check_pragma/gate、char_fn_api/fn_、check_tri_valued_api/verdict、clear_bindings_api/clear、column_count_api/count、column_decltype_api/decltype、column_origin_name_api/trace、column_type_api/type_、compile_options_pragma/flags、compound_select_api/op、concat_ws_fn/fn_、conflict_clause_api/action、data_count_api/probe、data_version_pragma/reading、date_modifier_grammar/modifier、db_cacheflush_api/flush、db_filename_api/lookup、db_readonly_api/check、db_release_memory_per_conn_api/release、dbpage_writeguard_api/guard、dbstatus_op_codes/op、declared_type_parser_api/parsed、defer_foreign_keys_pragma/gate、drop_modules_keepset_api/keepset、drop_view_api/spec、error_offset_api/offset、error_str_api/table、expanded_sql_api/forms、expr_affinity_resolver/node、expr_collation_carry/rule、expr_in_subquery_api/strategy、fk_trigger_interaction/phase、fkey_check_api/row、float_literal_guard/guard、foreign_keys_pragma/gate、format_fn/spec_、freelist_count_pragma/reading、fts5_auxiliary_api/method、fts5_offsets_fn_api/auxdata、generate_series_vtab/series、glob_pattern_api/pattern、hash_api/table、iif_three_arg_fn/fn_、incremental_vacuum_api/step、index_hint_api/hint、index_scan_hint_api/flag、insert_on_conflict_api/verb、journal_mode_pragma_api/mode_、journal_mode_transition/action、journal_size_limit_api/limit、json_group_array_fn/agg、json_group_object_fn/agg、json_patch_merge_api/rule、json_tree_vtab_api/walker、keyword_check_api/table、legacy_alter_table_pragma/gate、legacy_file_format_pragma/gate、like_escape_clause_api/clause、limit_clause_validator/clause、locking_mode_pragma/gate、lookaside_two_size_api/pool、mmap_size_pragma/size、mutex_class_api/classes、nocase_ascii_fold/fold、nocase_icu_compat_api/policy、null_op_api/ops、null_safe_compare_op_api/ops、nullif_coalesce_api/fn_、numeric_affinity_coerce_api/coerce、numeric_literal_parser_api/literal、octet_length_fn/fn_、online_backup_rate/pacing、open_v2_flags_api/flags、order_by_term_api/term、page_cache_sizing_api/cache_size、page_count_pragma/reading、page_write_back_budget_api/budget、pragma_analysis_limit_api/limit、pragma_foreign_keys_toggle/toggle、pragma_mmap_size_api/setting、pragma_optimize_api/mask、pragma_query_only_api/toggle、pragma_synchronous_mode/mode、prepare_tail_api/walker、prepare_v3_flags_api/flags、progress_handler_api/handler、query_only_pragma/gate、random_bytes_stream_api/stream、random_vtab_api/fn_、read_uncommitted_pragma/gate、readonly_db_detect/reason、readonly_shm_mode_api/mode、recursive_trigger_pragma/gate、regexp_fn_api/hook、result_subtype_api/subtype、returning_clause_shape/output、scan_direction_api/direction、scanstatus_v2_op_codes/op、schema_cookie_api/cookie、secure_delete_api/mode、secure_delete_pragma/gate、serial_type_api/kind、set_authorizer_codes/codes、shared_cache_api/state、snapshot_get_open_api/snap、soft_int_api/engine、sorter_config_api/config、sqlite3_str_builder_api/builder、sqlite_db_config_op/op、sqlite_version_fmt/version、stat1_schema_api/row、stat4_sample_api/sample、stat4_sample_blob/shape、stmt_busy_api/state、stmt_expired/engine、stmt_isexplain_api/probe、stmt_readonly_api/classify、stmt_status_op_codes/op、string_agg_fn/agg、subquery_coroutine_api/coroutine、subquery_materialization_api/strategy、synchronous_pragma/level、system_errno_api/probe、temp_store_policy/store、temp_store_pragma/store、text_to_int_strict_api/parse_、total_changes64_api/counters、trace_v2_payload_api/payload、trigger_recursion_limit/gate、truncate_optimization/eligibility、txn_state_api/state、union_all_flatten_api/rule、unixepoch_fn/fn_、update_hook_payload/event、uri_param_decode_api/decoder、user_version_pragma/field、utf8_validator/validator、vacuum_truncate_api/plan、value_frombind_api/probe、value_pointer_type_api/retrieve、vdbe_subprogram_api/frame、vfs_xcurrenttime_api/clock、vfs_xrandomness_api/method、vfs_xsleep_api/request、vtab_constraint_ops/op、vtab_distinct_api/mode、vtab_in_first_next_api/iter、vtab_nochange_api/detect、vtab_overload_function_api/request、vtab_rename_api/outcome、vtab_savepoint_methods/methods、vtab_update_api/op、wal_autocheckpoint_pragma/setting、xfilecontrol_opcodes/op、xshm_barrier_doc/memory_order、zeroblob_fill_api/region、profiler/{nodestat, opstat, report, session}、rbu/{handle, outcome, progress, stage}、recover/{config, handle, outcome, stats}、replication/{frame, lag, protocol, role, stream}、result_codes/{changeset, checkpoint, function, vtab}、rtree/{bbox, node, query, split, tree}、session/{apply, change, combinator, patch, recorder}、shadow_tables/{autoindex, master, sequence, temp}、sql_render/{expand, literal, normalize}、statistics/{analyze, histogram, selectivity, stat1}、status/{counter, database, kind, process, stmt}、stmt_cache/{cache, entry, key, policy}、test_vectors/{btree_cell, record_encoding, varint, wal_checksum}、text_encoding/{bom, detect_encoding, kind}、triggers/{fire, spec, store}、txn/{autocommit, engine, state}、uri/{decode, params, parser}、vacuum/{engine, incremental, mode, relocator}、views/{spec, store}、vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}、vtabs/{csv, dbstat, fts5/*, generate_series, index_info, json_each, pragma_table, protocol, registry, rtree/*}、wal_index/{hash, header, reader, state}、window_frame_api/{exclude_clause, frame_bound, frame_spec, frame_unit} にわたってインタープリタ適合性カバレッジを持ちます。完全なマルチページ・ページャ永続化、ライブディスク復旧、およびエンジン横断の SQL 差分検証は引き続き部分的です。"
sidebar_position: 2
locale: "ja"
canonicalId: "stdlib/database-sqlite-architecture"
canonicalSha256: "d1e042254458a10c"
slug: "/ja/docs/stdlib/database-sqlite-architecture"
---

# Loom — SQLite エンジンの詳細解説 {#loom-sqlite-engine-deep-dive}

このページは、[`core.database`](./database)
の高レベルな概要を補完し、`core/database/sqlite/native/l*`
配下のすべてのモジュールをレイヤーごとに詳しく解説します。カタログ表層ではなく、エンジン自体の全体像を把握する際の読み順としてご活用ください。

設計は L0 から L7 までの 8 つのレイヤーに分割されており、2
つの厳格なルールに従います。各レイヤーは自身より下位のレイヤーのみに依存すること、そして各レイヤーは上位に対してちょうど
1 つの安定した境界を持つことです。カタログはエンジンの *横*
に位置します。つまり、呼び出しチェーンの一部ではなく、対応する機能を担当するレイヤーによって消費される型付き仕様です。

レイヤー分割は次のとおりです（外部リファレンスを参照せずに済むよう、ここに要約します）。

| レイヤー | 責務 | 上位レイヤーへの契約 |
|---|---|---|
| L0 | VFS — ファイルの open / pread / pwrite / fsync / lock | 仮想ファイル上のバイト単位のページ I/O |
| L1 | ページャ — ページキャッシュ、ジャーナルモード（ロールバックまたは WAL）、CRC | チェックサム保証付きの型付き `PageFrame` ハンドル |
| L2 | レコードコーデック — varint、カラムナレイアウト、型親和性 | `SerialType` ヘッダコーデック + 親和性/照合順序ルール |
| L3 | B-tree — インデックスページ、バランシング、範囲スキャン | `Btree` + `BtreeCursor` + セル/ページレイアウトヘルパー |
| L4 | VDBE — バイトコードインタプリタ、レジスタファイル | `Opcode` ストリーム（`VdbeProgram`） → 行ストリーム |
| L5 | コンパイラ — SQL → VDBE プログラム | SQL `Text` からの `VdbeProgram` |
| L6 | セッション — マルチステートメント状態、セーブポイント、フック | セッションスコープの `SqliteNativeConnection` ビュー |
| L7 | 公開 API — `Database`、`PreparedStatement` | すべてのユーザーがバインドする公開面 |

## 俯瞰図 {#bird-s-eye}

```text
                ┌──────────────────────────┐
                │  L7  公開 API            │  Database, PreparedStatement
                │     (ファサード)         │  open_*, query_*, transaction
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────────┐
                │  L6  セッション              │  SqliteNativeConnection, SchemaCache,
                │     (接続単位の状態)         │  L4 カーソルとの橋渡し
                └──────────────┬───────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L5  SQL フロントエンド  │  lexer→parser→AST→resolver
                │ (テキスト→バイトコード)  │  →planner→codegen
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L4  VDBE                │  VdbeProgram, Register,
                │   (バイトコード VM)      │  カーソルテーブル
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L3  B-tree              │  Cursor, Page, Balance,
                │ (キー付きページ群)       │  オーバーフローチェーン
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L2  レコード            │  Varint, 型親和性,
                │   (行コーデック)         │  照合順序, strict モード
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L1  ページャ            │  Actor, ページキャッシュ,
                │   (永続ページ群)         │  WAL + ロールバックジャーナル
                └────────────┬─────────────┘
                             ▼
                ┌──────────────────────────┐
                │  L0  VFS                 │  VfsProtocol, MemDb,
                │     (生バイト列)         │  Posix, Mock, ロック, shm
                └──────────────────────────┘
```

「公開面は何か」を知るには上から下へ、「INSERT
は実際に何をするのか」を知るには下から上へ読み進めてください。本ドキュメントの残りの部分では、保証が積み上がる順序に沿って、下位レイヤーから上位レイヤーへと順に解説します。

## クイックスタート {#quick-start}

L0 インメモリ VFS（`memdb_vfs`）を L2 varint エンコーディング（`varint`）および SQLite §3.1 型親和性推論（`affinity`）と組み合わせて直接試せます：

```verum
mount core.collections.list.List;
mount core.database.sqlite.native.l0_vfs.memdb_vfs.{
    open_memory_rwc, memdb_write, memdb_read, memdb_size, memdb_close,
};
mount core.database.sqlite.native.l2_record.varint.{encode, decode};
mount core.database.sqlite.native.l2_record.affinity.{Affinity, infer_affinity};

fn main() {
    // L2: 64 ビット rowid の varint をエンコードし、SQLite のカラム親和性を推論する。
    let wire = encode(16384_i64);
    let (decoded, consumed) = decode(wire.as_slice(), 0).unwrap();
    assert_eq(decoded, 16384_i64);
    assert_eq(consumed, wire.len());
    assert(infer_affinity("VARCHAR(255)") is Affinity.Text);
    assert(infer_affinity("BIGINT") is Affinity.Integer);

    // L0: エンコードした varint をインメモリ VFS ファイルへ書き込み、読み戻す。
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

## L0 — 仮想ファイルシステム {#l0-virtual-filesystem}

**責務。**
オペレーティングシステムを最小限の永続バイトストレージプロトコルの背後に隠蔽します。L0
より上位のすべては、`VfsProtocol`
とのみ対話します。このレイヤーはページ、トランザクション、SQL
について一切関知せず、ファイルとバイト列のみを扱います。

**`core/database/sqlite/native/l0_vfs/` 内のモジュール**

| ファイル | 目的 |
|---|---|
| `vfs_protocol.vr` | `VfsProtocol` プロトコル定義（`open`/`delete`/`access`/`full_pathname`/`random_bytes`/`current_time`/`get_last_error`/`sleep_us`）、および `OpenFlags` ビットフィールド、`AccessKind` 列挙型、`VfsError` |
| `file_vfs.vr` | プラットフォームアダプタを支える共有同期ファイルベース VFS 実装 |
| `posix_vfs.vr` | Linux および macOS バックエンド（`@cfg(any(target_os = "linux", target_os = "macos"))`）。`core.sys.common` およびプラットフォームのシステムコール/`libSystem` モジュール上で `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` を再エクスポート |
| `win32_vfs.vr` | Windows バックエンド（`@cfg(target_os = "windows")`）。`file_vfs.{FileVfs as Win32Vfs, DatabaseFile as Win32File}` を再エクスポート |
| `memdb_vfs.vr` | `:memory:` データベースおよび DST 実行向けの純粋な RAM 実装。ページ境界にアラインされたチャンクストア。決定論的 |
| `mock_vfs.vr` | フォールトインジェクションバックエンド（`inject_crash_after_fsync`、`inject_partial_write`、`set_disk_full_after`、`power_cycle`、`num_blobs`）— 決定論的シミュレーションテストで使用 |
| `locking.vr` | SQLite の 5 状態ファイルレベルロックステートマシン（UNLOCKED → SHARED → RESERVED → PENDING → EXCLUSIVE）と、既知のバイトオフセット `PENDING_BYTE = 0x40000000`、`RESERVED_BYTE = 0x40000001`、`SHARED_FIRST = 0x40000002`、`SHARED_SIZE = 510` |
| `shm.vr` | リージョンマッピングとアドバイザリロックを備えたプロセスローカルの WAL インデックスセグメント |
| `clock.vr` | `xCurrentTime` / `xCurrentTimeInt64` の公開面。カタログ `vfs_xcurrenttime_api` を参照 |
| `registry.vr` | 名前付き VFS レジストリ（`sqlite3_vfs_register`）。オープン時に VFS チェーンを解決 |
| `mod.vr` | 公開再エクスポート |

`ShmSegment.map(index, size, extend)` は 32 KiB
リージョンの可変スライスを返します。新しいリージョンはゼロ埋めされます。スライスがスコープを抜けた後、同じインデックスを再度マッピングすると、そのスライス経由で書き込まれたバイト列を参照できます。存在しないインデックスを
`extend=false` で指定すると `NotFound`
を返します。どちらのセグメント実装もリージョンをプロセスメモリ内に保持します。`MappedFileShm`
は VFS パスも記録します。

**上位境界。** `SqliteFile`（オープンされたファイルハンドル）と `VfsProtocol`
インスタンス。L1 は接続のオープン時に両方を取得し、接続の生存期間中保持します。

**不変条件。**
- ファイルハンドルは自身の VFS インスタンスより長く生存することはありません。
- ロック遷移は `locking.vr` の線形シーケンスに従います。不正なジャンプ（例:
  `SHARED → EXCLUSIVE` への直接遷移）は
  `Result.Err(VfsError { kind: InvalidArgument, ... })` を返します。
- `xRandomness`
  は本番利用において非決定論的なバイト列を生成する必要があります。カタログ
  `vfs_xrandomness_api` はソースを品質別に分類しており、本番の `PosixVfs`
  はモックや低品質のエントロピーを拒否します。

**ランタイムスモークチェック。**
- `memdb_open_write_read` — インメモリファイルを開き、オフセット 0 とオフセット 4096 に 128 バイトを書き込み、両方を読み戻してバイト単位で完全一致を検証したうえでクローズします。

## L1 — ページャ（アクター） {#l1-pager-actor}

**責務。** 生のバイトストレージを永続的かつトランザクショナルな *ページ*
へと変換します。ページキャッシュ、WAL
またはロールバックジャーナル、およびチェックポイントループを所有します。L1
より上位のすべてが見るのはページであり、バイト列ではありません。

**`core/database/sqlite/native/l1_pager/` 内のモジュール**

| ファイル | 目的 |
|---|---|
| `pager.vr` | 公開面 — `PageFrame`、`pager_read`、`pager_write`、`pager_flush`、`pager_commit`、`pager_write_sync`、`pager_close` |
| `actor.vr` | ページャは監視付きアクターとして動作します。並行リーダーはスナップショットを共有し、書き込みはメールボックスを通じて直列化されます |
| `page_cache.vr` | 所有権付きページバッファの LRU キャッシュ。世代スタンプにより古いエントリを無効化します。ピン留めされたページと現在のダーティページは、解放可能になるまで常駐します。 |
| `db_header.vr` | 100 バイトの SQLite データベースファイルヘッダ（`magic`、`page_size`、`file_change_counter`、`database_size`、`freelist_trunk`、オフセット 68 の `application_id`、オフセット 60 の `user_version` など）。オフセットはカタログ `application_id_pragma` および `user_version_pragma` に対応します |
| `recovery.vr` | 接続オープン時のホットジャーナル検出とロールバック。`hot_journal_detector` カタログを参照 |
| `checkpointer.vr` | WAL モードのチェックポイントループ。メールボックスの深さによるバックプレッシャーを備えた兄弟アクターとして動作します |
| `savepoint.vr` | ページャ内部での SAVEPOINT / RELEASE / ROLLBACK TO の管理 |
| `snapshot.vr` | sqlite3_snapshot_get / _open の実装。`snapshot_get_open_api` に接続 |
| `wal_index.vr` | インメモリ `.shm` WAL インデックスのハッシュセクション、二重コピーヘッダ、リーダーマーク、および有界バックフィル追跡 |
| `wal_page_arena.vr` | WAL ページバッファ向けの世代タグ付き `PageSlab` アリーナおよび `PageHandleMap` |
| `wal_reader.vr` | スナップショット制限付きの WAL フレーム検索およびチェックサム検証 |
| `wal_state.vr` | WAL のフレーム数、ソルト、およびバックフィルの状態遷移 |
| `wal_writer.vr` | WAL フレームの追記、`WalIndex` へのコミット公開、ソルト回転を伴うリセット、および切り詰め |
| `wal_pager.vr` | read-your-writes バッファリング、凍結されたリーダースナップショット、およびベースページャへの `CheckpointMode` ドレインを組み合わせた WAL バックドページャ |
| `wal_actor_bridge.vr` | ページャアクタープロトコル配下で `WalPager` を公開する `WalPagerActor` メッセージブリッジ（`wal_pager_apply`、`wal_pager_apply_batch`） |
| `dst_wrapped_pager.vr` | スケジュール駆動のフォールトインジェクタ `DstWrappedPager`（`FaultDiskFull`、終端 `FaultPowerLoss`）およびクラッシュ後再オープンフック |
| `vfs_injection.vr` | ページャオープン時にバッキング VFS を選択するための `VfsInjection` ファクトリ（`ViMemory`、`ViPosixFile`、`ViDstWrapped`） |
| `journal/wal.vr` | WAL チェックサムおよびワイヤフォーマット。32 バイトのファイルヘッダに続いて各フレームが並び、各フレームは 24 バイトのヘッダと 1 ページ分のデータで構成されます。 |
| `journal/rollback.vr` | ロールバックジャーナルのレイアウト — `journal_header_api` に従ってエンコード |
| `mod.vr` | 公開再エクスポート |

`native.encryption.cipher` のページ暗号化は 32 バイトの鍵を使用します。AES-256-GCM
および ChaCha20-Poly1305 は 12 バイトのノンス、暗号化されたページバイト列、および 16
バイトの認証タグをエンコードします。復号は、誤った鍵または改ざんされたタグに対して
`CeAuthFailure` を返し、ノンスとタグを収容できないほど短いフレームに対しては
`CeMalformedPage`
を返します。暗号化はページ番号からノンスを導出します。同じ鍵で同じページを書き換えるとノンスが再利用されるため、これらのコンストラクタはそのような書き換えに対して新しい鍵を要求します。

**ページアクセス。** `pager_read` は所有権を持つ `PageFrame`
を返します。フレームを検査するには `page_number()`、`bytes()`、および `is_dirty()`
を使用します。ページを置き換えるには、`PageFrame.new(number, data)` を `pager_write`
に渡します。書き込みは `pager_flush` または `pager_commit`
の実行時にデータベースファイルへ到達します。

**不変条件。**
- 読み取りから返されたフレームは自身のページイメージを所有します。後続のキャッシュ置換やチェックポイントによっても、そのフレーム内のバイト列は保持されます。
- WAL マジック値は、2 つのローリング 32
  ビット和に対するリトルエンディアンまたはビッグエンディアンの入力ワードを選択します。リカバリはファイルヘッダの最初の
  24 バイトを検証し、続いて各フレームヘッダの最初の 8
  バイトとそのページ内容を検証します。再開されたライターは、最後に検証されたコミット位置から処理を再開します。[SQLite WAL ファイルフォーマット](https://www.sqlite.org/fileformat2.html#walformat)
- ホットジャーナル検出は、すべてのオープン時に最初の読み取りよりも前に実行されます。

**挙動を規定するカタログ。**
`pager_state_machine`、`mmap_region_api`、`checkpoint_frame_range`、`journal_mode_pragma_api`、`wal_index`、`walblock`、`subjournal_api`。

## L2 — レコードコーデック {#l2-record-codec}

**責務。** SQLite
の行レコード形式をエンコード/デコードします。バイト列を読み取って型付きレジスタ値のリストを生成し、それを書き戻します。

**`core/database/sqlite/native/l2_record/` 内のモジュール**

| ファイル | 目的 |
|---|---|
| `record.vr` | レコードヘッダのパーサ/ビルダー。varint プレフィックス付きの型コードに続いて生ペイロードバイト列を配置 |
| `varint.vr` | SQLite varint コーデック（1〜9 バイト、最上位ビット継続）。`varint_roundtrip.vr` において C-SQLite ベクタに対する往復テストを実施済み |
| `affinity.vr` | 型親和性分類器（TEXT / NUMERIC / INTEGER / REAL / BLOB）。カタログ `affinity_matrix_api` に対応 |
| `type_coercion.vr` | 親和性駆動の暗黙変換（算術演算向けの TEXT→NUMERIC、連結向けの INTEGER→TEXT）。7 方向分類器 |
| `collation.vr` | `Collation` レコード構造体（`CollationKind`、`UserCollationFn`、`CollationRegistry`）。BINARY、NOCASE、RTRIM を標準搭載 |
| `strict.vr` | STRICT テーブルのカラム型強制。宣言された型に一致しない値を拒否 |
| `mod.vr` | 公開再エクスポート |

**上位境界。** `SerialType`、`RecordError`、`encode_record_header`、および
`decode_record_header`（加えて varint、親和性、照合順序、および strict 型分類器） —
L3 および L4 は B-tree セル内のレコードペイロードを格納・デコードします。

**不変条件。**
- 往復変換: すべての有効な `List<SerialType>` に対して
  `decode_record_header(encode_record_header(ts))` が `ts`
  を復元します（L2 レコードプロパティスイートでカバー）。
- Varint は 9
  バイトを超えるエンコーディングを生成せず、正規の最小長より短くなることもありません。
- Strict
  モードは、親和性変換によって値が変化してしまう場合に限り、その値を拒否します。

**挙動を規定するカタログ。**
`serial_type_api`、`affinity_matrix_api`、`numeric_affinity_coerce_api`、`collation_policy_api`、`text_to_int_strict_api`。

## L3 — B-tree {#l3-b-tree}

**責務。** ページを順序付きキー構造に編成します。前方スキャン / 後方スキャン /
キーによるシークを行うカーソルと、挿入/削除時にページを分割・結合するバランシングアルゴリズムを所有します。

`core/database/sqlite/native/l3_btree/` 内の主要モジュール:

| ファイル | 目的 |
|---|---|
| `comparator.vr` | 符号付き 64 ビット rowid を比較し、1 ページ上のキーまたはその挿入位置を特定 |
| `btree.vr` | 公開非ジェネリック `Btree` 面 — `btree_new`、`btree_root_page` |
| `btree_ops.vr` | 実体化された `PageStore` ページに対する高レベル操作 `btree_seek`、`btree_insert_at_cursor`、および `btree_delete_at_cursor` |
| `cursor.vr` | `BtreeCursor` — `cursor_new`、`cursor_root`、`cursor_is_valid`、`cursor_is_at_end`、`cursor_depth`、`cursor_current_page`、`cursor_current_cell`（行の読み書きブリッジ `op_insert`/`op_delete`/`op_column`/`op_rowid` は `l4_vdbe/cursor_btree_bridge.vr` に配置） |
| `cursor_seek.vr` | ルートからリーフへの降下、二分セル探索、およびページツリーの前後ナビゲーション |
| `page_layout.vr` | 4 種類のセル形式のページフォーマット: leaf-table (0x0D)、interior-table (0x05)、leaf-index (0x0A)、interior-index (0x02) |
| `balance.vr` | `btree_balance_strategy` に基づく 3 戦略バランサ（Quick / Deeper / Nonroot） |
| `overflow.vr` | セルペイロードのオーバーフローチェーン。min/max-local しきい値は仕様の計算式に一致 |
| `record_compare.vr` | SQLite のストレージクラス順序に従う Binary、NOCASE、RTRIM、および DESC レコード比較器 |
| `integrity.vr` | B-tree ページの構造チェックおよび独立したフリーリストチェーンチェック |
| `mod.vr` | 公開再エクスポート |

`check_page(page_no, page_bytes, page_start)`
は、切り詰められたヘッダやポインタ配列、不正なヘッダオフセット、または宣言されたコンテンツ領域外のセルポインタに対してページ番号を報告します。未知のページタイプは生バイト値を保持します。ポインタ配列はキー順であるため、その物理オフセットは増加することも減少することもあります。`check_tree`
は指定されたルートページを検査します。`check_freelist`
はフリーリストのトランクチェーンをたどり、その個数と宣言された長さを比較します。

**上位境界。** `BtreeCursor` — B-tree
内部の状態付き位置情報であり、カーソルヘルパー関数および L4 ブリッジ経由を除いて VDBE からは不透明です。

`binary_search_cells`
は、ソート済みページのセル数、ターゲット、および指定インデックスのセルキーを読み取るコールバックを受け取ります。一致した場合はそのインデックスと
`Equal` を返します。一致しない場合は、より大きい最初のセルのインデックスと `Greater`
を返すか、カーソルが末尾を超える場合はセル数と `Less`
を返します。空のページはインデックス 0 と `Less` を返します。

`materialize_page(bytes, db_header_offset, budget)` は 1 つの B-tree
ページ上のセルを読み取ります。データベースヘッダの値を用いて
`compute_local_payload_budget(page_size, reserved)` で `budget` を構築します。ページ
1 にはオフセット 100 を、その他のページには 0
を使用します。コーデックは指定されたジオメトリを検証し、各物理ページ末尾の予約バイトを保持します。

`op_column`
はカーソルのページストアを通じて、選択されたテーブルまたはインデックスのレコードを読み取ります。オーバーフローページをたどり、予約トレイラバイトを尊重し、データベースヘッダの
UTF-8、UTF-16LE、または UTF-16BE
エンコーディングでテキストをデコードします。格納された SQL `NULL` はどのカラムでも
null のままとなります。テーブルセルの符号付き行識別子を読み取るには `op_rowid`
を使用します。ページの欠落、不正なレコード、無効なカーソル位置はカーソルエラーを返します。

`serialize_page`
は実体化されたページを元のページサイズで再パックします。オーバーフローペイロードを持つセルの場合、実体化されたセルにはそのページに格納されたバイト列と、最初のオーバーフローページへの
4
バイトポインタが含まれます。レコードの残りを読み取るにはオーバーフローチェーンをたどる必要があります。ローカルペイロード長の選択は、B-tree
ページタイプと使用可能ページサイズの両方に依存します。[SQLite B-tree ページフォーマット](https://www.sqlite.org/fileformat2.html#b_tree_pages)

ルートは高さが変化しても既存のページ番号を維持します。`apply_balance_decision`
は成長時に B-tree
の内容を割り当てられた子ページへ移動します。データベースが予約領域を使用する場合は、移動先のページバッファを指定してください。縮小時には、この操作はルートの唯一の子をたどります。その内容がルートに収まる場合、結果には置換後のルートと回収対象の子ページ番号が含まれます。収まらない場合、結果にはページ変更が含まれません。返された書き込みと回収は、ページャのトランザクション内でまとめて適用する必要があります。ページ
1
のデータベースヘッダと既存のページトレイラは物理的な位置に留まります。チェックサムや認証済みトレイラを保守する
VFS 拡張は、それらのトレイラに必要な変更をすべて所有します。

VDBE カーソル操作 `op_insert` および `op_delete`
は、実体化されたリーフのエンコード済みセルを書き込みます。挿入には SQLite
のオンページ形式の完全なセルが必要です。ページを置き換える前に、ライターはそのジオメトリ、カーソル位置、および結果の空き容量を検証します。ページ
1
はデータベースヘッダを保持し、すべてのページは予約トレイラを保持します。分割、兄弟ページ、親セパレータの更新、またはオーバーフローチェーンの変更を必要とする操作はエラーを返し、格納済みページを変更せずに残します。

B-tree 設計には以下の不変条件があります。
- B-tree の深さは `log_minfanout(table_size)` を超えません。
- `balance()` 後、すべてのリーフページは min-local
  以上の充填率を持つか、またはルートページです。
- オーバーフローチェーンは非巡回的です（`l3_btree/overflow.vr` で検査）。
- セル順序は全順序です: ページの照合順序に従い `key(cell[i]) < key(cell[i+1])`
  が成り立ちます。

**挙動を規定するカタログ。**
`btree_balance_invariant`、`btree_balance_strategy`、`btree_cell_parse_api`、`btree_seek_op_codes`、`overflow_page_api`、`master_btree_meta`、`integrity_walker_api`、`bloom_filter_api`。

## L4 — VDBE {#l4-vdbe}

**責務。** L5 が出力したバイトコードプログラムを実行します。これはレジスタ SSA
仮想マシンであり、`core/database/sqlite/native/l4_vdbe/opcode.vr`
がその命令セットを定義します。

**`core/database/sqlite/native/l4_vdbe/` 内のモジュール**

| ファイル | 目的 |
|---|---|
| `program.vr` | コンパイル済み `VdbeProgram` コンテナ — オペコード配列、定数プール、パラメータマップ、カーソル記述子 |
| `opcode.vr` | `Opcode` 列挙型。各バリアントはオペランドレジスタ/ジャンプ先をインラインでエンコードして保持 |
| `register.vr` | `Register` 値型 — `RNull` / `RInt(Int64)` / `RReal(Float64)` / `RText(Text)` / `RBlob(List<Byte>)` / `RRowId(Int64)` |
| `cursor_table.vr` | ステートメント単位のカーソルテーブル — `cur_idx` でインデックス付けされた N 個のスロット。`cursor_table.vr` を介して L3 カーソルへ橋渡し |
| `cursor_btree_bridge.vr` | L3 `PageStore` 上のページバックド VDBE カーソル操作（`op_open_read`、`op_rewind`/`op_next`/`op_last`/`op_prev`、`op_rowid`、`op_column`、`op_seek`、`op_insert`、`op_delete`） |
| `cursor_btree_dispatch.vr` | `CskBtree` を `PageStore` へ、`CskEphemeral` を行ストアへルーティングするデュアルバックエンド・カーソルディスパッチャ（`dispatch_rewind`、`dispatch_column`、`dispatch_next`、`dispatch_rowid`） |
| `interpreter.vr` | ステップベースのフェッチ・デコード・実行ループ。`step(&mut VdbeState) → StepResult` は `Done` / `Row` / `Yield` / `ExecError` を返す |
| `optimizer.vr` | バイトコードレベルのピープホール最適化。現在は非活性 |
| `mod.vr` | 公開再エクスポート |

`ABS` は整数引数と実数引数のストレージクラスを保持します。テキストおよび BLOB
の場合は 10
進プレフィックスを読み取って実数を返します。数値プレフィックスのない引数は `0.0`
を返します。SQL NULL は NULL を生成します。`-9223372036854775808`
の絶対値は符号付き整数の範囲を超えるため、ステートメントは `integer overflow`
を報告します。

`min` および `max` のスカラー形式は、いずれかの引数が NULL の場合に NULL
を返します。これらは数値、テキスト、BLOB を SQLite
のストレージクラス順で比較します。整数と実数の比較では 64
ビット整数全体が保持されます。値が等しいと判定された場合、`min`
は最後の引数を、`max` は最初の引数を採用します。たとえば、`min(7, 7.0)`
は実数を返し、`max(7, 7.0)` は整数を返します。

`builtins.string_fns` のスカラー関数は、符号付き 64
ビット範囲全体を保持します。`-9223372036854775808`
を保持する整数レジスタに対して、`sql_quote` は 10 進テキストを返し、`length`
はマイナス記号を含めて 20 を返します。`builtins.datetime_fns` では、`date_fn` は西暦
0 年の前年を `-0001` としてレンダリングします。`strftime` の `%Y` 書式は 4
文字幅の中に符号を数え、その年を `-001` としてレンダリングします。`%s` と
`unixepoch` はどちらも `1969-12-31 23:59:59.750` に対して `-1` を返します。

独立した `ssa.builder` モジュールは、型付き命令から制御フローグラフを構築します。値
ID の 0 は予約されており、最初の新規値は ID 1 を持ちます。値は `id()` と `kind()`
を通じて自身の ID と宣言された種別を公開します。`SsaProgram.value_count()` は次の値
ID を返します。ブロックはそのエントリに phi 命令、本体に通常命令、そして 1
つの終端命令を受け入れるため、空のブロックは `total_instr_count()` に 1
命令として寄与します。

`Cfg.try_get_mut(id)` はグラフ外のブロックに対して `None` を返します。`get(&id)` と
`get_mut(&id)`
は既存のブロックを必要とします。ビルダーのファイナライズ時に各後続ブロックを検査し、先行ブロックリストを計算します。これらは
`prog.graph().get(&id).predecessor_count()` と `predecessor_at(index)`
を通じて読み取ります。

`ssa.dominator.build_dom_tree(prog.graph())`
は現在の終端命令を読み取り、エントリから後続エッジをたどります。到達可能なブロックは自身を支配します。`immediate_dominator(&id)`
はエントリ、到達不能ブロック、または未知の ID に対して `None` を返します。`id`
があるブロックの到達可能な先行ブロックのいずれかを支配し、かつそのブロック自体を厳密に支配しない場合、そのブロックは
`frontier_of(&id)`
に現れます。バックエッジによってループヘッダが自身のフロンティアに含まれることがあります。到達不能ブロックおよび未知の
ID は空のフロンティアを持ち、どのブロックも支配しません。

独立した SSA オプティマイザ `ssa.optimizer.optimize_ssa(&mut prog)`
は、両パスとも編集回数ゼロを報告するまでデッドコード削除とジャンプスレッディングを繰り返します。結果行、コールバック、分岐条件、および戻りアドレスで使用される値は、ループをまたぐ
phi 入力を含めてその推移的な定義を生きたまま維持します。

ジャンプスレッディングは、整数条件がゼロの場合は false
側の分岐先に、それ以外の任意の値の場合は true 側の分岐先に畳み込みます。null 条件は
false 側の分岐先を取ります。エッジを削除すると、移動先ブロックの各 phi
からもその入力が削除されます。両方の分岐先が同じブロックを指す場合、共有入力は維持されます。空のジャンプチェーンをスレッディングする際には、各
phi 値を提供する先行ブロックが保持されます。

`ssa.to_register_vm.lower_ssa_to_vdbe(&prog)` は SSA
定義にレジスタを割り当て、分岐の両方のアームに対して明示的な移動先を出力します。2
つの値を交換する後方エッジを含め、流入エッジが実行される際に phi
入力はまとめてコピーされます。未定義のオペランドまたは欠落した phi
入力があるとローワリング（lowering）は中断されます。また、コンバータはカーソルサイドイグジット、集約演算、サブルーチンリターンなど、自身が実行できない命令も拒否します。

**上位境界。** `VdbeState`（プログラムカウンタ + レジスタファイル +
カーソルテーブル）および `step()` ドライバー。L6 は `step()`
を呼び出し、各結果行に対して `Row(reg_start, n_cols)` を受け取ります。

**StepResult の形状**（カタログ `stmt_busy_api` に対応）:

```verum
public type StepResult is
    | Done                       // OP_Halt(0) に到達
    | Row(reg_start: Int, n_cols: Int)
    | Yield                      // コルーチン境界。呼び出し元が再入する
    | ExecError(code: Int, msg: Text);
```

**不変条件。**
- インタプリタは不正なプログラム上で決してパニックしません —
  無効なレジスタ参照や範囲外ジャンプは `ExecError` を返します。
- エラーによる停止（Halt-with-error）は常にアクティブなトランザクションをロールバックします（この不変条件は
  L1 のアクタープロトコルにあります）。

**挙動を規定するカタログ。**
`vdbe_register_model`、`vdbe_subprogram_api`、`explain_opcode_dump`、`progress_handler_api`。

## L5 — SQL フロントエンド {#l5-sql-frontend}

**責務。** SQL テキストを VDBE プログラムへ変換します。古典的な 6
パスのパイプラインで構成されます:
**lexer → parser → AST → resolver → planner → codegen**。

**`core/database/sqlite/native/l5_sql/` 内のモジュール**

| ファイル | 目的 |
|---|---|
| `lexer.vr` | 手書きの DFA トークナイザ。スパン付き `Token` を生成。キーワード、識別子、数値リテラル、シングルクォート文字列、ダブルクォート識別子、角括弧、パラメータ（`?`、`?N`、`:name`、`@name`、`$name`）を認識 |
| `ast.vr` | 完全な AST: `SqlStatement`（23 バリアント: `SSelect` / `SInsert` / `SUpdate` / `SDelete` / DDL / TX / PRAGMA など）、`Expr`（19 バリアント）、`JoinClause` |
| `parser/stmt.vr` | トップレベル文のディスパッチ |
| `parser/ddl.vr` | CREATE / DROP / ALTER（table、index、view、trigger） |
| `parser/dml.vr` | INSERT / UPDATE / DELETE / RETURNING |
| `parser/select.vr` | SELECT（FROM、WHERE、GROUP BY、HAVING、ORDER BY、LIMIT、複合問い合わせ） |
| `parser/expr.vr` | 式の Pratt パーサ。優先順位テーブルは `expr_precedence_api` に対応 |
| `parser/misc.vr` | PRAGMA、BEGIN / COMMIT / ROLLBACK、EXPLAIN |
| `parser/token_stream.vr` | 先読みトークンカーソル |
| `resolver.vr` | 名前解決: カラム参照、テーブルエイリアス、スキーマ検索。親和性とカラム型を備えた完全解決済み AST を生成 |
| `planner.vr` | コストベースプランナ。インデックス対スキャン、結合順序、実体化戦略を選択。カタログ `where_loop_cost_model`、`subquery_materialization_api`、`automatic_index_pragma` に対応 |
| `access_planning.vr` | rowid ルックアップ、インデックスシーク、範囲スキャン、カバリングスキャン、または再結合された残余述語を伴うフルスキャンを選択する、純粋な述語から `AccessPlan` へのアナライザ（`plan_access`、`full_scan_plan`、`RangeOp`） |
| `plan_passes.vr` | 組み込みの `PlanNode` 書き換え（`flatten_project_chains`、`merge_filter_chains`、`limit_pushdown_unsorted`、`unwrap_distinct_unique`）および不動点パイプラインランナー |
| `cost_annotated.vr` | `PlanNode` ツリーに選択率および行数の推定値を付与するコスト注釈付きプランラッパー |
| `codegen.vr` | コードエミッタ。解決済み AST を走査し、再配置可能なジャンプ先を持つオペコードを出力 |
| `compile.vr` | トップレベルパイプラインドライバー — `compile(sql) → Result<VdbeProgram, CompileError>` |
| `mod.vr` | 公開再エクスポート |

`run_plan_passes(plan, standard_pipeline(), max_iter)` は所有権を持つ `PlanNode`
上で 4 つの組み込み書き換えを実行します。結果のプランと `PlanPassReport`
を返します。レポートは完了したスイープ数（`iterations`）、個々のパス呼び出し数（`passes_run`）、および報告された編集数（`total_edits`）を数えます。編集数ゼロのスイープで実行が終了します。`max_iter`
が 0 以下の場合、上限のデフォルトは 8
スイープになります。たとえば、同じ行幅を持つ隣接する 2 つの `DISTINCT` ノードは 1
つに統合されます。`DISTINCT` の上にある `LIMIT`
はそのまま上に留まり、リミットを適用する前にどの行が対象となるかを保持します。

`standard_pipeline()` は `List<PlanPass>` を返します。`PlanPass`
バリアントは各組み込み書き換えに名前を付けており、`PlanPass.Custom` は同期的な
`PlanPassFn` を受け取ります。`PlanPassSequence` の 2 つの標準実装は `List<PlanPass>`
または `List<PlanPassFn>` を受け取ります。各パスは現在の `PlanNode`
を消費し、次のプランとその編集回数を返します。

関数リストの場合は、リストを構築する前にコールバックへ `PlanPassFn`
型を明示してください。このパスは呼び出しごとに 7 回の編集を報告するため、2
スイープの上限では合計 14 回の編集が報告されます。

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

共有参照を通じて `Expr.ELit(SqlLiteral.LInt(value))`
をパターンマッチする場合、`value` は整数ペイロードへの参照になります。読み取るには
`*value` を使用してください。たとえば、行 `3` と `8` を持つプランは、冗長な
`DISTINCT` 除去の後も 2 行目に `8` を保持します。ネイティブ macOS
上では、`value + 0`
のように参照を算術演算に直接使うと誤った結果を生成する場合があります。

`planner_cost` API
は個々のカラムに対する観測値を受け付けます。`table_stats_default(table_name, row_count)`
で `TableStats` を作成し、その後
`record_column_distribution(column_name, distinct, null_rows)`
を呼び出します。どちらのカウントも非負でなければなりません。NULL
行数はテーブルの行数まで、個別値（distinct）数は非 NULL
行数まで指定できます。不正なカウントは `false`
を返し、以前の測定値を保持します。等価性推定には正の distinct
数の逆数を使用します。distinct 数が欠落またはゼロの場合は、デフォルト推定値 0.1
を使用します。`planner_cost` 配下の兄弟モジュールは、`AccessMethod` コスト推定器（`cost`: フルスキャン、rowid ルックアップ、インデックスシーク、インデックス範囲、カバリングインデックス）、述語選択率コンビネータ（`selectivity`: `estimate`、`and_select`、`or_select`、`not_select`、`estimate_conjunction`）、貪欲法および小規模 N 向け動的計画法による結合順序決定器（`join_order`: `greedy`、`dp_choose`）、および構造化クエリプランツリー（`explain`: `ExplainBuilder`）を提供します。現在、SQL コンパイラは各コンパイルごとに空の統計カタログを作成します。

ソート済み STAT4 サンプルでは、`Stat4Histogram.estimate_lt(key)`
は正確なサンプルキーより厳密に小さい記録済み行数を返します。2
つのサンプル間では、前のサンプル以下の行数を使用します。`estimate_range(lo, hi)`
は下限を含み、上限を除外します。

rowid テーブルでは、シャドウイングされていない `rowid`、`_rowid_`、または `oid`
に対する等価条件で rowid ルックアップを使用できます。単一の `INTEGER PRIMARY KEY`
カラムも rowid のエイリアスになります。SQLite は ASCII
の大文字・小文字を区別せずにこれらの識別子を照合します。インデックスが `WHERE`
条件の一部を満たす場合、アクセスプランナは残りの SQL
式を、演算子、修飾付きカラム名、サブクエリを含めソース順のまま保持します。

**上位境界。** `VdbeProgram`（完全な VDBE プログラム）および
`CompileError`（構造化診断情報）。

**挙動を規定するカタログ。**
`numeric_literal_parser_api`、`keyword_check_api`、`identifier_quote_api`、`expr_precedence_api`、`expr_affinity_resolver`、`expr_const_folding`、`expr_decorrelation`、`expr_in_subquery_api`、`union_all_flatten_api`、`subquery_materialization_api`、`pushdown_filter_api`、`prefix_like_opt`、`compound_select_api`、`window_frame_api`、`window_partition_api`、`cte_api`、`recursive_cte_queue`、`upsert_api`、`returning_clause_api`、`generated_col_api`、`virtual_column_api`、`partial_index_api`、`expr_index_api`、`alter_table_api`、`view_variants_api`、`trigger_action_api`、`conflict_clause_api`、`limit_clause_validator`、`order_by_term_api`、`like_escape_clause_api`、`null_safe_compare_op_api`、`between_op_api`、`null_op_api`、`glob_pattern_api`、`regexp_fn_api`、`iif_three_arg_fn`、`format_fn`。

### 制約記述子 {#constraint-descriptors}

`core.database.sqlite.native.constraints.spec` は CHECK、NOT NULL、UNIQUE、PRIMARY
KEY、FOREIGN
KEY、および生成カラム用のスキーマレコードを定義します。これらのフィールドは公開されています。空の制約リストと主キーなしの状態から始めるには
`constraint_set_new()` を使用します。コンストラクタで作成された CHECK、NOT
NULL、UNIQUE、または PRIMARY KEY 記述子は `OcAbort`
で開始します。別のポリシーを選択するには、その `on_conflict`
フィールドを設定してください。

`constraints.conflict` モジュールは 5 つの ASCII
ポリシー名を大文字・小文字を区別せずに解析します。未知の名前は `Maybe.None`
を返します。`decision_for` は ABORT と FAIL をステートメントエラーに、IGNORE
をスキップされた行に、REPLACE を置換に、ROLLBACK
をトランザクションのロールバックにそれぞれマッピングします。兄弟モジュール
`constraints.enforce` は `enforce_check`、`enforce_not_null`、`enforce_unique`、
`enforce_primary_key`、および `enforce_foreign_key` を公開しており、制約が満たされている場合は
`Maybe.None` を、違反している場合は記述子の `OnConflict` ポリシー（外部キーの場合は
`OcAbort`）に従って振り分けられた `Maybe.Some(ViolationDecision)` を返します。

### ALTER TABLE 操作 {#alter-table-operations}

`core.database.sqlite.native.alter`
はスキーマ検証を実行から分離しています。`validator.snapshot_new()`、`column_shape`、および
`table_shape` で検証スナップショットを構築します。デフォルト値を持たない追加の
`NOT NULL` カラムを検証で拒否できるよう、空でないテーブルには `mark_non_empty()`
で印を付けます。

`op` からの操作を `engine.engine_new` に渡します。各 `step` ではスナップショットと
SQL
エグゼキュータを供給します。エンジンは埋め込まれた引用符を二重化しながらテーブル名とカラム名をクォートします。エグゼキュータは成功時に
`Maybe.None`、失敗時に `Maybe.Some(message)`
を返します。実行が成功するとスキーマ差分（schema
delta）が得られます。検証に失敗すると実行はスキップされ、終端に達したエンジンは後続のステップを無視します。どの
SQL 文をデータベースが受け入れるかはエグゼキュータが決定します。

影響レポートを得るには、差分と `delta.dependent_object` 値のリストを
`delta.report_for`
に渡します。レポートは影響を受けるオブジェクト数を公開し、`add_hint` と
`rewrite_hint_count` で書き換えのヒントを記録します。

### R-tree 範囲クエリ {#r-tree-range-queries}

`core.database.sqlite.native.vtabs.rtree`
は独立したインメモリ空間インデックスを提供します。1 次元から 5 次元まで
`tree.rtree_new(dimensions)` でツリーを作成します。同じ次元のボックスと共に行 ID
を挿入します。次元が一致しない場合や空のボックスでの挿入は、ツリーを変更する前に失敗します。

`search(&box)` は境界に接するボックスも含め、プローブと重なるボックスの行 ID
を返します。インデックスはノード分割時や行削除時に各子のバウンディングボックスを維持します。座標述語から構築されたクエリは候補を提供します。たとえば、1
以下で始まり 10 以上で終わる必要がある行は 1 を含まなければなりません。1
でのプローブが候補を見つけ、呼び出し元が行を受け入れる前に両端点を検査します。同じ端点に対する非互換な境界条件は空の結果を生成します。

### FTS5 転置インデックス仮想テーブル {#fts5-vtab}

`core.database.sqlite.native.vtabs.fts5` は、7 つのモジュールにわたって仮想テーブルの全文検索スタックを実装します。

- **`tokenizer`** — `Fts5VtabTokenizer` プロトコルと 4 つの組み込みトークナイザ：`simple_tokenizer`（ASCII 句読点での分割 + 大文字・小文字の畳み込み）、`porter_tokenizer`（接尾辞ステミング）、`unicode61_tokenizer`（UTF-8 対応、任意のダイアクリティカルマーク除去付き）、および `trigram_tokenizer`（部分文字列検索向けの重複 3-gram）。
- **`segment`、`index`、および `merger`** — 不変のソート済み `(term → posting_list)` セグメント（`segment_from_tokens`、`segment_lookup`、`segment_merge`）を `Fts5Index` 内のレベルに編成し（`add_document`、セグメント横断 `lookup`）、`compact_step` および `compact_to_fixpoint` によって満杯のレベルを昇格させることで検索のファンアウトを制限します。
- **`query`、`dml`、および `functions`** — 再帰下降型の `MATCH` パーサおよびエグゼキュータ（`term`、引用符付きフレーズ、`AND`、`OR`、`NOT`、`NEAR(N)`）、BM25 関連度スコアリング（`rank_bm25`、`bm25_for_row`）、`highlight` / `snippet` 抜粋、および `delete_row` と `optimize` による `TombstoneSet` 回収。

## L6 — セッション {#l6-session}

**責務。** 接続単位の状態 — オープン中の VFS
ファイル、ページャハンドル、スキーマキャッシュ、トランザクション状態、プリペアドステートメントキャッシュを管理します。

**`core/database/sqlite/native/l6_session/` 内の主要ファイル**

| ファイル | 目的 |
|---|---|
| `connection.vr` | `SqliteNativeConnection` 集約: `SqliteFile` + `Pager` + `SchemaCache` + `TxState`（`TxMode`） + 接続単位のプラグマバッグ |
| `statement.vr` | `PreparedStatement` はコンパイル済みプログラム、実行状態、パラメータバインディングを所有 |
| `statement_lifecycle.vr` | 値のバインド、行のステップ実行、カラムの検査、ステートメントのリセットまたはファイナライズ |
| `sql_value.vr` | 第一級の `SqlValue` ストレージクラス値、`ColumnType` タグ、SQLite 型強制変換、および UTF-16 ヘルパー |
| `sqlite_schema_parser.vr` | 5 カラムの `sqlite_schema` 行を `TableMeta` および `IndexMeta` カタログエントリへデコード |
| `statement_cache.vr` | SQL テキストをキーとし、`SchemaCache` の世代で無効化される有界 LRU プリペアドステートメントキャッシュ |
| `schema_cache.vr` | テーブル / インデックス / トリガ / ビューのインメモリカタログ。DDL 時に再構築。トランザクションごとのスナップショット |
| `bridge.vr` | `seed_cursors_from_connection` / `writeback_cursors_to_connection` — マルチステートメントトランザクションをまたいでカーソル位置を同期 |
| `mod.vr` | 公開再エクスポート |

各接続は自身のトランザクションコールバックおよび行コールバックを所有します。コミットフックは
`CdAbort(reason)`
を返すことができます。その場合、接続はロールバックを行い、ロールバックフックを 1
回呼び出し、呼び出し元へ `IoFailure(reason)`
を返します。コミットスロットが空の接続はそのままコミットを続行します。

`UpdateHook.on_update(op, db, table, rowid)`
はデータベース名とテーブル名の所有権を受け取ります。完了したステートメントが行を公開すると、L6
ブリッジが記録された変更を配信します。`hooks_api.engine.HooksEngine`
内の不透明な登録エントリは数値のユーザーデータハンドルを格納します。`install`
はそのイベント種別に対する以前のハンドルを返します。ディスパッチャは実行可能なコールバックオブジェクトを含む
`HookCallbacks` レジストリを受け付けます。

各接続には拡張データ用の大文字・小文字を区別するレジストリがあります。`connection.registry_mut().client_data_mut()`
を使い、`sqlite3_set_clientdata(name, handle, destructor)` で名前付き `Int64`
ハンドルを登録します。デストラクタは省略可能な `fn(Int64)`
です。ハンドルの置換、名前のクリア、または接続の破棄を行うと、解放されたハンドルを引数としてそのデストラクタが
1 回呼び出されます。ゼロを渡すと名前がクリアされます。存在しない名前に対して
`sqlite3_get_clientdata`
はゼロを返します。新規登録時の割り当てエラーは呼び出し元へ報告されます。

`load_schema_from_rows` は 5 カラムの `sqlite_schema`
行からテーブルとビューのエントリを読み込みます。格納されている CREATE
文をパースし、オブジェクト名と種別を検査し、テーブルには正のルートページ、ビューにはゼロのルートページを要求します。テーブルは指定されたスキーマ名の下でパース済みカラム、主キー、および
DDL
を保持します。不正な文や不整合なカタログエントリはレポートのパースエラー数を増加させます。

位置ベースのバインディングは 1 から始まります。行が利用可能な場合、`step_one` は
`SoRowReady` を返します。次のステップへ進む前に 0
ベースのカラムを読み取ってください。そのウィンドウ外や無効なインデックスに対して
`column_value` は null
レジスタを返します。カラム名と宣言型はステップ実行前から利用可能です。無効なメタデータインデックスは空テキストを返します。

`reset(&mut stmt, false)`
は実行を巻き戻し、バインド済みの値を保持します。`reset(&mut stmt, true)` はそれらを
SQL NULL にクリアします。`finalize`
は実行状態とバインディングを解放します。それ以降のバインド、リセット、ファイナライズ操作は
`LeAlreadyFinalized` を返し、`step_one` は `SoErrored` を返します。

`next_stmt.StmtList` は生存しているステートメントハンドルを登録順に追跡します。0
は予約されています。`sqlite3_next_stmt(&list, 0)`
は最初のハンドルを返し、最後のハンドルまたは未知のハンドルを渡すと 0 を返します。1
つのハンドルをファイナライズしても他のハンドルの順序は保たれます。`walk_all`
は各生存ハンドルを 1 回ずつ訪問します。

`iter.collect_all`
はステートメントハンドルを行コールバックに渡し、`rows_yielded()`、`steps_taken()`、および
`busy_count()`
を通じてカウンタを返します。ビジー結果が返るとこの収集試行は終了します。終端状態の
`StmtCursor` をステップ実行すると、ホストを再度呼び出すことなく `RawMisuse`
を返します。

`ViewStore.lookup`
は所有権を持つビュー定義を返します。そのエイリアスを編集しても格納された定義はそのまま残ります。重複時には
`if_not_exists` により最初の定義が保持され、`names()`
はビューを挿入順に列挙します。`BuildManifest.has_feature`
はマニフェストに記録された正確な機能名を確認します。`core.database.sqlite.native.distribution.features.feature_lookup`
は ASCII の大文字・小文字のバリエーションを受け入れます。

`limits`
モジュールは使用量を報告する呼び出し元向けのクォータトラッカーを提供します。次元、上限（cap）、およびポリシーを
`policy_config` に渡し、`LimitTracker.configure`
で設定を登録します。上限と等しい値は許可されます。上限を超過すると、許容ポリシーは各違反を記録して許可し、厳格ポリシーは違反を拒否し、ソフト警告ポリシーは
1
回警告した後にその次元でのさらなる違反を拒否します。再設定を行っても現在の値と違反回数は保持されます。`reset_running_values`
は使用量合計をクリアします。`rearm_soft_warn`
はソフト警告次元の違反回数をクリアします。どちらの操作も違反ジャーナルを保持します。

`attach_detach_api`
カタログは補助スキーマをメモリ上で追跡します。所有権を持つディレクティブを
`AttachEngine.attach` に渡します。`get` による検索と `detach` による削除は、同じ
ASCII
大文字・小文字を区別しない比較を使用します。検索が成功すると元のエイリアス、ファイル名、URI
フラグを借用して返します。`main` と `temp`
という名前は予約されています。拒否された操作はカタログとそのカウンタを保持します。

`hash_api.table` モジュールは識別子名を `Int64`
ハンドルへマッピングします。各マップ操作の前に ASCII 文字 A–Z
を小文字へ畳み込み、その他の文字はすべてそのまま保持します。`find_value` と `remove`
は `Maybe<Int64>`
を返すため、格納されたゼロとキーの欠落を区別できます。ハンドルを置換しても挿入回数は変わりません。削除に成功すると削除回数が
1 回増加します。

**トランザクションモード。**
`TxState` は `TxMode ∈ { TmAutocommit, TmDeferred, TmImmediate, TmExclusive }` を追跡します。遷移は SQLite
の古典的なセマンティクスに一致します。

```text
Autocommit  ──BEGIN──────────▶ Deferred
Autocommit  ──BEGIN IMMEDIATE▶ Immediate (書き込みロックを予約)
Autocommit  ──BEGIN EXCLUSIVE▶ Exclusive (排他ロックを取得)
Deferred    ──最初の書き込み─▶ Immediate
Immediate   ──スキーマ変更───▶ Exclusive
*           ──COMMIT─────────▶ Autocommit
*           ──ROLLBACK───────▶ Autocommit
```

**挙動を規定するカタログ。**
`txn_state_api`、`db_filename_api`、`db_readonly_api`、`db_release_memory_per_conn_api`、`db_cacheflush_api`。

## L7 — 公開 API {#l7-public-api}

**責務。** アプリケーションが直接触れる薄いファサードです。L6
のエラーをユーザー向けの `DbError` にマッピングし、ケイパビリティゲート（`CmRead` /
`CmWrite` / `CmAdmin`）を保持し、prepare-step-finalize サイクルの上に人間工学的な
`execute` / `query_first_row` / `query_all` のショートカットを提供します。

**ファイル。** `core/database/sqlite/native/l7_api/`。

| ファイル | 目的 |
|---|---|
| `database.vr` | `Database` 集約。`open_memory_db`、`open_readonly`、`open_readwrite`、`open_admin`、`open_path*`。高レベル API 面 |
| `transaction.vr` | アフィンな `SqliteTransaction` ハンドルおよび `TxKind`。スコープ付きの `Database.with_transaction` 操作とそのセッションは `database.vr` に配置 |
| `backup.vr` | オンラインバックアップ — アフィンな `BackupSession`、`backup_init_to_path` / `_step` / `_finish` / `_to_path_in_one_go` |
| `hooks.vr` | `set_commit_hook` / `set_rollback_hook` / `set_update_hook` / `set_pre_update_hook` / `set_authorizer` / `set_busy_handler` / `set_progress_handler` / `set_trace_hook`、`clear_commit_hook`、および `has_{commit,rollback,update,authorizer}_hook` |
| `pragma_api.vr` | `PragmaValue { PvNull \| PvInt \| PvText \| PvBool }` 上での型付き `pragma_get` / `pragma_set`。型整形ラッパー `pragma_get_int` / `_text` / `_bool` |
| `blob.vr` | インクリメンタル BLOB I/O — `blob_open` / `_bytes` / `_read` / `_write` / `_reopen` / `_close` |
| `typed_connection.vr` | `TypedConnection<C>`、インメモリおよびファイルバックドのコンストラクタ、ケイパビリティの縮退 |
| `hook_registry.vr` | イベントごとに複数のサブスクライバを持つ独立したコールバックレジストリ |
| `capability.vr` | `ReadCap`、`WriteCap`、および `AdminCap` |
| `mod.vr` | 公開再エクスポート |

`hook_handle_registry_new()`
は独立したレジストリを作成します。各登録はそのレジストリにスコープされたハンドルを返します。`is_live`
と `unregister`
は、たとえ同じイベントに対して同じスロット番号が発行されていたとしても、別のレジストリ由来のハンドルを拒否します。1
つのサブスクライバを削除しても他のハンドルは有効なまま残ります。コミットコールバックは登録順に実行され、いずれか
1 つでも拒否（veto）すると結合された判定が中断されます。

`open_memory_readonly()`、`open_memory_readwrite()`、および `open_memory_admin()`
はそれぞれ読み取り、書き込み、および管理アクセス権を持つ型付き接続を返します。ファイルバックド版の等価な関数は
`l7_api` 内の `open_typed_readonly(path)`、`open_typed_readwrite(path)`、および
`open_typed_admin(path)` です。管理者は `demote_to_write()` または
`demote_to_read()` を呼び出せます。ライターは `demote_to_read()`
を呼び出せます。各呼び出しは接続を消費し、より狭いモードでそのセッションを保持します。共有借用の
`as_untyped()` は同じモードを `ensure_writable()` および `ensure_admin()`
に公開します。読み取り接続はこれらのガードから `NotWritable` および `NotAdmin`
を返します。書き込み接続は書き込みガードを通過し、管理ガードから `NotAdmin`
を返します。

**上位境界。**
`Database`、`PreparedStatement`、`SqliteTransaction`（`core.database.sqlite` によって `Transaction` として再エクスポート）、`BackupSession`、`PragmaValue`、および
`SqliteApiDbError`。8 つのフックプロトコル（`CommitHook` / `RollbackHook` / `UpdateHook` /
`PreUpdateHook` / `AuthorizerHook` / `BusyHandler` / `ProgressHandler` /
`TraceHook`）は `core.database.sqlite.native.ext.hooks` に配置されています。

`open_v2.target.parse_target(filename, uri_enabled)`
カタログは、空の名前を一時データベースとして、完全一致の名前 `:memory:`
をインメモリデータベースとして分類します。URI 処理が有効な場合、小文字の `file:`
プレフィックスで URI
が選択されます。返されるターゲットは、エスケープやクエリパラメータを含む元の UTF-8
テキストを保持します。`filename_api.filename.new_handle(path)`
は従来のサイドカー名を作成します。`filename_api.engine` の `sqlite3_filename_*`
アクセサは、ハンドルがスコープを抜けた後も使用可能な所有権付きテキストを返します。[SQLite URI ファイル名](https://www.sqlite.org/uri.html)
·
[オープンターゲット](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/open_v2/target.vr)

`open_v2_flags_api.flags.access_for(bits)` は、3 つの SQLite アクセスモード
`SQLITE_OPEN_READONLY`、`SQLITE_OPEN_READWRITE`、および
`SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE` を認識します。これら 3
ビットのその他の組み合わせは `AmInvalid` を返します。`open_v2.flags.is_valid`
は排他的なミューテックスオプションやキャッシュオプションの組み合わせも拒否します。`OpenResult.OrOpened`
は `handle` フィールドと `target` フィールドを公開します。`OpenResult.OrFailed`
は拡張コード `code` と `reason` を公開します。`result_extended_code` は成功時に 0
を、失敗時に数値の拡張コードを返します。[SQLite オープンフラグ](https://www.sqlite.org/c3ref/open.html)

`filename_api.engine.sqlite3_uri_boolean` および `sqlite3_uri_int64`
アクセサは、キーが存在しない場合に呼び出し元のデフォルト値を返します。整数アクセサは両端の
`Int64` 限界値までの符号付き 10 進値および `0xffffffffffffffff`（−1）のような 16
進ワードを受け入れます。不正な値およびオーバーフローする値はデフォルト値を返します。ブール値アクセサは
ASCII の大文字・小文字を問わず `yes`、`true`、`on`、`no`、`false`、`off`
を認識します。テキストが数字で始まる場合、カタログは SQLite 3.45.0
互換ターゲットに従い、`Int32`
に収まる非負整数プレフィックスの下位バイトをテストします。オーバーフローする数値プレフィックスは
false になります。たとえば、`22tail` は true になり、`256` は false
になります。独立した `uri_param_decode_api.decoder`
も同じ変換を使用します。[SQLite URI パラメータ値](https://www.sqlite.org/c3ref/uri_boolean.html)

`database_file_object.registry.FileObjectRegistry`
はスキーマ名を呼び出し元から供給された不透明なファイルアドレスへマッピングします。重複登録では元のアドレスが保持されます。ルックアップは所有権付きハンドルを返し、未知のスキーマや登録されたゼロアドレスに対する
`file_ptr()`
はゼロになります。登録を削除しても、以前に返されたハンドル値はそのまま残ります。基礎となるファイルオブジェクトのライフタイムは
VFS
が制御します。[ファイルオブジェクトレジストリ](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/native/database_file_object/registry.vr)

`schema_version_api.engine.VersionEngine`
カタログはスキーマクッキー、ユーザーバージョン、およびアプリケーション ID を符号付き
32 ビットヘッダワードとしてモデル化します。`bump_schema_version()`
は書き込み可能なスキーマ変更を `ddl_commits()` にカウントします。クッキーは
2147483647 から −2147483648 へラップアラウンドします。読み取り専用エンジンは 3
つのワードすべてを保持し、どちらのセッターからも `SoReadOnly`
を返します。書き込み可能モードでは、`set_user_version` または `set_application_id`
に範囲外の整数を渡すと、SQLite の 10 進 PRAGMA 代入に合わせて 0
を格納します。[SQLite データベースヘッダ](https://www.sqlite.org/fileformat2.html#the_database_header)

独立した `bind_blob_v2.engine` と `bind_text_v2.engine` は、1
ベースのパラメータスロットごとに登録された仕様を追跡します。どちらのエンジンでも、`bound_size(index)`
はバインドされた長さゼロの値に対して `Some(0)`
を返し、空のスロットや範囲外のスロットに対して `None`
を返します。テキストの場合、登録長 `-1` は NUL
終端を要求します。再バインドはそのスロットを置換し、`clear(index)`
はそのスロットのみをクリアします。拒否されたバインドは `rejection_count()`
を増加させ、以前のバインディングを保持します。

独立した `bind_zeroblob.engine` は、ゼロ埋めされた各 BLOB のサイズを 1
ベースのパラメータインデックスごとに格納します。`bound_size(index)` は空の BLOB
に対して `Some(0)` を返し、そのパラメータのクリア後は `None`
を返します。負の符号付き 32 ビットサイズは空の BLOB をバインドします。64
ビットサイズでは、`bind_with_budget`
がバインディングを置換する前に接続の現在の長さ制限を確認します。サイズ超過のリクエストは
`SQLITE_TOOBIG` を返し、以前の値を保持します。

`core.database.sqlite.native.unlock_notify`
内の独立したキューは、どの接続が各ブロッカーを待機しているかを追跡します。`UnlockNotifyEngine.sqlite3_unlock_notify`
でリクエストを登録します。成功時には 0
を返し、リクエストが待機サイクル（循環待ち）を作る場合は
6（`SQLITE_LOCKED`）を返します。`cancel_request(blocked)`
を渡すと、その接続の登録が削除されます。`blocker_released`
はそのブロッカーに対するすべての登録を削除し、その件数を返します。他のブロッカーに対する登録はキューに残ります。

macOS
上のネイティブコードでは、整数値にサブタイプとバインドフラグを設定した後に不正な
`sqlite3_value_int64` を返す場合があります。また、独立した `DbHandle`
上でのスキーマ名、ファイル名、および読み取り専用クエリの連続実行によりネイティブプログラムが終了する場合があります。インタプリタは整数ペイロードを返し、これらのスキーマクエリを完了させます。

`core.database.sqlite.native.changes.counter`
内の独立した接続カウンタは、`record_statement(direct_rows)`
で完了した書き込みを記録します。トリガや外部キーによる書き込みを合計に含めるには
`record_statement_with_auxiliary(direct_rows, auxiliary_rows)`
を使用します。読み取りは最後に完了したステートメントカウントをそのまま残します。後続の更新で影響を受けた行がゼロの場合、カウントはゼロに設定されます。符号付き
32 ビット範囲を超えるカウントには、兄弟モジュール `engine` の `sqlite3_changes64` と
`sqlite3_total_changes64` を使用します。`snapshot_of`
はステートメントカウント、合計、および最後の挿入 rowid
をまとめてキャプチャします。[SQLite ステートメントカウント](https://www.sqlite.org/c3ref/changes.html)
および [接続合計カウント](https://www.sqlite.org/c3ref/total_changes.html)。

`core.database.sqlite.native.status`
内の独立したコレクタは、呼び出し元からのイベントと測定値を受け付けます。`ProcessStatus.note_allocation`
は要求サイズとアロケータによって課金されたサイズを受け取ります。その割り当てを解放すると、使用中バイト数と未解放カウントの両方が減少します。プロセスカウンタの読み取りおよびリセットは、以前のピーク値を返し、次の区間を現在値から開始します。割り当て要求およびパーサ深度のピークは、次の区間をゼロから開始します。[SQLite プロセスカウンタ](https://www.sqlite.org/c3ref/c_status_malloc_count.html)。

`core.database.sqlite.native.free_api`
内の割り当てモデルは不透明なハンドルを返します。`FreeEngine.sqlite3_msize`
はハンドルの要求サイズを読み取ります。`FreeEngine.snapshot()`
は未解放バイト数、成功した割り当て回数、解放回数、リサイズ回数をこの順に返します。設定されたハードリミットを超えるリサイズは、元のハンドルとそのアカウンティングを保持します。

`core.database.sqlite.native.db_release_memory_api`
内の接続単位モデルは、占有されたルックアサイドスロットと解放可能なページキャッシュバイト数の両方をカウントします。`DbReleaseEngine.sqlite3_db_release_memory()`
は両方をドレイン（排出）します。累積バイト数は `released_bytes()`
で読み取ります。さらなるメモリが利用可能になるまで、2
回目のドレインはカウントを変更しません。

`cksm_file`
検証モデルはページチェックの結果を記録します。`CksmEngine.verification_status()`
は最新のステータスを借用します。結果を調べるには `status.is_ok` または
`status.corrupt_count` に渡します。破損ページを含むレポートは `SQLITE_CORRUPT` (11)
を返し、それらのページを記録します。

独立した `deserialize`
エンジンは、空のイメージまたは非正のページサイズを拒否します。正のページサイズを持つ空でないイメージでは、読み取り専用フラグがリサイズ可能フラグよりも優先されます。

`core.database.sqlite.native.soft_heap` のヒープポリシーは未解放バイト数を 1
回ずつ追跡します。ソフトしきい値は回収コールバックを発火させます。コールバックが何も解放しなかった場合でも、割り当ては成功し得ます。ハードしきい値は、回収後にしきい値を超過する割り当てを拒否します。拒否時には、未解放使用量は実際に回収されたバイト数分だけ減少します。

`memory_stats.engine` では、`sqlite3_memory_highwater(&mut counter, true)`
が以前のピーク値を返し、現在の使用量にリセットします。どちらのヒープリミットセッターでも、負の引数を渡すと現在のリミットを読み取ります。[SQLite ヒープリミット](https://www.sqlite.org/c3ref/hard_heap_limit64.html)
および [アロケータ統計](https://www.sqlite.org/c3ref/memory_highwater.html)。

`core.database.sqlite.native.release_memory_global`
は呼び出し元から供給されるバイトバジェットを追跡します。`engine.new_engine()` で
`ReleaseEngine` を作成し、`set_reclaimable`
で利用可能バイト数を設定します。負のバジェットはゼロになります。`request.from_int`
はリクエストを作成し、非正の値をゼロとして扱います。`sqlite3_release_memory(&request)`
は要求バイト数と利用可能バイト数のうち小さい方を返し、バジェットからその量を差し引きます。`released_bytes()`
は累積解放バイト数を報告します。`call_count()`
にはゼロバイトを解放したリクエストも含まれます。

50 バイトが利用可能な状態でゼロのリクエストを行うと 0 バイトが解放されます。続く 20
バイトのリクエストでは 20 バイトが解放され、30 バイトが利用可能として残ります。

`DbStatus.read` はペアを返します。第 2 要素にはルックアサイド割り当てヒットと 2
種類のミス理由が現れます。第 1
要素にはページャキャッシュヒット、ミス、および書き込みが現れます。`read_and_reset`
は選択されたイベントカウントをクリアし、以前の値を返します。メモリ読み取りは引き続きライブバイト数を報告します。`StmtStatus`
の 8
つのイベントセレクタでは、どちらのメソッドも単一のカウントを返します。ソートカウントをリセットしても実行カウントはそのまま残ります。[SQLite 接続カウンタ](https://www.sqlite.org/c3ref/c_dbstatus_options.html)
および
[プリペアドステートメントカウンタ](https://www.sqlite.org/c3ref/stmt_status.html)。

`core.database.sqlite.native.session.recorder`
内のインメモリレコーダは、`take_changeset()` から `ChangeSet`
を返し、新しいセットを開始します。`entries()`
は記録されたイベントを順番に借用します。各 `Change`
はその操作、テーブル名、主キー、および旧・新のカラム値を公開します。`iter()`
は独立して所有されたイベントリストを返します。

チェンジセットを処理するには、可変の競合リゾルバを `session.apply.apply`
に渡します。ストレージコールバックとリゾルバは各イベントを記録順に借用します。状態を持つリゾルバは、テーブル名または所有権付きスナップショットを保持し、チェンジセットがスコープを抜けた後でそれを検査できます。レポートは適用、スキップ、および置換されたイベントをカウントします。各判定はそのイベントに何が起きたか（省略を含む）を記録します。アボートは次のイベントの手前で停止します。

レプリケーションプロデューサは、登録された各レプリカに対して個別のアウトボックスを保持します。キューに積まれた位置を確認応答（acknowledge）すると、そのアウトボックスからプレフィックスが削除されます。未来の位置は拒否されます。1
つのレプリカをドレインしても、他のレプリカはそれぞれのコンシューマに対して利用可能なままです。コンシューマは指定されたページアプライヤが成功した後に位置とエポックを記録するため、失敗した書き込みはリトライできます。レプリケーションの兄弟モジュールは、`ReplicationRole` の昇格遷移（`Primary ↔ Standby`、`Replica → Primary`、`Standby → Primary | Replica`、`Witness` は固定）、ハンドシェイク検証（`protocol.validate_hello`）、およびフレーム／時間のラグ重大度追跡（`lag.LagTracker`）を定義します。

セッションの `patch.from_changeset`
は更新されたカラムをパッチセルへと射影します。`None`
を含むセルは格納されている値を保持します。`Some(Register.RNull)` を含むセルは SQL
NULL
を書き込みます。`session.combinator` では、`invert`
がイベント順を逆にして旧行値と新行値を入れ替える一方、`concat`、`strip_table`、および
`filter` がインメモリでチェンジセットの合成、除去、および述語フィルタリングを行います。

ユーザー定義 SQL 関数およびロード可能な cog 拡張は `core.database.sqlite.native.ext`
配下に配置されています。`fn_flags` は `flags_default`、`flags_pure`（決定的 +
無害）、および `flags_random`（直接呼び出しのみ）を提供し、`scalar` は `ScalarFn` と
`ClosureScalar` を定義し、`aggregate` は関連型 `type State`（`CountAll`、`SumInt`、`MaxInt`、`Concat`）を持つ
`AggregateFn` を定義し、`window` はフレーム認識型の `WindowFn`（`RowNumber` および
`step_forward` と `step_back` に対応するスライディング `WSum`）を定義します。また、
`loadable.LoadGate` は明示的なオプトインスイッチの背後で Verum cog
拡張のエントリポイントを制御します。

組み込み SQL 関数は L4/L5 に並置され、`core.database.sqlite.native.builtins` 配下に配置されています。`registry` が単一のワイヤコード権威（`ScalarKind`、`kind_code`/`kind_from_code`、`kind_from_name`、`Arity`、`AggregateKind`）を担い、`dispatch.eval_scalar` は VDBE の `ScalarFn` オペコードを修飾呼び出しによって `string_fns`、`numeric_fns`、`math_fns`、`meta_fns`、および `datetime_fns` へとルーティングします（`aggregate_fns`、`window_fns`、および `json_fns`/`json_path` と並置）。ビルド時の機能トグルおよびバージョンメタデータは `distribution/{version, features, manifest}` 配下に置かれており（`ENABLE_LOAD_EXTENSION` はデフォルトで無効）、組み込み仮想テーブル（`vtabs/{protocol, index_info, registry, generate_series, csv, dbstat, json_each, pragma_table, rtree}`）は `Register` の上に同期カーソルプロトコルを実装しています。

アプリケーションは `core.database.sqlite.native.observability.registry` の
`MetricRegistry` に測定値を記録することもできます（`metric` の `MetricObsCounter`、
`MetricObsGauge`、およびレイテンシバケット付き `MetricObsHistogram` を使用）。兄弟モジュール
`exporter` は `prometheus()`（Prometheus テキストエクスポジション形式）、`json_lines()`（メトリクスごとに
1 つの JSON オブジェクトを出力し、引用符、バックスラッシュ、制御文字、Unicode を保持）、および
`otlp()` / `otlp_export`（構造化された `OtlpDataPoint` レコード）を提供します。スパン相関のために、
`observability.span` は `TraceCtx`、`TracingSpan`、および `BufferingSink` を提供します。

### トリガ、オンラインバックアップ、および決定論的シミュレーション {#triggers-backup-dst}

3 つの追加サブシステムが、中核となる L0〜L7 スタックの横でランタイムのライフサイクルポリシーをモデル化します。

- **トリガ（`core.database.sqlite.native.triggers`）** — `spec` は `TriggerTiming`（`BEFORE` / `AFTER` / `INSTEAD OF`）および `TriggerEvent`（`INSERT`、`DELETE`、`UPDATE`、`UPDATE OF col…`）を `has_old_row` / `has_new_row` 述語と併せてモデル化します。`store.TriggerStore` はテーブルごとに大文字・小文字を区別せずトリガを索引付けおよび削除します。`fire` は `RowBinding` の OLD/NEW ルックアップ規則、`RAISE(IGNORE | ROLLBACK | ABORT | FAIL)` の競合セマンティクス、および再帰深度上限（`check_fire`）を強制します。
- **オンラインバックアップ（`core.database.sqlite.native.backup`）** — `state.BackupEngineHandle` は `BpInitialised → BpStreaming → BpDone | BpFailed` のページコピー遷移を追跡し、並行書き込みによってコピー済みページがダーティ化された場合は `record_reread()` によるロールバックを行います。`policy` は `UnlimitedThrottle`、`BoundedPagesThrottle`、および `AdaptiveThrottle` のペーシング戦略を提供し、`progress.ProgressTracker` はスループット／ETA スナップショットと 1 行の `render` サマリーを出力します。
- **決定論的シミュレーション（`core.database.sqlite.native.dst`）** — `seed.DstSeed`（SplitMix64 でシード初期化された xoshiro256**）、`op.DbOp` / `DstOpStream`、`fault.FaultSchedule`（`FaultPowerLoss` 優先で二分探索されるフォールト発生箇所）、`generator.DstGenerator`、永続性／原子性の `oracle.Oracle`（`oracle_replay`）、`harness.DstHarness`（永続性カット計算およびクラッシュ切り詰め）、および `bridge.drive`（`op_to_sql` およびストレージ非依存のリプレイドライバー）。ページャレベルの VFS フォールトインジェクションとファイルバックドの電源断サイクルが実装されるまで、`dst.bridge` は完全なオンディスクのクラッシュリカバリ検証ではなく実行リプレイモードで動作します。

### ビュー、統計情報、整合性、バキューム、および差分オラクル {#maintenance-and-differential-subsystems}

さらに 5 つの純粋 Verum サブシステムが、スキーマビュー、クエリプランナ統計情報、データベース保守、およびエンジン横断テストをサポートします。

- **ビュー（`core.database.sqlite.native.views`）** — `spec.ViewDef` はビュー SQL、一時／スキーマスコープ、および任意の列エイリアス引数数を記録します。`store.ViewStore` は接続単位の登録機能を提供し、重複拒否（`VseDuplicateName`）または `IF NOT EXISTS` によるべき等性、ルックアップ、名前一覧の取得、および削除セマンティクスを備えています。
- **プランナ統計情報（`core.database.sqlite.native.statistics`）** — `stat1` は `sqlite_stat1` プレフィックス重複テーブル（`Stat1Row.distinct_keys`、`is_unique_prefix`、`Stat1Table` ルックアップ）をモデル化します。`histogram` は `sqlite_stat4` 累積サンプルヒストグラム（`Stat4Histogram.estimate_eq`/`estimate_lt`/`estimate_range`）を実装します。`analyze.AnalyzeEngine` はテーブルごとの状態機械 `AeInit → AeScanningTable → AeFlushingStat1 → AeSamplingStat4 → AeFlushingStat4 → AeDone` を駆動し、`selectivity` は `PredicateShape` 述語を `combine_and`/`combine_or` を用いて `[0.0, 1.0]` にクランプされた比率へ変換します。
- **整合性チェック（`core.database.sqlite.native.integrity`）** — `error` は 5 つの `ErrorClass` バケット（`EcStructural`、`EcBtree`、`EcRecord`、`EcForeignKey`、`EcIndex`）に分類された 15 バリアントの `IntegrityError` 分類体系を定義します。`mode` は `CheckMode`（`integrity_check`、`quick_check`、`foreign_key_check`、`cell_size_check`）ごとにエラーをフィルタリングし、`report.IntegrityReport` は巡回ページ数、行数、経過時間、およびクラス別件数を集計します。`engine.IntegrityEngine` は `CmIntegrity` に対して完全な 6 フェーズシーケンスを実行し、`CmQuick` および `CmCellSize` に対しては短縮されたページ／B-tree パスを実行します。
- **バキュームおよびフリーリスト削減（`core.database.sqlite.native.vacuum`）** — `mode` は `AutoVacuumMode`（`NONE`、`FULL`、`INCREMENTAL`）および `VacuumOp` アクションにわたる `mode_permits` 許可判定をエンコードします。`incremental.IncrementalSession` は SQLite の LIFO 順で有界クォータまでフリーリストページを回収し、`relocator.Relocator` は親ポインタ書き換えのためのべき等な `(src → dst)` ページ対応および破棄ページ記録を保持します。`engine.Engine` は `EpInit → EpCounting → EpCopying → EpRewriting → EpSwapping → EpDone` を通じてフル VACUUM を駆動します。
- **差分オラクル（`core.database.sqlite.native.differential`）** — `case` および `result` は `DifferentialCase` のセットアップアクション、`CaseMode` の厳密性モード、および `RunResult` の行／副作用スナップショットを定義します。`compare` は `CmExactRows`、`CmRowsetEquivalent`、`CmErrorClass`、`CmSideEffect` にわたって Loom と参照用 C-SQLite の観測結果を突き合わせ、`oracle.DifferentialOracle` は `CaseReport` 結果を記録し、`first_mismatch()` を追跡し、1 行の CI サマリーをフォーマットします。

### 認可、バインディング、エクスポート、制限、SQL レンダリング、およびトランザクション {#operational-and-wire-subsystems}

10 個の運用サブシステムが、ステートメントバインディング、コンパイル時認可、URI およびエンコーディングのパース、日時演算、EXPLAIN 描画、リソースクォータ、SQL の展開／正規化、ダンプ／リストア、およびスキーマ単位のトランザクションを処理します。

- **オーソライザ（`core.database.sqlite.native.auth`）** — `action` は全 21 種類の `AuthAction` バリアントを描画および分類します（`is_dml`/`is_ddl`/`is_meta`/`is_read`）。`decision` は SQLite の `Deny > Ignore > Allow` 優先順位を強制し、`dispatch` は組み込みの `AllowAll` および `AuthReadOnly` フックを備えた `Authorizer` を提供します。
- **パラメータバインディング（`core.database.sqlite.native.bind`）** — `error` は 5 つの `BindError` バリアントを SQLite ステータスコード（`25`/`21`/`18`/`5`）へマッピングします。`param` は遅延 `TpZeroBlob(n)` を含む `TypedParam` をモデル化し、`index.ParamIndex` は無名（`?`）、番号付き（`?N`）、および名前付き（`:x`/`$x`/`@x`）スロットの重複を排除します。`bindset.BindSet` は 1 始まりの境界チェック、ビジーステートメントガード、ペイロード上限、および SQLite の `reset` 対 `clear` セマンティクスを強制します。
- **ダンプおよびリストア（`core.database.sqlite.native.export`）** — `value` は SQL リテラルを描画し、`from_sql_value` を通じて L6 の `SqlValue` を変換します。`schema_dump` は既定で内部の `sqlite_*` テーブルを除外しつつ依存順の DDL（`TABLE → INDEX → VIEW → TRIGGER`）を出力し、`data_dump` は `DfInsert`、RFC-4180 準拠の `DfCsv`、およびエスケープ済み `DfJsonl` を描画します。`restore.RestoreEngine` は引用符やコメントをまたいでステートメントを分割し、厳密または寛容なリプレイを実行します。
- **URI ファイル名およびテキストエンコーディング（`uri`、`text_encoding`）** — `uri/{decode, params, parser}` は `file:` URI をパーセントデコードし、認識されたキー（`vfs`、`mode`、`cache`、`psow`、`nolock`、`immutable`）を `UriParams` へ統合します。`text_encoding/{kind, bom, detect_encoding}` は UTF-8/UTF-16LE/UTF-16BE の BOM を検出し、BOM がない場合はヌルバイトのヒューリスティックへフォールバックします。
- **日時、EXPLAIN、クォータ、SQL レンダリング、およびトランザクション（`datetime`、`explain`、`limits`、`sql_render`、`txn`）** — `datetime` はミリ秒精度の `DatetimeInstant`、ユリウス日変換、オフセット付き ISO-8601 パース、14 種類の修飾子、および `strftime` を提供します。`explain` は VDBE オペコードテーブルとインデントされたクエリプランツリーを整形し、`limits.LimitTracker` は `BreachJournal` とともに `Permissive`/`SoftWarn`/`Strict` ポリシーの下で 7 種類の `LimitDimension` 上限を強制します。`sql_render` はリテラル描画、プレースホルダ展開、およびプランキャッシュ正規化を実装し、`txn.TxnEngine` はスキーマ別の `TxNone`/`TxRead`/`TxWrite` 状態とトップレベルの `autocommit` を追跡します。

### 並行性、ロック、ログ、プロファイリング、シャドウテーブル、およびステータス {#concurrency-logging-and-introspection-subsystems}

さらに 9 つのランタイムサブシステムが、行アクセス、ジャーナル／ロックプロトコル、並行性プリミティブ、シャドウカタログ、およびテレメトリをモデル化しています。

- **列アクセス、SQL 完結性、およびログ（`column`、`complete`、`log`）** — `column/{spec, value, coerce, row}` は `ColumnSpecList`、SQLite の 5 つのストレージクラス、ベストエフォートの `to_int64`/`to_double`/`to_text`/`to_blob` 型変換、および `ResultRow` をモデル化します。`complete/{state, scanner, engine}` は引用符、コメント、および `CREATE TRIGGER ... BEGIN ... END;` のネストをまたいで `sqlite3_complete_bytes` を実装し、`log/{level, record, sink, engine}` は `sqlite3_log` の通知、警告、およびエラーをしきい値フィルタ付きの有界リングバッファ経由でルーティングします。
- **ジャーナルモードおよびバイト範囲ロックファイルプロトコル（`journal_mode`、`lockfile`）** — `journal_mode/{mode, semantics, transition}` は SQLite の 6 種類のジャーナルモード（`delete`、`truncate`、`persist`、`memory`、`wal`、`off`）すべてを分類し、WAL の開始／終了に対する排他ロック付き `TransitionPlan` ステップを導出します。`lockfile/{region, state, transition}` は SQLite の 1 GiB バイト範囲ロックオフセット（`PENDING_BYTE`、`RESERVED_BYTE`、`SHARED_FIRST`）、5 状態のロック順位束、および有効な VFS バイト範囲遷移計画を定義します。
- **並行性制御（`core.database.sqlite.native.concurrency`）** — `busy` は `BusyPolicy`（`NoRetry`、`ConstantRetry`、`ExponentialRetry`）を実装します。`deadlock.WaitForGraph` は DST 実行向けに待機サイクルを反復的に検出し、`pool.DbConnectionPool` は ABA シーケンスカウンタ付きで LIFO リースを管理します。`snapshot.SnapshotTable` は WAL ウォーターマークとスキーマクッキー互換性を追跡し、`thread_safety` は接続に `SingleThread`、`MultiThread`、または `Serialized` のタグを付与します。
- **プロファイラ、シャドウカタログ、およびステータスカウンタ（`profiler`、`shadow_tables`、`status`）** — `profiler/{nodestat, opstat, session, report}` は `EXPLAIN ANALYZE` レポート向けにプランノード単位およびオペコード単位のレイテンシを記録します。`shadow_tables/{autoindex, master, sequence, temp}` は `sqlite_master`、`sqlite_temp_master`、`sqlite_sequence`、および `sqlite_autoindex_<table>_<n>` の生成を反映し、`status/{kind, counter, database, process, stmt}` は SQLite のプロセス単位、接続単位、およびステートメント単位のハイウォーターマークステータス API を実装します。

### 設定、空間索引、インクリメンタル I/O、リカバリ、および WAL インデックス {#spatial-blob-recovery-and-config-subsystems}

さらに 9 つのサブシステムが、イントロスペクション仮想テーブル、空間索引、設定ゲート、インクリメンタル BLOB I/O、拡張ロード、バルクリカバリ、および共有メモリ WAL インデックス管理をモデル化しています。

- **スキーマイントロスペクションおよび仮想テーブルヘルパー（`dbstat`、`vtab_helpers`）** — `dbstat/{page_stat, table_info, index_info, foreign_key_info, series}` はページごとの充填率とオーバーヘッド（`DbStatTable`）、`pragma_table_info`、`pragma_index_list`/`pragma_index_info`、`pragma_foreign_key_list` の複合外部キーグループ、および行数推定を備えたストリーミング `generate_series` カーソルをモデル化します。`vtab_helpers/{distinct, in_iter, nochange, on_conflict, overload}` は `DistinctHint`、`sqlite3_vtab_in_first`/`_in_next` イテレータ、`NoChangeSignal`、`OnConflictAction`、および固定長／可変長スカラーの `OverloadRegistry` 宣言を提供します。
- **独立型 R-tree ジオメトリおよびエンジン設定（`rtree`、`config`）** — `rtree/{bbox, node, split, tree, query}` は N 次元 `BoundingBox` 述語、リーフ／内部 `RNode` の被覆 MBB、Guttman の `quadratic_split`、インメモリ `RTree` の挿入／検索／削除、および `QmIntersect`/`QmCovers`/`QmContainedIn` 範囲クエリを提供します。`config/{global_op, db_op, value, engine}` は `SQLITE_CONFIG_*` および `SQLITE_DBCONFIG_*` オペコード、型付き `ConfigValue` 型変換、および `ConfigEngine` の初期化前／実行中／シャットダウンのフェーズゲートをエンコードします。
- **インクリメンタル BLOB および拡張ロード（`incrblob`、`load_extension`）** — `incrblob/{flags, error, handle, engine}` は `ro`/`rw` ハンドル、`(offset, length)` 境界チェック、`reopen`、および SQLite エラーマッピングを管理します。`load_extension/{entry_point, policy, request, engine}` は既定の `sqlite3_<stem>_init` シンボルを導出し、C レベルと SQL レベルの `LoadExtPolicy` トグルを分離し、`AutoExtensionRegistry` を追跡して `LoadEngine` を通じてリクエストを制御します。
- **RBU、データベースリカバリ、および WAL インデックス状態（`rbu`、`recover`、`wal_index`）** — `rbu/{stage, progress, outcome, handle}` は Resumable Bulk Update のステージ（`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`）および単調増加の `BpProgress` カウンタを追跡します。`recover/{config, stats, outcome, handle}` は `SQLITE_RECOVER_*` オプション、`RecoveryStats`、および URI／SQL コールバックによるリカバリハンドルをモデル化し、`wal_index/{header, hash, reader, state}` は 48 バイト二重コピー `WalIndexHeader` のシリアライズ、8192 スロットの `HashGroup` ページ対フレームテーブル、5 スロットの `ReaderMarks` チェックポイントローウォーターマーク、およびマルチグループ `WalIndexState` 逆引きルックアップを実装します。

### C-API ライフサイクル、エラー／結果カタログ、ウィンドウフレーム、およびファジング {#capi-lifecycle-catalogues-and-fuzzing-subsystems}

さらに 11 個のサブシステムが、SQLite の C-API ライフサイクル規則、ワイヤフォーマットカタログ、ウィンドウフレームセマンティクス、およびファジングハーネスを固定化しています。

- **エラー、行変更、および busy／close ライフサイクル（`errors`、`changes`、`busy_timeout`、`close_api`）** — `errors/{code, message, engine}` はプライマリおよび 32 ビット拡張 SQLite エラーコード、パースバイトオフセット、システム errno、および `sqlite3_err*` ヘルパーをモデル化します。`changes/{counter, engine, snapshot}` は直接／補助の行変更、32/64 ビット変更件数、および `ChangeSnapshot` 差分を追跡します。`busy_timeout/{handler, timeout, engine}` は SQLite の段階的リトライスケジュールと単一スロットのビジーハンドラ置換を実装し、`close_api/{mode, state, engine}` は `sqlite3_close`（`SQLITE_BUSY`）と `sqlite3_close_v2` による `CsClosed` へのゾンビドレインをモデル化します。
- **インメモリイメージおよびヒープ統計（`deserialize`、`memory_stats`）** — `deserialize/{flags, image, engine}` は `SQLITE_DESERIALIZE_*` ビットセット、1 始まりの `DbImage` ページング、ゼロパディングを行う `SerializeEngine`、および読み取り専用優先の `DeserializeEngine` 優先規則を管理します。`memory_stats/{counter, engine, release}` はソフト／ハードヒープ上限、`sqlite3_memory_highwater` リセットセマンティクス、および `RelaxationAttempt` 解放クォータを公開します。
- **VDBE オペコード／結果カタログおよびウィンドウフレーム（`opcode_catalog`、`result_codes`、`window_frame_api`）** — `opcode_catalog/{metadata, operand_shape, effects, error_codes}` はワイヤコード、スロット配置、純粋性／DML／ホイスト効果、および `OpcodeDbError` マッピングを固定します。`result_codes/{changeset, checkpoint, function, vtab}` は競合、チェックポイント、関数フラグ、および仮想テーブル制約の C-API 定数を集約し、`window_frame_api/{frame_unit, frame_bound, exclude_clause, frame_spec}` は `ROWS`/`RANGE`/`GROUPS` フレーム、境界、および `EXCLUDE` 句を検証します。
- **ファジングハーネスおよび正規テストベクタ（`fuzz`、`test_vectors`）** — `fuzz/{mutation, corpus, crash, grammar, format, wal}` は、エージング対応の `Corpus` およびシグネチャ重複排除を行う `CrashBucket` とともに、`DstSeed` 上で動作する決定論的な SQL 文法、ファイルフォーマットバイト、および WAL フレームの各ミューテータを提供します。`test_vectors/{varint, record_encoding, wal_checksum, btree_cell}` は、varint、レコード、WAL チェックサム、および B-tree セルにわたる正規ワイヤフォーマットのテストベクタを供給します。

### C-API バックアップ、セッションストリーミング、拡張機能、CTE、および VFS 制御 {#capi-session-extensions-and-vfs-control-subsystems}

さらに 12 個の C-API サブシステムが、インクリメンタル保守、型付きポインタバインディング、チェンジセット反復処理、ユーザー関数／照合順序の登録、CTE、コールバック実行、および VFS ファイル制御をモデル化しています。

- **保守および WAL チェックポイント C-API（`autovacuum_pages_api`、`backup_api`、`checkpoint_api`）** — `autovacuum_pages_api/{request, decision, engine}` は空きページ比率を計算して回収ポリシーを呼び出します。`backup_api/{handle, outcome, request}` は `sqlite3_backup_step` のページバジェット、進捗率、およびリトライ可能／終端の `BackupOutcome` 値をモデル化し、`checkpoint_api/{autoconfig, progress, request}` は `sqlite3_wal_autocheckpoint` のしきい値と残りの WAL バックフィルフレームを追跡します。
- **型付きポインタバインディングおよびセッションストリーミング（`bind_pointer`、`changegroup`、`changeset_iter`）** — `bind_pointer/{tag, handle, engine}` は 1 始まりのタグ検査付き `sqlite3_bind_pointer` / `sqlite3_value_pointer` 分離を強制します。`changegroup/{group, ingest, outcome}` はスキーマに結び付いたチェンジセット統合の入力と結果を追跡し、`changeset_iter/{op, iter_state, apply}` は `INSERT`/`UPDATE`/`DELETE` 列テーブル、`SQLITE_ROW`/`SQLITE_DONE` イテレータ状態、`FilterVerdict`、および `ApplyFlags` をモデル化します。
- **ユーザー関数、照合順序、および実行コンテキスト（`context_api`、`create_collation`、`create_function`）** — `context_api/{auxdata, result, context}` は引数ごとの `AuxRegistry` スロット、`FnResult` 値、および一度限りの `sqlite3_aggregate_context` サイズ設定を管理します。`create_collation/{spec, needed, outcome}` はエンコーディングと `sqlite3_collation_needed` フックを検証し、`create_function/{kind, spec, outcome}` はスカラー／集約／ウィンドウコールバックを分類して `n_arg` の境界（`-1..=127`）を検査します。
- **CTE、`sqlite3_exec`、および VFS ファイル制御（`cte_api`、`exec`、`file_control`）** — `cte_api/{materialization, definition, clause}` は `MATERIALIZED` / `NOT MATERIALIZED` ヒント、明示的な列引数数、および重複 CTE 検出を追跡します。`exec/{callback, row, engine}` は `CallbackDecision`、型付き `ExecRow` 列、および `ExecOutcome` をモデル化し、`file_control/{opcode, request, result}` は `SQLITE_FCNTL_*` コード、書き込み可否、および `SQLITE_NOTFOUND` による VFS チェーンカスケードをマッピングします。

### C-API ライフサイクル、FTS5、クエリプランニング、算術演算、および整合性サブシステム {#capi-lifecycle-fts5-planning-and-integrity-subsystems}

さらに 17 個の純粋 Verum サブシステムが、C-API ファイル名とライフサイクル、フリーリストおよびホットジャーナルのストレージ検査、FTS5 拡張／ランキングサーフェス、SQL プランナー／インデックス／DDL モデル、ならびに検査付き整数オーバーフローと整合性ウォークをカバーしています。

- **ファイル名、ステートメント／アロケータライフサイクル、およびランタイム初期化（`filename_api`、`finalize`、`free_api`、`get_table_api`、`initialize`）** — `filename_api/{filename, uri, engine}` は `-journal`/`-wal`/`-mj` サイドカーを導出し、`sqlite3_uri_{parameter,boolean,int64,key}` を実装します。`finalize/{action, outcome}` は `finalize`/`reset`/`clear_bindings` および最終ステップ継続エラーの集約をモデル化します。`free_api/{ptr, engine}` は OOM 時のハンドル保持を備えた `sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize` 追跡を提供し、`get_table_api/{matrix, engine}` は `(nRow + 1) * nColumn` の `ResultMatrix` テーブルを構築します。さらに `initialize/{phase, engine}` が冪等な `sqlite3_initialize` サブシステム立ち上げを駆動します。
- **FTS5 仮想テーブル登録および BM25 ランキング（`fts5_api`、`fts5_ranking_api`）** — `fts5_api/{api, registration}` は `Fts5Api` の `iVersion` ゲート（v2 トークナイザ向け `>= 3`）および重複検査付きトークナイザ／補助関数レジストリをエンコードします。`fts5_ranking_api/{params, score}` は `Bm25Params`（`k1=1.2`、`b=0.75`）、単調な `idf_rank`、長さ正規化済み `term_score`、および反転された SQLite の `bm25()` 極性をモデル化します。
- **クエリプランニング、結合、DDL、およびインデックスメタデータ（`full_outer_join_api`、`generated_col_api`、`having_clause_api`、`identifier_quote_api`、`index_key_sort_api`、`index_variants`）** — `full_outer_join_api/{join_kind, pair, plan}` は `FULL OUTER JOIN` 向けに `JsLeftThenRightFillup` を選択し、外部結合／CROSS 結合の並替ゲートを固定します。`generated_col_api/{storage, spec}` は `VIRTUAL` とディスク消費型の `STORED` 生成列を分離し、`having_clause_api/{reference, rule}` は `GROUP BY` と集約の妥当性を強制します。`identifier_quote_api/{style, classify}` は SQL-92、MSSQL、および MySQL の識別子区切り記号を分類し、`index_key_sort_api/{nulls_policy, key_column}` と `index_variants/{kind, descriptor, estimator}` が `NULLS FIRST`/`LAST` 解決、インデックス列カバレッジ、および種別ごとのコスト調整をモデル化します。
- **フリーリスト構造、ホットジャーナル検出、オーバーフロー算術、および整合性ウォーク（`freelist_api`、`hot_journal_detector`、`integer_overflow_api`、`integrity_walker_api`）** — `freelist_api/{kind, trunk}` は 8 バイトヘッダ／4 バイトリーフスロットのトランク容量を計算します。`hot_journal_detector/{signal, verdict}` は読み取り／リプレイ前に 5 つのジャーナル状態を分類し、`integer_overflow_api/{policy, arithmetic}` は `OpPromoteReal`/`OpWrap`/`OpError` 既定値と `INT64_MIN` を含む厳密な `Int64` オーバーフロー検証を組み合わせます。さらに `integrity_walker_api/{finding, walker}` が構造的／論理的な検出事項に重要度ランクを付け、`PRAGMA integrity_check` のレポート件数をフォーマットします。

### 割り込み、I/O 仮想テーブル、JSON1/JSONB、キーワード、上限、およびアロケータサブシステム {#interrupt-json-keyword-and-allocator-subsystems}

さらに 18 個の純粋 Verum サブシステムが、協調的キャンセル、ステートメントカーソルと VFS I/O 仮想テーブル、JSON1/JSONB 仕様サーフェス、SQLite キーワードおよびスキーマメタデータ、ランタイム上限、数学関数レジストリ、ならびにカスタムアロケータ／障害注入フックをカバーしています。

- **キャンセル、I/O 仮想テーブル、ステートメント反復、およびジャーナルヘッダ（`interrupt`、`interrupt_deadline`、`io_methods`、`iter`、`journal_header_api`）** — `interrupt/{token, engine}` は `ItArmed` → `ItFiring` → `ItServed` のキャンセルライフサイクルと VDBE ティック間隔を駆動します。`interrupt_deadline/{deadline, engine}` は一度だけ発火するナノ秒期限を追加し、`io_methods/{method_set, version}` は v1/v2/v3 `sqlite3_io_methods` の WAL および mmap ケーパビリティを検証します。`iter/{outcome, cursor, collect}` は `SQLITE_ROW`/`DONE`/`BUSY`/`MISUSE` の結果を終端安全な `StmtCursor` と `collect_all` ループでラップし、`journal_header_api/{constants, header}` は 28 バイトのロールバックジャーナルマジック、2 の冪乗のページ／セクタサイズ、および `0xFFFFFFFF` の同期前長さを検証します。
- **JSON1 および JSONB 仕様サーフェス（`json1_fn_taxonomy`、`json_each_api`、`json_path_api`、`json_subtype`、`jsonb_binary_format`）** — `json1_fn_taxonomy/{kind, entry}` は全 16 個の JSON1 関数と引数数の境界を一覧化します。`json_each_api/{mode, row_shape}` は `json_each`/`json_tree` の 8 列出力をモデル化し、`json_path_api/{segment, path}` は `$` ルート限定の整形式性と具体パス対ワイルドカードパスの規則を強制します。`json_subtype/{tag, dispatch}` は `'J'`（`0x4A`）サブタイプ伝播を管理し、`jsonb_binary_format/{element, header}` は 13 種の JSONB 要素ニブルおよび 1 バイトインラインまたは 1/2/4/8 バイト拡張長ヘッダをエンコード／デコードします。
- **キーワード、スキーマメタデータ、および数学レジストリ（`keyword_api`、`keyword_conflict_table`、`master_btree_meta`、`math_fn_package`）** — `keyword_api/{table, engine}` は正準の SQLite キーワード一覧上で `sqlite3_keyword_{count,name,check}` を公開します。`keyword_conflict_table/{class_, entry}` は完全予約語、文脈予約語、およびフォールバックキーワードを文法位置別に分類し、`master_btree_meta/{meta, row}` はヘッダの `MetaSlot` インデックス（`0..7`、`15`）および `sqlite_schema` 行／内部自動インデックスをマッピングします。さらに `math_fn_package/{kind, registry}` が SQLite の 30 個の組み込み数学関数を 7 グループにわたって登録します。
- **上限、ルックアサイド、カスタムメモリ仮想テーブル、および malloc 障害注入（`limits_api`、`lookaside_allocator_api`、`mem_methods`、`malloc_fault_injection`）** — `limits_api/{category, budget}` は `sqlite3_limit` の照会／引き下げ／クランプ意味論で全 12 種の `SQLITE_LIMIT_*` ハード上限を強制します。`lookaside_allocator_api/{config, stats}` は 120 KB ルックアサイドスロット、ヒット率、および枯渇をモデル化し、`mem_methods/{vtable, stats, engine}` は `sqlite3_mem_methods` の有効性と 8 バイト `default_roundup` を検査します。さらに `malloc_fault_injection/{schedule, engine}` が決定論的な `FsAfterNth`/`FsEveryNth`/`FsAlways` の ENOMEM スケジュールを駆動します。

### VFS/mmap、ミューテックス、ページャ／pcache、プランナーヒント、および prepare サブシステム {#vfs-mutex-pager-pcache-and-prepare-subsystems}

さらに 18 個の純粋 Verum サブシステムが、インメモリ／mmap VFS ポリシー、OS およびミューテックス抽象化、ページャ／pcache 状態機械、SQL プランナーのバリアおよびプレフィックス最適化、PRAGMA インベントリ、ならびに `sqlite3_prepare` / `open_v2` 接続セットアップをカバーしています。

- **VFS メモリ／mmap ポリシー、OS 初期化、および `open_v2`（`memdb_vfs_api`、`mmap_region_api`、`os_init_api`、`open_v2`）** — `memdb_vfs_api/{policy, uri}` は最大サイズ／不変 memdb 上限および `:memory:` / `file:/memdb` URI を追跡します。`mmap_region_api/{policy, region}` は `SQLITE_MAX_MMAP_SIZE` 上限とリージョン包含／重複を強制し、`os_init_api/{phase, engine}` は `sqlite3_os_init` / `sqlite3_os_end` を駆動します。さらに `open_v2/{flags, target, result}` が `SQLITE_OPEN_*` フラグを検証し、ターゲット種別を解決して結果をラップします。
- **ミューテックス抽象化およびステートメントレジストリ（`mutex`、`mutex_assertions`、`next_stmt`、`prepare`、`pragma_op_list`）** — `mutex/{kind, state, methods}` は SQLite の 11 種の `MutexClass` コード、高速／再帰所有状態、および `NoopMethods`/`TrackingMethods` を実装します。`mutex_assertions/{mode, engine}` はデバッグ時の `sqlite3_mutex_held`/`notheld` アサーション対リリース時ノーオペをモデル化し、`next_stmt/{stmt_list, engine}` は接続の生存ステートメントを走査します。`prepare/{flags, request, result}` は `sqlite3_prepare[_v2|_v3]` のフラグと結果を捕捉し、`pragma_op_list/{category, names}` は SQLite の正準 PRAGMA 分類体系を索引化します。
- **ページャ状態機械、オーバーフローページ、および完全な pcache スタック（`pager_state_machine`、`overflow_page_api`、`page_struct`、`pcache_api`、`pcache_dirty_list`、`pcache_methods`）** — `pager_state_machine/{state, transition}` は全 7 つのページャ状態にわたってロック／書き込み不変条件を検証します。`overflow_page_api/{layout, chain}` はインライン対オーバーフローのペイロード分割とチェーン数を計算し、`page_struct/{extra, page}` は `PCACHE_HDRSZ` アラインメントをモデル化します。`pcache_api/{page_slot, cache, engine}` は LRU ピン留め、ダーティ追跡、および切り詰めを実装し、`pcache_dirty_list/{state, list}` は MRU/LRU ダーティ退避を管理します。さらに `pcache_methods/{flags, vtable, engine}` が `sqlite3_pcache_methods2` の割り当て要求をゲート制御します。
- **結合順序バリア、部分インデックス、および LIKE/GLOB プレフィックス最適化（`omit_join_ordering`、`partial_index_api`、`prefix_like_opt`）** — `omit_join_ordering/{reason, lattice}` はハードバリア対優先結合バリアをビットマップ束で合成します。`partial_index_api/{spec, applicability}` は部分インデックス含意を分類し（`usable`/`unusable`/`inconclusive`）、`prefix_like_opt/{pattern, range}` はワイルドカードを含まないプレフィックスを抽出して半開区間 `[lo, hi)` のプランナースキャン境界を計算します。

### Preupdate、フォーマット／PRNG、プランナールール、result/RETURNING、R-tree、およびセーブポイントサブシステム {#preupdate-planner-result-returning-and-savepoint-subsystems}

さらに 18 個の純粋 Verum サブシステムが、preupdate フック、SQLite `printf`/PRNG/乱数、VM 進捗コールバック、サブクエリプランナー変換、セッションリベース、再帰 CTE、メモリ解放、関数 result/RETURNING API、行値および rowid、R-tree ジオメトリ／インデックスメタデータ、ならびにセーブポイントスタックをカバーしています。

- **preupdate フック、進捗コールバック、グローバルメモリ解放、およびリベース（`preupdate_api`、`progress`、`release_memory_global`、`rebaser`）** — `preupdate_api/{context, value_view}` は `INSERT`/`DELETE`/`UPDATE` の rowid／列 preupdate コンテキストおよび `old`/`new` 値ビューのアクセスガードをモデル化します。`progress/{handler, tick, engine}` は周期的な VM オペコード進捗コールバックと割り込み判定を発火し、`release_memory_global/{request, engine}` は `sqlite3_release_memory` の回収可能プール集計を駆動します。さらに `rebaser/{config, handle, outcome}` がセッション競合リベースの設定、ハンドル、および結果を管理します。
- **SQLite `printf`、ARC4 PRNG、および乱数 API（`printf_api`、`prng`、`randomness_api`）** — `printf_api/{conv, builder, engine}` は有界ビルダーと集計を伴う SQLite 変換指定子（`%q`/`%Q`/`%w`/`%z`）を処理します。`prng/{seed, arc4, engine}` は決定論的な ARC4 キーストリーム生成と `reset_prng` を提供し、`randomness_api/{request, engine}` は `sqlite3_randomness` のノーオペ、再シード、および充填遷移を追跡します。
- **サブクエリプランナー変換および再帰 CTE キュー（`pushdown_filter_api`、`query_flattening_rule`、`query_invariant_hoist`、`recursive_cte_queue`）** — `pushdown_filter_api/{target, eligibility}` は `LIMIT`／ウィンドウ／`DISTINCT` バリアを越えた WHERE プッシュダウンをゲート制御します。`query_flattening_rule/{rule, context}` は SQLite の 21 個のサブクエリ平坦化条件を評価し、`query_invariant_hoist/{dependency, plan}` は巻き上げ対象となるループ不変式を揮発式から分離します。さらに `recursive_cte_queue/{mode, queue}` が BFS/DFS ワークキューと最大深度を追跡します。
- **関数結果、`RETURNING`、行値、および rowid（`result_api`、`returning_clause_api`、`row_value_api`、`rowid_api`）** — `result_api/{error, payload, engine}` は `sqlite3_result_*` ペイロード、サブタイプ、およびエラーをクリアする上書きを処理します。`returning_clause_api/{spec, row, engine}` は `RETURNING` 射影（`*`／列／rowid／式）を展開して出力行のアリティを検証し、`row_value_api/{shape, compare}` はタプルアリティ検査、NULL 安全な比較、および 3 値論理 `Tri` を実装します。さらに `rowid_api/{kind, policy}` がクラシック、`INTEGER PRIMARY KEY`、`AUTOINCREMENT`、および `WITHOUT ROWID` テーブルと割り当て方式を分類します。
- **R-tree ジオメトリ／インデックスメタデータおよびセーブポイントスタック（`rtree_geom`、`rtree_index_info`、`savepoint_ops_api`）** — `rtree_geom/{verdict, registration}` は `outside`/`partial`/`inside` の部分木枝刈りと `(name, kind)` で重複排除されたジオメトリコールバックレジストリをエンコードします。`rtree_index_info/{bbox, node}` は N 次元バウンディングボックスの交差／広がりとページファンアウト閾値を計算し、`savepoint_ops_api/{op, stack}` はネストされたセーブポイントスタック上で `BEGIN`、`ROLLBACK TO`、および `RELEASE` の巻き戻しを適用します。

### Scanstatus、スキーマ／セッション、シャットダウン、スナップショット、ソータ／ヒープ、およびステートメントサブシステム {#scanstatus-schema-session-snapshot-sorter-and-stmt-subsystems}

さらに 18 個の純粋 Verum サブシステムが、`scanstatus_v2` プロファイリング、スキーマ移行およびヘッダバージョンカウンタ、セッションアタッチおよび仮想テーブルシャドウ命名、エンジンの順序立てたシャットダウンとスリープクランプ、WAL スナップショットおよび分離レベル、ソフトヒープ圧迫および外部ソート、SQLAR アーカイブ、集約／ステートメントイントロスペクション、パラメータマッピング、文字列照合、ならびにサブジャーナルレコードをカバーしています。

- **Scanstatus プロファイリング、スキーマ移行、およびヘッダバージョンカウンタ（`scanstatus_v2`、`schema_migration_state`、`schema_version_api`）** — `scanstatus_v2/{flags, fetch, reset}` は `SQLITE_SCANSTAT_*` フィールド、複合フェッチリクエスト、値形状検査、およびリセットカウンタをモデル化します。`schema_migration_state/{phase, session}` は 7 フェーズのスキーマ再構築、書き込みロックフェーズ、および行／インデックス進捗を追跡します。さらに `schema_version_api/{counters, engine}` が `schema_version`、`user_version`、`application_id` マジックナンバー、および読み取り専用／書き込み可能ガードを管理します。
- **セッションハンドル、アタッチ規則、および仮想テーブルシャドウメタデータ（`session_api`、`session_attach_api`、`shadow_vtab_meta_api`）** — `session_api/{handle, op, outcome}` はテーブルアタッチ、12 種のセッション API 操作、および正規化された結果を駆動します。`session_attach_api/{mode, session}` は明示／全件／フィルタ指定のアタッチを強制し、仮想テーブルおよび WITHOUT ROWID テーブルをスキップします。さらに `shadow_vtab_meta_api/{fts5_family, rtree_family}` が FTS5 および R-tree のシャドウテーブル接尾辞と作成規則を列挙します。
- **順序立てたシャットダウン、スリープクランプ、および WAL スナップショット／分離 API（`shutdown`、`sleep_api`、`snapshot_api`、`snapshot_isolation_api`）** — `shutdown/{subsystem, phase, engine}` は排出／クローズのマイクロステップにわたり、5 つのサブシステムを初期化の逆順で終了処理します。`sleep_api/{request, engine}` はノーオペリクエストと最小粒度下限クランプを処理し、`snapshot_api/{handle, op, result}` は WAL ウォーターマークの順序付けと `sqlite3_snapshot_*` 操作の正規化を行います。さらに `snapshot_isolation_api/{handle, level}` が `READ COMMITTED`、`REPEATABLE READ`、および `SERIALIZABLE` の読み取りアノマリーとスナップショット同一性を分類します。
- **ソフトヒープ圧迫、外部 PMA ソート、SQLAR アーカイブ、およびサブジャーナル（`soft_heap`、`sorter_api`、`sqlar_api`、`subjournal_api`）** — `soft_heap/{limit, pressure, engine}` はハイウォーター使用量、圧迫コールバック、および回収／ハードリミット受入制御を追跡します。`sorter_api/{state, pma, engine}` は自動スピルする PMA ランおよびマージ排出を管理し、`sqlar_api/{compress, entry}` は圧縮閾値とファイル／ディレクトリアーカイブ比率を判定します。さらに `subjournal_api/{mark, record}` がセーブポイントのロールバック件数、切り詰めマーク、およびディスク上のサブジャーナルレコードオフセットを計算します。
- **集約コールバック、ステートメントイントロスペクション、パラメータスロット、および文字列照合（`stmt_aggregate_api`、`stmt_introspect`、`stmt_param_mapping`、`strcmp_api`）** — `stmt_aggregate_api/{callback, lifecycle}` は通常対ウィンドウの `xStep`/`xFinal`/`xValue`/`xInverse` コールバックと生存ウィンドウ行を追跡します。`stmt_introspect/{counter, flags, sql_view}` は `SQLITE_STMTSTATUS_*` カウンタ、`busy`/`readonly`/`explain` フラグ、および原文／展開済み／正規化 SQL ビューを公開し、`stmt_param_mapping/{form, mapping}` は `?`/`?NNN`/`:name`/`@name`/`$name` プレースホルダを 1 始まりスロットへ対応付けます。さらに `strcmp_api/{compare, glob, like}` が反復型 `stricmp`/`strnicmp`、`strglob`、およびエスケープ対応 `strlike` 照合を提供します。

### サブプログラム、テストハーネス、トレース、トリガ、2PC、および unlock-notify サブシステム {#subprograms-testing-trace-trigger-2pc-and-unlock-subsystems}

さらに 18 個の純粋 Verum サブシステムが、VDBE サブプログラム、テーブルリフレクション、一時／データディレクトリスロット、テスト制御オペコード、統合テストハーネス、スレッドセーフモードのダウングレード規則、SQL／FTS5 トークン化、トレース v1/v2 コールバック、トリガ仕様、2 フェーズコミット、トランザクションロールバック操作、一意性／外部キー制約、Unix VFS ロック方式、unlock-notify デッドロック検出、および `UPDATE ... FROM` 検証をカバーしています。

- **VDBE サブプログラム、テーブルリフレクション、一時パス、およびスレッド安全性（`subprograms`、`table_metadata`、`temp_path`、`threadsafe`）** — `subprograms/{program, recursion, registry}` はトリガ／CTE サブプログラム、有界の `RecursionGuard` 循環検出、および `DROP TABLE` 無効化を追跡します。`table_metadata/{column_info, query}` は自動採番の整合性を検査して SQLite 型親和性を導出し、`temp_path/{slot, engine}` は `sqlite3_initialize` 以降の一時／データスロット凍結を強制します。さらに `threadsafe/{mode, engine}` が SQLite のダウングレード専用スレッドモデルを強制します。
- **テスト制御オペコード、統合テストハーネス、およびトークナイザ（`test_control`、`testing`、`token_kind_api`、`tokenizer_interface_api`）** — `test_control/{opcode, engine}` は 29 個の `SQLITE_TESTCTRL_*` オペコードを本番安全性に応じて分類します。`testing/{coverage, differential, dst, fuzz, test_vectors}` はフェーズカバレッジクォータ、行セット／エラー差分比較器、決定論的クロック／スケジューラ／台帳、`PropertyMutator` ファザー、およびバイトベクタを統合します。`token_kind_api/{kind, properties}` は 13 種の SQL 字句解析トークンクラスとバイトスパンを分類し、`tokenizer_interface_api/{method, token}` が FTS5 の `xTokenize` モードおよび同位置トークンストリームをモデル化します。
- **トレース v1/v2 サーフェス（`trace`、`trace_v1_legacy`、`trace_v2_api`）** — `trace/{event, payload, handler}` は `TraceMask` ビットセット、型付き stmt／profile／row／close ペイロード、および `TraceHandler` オブザーバを構成します。`trace_v1_legacy/{kind, engine}` は非推奨の `sqlite3_trace` / `sqlite3_profile` フックを維持し、`trace_v2_api/{mask, callback, engine}` が `sqlite3_trace_v2` の有効化／無効化遷移と配信済み対破棄イベントカウンタを追跡します。
- **トリガ、2PC、ロールバック操作、および一意性／外部キー制約（`trigger_action_api`、`two_phase_commit_api`、`txn_rollback_ops`、`unique_constraint_api`）** — `trigger_action_api/{timing, event, spec}` は `BEFORE`/`AFTER`/`INSTEAD OF` のビュー対テーブル制約と `OLD`/`NEW` 可視性をモデル化します。`two_phase_commit_api/{phase, coordinator}` はマルチ DB のマスター／サブジャーナルコミットとクラッシュリカバリフェーズを駆動し、`txn_rollback_ops/{mode, op, outcome}` は `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE` ロックとトランザクション結果をエンコードします。さらに `unique_constraint_api/{kind, fk_action, constraint}` が `PRIMARY KEY`/`UNIQUE` セマンティクス、5 種の参照アクション、および複合外部キーのアリティ検査を捕捉します。
- **Unix VFS ロック方式、unlock-notify デッドロック検査、および `UPDATE ... FROM`（`unix_vfs_lock_style`、`unlock_notify`、`update_from_api`）** — `unix_vfs_lock_style/{style, decision}` はファイルシステム機能と `unix-none` オーバーライドから `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` ロックを解決します。`unlock_notify/{request, engine}` は待ちグラフを追跡し、自己循環および推移的循環を `SQLITE_LOCKED`（`6`）で拒否してブロッカー解放時に待機者を排出します。さらに `update_from_api/{source, spec}` がソース種別を検査し、自己結合によるターゲット更新を拒否します。

### Upsert、値／VDBE モデル、不変条件、VFS／仮想テーブル、WAL2／チェックポイント、および WHERE／ウィンドウサブシステム {#upsert-value-verify-vfs-vtab-wal-and-where-subsystems}

さらに 23 個の純粋 Verum サブシステムが、UPSERT、UTF-16、VACUUM INTO、`sqlite3_value` およびレジスタモデル、純粋な構造的不変条件、バージョン／VFS／SHM API、ビュー／仮想テーブルメタデータ、WAL2／WAL フレーム／チェックポイント計画、WHERE コストモデル、Win32 VFS パス、ウィンドウパーティション、および `xFilter` argv フレームにわたって `u..z` カタログサーフェスを完結させます。

- **UPSERT、UTF-16、`VACUUM INTO`、および `sqlite3_value`／VDBE レジスタモデル（`upsert_api`、`utf16_codec`、`vacuum_into_api`、`value_api`、`value_dup_api`、`vdbe_register_model`）** — `upsert_api/{action, target, clause}` は `ON CONFLICT` のターゲットとアクションをモデル化し、`utf16_codec/{byte_order, codec}` は LE/BE の `u16` 単位のエンコード／デコードとペアスワップを行います。`vacuum_into_api/{mode, spec}` は排他的なインプレース再構築と並行実行可能な `VACUUM INTO` を分離し、`value_api/{datatype, value, engine}` および `value_dup_api/{handle, registry}` は `sqlite3_value_*` アクセサと二重解放に対して安全な複製を公開します。さらに `vdbe_register_model/{kind, flags, cell}` が排他的な `MEM_*` バッファ所有権ビットを強制します。
- **構造的不変条件およびバージョン／VFS／SHM レジストリ（`verify`、`version_api`、`vfs_api`、`vfs_xshm_methods`、`win32_vfs_paths`）** — `verify/{btree_invariants, file_format_invariants, sql_semantics, vdbe_register_consistency, wal_invariants}` は B-tree の順序／充填率、ファイルヘッダの妥当性、結合／集約の境界、VDBE タグ束、および WAL リカバリ不変条件を規定します。`version_api/{identity, compile_option, engine}` は `sqlite3_libversion` および大文字小文字を区別しない `SQLITE_*` コンパイルオプションを提供し、`vfs_api/{entry, registry}` は VFS 登録とデフォルト昇格を管理します。`vfs_xshm_methods/{method, lock_op}` は 8 スロットの `SQLITE_SHM_*` ロック範囲を検証し、`win32_vfs_paths/{kind, prefix}` が Win32 の `MAX_PATH` 長パス（`\\?\` / `\\?\UNC\`）プレフィックス付与を処理します。
- **ビューバリアントおよび仮想テーブルメタデータ／ディスパッチ（`view_variants_api`、`virtual_column_api`、`vtab_collation`、`vtab_in`、`vtab_module`、`xfilter_argv_api`）** — `view_variants_api/{scope, spec}` は `main`/`temp`/アタッチ済みビュースコープを追跡し、`virtual_column_api/{kind, spec}` は通常列、`HIDDEN` 列、および `VIRTUAL`/`STORED` 生成列を分離します。`vtab_collation/{lookup, engine}` は `BINARY` フォールバック付きで制約ごとの照合順序を解決し、`vtab_in/{mode, registry}` は `sqlite3_vtab_in` の query/commit/revert 状態を追跡します。`vtab_module/{method_set, version}` は必須の仮想テーブルスロットと `iVersion` 1〜4 の整合性を検証し、`xfilter_argv_api/{slot, frame}` が `LIMIT`/`OFFSET` プッシュダウンフレームを検査します。
- **WAL2 デュアルスロットモード、WAL フレームレイアウト、およびチェックポイント計画（`wal2_mode_api`、`wal_frame_layout`、`walblock`）** — `wal2_mode_api/{slot, engine}` は単一ライターの `wal-0`/`wal-1` ローテーションとチェックポイント排出を調整します。`wal_frame_layout/{constants, file_header, frame_header}` は 32 バイトのファイルヘッダ、24 バイトのフレームヘッダ、マジック値、ページサイズ、およびソルトを検証し、`walblock/{mode, result, engine}` が `PASSIVE`、`FULL`、`RESTART`、および `TRUNCATE` チェックポイント向けの段階的な計画を構築します。
- **WHERE プランナー項、対数推定（log-est）コストモデル、およびウィンドウパーティション（`where_clause_term_api`、`where_loop_cost_model`、`window_partition_api`）** — `where_clause_term_api/{operator, term, clause}` はインデックス適用可能（sargable）な項、カーソルスコープ、および結合等価を分類します。`where_loop_cost_model/{logest, loop_}` は固定小数点の対数推定コストとループ優越性を計算し、`window_partition_api/{boundary, runner}` がパーティション境界を検出してパーティションごとの行数を追跡します。

### 親和性、バインド、bitvec、B-tree セル、changeset、チェックポイント、照合順序、およびコミットサブシステム {#affinity-bind-bitvec-changeset-checkpoint-and-commit-subsystems}

`a..c` カタログ配下のさらに 22 個の純粋 Verum サブシステムが、SQLite の型親和性、`ALTER TABLE` 制約、`ATTACH`/`DETACH` および認可フック、パラメータ／blob／テキスト／zeroblob バインド、ページャー bitvec と B-tree セルヘッダ、changeset 適用ポリシーとオペコード、チェックポイント範囲、ファイルチェックサム、クライアントデータスロット、照合順序、列の由来／UTF-16 アクセサ、2 フェーズコミット通知、コンパイルオプションカタログ、および `CREATE TABLE` の列推論をカバーしています。

- **親和性、スキーマ変更、`ATTACH`/`DETACH`、および認可フック（`affinity_matrix_api`、`alter_table_api`、`attach_detach_api`、`authorizer_api`）** — `affinity_matrix_api/{affinity, classify}` は SQLite §3.1 の大文字小文字を区別しない親和性規則、STRICT 互換性、および強制変換優先順位を実装します。`alter_table_api/restriction` は `ADD COLUMN` および `DROP COLUMN` のスキーマ拒否を分類し、`attach_detach_api/{directive, engine}` は予約済みの `main`/`temp` エイリアス、アタッチ上限、および大文字小文字を区別しない検索を強制します。さらに `authorizer_api/{decision, engine}` が `SQLITE_OK`/`DENY`/`IGNORE` のプリペアブロック判定とスロット状態をモデル化します。
- **パラメータ、blob、テキスト、および zeroblob バインド（`bind_blob_v2`、`bind_parameter_api`、`bind_text_v2`、`bind_zeroblob`）** — `bind_blob_v2/{spec, engine}` は 32 ビット v1（`INT32_MAX`）および 64 ビット v2 の blob サイズを検証し、違反を `SQLITE_RANGE`/`MISUSE`/`TOOBIG` にマッピングします。`bind_parameter_api/{descriptor, table}` は `?`/`?NNN`/`:name`/`@name`/`$name` パラメータを 1 始まりスロットへ対応付け、`bind_text_v2/{spec, engine}` は UTF-16 バインドで偶数バイト数を強制します。さらに `bind_zeroblob/{spec, engine}` が負の v1 サイズを長さゼロの blob にクランプし、v2 バインドでは接続の `LimitBudget` 上限を強制します。
- **bitvec および B-tree セル解析（`bitvec_api`、`bitvec_test_api`、`btree_cell_parse_api`）** — `bitvec_api/{node, bitvec}` は 512 バイト（4096 ビット）のリーフ、125 エントリのハッシュノード、および 126 要素での内部ノードへの昇格をモデル化します。`bitvec_test_api/{bitvec, harness}` は重複／ミスカウンタ付きでバイト丸め `PagerBitmap` の set/clear/reset スケジュールを駆動し、`btree_cell_parse_api/{cell_kind, parsed}` がページ種別バイト（`0x0D`/`0x05`/`0x0A`/`0x02`）、オーバーフローチェーン、および構造的不変条件を検証します。
- **changeset ポリシー／オペコード、チェックポイント、チェックサム、およびクライアントデータ（`changeset_apply_policy`、`changeset_op_codes`、`checkpoint_frame_range`、`cksm_file`、`client_data`）** — `changeset_apply_policy/{flags, policy}` は `SQLITE_CHANGESETAPPLY_*` ビットおよび競合ごとの結果を追跡します。`changeset_op_codes/{conflict, row_op}` は競合理由（1–5）、処置（`OMIT`/`REPLACE`/`ABORT`）、および行操作（`INSERT`/`UPDATE`/`DELETE`）を対応付け、`checkpoint_frame_range/{range, session}` は copy/sync/truncate/done フェーズを通じて両端を含む 1 始まりフレーム範囲を排出します。`cksm_file/{status, engine}` は `SQLITE_FCNTL_CKSM_FILE` の予約バイトおよび破損検査パスを駆動し、`client_data/registry` が解放デストラクタ付きの接続ごとの名前付きハンドルスロットを格納します。
- **照合順序、列メタデータ／UTF-16、コミットフェーズ 2、コンパイルオプション、および `CREATE TABLE` 既定列（`collation_policy_api`、`column_origin`、`column_text16`、`commit_phasetwo`、`compile_option_detail`、`create_table_default_cols`）** — `collation_policy_api/{policy, compare}` は `BINARY`、ASCII 大文字小文字畳み込みを行う `NOCASE`、および末尾空白を除去する `RTRIM` を実装します。`column_origin/{info, engine}` および `column_text16/{view, engine}` は列の由来メタデータと UTF-16 バイト／コード単位アクセサを公開し、`commit_phasetwo/{phase, engine}` は `SQLITE_FCNTL_COMMIT_PHASETWO`（`22`）の状態遷移を追跡します。`compile_option_detail/{category, flags}` は既知の `SQLITE_*` ビルドフラグを大文字小文字非区別で索引付けし、`create_table_default_cols/{implicit, infer}` が `rowid`/`_rowid_`/`oid` エイリアスと `CREATE TABLE ... AS SELECT` の `_N` 衝突解消を処理します。

### クロス DB 参照、CSV／dbpage／declare 仮想テーブル、DB ハンドル、DQS、EQP／EXPLAIN、式プランナー、および拡張結果コードサブシステム {#cross-db-csv-dbhandle-dqs-eqp-expr-and-extended-code-subsystems}

さらに 21 個の純粋 Verum サブシステムが、データベース横断のスキーマ解決、CSV／`sqlite_dbpage`／仮想テーブル宣言、カーソルヒント、ファイルオブジェクトおよび DB ハンドルのメタデータ、ルックアサイドメモリ解放、既定値、遅延外部キー、バインドデストラクタ、二重引用符文字列、モジュールのドロップ計画、`EXPLAIN`/`EXPLAIN QUERY PLAN` 整形、exec 行コールバック、式の定数畳み込み／非相関化／インデックス化／優先順位、および拡張結果コード射影にわたってマルチファイルの `c..e` カタログを完結させます。

- **クロス DB 参照、カーソルヒント、DB ハンドル、ファイルオブジェクト、およびメモリ解放（`cross_db_ref_api`、`cursor_hint_codes`、`database_file_object`、`db_handle`、`db_release_memory_api`）** — `cross_db_ref_api/{reference, resolver}` は修飾付きおよび未修飾のテーブルを `main → temp → attached` の順に解決します。`cursor_hint_codes/{flag, hint}` は `BTREE_*` のシーク／一括ロードビットと範囲／フラグヒントをエンコードし、`database_file_object/{handle, registry}` および `db_handle/{handle, engine}` はスキーマからファイルへのマッピングと `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` アクセサを公開します。さらに `db_release_memory_api/{lookaside, engine}` が解放可能なページキャッシュバイトとともに固定サイズルックアサイドスラブを排出します。
- **仮想テーブルのオプション／ガード／宣言およびモジュール削除計画（`csv_vtab_api`、`dbpage_vtab_api`、`declare_vtab_api`、`drop_modules`）** — `csv_vtab_api/{options, schema}` は CSV の区切り文字／クォートオプションと `CREATE TABLE x(c0 TEXT, ...)` 推論をモデル化します。`dbpage_vtab_api/{row, write_guard}` は読み取り専用、ページ 1 の `writable_schema`、およびアクティブトランザクションの書き込みガードを強制し、`declare_vtab_api/{declaration, engine}` は `CREATE` 仮想テーブル宣言を検証します。さらに `drop_modules/{keep_list, plan}` が登録済みモジュールを `recommended_safe_keep` に基づいて保持セットと削除セットに分割します。
- **既定値、遅延外部キー、デストラクタ、および二重引用符文字列（`default_value_api`、`deferred_fk_api`、`destructor_api`、`double_quoted_string_api`）** — `default_value_api/{current_marker, form}` は `CURRENT_*` 実行時定数、リテラル、および `ADD COLUMN` で禁止される式を区別します。`deferred_fk_api/{constraint_mode, violation_set}` はステートメント時対コミット時の外部キー強制と保留中の違反件数を追跡し、`destructor_api/{kind, engine}` は `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` ポインタと呼び出し集計をモデル化します。さらに `double_quoted_string_api/{context, resolver}` が防御的／レガシー DQS フォールバック規則を強制しつつ、`PRAGMA` 内でのレガシー DQS を拒否します。
- **クエリプラン／オペコード出力、exec コールバック、および拡張結果コード（`eqp_node_emitter`、`exec_row_callback`、`explain_opcode_dump`、`extended_codes`）** — `eqp_node_emitter/{node, render}` は循環安全な `EXPLAIN QUERY PLAN` ノード深度を追跡して `|--` インデント付きツリーをレンダリングします。`exec_row_callback/{row, verdict}` はコールバック行の引数数を検査して非ゼロ戻り値を `SQLITE_ABORT`（`4`）に対応付け、`explain_opcode_dump/{row, formatter}` はパイプ区切り 8 列の `EXPLAIN` 行を整形します。さらに `extended_codes/{state, engine}` が拡張エラーコードを射影するか、無効時に 8 ビットの一次コードへマスクします。
- **式の定数畳み込み、非相関化、式インデックス、および演算子優先順位（`expr_const_folding`、`expr_decorrelation`、`expr_index_api`、`expr_precedence_api`）** — `expr_const_folding/{level, classify}` は 4 段階の定数畳み込み下限束と行ループ外への巻き上げ適格性を評価します。`expr_decorrelation/{position, eligibility}` はセミ結合、アンチセミ結合、スカラー、および `FROM` サブクエリの非相関化判定を分類し、`expr_index_api/{expr_key, spec}` は通常、混合、および純粋式インデックスを分離します。さらに `expr_precedence_api/{op, level}` が SQLite の 32 個の式演算子を 11 段階の優先順位と左／右／非結合性でエンコードします。

### VFS フラグおよび `a..c` 単一ファイルカタログ {#vfs-flags-and-a-c-catalogue-subsystems}

5 つの L0 VFS フラグカタログと 34 個の `a..c` 単一ファイルカタログが、SQLite の C-API ビットマスク、PRAGMA ゲート、B-tree バランス／シーク規則、パラメータ／列アクセサ、および SQL 式評価器にわたってインタープリタ適合性を拡張します。

- **L0 VFS フラグカタログ（`access_flags`、`iocap_flags`、`lock_modes`、`shm_flags`、`sync_flags`）** — `SQLITE_ACCESS_*`、`SQLITE_IOCAP_*` のアトミック書き込みサイズクラス、§7.4 の `SQLITE_LOCK_*` 昇格遷移、8 スロットの `SQLITE_SHM_*` / 32 KiB リージョン丸め、および `SQLITE_SYNC_*` ビットマスクをエンコードします。
- **集約、バインド、バックアップ、オートインクリメント、およびブルームフィルタのカタログ（`aggregate_context_api/slot`、`aggregate_window_fn_api/hook`、`autoincrement_register_api/register_`、`backup_attach_api/init_spec`、`bind_clear_api/engine`、`bind_parameter_count_api/count`、`bind_parameter_index_api/lookup`、`bind_parameter_name_api/reverse`、`bind_pointer_destructor_api/slot`、`bloom_filter_api/spec`、`clear_bindings_api/clear`）** — 集約スロット割り当て、ウィンドウ関数の `xStep`/`xFinal`/`xValue`/`xInverse` ディスパッチ、単調増加 `AUTOINCREMENT` の上限、バックアップ初期化時のハンドル検査、パラメータ数／インデックス／名前／クリア／ポインタデストラクタ規則、およびブルームフィルタの偽陽性率（FPR）ヒューリスティックを固定します。
- **B-tree バランス／シーク、ビジーバックオフ、および `carray()` 仮想テーブル（`btree_balance_invariant/invariant_`、`btree_balance_strategy/strategy`、`btree_seek_op_codes/op`、`busy_retry_policy/schedule`、`carray_vtab_api/vtab`）** — 7 つの B-tree 不変条件、`balance_quick`/`deeper`/`nonroot` 戦略選択、`EQ`/`GE`/`LE`/`GT`/`LT` シーク反転、12 段階の既定ビジーハンドラスケジュール、および `carray()` の要素型・フィルタ検査を検証します。
- **PRAGMA ゲートおよびサイジング（`application_id_pragma/field`、`auto_vacuum_pragma/mode`、`automatic_index_pragma/gate`、`cache_size_pragma/size`、`case_sensitive_like_pragma/pragma_`、`cell_size_check_pragma/gate`、`compile_options_pragma/flags`）** — オフセット 68 のビッグエンディアン `application_id` ASCII マジック値、空 DB での `auto_vacuum`、プランナーの `automatic_index` 警告、ページ／KiB 単位の `cache_size` 計算、ASCII `LIKE` の大文字小文字畳み込み、`cell_size_check` の `SQLITE_CORRUPT`（`11`）、および `compile_options` の利用可否解決をカバーします。
- **SQL 式、列アクセサ、複合 SELECT、および競合アクション（`between_op_api/rewrite`、`case_when_api/shape`、`char_fn_api/fn_`、`check_tri_valued_api/verdict`、`column_count_api/count`、`column_decltype_api/decltype`、`column_origin_name_api/trace`、`column_type_api/type_`、`compound_select_api/op`、`concat_ws_fn/fn_`、`conflict_clause_api/action`）** — 3 値の `BETWEEN`/`CHECK`（`275`）、`CASE` の NULL 許容性、`char`/`unicode`/`hex`/`unhex` の引数数、列数／decltype／由来／型の強制変換、`UNION`/`INTERSECT`/`EXCEPT` の連鎖、`concat_ws` の NULL スキップ、および `ON CONFLICT`（`ROLLBACK`..`REPLACE`）コードをカバーします。

### `d..j` 単一ファイルカタログ {#d-j-single-file-catalogue-subsystems}

40 個の `d..j` 単一ファイルカタログが、接続イントロスペクション、PRAGMA およびジャーナルモードの状態機械、DDL／外部キー検証、プランナーの式／ヒント規則、ならびに SQL／FTS5／JSON1 組み込み関数にわたってインタープリタ適合性を拡張します。

- **接続イントロスペクション、エラー、およびメモリ解放（`data_count_api/probe`、`db_cacheflush_api/flush`、`db_filename_api/lookup`、`db_readonly_api/check`、`db_release_memory_per_conn_api/release`、`dbpage_writeguard_api/guard`、`dbstatus_op_codes/op`、`error_offset_api/offset`、`error_str_api/table`、`expanded_sql_api/forms`）** — `sqlite3_data_count` フェーズ、ダーティページ `cacheflush`、スキーマファイル名と読み取り専用理由、接続単位のキャッシュ解放しきい値、`dbpage` 書き込みガード、13 個の `SQLITE_DBSTATUS_*` オペコード、SQL エラーのバイトオフセットとプライマリ／拡張 `errstr` ルックアップ、および `sql`/`expanded_sql`/`normalized_sql` ポインタのライフタイムを固定します。
- **PRAGMA ゲート、ジャーナルモード、およびインクリメンタルバキューム（`data_version_pragma/reading`、`defer_foreign_keys_pragma/gate`、`foreign_keys_pragma/gate`、`freelist_count_pragma/reading`、`incremental_vacuum_api/step`、`journal_mode_pragma_api/mode_`、`journal_mode_transition/action`、`journal_size_limit_api/limit`）** — 外部コミット検出、`foreign_keys` およびトランザクションスコープの `defer_foreign_keys` 制御、フリーリスト断片化アドバイス、`incremental_vacuum(N)` ステップクランプ、6 つの `journal_mode` プロファイル、WAL／ロールバック間の排他ロック遷移計画、およびコミット後の `journal_size_limit` 切り詰めをカバーします。
- **DDL/DML、外部キー、ビュー、および競合動詞（`declared_type_parser_api/parsed`、`drop_modules_keepset_api/keepset`、`drop_view_api/spec`、`fk_trigger_interaction/phase`、`fkey_check_api/row`、`insert_on_conflict_api/verb`）** — オーバーフロー飽和を伴う `(N, M)` 宣言型パース、`sqlite3_drop_modules` 保持セット分割、`DROP VIEW [IF EXISTS]` 検査、7 フェーズのトリガー／外部キー書き込み順序、`PRAGMA foreign_key_check` 行、および `INSERT OR` 競合動詞（`1..5`）をテストします。
- **式、プランナーヒント、リテラル、および識別子ハッシュ（`date_modifier_grammar/modifier`、`expr_affinity_resolver/node`、`expr_collation_carry/rule`、`expr_in_subquery_api/strategy`、`float_literal_guard/guard`、`hash_api/table`、`index_hint_api/hint`、`index_scan_hint_api/flag`）** — 日時単位および修飾子、§4.2 式アフィニティおよび `COLLATE` 伝播優先順位、`IN` サブクエリのマテリアライズ戦略、REAL 対 INTEGER ストレージクラスガード、ASCII 大文字小文字非区別 `HashTable`、`INDEXED BY`/`NOT INDEXED` ヒント、およびスキャンヒントビットマスクを検証します。
- **SQL 関数、JSON 集約、FTS5、および仮想テーブル（`format_fn/spec_`、`fts5_auxiliary_api/method`、`fts5_offsets_fn_api/auxdata`、`generate_series_vtab/series`、`glob_pattern_api/pattern`、`iif_three_arg_fn/fn_`、`json_group_array_fn/agg`、`json_group_object_fn/agg`）** — `printf`/`format` の `%q`/`%Q` 指定子、13 種の FTS5 補助コールバックおよび `offsets()` ヒット描画、`generate_series` の既定値および方向、`LIKE`/`GLOB` インデックス範囲簡約、3 値 `iif()`、ならびに `'J'` サブタイプ（`0x4A`）の `json_group_array`/`json_group_object` アキュムレータをカバーします。

### `j..r` 単一ファイルカタログ {#j-r-single-file-catalogue-subsystems}

40 個の `j..r` 単一ファイルカタログが、JSON1 マージ／ウォーカーセマンティクス、SQL の NULL／数値／順序付け規則、PRAGMA の永続性および分離トグル、ページャー／キャッシュ／mmap 予算、ならびに open／prepare／読み取り専用 C-API 契約にわたってインタープリタ適合性を拡張します。

- **JSON1、キーワード、SQL 演算子、および NULL／数値ヘルパー（`json_patch_merge_api/rule`、`json_tree_vtab_api/walker`、`keyword_check_api/table`、`like_escape_clause_api/clause`、`limit_clause_validator/clause`、`null_op_api/ops`、`null_safe_compare_op_api/ops`、`nullif_coalesce_api/fn_`、`numeric_affinity_coerce_api/coerce`、`numeric_literal_parser_api/literal`）** — RFC 7396 マージパッチ判定、`json_each`/`json_tree` 8 列ウォーカー、147 個の SQLite キーワードとクォート推奨、`LIKE ESCAPE` 検証、`LIMIT`/`OFFSET` オーバーフローガード、`IS`/`IS DISTINCT FROM`、`NULLIF`/`COALESCE`/`IFNULL` 評価、NUMERIC アフィニティ強制変換、および 10 進／`0x`／`0b`／指数表記リテラルパースをカバーします。
- **照合順序、順序付け、バイト長、および PRNG 組み込み関数（`nocase_ascii_fold/fold`、`nocase_icu_compat_api/policy`、`octet_length_fn/fn_`、`order_by_term_api/term`、`random_bytes_stream_api/stream`、`random_vtab_api/fn_`）** — ASCII `NOCASE` バイト畳み込み対 ICU ロケールポリシー、`octet_length()` シリアル型幅（`Int64.MIN` の 8 バイト境界を含む）、`ORDER BY` `NULLS FIRST`/`LAST` および列インデックス検査、`sqlite3_randomness` のシード／再シードしきい値、ならびに `random()`/`randomblob(n)` クランプを検証します。
- **PRAGMA ゲート、トグル、および永続性ポリシー（`legacy_alter_table_pragma/gate`、`legacy_file_format_pragma/gate`、`locking_mode_pragma/gate`、`pragma_analysis_limit_api/limit`、`pragma_foreign_keys_toggle/toggle`、`pragma_optimize_api/mask`、`pragma_query_only_api/toggle`、`pragma_synchronous_mode/mode`、`query_only_pragma/gate`、`read_uncommitted_pragma/gate`）** — `legacy_alter_table` 書き換え、スキーマ形式バージョン `1..4`、`locking_mode` SHM なし WAL と遅延切替、`analysis_limit` サンプル上限、トランザクション境界での遅延 `foreign_keys` 切替、`optimize` ビットマスク、`query_only` `SQLITE_READONLY`（`8`）ゲート、`synchronous` `OFF`..`EXTRA` 永続性ランク、および `read_uncommitted` 共有キャッシュ／WAL 規則をテストします。
- **メモリ、ページキャッシュ、mmap、バックアップペーシング、およびライトバック（`lookaside_two_size_api/pool`、`mmap_size_pragma/size`、`online_backup_rate/pacing`、`page_cache_sizing_api/cache_size`、`page_count_pragma/reading`、`page_write_back_budget_api/budget`、`pragma_mmap_size_api/setting`）** — 大小分離ルックアサイドルーティング、`mmap_size` ページサイズ丸めと上限、`sqlite3_backup_step` ペーシングと ETA 計算、`-2000` KiB `cache_size` ページ数、`page_count` の 2 のべき乗検証（`512..65536`）、およびトークンバケットライトバック予算を固定します。
- **open／prepare フラグ、ミューテックス、進捗ティック、および読み取り専用モード（`mutex_class_api/classes`、`open_v2_flags_api/flags`、`prepare_tail_api/walker`、`prepare_v3_flags_api/flags`、`progress_handler_api/handler`、`readonly_db_detect/reason`、`readonly_shm_mode_api/mode`）** — 14 種の `SQLITE_MUTEX_*` クラス、11 種の `SQLITE_OPEN_*` フラグとモード競合検査、コメント／空白 SQL テイルウォーク、`SQLITE_PREPARE_*` ピン留めフラグ、`sqlite3_progress_handler` ティック（`SQLITE_INTERRUPT = 9`）、7 種の `SQLITE_READONLY_*` 拡張コード、および読み取り専用 `-shm` フォールバック解決をカバーします。

### `r..z` 単一ファイルカタログ {#r-z-single-file-catalogue-subsystems}

最後の 64 個の `r..z` 単一ファイルカタログが、`core.database.sqlite.native`
カタログサーフェス全体にわたるインタープリタ適合性カバレッジを完結させます。

- **トリガー、PRAGMA、永続性、および temp／WAL 設定（`recursive_trigger_pragma/gate`、`schema_cookie_api/cookie`、`secure_delete_api/mode`、`secure_delete_pragma/gate`、`synchronous_pragma/level`、`temp_store_policy/store`、`temp_store_pragma/store`、`trigger_recursion_limit/gate`、`user_version_pragma/field`、`vacuum_truncate_api/plan`、`wal_autocheckpoint_pragma/setting`）** — 再帰トリガーの深度上限（`SQLITE_TOOBIG = 18`）、`u32` スキーマクッキーの無効化、`secure_delete` `OFF`/`ON`/`FAST`（`3.31.0`）、`synchronous` の WAL／ロールバックリスク、`temp_store` のバッキング解決、オフセット 60 の `user_version` マイグレーション、`VACUUM` 切り詰めによる削減量、および 1000 フレーム `wal_autocheckpoint` リセットを固定します。
- **ステートメントライフサイクル、scanstatus、テレメトリ、およびトランザクション状態（`scanstatus_v2_op_codes/op`、`stmt_busy_api/state`、`stmt_expired/engine`、`stmt_isexplain_api/probe`、`stmt_readonly_api/classify`、`stmt_status_op_codes/op`、`system_errno_api/probe`、`total_changes64_api/counters`、`trace_v2_payload_api/payload`、`txn_state_api/state`、`update_hook_payload/event`）** — 8 種の `SQLITE_SCANSTAT_*` および 9 種の `SQLITE_STMTSTATUS_*` オペコード、ステートメントの busy／expired／EXPLAIN／readonly プローブ、POSIX および Windows errno 分類器、32 ビット飽和付き 64 ビット行変更カウンタ、`SQLITE_TRACE_*` マスク、マルチスキーマ `txn_state` 昇格、および `update_hook` データベーススコープをテストします。
- **プランナー、統計情報、サブクエリ、ソータ、および VDBE サブプログラム（`returning_clause_shape/output`、`scan_direction_api/direction`、`sorter_config_api/config`、`stat1_schema_api/row`、`stat4_sample_api/sample`、`stat4_sample_blob/shape`、`subquery_coroutine_api/coroutine`、`subquery_materialization_api/strategy`、`truncate_optimization/eligibility`、`union_all_flatten_api/rule`、`vdbe_subprogram_api/frame`）** — `RETURNING` の事前／事後スナップショット、逆方向インデックススキャン、K ウェイソータのスピルとマージパス、`sqlite_stat1`/`sqlite_stat4` の行とサンプルブロブ、コルーチンの yield／resume 均衡、サブクエリの平坦化／マテリアライズ／コルーチン戦略、`DELETE` 切り詰め阻害要因、`UNION ALL` 平坦化、および VDBE サブプログラム呼び出しスタックを検証します。
- **値、エンコーディング、ビルダー、SQL 関数、および URI パラメータ（`regexp_fn_api/hook`、`result_subtype_api/subtype`、`serial_type_api/kind`、`sqlite3_str_builder_api/builder`、`string_agg_fn/agg`、`text_to_int_strict_api/parse_`、`unixepoch_fn/fn_`、`uri_param_decode_api/decoder`、`utf8_validator/validator`、`value_frombind_api/probe`、`value_pointer_type_api/retrieve`）** — `regexp(pattern, subject)` ルックアップ、`'J'`/`'B'` サブタイプおよび `SUBTYPE_NOCHANGE`、レコードシリアル型 `0..13+`、`sqlite3_str` の UTF-8 および `TOOBIG`（`18`）セマンティクス、`string_agg`、厳格な `Int64` および URI パラメータデコーダ、`unixepoch()`、RFC 3629 UTF-8 検証、`frombind` 監査タグ、および型付き `value_pointer` 一致をカバーします。
- **C-API 設定、認可、スナップショット、VFS クロック／PRNG、および zeroblob（`set_authorizer_codes/codes`、`shared_cache_api/state`、`snapshot_get_open_api/snap`、`soft_int_api/engine`、`sqlite_db_config_op/op`、`sqlite_version_fmt/version`、`vfs_xcurrenttime_api/clock`、`vfs_xrandomness_api/method`、`vfs_xsleep_api/request`、`zeroblob_fill_api/region`）** — 33 種のオーソライザアクションコード、非推奨の共有キャッシュおよびソフトヒープラッパー、WAL スナップショットのソルト比較、20 種の `SQLITE_DBCONFIG_*` トグル（`1000..1019`）、`3045002` バージョン整形、VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep`、および `zeroblob` 実体化領域を固定します。
- **仮想テーブルプロトコル、ファイル制御オペコード、および SHM バリア（`vtab_constraint_ops/op`、`vtab_distinct_api/mode`、`vtab_in_first_next_api/iter`、`vtab_nochange_api/detect`、`vtab_overload_function_api/request`、`vtab_rename_api/outcome`、`vtab_savepoint_methods/methods`、`vtab_update_api/op`、`xfilecontrol_opcodes/op`、`xshm_barrier_doc/memory_order`）** — 16 種の `SQLITE_INDEX_CONSTRAINT_*` オペコード、`DISTINCT` モード `0..3`、ストリーミング `vtab_in_first`/`_next`、`vtab_nochange` スキップアクション、`xFindFunction` オーバーロード、`xRename`、`xSavepoint`/`xRelease`/`xRollbackTo`、`xUpdate` 分類、40 種の `SQLITE_FCNTL_*` オペコード、および `MoSeqCst` `xShmBarrier` ダブルチェックフェンシングを検証します。

## INSERT の流れ（ボトムアップ） {#how-an-insert-flows-bottom-up}

「エンジンが実際に何を行っているか」を明確にするため、順を追って示します。

1. **L7** が `db.execute("INSERT INTO t VALUES (1)")`
   を受け取ります。ケイパビリティゲートが接続の `CmWrite` または `CmAdmin`
   を検証します。
2. **L6** がプリペアドステートメントキャッシュを取得します。SQL
   がキャッシュされていなければ **L5** の `compile(sql)` を呼び出します。
3. **L5.lexer** が `INSERT`、`INTO`、`t`、`VALUES`、`(`、`1`、`)`
   をトークン化します。
4. **L5.parser** が `SqlStatement.SInsert(InsertStmt { … })` を AST へと組み立てます。
5. **L5.resolver** が `t` をスキーマキャッシュ上のテーブル ID
   にバインドし、カラム型を解決し、リテラル `1` に型親和性を適用します。
6. **L5.planner** が「rowid
   パス」（単一リテラル値挿入のためインデックス不要）を選択し、小さなプランを生成します。
7. **L5.codegen** が `Init` / `Transaction` / `Integer(1, r0)` /
   `MakeRecord(reg_start, n_cols, reg_dst, affinity_const_idx)` /
   `Insert(cursor_id, data_reg, key_reg, flags)` / `Halt(errcode, msg_const)`
   などのオペコードを含む `VdbeProgram` を出力します。
8. **L6.bridge** が接続からカーソルをシードし、**L4.interpreter** が `Done` または
   `ExecError` まで `step()` を実行します。
9. **L4.opcodes**（`Insert`）はカーソルの行ストアへ書き込むか、または
   ページバックドカーソルの場合は `cursor_btree_bridge` を介して実体化されたリーフページ上で
   `op_insert` を呼び出します（リーフがオーバーフローする場合は分割ではなくエラーを返します）。
10. ディスクへの永続化時には、コミット時にダーティページが **L1.page_cache**、
    **L1.pager**（WAL フレームまたはロールバックジャーナル）、および
    **L0.posix_vfs**（`pwrite` + `fsync`）を通過します。
11. **L4** が **L6** に `Done` を返し、**L6** がカーソル位置と保留中の行書き込みを接続へ書き戻します。
12. **L7** が `Done` を `Result.Ok(())` にマッピングします。

L1〜L4 で何か失敗が発生した場合、エラーは `ExecError(code, msg)`
として上位へ伝播し、L6 で `StmtError` としてラップされ、L7 が
`SqliteApiDbError.DbStmtError(_)`（またはコードが既知のクラスに一致する場合は
`SqliteApiDbError.DbConstraint`、`SqliteApiDbError.DbBusy`、`SqliteApiDbError.DbReadonly`
などのより具体的な L7 バリアント）として表面化させます。`core.database.sqlite.error`
のアダプタ層は、これらの内部 L7 バリアントを Spindle 共通の
`DbError.Adapter` および `DbError.QueryFailed` バリアントにマッピングします。

### 暗号化鍵導出ケイパビリティ {#encryption-kdf-capabilities}

`core.database.sqlite.native.encryption.kdf` 配下のページ単位暗号化では、**意味的 KDF ケイパビリティ**をアーカイブの完全性から分離しています：

| アルゴリズム | コンストラクタ | `capability()` | `derive(...)` の挙動 |
| --- | --- | --- | --- |
| `"raw"` | `raw_key()` | `KdfCapability.Supported` | `params.key_len()` に一致する呼び出し元提供の鍵をコピーします |
| `"pbkdf2-sha256"` | `pbkdf2_sha256()` | `KdfCapability.Supported` | RFC 8018 PBKDF2-HMAC-SHA256（`cost >= 1000`）で鍵を導出します |
| `"scrypt"` | `scrypt_simple()` | `KdfCapability.Unsupported(...)` | パラメータ境界を検証し、暗黙のフォールバックを行わずに `KdfError.KeUnsupported(...)` を返します |

呼び出し元に KDF の選択肢を提示する際、暗号化データベースを開く前に `supported_kdf_names()` または `kdf_capability_by_name(&name)` を問い合わせてください：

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

`core.database.sqlite.native.encryption` 配下の兄弟モジュールは、ページ選択、鍵ローテーション、および AEAD フレーミングをカバーします：

- **`encryption.policy`** — `EncryptionPolicy` は、`should_encrypt` を通じてすべてのページを暗号化する（`EpEncryptAll`）、ページ 1 の SQLite ヘッダを読み取り可能なまま維持してユーザーページ `>= 2` のみを暗号化する（`EpUserPagesOnly`）、またはどのページも暗号化しない（`EpNone`）のいずれかを選択します。
- **`encryption.key_ring`** — `KeyRing` はローテーションをまたいでアクティブな鍵マテリアルと過去の鍵マテリアルを追跡します：`install` は直前のアクティブ鍵の有効期間を閉じて単調増加の `key_id` を返し、`lookup` はローテーション中の復号のために過去の鍵を解決し、`retire` は現在のアクティブ鍵の廃止を拒否しつつ過去の鍵のみを削除します。
- **`encryption.cipher`** — `PageCipher` 実装には `null_cipher()`（0 バイトオーバーヘッドのパススルー）、`aes_gcm_cipher(key)`（AES-256-GCM）、および `chacha20_cipher(key)`（ChaCha20-Poly1305）が含まれ、後二者はページを `nonce (12B) || ciphertext || tag (16B)` としてフレーミングし、誤った鍵や改ざんされたバイトに対しては `CeAuthFailure` を、切り詰められたフレームに対しては `CeMalformedPage` を報告します。

## レイヤー別テスト戦略 {#testing-strategy-per-layer}

| レイヤー | スモーク (typecheck-pass) | 実行テスト | プロパティテスト | C-SQLite との差分テスト |
|---|---|---|---|---|
| L0 | ✓ (VFS メソッドごとのカタログ) | ✓ `memdb_open_write_read.vr` | 雛形あり、ハーネス未実装 | — |
| L1 | ✓ | ✓ `page_roundtrip.vr` (単一ページ)。マルチページは typecheck-pass へ降格（インタプリタ性能のため） | ジャーナルリプレイベクタ | — |
| L2 | ✓ (varint、親和性、照合順序など) | ✓ `varint_roundtrip.vr`、`crc32_vectors.vr` | varint 往復テスト | C に対するバイトベクタ比較 |
| L3 | ✓ | — | 雛形あり | — |
| L4 | ✓ (オペコードごと) | — | — | — |
| L5 | ✓ (SQL 機能ごと) | — | — | C-SQLite とのクロス実装 SQL 差分フィクスチャ |
| L6 | ✓ | — | — | — |
| L7 | ✓ | — | — | — |

### 観測結果の比較 {#comparing-observed-results}

差分コンパレータは 2 つの `RunResult` 値と比較モードを受け取ります。厳密行（Exact
rows）モードは順序を保持します。行セット同値（Rowset
equivalence）モードは並べ替えを許容し、すべての行について同一の多重度を要求します。エラークラス比較では、両方の実行が期待されるエラークラスを報告する必要があります。

副作用の比較を行うには、`side_effect(changes, last_insert_rowid, pragmas_after)`
で観測値を構築します。各 `pragma_state(name, value)` は 1
つの観測された設定を記録します。コンパレータはカウンタと、観測された名前および値（繰り返された観測を含む）の両方をチェックします。観測数が同じままであっても、1
つの設定を変更すると不一致となります。

### ライブラリのビルド {#building-the-library}

標準ライブラリプリコンパイラは、選択されたソースモジュールを検査し、厳格な
VBC（Verum
バイトコード）ポリシーの下でメソッド本体をローワリング（lower）します。ライブラリメソッド内の未解決参照は、その呼び出しを宣言しているモジュール内で修正する必要があります。セマンティックチェックに失敗すると、ライブラリアーカイブの公開が阻止されます。

## 関連項目 {#see-also}

- [`core.database`](./database) — Spindle フレームワークの概要、ケイパビリティレベル、コネクションプーリング、および公開 SQLite API。
- [`core.database.postgres`](./database-postgres) — 純粋 Verum 製 PostgreSQL ドライバ。
- [`core.database.mysql`](./database-mysql) — 純粋 Verum 製 MySQL 8 ドライバ。
- カタログ命名ガードレール — 実行のたびに `core/database/sqlite/native/`
  を走査し、カタログ内での標準ライブラリ名のシャドウイング（`Result`、`Maybe`、`List`、`Map`、`Set`、`Bytes`
  など）を防止する CI テスト。
