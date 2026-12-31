---
sidebar_position: 41
title: "core.database — фреймворк баз даних Spindle і вбудований рушій SQLite («loom»)"
description: "Spindle — уніфікований багатобекендний фреймворк баз даних Verum (SQLite, PostgreSQL, MySQL) із вендорно-незалежними протоколами, афінними транзакціями, пулінгом та вбудованим рушієм SQLite повністю на Verum («loom»)."
status: partial
status_detail: "Кільце 5 (domain). Спільні набори arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff і types, а також sqlite/{error, pool, typed_database}, набори шарів L0–L7 нативного рушія SQLite (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) і підсистеми (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api) та набори дротового протоколу, автентифікації, кодеків, пула, typed_database, row, notify, сесій, асинхронних з'єднань/COPY/typed-database і логічної реплікації MySQL/PostgreSQL мають покриття в інтерпретаторі в core-tests/database; живі багатобекендні мережеві шляхи та паритет нативного AOT залишаються частковими."
locale: "uk"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/uk/docs/stdlib/database"
---

# `core.database` — фреймворк баз даних Spindle {#core-database-spindle-database-framework}

**Кільце 5 (`domain`) — уніфікований багатобекендний фреймворк баз даних і вбудований рушій SQLite**

`core.database` — це **Spindle**, уніфікований багатобекендний фреймворк
баз даних Verum. Він об'єднує вендорно-незалежні протоколи та три бекенди
баз даних, реалізовані повністю на Verum, під одним простором імен:

| Модуль | Роль | Окремий посібник |
|---|---|---|
| `core.database.common` | Вендорно-незалежні протоколи (`Adapter`, `Connection`, афінна `Transaction`, `Pool` з асоційованим `type Mode`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — монтуйте з підмодулів `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Розглянуто нижче |
| `core.database.sqlite` | Вбудований рушій SQLite 3.x повністю на Verum (кодова назва **loom**, у `core.database.sqlite.native`) | [Loom — поглиблений огляд рушія SQLite](./database-sqlite-architecture) |
| `core.database.postgres` | Драйвер мережевого протоколу PostgreSQL v3 повністю на Verum (без `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Драйвер бінарного протоколу MySQL 8 повністю на Verum (без `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

Ця сторінка документує як крос-бекендні абстракції **Spindle**
(пули з'єднань, дескриптори повноважень, повторні спроби, міграції та
міжвендорну паритетність), так і API вбудованого рушія **loom**
(`core.database.sqlite.native`).

## Вибір бекенду {#choosing-a-backend}

| Бекенд | Шлях монтування | Модель розгортання | Тип помилки |
|---|---|---|---|
| **SQLite («loom»)** | `core.database.sqlite` | Внутрішньопроцесний вбудований рушій повністю на Verum (без C / `libsqlite3`) | `SqliteApiDbError` (перетворюється на `DbError` на межі Spindle) |
| **PostgreSQL** | `core.database.postgres` | Мережевий дротовий протокол PostgreSQL v3 (`PgAdapter` / `PgPool`, без `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Мережевий бінарний протокол MySQL 8 (без `libmysqlclient`) | `DbError` |
| **Бекенд-незалежний код** | `core.database.common.*` | Узагальнений над протоколами `Adapter` / `Connection` / `Pool` | `DbError` |

## Швидкий старт {#quick-start}

Відкрийте вбудовану базу даних SQLite («loom») у пам'яті з дозволами DDL, створіть таблицю, вставте рядок і поверніть його запитом:

```verum
mount core.database.common.error.DbError;
mount core.database.sqlite.connection.{SqliteConnection, SqliteValue};

const DDL: Text = "CREATE TABLE items (id INTEGER PRIMARY KEY, title TEXT NOT NULL)";
const INS: Text = "INSERT INTO items (id, title) VALUES (1, 'spindle')";
const SEL: Text = "SELECT id, title FROM items ORDER BY id";

fn run_queries(db: &mut SqliteConnection) -> Result<Int, DbError> {
    db.execute(&DDL)?;
    db.execute(&INS)?;
    let rows: List<List<SqliteValue>> = db.query_all(&SEL)?;
    Result.Ok(rows.len())
}

fn main() {
    let mut db = SqliteConnection.open_in_memory_admin().unwrap();
    let count = run_queries(&mut db).unwrap();
    assert_eq(count, 1);
    print(f"sqlite rows = {count}\n");
}
```

## Вбудований рушій SQLite («loom») {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — кодова назва **loom** — це повторна
реалізація SQLite 3.x повністю на Verum у межах Spindle. Вона не містить
жодного рядка коду на C; кожен шар, від віртуальної файлової системи до
інтерпретатора VDBE, написаний на Verum із використанням алокатора арен,
асинхронного середовища виконання та дерева нагляду стандартної
бібліотеки для оркестрації.

loom існує тому, що C-реалізація SQLite розрахована на однопроцесну модель
у стилі POSIX — вбудовування її безпосередньо в середовище виконання
Verum дає нам:

- **Структуровану конкурентність.** Пейджер є актором під наглядом
  дерева наглядачів стандартної бібліотеки; завдання створення контрольних
  точок (checkpointer), записувача WAL та курсорів працюють під тими самими
  механізмами часу життя, що й будь-яка інша підсистема Verum.
- **Кеш сторінок на базі арени.** Сторінки розміщуються в арені CBGR
  (посилання з поколіннями та повноваженнями) з тегами епох поколінь, тому
  заблукалий курсор після перезапуску пейджера безпечно завершується
  помилкою замість повернення застарілих байтів.
- **Інваріанти, перевірені машинно.** Баланс B-дерева, контрольні суми
  заголовків WAL та узгодженість слотів сторінок мають контракти `@verify`,
  які рівень SMT доводить під час збирання.
- **Тестованість.** `MockVfs` з ін'єкцією збоїв реалізує той самий
  `VfsProtocol`, що й робочий `PosixVfs`, тому детерміноване симуляційне
  тестування (DST) проти справжнього SQLite є повноцінним режимом
  тестування.

## Архітектура {#architecture}

Кодова база поділена згори донизу на вісім шарів (від L0 — VFS до L7 —
публічного API) за одним правилом: кожен шар залежить лише від шарів,
розташованих нижче за нього. Поглиблений огляд у
[`Loom — поглиблений огляд рушія SQLite`](./database-sqlite-architecture)
детально розглядає кожен шар окремо; діаграма нижче дає загальну
картину.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Сесія: SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL: лексер, парсер, резолвер, планувальник, кодогенерація"]
    L4["L4 VDBE: регістрова SSA байткод-ВМ"]
    L3["L3 B-tree: курсори, компонування сторінок, балансування"]
    L2["L2 Записи: varint, спорідненість типів, зіставлення (collation)"]
    L1["L1 Пейджер: актор, кеш сторінок, WAL + журнал відкочування"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Ортогональні осі:

| Вісь | Сфера відповідальності |
|------|---------|
| **S** — Нагляд (Supervision) | Дерево нагляду над пейджером та checkpointer; поширення збоїв через `core.runtime.supervisor` |
| **O** — Спостережуваність (Observability) | Діапазони трасування `core.tracing` навколо кожного шару; лічильники та гістограми `core.metrics` |
| **V** — Верифікація (Verification) | Типи-уточнення `@verify` + інваріанти B-дерева / WAL, розвантажені в SMT |
| **T** — Тестування (Testing) | Детерміноване симуляційне тестування (DST), фазинг і диференційні перевірки проти C-SQLite |

## Повторне використання стандартної бібліотеки {#stdlib-reuse}

loom принципово *не* є ізольованим монолітом. Він використовує:

| Примітив стандартної бібліотеки | Де застосовується |
|------------------|-------|
| `core.encoding.varint` | Кодування varint у SQLite (заголовки записів, rowid) |
| `core.collections.list`, `core.collections.map` | Буфери сторінок у власності, сховище рядків та пошук за номером сторінки в кеші пейджера |
| `core.sys.common` + платформний `core.sys.{linux, darwin, windows}` | Платформний файловий ввід/вивід, рекомендаційні блокування та `fsync` / `fdatasync` всередині `l0_vfs` |
| `core.database.sqlite.native.observability` | Вбудований `MetricRegistry` і експортер JSON-lines |

## Відкриття бази даних {#opening-a-database}

`Database.from_connection(connection)` бере у власність відкрите
`SqliteNativeConnection`, зберігаючи його режим доступу та будь-яку активну
транзакцію.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Три рівні повноважень — лише читання / читання-запис / адміністрування (DDL).
    // DDL (`CREATE TABLE`) потребує `open_admin()` (`ConnectionMode.CmAdmin`).
    let mut db: Database = open_admin()?;

    db.execute(&"CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL)")?;
    db.execute(&"INSERT INTO users (id, name) VALUES (1, 'alice'), (2, 'bob')")?;

    let rows = db.query_all(&"SELECT id, name FROM users ORDER BY id")?;
    for row in rows.iter() {
        let _id = match &row[0] { Register.RInt(n) => *n, _ => 0 };
        let _name = match &row[1] { Register.RText(s) => s.clone(), _ => Text.new() };
    }
    Result.Ok(())
}
```

### Рівні повноважень {#capability-levels}

| Режим | Може виконувати SELECT | Може виконувати INSERT / UPDATE / DELETE | Може виконувати CREATE / DROP / ALTER |
|------|------------|------------------------------|---------------------------|
| `ConnectionMode.CmRead` | Так | — | — |
| `ConnectionMode.CmWrite` | Так | Так | — |
| `ConnectionMode.CmAdmin` | Так | Так | Так |

Спроба виконати операцію DDL (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)
без `CmAdmin` завершується помилкою до виконання у VDBE з
`SqliteApiDbError.DbAuthDenied`; спроби запису на з'єднаннях `CmRead`
відхиляються під час зворотного запису (`publish_rows`) із помилкою
`SqliteApiDbError.DbReadonly` до фіксації будь-яких змін рядків.

## L7 — публічний API {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Афінний дескриптор транзакції — див. розділ «Афінна Transaction» нижче.
    public fn begin_tx(&mut self)           -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_immediate(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_exclusive(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn commit_tx(&mut self, tx: SqliteTransaction)   -> Result<(), SqliteApiDbError>;
    public fn rollback_tx(&mut self, tx: SqliteTransaction) -> Result<(), SqliteApiDbError>;
    public fn with_transaction<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);
    public fn with_transaction_immediate<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);

    public fn close(self);                                        // афінне поглинання
}
```

### Афінна `Transaction` {#affine-transaction}

`SqliteTransaction` оголошено як `affine`: це дозволяє **щонайбільше одне
поглинальне використання**. Саме оголошення не вимагає поглинання до
виходу з області видимості. Сильніше локальне зобов'язання поглинання
виражається через `linear` або `@must_consume`; ці дескриптори транзакцій
не мають жодного з них. Див. [лінійність](/uk/docs/language/linearity).

Викликачі повинні явно завершувати відкриту вручну транзакцію за
допомогою `commit_tx` або `rollback_tx` і обробляти повернену помилку.
Це вимога до використання API, а не гарантія, виведена з `affine`.
Ранній вихід, паніка або скасування можуть обійти термінальний виклик.
Автоматичне відкочування та звільнення ресурсів на цих шляхах не
підтверджено для обох бекендів виконання. Поглинання токена також не
доводить, що операція бази даних завершилася успішно: термінальний виклик
може повернути помилку вже після отримання права власності.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // знімок глибини транзакції для перевірки узгодженості
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Ешелонований захист: `commit_tx` перевіряє глибину транзакції з'єднання
(керується еквівалентом серверного `ReadyForQuery`) і відмовляється
виконуватися, якщо залишилася незакрита точка збереження (`savepoint`), —
повертаючи `DbMisuse(...)` замість пошкодження стану транзакції.

### Транзакції з областю видимості {#scoped-transactions}

`Database.with_transaction(work)` бере у власність відкрите з'єднання і
повертає його разом із результатом. Вона розпочинає відкладену транзакцію
(deferred). `with_transaction_immediate(work)` розпочинає негайну
транзакцію (immediate). Якщо транзакція вже відкрита, викликач отримує
те саме з'єднання та помилку `DbMisuse`. Раніше відкрита транзакція
залишається активною.

Реалізуйте `SqliteTransactionWork`, оголосіть його асоційований тип `Output`
і реалізуйте `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`.
Результат може містити власні дані або посилання, передане викликачем,
що переживає транзакцію.

Під час `run` виклик `session.execute(&sql)` виконує SQL на вихідному
з'єднанні. `session.query_all(&sql)` зчитує власні рядки, а
`session.inspect(observer)` позичає базу даних синхронному спостерігачу,
який повертає `Result<(), SqliteApiDbError>`. Зовнішня операція володіє
керуванням транзакцією. Виконання `BEGIN`, `COMMIT`, `ROLLBACK`,
`SAVEPOINT` або `RELEASE` через `session.execute` повертає `DbMisuse`.

Сесія транзакції закривається перед поверненням з'єднання. Збережена
сесія при подальшому використанні повертає `DbMisuse`. Результат `Ok`
фіксує змінені рядки. Помилка фіксації (commit) повертається викликачу.
Результат `Err` відкочує зміни рядків і зберігає помилку операції. Зміни
схеми, такі як `CREATE TABLE`, переживають відкочування у каталозі в
пам'яті нативного з'єднання.

Цей зворотний виклик створює таблицю та записує платіж. Викликач
використовує повернене з'єднання, щоб прочитати зафіксовану суму `41`.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l4_vdbe.register.Register;
mount core.database.sqlite.native.l7_api.{
    SqliteApiDbError, SqliteTransactionSession, SqliteTransactionWork, open_admin,
};

const CREATE_PAYMENT: Text = "CREATE TABLE payment (amount INTEGER)";
const READ_PAYMENT: Text = "SELECT amount FROM payment";

type AddPayment is {};
implement SqliteTransactionWork for AddPayment {
    type Output = ();
    fn run(self, session: SqliteTransactionSession) -> Result<(), SqliteApiDbError> {
        session.execute(&CREATE_PAYMENT)?;
        session.execute(&"INSERT INTO payment VALUES (41)")
    }
}

fn payment_total() -> Result<Int, SqliteApiDbError> {
    let db = open_admin()?;
    let (mut committed, result) = db.with_transaction(AddPayment {});
    result?;
    let rows = committed.query_all(&READ_PAYMENT)?;
    if rows.len() == 1 && rows[0].len() == 1 {
        match rows[0][0] { Register.RInt(n) => Result.Ok(n), _ => Result.Ok(0) }
    } else { Result.Ok(0) }
}
```

### Онлайн-резервне копіювання {#online-backup}

`backup_to_path_in_one_go` копіює зафіксовані сторінки SQLite, закриває
файл призначення та повторно відкриває завершений файл. Вона повертає
відкритий об'єкт `Database` або помилку копіювання, фіналізації, закриття
чи повторного відкриття.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l7_api.backup.backup_to_path_in_one_go;
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};

fn snapshot_to(source: &Database, path: &Text) -> Result<(), SqliteApiDbError> {
    let snapshot = backup_to_path_in_one_go(source, path)?;
    snapshot.close();
    Result.Ok(())
}
```

Для обмеженого копіювання `backup_init_to_path(&source, path)` відкриває
призначення. `backup_init_into(&source, destination)` приймає наявну
доступну для запису базу даних. Повернута афінна `BackupSession` володіє
цим призначенням. Передавайте те саме джерело з'єднання в кожен виклик
`backup_step`. Використовуйте `from_n_pages(n)`, щоб запросити пакет.
Нуль не запитує жодної роботи, а від'ємне значення запитує всі решту
сторінок. `session.page_count()` і `session.remaining()` повідомляють про
прогрес у сторінках.

Успішний завершальний крок записує підготовлені сторінки, змінює розмір
призначення до розміру джерела, перевіряє його фізичний розмір і
застосовує налаштовану політику синхронізації призначення. Після цих
операцій він повертає `BoDone`. Помилка вводу/виводу повертає `BoFailed`.
І `backup_finish`, і `backup_abandon` передають у власність призначення
викликачу. Перервана сесія може містити часткові сторінки. Її файл
залишається ексклюзивно заблокованим доки не закриється повернене
призначення. `Database.close()` скидає очікувані сторінки та звільняє
базовий дескриптор. Вона повертає одиничне значення (`()`). Збій
вводу/виводу під час фіналізації може залишити призначення частково
записаним.

Допоміжні функції відкриття файлів використовують сторінки по 4096 байтів.
Джерело повинно використовувати журналювання відкочування (rollback
journaling), і розмір сторінки в його заголовку має збігатися з розміром
у пейджері. Використовуйте той самий шлях до файлу, який SQLite
застосовує для кожної бази даних та її журналів. Пакет утримує спільне
блокування SQLite на джерелі. Між пакетами зміна кількості сторінок або
лічильника змін у заголовку SQLite перезапускає копіювання, зокрема
й фіксація (commit), що залишає розмір файлу незмінним. Призначення
утримує ексклюзивне блокування SQLite від ініціалізації до фінальної
синхронізації. Конфліктне блокування, активна транзакція джерела або
брудний пейджер повертають `DbBusy` при ініціалізації.

Операція відхиляє джерело або призначення із суміжним файлом `-journal`
або `-wal`, включно з журналами, що залишилися після збою. Перед
копіюванням завершіть відновлення засобами SQLite. Джерело з WAL та
зміни SQL, що утримуються в каталозі або сховищі рядків з'єднання в
пам'яті, також повертають `DbUnsupported`. Копіювання, у якому джерело та
призначення є одним і тим самим файлом, повертає `DbMisuse`.

### Хуки рівня з'єднання {#connection-level-hooks}

Вісім поверхонь спостереження (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) підключаються
через вільні функції в `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`, `set_authorizer`,
`set_busy_handler`, `set_progress_handler`, `set_trace_hook`). Перемагає останній підписник.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` спрацьовує *до* того, як з'єднання фіналізує `COMMIT`;
`CdAbort(msg)` перетворює його на примусовий `ROLLBACK`. `update`-хук
спрацьовує з опкодів `Insert` / `Update` / `Delete` рівня L4 VDBE —
журнал мутацій фіксується для кожного запуску програми й відтворюється
мостом зворотного запису L6, тож підписники отримують кортежі
`(op, schema, table, rowid)` для кожної зафіксованої мутації рядка.

### Типізований інтерфейс PRAGMA {#typed-pragma-surface}

Сирий виклик `db.execute("PRAGMA cache_size = 1000")` працює, але втрачає
безпеку типів — помилки на кшталт `cach_size` у C-реалізації SQLite тихо
ігноруються. Типізований інтерфейс використовує перелік `PragmaKind`, тому
описки стають *помилками компіляції*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Узагальнений інтерфейс (`pragma_get` / `pragma_set`) повертає й приймає
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
для викликачів, яким потрібно оперувати значенням абстрактно (драйвер
CLI, REPL, відтворення журналу аудиту).

`pragmas.dispatch.execute` також приймає `PragmaConfig` у пам'яті. Вона
розв'язує імена без урахування регістру й приймає як присвоєний регістр,
так і аргумент у дужках. Читання `pragma_list` повертає імена з того
самого каталогу, що використовується для пошуку. Неприпустимі значення
повертають `PrError` і зберігають попереднє налаштування. Наприклад,
`page_size` приймає степені двійки від 512 до 65536. Операції, що
потребують даних сторінки або схеми, включно з `integrity_check`, на
цій точці входу повертають `PrError`.

### Інкрементний ввід/вивід BLOB {#incremental-blob-i-o}

Відкривайте дескриптор на клітинці BLOB або TEXT у таблиці з rowid.
Читання копіюють запитаний діапазон байтів. Записи зберігають тип
зберігання та початкову довжину в байтах. Запис у TEXT, який призвів би
до недійсного UTF-8, повертає `DbDataTypeMismatch` і залишає клітинку
незміненою.

```verum
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};
mount core.database.sqlite.native.l7_api.blob.{blob_open, blob_write, blob_close};

fn replace_first_byte(db: &mut Database, rowid: Int64, value: Byte) -> Result<(), SqliteApiDbError> {
    let handle = blob_open(db, &"main", &"docs", &"body", rowid, true)?;
    let written = blob_write(db, handle, 0, &[value]);
    blob_close(db, handle)?;
    written
}
```

`blob_bytes` повертає розмір, зафіксований під час відкриття. Порожня
операція все одно перевіряє дескриптор, зміщення та дозвіл на запис.
Невдалий `blob_reopen` робить дескриптор недійсним. Нативне
сховище рядків ідентифікує рядки за позицією, тому закривайте дескриптори
перед видаленням або перевпорядкуванням рядків у таблиці.

### Кешування ідентифікаторів скомпільованих інструкцій {#caching-compiled-statement-ids}

Модуль `core.database.sqlite.native.stmt_cache.cache` надає
`StatementCache<P>` для викликачів, які призначають цілочислові
ідентифікатори скомпільованим інструкціям. Створіть кеш за допомогою
`cache_new(capacity, lru())`, `lfu()` або `fifo()` із суміжного модуля
`policy`. Кеш володіє переданою політикою. Щоб обрати політику під час
виконання, передайте `borrow_policy(policy)` із живим `&dyn EvictionPolicy`.

`insert` і `lookup` приймають текст SQL та монотонну часову мітку в
наносекундах. Влучання оновлює часову мітку запису та лічильник
повторного використання. Вставлення еквівалентного ключа замінює його
ідентифікатор програми та фіксує повторне використання. LRU витісняє
запис із найстарішою часовою міткою. LFU витісняє запис із найменшим
використанням і розв'язує нічиї за часовою міткою. FIFO обирає за
порядком вставлення. Користувацька політика може перевіряти
`evictable()`, `use_count()` та `last_used_ns()` для кожного кандидата.
Повний кеш повертає `CeNoSpace`, якщо політика відмовляється витісняти
або обирає закріплений чи позамежний запис.

`pin` захищає запис від витіснення та `clear_unpinned()`.
`stats_snapshot()` повідомляє про влучання, промахи, витіснення,
кількість закріплених записів та ємність. `CacheKey.positional_parameter_count()`
та `named_parameter_count()` повідомляють кількість входжень анонімних
заповнювачів та унікальних іменованих параметрів.

### Читання списків входжень FTS5 {#reading-fts5-postings}

Модуль `core.database.sqlite.native.fts5.index` приймає входження через
`InvertedIndex.add_posting(term, posting(rowid, column, position))`.
`flush()` переміщує поточний словник термів до сегмента L0. Наступний
`lookup(&term)` об'єднує відповідні входження з кожного сегмента та
живого буфера в порядку зростання rowid, стовпця та позиції токена.
`PostingList.get(index)` повертає опційне входження з цими трьома
координатами. `term_frequency()` підраховує входження, а `unique_rowids()`
підраховує унікальні знакові rowid.

Сусідні модулі доповнюють конвеєр FTS5 у пам'яті: `fts5.tokenizer` надає
токенізатори `simple`, `unicode61`, `porter` і `trigram`;
`fts5.query.{ast, parser, executor, ranker}` розбирає булеві (`AND`/`OR`/`NOT`),
фразові (у лапках) та `NEAR`-запити, виконує їх на `InvertedIndex` і ранжує
відповідні рядки за допомогою BM25 (`bm25_default()` використовує `k1 = 1.2`,
`b = 0.75`); `fts5.merger` обчислює рішення щодо ущільнення LSM на рівнях
`L0`–`L3`; а `fts5.helpers` надає форматування тексту `highlight` і `snippet`.

### Фасад адаптера Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` адаптує явні дескриптори
транзакцій, онлайн-резервне копіювання (`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`), хуки та PRAGMA до
`core.database.common.error.DbError`. Використовуйте `begin_tx`,
`commit_tx` і `rollback_tx` на адаптері та використовуйте
`core.database.sqlite.native.l7_api.Database` безпосередньо для
транзакційної роботи з областю видимості й інкрементних операцій BLOB (`blob_*`).

### Пули з'єднань та звільнення {#connection-pools-and-release}

`SqlitePool`, `PgPool` і `MysqlPool` володіють конфігураціями своїх
адаптерів. `launch` перевіряє обмеження та відкриває налаштовану
мінімальну кількість з'єднань. Мінімум нуль відкладає першу спробу
підключення до виклику `acquire`. Коли адаптер повертає помилку відкриття,
пул передає її викликачу. Користувацький `ConnectionPool<C>` приймає
синхронну фабрику.

Успішний виклик `acquire` повертає афінний `PooledConnection<C>` зі
свіжим ідентифікатором видачі. Його з'єднання та арена подорожують
разом. Повернення справного з'єднання робить те саме з'єднання доступним
для повторного використання, включно зі змінами, зробленими через `conn_mut()`.

Обидва методи звільнення поглинають виданий дескриптор. Обирайте спосіб
завершення на кожному шляху повернення, включно з помилками.

| Виклик | Поведінка після захоплення блокування пулу | Обмеження |
|---|---|---|
| `release_healthy()` | Скидає арену з'єднання, повертає з'єднання та арену в чергу, зменшує лічильник виданих з'єднань, а потім сповіщає очікувача. | Вердикт про справність надає викликач; цей виклик не виконує перевірку працездатності. |
| `release_discard(reason)` | Знищує арену, відмовляється від значення з'єднання, зменшує лічильник виданих з'єднань, а потім сповіщає очікувача. | Явного вендорного виклику закриття немає; відкидання значення не доводить, що його базові ресурси було закрито. |

Обидва методи повертають `()`. Отруєне блокування запобігає оновленню
черги та лічильників. Вихід з області видимості, паніка та скасування
можуть залишити видане з'єднання незавершеним. Зупиніть нові отримання
перед викликом `drain`. Він очікує завершення поточних виданих з'єднань
до настання дедлайну і знищує арени вільних з'єднань. Очищення
вендорного з'єднання залежить від типу з'єднання.

`pool.stats()` повертає `PoolStatsSnapshot`. Його поле `idle` підраховує
припарковані з'єднання. `in_use` підраховує видані з'єднання та
резервування, фабрика яких усе ще відкриває з'єднання. `total` — їхня
сума. `total_acquired` підраховує успішні видачі, `total_timeouts` —
тайм-аути отримання, а `total_errors` — невдалі виклики фабрики. Кожне
справне звільнення збільшує `total_arena_resets`. Отруєне блокування пулу
дає знімок з усіма сімома полями, встановленими в нуль. [Пул з'єднань](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` — це окреме, афінне
представлення протоколу. Воно надає конструктор і методи доступу, але не
має реалізації `release`, `with_connection` чи `Drop`. Це не той
конкретний дескриптор, який повертають ці синхронні пули.

Асинхронні пули PostgreSQL та MySQL використовують інші афінні обгортки-вартові:
`AsyncPgPoolGuard` та `AsyncMysqlPoolGuard`. Їхній явний виклик
`release().await` намагається виконати надсилання в канал; їхні оголошені
тіла `Drop` намагаються виконати неблокувальний `try_send`. Обидва
ігнорують результат надсилання, і жоден не приймає вердикт про
справність чи відкидання. Ці реалізації не гарантують успішне повернення
чи коректний час виклику деструктора між інтерпретатором і нативним
виконанням, особливо при паніці або скасуванні. Див. шляхи звільнення в
`core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` та
`core/database/mysql/async_pool.vr` для ознайомлення з поведінкою на
рівні вихідного коду.

### Спостереження за передачами COPY {#observing-copy-transfers}

Записувачі PostgreSQL COPY та масового передавання MySQL надають
`CopyMetricsSnapshot`. Його методи `chunks_sent()` і `bytes_sent()`
підраховують успішні записи. `cancellations()` повідомляє про події
скасування. `last_write_us()` повертає час останнього запису в
мікросекундах від епохи Unix, зі значенням нуль при ініціалізації.

`CopyMetrics.clone()` спільно використовує живі лічильники. Знімок
містить скопійовані числа та зберігає свої значення, поки передавання
триває. Кожен лічильник зчитується незалежно під час конкурентних записів.
`microseconds_since_last_write()` повертає `-1` до першого запису й
обмежує минулий час нулем, якщо системний годинник пішов назад.

### Повторне виконання операції з базою даних {#retrying-a-database-operation}

Використовуйте `run_with_retry_sync(policy, body)` для операції, яку можна
безпечно виконати знову. Тіло повертає `Result<R, DbError>`. Виконавець
повертає перший успіх або вихідну помилку, коли `DbError.is_retryable()`
має значення `false` чи вичерпано бюджет спроб. `RetryPolicy.default()`
дозволяє п'ять спроб включно з першою, `aggressive()` — десять, а
`disabled()` виконує тіло один раз. [Політика повторних спроб](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Кожна повторна спроба обирає затримку між нулем і поточною
експоненційною стелею. `policy.with_seed(seed)` відтворює ті самі
затримки під час кожного запуску. Нульове початкове значення (`seed`)
обирає стандартну послідовність. Синхронний виконавець очікує перед
наступною спробою. Асинхронний `run_with_retry` приймає те саме тіло й
очікує таймер (`await`). Варіанти `run_with_retry_inspect_sync` та
`run_with_retry_inspect` перед кожною повторною спробою викликають
спостерігача з номером невдалої спроби (починаючи з одиниці),
повідомленням про помилку та вибраною затримкою в мілісекундах. [Виконавці повторних спроб](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Адаптивне масштабування розміру пулу {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` стартує з
одного з'єднання на CPU, щонайменше з одного. Стандартна стеля вдвічі
перевищує початковий розмір, із верхньою межею `Int.MAX`. Передавайте
затримки отримання в мілісекундах до `record_acquire_latency`. Після
фіксації додатної затримки `tick()` порівнює згладжену затримку з
мінімальною зафіксованою затримкою. Різниця менше 3 мс збільшує
рекомендацію на одиницю, а різниця понад 6 мс зменшує її на одиницю.
Значення від 3 до 6 мс включно зберігають поточний розмір. `resize_count()`
підраховує зміни рекомендованого розміру. [Конфігурація масштабування](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Наглядач пулу](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Компіляція предикатів уточнення у SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` транслює структуровані предикати уточнення Verum (`RefinementPredicate`) у тіла виразів SQL `CHECK` з урахуванням діалекту для ешелонованого захисту DDL у PostgreSQL, MySQL та SQLite.

Будуйте предикати за допомогою лаконічних конструкторів (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) та знижуйте їх за допомогою `to_check_sql(&pred, &col, adapter)` або `to_check_sql_for_column(&pred, &col, nullable, adapter)`:

- **Нормалізація**: тривіальні предикати (`RpTrue`, порожній `all([])` або `or_null(RpTrue)`) повертають `Maybe.None`, щоб код виклику не формував порожні вирази `CHECK ()`; інвертовані діапазони (`lo > hi`) та порожні набори `one_of_*` зводяться до `FALSE`; вироджений `int_range(v, v)` згортається до `= v`.
- **Допустимість NULL**: `to_check_sql_for_column` знімає зовнішню обгортку `or_null(...)`, коли `nullable` має значення `false`, щоб для стовпців без `NULL` не генерувалися надлишкові гілки `IS NULL OR (...)`.
- **Правила діалектів**: PostgreSQL і SQLite беруть ідентифікатори стовпців у подвійні лапки (`"col"`), тоді як MySQL використовує зворотні апострофи (`` `col` ``); функції довжини знижуються до `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL) і `length` (SQLite); предикати регулярних виразів генерують `~` у PostgreSQL та `REGEXP` у MySQL (з подвоєнням зворотних скісних рисок для рядкових літералів) і SQLite.

```verum
mount core.database.common.check_codegen.{
    all, int_range, len_max, not_empty, or_null, to_check_sql_for_column,
};
mount core.database.common.error.{AdPostgres, AdMysql, AdSqlite};

fn emit_constraints() {
    let age_pred = int_range(18, 120);
    let pg = to_check_sql_for_column(&age_pred, &"age", false, AdPostgres).unwrap();
    assert_eq(pg, "\"age\" >= 18 AND \"age\" <= 120");

    let tag_pred = or_null(all([not_empty(), len_max(32)]));
    let my = to_check_sql_for_column(&tag_pred, &"tag", true, AdMysql).unwrap();
    assert_eq(my, "`tag` IS NULL OR (CHAR_LENGTH(`tag`) >= 1 AND CHAR_LENGTH(`tag`) <= 32)");

    let sq = to_check_sql_for_column(&tag_pred, &"tag", false, AdSqlite).unwrap();
    assert_eq(sq, "length(\"tag\") >= 1 AND length(\"tag\") <= 32");
}
```

[Генератор коду CHECK](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Типізовані за повноваженнями дескриптори пулу {#capability-typed-pool-handles}

`Database<P, C>` зберігає спільний пул типу `P`. Його маркер `C` визначає,
які методи адаптера може викликати обробник. Адаптер позичає базовий пул
для видачі з'єднання. Застосунки можуть перевіряти маркер через
`capability_name()` та прапорці часу виконання через `capabilities().has(flag)`.

Використовуйте `SqliteConnection.query_all(&sql)` для читання всіх рядків
у порядку результату. `query_first(&sql)` зупиняється після першого
рядка й повертає порожній список, якщо запит не дав жодного рядка. Обидва
методи приймають спільне посилання на з'єднання. Вони зчитують результати
`SELECT` та каталожні PRAGMA. Запис, поданий через будь-який із цих
методів запиту, повертає SQLSTATE `25006`. Для змін використовуйте
`SqliteConnection.execute`.

Імпортуйте протоколи операцій із `core.database.sqlite`, коли
використовуєте `Database<SqlitePool, C>`. Маркер `C` визначає, які
операції може викликати дескриптор.

| Протокол | Необхідне повноваження | Операції |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Успішний запит із нулем рядків повертає порожній список із `query_rows` та
`Maybe.None` із `query_first`. Кожна транзакція утримує одну видачу з
пулу, доки `commit()` або `rollback()` не поглине її
`SqliteTxScope<SqlitePool>`. Анонімна база даних SQLite в пам'яті належить
одному з'єднанню. Пул із максимумом в одиницю зберігає її таблиці між
справними звільненнями. Відкидання цього з'єднання змушує наступну
видачу відкрити нову базу даних.
[З'єднання SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Пулові операції SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Адміністративний дескриптор може звузитися до доступу
читання/запису/транзакцій або лише до читання. Він також може явно
делегувати `COPY`. Отриманий дескриптор `DbCopy` несе `READ`, `WRITE` і
`COPY`. Він може звузитися до `DbRead`. Дескриптор сповіщень PostgreSQL
несе `READ` і `NOTIFY`. Створіть його з пулу за допомогою
`notify_database_from_pool`. Сервер бази даних примусово застосовує
привілеї автентифікованої ролі для тексту SQL, надісланого методом. [Дескриптор бази даних](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Маркери повноважень](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Знімки каталогу {#catalog-snapshots}

PostgreSQL та MySQL надають функцію `introspect_schema(conn, schema)` у
модулі `introspect` кожного адаптера. Результатом є
`core.database.common.schema.SchemaSnapshot`. Використовуйте
`snapshot.table("", name)` для пошуку таблиці в захопленій типовій схемі
або передайте назву схеми явно. `schema_diff.diff(before, after)` повертає
впорядкований список змін і залишає обидва вхідні знімки доступними для
викликача.

Складені зовнішні ключі (composite foreign keys) зберігають кожен
локальний стовпець у парі з відповідним стовпцем, на який він посилається.
Адаптер PostgreSQL зчитує ці пари в порядку обмеження, включно з випадками,
коли зовнішній ключ називає цільові стовпці в іншому порядку, ніж
унікальний індекс.

SQLite надає `introspect(&conn)` (позичає `&SqliteConnection`) у `core.database.sqlite.introspect`.
Вона зчитує версію рушія через `sqlite_version()` і перевіряє клас
зберігання та позицію полів каталогу. Відсутня версія, пошкоджений рядок
або відома таблиця без метаданих стовпців повертають помилку бази даних.
Нативному рушію SQL бракує генерації рядків для каталожних PRAGMA,
тому повний живий знімок схеми SQLite недоступний.

### Записи журналу міграцій {#migration-journal-entries}

Вендорно-незалежний протокол `MigrationStore` у
`core.database.common.migrations.store` бере у власність `JournalEntry`,
переданий до `upsert_entry(entry)` та `execute_step(sql, entry)`. Адаптер
може зберегти рядок у своєму журналі після завершення виклику. Інструкція,
передана до `execute_step`, є спільним `&Text`. Виконавець позичає її з
плану міграції як для прямих кроків, так і для кроків відкочування.

Нативний адаптер SQLite повідомляє `migration_atomicity_unavailable` перед
запуском транзакційного кроку, оскільки зміни схеми переживають
відкочування. Коли `transactional` встановлено в `false`, він виконує SQL,
а потім записує запис журналу. Помилка SQL містить код `migration_sql` та
базову діагностику SQLite.

### Поверхня паритетності Postgres + MySQL {#postgres-mysql-parity-surface}

Ті самі архітектурні патерни поширюються й на інші бекенди:

| Можливість | SQLite | Postgres | MySQL |
|---|---|---|---|
| Афінна транзакція | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Скасування запиту | (`sqlite3_interrupt`) | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / потік реплікації | (немає еквівалента) | `listen` / `notify` / `take_notifications` | Потокове читання binlog (`BinlogConfig`, `connect_binlog_async`) |
| Масове завантаження | (пакетна транзакція) | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Підготовлені інструкції | `prepare` | розширений протокол | `prepare` / `execute_prepared` |
| Онлайн-резервне копіювання | `backup_*` | (`pg_basebackup` — на стороні сервера) | (`mysqldump` — на стороні сервера) |
| Хуки | commit / rollback / update | (логічна реплікація — сервер) | (binlog — сервер) |
| Типізована Pragma | `pragma_*` | (немає еквівалента) | (немає еквівалента) |
| Ввід/вивід BLOB | `blob_*` | значення `bytea` (великі об'єкти недоступні) | серверний BLOB |

### `SqliteApiDbError` — тегована сума в стилі SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Під цим модулем живуть два різні типи помилок, і різниця має значення
у конструкції `match`. Цей тип належить loom, знаходиться в
`core.database.sqlite.native.l7_api` і називається
**`SqliteApiDbError`**. Кросадаптерний `DbError`
(`core/database/common/error.vr`) — це зовсім інша сума типів:
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — і саме її піднімає адаптер Postgres або MySQL.

Адаптери можуть конструювати `DbError.QueryFailed` із `SqlState` через
`SqlState.parse`, яка приймає п'ять великих літер ASCII або цифр.
`state.code()` позичає валідований текст. Для вендорно-специфічної
помилки `AdapterSpecific.new(adapter, code, message, retryable)` фіксує
власний код адаптера та діагностичне повідомлення. Його методи доступу
`code()` та `message()` позичають ці значення. Вендорні повідомлення
можуть містити деталі сервера.

Адаптер SQLite зберігає нативне повідомлення для `IOERR` та `CANTOPEN`.
Обидва дають неповторну (non-retryable) помилку `DbError.Adapter`.
Конкуренція за блокування (`BUSY` або `LOCKED`) дозволяє повторну спробу.
Перервана інструкція дає `DbError.Cancelled`, а порушення обмеження
несе SQLSTATE `23000`.

Сервіси можуть використовувати `DbError.is_retryable()` для рішень про
повторну спробу та `as_constraint_violation()` для структурованих
порушень обмежень. Повернуте порушення надає `kind()` і `detected_at()`,
а також опційні `column()` і `predicate()`. Клієнтське уточнення надає
свій стовпець і предикат. Серверне порушення виводить свій вид із
SQLSTATE і може надати назву обмеження в лапках у `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // конкуренція за блокування; повторити
    | DbLocked                     // блокування утримується іншою транзакцією
    | DbOutOfMemory
    | DbReadonly                   // спроба запису в з'єднанні лише для читання
    | DbInterrupted                // скасування користувачем
    | DbIoError(Text)              // збій базової VFS
    | DbCorrupt(Text)              // порушення контрольної суми / формату сторінки
    | DbFull                       // диск заповнений
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // порушення контракту API (помилка викликача)
    | DbAuthDenied
    | DbBindRange(Int)             // індекс параметра поза межами діапазону
    | DbNotADatabase
    | DbCompileError(CompileError) // парсер / резолвер / планувальник
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // непідтримувана можливість SQL
```

Відображення помилок L6 у `SqliteApiDbError` виконується в
`db_error_from_conn` — `ConnectionError.NotWritable` рівня L6 стає
`DbReadonly`, `NotAdmin` стає `DbAuthDenied` тощо. Помилки виконання
нижчого рівня VDBE обгортаються у `DbStmtError`.

### Відображення `DbError` у HTTP-відповіді (Weft) {#dberror-into-response}

`core.database.common.into_response` реалізує `core.net.weft.error.IntoResponse` для `DbError`, щоб HTTP-обробники повертали узгоджені, безпечні для публічної видачі відповіді без розкриття сирого тексту SQL, кодів вендора чи внутрішніх деталей сервера. Порушення обмежень як від клієнтських уточнень (`RefinementViolated`), так і від серверних кодів SQLSTATE `22xxx`/`23xxx` мають пріоритет над загальною таблицею категорій:

| Класифікація `DbError` | Статус HTTP | Тіло відповіді |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, повторювані `QueryFailed` / `Adapter`) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, неповторювані `QueryFailed` / `Adapter`) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Безпечне для публічної видачі зведення `DbError.message()` |

Монтуйте `core.database.common.into_response.*` разом із `core.net.weft.error.IntoResponse` під час перетворення значень `DbError` через узагальнені межі `IntoResponse`. [Міст HTTP-відповідей](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — віртуальна файлова система {#l0-virtual-filesystem}

Протокол `VfsProtocol` абстрагує сховище; робочий і тестовий коди
звертаються до цього інтерфейсу однаково.

```verum
public type VfsProtocol is protocol {
    type File;
    fn open(&self, path: &Text, flags: OpenFlags) -> Result<Self.File, VfsError>;
    fn delete(&self, path: &Text, sync_dir: Bool) -> Result<(), VfsError>;
    fn access(&self, path: &Text, kind: AccessKind) -> Result<Bool, VfsError>;
    fn full_pathname(&self, path: &Text) -> Result<Text, VfsError>;
    fn random_bytes(&self, len: Int) -> Result<List<Byte>, VfsError>;
    fn current_time(&self) -> Timestamp;
    fn get_last_error(&self) -> Maybe<VfsError>;
    fn sleep_us(&self, micros: Int);
};
```

Кожен провайдер оголошує свій асоційований тип `File`. Спільні записи
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` і `ShmLockFlags`
відкривають свої поля, щоб провайдери могли зчитувати запити та
повідомляти про можливості. `VfsError` надає `kind` і `message` для
обробки збоїв сховища викликачами. `flags_default`, `flags_rwc`,
`flags_ro`, `sync_default`, `sync_full` та `device_flags_default`
постачають відповідні початкові значення.

| Бекенд | Призначення |
|---------|---------|
| `MemDbVfs` | Повністю в пам'яті для баз даних `:memory:` та запусків DST |
| `MockVfs` | Ін'єкція збоїв — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — для тестування детермінізму |
| `PosixVfs` | Бекенд для Linux / macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + дорадче блокування POSIX |
| `Win32Vfs` | Бекенд Windows (`@cfg(target_os = "windows")` у `l0_vfs/win32_vfs.vr`); синхронний VFS на файлових дескрипторах Windows із реекспортом `file_vfs.{FileVfs, DatabaseFile}` |

### П'ятистановий автомат блокувань SQLite {#five-state-sqlite-locking}

Автомат станів файлового блокування SQLite змодельовано в
`core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (читання)
    Shared --> Reserved: acquire_reserved (намір запису)
    Reserved --> Pending: acquire_pending (очікування ексклюзивного)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE`
відповідають константам байтових зміщень у специфікації формату файлів
SQLite, тому дискове компонування повністю сумісне в обидва боки з
C-SQLite.

## L1 — пейджер (актор) {#l1-pager-actor}

Пейджер володіє кешем сторінок та журналом WAL / відкочування. Він працює
як актор під наглядом — кожне читання / запис / `begin_tx` / `commit`
проходить через типізовану поштову скриньку, що означає:

- Конкурентні читачі спільно використовують знімок через WAL без блокування.
- Некоректний запит ніколи не спричиняє паніку актора — перевірки
  інваріантів виконуються до фіксації мутації.
- Створення контрольних точок (checkpointing) працює на власному
  суміжному акторі; зворотний тиск передається через розмір поштової
  скриньки актора, а не через глобальний м'ютекс.

## L2 — рівень записів {#l2-record-layer}

Записи з кодуванням varint та правилами приведення «спорідненості
типів» (type affinity) SQLite (`TEXT`, `NUMERIC`, `INTEGER`, `REAL`,
`BLOB`). Зіставлення рядків (collation) є змінним через структуру-запис
`Collation` (`CollationKind`, `UserCollationFn` та `CollationRegistry`);
`BINARY`, `NOCASE` і `RTRIM` постачаються в комплекті.

## L4 — VDBE {#l4-vdbe}

VDBE — це регістрова SSA байткодова віртуальна машина, та сама
абстрактна машина, яку використовує C-реалізація SQLite. Програми,
скомпільовані на рівні L5, виконуються на L4 через
`PreparedStatement.step()`, що повертає один із варіантів:

```verum
public type StepResult is
    | Done                              // інструкцію завершено
    | Row(reg_start: Int, n_cols: Int)  // початок рядка + кількість стовпців; викличте column(i) для читання
    | Yield                             // передача керування співпрограми (рекурсивний CTE, тригери)
    | ExecError(code: Int, msg: Text);  // розширений код помилки SQLite + повідомлення
```

Опційний конвеєр SSA підіймає регістрову програму за допомогою
`lift_vdbe_to_ssa(&program)`. Він повертає `Result<SsaProgram, Text>`.
Успішну програму можна оптимізувати або передати до `lower_ssa_to_vdbe`.
На розгалуженні чи в циклі читання регістра використовує значення з того
ребра, яке фактично ввійшло в блок. Читання регістра до його першого
запису використовує початкове значення з `VdbeState`. Свіжі стани
ініціалізують регістри значенням SQL `NULL`, а `set_reg` може надати
явне вхідне значення перед виконанням. Підняття повертає помилку з
адресою інструкції, коли стикається з непідтримуваною операцією, такою
як позиційне зв'язування параметрів.

### Вбудовані функції SQL та метадані дистрибутива {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` організовує каталог вбудованих функцій SQL SQLite за єдиним авторитетним джерелом кодів (wire-кодів) (`builtins.registry`) та диспетчером (`builtins.dispatch.eval_scalar`):

| Модуль | Покриття |
| --- | --- |
| `builtins.registry` | Бієкція wire-кодів `ScalarKind` (`kind_code` / `kind_from_code`), регістронезалежні псевдоніми `kind_from_name` (`substring`, `power`, `ceiling`), валідація `Arity` і таксономія `AggregateKind` |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>`, що маршрутизує опкоди VDBE `ScalarFn` між сімействами рядкових, числових, математичних функцій, функцій метаданих і дати/часу (включно з інверсією `KNotLike` та помилками переповнення `Int64.MIN` у `KAbs`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, `substr` із нумерацією від 1, 1- та 2-аргументні `trim`/`ltrim`/`rtrim`, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (з `ESCAPE`), `glob` і `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, скалярні `min_var`/`max_var`, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` і `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Вбудовані математичні функції IEEE (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, тригонометричні, обернені тригонометричні, гіперболічні, `degrees`/`radians`) із семантикою `RNull` при помилках області визначення |
| `builtins.aggregate_fns` і `builtins.window_fns` | Акумулятори зі станом для `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG` та віконних функцій кадру (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` і `builtins.meta_fns` | Пролептичні григоріанські (`Calendar`) і юліанські перетворення, розбір ISO-8601, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, модифікатори дат, `typeof_value`, рядки версій і лічильники DML `MetaCtx` |
| `builtins.json_fns` і `builtins.json_path` | Розбір, валідація й видобування JSON1 (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), граматика шляхів (`parse_path`), чисті мутатори (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) та `apply_patch` за RFC 7396 |

Сусідні метадані збирання розміщено в `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, регістронезалежні `feature_enabled`/`feature_lookup`, де `ENABLE_LOAD_EXTENSION` вимкнено за замовчуванням) та `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — фронтенд SQL {#l5-sql-frontend}

Класичний конвеєр: лексер → парсер → AST → резолвер (зв'язування імен +
спорідненість типів) → планувальник (вартісна модель простору пошуку) →
кодогенерація (байткод VDBE). Підтримувана поверхня SQL:

| Категорія | Поверхня |
|----------|---------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (об'єднання, підзапити, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Вирази | арифметика, порівняння, `IS NULL`, `IN (…)`, `CASE … WHEN`, вбудовані скалярні функції |

Нативний парсер SQL приймає `ON CONFLICT … DO NOTHING` та
`ON CONFLICT … DO UPDATE SET …` в `INSERT`. Він зберігає порядок клаузул
конфлікту, їхні предикати `WHERE` та вирази на кшталт `excluded.name`.
Виконання будь-якої з цих форм через нативну базу даних повертає
помилку планування до зміни будь-яких рядків.

Розширені можливості SQL (рекурсивний CTE, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) представлені через каталог `core.database.sqlite.native` —
рушій розпізнає форми ключових слів і повертає структуровану діагностику
*непідтримуваної можливості* (unsupported feature), щоб викликачі могли
виявити це та перейти на запасний варіант замість аварійного завершення
посеред запиту.

## L6 — сесія {#l6-session}

`SqliteNativeConnection` утримує:

- відкритий `SqliteFile` (через L0)
- дескриптор пейджера (посилання на актор)
- `SchemaCache` — каталог таблиць / індексів / тригерів у пам'яті, що
  оновлюється через DDL
- стан транзакції (`TxState`, що відстежує `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` позичає вихідний SQL зі скомпільованої
програми. Він зберігає пробільні символи та коментарі між скиданнями
інструкції. SQLite розв'язує кожну назву таблиці за каталогом з'єднання
під час підготовки інструкції. Читання, вставлення, оновлення та
видалення звертаються до рядків цієї таблиці. Складений запит може
читати кілька таблиць на одному й тому самому з'єднанні. Кожна
підготовлена інструкція читає знімок рядків у пам'яті для коренів своїх
таблиць. Закриття або повторне відкриття курсора зберігає зміни
інструкції. Після того як ручний записувач досягне `StepResult.Done`,
передайте інструкцію до `Database.flush_statement`. Вона повертає
інструкцію в разі успіху. Невдала інструкція залишає рядки з'єднання
недоторканими. Якщо інша інструкція змінила той самий корінь, підготуйте
записувач заново з найновіших рядків.

Транзакційний API з'єднання відновлює його рядки в пам'яті під час
відкочування та зберігає їх під час фіксації. Курсор у пам'яті
ідентифікує рядок таблиці за його позицією. Видалення попереднього рядка
може змінити повідомлений `ROWID` рядка.

### Провайдери віртуальних таблиць {#virtual-table-providers}

Провайдер реалізує `VirtualTable` із
`core.database.sqlite.native.vtabs.protocol`. Його методи `create` та
`connect` повертають `VtabSchema` з описом стовпців, їхніх спорідненостей
та того, які стовпці є прихованими. У `best_index` провайдер зчитує
обмеження та запитане впорядкування з `IndexInfo` (за допомогою допоміжних
функцій із `vtabs.index_info`: `add_constraint`, `add_order_by`,
`use_constraint`, `op_name` і `count_usable`). Для кожного обмеження,
яке він приймає, він задає відповідний запис `constraint_usage`. Додатне
значення `arg_slot` призначає аргумент (нумерація з одиниці) методу
`filter` курсора. Нуль залишає обмеження невикористаним. Встановлюйте
`omit` лише тоді, коли курсор самостійно забезпечує дотримання обмеження.

`vtabs.registry` підтримує прив'язки модулів на рівні з'єднання
(`registry_with_builtins` попередньо реєструє `dbstat`, `generate_series`,
`pragma_table_info`, `pragma_index_list`, `pragma_index_info`,
`pragma_foreign_key_list`, `json_each` і `json_tree`, а також підтримує
регістронезалежний пошук `find` і користувацьку реєстрацію `register`).
Вбудовані реалізації віртуальних таблиць постачаються в
`core.database.sqlite.native.vtabs`: `generate_series` (зростальні й спадні
цілочисельні послідовності з прихованими стовпцями `start`/`stop`/`step`),
`csv` (`parse_row_at`/`parse_all` за RFC-4180, `options_tsv`, `infer_schema`
з урахуванням заголовків і `CsvCursor`), `dbstat` (схема й курсор
посторінкової статистики), `json_each` (курсор безпосередніх дочірніх
елементів `json_each` і рекурсивний курсор `json_tree`), `pragma_table`
(обгортки схеми та курсора для інтроспекційних PRAGMA), `rtree`
(N-вимірний просторовий індекс у пам'яті) і `fts5` (багатосегментний
інвертований індекс повнотекстового пошуку з токенізаторами `simple`,
`porter`, `unicode61` та `trigram`, ущільненням рівнів через `merger`,
обчисленням запитів `MATCH` із ранжуванням BM25, вивільненням видалених
записів DML на основі маркерів видалення (tombstone) і допоміжними функціями
`highlight`/`snippet`/`bm25_for_row`).

### Підсистеми часу виконання, обслуговування та верифікації Loom {#loom-subsystems}

Додаткові автономні підсистеми повністю на Verum у `core.database.sqlite.native` охоплюють планування запитів, подання, статистику, тригери, онлайн-резервне копіювання, перевірки цілісності, очищення (vacuum), диспетчеризацію хуків, детерміновану симуляцію та диференційне тестування:

| Підсистема | Модулі | Поверхня |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | Моделі вартості `AccessMethod` (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, комбінатори селективності `PredicateKind`, упорядкування з'єднань `greedy`/`dp_choose` та `ExplainBuilder` |
| **`views`** | `spec`, `store` | Метадані `ViewDef` (тимчасова/схемна область видимості та явна арність псевдонімів стовпців) і реєстрація на рівні з'єднання у `ViewStore` (`add` з обробкою `IF NOT EXISTS`, `lookup`, `names` і `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | Таблиці префіксних дублікатів `sqlite_stat1` (`Stat1Row`, `Stat1Table`), кумулятивні гістограми вибірок `sqlite_stat4` (`Stat4Histogram`), багатотабличний скінченний автомат `AnalyzeEngine` та оцінювання селективності `PredicateShape` (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (включно з фільтрами стовпців `UPDATE OF`), пошук і видалення у `TriggerStore`, валідація `OLD`/`NEW` у `RowBinding`, конфліктні дії `RAISE(...)` та обмежувачі глибини рекурсії |
| **`backup`** | `state`, `policy`, `progress` | Скінченний автомат фаз `BackupEngineHandle` (`Initialised` → `Streaming` → `Done`/`Failed`) із відкочуванням у разі повторного читання, реалізації `ThrottlePolicy` (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`), а також знімки ETA й однорядковий вивід `render` у `ProgressTracker` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | П'ятнадцятиваріантна таксономія `IntegrityError` у п'яти категоріях `ErrorClass`, фільтрація `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), підрахунок у `IntegrityReport` та пофазне виконання `IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Матриця дозволів `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), обрізання списку вільних сторінок у порядку LIFO в `IncrementalSession`, переприв'язка вказівників сторінок у `Relocator` та фазовий автомат повного VACUUM у `Engine` |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), реєстрація дескрипторів із заміною слота в `HooksEngine` для шести видів хуків і типізована диспетчеризація `HookCallbacks` по всіх восьми слотах хуків |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | Відтворюваний `DstSeed` на базі xoshiro256**, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (із пріоритетом `FaultPowerLoss`), `DstGenerator`, `Oracle` довговічності/атомарності, `DstHarness` і незалежний від сховища `bridge.drive` (у режимі відтворення виконання, поки ін'єкція збоїв VFS на рівні пейджера перебуває в розробці) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | Визначення налаштування та режимів `DifferentialCase`, знімки рядків і побічних ефектів `RunResult`, чотирирежимне порівняння `compare` (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`) та зведення розбіжностей `DifferentialOracle` |
| **`auth`** | `action`, `decision`, `dispatch` | Форматування `AuthAction` і предикати DML/DDL/метаданих/читання, пріоритет `AuthDecision` (`Deny > Ignore > Allow`) та `Authorizer` із вбудованими хуками `AllowAll`/`AuthReadOnly` |
| **`bind`** | `error`, `param`, `index`, `bindset` | Коди SQLite в `BindError`, шестиваріантний `TypedParam` (включно з `TpZeroBlob`), дедуплікація п'яти форм слотів у `ParamIndex` і контроль `bind`/`reset`/`clear` у `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | Рендеринг SQL-літералів `ExportValue` та міст L6 `from_sql_value`, `dump_schema` в порядку залежностей, генератори рядків `DfInsert`/`DfCsv`/`DfJsonl` і `RestoreEngine` з урахуванням лапок та коментарів |
| **`uri`** | `decode`, `params`, `parser` | `percent_decode` за RFC 3986, об'єднання параметрів запиту `UriOpenMode`/`CacheMode`/`UriParams` і розбір URI `file:` |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | Константи SQLite `TextEncoding`, розпізнавання BOM UTF-8/UTF-16LE/UTF-16BE та евристики визначення кодування за нульовими байтами без BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | Мілісекундний `DatetimeInstant`, перетворення юліанських дат за Флігелем–ван Фландерном, розбір і рендеринг ISO-8601, 14 модифікаторів дат SQLite та форматування `strftime` |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | Ліси `QueryPlanTree`, таблиці опкодів `VdbeExplainTable` і сумісні з CLI рендерери `format_query_plan`/`format_vdbe` |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Сім обмежень `LimitDimension`, політики `Permissive`/`SoftWarn`/`Strict`, журнал `BreachJournal` і перевірки квот `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Екранування SQL-літералів, підстановка позиційних і нумерованих параметрів `?` (`sqlite3_expanded_sql`) та нормалізація запитів для кешу планів (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag` і відстеження `TxnEngine` за схемами для підключених баз даних |
| **`column`** | `spec`, `value`, `coerce`, `row` | Метадані `ColumnSpec`/`ColumnSpecList`, п'ятикласовий `ColumnValue`, приведення SQLite `to_int64`/`to_double`/`to_text`/`to_blob` і аксесори `ResultRow` |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Шість варіантів `JournalMode` (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), предикати стійкості до збоїв і конкурентності та послідовність кроків `TransitionPlan` |
| **`lockfile`** | `region`, `state`, `transition` | Константи блокування діапазонів байтів SQLite на рівні 1 ГіБ (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), п'ятистанова ієрархія `LockState` і виведення допустимості/операцій `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | Відображення `SqliteLogLevel` (`notice`/`warning`/`error`), порогові фільтри `LogSink` і диспетчеризація `LogEngine` в обмежений кільцевий буфер (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Сканер завершеності SQL-операторів `sqlite3_complete_bytes` з урахуванням лапок, коментарів і глибини вкладеності `CREATE TRIGGER ... BEGIN ... END;` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), детектор циклів `WaitForGraph` для DST, LIFO-пул `DbConnectionPool` із ABA-мітками, `SnapshotTable` для WAL і маркери `ThreadSafetyMode` |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | Повузлова таблиця `NodeStatTable`, поопкодова таблиця `OpStatTable`, стек виконання `ProfileSession` і текстовий рендерер `EXPLAIN ANALYZE` |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Генератор `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`) і `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | Лічильники пікових значень (high-water) `StatusCounter`/`CounterPair` і телеметрія C-API SQLite (`DbStatus`, `ProcessStatus`, `StmtStatus`) з ізольованим `read_and_reset` |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | Рядки заповнення сторінок B-дерева (`DbStatTable`), набори схеми `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` і потоковий `generate_series` (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | N-вимірна геометрія `BoundingBox`, охоплювальні MBB листкових і внутрішніх вузлів `RNode`, квадратичне розщеплення Гуттмана `quadratic_split`, вставка/пошук/видалення `RTree` та режими `RangeQuery` |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Коди `DistinctHint` віртуальних таблиць, ітератори `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`, `OnConflictAction` та `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | Таксономії опкодів `SQLITE_CONFIG_*` і `SQLITE_DBCONFIG_*`, типізовані приведення `ConfigValue` та фазові шлюзи `ConfigEngine` (до ініціалізації / виконання / завершення) |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | Режим `BlobOpenMode` (`ro`/`rw`), коди `BlobError`, відстеження меж і повторного відкриття `BlobHandle`, а також валідація читання/запису `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Виведення символу `sqlite3_<stem>_init` за замовчуванням, незалежні перемикачі `LoadExtPolicy` рівня C і SQL, `AutoExtensionRegistry` та шлюз `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Етапи відновлюваного масового оновлення (Resumable Bulk Update) `RbuStage` (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), монотонні лічильники `BpProgress`, результати й дескриптори `Rbu` |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | Параметри `SQLITE_RECOVER_*` (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), лічильники `RecoveryStats`, результати та дескриптори `Recover` на базі URI/зворотних викликів |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | 48-байтова серіалізація подвійної копії `WalIndexHeader`, таблиці відображення сторінок на кадри `HashGroup` на 8192 слоти, 5-слотове відстеження нижньої позначки `ReaderMarks` і `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | Мутатори граматики SQL, байтів формату файлу й кадрів WAL (`Mutator`), старіючий `Corpus` і дедуплікувальний за сигнатурами `CrashBucket` |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Зафіксована таблиця wire-кодів та імен VDBE `OpcodeKind`, розкладки слотів `OperandShape`, `Effects` чистоти/DML/винесення з циклу та відображення `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | Коди C-API SQLite `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`) та `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Канонічні еталонні вектори бінарного формату для 1–9-байтових varint, типів серіалізації записів, накопичувальних контрольних сум WAL та листкових/внутрішніх комірок B-дерева |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | Одиниці віконних фреймів SQL (`ROWS`/`RANGE`/`GROUPS`), межі, політики `EXCLUDE`, валідація `is_well_formed` і предикати швидкого шляху по всій партиції |
| **`errors`** | `code`, `message`, `engine` | Первинні коди та 32-бітне пакування `ExtendedCode` (`ExtIoErrRead`/`Write`), зміщення розбору/системний errno в `SqlErrorMessage` та аксесори `sqlite3_err*` |
| **`changes`** | `counter`, `engine`, `snapshot` | Лічильник на з'єднання `ChangeCounter` (прямі й допоміжні рядки, `last_insert_rowid`), 32/64-бітні обгортки `sqlite3_changes*` та дельти `ChangeSnapshot` |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, розклад прогресивного відступу SQLite (`sleep_ns_for_attempt`) та однослотова заміна обробника `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`) і семантика `CloseEngine`: `SQLITE_BUSY` проти вичерпання зомбі-стану в `close_v2` |
| **`deserialize`** | `flags`, `image`, `engine` | Бітовий набір `FlagSet` для `SQLITE_DESERIALIZE_*`, сторінковий образ `DbImage` із 1-базовою нумерацією, `SerializeEngine` із доповненням нулями та валідація/пріоритет лише-читання в `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | М'які та жорсткі ліміти купи `MemoryCounter`, обгортки скидання `sqlite3_memory_used`/`highwater` і відстеження квот звільнення `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Обчислення частки вільних сторінок у `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`) і виклик зворотного виклику в `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Відстеження прогресу за кількістю сторінок у `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`) і `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Відомі теги вказівників SQLite (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer` і контрольований за тегами `BindPointerEngine` із 1-базовою нумерацією |
| **`changegroup`** | `group`, `ingest`, `outcome` | Відстеження таблиць і розміру з урахуванням схеми в `Changegroup`, `IngestKind` (`IkBuffered`/`IkIterator`) та `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Предикати таблиць стовпців `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags` та `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Тригери порога сторінок `AutoCheckpoint` (типово 1000 сторінок), обчислення решти кадрів у `CheckpointProgress` і `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Слоти дескрипторів для кожного аргумента в `AuxRegistry`, варіанти `FnResult` і `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | Дескриптори UTF-8/UTF-16/лінивого завантаження в `CollationSpec`, `NeededHook`/`NeededOutcome` та перевірки кодування `validate` |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec` та перевірки `validate_n_arg` (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), метадані стовпців і рекурсивності в `CteDefinition` та пошук/перевірки дублікатів у `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), типізовані записи `ExecRow`/`ExecColumn` та `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | Коди й можливість запису `FileCtrlOp` (`SQLITE_FCNTL_*`), `FileCtrlRequest` та каскадування ланцюжком VFS у `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Виведення супровідних файлів `FilenameHandle` (`-journal`, `-wal`, `-mj`), упорядковані `UriParameters` та методи доступу `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Правила збереження прив'язок у `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) та згортання «липких» помилок останнього кроку в `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | Нульові вартові значення `OpaqueHandle` та `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) зі збереженням дескрипторів за OOM і жорстких лімітів |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), місткість магістральної сторінки з 8-байтовим заголовком і 4-байтовими слотами (`max_leaves_in_trunk`) та геометрія `TrunkHeader` |
| **`fts5_api`** | `api`, `registration` | Контроль версії vtable `Fts5Api` (`iVersion >= 3` для токенізаторів v2) та таблиці реєстру `Fts5Registry` для токенізаторів і допоміжних функцій із перевіркою дублікатів |
| **`fts5_ranking_api`** | `params`, `score` | Валідація `Bm25Params` (`k1=1.2`, `b=0.75`), а також обчислення BM25 через `idf_rank`, `term_score`, `accumulate` та інвертовану полярність `sqlite_polarity` |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Правила збереження рядків і заборони перевпорядкування в `JoinKind`, конструктори `ON`/`NATURAL` у `JoinAliasPair` і `JoinStrategy` (`JsLeftThenRightFillup` для FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (типовий `VIRTUAL` проти `STORED`, що займає місце на диску) та допустимість обмежень у `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Зберігання заголовків і рядків у `ResultMatrix` (розгорнуті комірки `(nRow + 1) * nColumn`) та перевірка арності в `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | Класифікація `ExprRefKind` і `HavingClauseVerdict` (`classify`), що відхиляє «голі» стовпці та неагрегатні умови HAVING без GROUP BY |
| **`hot_journal_detector`** | `signal`, `verdict` | Перевірки `HotJournalSignal` і п'ятистановий `HotJournalVerdict` (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) для рішень щодо відтворення журналу |
| **`identifier_quote_api`** | `style`, `classify` | Правила екранування `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), класифікація роздільників `classify` і граматика ідентифікаторів `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | Розв'язання `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`) для ASC/DESC, `compare_null_vs_val` і конструктори сортування/зіставлення `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), покриття й форматування `IndexDescriptor` та ранжування в планувальнику через `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) та ідемпотентний запуск підсистем через `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Типові політики `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) і точні перевірки переповнення `Int64` для `add`/`sub`/`mul`/`div`/`neg` (включно з `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Восьмиваріантний `FindingKind` із рангами структурної/логічної критичності та накопичення рядків звіту `PRAGMA integrity_check` у `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Скінченний автомат `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` та `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | Монотонний наносекундний `Deadline` (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) і одноразовий драйвер тиків `DeadlineEngine` |
| **`io_methods`** | `method_set`, `version` | Набори можливостей `sqlite3_io_methods` v1/v2/v3 (`supports_wal`, `supports_mmap`) та перевірка узгодженості `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), термінальний захист `StmtCursor` і драйвери `step_once`/`collect_all` |
| **`journal_header_api`** | `constants`, `header` | 28-байтова сигнатура заголовка журналу відкату (`0xD9D505F920A163D7`), перевірка розмірів сектора/сторінки на степінь двійки та вартове значення невідомої довжини `0xFFFFFFFF` |
| **`json1_fn_taxonomy`** | `kind`, `entry` | П'ять класів чистоти/виводу `JsonFnKind` і 16-функційний реєстр SQLite JSON1 `FnEntry` із перевірками фіксованої/змінної арності |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` проти рекурсивного `json_tree`), предикати контейнерів/скалярів `JsonTypeName` і 8-стовпцеві метадані `WalkRow` |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`), а також коректність `JsonPath`, виявлення шаблонів підстановки та шлюзи конкретних шляхів |
| **`json_subtype`** | `tag`, `dispatch` | Тег підтипу `'J'` (`0x4A`), 4-бітові півбайти `JsonbKind` (`0x0..0xF`) та правила поширення/відкидання підтипу в `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | 13-варіантна таксономія півбайтів `JsonbElementType` та кодек заголовка JSONB `Header` (1-байтовий вбудований / 1-2-4-8-байтовий розширений) із перевірками порожнього корисного навантаження |
| **`keyword_api`** | `table`, `engine` | Стабільна таблиця ключових слів SQLite у верхньому регістрі (`keywords`, `keyword_count`) та регістронезалежна перевірка з обмеженням довжини `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), придатність за граматичними позиціями та регістронезалежний `find` |
| **`limits_api`** | `category`, `budget` | Усі 12 категорій `SQLITE_LIMIT_*`, жорсткі обмеження `default_hard_max` та семантика запиту/зниження/обмеження `LimitBudget.sqlite3_limit` на з'єднання |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (типово 120 КБ, дворозмірний режим, перевірки місткості слотів) і відстеження частки влучень, вичерпання та піків у `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Детерміновані розклади тестів ENOMEM (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) та лічильник збоїв `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Індекси `MetaSlot` заголовка бази даних (`0..7`, `15`), перевірки формату схеми `WITHOUT ROWID` та предикати `sqlite_schema` `SchemaRow` / автоіндексів |
| **`math_fn_package`** | `kind`, `registry` | Сім груп математичних функцій SQLite (`MathKind`) і 30-елементний реєстр `MathEntry` із пошуком змінної арності `log` |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Перевірки життєздатності `sqlite3_mem_methods` (`is_viable`/`missing_methods`), облік у `MemMethodStats` та 8-байтове вирівнювання `default_roundup` |
| **`memdb_vfs_api`** | `policy`, `uri` | Обмеження максимального розміру та незмінності в `MemdbPolicy` (`fits`, `set_max_bytes`) і розбір режимів кешу URI `:memory:` / `file:/memdb` у `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Обмеження верхньої межі `SQLITE_MAX_MMAP_SIZE` у `MmapPolicy`, а також геометрія вкладеності й перекриття зміщень/діапазонів у `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Одинадцять кодів SQLite `MutexClass`, правила швидкого та рекурсивного володіння `MutexState` і `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) та налагоджувальні перевірки `sqlite3_mutex_held` / `sqlite3_mutex_notheld` у `MutexAssertEngine` проти порожніх операцій у релізі |
| **`next_stmt`** | `stmt_list`, `engine` | Упорядкований за вставкою реєстр активних операторів `StmtList` і обхід операторів з'єднання через `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Сім варіантів бар'єрів перевпорядкування `Reason` (`CROSS JOIN`, зовнішні з'єднання, матеріалізовані CTE) і бітова ґратка `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Валідація прапорців `SQLITE_OPEN_*` в `OpenV2Flags`, розв'язання цілі `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) та результати `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) та ідемпотентний облік викликів `sqlite3_os_init` / `sqlite3_os_end` в `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | Геометрія 4-байтового заголовка сторінки переповнення (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) та підрахунок сторінок у `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | 8-байтове вирівнювання `round_up` для `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) і предикати виділення/додаткового слота в `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Сім інваріантів блокування/читання/запису `PagerState` і переходи `step` за подіями `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Метадані предиката/арності `PartialIndexSpec` і тризначна класифікація `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Прапорці закріплення/брудності/витіснюваності в `PageSlot`, витіснення/усічення LRU в `PCache` і фасад `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` |
| **`pcache_dirty_list`** | `state`, `list` | Чотири стани `DirtyState` (`clean`/`dirty`/`writing`/`pinned`), а також `touch`, `first_evictable` і підрахунок скидань в MRU/LRU-списку `DirtyList` |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), життєздатність `PcacheMethodSet` для `sqlite3_pcache_methods2` і `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | П'ять класів змінюваності `PragmaCategory` і канонічна таблиця PRAGMA SQLite (`all_pragmas`, регістронезалежний `find`) |
| **`prefix_like_opt`** | `pattern`, `range` | Виділення літерального префікса `LIKE`/`GLOB` (`extract_prefix`, `is_pure_literal`) і напіввідкриті межі сканування планувальника `[lo, hi)` у `PrefixRange` |
| **`prepare`** | `flags`, `request`, `result` | Прапорці v3 `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), запити `PrepareApiVersion` і допоміжні методи статусу `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), відстеження rowid і стовпців у `PreupdateContext`, а також запобіжники доступу до `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | Специфікатори перетворення `printf` SQLite (`%q`/`%Q`/`%w`/`%z`), обмежене форматування `PrintfBuilder` і лічильники `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Ініціалізація `PrngSeed`, детермінований генератор потоку ключів `Arc4State` і видача байтів/int64 у `PrngEngine` із `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | Інтервали в N операцій у `ProgressHandler`, рішення щодо переривання в `ProgressTick` та облік зворотних викликів за опкодами ВМ у `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Види підзапитів і подань `PushdownTarget` та правила планувальника `PushdownEligibility`, що блокують `LIMIT`, віконні функції або `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | Каталог із 21 правила `FlatteningRule` і передумови `FlattenContext`, які контролюють спрощення (flattening) підзапиту в зовнішній запит |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) та рішення `HoistPlan` про винесення інваріантів циклу |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (перевірки порожніх операцій `zero`/`negative`/`positive`) та облік повторного засіву/заповнення `drive` у `RandomnessEngine` |
| **`rebaser`** | `config`, `handle`, `outcome` | Конфігурація корисного навантаження changegroup у `PriorRebase`, життєвий цикл configure/note/release у `Rebaser` і коди статусу `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | Властивості режимів обходу BFS/DFS у `TraversalMode` та облік додавання/вилучення/перегляду/пікової глибини у `WorkQueue` для рекурсивних CTE |
| **`release_memory_global`** | `request`, `engine` | Перевірки байтового бюджету `ReleaseRequest` та облік вивільнюваного пулу `sqlite3_release_memory` у `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), види скалярного/blob/zeroblob-навантаження `ResultPayload` і слоти підтипів/перезапису в `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | Проєкції `*`/стовпець/rowid/вираз у `ReturningSpec`, комірки `ReturningRow` і видача рядків із перевіркою арності в `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Зіставлення арності скалярів і кортежів у `RowShape`, null-безпечні операції та операції впорядкування `CmpOp`, а також тризначна логіка `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Можливості `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) і політики виділення `scheme_for` (монотонні та з повторним скануванням) |
| **`rtree_geom`** | `verdict`, `registration` | Предикати відсікання `RtreeVerdict` (`outside`/`partial`/`inside`) та реєстр зворотних викликів геометрії `GeomRegistry` із дедуплікацією за `(name, kind)` |
| **`rtree_index_info`** | `bbox`, `node` | N-вимірна геометрія `RtreeBBox` (коректність, перетин, охоплення) і пороги розгалуження, недозаповнення та переповнення сторінок вузлів R-дерева |
| **`savepoint_ops_api`** | `op`, `stack` | Предикати `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) і семантика вкладеного розгортання стека `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | Таксономія полів `SQLITE_SCANSTAT_*`, зіставлення форми значень `FetchRequest`/`ScanValue` і скидання лічильників у `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Правила блокувань і переходів семифазної `Phase` (`init`..`done`/`failed`) та відстеження прогресу рядків/індексів у `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), відомі ідентифікатори застосунків і `VersionEngine` для режимів лише читання й запису |
| **`session_api`** | `handle`, `op`, `outcome` | Приєднання таблиць у `SessionHandle`, 12 операцій-виробників/мутаторів `SessionOp` і допоміжні функції нормалізованого статусу `SessionOutcome` |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), придатність таблиць із rowid/віртуальних таблиць і правила запису в `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Іменування тіньових таблиць FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) та R-дерева (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Завершення роботи п'яти підсистем за `init_order`/`shutdown_order`, відстеження `ShutdownPhase` і мікрокроки `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | Порожні операції й перетворення наносекунд у `SleepRequest` та облік обмеження знизу в `SleepEngine` для `sqlite3_sleep` |
| **`snapshot_api`** | `handle`, `op`, `result` | Впорядкування й вивільнення `SnapshotHandle` за водяними знаками WAL, 6 предикатів `SnapshotOp` і коди `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | Порівняння `SnapshotIsolationHandle` за поколінням/cookie WAL та правила рівнів `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Відстеження пікового споживання в `SoftHeapLimit`, події `PressureCallback` і допуск із вивільненням/жорстким лімітом у `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | Чотиристановий `SorterState`, дескриптори скидання на диск `PmaRun` і драйвер автоматичного скидання/злиття/дренування `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Порогова логіка `CompressionDecision` (`too-small`/`store`/`compress`) та допоміжні методи файлів/каталогів/коефіцієнта стиснення в `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Правила `CallbackSlot` (`xStep`/`xFinal`/`xValue`/`xInverse`) для звичайних і віконних агрегатів, а також облік активного вікна в `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | Лічильники `SQLITE_STMTSTATUS_*` у `StmtCounters`, прапорці `busy`/`readonly`/`explain` та оригінальний/розгорнутий/нормалізований SQL у `SqlView` |
| **`stmt_param_mapping`** | `form`, `mapping` | Таксономія `StmtParamForm` (`?`/`?NNN`/`:name`/`@name`/`$name`) та виділення/розв'язання слотів із нумерацією від 1 у `Mapping` |
| **`strcmp_api`** | `compare`, `glob`, `like` | Ітеративний `sqlite3_stricmp`, обмежений `sqlite3_strnicmp`, регістрозалежний `sqlite3_strglob` та `sqlite3_strlike` з екрануванням |
| **`subjournal_api`** | `mark`, `record` | Точки відкоту й усічення точок збереження в `SubjMark`, а також дискова довжина (`4 + page_size`) та байтові зміщення в `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Метадані `SubProgram` для тригерів/CTE, обмеження глибини/циклів у `RecursionGuard` та інвалідація таблиць у `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | Узгодженість `ColumnInfo`, правила спорідненості SQLite `affinity_hint` та обгортки пошуку `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Запобіжник заморожування до ініціалізації в `PathSlot` і двослотовий `TempPathEngine` (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Предикати безпеки для промислової експлуатації у 29-варіантному `TestCtrlOp` (`SQLITE_TESTCTRL_*`) та відстеження викликів у `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | Стратифікований `CoverageReport`, режими порівняння `DiffResult`, `StepClock`/`DstLedger`, фазери `PropertyMutator` та байтові вектори |
| **`threadsafe`** | `mode`, `engine` | Кодеки `TsMode` (`single-thread`/`multi-thread`/`serialized`) і політика `ThreadsafeEngine`, що дозволяє лише зниження рівня |
| **`token_kind_api`** | `kind`, `properties` | 13-класова таксономія SQL `TokenClass` (`meaningful`/`literal`/`comment`) та допоміжні функції байтових діапазонів `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | `TokenizerMethod` FTS5 (`xCreate`/`xDelete`/`xTokenize`), прапорці режимів `xTokenize` та `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | Конструктори `SqliteTraceEvent`/`TraceMask`, типізовані записи `TracePayload` та `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | Застарілі `LegacyHookKind` для `sqlite3_trace`/`sqlite3_profile` і диспетчеризація слотів у `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `TraceEventMask` для `SQLITE_TRACE_*`, перевірки на null у `CallbackSpec` та облік доставлених/відкинутих подій у `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `TriggerTiming` (`BEFORE`/`AFTER`/`INSTEAD OF`), видимість `OLD`/`NEW` у `TriggerEvent` і конструктори `TriggerSpec` |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Правила відновлення семифазної `TpcPhase` та відв'язування піджурналів/головного журналу під час фіксації кількох БД у `TpcCoordinator` |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `BeginMode` (`DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`), `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`) і коди `TxnOutcome` |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | Правила `PRIMARY KEY`/`UNIQUE`, п'ять посилальних дій `UniqueFkAction` та `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | Властивості `LockStyle` (`POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY`) і визначник стилю блокувань `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Реєстрація/скасування в `RegistrationRequest` і відхилення взаємних блокувань із виявленням циклів в `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `SourceKind` (`table`/`subquery`/`cte`/`vtab`) для `UPDATE ... FROM` і коректність самооб'єднання в `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), часткові предикати `ConflictTarget` і конструктори `UpsertClause` |
| **`utf16_codec`** | `byte_order`, `codec` | Перестановка пар `ByteOrder` (`LE`/`BE`), `encode_u16`/`decode_u16` і допоміжні функції довжини кодових одиниць UTF-16 |
| **`vacuum_into_api`** | `mode`, `spec` | Правила блокувань і конкурентності `VacuumMode` (`in_place`/`into`) та валідація підключених БД/цілі у `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), прапорці `SqliteApiValue` (`frombind`/`nochange`/`subtype`) і функції доступу `sqlite3_value_*` |
| **`value_dup_api`** | `handle`, `registry` | Відстеження часу життя `DupHandle` та перевірки подвійного звільнення `sqlite3_value_dup`/`sqlite3_value_free` у `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | Коди типів SQL у `MemKind`, взаємовиключні бітові карти володіння `MEM_*` і запобіжники скидання/узгодженості `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Чисті структурні інваріанти впорядкування/заповнення B-дерева, розмітки заголовка SQLite, семантики з'єднань/агрегацій, решіток тегів VDBE та відновлення WAL |
| **`version_api`** | `identity`, `compile_option`, `engine` | Числове й текстове форматування `LibVersion`, регістронезалежний `OptionRegistry` та фасади `sqlite3_libversion`/`compileoption_*` |
| **`vfs_api`** | `entry`, `registry` | Зіставлення під час пошуку у `VfsEntry` та операції `register`/`find`/`unregister` у `VfsApiRegistry` із підвищенням типової VFS |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), області по 32 КіБ і валідація 8-слотових блокувань `SQLITE_SHM_*` |
| **`view_variants_api`** | `scope`, `spec` | Правила персистентності `ViewScope` (`main`/`temp`/`attached`) та специфікації псевдонімів стовпців / IF NOT EXISTS у `ViewSpec` |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) і допустимість `SELECT *`/PK у `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Пошук правил сортування за обмеженнями у `CollationTable` та функції доступу `sqlite3_vtab_collation` із відкатом до `BINARY` |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` із `bHandle`) і стан диспетчеризації `sqlite3_vtab_in` у `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Перевірка обов'язкових слотів `VtabModuleMethodSet`, розпізнавання епонімних таблиць і перевірки узгодженості `iVersion` 1–4 |
| **`wal2_mode_api`** | `slot`, `engine` | Ролі двослотового `WalSlot` (`wal-0`/`wal-1`) та ротація з одним записувачем і контрольними точками в `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | Розміри заголовків WAL 32Б/24Б, сигнатури LE/BE, розміри сторінок — степені двійки, перевірки кадрів фіксації та звірка солей |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` і покроковий план `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Придатність `TermOp` до індексного пошуку (sargability), правила областей курсорів за бітовими масками й рівностей з'єднань у `WhereTerm`, а також статистика термів `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Арифметика `logest` із фіксованою комою (`from_int`/`mul`/`div`/`add`) та вибір `WhereLoop` за вартістю, кардинальністю й домінуванням |
| **`win32_vfs_paths`** | `kind`, `prefix` | Win32 `PathKind` (`drive_absolute`/`unc`/`device`/...) і рішення щодо префіксів `\\?\` / `\\?\UNC\` за `MAX_PATH` (`>260`) |
| **`window_partition_api`** | `boundary`, `runner` | Порівняння ключів партицій `BoundaryVerdict` (`first`/`continue`/`boundary`) та облік рядків/партицій у `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) та перевірки коректності обмежень і проштовхування у `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | `MatrixAffinity` за SQLite §3.1 (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), правила STRICT, пріоритет зведення й регістронезалежна `classify` |
| **`alter_table_api`** | `restriction` | Таксономія `Rejection` для `ALTER TABLE` (`classify_add_column`/`classify_drop_column`) щодо обмежень PK/UNIQUE/NOT NULL/FK і подань |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, перевірки зарезервованих імен `main`/`temp`, а також ліміти схем і регістронезалежний пошук в `AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Двостороннє перетворення кодів `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`), життєвий цикл слотів і відхилення підготовки в `AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | Межі 32-бітного v1 / 64-бітного v2 у `BindBlobSpec`, коди статусу `sqlite3_bind_blob` (`0`/`25`/`21`/`18`) і `bound_size` у `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` і пошук за кількістю/іменем/індексом у `ParamTable` із нумерацією від 1 |
| **`bind_text_v2`** | `spec`, `engine` | Валідація парної кількості байтів UTF-8/UTF-16 у `BindTextSpec`, прив'язка слотів і відхилення `sqlite3_bind_text` у `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | Валідація діапазонів v1/v2 у `ZeroBlobSpec`, усічення від'ємних розмірів v1 до порожнього blob та `ZeroBlobBindEngine`, обмежений `LimitBudget` |
| **`bitvec_api`** | `node`, `bitvec` | Пороги `NodeKind` (`leaf`/`hash`/`internal`) на 512 байтів / 4096 бітів, а також щільність і підвищення за 126 елементів у `Bitvec` |
| **`bitvec_test_api`** | `bitvec`, `harness` | Округлений до байтів `PagerBitmap` (`get`/`set`/`clear`/`reset`) і тестова обв'язка `TestOp` для підрахунку дублікатів, промахів і заповнення |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | Предикати `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) та перевірки переповнення й структурних інваріантів у `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | Прапорці `SQLITE_CHANGESETAPPLY_*` (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` і `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Дротові коди `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) і `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Споживання включного діапазону кадрів `FrameRange` із нумерацією від 1 та переходи станів, відставання й частка прогресу в `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`), а також проходи перевірки резервних байтів і `SQLITE_FCNTL_CKSM_FILE` у `CksmEngine` |
| **`client_data`** | `registry` | Іменовані слоти дескрипторів на з'єднання в `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` і `close` |
| **`collation_policy_api`** | `policy`, `compare` | Правила `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) і побайтове порівняння `compare` зі згортанням регістру ASCII та обрізанням кінцевих пробілів |
| **`column_origin`** | `info`, `engine` | Перевірки похідних виразів у `ColumnOriginInfo` і функції доступу `sqlite3_column_{database,table,origin,decltype}` у `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | Підрахунок байтів і кодових одиниць LE/BE в `U16ColumnView` та функції доступу `sqlite3_column_text16`/`sqlite3_column_bytes16` у `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | Скінченний автомат `CommitPhase`, а також двофазна фіксація (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), відкот і скидання в `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) і регістронезалежний пошук прапорців `SQLITE_*` |
| **`create_table_default_cols`** | `implicit`, `infer` | Правила неявних псевдонімів `rowid`/`_rowid_`/`oid`, а також виведення стовпців `CREATE TABLE ... AS SELECT` і розрізнення колізій суфіксом `_N` |
| **`cross_db_ref_api`** | `reference`, `resolver` | Перевірки кваліфікації й зарезервованих схем у `CrossDbTableRef` та розв'язання `main → temp → attached` у `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, заголовок/роздільник/лапки) і виведення `CREATE TABLE x(c0 TEXT, ...)` в `infer_schema` |
| **`cursor_hint_codes`** | `flag`, `hint` | Бітові прапорці `BTREE_*` (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) і коди підказок `CursorHint` (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Перевірки null/вказівників у `FileObjectHandle` та пошук `sqlite3_database_file_object` за схемами у `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | Метадані схем `main`/`temp`/приєднаних БД у `DbHandle` і функції доступу `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` |
| **`db_release_memory_api`** | `lookaside`, `engine` | Виділення й дренування фіксованих сегментів `Lookaside` та вивільнення пам'яті lookaside і кешу сторінок у `DbReleaseEngine` (`sqlite3_db_release_memory`) |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Перевірки сторінки 1 / NULL у `DbPageRow` і вердикти запису для режиму лише для читання, `writable_schema` сторінки 1 та активної транзакції у `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | Перевірки форми `CREATE` у `DeclarationText` і кеш прийняття/відхилення `sqlite3_declare_vtab` у `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | Довжини `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) і правила `DefaultForm` для літералів та виразів у `ADD COLUMN` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Момент перевірки `FkMode` (`IMMEDIATE`/відкладений) на операторі або під час фіксації та облік очікуваних/усунутих порушень для безпеки фіксації у `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Двостороннє перетворення `BindDestructorKind` (`SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom`) і лічильники викликів у `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) і розв'язання ідентифікатора з відкатом до застарілого рядка в `resolve` (із відхиленням у `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | Дедуплікація `KeepList`, `recommended_safe_keep` і розбиття на модулі для збереження та видалення у `DropPlan` (`build_plan`) |
| **`eqp_node_emitter`** | `node`, `render` | Безпечна щодо циклів глибина й запити дочірніх вузлів у `EqpNode`/`EqpTree`, а також рендеринг із відступами `\|--` у `render_line`/`render_all` |
| **`exec_row_callback`** | `row`, `verdict` | Перевірки арності й коректності в `ExecCallbackRow` і відображення ненульових повернень у `SQLITE_ABORT` (`4`) в `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`, `formatter` | Конструктори восьмистовпцевих рядків `ExplainOpcodeRow` (`p1`–`p5`, необов'язковий коментар) і форматування рядків оболонки з вертикальною рискою у `format_row` |
| **`expr_const_folding`** | `level`, `classify` | Чотирирівнева піврешітка перетину `ConstLevel` (`variable`..`compile_const`), обмеження детермінованих функцій і винесення за цикл по рядках |
| **`expr_decorrelation`** | `position`, `eligibility` | Форми напівз'єднання, антинапівз'єднання та скалярних підзапитів у `SubqueryPosition` і допустимість `classify` в `ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | Маркування `ExprKey` (`column`/`expression`) і класифікація звичайних, змішаних і суто виразових індексів в `ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | Таксономія 32 операторів `ExprOp`, 11 рівнів пріоритету SQLite (`1..11`) та асоціативність `left`/`right`/`non` |
| **`extended_codes`** | `state`, `engine` | Перемикач `ExtendedCodeState` і маскування до первинного 8-бітного коду або наскрізне передавання повного коду в `sqlite3_extended_result_codes`/`project_code` |

#### Прапорці VFS і однофайлові каталоги `a..c` {#vfs-flags-and-a-c-catalogues}

| Група | Охоплені каталоги | Поверхня |
| --- | --- | --- |
| **Прапорці VFS рівня L0** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, класи розмірів атомарного запису `SQLITE_IOCAP_*`, переходи `SQLITE_LOCK_*` за §7.4, 8-слотові `SQLITE_SHM_*` / округлення до 32 КіБ і бітові маски `SQLITE_SYNC_*` |
| **Агрегати, прив'язка параметрів і фільтри Блума** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | Слоти `sqlite3_aggregate_context`, хуки `xStep`/`xFinal`/`xValue`/`xInverse`, монотонний `AUTOINCREMENT`, валідація дескрипторів резервного копіювання, API кількості/індексу/імені/деструктора вказівників/очищення параметрів і евристики FPR фільтра Блума |
| **Балансування B-дерева, операції пошуку та затримки за зайнятості** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 інваріантів B-дерева, вибір стратегії `balance_quick`/`deeper`/`nonroot`, інверсії пошуку `EQ`/`GE`/`LE`/`GT`/`LT`, 12-кроковий розклад повторних спроб за зайнятості та фільтри віртуальної таблиці `carray()` |
| **Шлюзи та розміри PRAGMA** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | `application_id` у форматі BE за зміщенням 68, правило порожньої БД для `auto_vacuum`, шлюз планувальника `automatic_index`, `cache_size` у `-2000` КіБ / сторінках, згортання регістру ASCII у `LIKE`, `SQLITE_CORRUPT` у `cell_size_check` і доступність `compile_options` |
| **Вирази SQL, стовпці та конфлікти** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | Тризначна логіка `BETWEEN`/`CHECK` (`275`), форми `CASE`, `char`/`unicode`/`hex`/`unhex`, зведення кількості/decltype/походження/типу стовпців, `UNION`/`INTERSECT`/`EXCEPT`, пропуск NULL у `concat_ws` і дії `ON CONFLICT` |

#### Однофайлові каталоги `d..j` {#d-j-single-file-catalogues}

| Група | Охоплені каталоги | Поверхня |
| --- | --- | --- |
| **Інтроспекція з'єднання, помилки та вивільнення пам'яті** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | Фази `sqlite3_data_count`, скидання брудних сторінок `cacheflush`, імена файлів схем і причини режиму лише для читання, вивільнення пам'яті на з'єднання, захисти запису `dbpage`, 13 кодів `SQLITE_DBSTATUS_*`, байтові зміщення помилок і таблиці `errstr`, а також часи життя `sql`/`expanded_sql`/`normalized_sql` |
| **Шлюзи PRAGMA, режими журналу та інкрементальний vacuum** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | Виявлення змін `data_version`, контроль фіксації `foreign_keys` / `defer_foreign_keys`, фрагментація `freelist_count` і поради щодо vacuum, запобіжники кроків `incremental_vacuum(N)`, шість профілів `journal_mode`, планування переходів з ексклюзивним блокуванням та усічення `journal_size_limit` |
| **DDL/DML, зовнішні ключі, подання та дієслова конфліктів** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | Парсер оголошених типів `(N, M)` із насиченням за >19 цифр, множини збереження `sqlite3_drop_modules`, перевірки `DROP VIEW [IF EXISTS]`, 7-фазний порядок запису тригерів/зовнішніх ключів, рядки `PRAGMA foreign_key_check` і дієслова конфліктів `INSERT OR` (`1..5`) |
| **Вирази, підказки планувальника, літерали та хешування ідентифікаторів** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Одиниці та модифікатори дати/часу, спорідненість виразів за §4.2 і пріоритет `COLLATE`, стратегії матеріалізації підзапитів `IN`, класифікація літералів REAL і INTEGER, регістронезалежна `HashTable`, підказки `INDEXED BY`/`NOT INDEXED` і бітові маски підказок сканування |
| **Функції SQL, агрегати JSON, FTS5 і віртуальні таблиці** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | Специфікатори `printf`/`format` `%q`/`%Q`, 13 допоміжних зворотних викликів FTS5 і рендеринг збігів `offsets()`, типові значення й напрямки `generate_series`, зведення `LIKE`/`GLOB` до префіксних діапазонів, тризначна `iif()` та акумулятори `json_group_array`/`json_group_object` із підтипом `'J'` |

#### Однофайлові каталоги `j..r` {#j-r-single-file-catalogues}

| Група | Охоплені каталоги | Поверхня |
| --- | --- | --- |
| **JSON1, ключові слова, оператори SQL і допоміжні засоби NULL/чисел** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | Правила JSON merge-patch за RFC 7396, 8-стовпцевий обхідник `json_each`/`json_tree`, 147 ключових слів SQLite, валідація `LIKE ESCAPE`, запобіжники переповнення `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, зведення спорідненості NUMERIC та розбір десяткових/`0x`/`0b`/експоненційних літералів |
| **Зіставлення, впорядкування, байтові довжини та вбудовані функції ГПВЧ** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | Згортання регістру ASCII `NOCASE` і розмежування політик ICU, серіалізовані ширини `octet_length()` (включно з `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` і межі індексів стовпців, потік автозасіву/повторного засіву `sqlite3_randomness` та обмеження діапазону `random()`/`randomblob(n)` |
| **Шлюзи PRAGMA, перемикачі та політики довговічності** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | Перезаписи перейменувань `legacy_alter_table`, формат схеми `1..4`, WAL без SHM і ліниві перемикання `locking_mode`, `analysis_limit`, відкладені перемикання `foreign_keys`, бітові маски `optimize`, шлюзи `query_only` із `SQLITE_READONLY` (`8`), рівні `synchronous` `OFF`..`EXTRA` та правила WAL для `read_uncommitted` |
| **Пам'ять, кеш сторінок, mmap, регулювання резервного копіювання та відкладений запис** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Розділені малий/великий пули lookaside, округлення до розміру сторінки та верхні межі `mmap_size`, регулювання темпу/ETA для `sqlite3_backup_step`, розрахунок розміру `cache_size` у `-2000` КіБ, перевірки степеня двійки для `page_count` (`512..65536`) і бюджети асинхронного відкладеного запису за алгоритмом кошика токенів |
| **Прапорці відкриття/підготовки, м'ютекси, тіки прогресу та режими лише для читання** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 класів `SQLITE_MUTEX_*`, 11 прапорців `SQLITE_OPEN_*` і перевірки конфліктів, обхідник хвоста багатооператорного SQL із коментарями та пробілами, прапорці закріплення `SQLITE_PREPARE_*`, тіки `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 розширених кодів `SQLITE_READONLY_*` і розв'язання резервного режиму `-shm` лише для читання |

#### Однофайлові каталоги `r..z` {#r-z-single-file-catalogues}

| Група | Охоплені каталоги | Поверхня |
| --- | --- | --- |
| **Тригери, PRAGMA, довговічність і налаштування temp/WAL** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Шлюзи глибини рекурсивних тригерів і `SQLITE_TOOBIG` (`18`), інвалідація `u32` schema-cookie, режими `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), ризики `synchronous` у WAL/журналі відкату, розв'язання `temp_store`, міграції `user_version` за зміщенням 60, плани усічення `VACUUM` та `wal_autocheckpoint` на 1000 кадрів |
| **Життєвий цикл операторів, scanstatus, телеметрія та стан транзакцій** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 опкодів `SQLITE_SCANSTAT_*` і 9 опкодів `SQLITE_STMTSTATUS_*`, перевірки `stmt_busy`/`expired`/`isexplain`/`readonly`, класи errno POSIX/Windows, 64-бітні лічильники змін із 32-бітним насиченням, маски `SQLITE_TRACE_*`, підвищення `txn_state` за кількома схемами та області видимості `update_hook` |
| **Планувальник, статистика, підзапити, сортувальники та підпрограми VDBE** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | Знімки до/після `RETURNING`, зворотні сканування `ASC`/`DESC`, проходи скидання на диск і K-шляхового злиття сортувальника, рядки та blob-вибірки `sqlite_stat1`/`sqlite_stat4`, баланс призупинення/відновлення корутин, стратегії спрощення/матеріалізації/корутин, блокувальники усічення `DELETE`, спрощення `UNION ALL` і стеки підпрограм VDBE |
| **Значення, кодування, будівники, функції SQL і параметри URI** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | Хук `regexp(pat, subj)`, підтипи `'J'`/`'B'` і `SUBTYPE_NOCHANGE`, типи серіалізації записів `0..13+`, будівник `sqlite3_str` UTF-8/`TOOBIG`, `string_agg`, суворий розбір `Int64` і параметрів URI, `unixepoch()`, валідація UTF-8 за RFC 3629, теги аудиту `frombind` і типізоване зіставлення `value_pointer` |
| **Конфігурація C-API, авторизація, знімки, годинник/ГПВЧ VFS і zeroblob** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 коди дій авторизатора, застарілі обгортки спільного кешу й м'якого ліміту купи, порівняння солей знімків WAL, 20 перемикачів `SQLITE_DBCONFIG_*` (`1000..1019`), форматування версії `3045002`, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep` та області матеріалізації `zeroblob` |
| **Протоколи віртуальних таблиць, опкоди керування файлами й бар'єри SHM** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 операцій `SQLITE_INDEX_CONSTRAINT_*`, режими `DISTINCT` `0..3`, потокові `vtab_in_first`/`_next`, рішення пропуску `vtab_nochange`, перевантаження `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, класифікація `xUpdate`, 40 опкодів `SQLITE_FCNTL_*` і бар'єрне огородження `MoSeqCst` для `xShmBarrier` |

## Спостережуваність {#observability}

`core.database.sqlite.native.observability` надає автономні примітиви телеметрії в чотирьох модулях: `metric` (`MetricObsCounter`, `MetricObsGauge` та гістограма з кошиками затримок `MetricObsHistogram` із кумулятивними лічильниками й оцінками квантилів), `registry` (`MetricRegistry` і `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` та `SqliteOtlpExporter` через `otlp_export`) і `span` (`TraceCtx`, `TracingSpan` та `BufferingSink`). Автоматичне випромінювання діапазонів трасування `core.tracing` та лічильники `core.metrics` на рівнях L0–L7 ще не підключені до шляхів виконання рушія.

## Інвентар каталогів {#catalogue-inventory}

Окрім восьми шарів виконання, loom включає широкий набір *каталожних* модулів —
чисті дані та визначення предикатів для поверхні SQLite. Кожен каталог
кодує одну загальновідому можливість (pragma, точку входу C-API, вбудовану функцію
SQL або сімейство опкодів) у вигляді типізованих сум, класифікаторів і
чистих допоміжних функцій, щоб шари планувальника, VDBE та API могли
посилатися на них безпосередньо, а набори тестів відповідності могли закріпити
конкретні коди й типові значення.

Каталоги згруповані за темами:

| Тема | Представницькі модулі |
|-------|------------------------|
| **Поверхня C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **Оператори SQL і вбудовані функції** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Інтерфейси віртуальних таблиць** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Примітиви планувальника та VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Нутрощі пейджера, WAL і B-дерева** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Сесія, changeset і RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **Розширення JSON1, FTS5 і R-дерева** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Кодування, значення та зіставлення** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **Поверхня DDL і DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Діагностика та інтроспекція** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Додаткові каталоги API та середовища виконання** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

Будівник рядків SQLite рахує байти. Якщо додавання перевищить його ліміт,
будівник зберігає попередній вміст і повідомляє `SQLITE_TOOBIG`. Подальші
додавання зберігають цю помилку до виклику `reset`. Це стосується як
додавання тексту, так і повторюваних окремих байтів.

Використовуйте `finish_bytes`, щоб забрати у власність список байтів,
включно з вбудованими символами NUL або недійсним UTF-8. Використовуйте
`finish`, щоб прочитати текстовий результат. Він перевіряє накопичені
байти та повертає `FErr(SQLITE_MISMATCH)` у разі недійсного UTF-8.

## Пошаровий перелік файлів {#layer-by-layer-file-inventory}

| Шар | Основне |
|-------|-----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Пейджер**   | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Записи**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Сесія**     | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Угоди про іменування {#naming-conventions}

Автори каталогів дотримуються невеликої, але суворої дисципліни
іменування, що зберігає граф імпортів чистим і запобігає випадковому
затіненню типів стандартної бібліотеки:

1. **Зарезервовані імена — ніколи не використовуйте повторно як каталожний тип.**
   `Result`, `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, а також
   конструктори варіантів `Ok`, `Err`, `Some`, `None`. Оголошення
   `public type Result is | RNull | RText` усередині каталогу тихо
   затінює `core.Result<T, E>` для будь-якого суміжного модуля, що
   імпортує обидва, і повідомлення про помилку нижче за потоком має
   вигляд `"Unknown variant constructor 'Ok'. Available variants: [RNull, RText]"` —
   його легко пропустити. Використовуйте назви з префіксом проєкту,
   такі як `JournalSizeResult`, `OctetLengthResult`, `CacheflushResult`.
2. **Імена модулів — в однині, у snake_case, ≤ 24 символів.** Надавайте
   перевагу `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`), коли модуль відображає поверхню
   C-API, або `<feature>_<piece>` (`json_group_array_fn`,
   `wal_frame_layout`), коли він відображає конкретну можливість.
3. **Варіанти — із префіксом домену.** Перелік `Mode`, який може
   співіснувати з іншим `Mode` із суміжного модуля, отримує варіанти з
   префіксами: `LmNormal` / `LmExclusive` для `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` для `journal_mode_pragma_api.JournalMode`.
4. **Ім'я підмодуля `mod_`**, коли природне ім'я (`mod`, `module`,
   `iter`, `next`) конфліктує з ключовим словом Verum або протоколом
   стандартної бібліотеки — див. `concat_ws_fn.fn_`, `format_fn.spec_`.

Автоматична перевірка CI обходить дерево каталогів під час кожного
запуску CI та завершується помилкою, якщо перевизначено будь-яке
зарезервоване ім'я.

## Збирання та покриття {#build-coverage}

| Поверхня | Покриття |
|---------|----------|
| Каталоги / типізована поверхня | Типізовані каталожні модулі в усіх 8 шарах рушія охоплені перевірками `@test: typecheck-pass` |
| Тести відповідності часу виконання | Димові перевірки часу виконання, що охоплюють `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr` та `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Диференційний корпус проти C-SQLite | Крос-реалізаційні SQL-фікстури (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`), порівнювані з еталонним C-SQLite |
| Бенчмарки продуктивності | Макронабір бенчмарків запитів до бази даних |
| Верифікація | `@verify` доводить інваріанти балансу B-дерева та заголовків WAL |

## Гігієна збирання {#build-hygiene}

Два запобіжники CI забезпечують найважливіші несучі інваріанти:

1. **Гігієна іменування.** Запобіжник CI обходить
   `core/database/sqlite/native/` і завершується помилкою, коли будь-який
   каталог визначає `public type X is …` для будь-якого імені з множини
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}` — усі вони живуть у стандартній бібліотеці й тихо
   затінюються в разі перевизначення.

2. **Детермінізм кодогенерації VBC.** Запобіжник CI запускає два
   дочірні процеси `vtest` на фіксованій фікстурі та перевіряє побайтово
   ідентичні сигнатури `(код завершення, stderr)`. Двопроцесна схема є
   навмисною — кожен дочірній процес отримує свіже початкове значення
   хеш-таблиці, тому будь-яка щойно внесена невідсортована ітерація в
   конвеєрі кодогенерації одразу спрацьовує на цьому тесті.

## Відомі обмеження {#known-limitations}

* **Багатосторінковий цикл туди-й-назад пейджера** — `memdb_pager_roundtrip.vr`
  оголошено як `@test: typecheck-pass`, а не `run-*`: багатосторінковий
  цикл туди-й-назад не завершується в зафіксованому контрольному запуску.
  Перевірка типів тривала менше секунди, але виконання не видало жодного
  виводу протягом трьох хвилин, включно з першим `print` у `main`.
  Причина залишається неідентифікованою; це не вказує на вузьке місце
  пейджера чи зростання колекцій.

  Окремий контрольний тест `List<Byte>.push` на 512 000 елементів
  завершився за лічені секунди. Відтворити порівняння можна за допомогою:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Це зафіксовані контрольні вимірювання, а не гарантія продуктивності.
  Односторінковий контрольний тест `page_roundtrip.vr` завершився
  успішно; він не підтверджує багатосторінкове покриття.

* **`PosixVfs`** — повторно експортує `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}`, що базується на `core.sys.common` та платформних прив'язках системних викликів/`libSystem` (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` зберігає позначені шляхом області в локальній пам'яті процесу; спільний доступ до індексу WAL між незалежними процесами через файловий `mmap` ОС недоступний.

* **Паритетність формату файлів із C-SQLite** — діагностичний тестовий
  стенд відкриває файли SQLite 3.x через шлях VFS, тоді як повна наскрізна
  сумісність `parse_header → schema_walker → SELECT` для довільних зовнішніх
  файлів SQLite є частковою.

* **Приведення параметра `&[T]` в інтерпретаторі VBC** — під час написання
  низькорівневих мостів системних викликів для Рівня 0 надавайте перевагу
  `&Byte` + явним вказівникам довжини замість глибоко вкладених приведень
  зрізів `&[Byte]`, якщо виникають обмеження рекурсії.

* **Крос-модульні методи impl-блоків у стандартній бібліотеці.**
  Функція `compile_module_items_lenient` кодогенерації VBC (байткод
  Verum) може тихо відкидати методи impl-блоків, тіла яких посилаються
  на крос-модульні функції, відсутні в області видимості в точці
  виклику. Відкинуті методи виявляються під час завантаження модуля як
  попередження такого вигляду:

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Обхідний шлях: додайте відсутній модуль до списку `mount` споживача
  (наприклад, `mount core.database.sqlite.native.l5_sql.{parse_one}`
  поряд із `mount core.database.sqlite.native.l7_api.*`).

## Див. також {#see-also}

- [`Loom — поглиблений огляд рушія SQLite`](./database-sqlite-architecture) —
  пошаровий розбір восьмишарового стека від L0 (VFS) до L7 (публічний API),
  фактичні контракти, які несе кожна верхня межа, і каталожна поверхня,
  що сусідить із рушієм.
- [`core.database.postgres`](./database-postgres) — драйвер PostgreSQL v3
  повністю на Verum: SCRAM-SHA-256, розширений протокол, афінний
  `PgTransaction`, скасування запитів, LISTEN/NOTIFY, потокове
  передавання COPY.
- [`core.database.mysql`](./database-mysql) — драйвер бінарного протоколу
  MySQL 8.0 повністю на Verum: `caching_sha2_password`, підготовлені
  інструкції `COM_STMT_PREPARE`, афінний `MysqlTransaction`.
- [`stdlib/encoding`](/uk/docs/stdlib/encoding) — де живе кодек varint.
- [`stdlib/runtime`](/uk/docs/stdlib/runtime) — примітиви дерева нагляду,
  які використовує актор пейджера.
- [`stdlib/mem`](/uk/docs/stdlib/mem) — арена CBGR, на якій базується
  кеш сторінок.
