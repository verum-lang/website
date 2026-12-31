---
sidebar_position: 41
title: "core.database — фреймворк баз данных Spindle и встроенный движок SQLite («loom»)"
description: "Spindle — унифицированный мультибэкендный фреймворк баз данных Verum (SQLite, PostgreSQL, MySQL) с вендоронезависимыми протоколами, аффинными транзакциями, пулингом и встроенным движком SQLite на чистом Verum («loom»)."
status: partial
status_detail: "Кольцо 5 (domain). Общие наборы arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff и types, плюс sqlite/{error, pool, typed_database}, наборы слоёв L0–L7 нативного движка SQLite (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) и подсистем (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api), а также наборы протокола, аутентификации, кодеков, пула, typed_database, row, notify, сеансов, асинхронных соединений/COPY/typed-database и логической репликации MySQL и PostgreSQL покрыты тестами интерпретатора в core-tests/database; живые мультибэкендные сетевые пути и паритет нативного AOT остаются частичными."
locale: "ru"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/ru/docs/stdlib/database"
---

# `core.database` — фреймворк баз данных Spindle {#core-database-spindle-database-framework}

**Кольцо 5 (`domain`) — унифицированный мультибэкендный фреймворк баз данных и встроенный движок SQLite**

`core.database` — это **Spindle**, унифицированный мультибэкендный фреймворк баз данных
Verum. Он объединяет вендоронезависимые протоколы и три бэкенда баз данных на чистом
Verum в одном пространстве имён:

| Модуль | Назначение | Отдельное руководство |
|---|---|---|
| `core.database.common` | Вендоронезависимые протоколы (`Adapter`, `Connection`, аффинная `Transaction`, `Pool` с ассоциированным `type Mode`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — монтируются из подмодулей `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Рассмотрено ниже |
| `core.database.sqlite` | Встроенный движок SQLite 3.x на чистом Verum (кодовое имя **loom**, в `core.database.sqlite.native`) | [Loom — подробный разбор движка SQLite](./database-sqlite-architecture) |
| `core.database.postgres` | Драйвер протокола PostgreSQL v3 на чистом Verum (без `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Драйвер бинарного протокола MySQL 8 на чистом Verum (без `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

На этой странице описаны как кросс-бэкендные абстракции **Spindle**
(пулы соединений, дескрипторы полномочий, повторные попытки, миграции и межуровневый
паритет между СУБД), так и API встроенного движка **loom** (`core.database.sqlite.native`).

## Выбор бэкенда {#choosing-a-backend}

| Бэкенд | Путь импорта | Модель развёртывания | Тип ошибки |
|---|---|---|---|
| **SQLite («loom»)** | `core.database.sqlite` | Встроенный внутрипроцессный движок на чистом Verum (без C / `libsqlite3`) | `SqliteApiDbError` (преобразуется в `DbError` на границе Spindle) |
| **PostgreSQL** | `core.database.postgres` | Сетевой протокол PostgreSQL v3 (`PgAdapter` / `PgPool`, без `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Сетевой бинарный протокол MySQL 8 (без `libmysqlclient`) | `DbError` |
| **Бэкенд-независимый код** | `core.database.common.*` | Обобщённый код поверх протоколов `Adapter` / `Connection` / `Pool` | `DbError` |

## Быстрый старт {#quick-start}

Откройте встроенную базу данных SQLite («loom») в памяти с правами DDL, создайте таблицу, вставьте строку и прочитайте её обратно:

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

## Встроенный движок SQLite («loom») {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — кодовое имя **loom** — это повторная реализация
SQLite 3.x на чистом Verum в составе Spindle. Она не содержит ни строчки кода на C;
каждый слой от виртуальной файловой системы до интерпретатора VDBE написан на Verum
и использует распределитель арен, асинхронную среду выполнения и дерево супервизии
стандартной библиотеки для оркестрации.

loom создан потому, что реализация SQLite на C предполагает POSIX-ориентированный
однопроцессный мир; встраивание же движка внутрь среды выполнения Verum даёт нам:

- **Структурированную конкурентность.** Пейджер представляет собой актор под управлением
  дерева супервизии стандартной библиотеки; задачи контрольных точек, записи в WAL
  и курсоры работают в рамках того же механизма времени жизни, что и любая другая
  подсистема Verum.
- **Кэш страниц на базе арен.** Страницы размещаются в арене CBGR (ссылки с поколениями
  и полномочиями) с тегами эпох поколений, поэтому потерянный курсор после перезапуска
  пейджера завершается с безопасной ошибкой вместо чтения устаревших байтов.
- **Машинно-проверяемые инварианты.** Баланс B-дерева, контрольные суммы заголовка WAL
  и согласованность слотов страниц снабжены контрактами `@verify`, которые слой SMT
  доказывает на этапе сборки.
- **Тестируемость.** `MockVfs` с инъекцией сбоев реализует тот же протокол
  `VfsProtocol`, что и промышленный `PosixVfs`, благодаря чему детерминированное
  симуляционное тестирование (DST) в сравнении с настоящим SQLite является
  полноправным режимом тестирования.

## Архитектура {#architecture}

Кодовая база выстроена сверху вниз из восьми слоёв (от L0 — VFS
до L7 — публичного API) по одному правилу: каждый слой зависит только от
нижележащих слоёв. В подробном обзоре
[`Loom — подробный разбор движка SQLite`](./database-sqlite-architecture)
каждый слой рассмотрен отдельно; диаграмма ниже даёт общую картину.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Сессия: SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL: лексер, парсер, резолвер, планировщик, кодогенерация"]
    L4["L4 VDBE: регистровая SSA байткод-ВМ"]
    L3["L3 B-tree: курсоры, разметка страниц, балансировка"]
    L2["L2 Записи: varint, аффинность типов, порядок сортировки (collation)"]
    L1["L1 Пейджер: актор, кэш страниц, WAL + журнал отката"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Ортогональные аспекты:

| Аспект | Зона ответственности |
|--------|----------------------|
| **S** — Супервизия | Дерево супервизии над пейджером и обработчиком контрольных точек; распространение сбоев через `core.runtime.supervisor` |
| **O** — Наблюдаемость | Интервалы (spans) `core.tracing` вокруг каждого слоя; счётчики и гистограммы `core.metrics` |
| **V** — Верификация | Типы-уточнения `@verify` и доказываемые через SMT инварианты B-дерева и WAL |
| **T** — Тестирование | Детерминированное симуляционное тестирование (DST), фаззинг и дифференциальные проверки против C-SQLite |

## Повторное использование стандартной библиотеки {#stdlib-reuse}

loom принципиально *не* является изолированной «вещью в себе». Он использует:

| Примитив stdlib | Где применяется |
|-----------------|-----------------|
| `core.encoding.varint` | Кодирование varint в формате SQLite (заголовки записей, rowid) |
| `core.collections.list`, `core.collections.map` | Владеющие буферы страниц, хранилище строк и поиск по номеру страницы в кэше пейджера |
| `core.sys.common` + платформенные `core.sys.{linux, darwin, windows}` | Платформенный файловый ввод-вывод, рекомендательные блокировки и `fsync` / `fdatasync` внутри `l0_vfs` |
| `core.database.sqlite.native.observability` | Встроенный `MetricRegistry` и экспортёр JSON-lines |

## Открытие базы данных {#opening-a-database}

`Database.from_connection(connection)` принимает во владение открытое соединение `SqliteNativeConnection`, сохраняя его режим доступа и любую активную транзакцию.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Три уровня полномочий — только чтение / чтение и запись / администратор (DDL).
    // Для DDL (`CREATE TABLE`) требуется `open_admin()` (`ConnectionMode.CmAdmin`).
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

### Уровни полномочий {#capability-levels}

| Режим | Может SELECT | Может INSERT / UPDATE / DELETE | Может CREATE / DROP / ALTER |
|-------|--------------|--------------------------------|-----------------------------|
| `ConnectionMode.CmRead` | Да | — | — |
| `ConnectionMode.CmWrite` | Да | Да | — |
| `ConnectionMode.CmAdmin` | Да | Да | Да |

Попытка выполнить операцию DDL (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)
без `CmAdmin` завершается до выполнения VDBE ошибкой
`SqliteApiDbError.DbAuthDenied`; попытки записи в соединениях `CmRead`
отклоняются при обратной записи (`publish_rows`) ошибкой `SqliteApiDbError.DbReadonly`
до фиксации какой-либо мутации строк.

## L7 — публичный API {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Аффинный дескриптор транзакции — см. раздел Transaction ниже.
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

    public fn close(self);                                        // аффинное поглощение
}
```

### Аффинная `Transaction` {#affine-transaction}

`SqliteTransaction` объявлен с модификатором `affine`: он допускает **не более одного
поглощающего использования**. Это объявление не требует обязательного поглощения
до выхода из области видимости. Более строгое локальное обязательство поглощения
выражается через `linear` или `@must_consume`; данные дескрипторы транзакций не
обладают ни тем, ни другим. См. [линейность](/ru/docs/language/linearity).

Вызывающая сторона обязана явно завершить открытую вручную транзакцию вызовом
`commit_tx` или `rollback_tx` и обработать возвращённую ошибку. Это требование
использования API, а не гарантия, выводимая из `affine`. Ранний возврат,
паника или отмена могут обойти завершающий вызов. Автоматический откат и
освобождение ресурсов на этих путях не гарантированы для обоих бэкендов
выполнения. Поглощение токена также не доказывает успешности операции в базе
данных: завершающий вызов может вернуть ошибку уже после принятия владения.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // снимок глубины транзакции для проверки корректности
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Глубоко эшелонированная защита: `commit_tx` проверяет глубину транзакции
соединения (управляемую каждым серверным эквивалентом `ReadyForQuery`) и
отказывается выполняться, если осталась незакрытая точка сохранения (savepoint),
выдавая `DbMisuse(...)` вместо повреждения состояния транзакции.

### Ограниченные по области транзакции {#scoped-transactions}

`Database.with_transaction(work)` принимает во владение открытое соединение и возвращает его вместе с результатом. Она открывает отложенную (deferred) транзакцию. `with_transaction_immediate(work)` открывает немедленную (immediate) транзакцию. Если транзакция уже открыта, вызывающий код получает обратно то же соединение и ошибку `DbMisuse`. Ранее открытая транзакция остаётся активной.

Реализуйте протокол `SqliteTransactionWork`, объявите его ассоциированный тип `Output` и реализуйте `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. Результат может содержать владеемые данные или переданную вызывающим кодом ссылку, живущую дольше транзакции.

Внутри `run` вызов `session.execute(&sql)` выполняет SQL на исходном соединении. `session.query_all(&sql)` читает владеемые строки, а `session.inspect(observer)` предоставляет базу данных синхронному наблюдателю, возвращающему `Result<(), SqliteApiDbError>`. Охватывающая операция полностью владеет управлением транзакцией. Выполнение `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` или `RELEASE` через `session.execute` возвращает `DbMisuse`.

Сессия транзакции закрывается до возврата соединения. Использование сохранённой сессии впоследствии возвращает `DbMisuse`. Результат `Ok` фиксирует изменённые строки. Ошибка фиксации (commit) возвращается вызывающему коду. Результат `Err` откатывает изменения строк и сохраняет ошибку самой операции. Изменения схемы, такие как `CREATE TABLE`, переживают откат в каталоге в памяти нативного соединения.

Этот обработчик создаёт таблицу и записывает платёж. Вызывающий код использует возвращённое соединение для чтения зафиксированной суммы `41`.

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

### Онлайн-резервное копирование {#online-backup}

`backup_to_path_in_one_go` копирует зафиксированные страницы SQLite, закрывает
приёмник и повторно открывает готовый файл. Функция возвращает открытый `Database`
либо ошибку копирования, финализации, закрытия или повторного открытия.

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

Для пошагового копирования с ограниченными порциями `backup_init_to_path(&source, path)`
открывает файл назначения. `backup_init_into(&source, destination)` принимает существующую
базу данных, открытую для записи. Возвращаемая аффинная `BackupSession` владеет этим
приёмником. Передавайте одно и то же исходное соединение в каждый вызов `backup_step`.
Используйте `from_n_pages(n)`, чтобы запросить пакет. Ноль не запрашивает никакой работы,
а отрицательное значение запрашивает все оставшиеся страницы. `session.page_count()` и
`session.remaining()` сообщают прогресс в страницах.

Успешный завершающий шаг записывает подготовленные страницы, изменяет размер приёмника
под объём источника, проверяет физический размер и применяет настроенную политику
синхронизации приёмника. После этих операций он возвращает `BoDone`. Сбой ввода-вывода
возвращает `BoFailed`. И `backup_finish`, и `backup_abandon` передают владение приёмником
вызывающему коду. Прерванная сессия может содержать частичные страницы. Её файл
остаётся под эксклюзивной блокировкой до закрытия возвращённого приёмника.
`Database.close()` сбрасывает ожидающие страницы и освобождает базовый дескриптор.
Этот метод возвращает единичный тип (`()`). Ошибка ввода-вывода при финализации может
оставить приёмник записанным частично.

Вспомогательные функции открытия файлов используют страницы размером 4096 байт. Источник
должен использовать журнал отката (rollback journal), а размер страницы в его заголовке
должен совпадать с настройкой пейджера. Используйте тот же путь к файлу, который SQLite
использует для каждой базы данных и её журналов. Во время пакета на источнике удерживается
разделяемая блокировка SQLite. Изменение числа страниц или счётчика изменений в заголовке
SQLite между пакетами перезапускает копирование, включая фиксацию транзакции, сохраняющую
размер файла прежним. На приёмнике удерживается эксклюзивная блокировка SQLite от
инициализации до финальной синхронизации. Конфликтующая блокировка, активная транзакция
в источнике или «грязный» пейджер возвращают `DbBusy` при инициализации.

Операция отвергает источник или приёмник с соседним файлом `-journal` или `-wal`,
включая журналы, оставшиеся после сбоя. Перед копированием завершите восстановление средствами
SQLite. Источник с WAL и изменения SQL, хранящиеся в каталоге или хранилище строк в памяти
соединения, также возвращают `DbUnsupported`. Копирование, при котором источник и приёмник
указывают на один и тот же файл, возвращает `DbMisuse`.

### Хуки уровня соединения {#connection-level-hooks}

Восемь поверхностей наблюдения (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) подключаются
через свободные функции в `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`, `set_authorizer`,
`set_busy_handler`, `set_progress_handler`, `set_trace_hook`). Побеждает последний подписчик.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` срабатывает *до* того, как соединение завершит COMMIT;
`CdAbort(msg)` превращает его в принудительный ROLLBACK. Update-хук
вызывается из опкодов Insert / Update / Delete виртуальной машины VDBE уровня L4 —
журнал мутаций захватывается для каждого запуска программы и воспроизводится
мостом обратной записи L6, чтобы подписчики получали кортежи
`(op, schema, table, rowid)` для каждого зафиксированного изменения строки.

### Типизированный интерфейс PRAGMA {#typed-pragma-surface}

Прямой вызов `db.execute("PRAGMA cache_size = 1000")` работает, но лишает
типобезопасности — имена с опечаткой (`cach_size`) в SQLite на C тихо ничего не делают.
Типизированный интерфейс использует перечисление `PragmaKind`, поэтому опечатки
становятся *ошибками компиляции*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Обобщённый интерфейс (`pragma_get` / `pragma_set`) возвращает и принимает
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
для вызывающего кода, которому нужно хранить значение абстрактно (драйвер CLI,
REPL, воспроизведение журнала аудита).

`pragmas.dispatch.execute` также принимает `PragmaConfig` в памяти.
Функция разрешает имена без учёта регистра и принимает либо присвоенное
значение в регистре, либо аргумент в скобках. Чтение `pragma_list` возвращает
имена из того же каталога, который используется для поиска. Недопустимые значения
возвращают `PrError` и сохраняют предыдущую настройку. Например, `page_size`
принимает степени двойки от 512 до 65536. Операции, требующие данных страниц или
схемы, включая `integrity_check`, на этой точке входа возвращают `PrError`.

### Инкрементальный ввод-вывод BLOB {#incremental-blob-i-o}

Откройте дескриптор для ячейки BLOB или TEXT в таблице с rowid. Операции чтения копируют запрошенный диапазон байтов. Операции записи сохраняют тип хранения и исходную длину в байтах. Запись в TEXT, приводящая к недопустимой последовательности UTF-8, возвращает `DbDataTypeMismatch` и оставляет ячейку нетронутой.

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

`blob_bytes` возвращает размер, зафиксированный при открытии. Даже пустая операция всё равно проверяет дескриптор, смещение и разрешение на запись. Неудачный вызов `blob_reopen` делает дескриптор недействительным. Нативное хранилище строк идентифицирует строки по позиции, поэтому закрывайте дескрипторы перед удалением или переупорядочением строк в таблице.

### Кэширование идентификаторов скомпилированных инструкций {#caching-compiled-statement-ids}

Модуль `core.database.sqlite.native.stmt_cache.cache` предоставляет
`StatementCache<P>` для вызывающего кода, назначающего целочисленные идентификаторы
скомпилированным инструкциям. Создайте его с помощью `cache_new(capacity, lru())`,
`lfu()` или `fifo()` из соседнего модуля `policy`. Кэш владеет переданной политикой.
Чтобы выбрать политику во время выполнения, передайте `borrow_policy(policy)` с живой
ссылкой `&dyn EvictionPolicy`.

`insert` и `lookup` принимают текст SQL и монотонную временную метку в наносекундах.
Попадание обновляет временную метку записи и счётчик повторного использования.
Вставка эквивалентного ключа заменяет идентификатор его программы и фиксирует
повторное использование. LRU вытесняет запись с самой старой меткой времени. LFU
вытесняет наименее используемую запись, разрешая равенства по метке времени. FIFO
выбирает по порядку вставки. Пользовательская политика может опрашивать у каждого
кандидата методы `evictable()`, `use_count()` и `last_used_ns()`. Заполненный кэш
возвращает `CeNoSpace`, если политика отказывается вытеснять либо выбирает
закреплённую или выходящую за пределы диапазона запись.

`pin` защищает запись от вытеснений и вызова `clear_unpinned()`.
`stats_snapshot()` сообщает число попаданий, промахов, вытеснений, закреплённых
записей и ёмкость. `CacheKey.positional_parameter_count()` и
`named_parameter_count()` возвращают число позиционных заполнителей (placeholders) и
количество различных именованных параметров.

### Чтение списков позиций FTS5 {#reading-fts5-postings}

Модуль `core.database.sqlite.native.fts5.index` принимает вхождения через
`InvertedIndex.add_posting(term, posting(rowid, column, position))`. `flush()`
перемещает текущий словарь термов в сегмент L0. Последующий вызов `lookup(&term)`
объединяет совпадающие вхождения из каждого сегмента и буфера в памяти в порядке
возрастания ID строки, столбца и позиции токена. `PostingList.get(index)` возвращает
опциональное вхождение с этими тремя координатами. `term_frequency()` подсчитывает
общее число вхождений, а `unique_rowids()` подсчитывает число различных знаковых
ID строк.

Соседние модули дополняют конвейер FTS5 в памяти: `fts5.tokenizer`
предоставляет токенизаторы `simple`, `unicode61`, `porter` и `trigram`;
`fts5.query.{ast, parser, executor, ranker}` разбирает булевы (`AND`/`OR`/`NOT`),
фразовые (в кавычках) и `NEAR`-запросы, выполняет их по `InvertedIndex` и
ранжирует совпадающие строки с помощью BM25 (`bm25_default()` использует
`k1 = 1.2`, `b = 0.75`); `fts5.merger` вычисляет решения об уплотнении LSM по
уровням `L0`–`L3`; а `fts5.helpers` предоставляет форматирование текста
`highlight` и `snippet`.

### Фасад адаптера Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` адаптирует явные дескрипторы транзакций, онлайн-резервное копирование (`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`), хуки и PRAGMA к `core.database.common.error.DbError`. Используйте `begin_tx`, `commit_tx` и `rollback_tx` на адаптере, а для работы с ограниченными по области видимости транзакциями и инкрементальными операциями BLOB (`blob_*`) используйте `core.database.sqlite.native.l7_api.Database` напрямую.

### Пулы соединений и освобождение {#connection-pools-and-release}

`SqlitePool`, `PgPool` и `MysqlPool` владеют конфигурациями своих адаптеров.
`launch` проверяет ограничения и открывает настроенное минимальное число соединений.
Минимум, равный нулю, откладывает первую попытку подключения до вызова `acquire`.
Если адаптер возвращает ошибку открытия, пул передаёт её вызывающему коду.
Пользовательский `ConnectionPool<C>` принимает синхронную фабрику.

Успешный вызов `acquire` возвращает аффинный `PooledConnection<C>` со свежим
идентификатором выдачи (checkout ID). Соединение и его арена путешествуют вместе.
Возврат здорового выданного экземпляра делает это же соединение снова доступным
для переиспользования, включая изменения, внесённые через `conn_mut()`.

Оба метода освобождения поглощают выданный экземпляр. Выбирайте способ завершения
на каждом пути возврата, включая пути обработки ошибок.

| Вызов | Поведение после захвата блокировки пула | Ограничения |
|---|---|---|
| `release_healthy()` | Сбрасывает арену соединения, возвращает соединение и арену в очередь, уменьшает счётчик выданных соединений, затем уведомляет ожидающий поток. | Решение о «здоровье» принимает вызывающая сторона; этот вызов не выполняет проверку работоспособности. |
| `release_discard(reason)` | Уничтожает арену, сбрасывает значение соединения, уменьшает счётчик выданных соединений, затем уведомляет ожидающий поток. | Явный вызов закрытия со стороны вендора отсутствует; отбрасывание значения не доказывает, что базовые ресурсы были закрыты. |

Оба метода возвращают `()`. Отравленная блокировка (poisoned lock) препятствует
обновлению очереди и счётчиков. Выход из области видимости, паника и отмена могут
оставить выданный экземпляр невозвращённым. Остановите новые запросы перед вызовом
`drain`. Он ожидает возврата выданных соединений до истечения таймаута и уничтожает
арены простаивающих соединений. Очистка вендорного соединения зависит от типа соединения.

`pool.stats()` возвращает `PoolStatsSnapshot`. Его поле `idle` подсчитывает
припаркованные соединения. `in_use` подсчитывает выданные соединения и резервации,
для которых фабрика всё ещё открывает соединение. `total` — их сумма.
`total_acquired` подсчитывает успешные выдачи, `total_timeouts` — таймауты ожидания,
а `total_errors` — неудачные вызовы фабрики. Каждый здоровый возврат увеличивает
`total_arena_resets`. Отравленная блокировка пула даёт снимок со всеми семью полями,
равными нулю. [Пул соединений](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` — это отдельное, аффинное представление
протокола. Оно предоставляет конструктор и аксессоры, но не имеет ни `release`,
ни `with_connection`, ни реализации `Drop`. Это не тот конкретный дескриптор,
который возвращают данные синхронные пулы.

Асинхронные пулы PostgreSQL и MySQL используют другие аффинные обёртки:
`AsyncPgPoolGuard` и `AsyncMysqlPoolGuard`. Их явный вызов `release().await`
пытается отправить сообщение в канал; их объявленные тела `Drop` пытаются выполнить
неблокирующий `try_send`. Оба варианта отбрасывают результат отправки и не принимают
оценку здоровья или решение об отбрасывании. Эти реализации не гарантируют успешного
возврата или корректного времени вызова деструктора при выполнении как в интерпретаторе,
так и в нативном коде, особенно при панике или отмене. Подробнее о поведении на уровне
исходного кода см. пути освобождения в `core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` и `core/database/mysql/async_pool.vr`.

### Наблюдение за передачами COPY {#observing-copy-transfers}

Модули записи PostgreSQL COPY и массовой передачи MySQL предоставляют `CopyMetricsSnapshot`. Его методы `chunks_sent()` и `bytes_sent()` подсчитывают успешные записи. `cancellations()` сообщает о событиях отмены. `last_write_us()` возвращает время последней записи в микросекундах с начала эпохи Unix и равно нулю при инициализации.

`CopyMetrics.clone()` разделяет живые счётчики. Снимок содержит скопированные числа и сохраняет свои значения по мере продолжения передачи. При конкурентной записи каждый счётчик считывается независимо. `microseconds_since_last_write()` возвращает `-1` до первой записи и ограничивает прошедшее время нулём, если системные часы сдвинулись назад.

### Повторные попытки операций с базой данных {#retrying-a-database-operation}

Используйте `run_with_retry_sync(policy, body)` для операции, которую можно безопасно выполнить повторно. Тело возвращает `Result<R, DbError>`. Исполнитель возвращает первый успех либо исходную ошибку, когда `DbError.is_retryable()` возвращает false или исчерпан бюджет попыток. `RetryPolicy.default()` разрешает пять попыток, включая первую, `aggressive()` разрешает десять, а `disabled()` запускает тело один раз. [Политика повторов](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Каждая повторная попытка выбирает задержку между нулём и текущим экспоненциальным потолком. `policy.with_seed(seed)` воспроизводит одинаковые задержки при каждом запуске. Нулевой seed выбирает последовательность по умолчанию. Синхронный исполнитель ожидает перед следующей попыткой. Асинхронный `run_with_retry` принимает то же тело и ожидает срабатывания таймера (`await`). Варианты `run_with_retry_inspect_sync` и `run_with_retry_inspect` вызывают наблюдателя перед каждым повтором, передавая номер неудачной попытки (начиная с единицы), сообщение об ошибке и выбранную задержку в миллисекундах. [Исполнители повторов](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Адаптивный размер пула {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` стартует с одного соединения на процессор при минимуме в одно соединение. Потолок по умолчанию равен удвоенному начальному размеру и ограничен `Int.MAX`. Передавайте задержки получения соединений в миллисекундах в `record_acquire_latency`. После наблюдения положительной задержки `tick()` сравнивает сглаженную задержку с минимальной зафиксированной. Разница менее 3 мс увеличивает рекомендацию на единицу, а разница более 6 мс уменьшает её на единицу. Значения от 3 до 6 мс включительно удерживают текущий размер. `resize_count()` подсчитывает изменения рекомендуемого размера. [Конфигурация размера](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Супервизор пула](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Компиляция предикатов уточнения в SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` транслирует структурированные предикаты уточнения Verum (`RefinementPredicate`) в тела выражений SQL `CHECK` с учётом диалекта для эшелонированной защиты DDL в PostgreSQL, MySQL и SQLite.

Составляйте предикаты с помощью лаконичных конструкторов (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) и понижайте их через `to_check_sql(&pred, &col, adapter)` или `to_check_sql_for_column(&pred, &col, nullable, adapter)`:

- **Нормализация**: тривиальные предикаты (`RpTrue`, пустой `all([])` или `or_null(RpTrue)`) возвращают `Maybe.None`, чтобы вызывающий код не генерировал пустые выражения `CHECK ()`; инвертированные диапазоны (`lo > hi`) и пустые наборы `one_of_*` сводятся к `FALSE`; вырожденный `int_range(v, v)` схлопывается в `= v`.
- **Допустимость NULL**: `to_check_sql_for_column` снимает внешнюю обёртку `or_null(...)`, когда `nullable` равно `false`, чтобы для столбцов без `NULL` не порождались избыточные ветви `IS NULL OR (...)`.
- **Правила диалектов**: PostgreSQL и SQLite заключают идентификаторы столбцов в двойные кавычки (`"col"`), тогда как MySQL использует обратные апострофы (`` `col` ``); функции длины понижаются в `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL) и `length` (SQLite); предикаты регулярных выражений порождают `~` в PostgreSQL и `REGEXP` в MySQL (с удвоением обратных косых черт в строковых литералах) и SQLite.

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

[Генератор кода CHECK](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Типизированные по полномочиям дескрипторы пула {#capability-typed-pool-handles}

`Database<P, C>` хранит разделяемый пул типа `P`. Его маркер `C` определяет, какие методы адаптера может вызывать обработчик. Для выдачи соединения адаптер заимствует базовый пул. Приложения могут инспектировать маркер через `capability_name()`, а флаги времени выполнения — через `capabilities().has(flag)`.

Используйте `SqliteConnection.query_all(&sql)` для чтения всех строк в порядке результата. `query_first(&sql)` останавливается после первой строки и возвращает пустой список, если запрос ничего не вернул. Оба метода принимают разделяемую ссылку на соединение. Они читают результаты SELECT и каталожные PRAGMA. Запись, отправленная через любой из этих методов запросов, возвращает SQLSTATE `25006`. Для изменений используйте `SqliteConnection.execute`.

При работе с `Database<SqlitePool, C>` монтируйте протоколы операций из
`core.database.sqlite`. Маркер `C` определяет, какие операции может вызывать
дескриптор.

| Протокол | Требуемое полномочие | Операции |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Успешный запрос с нулём строк возвращает пустой список из `query_rows` и
`Maybe.None` из `query_first`. Каждая транзакция удерживает одно выданное из пула
соединение до тех пор, пока `commit()` или `rollback()` не поглотит её
`SqliteTxScope<SqlitePool>`. Анонимная база данных SQLite в памяти принадлежит одному
соединению. Пул с максимумом в единицу сохраняет её таблицы между здоровыми возвратами.
Отбрасывание этого соединения заставляет следующую выдачу открыть свежую базу данных.
[Соединение SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Пуловые операции SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Административный дескриптор может сузить свои права до чтения/записи/транзакций или до доступа только на чтение. Он также может явно делегировать COPY. Полученный дескриптор `DbCopy` несёт READ, WRITE и COPY. Его можно сузить до `DbRead`. Дескриптор уведомлений PostgreSQL несёт READ и NOTIFY. Создайте его из пула с помощью `notify_database_from_pool`. Сервер базы данных принудительно проверяет привилегии аутентифицированной роли для SQL-текста, отправляемого методом. [Дескриптор базы данных](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Маркеры полномочий](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Снимки каталога {#catalog-snapshots}

PostgreSQL и MySQL предоставляют `introspect_schema(conn, schema)` в модуле
`introspect` каждого адаптера. Результатом является `core.database.common.schema.SchemaSnapshot`.
Используйте `snapshot.table("", name)` для поиска таблицы в захваченной схеме по
умолчанию или передайте имя схемы явно. `schema_diff.diff(before, after)` возвращает
упорядоченный список изменений и сохраняет оба входных снимка доступными для
вызывающего кода.

Составные внешние ключи сохраняют сопоставление каждого локального столбца с его
соответствующим ссылочным столбцом. Адаптер PostgreSQL читает эти пары в порядке
ограничения, в том числе когда внешний ключ перечисляет ссылочные столбцы в порядке,
отличном от порядка в уникальном индексе.

SQLite предоставляет `introspect(&conn)` (заимствующую `&SqliteConnection`) в `core.database.sqlite.introspect`.
Она считывает версию движка из `sqlite_version()` и проверяет класс хранения и позицию
полей каталога. Отсутствующая версия, некорректная строка или известная таблица без
метаданных столбцов возвращают ошибку базы данных. В нативном SQL-движке
отсутствует генерация строк для каталожных PRAGMA, поэтому полный снимок живой схемы
SQLite недоступен.

### Записи журнала миграций {#migration-journal-entries}

Вендоронезависимый протокол `MigrationStore` в модуле
`core.database.common.migrations.store` принимает во владение объект
`JournalEntry`, передаваемый в `upsert_entry(entry)` и
`execute_step(sql, entry)`. Адаптер может сохранить эту строку в своём журнале
после завершения вызова. Инструкция, передаваемая в `execute_step`, представляет
собой разделяемую ссылку `&Text`. Исполнитель заимствует её из плана миграции как
для шагов наката, так и для шагов отката.

Нативный адаптер SQLite перед запуском транзакционного шага сообщает ошибку
`migration_atomicity_unavailable`, поскольку изменения схемы переживают откат.
При значении `transactional`, равном `false`, он выполняет SQL и затем записывает
строку журнала. Ошибка SQL несёт код `migration_sql` и базовую диагностику SQLite.

### Поверхность паритета Postgres + MySQL {#postgres-mysql-parity-surface}

Те же архитектурные паттерны распространяются и на остальные бэкенды:

| Возможность | SQLite | Postgres | MySQL |
|---|---|---|---|
| Аффинная транзакция | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Отмена запроса | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| `LISTEN/NOTIFY` / поток репликации | `(нет аналога)` | `listen` / `notify` / `take_notifications` | Потоковое чтение binlog (`BinlogConfig`, `connect_binlog_async`) |
| Массовая загрузка | `(пакетная транзакция)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Подготовленные инструкции | `prepare` | расширенный протокол | `prepare` / `execute_prepared` |
| Онлайн-резервное копирование | `backup_*` | `(pg_basebackup — на стороне сервера)` | `(mysqldump — на стороне сервера)` |
| Хуки | commit / rollback / update | `(логическая репликация — сервер)` | `(binlog — сервер)` |
| Типизированные `PRAGMA` | `pragma_*` | `(нет аналога)` | `(нет аналога)` |
| Ввод-вывод `BLOB` | `blob_*` | значения bytea (большие объекты недоступны) | серверный BLOB |

### `SqliteApiDbError` — тегированная сумма в стиле SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Под этим модулем живут два разных типа ошибок, и их различие важно при
сопоставлении с образцом (`match`). Этот тип принадлежит **loom**, находится в
`core.database.sqlite.native.l7_api` и называется
**`SqliteApiDbError`**. Межадаптерный тип `DbError`
(`core/database/common/error.vr`) — это совершенно другая сумма типов —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — именно её выбрасывают адаптеры Postgres или MySQL.

Адаптеры могут конструировать `DbError.QueryFailed` со значением `SqlState` из
`SqlState.parse`, который принимает пять заглавных букв ASCII или цифр.
`state.code()` заимствует провалидированный текст. Для вендорной ошибки
`AdapterSpecific.new(adapter, code, message, retryable)` сохраняет собственный
код и диагностическое сообщение адаптера. Его методы доступа `code()` и
`message()` заимствуют эти значения. Сообщения вендора могут содержать детали
от сервера.

Адаптер SQLite сохраняет нативное сообщение для `IOERR` и `CANTOPEN`.
Оба варианта порождают неповторяемую ошибку `DbError.Adapter`. Конкуренция за
блокировки (`BUSY` или `LOCKED`) допускает повторную попытку. Прерванная
инструкция даёт `DbError.Cancelled`, а нарушение ограничения целостности несёт
SQLSTATE `23000`.

Сервисы могут использовать `DbError.is_retryable()` для принятия решений о
повторных попытках и `as_constraint_violation()` для структурированной обработки
нарушений ограничений. Возвращаемое нарушение предоставляет `kind()` и
`detected_at()`, а также опциональные `column()` и `predicate()`. Ограничение
уточнения (refinement) на стороне клиента задаёт свой столбец и предикат.
Нарушение на стороне сервера выводит свой вид из SQLSTATE и может передать в
`predicate()` заключённое в кавычки имя ограничения.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // конкуренция за блокировку; повторить
    | DbLocked                     // блокировка удерживается другой транзакцией
    | DbOutOfMemory
    | DbReadonly                   // попытка записи в соединение только для чтения
    | DbInterrupted                // отмена пользователем
    | DbIoError(Text)              // сбой нижележащей VFS
    | DbCorrupt(Text)              // нарушение контрольной суммы страницы / формата
    | DbFull                       // диск переполнен
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // нарушение контракта API (ошибка вызывающей стороны)
    | DbAuthDenied
    | DbBindRange(Int)             // индекс параметра вне допустимого диапазона
    | DbNotADatabase
    | DbCompileError(CompileError) // парсер / резолвер / планировщик
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // неподдерживаемая возможность SQL
```

Отображение ошибок уровня L6 в `SqliteApiDbError` выполняется в
`db_error_from_conn`: `ConnectionError.NotWritable` из L6 превращается в
`DbReadonly`, `NotAdmin` — в `DbAuthDenied` и так далее. Ошибки выполнения
более низкого уровня VDBE оборачиваются в `DbStmtError`.

### Отображение `DbError` в HTTP-ответы (Weft) {#dberror-into-response}

`core.database.common.into_response` реализует `core.net.weft.error.IntoResponse` для `DbError`, чтобы HTTP-обработчики возвращали согласованные, безопасные для публичной выдачи ответы без раскрытия сырого текста SQL, кодов вендора или внутренних деталей сервера. Нарушения ограничений как от клиентских уточнений (`RefinementViolated`), так и от серверных кодов SQLSTATE `22xxx`/`23xxx` имеют приоритет над общей таблицей категорий:

| Классификация `DbError` | Статус HTTP | Тело ответа |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, допускающие повтор `QueryFailed` / `Adapter`) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, неповторяемые `QueryFailed` / `Adapter`) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Безопасная для публичной выдачи сводка `DbError.message()` |

Монтируйте `core.database.common.into_response.*` наряду с `core.net.weft.error.IntoResponse` при преобразовании значений `DbError` через обобщённые границы `IntoResponse`. [Мост HTTP-ответов](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — виртуальная файловая система {#l0-virtual-filesystem}

Протокол `VfsProtocol` абстрагирует подсистему хранения; промышленный и тестовый
код обращаются к этому интерфейсу единообразно.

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

Каждый провайдер объявляет свой ассоциированный тип `File`. Общие типы-записи
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` и `ShmLockFlags`
открывают свои поля, чтобы провайдеры могли считывать запросы и сообщать о
возможностях. `VfsError` открывает поля `kind` и `message` для обработки сбоев
хранения вызывающим кодом. Функции `flags_default`, `flags_rwc`, `flags_ro`,
`sync_default`, `sync_full` и `device_flags_default` предоставляют
соответствующие начальные значения.

| Бэкенд | Назначение |
|--------|------------|
| `MemDbVfs` | Полностью в памяти для баз `:memory:` и прогонов DST |
| `MockVfs` | Инъекция сбоев — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — для тестов детерминизма |
| `PosixVfs` | Бэкенд для Linux / macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + рекомендательные блокировки POSIX |
| `Win32Vfs` | Бэкенд для Windows (`@cfg(target_os = "windows")` в `l0_vfs/win32_vfs.vr`); синхронный VFS поверх файловых дескрипторов Windows, реэкспортирующий `file_vfs.{FileVfs, DatabaseFile}` |

### Пятисостоянная модель блокировок SQLite {#five-state-sqlite-locking}

Конечный автомат файловых блокировок SQLite смоделирован в `core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (чтение)
    Shared --> Reserved: acquire_reserved (намерение записи)
    Reserved --> Pending: acquire_pending (ожидание эксклюзивной)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

Константы `PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE`
совпадают с константами байтовых смещений в спецификации формата файлов SQLite,
благодаря чему дисковое представление полностью совместимо с C-SQLite.

## L1 — пейджер (актор) {#l1-pager-actor}

Пейджер владеет кэшем страниц и журналом WAL / журналом отката. Он работает
как актор под супервизией — каждый запрос `read` / `write` / `begin_tx` / `commit`
проходит через типизированный почтовый ящик, что означает:

- Конкурентные читатели разделяют снимок через WAL без взаимной блокировки.
- Некорректный запрос никогда не вызывает панику актора — проверки инвариантов
  выполняются до фиксации мутации.
- Снятие контрольных точек (checkpointing) выполняется на собственном соседнем акторе;
  обратное давление (backpressure) передаётся через размер почтового ящика актора,
  а не через глобальный мьютекс.

## L2 — слой записей {#l2-record-layer}

Записи в кодировке varint с правилами приведения «аффинности типов» SQLite
(`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). Порядок сортировки (collation)
подключается через структуру-запись `Collation` (`CollationKind`,
`UserCollationFn` и `CollationRegistry`); варианты `BINARY`, `NOCASE` и `RTRIM`
поставляются в составе пакета.

## L4 — VDBE {#l4-vdbe}

VDBE — это регистровая SSA байткод-виртуальная машина, та же абстрактная
машина, которую использует реализация SQLite на C. Программы, скомпилированные
слоем L5, исполняются на L4 через `PreparedStatement.step()`, возвращающий
одно из следующих значений:

```verum
public type StepResult is
    | Done                              // инструкция завершена
    | Row(reg_start: Int, n_cols: Int)  // начало строки + число столбцов; вызовите column(i) для чтения
    | Yield                             // передача управления сопрограммы (рекурсивные CTE, триггеры)
    | ExecError(code: Int, msg: Text);  // расширенный код ошибки SQLite + сообщение
```

Опциональный конвейер SSA поднимает регистровую программу с помощью
`lift_vdbe_to_ssa(&program)`. Функция возвращает `Result<SsaProgram, Text>`.
Успешную программу можно оптимизировать или передать в `lower_ssa_to_vdbe`.
На ветвлении или в цикле чтение регистра использует значение с той дуги, по которой
управление фактически вошло в блок. Чтение регистра до его первой записи использует
начальное значение из `VdbeState`. Новые состояния инициализируют регистры
значением SQL `NULL`, а `set_reg` может задать явный вход до начала выполнения.
Подъём возвращает ошибку с адресом инструкции, если встречает неподдерживаемую
операцию, такую как привязка позиционного параметра.

### Встроенные функции SQL и метаданные дистрибутива {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` организует каталог встроенных функций SQL SQLite за единым авторитетным источником кодов (wire-кодов) (`builtins.registry`) и диспетчером (`builtins.dispatch.eval_scalar`):

| Модуль | Покрытие |
| --- | --- |
| `builtins.registry` | Биекция wire-кодов `ScalarKind` (`kind_code` / `kind_from_code`), регистронезависимые псевдонимы `kind_from_name` (`substring`, `power`, `ceiling`), валидация `Arity` и таксономия `AggregateKind` |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>`, маршрутизирующая опкоды VDBE `ScalarFn` по семействам строковых, числовых, математических функций, функций метаданных и даты/времени (включая инверсию `KNotLike` и ошибки переполнения `Int64.MIN` в `KAbs`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, `substr` с индексацией от 1, 1- и 2-аргументные `trim`/`ltrim`/`rtrim`, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (с `ESCAPE`), `glob` и `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, скалярные `min_var`/`max_var`, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` и `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Встроенные математические функции IEEE (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, тригонометрические, обратные тригонометрические, гиперболические, `degrees`/`radians`) с семантикой `RNull` при ошибках области определения |
| `builtins.aggregate_fns` и `builtins.window_fns` | Аккумуляторы с состоянием для `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG` и оконных функций по кадру (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` и `builtins.meta_fns` | Пролептические григорианские (`Calendar`) и юлианские преобразования, разбор ISO-8601, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, модификаторы дат, `typeof_value`, строки версий и счётчики DML `MetaCtx` |
| `builtins.json_fns` и `builtins.json_path` | Разбор, валидация и извлечение JSON1 (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), грамматика путей (`parse_path`), чистые мутаторы (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) и `apply_patch` по RFC 7396 |

Соседние метаданные сборки находятся в `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, регистронезависимые `feature_enabled`/`feature_lookup`, с отключённым по умолчанию `ENABLE_LOAD_EXTENSION`) и `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — фронтенд SQL {#l5-sql-frontend}

Классический конвейер: лексер → парсер → AST → резолвер (связывание имён +
аффинность типов) → планировщик (модель стоимости пространства поиска) →
кодогенерация (байткод VDBE). Поддерживаемая поверхность SQL:

| Категория | Поверхность |
|-----------|-------------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (соединения, подзапросы, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Выражения | арифметика, сравнения, `IS NULL`, `IN (…)`, `CASE … WHEN`, встроенные скалярные функции |

Нативный парсер SQL принимает конструкции `ON CONFLICT … DO NOTHING` и
`ON CONFLICT … DO UPDATE SET …` в `INSERT`. Он сохраняет порядок предложений
разрешения конфликтов, их предикаты `WHERE` и такие выражения, как
`excluded.name`. Выполнение любой из этих форм через нативную базу данных возвращает
ошибку планирования до изменения каких-либо строк.

Расширенные возможности SQL (рекурсивные CTE, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) отражены в каталоге `core.database.sqlite.native` — движок
распознаёт формы ключевых слов и возвращает структурированную диагностику
*неподдерживаемой возможности*, чтобы вызывающий код мог её распознать и
перейти на запасной путь, а не аварийно завершиться посреди запроса.

## L6 — сессия {#l6-session}

`SqliteNativeConnection` хранит:

- открытый `SqliteFile` (через L0)
- дескриптор пейджера (ссылку на актор)
- `SchemaCache` — каталог таблиц / индексов / триггеров в памяти, обновляемый
  операциями DDL
- состояние транзакции (`TxState`, отслеживающее `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` заимствует исходный SQL из скомпилированной
программы. Метод сохраняет пробельные символы и комментарии при сбросе инструкции.
При подготовке инструкции SQLite разрешает имя каждой таблицы по каталогу
соединения. Операции чтения, вставки, обновления и удаления обращаются к строкам
этой таблицы. Составной запрос может читать несколько таблиц в рамках одного
соединения. Каждая подготовленная инструкция читает снимок строк в памяти для
своих корней таблиц. Закрытие или повторное открытие курсора сохраняет изменения
инструкции. После того как ручной писатель достигнет `StepResult.Done`, передайте
инструкцию в `Database.flush_statement`. Метод возвращает инструкцию при успехе.
Неудачная инструкция оставляет строки соединения нетронутыми. Если тот же корень
изменила другая инструкция, подготовьте писатель заново на основе актуальных строк.

Транзакционный API соединения восстанавливает его строки в памяти при откате
и сохраняет их при фиксации. Курсор в памяти идентифицирует строку таблицы по
её позиции. Удаление предшествующей строки может изменить сообщаемый ROWID строки.

### Провайдеры виртуальных таблиц {#virtual-table-providers}

Провайдер реализует протокол `VirtualTable` из `core.database.sqlite.native.vtabs.protocol`.
Его методы `create` и `connect` возвращают `VtabSchema`, описывающую столбцы,
их аффинности и то, какие столбцы являются скрытыми. В `best_index` провайдер читает
ограничения и запрошенный порядок сортировки из `IndexInfo` (с помощью вспомогательных
функций из `vtabs.index_info`: `add_constraint`, `add_order_by`, `use_constraint`,
`op_name` и `count_usable`). Для каждого принятого
ограничения он выставляет соответствующую запись `constraint_usage`. Положительный
`arg_slot` назначает аргумент с индексацией от единицы методу `filter` курсора. Ноль
оставляет ограничение неиспользованным. Устанавливайте `omit` только тогда, когда
курсор принудительно проверяет ограничение самостоятельно.

`vtabs.registry` поддерживает привязки модулей на уровне соединения
(`registry_with_builtins` предварительно регистрирует `dbstat`,
`generate_series`, `pragma_table_info`, `pragma_index_list`,
`pragma_index_info`, `pragma_foreign_key_list`, `json_each` и `json_tree`,
а также поддерживает регистронезависимый поиск `find` и пользовательскую
регистрацию `register`). Встроенные реализации виртуальных таблиц поставляются
в `core.database.sqlite.native.vtabs`: `generate_series` (возрастающие и
убывающие целочисленные последовательности со скрытыми столбцами
`start`/`stop`/`step`), `csv` (`parse_row_at`/`parse_all` по RFC-4180,
`options_tsv`, учитывающий заголовки `infer_schema` и `CsvCursor`), `dbstat`
(схема и курсор постраничной статистики), `json_each` (курсор непосредственных
дочерних элементов `json_each` и рекурсивный курсор `json_tree`), `pragma_table`
(обёртки схемы и курсора для PRAGMA интроспекции), `rtree` (N-мерный
пространственный индекс в памяти) и `fts5` (многосегментный инвертированный
индекс полнотекстового поиска с токенизаторами `simple`, `porter`,
`unicode61` и `trigram`, уплотнением уровней через `merger`, вычислением
запросов `MATCH` с ранжированием BM25, освобождением удалённых записей DML на
основе маркеров удаления (tombstone) и вспомогательными функциями
`highlight`/`snippet`/`bm25_for_row`).

### Подсистемы времени выполнения, обслуживания и верификации Loom {#loom-subsystems}

Дополнительные автономные подсистемы на чистом Verum в `core.database.sqlite.native` охватывают планирование запросов, представления, статистику, триггеры, онлайн-резервное копирование, проверки целостности, очистку (vacuum), диспетчеризацию хуков, детерминированную симуляцию и дифференциальное тестирование:

| Подсистема | Модули | Поверхность |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | Модели стоимости `AccessMethod` (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, комбинаторы селективности `PredicateKind`, упорядочение соединений `greedy`/`dp_choose` и `ExplainBuilder` |
| **`views`** | `spec`, `store` | Метаданные `ViewDef` (временная/схемная область видимости и явная арность псевдонимов столбцов) и регистрация на уровне соединения в `ViewStore` (`add` с обработкой `IF NOT EXISTS`, `lookup`, `names` и `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | Таблицы префиксных дубликатов `sqlite_stat1` (`Stat1Row`, `Stat1Table`), кумулятивные гистограммы выборок `sqlite_stat4` (`Stat4Histogram`), многотабличный конечный автомат `AnalyzeEngine` и оценка селективности `PredicateShape` (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (включая фильтры столбцов `UPDATE OF`), поиск и удаление в `TriggerStore`, валидация `OLD`/`NEW` в `RowBinding`, действия при конфликтах `RAISE(...)` и ограничители глубины рекурсии |
| **`backup`** | `state`, `policy`, `progress` | Конечный автомат фаз `BackupEngineHandle` (`Initialised` → `Streaming` → `Done`/`Failed`) с откатом при повторном чтении, реализации `ThrottlePolicy` (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`), а также снимки ETA и однострочный вывод `render` в `ProgressTracker` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Пятнадцативариантная таксономия `IntegrityError` по пяти категориям `ErrorClass`, фильтрация `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), подсчёт в `IntegrityReport` и пофазное выполнение `IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Матрица разрешений `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), усечение списка свободных страниц в порядке LIFO в `IncrementalSession`, перепривязка указателей страниц в `Relocator` и конечный автомат фаз полного VACUUM в `Engine` |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), регистрация дескрипторов с заменой слота в `HooksEngine` для шести видов хуков и типизированная диспетчеризация `HookCallbacks` по всем восьми слотам хуков |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | Воспроизводимый `DstSeed` на базе xoshiro256**, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (с приоритетом `FaultPowerLoss`), `DstGenerator`, `Oracle` долговечности/атомарности, `DstHarness` и независимый от хранилища `bridge.drive` (в режиме воспроизведения выполнения, пока внедрение сбоев VFS на уровне пейджера находится в разработке) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | Определения настройки и режимов `DifferentialCase`, снимки строк и побочных эффектов `RunResult`, четырёхрежимное сравнение `compare` (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`) и сводки расхождений `DifferentialOracle` |
| **`auth`** | `action`, `decision`, `dispatch` | Форматирование `AuthAction` и предикаты DML/DDL/метаданных/чтения, приоритет `AuthDecision` (`Deny > Ignore > Allow`) и `Authorizer` со встроенными хуками `AllowAll`/`AuthReadOnly` |
| **`bind`** | `error`, `param`, `index`, `bindset` | Коды SQLite в `BindError`, шестивариантный `TypedParam` (включая `TpZeroBlob`), дедупликация пяти форм слотов в `ParamIndex` и контроль `bind`/`reset`/`clear` в `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | Рендеринг SQL-литералов `ExportValue` и мост L6 `from_sql_value`, `dump_schema` в порядке зависимостей, генераторы строк `DfInsert`/`DfCsv`/`DfJsonl` и `RestoreEngine` с учётом кавычек и комментариев |
| **`uri`** | `decode`, `params`, `parser` | `percent_decode` по RFC 3986, объединение параметров запроса `UriOpenMode`/`CacheMode`/`UriParams` и разбор URI `file:` |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | Константы SQLite `TextEncoding`, распознавание BOM UTF-8/UTF-16LE/UTF-16BE и эвристики определения кодировки по нулевым байтам без BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | Миллисекундный `DatetimeInstant`, преобразования юлианских дат по Флигелю–ван Фландерну, разбор и рендеринг ISO-8601, 14 модификаторов дат SQLite и форматирование `strftime` |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | Леса `QueryPlanTree`, таблицы опкодов `VdbeExplainTable` и совместимые с CLI рендереры `format_query_plan`/`format_vdbe` |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Семь ограничений `LimitDimension`, политики `Permissive`/`SoftWarn`/`Strict`, журнал `BreachJournal` и проверки квот `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Экранирование SQL-литералов, подстановка позиционных и нумерованных параметров `?` (`sqlite3_expanded_sql`) и нормализация запросов для кэша планов (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag` и отслеживание `TxnEngine` по схемам для подключённых баз данных |
| **`column`** | `spec`, `value`, `coerce`, `row` | Метаданные `ColumnSpec`/`ColumnSpecList`, пятиклассовый `ColumnValue`, приведения SQLite `to_int64`/`to_double`/`to_text`/`to_blob` и аксессоры `ResultRow` |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Шесть вариантов `JournalMode` (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), предикаты отказоустойчивости и конкурентности и последовательность шагов `TransitionPlan` |
| **`lockfile`** | `region`, `state`, `transition` | Константы блокировки диапазонов байтов SQLite в районе 1 ГиБ (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), пятиуровневая иерархия `LockState` и вывод допустимости/операций `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | Отображение `SqliteLogLevel` (`notice`/`warning`/`error`), пороговые фильтры `LogSink` и диспетчеризация `LogEngine` в ограниченный кольцевой буфер (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Сканер завершённости SQL-операторов `sqlite3_complete_bytes` с учётом кавычек, комментариев и глубины вложенности `CREATE TRIGGER ... BEGIN ... END;` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), детектор циклов `WaitForGraph` для DST, LIFO-пул `DbConnectionPool` с ABA-метками, `SnapshotTable` для WAL и маркеры `ThreadSafetyMode` |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | Поузловая таблица `NodeStatTable`, поопкодовая таблица `OpStatTable`, стек исполнения `ProfileSession` и текстовый рендерер `EXPLAIN ANALYZE` |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Генератор `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`) и `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | Счётчики максимумов (high-water) `StatusCounter`/`CounterPair` и телеметрия C-API SQLite (`DbStatus`, `ProcessStatus`, `StmtStatus`) с изолированным `read_and_reset` |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | Строки утилизации страниц B-дерева (`DbStatTable`), наборы схемы `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` и потоковый `generate_series` (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | N-мерная геометрия `BoundingBox`, охватывающие MBB листовых и внутренних узлов `RNode`, квадратичное расщепление Гуттмана `quadratic_split`, операции вставки/поиска/удаления `RTree` и режимы `RangeQuery` |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Коды `DistinctHint` виртуальных таблиц, итераторы `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`, `OnConflictAction` и `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | Таксономии опкодов `SQLITE_CONFIG_*` и `SQLITE_DBCONFIG_*`, типизированные приведения `ConfigValue` и фазовые шлюзы `ConfigEngine` (до инициализации / работа / завершение) |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | Режим `BlobOpenMode` (`ro`/`rw`), коды `BlobError`, отслеживание границ и повторного открытия `BlobHandle`, а также валидация чтения/записи `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Вывод символа `sqlite3_<stem>_init` по умолчанию, независимые переключатели `LoadExtPolicy` уровня C и SQL, `AutoExtensionRegistry` и шлюз `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Этапы возобновляемого массового обновления (Resumable Bulk Update) `RbuStage` (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), монотонные счётчики `BpProgress`, результаты выполнения и дескрипторы `Rbu` |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | Параметры `SQLITE_RECOVER_*` (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), счётчики `RecoveryStats`, результаты и дескрипторы `Recover` на базе URI/обратных вызовов |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | 48-байтовая сериализация двойной копии `WalIndexHeader`, таблицы отображения страниц в кадры `HashGroup` на 8192 слота, 5-слотовое отслеживание нижней отметки `ReaderMarks` и `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | Мутаторы грамматики SQL, байтов формата файла и кадров WAL (`Mutator`), стареющий `Corpus` и дедуплицирующий по сигнатурам `CrashBucket` |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Зафиксированная таблица wire-кодов и имён VDBE `OpcodeKind`, раскладки слотов `OperandShape`, `Effects` чистоты/DML/выноса из цикла и отображение `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | Коды C-API SQLite `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`) и `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Канонические эталонные векторы бинарного формата для 1–9-байтовых varint, типов сериализации записей, накопительных контрольных сумм WAL и листовых/внутренних ячеек B-дерева |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | Единицы оконных фреймов SQL (`ROWS`/`RANGE`/`GROUPS`), границы, политики `EXCLUDE`, валидация `is_well_formed` и предикаты быстрого пути по всему разделу |
| **`errors`** | `code`, `message`, `engine` | Первичные коды и 32-битная упаковка `ExtendedCode` (`ExtIoErrRead`/`Write`), смещения разбора/системный errno в `SqlErrorMessage` и аксессоры `sqlite3_err*` |
| **`changes`** | `counter`, `engine`, `snapshot` | Счётчик на соединение `ChangeCounter` (прямые и вспомогательные строки, `last_insert_rowid`), 32/64-битные обёртки `sqlite3_changes*` и дельты `ChangeSnapshot` |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, расписание прогрессивного отката SQLite (`sleep_ns_for_attempt`) и однослотовая замена обработчика `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`) и семантика `CloseEngine`: `SQLITE_BUSY` против завершения зомби-состояния в `close_v2` |
| **`deserialize`** | `flags`, `image`, `engine` | Битовый набор `FlagSet` для `SQLITE_DESERIALIZE_*`, страничный образ `DbImage` с нумерацией с 1, дополняющий нулями `SerializeEngine` и валидация/приоритет только-чтения в `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | Мягкие и жёсткие лимиты кучи `MemoryCounter`, обёртки сброса `sqlite3_memory_used`/`highwater` и отслеживание квот освобождения `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Вычисление доли свободных страниц в `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`) и вызов обратного вызова в `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Отслеживание прогресса по числу страниц в `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`) и `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Известные теги указателей SQLite (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer` и контролируемый по тегам `BindPointerEngine` с нумерацией с 1 |
| **`changegroup`** | `group`, `ingest`, `outcome` | Отслеживание таблиц и размера с учётом схемы в `Changegroup`, `IngestKind` (`IkBuffered`/`IkIterator`) и `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Предикаты таблиц столбцов `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags` и `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Триггеры порога страниц `AutoCheckpoint` (по умолчанию 1000 страниц), расчёт оставшихся кадров в `CheckpointProgress` и `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Слоты дескрипторов по аргументам в `AuxRegistry`, варианты `FnResult` и `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | Дескрипторы UTF-8/UTF-16/ленивой загрузки в `CollationSpec`, `NeededHook`/`NeededOutcome` и проверки кодировки `validate` |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec` и проверки `validate_n_arg` (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), метаданные столбцов и рекурсивности в `CteDefinition` и поиск/проверки дубликатов в `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), типизированные записи `ExecRow`/`ExecColumn` и `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | Коды и признак записи `FileCtrlOp` (`SQLITE_FCNTL_*`), `FileCtrlRequest` и каскадирование по цепочке VFS в `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Выведение сопутствующих файлов `FilenameHandle` (`-journal`, `-wal`, `-mj`), упорядоченные `UriParameters` и средства доступа `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Правила сохранения привязок в `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) и свёртка «липких» ошибок последнего шага в `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | Нулевые сторожевые значения `OpaqueHandle` и `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) с сохранением дескрипторов при OOM и жёстких лимитах |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), вместимость магистральной страницы с 8-байтовым заголовком и 4-байтовыми слотами (`max_leaves_in_trunk`) и геометрия `TrunkHeader` |
| **`fts5_api`** | `api`, `registration` | Контроль версии vtable `Fts5Api` (`iVersion >= 3` для токенизаторов v2) и таблицы реестра `Fts5Registry` для токенизаторов и вспомогательных функций с проверкой дубликатов |
| **`fts5_ranking_api`** | `params`, `score` | Валидация `Bm25Params` (`k1=1.2`, `b=0.75`), а также расчёт BM25 через `idf_rank`, `term_score`, `accumulate` и инвертированную полярность `sqlite_polarity` |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Правила сохранения строк и запрета переупорядочивания в `JoinKind`, конструкторы `ON`/`NATURAL` в `JoinAliasPair` и `JoinStrategy` (`JsLeftThenRightFillup` для FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (`VIRTUAL` по умолчанию против занимающего место на диске `STORED`) и допустимость ограничений в `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Хранение заголовков и строк в `ResultMatrix` (развёрнутые ячейки `(nRow + 1) * nColumn`) и проверка арности в `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | Классификация `ExprRefKind` и `HavingClauseVerdict` (`classify`), отклоняющий голые столбцы и неагрегатные предложения HAVING без GROUP BY |
| **`hot_journal_detector`** | `signal`, `verdict` | Проверки `HotJournalSignal` и пятисостоянный `HotJournalVerdict` (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) для решений о воспроизведении журнала |
| **`identifier_quote_api`** | `style`, `classify` | Правила экранирования `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), классификация разделителей `classify` и грамматика идентификаторов `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | Разрешение `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`) для ASC/DESC, `compare_null_vs_val` и конструкторы сортировки/правил сравнения `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), покрытие и форматирование `IndexDescriptor` и ранжирование в планировщике через `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) и идемпотентный запуск подсистем через `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Политики по умолчанию `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) и точные проверки переполнения `Int64` для `add`/`sub`/`mul`/`div`/`neg` (включая `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Восьмивариантный `FindingKind` с рангами структурной/логической серьёзности и накопление строк отчёта `PRAGMA integrity_check` в `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Конечный автомат `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` и `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | Монотонный наносекундный `Deadline` (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) и одноразовый драйвер тиков `DeadlineEngine` |
| **`io_methods`** | `method_set`, `version` | Наборы возможностей `sqlite3_io_methods` v1/v2/v3 (`supports_wal`, `supports_mmap`) и проверка согласованности `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), терминальная защита `StmtCursor` и драйверы `step_once`/`collect_all` |
| **`journal_header_api`** | `constants`, `header` | 28-байтовая сигнатура заголовка журнала отката (`0xD9D505F920A163D7`), проверка размеров сектора/страницы на степень двойки и сторожевое значение неизвестной длины `0xFFFFFFFF` |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Пять классов чистоты/вывода `JsonFnKind` и 16-функциональный реестр SQLite JSON1 `FnEntry` с проверками фиксированной/переменной арности |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` против рекурсивного `json_tree`), предикаты контейнеров/скаляров `JsonTypeName` и 8-столбцовые метаданные `WalkRow` |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`), а также корректность `JsonPath`, обнаружение подстановочных знаков и шлюзы конкретных путей |
| **`json_subtype`** | `tag`, `dispatch` | Тег подтипа `'J'` (`0x4A`), 4-битные полубайты `JsonbKind` (`0x0..0xF`) и правила распространения/удаления подтипа в `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | 13-вариантная таксономия полубайтов `JsonbElementType` и кодек заголовка JSONB `Header` (1-байтовый встроенный / 1-2-4-8-байтовый расширенный) с проверками пустой полезной нагрузки |
| **`keyword_api`** | `table`, `engine` | Стабильная таблица ключевых слов SQLite в верхнем регистре (`keywords`, `keyword_count`) и регистронезависимая проверка с ограничением длины `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), допустимость по грамматическим позициям и регистронезависимый `find` |
| **`limits_api`** | `category`, `budget` | Все 12 категорий `SQLITE_LIMIT_*`, жёсткие пределы `default_hard_max` и семантика запроса/понижения/ограничения `LimitBudget.sqlite3_limit` на соединение |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (120 КБ по умолчанию, двухразмерный режим, проверки вместимости слотов) и отслеживание доли попаданий, исчерпания и пиков в `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Детерминированные расписания тестов ENOMEM (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) и счётчик сбоев `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Индексы `MetaSlot` заголовка базы данных (`0..7`, `15`), проверки формата схемы `WITHOUT ROWID` и предикаты `sqlite_schema` `SchemaRow` / автоиндексов |
| **`math_fn_package`** | `kind`, `registry` | Семь групп математических функций SQLite (`MathKind`) и 30-элементный реестр `MathEntry` с поиском переменной арности `log` |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Проверки жизнеспособности `sqlite3_mem_methods` (`is_viable`/`missing_methods`), учёт в `MemMethodStats` и 8-байтовое выравнивание `default_roundup` |
| **`memdb_vfs_api`** | `policy`, `uri` | Лимиты максимального размера и неизменяемости в `MemdbPolicy` (`fits`, `set_max_bytes`) и разбор режимов кэша URI `:memory:` / `file:/memdb` в `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Ограничение верхнего предела `SQLITE_MAX_MMAP_SIZE` в `MmapPolicy`, а также геометрия вложенности и пересечения смещений/диапазонов в `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Одиннадцать кодов SQLite `MutexClass`, правила быстрого и рекурсивного владения `MutexState` и таблица `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) и отладочные проверки `sqlite3_mutex_held` / `sqlite3_mutex_notheld` в `MutexAssertEngine` против пустых операций в релизе |
| **`next_stmt`** | `stmt_list`, `engine` | Упорядоченный по вставке реестр активных операторов `StmtList` и обход операторов соединения через `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Семь вариантов барьеров переупорядочивания `Reason` (`CROSS JOIN`, внешние соединения, материализованные CTE) и битовая решётка `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Валидация флагов `SQLITE_OPEN_*` в `OpenV2Flags`, разрешение цели `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) и результаты `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) и идемпотентный учёт вызовов `sqlite3_os_init` / `sqlite3_os_end` в `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | Геометрия 4-байтового заголовка страницы переполнения (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) и подсчёт страниц в `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | 8-байтовое выравнивание `round_up` для `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) и предикаты выделения/дополнительного слота в `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Семь инвариантов блокировок/чтения/записи `PagerState` и переходы `step` по событиям `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Метаданные предиката/арности `PartialIndexSpec` и трёхзначная классификация `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Флаги закрепления/грязности/вытесняемости в `PageSlot`, вытеснение/усечение LRU в `PCache` и фасад `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` |
| **`pcache_dirty_list`** | `state`, `list` | Четыре состояния `DirtyState` (`clean`/`dirty`/`writing`/`pinned`), а также `touch`, `first_evictable` и подсчёт сбросов в MRU/LRU-списке `DirtyList` |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), жизнеспособность `PcacheMethodSet` для `sqlite3_pcache_methods2` и `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Пять классов изменяемости `PragmaCategory` и каноническая таблица PRAGMA SQLite (`all_pragmas`, регистронезависимый `find`) |
| **`prefix_like_opt`** | `pattern`, `range` | Извлечение литерального префикса `LIKE`/`GLOB` (`extract_prefix`, `is_pure_literal`) и полуоткрытые границы сканирования планировщика `[lo, hi)` в `PrefixRange` |
| **`prepare`** | `flags`, `request`, `result` | Флаги v3 `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), запросы `PrepareApiVersion` и вспомогательные методы статуса `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), отслеживание rowid и столбцов в `PreupdateContext`, а также стражи доступа к `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | Спецификаторы преобразования `printf` SQLite (`%q`/`%Q`/`%w`/`%z`), ограниченное форматирование `PrintfBuilder` и счётчики `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Инициализация `PrngSeed`, детерминированный генератор ключевого потока `Arc4State` и выдача байтов/int64 в `PrngEngine` с `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | Интервалы в N операций в `ProgressHandler`, решения о прерывании в `ProgressTick` и учёт обратных вызовов по опкодам ВМ в `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Виды подзапросов и представлений `PushdownTarget` и правила планировщика `PushdownEligibility`, блокирующие `LIMIT`, оконные функции и `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | Каталог из 21 правила `FlatteningRule` и предусловия `FlattenContext`, разрешающие разворачивание подзапроса во внешний запрос |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) и решения `HoistPlan` о выносе инвариантов цикла |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (проверки пустых операций `zero`/`negative`/`positive`) и учёт переинициализации/заполнения `drive` в `RandomnessEngine` |
| **`rebaser`** | `config`, `handle`, `outcome` | Конфигурация полезной нагрузки changegroup в `PriorRebase`, жизненный цикл configure/note/release в `Rebaser` и коды статуса `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | Свойства режимов обхода BFS/DFS в `TraversalMode` и учёт постановки/извлечения/просмотра/пиковой глубины в `WorkQueue` для рекурсивных CTE |
| **`release_memory_global`** | `request`, `engine` | Проверки байтового бюджета `ReleaseRequest` и учёт освобождаемого пула `sqlite3_release_memory` в `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), виды скалярной/blob/zeroblob-нагрузки `ResultPayload` и слоты подтипов/перезаписи в `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | Проекции `*`/столбец/rowid/выражение в `ReturningSpec`, ячейки `ReturningRow` и выдача строк с проверкой арности в `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Сопоставление арности скаляров и кортежей в `RowShape`, null-безопасные операции и операции упорядочивания `CmpOp`, а также трёхзначная логика `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Возможности `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) и политики выделения `scheme_for` (монотонные и с повторным сканированием) |
| **`rtree_geom`** | `verdict`, `registration` | Предикаты отсечения `RtreeVerdict` (`outside`/`partial`/`inside`) и реестр обратных вызовов геометрии `GeomRegistry` с дедупликацией по `(name, kind)` |
| **`rtree_index_info`** | `bbox`, `node` | N-мерная геометрия `RtreeBBox` (корректность, пересечение, охват) и пороги разветвления, недозаполнения и переполнения страниц узлов R-дерева |
| **`savepoint_ops_api`** | `op`, `stack` | Предикаты `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) и семантика вложенной раскрутки стека `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | Таксономия полей `SQLITE_SCANSTAT_*`, сопоставление формы значений `FetchRequest`/`ScanValue` и сброс счётчиков в `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Правила блокировок и переходов семифазной `Phase` (`init`..`done`/`failed`) и отслеживание прогресса строк/индексов в `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), известные идентификаторы приложений и `VersionEngine` для режимов только чтения и записи |
| **`session_api`** | `handle`, `op`, `outcome` | Подключение таблиц в `SessionHandle`, 12 операций-производителей/мутаторов `SessionOp` и вспомогательные функции нормализованного статуса `SessionOutcome` |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), допустимость таблиц с rowid/виртуальных таблиц и правила записи в `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Именование теневых таблиц FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) и R-дерева (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Завершение работы пяти подсистем по `init_order`/`shutdown_order`, отслеживание `ShutdownPhase` и микрошаги `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | Пустые операции и преобразование наносекунд в `SleepRequest`, а также учёт ограничения снизу в `SleepEngine` для `sqlite3_sleep` |
| **`snapshot_api`** | `handle`, `op`, `result` | Упорядочивание и освобождение `SnapshotHandle` по водяным знакам WAL, 6 предикатов `SnapshotOp` и коды `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | Сравнение `SnapshotIsolationHandle` по поколению/cookie WAL и правила уровней `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Отслеживание пикового потребления в `SoftHeapLimit`, события `PressureCallback` и допуск с возвратом памяти/жёстким лимитом в `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | Четырёхсостоянный `SorterState`, дескрипторы сброса на диск `PmaRun` и драйвер автоматического сброса/слияния/дренирования `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Пороговая логика `CompressionDecision` (`too-small`/`store`/`compress`) и вспомогательные методы файлов/каталогов/степени сжатия в `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Правила `CallbackSlot` (`xStep`/`xFinal`/`xValue`/`xInverse`) для обычных и оконных агрегатов, а также учёт активного окна в `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | Счётчики `SQLITE_STMTSTATUS_*` в `StmtCounters`, флаги `busy`/`readonly`/`explain` и исходный/развёрнутый/нормализованный SQL в `SqlView` |
| **`stmt_param_mapping`** | `form`, `mapping` | Таксономия `StmtParamForm` (`?`/`?NNN`/`:name`/`@name`/`$name`) и выделение/разрешение слотов с нумерацией от 1 в `Mapping` |
| **`strcmp_api`** | `compare`, `glob`, `like` | Итеративный `sqlite3_stricmp`, ограниченный `sqlite3_strnicmp`, регистрозависимый `sqlite3_strglob` и `sqlite3_strlike` с экранированием |
| **`subjournal_api`** | `mark`, `record` | Точки отката и усечения точек сохранения в `SubjMark`, а также дисковая длина (`4 + page_size`) и байтовые смещения в `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Метаданные `SubProgram` для триггеров/CTE, ограничения глубины/циклов в `RecursionGuard` и инвалидация таблиц в `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | Согласованность `ColumnInfo`, правила сродства SQLite `affinity_hint` и обёртки поиска `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Страж заморозки до инициализации в `PathSlot` и двухслотовый `TempPathEngine` (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Предикаты безопасности для промышленной эксплуатации в 29-вариантном `TestCtrlOp` (`SQLITE_TESTCTRL_*`) и отслеживание вызовов в `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | Отчёт о покрытии по стратам `CoverageReport`, режимы сравнения `DiffResult`, `StepClock`/`DstLedger`, фаззеры `PropertyMutator` и байтовые векторы |
| **`threadsafe`** | `mode`, `engine` | Кодеки `TsMode` (`single-thread`/`multi-thread`/`serialized`) и политика `ThreadsafeEngine`, допускающая только понижение уровня |
| **`token_kind_api`** | `kind`, `properties` | 13-классовая таксономия SQL `TokenClass` (`meaningful`/`literal`/`comment`) и вспомогательные функции байтовых диапазонов `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | `TokenizerMethod` FTS5 (`xCreate`/`xDelete`/`xTokenize`), флаги режимов `xTokenize` и `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | Конструкторы `SqliteTraceEvent`/`TraceMask`, типизированные записи `TracePayload` и `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | Устаревшие `LegacyHookKind` для `sqlite3_trace`/`sqlite3_profile` и диспетчеризация слотов в `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `TraceEventMask` для `SQLITE_TRACE_*`, проверки на null в `CallbackSpec` и учёт доставленных/отброшенных событий в `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `TriggerTiming` (`BEFORE`/`AFTER`/`INSTEAD OF`), видимость `OLD`/`NEW` в `TriggerEvent` и конструкторы `TriggerSpec` |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Правила восстановления семифазной `TpcPhase` и удаление поджурналов/главного журнала при фиксации нескольких БД в `TpcCoordinator` |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `BeginMode` (`DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`), `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`) и коды `TxnOutcome` |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | Правила `PRIMARY KEY`/`UNIQUE`, пять ссылочных действий `UniqueFkAction` и `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | Свойства `LockStyle` (`POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY`) и определитель стиля блокировок `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Регистрация/отмена в `RegistrationRequest` и отклонение взаимоблокировок с обнаружением циклов в `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `SourceKind` (`table`/`subquery`/`cte`/`vtab`) для `UPDATE ... FROM` и корректность самосоединения в `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), частичные предикаты `ConflictTarget` и построители `UpsertClause` |
| **`utf16_codec`** | `byte_order`, `codec` | Перестановка пар `ByteOrder` (`LE`/`BE`), `encode_u16`/`decode_u16` и вспомогательные функции длины кодовых единиц UTF-16 |
| **`vacuum_into_api`** | `mode`, `spec` | Правила блокировок и конкурентности `VacuumMode` (`in_place`/`into`) и валидация подключённых БД/цели в `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), флаги `SqliteApiValue` (`frombind`/`nochange`/`subtype`) и функции доступа `sqlite3_value_*` |
| **`value_dup_api`** | `handle`, `registry` | Отслеживание времени жизни `DupHandle` и проверки на двойное освобождение `sqlite3_value_dup`/`sqlite3_value_free` в `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | Коды типов SQL в `MemKind`, взаимоисключающие битовые маски владения `MEM_*` и проверки сброса/согласованности `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Чистые структурные инварианты для упорядоченности/заполнения B-дерева, разметки заголовка SQLite, семантики соединений/агрегаций, решёток тегов VDBE и восстановления WAL |
| **`version_api`** | `identity`, `compile_option`, `engine` | Числовое и текстовое форматирование `LibVersion`, регистронезависимый `OptionRegistry` и фасады `sqlite3_libversion`/`compileoption_*` |
| **`vfs_api`** | `entry`, `registry` | Сопоставление при поиске в `VfsEntry` и операции `register`/`find`/`unregister` в `VfsApiRegistry` с повышением VFS по умолчанию |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), области по 32 КиБ и валидация 8-слотовых блокировок `SQLITE_SHM_*` |
| **`view_variants_api`** | `scope`, `spec` | Правила персистентности `ViewScope` (`main`/`temp`/`attached`) и спецификации псевдонимов столбцов / IF NOT EXISTS в `ViewSpec` |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) и допустимость `SELECT *`/PK в `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Поиск правил сортировки по ограничениям в `CollationTable` и функции доступа `sqlite3_vtab_collation` с откатом к `BINARY` |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` из `bHandle`) и состояние диспетчеризации `sqlite3_vtab_in` в `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Проверка обязательных слотов `VtabModuleMethodSet`, определение эпонимных таблиц и проверки согласованности `iVersion` 1–4 |
| **`wal2_mode_api`** | `slot`, `engine` | Роли двухслотового `WalSlot` (`wal-0`/`wal-1`) и ротация с одним писателем и контрольными точками в `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | Размеры заголовков WAL 32Б/24Б, сигнатуры LE/BE, размеры страниц — степени двойки, проверки кадров фиксации и сверка солей |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` и пошаговый план `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Пригодность `TermOp` к индексному поиску (sargability), правила областей курсоров по битовым маскам и равенств соединений в `WhereTerm`, а также статистика термов `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Арифметика `logest` с фиксированной точкой (`from_int`/`mul`/`div`/`add`) и выбор `WhereLoop` по стоимости, кардинальности и доминированию |
| **`win32_vfs_paths`** | `kind`, `prefix` | Win32 `PathKind` (`drive_absolute`/`unc`/`device`/...) и правила префиксов `\\?\` / `\\?\UNC\` при превышении `MAX_PATH` (`>260`) |
| **`window_partition_api`** | `boundary`, `runner` | Сравнение ключей партиций `BoundaryVerdict` (`first`/`continue`/`boundary`) и учёт строк/партиций в `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) и проверки корректности ограничений и проталкивания в `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | `MatrixAffinity` по SQLite §3.1 (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), правила STRICT, приоритет приведения и регистронезависимая функция `classify` |
| **`alter_table_api`** | `restriction` | Таксономия `Rejection` для `ALTER TABLE` (`classify_add_column`/`classify_drop_column`) по ограничениям PK/UNIQUE/NOT NULL/FK и представлений |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, проверки зарезервированных имён `main`/`temp`, а также лимиты схем и регистронезависимый поиск в `AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Двустороннее преобразование кодов `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`), а также жизненный цикл слотов и отклонение подготовки запросов в `AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | Границы 32-битного v1 / 64-битного v2 в `BindBlobSpec`, а также коды статуса `sqlite3_bind_blob` (`0`/`25`/`21`/`18`) и `bound_size` в `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` и поиск по количеству/имени/индексу в `ParamTable` с нумерацией от 1 |
| **`bind_text_v2`** | `spec`, `engine` | Валидация чётного числа байт UTF-8/UTF-16 в `BindTextSpec`, а также привязка слотов и отклонения `sqlite3_bind_text` в `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | Валидация диапазонов v1/v2 в `ZeroBlobSpec`, усечение отрицательных размеров v1 к пустому blob и `ZeroBlobBindEngine` с ограничением `LimitBudget` |
| **`bitvec_api`** | `node`, `bitvec` | Пороги `NodeKind` (`leaf`/`hash`/`internal`) на 512 байт / 4096 бит, а также плотность и повышение при 126 элементах в `Bitvec` |
| **`bitvec_test_api`** | `bitvec`, `harness` | Выровненный по байтам `PagerBitmap` (`get`/`set`/`clear`/`reset`) и тестовый стенд `TestOp` для подсчёта дубликатов, промахов и заполнения |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | Предикаты `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) и проверки переполнения и структурных инвариантов в `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | Флаги `SQLITE_CHANGESETAPPLY_*` (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` и `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Сетевые/форматные коды `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) и `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Потребление включительного диапазона кадров `FrameRange` с нумерацией от 1 и переходы состояний, отставание и доля прогресса в `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`), а также проходы проверки резервных байт и `SQLITE_FCNTL_CKSM_FILE` в `CksmEngine` |
| **`client_data`** | `registry` | Именованные слоты дескрипторов на соединение в `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` и `close` |
| **`collation_policy_api`** | `policy`, `compare` | Правила `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) и побайтовое сравнение `compare` со свёртыванием регистра ASCII и усечением конечных пробелов |
| **`column_origin`** | `info`, `engine` | Проверки производных выражений в `ColumnOriginInfo` и функции доступа `sqlite3_column_{database,table,origin,decltype}` в `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | Подсчёт байт и кодовых единиц LE/BE в `U16ColumnView` и функции доступа `sqlite3_column_text16`/`sqlite3_column_bytes16` в `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | Конечный автомат `CommitPhase`, а также двухфазная фиксация (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), откат и сброс в `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) и регистронезависимый поиск флагов `SQLITE_*` |
| **`create_table_default_cols`** | `implicit`, `infer` | Правила неявных псевдонимов `rowid`/`_rowid_`/`oid`, а также вывод столбцов `CREATE TABLE ... AS SELECT` и разрешение коллизий суффиксом `_N` |
| **`cross_db_ref_api`** | `reference`, `resolver` | Проверки квалификации и зарезервированных схем в `CrossDbTableRef` и разрешение `main → temp → attached` в `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, заголовок/разделитель/кавычки) и вывод `CREATE TABLE x(c0 TEXT, ...)` в `infer_schema` |
| **`cursor_hint_codes`** | `flag`, `hint` | Битовые флаги `BTREE_*` (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) и коды подсказок `CursorHint` (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Проверки null/указателей в `FileObjectHandle` и поиск `sqlite3_database_file_object` по схемам в `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | Метаданные схем `main`/`temp`/присоединённых БД в `DbHandle` и функции доступа `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` |
| **`db_release_memory_api`** | `lookaside`, `engine` | Выделение и дренирование фиксированных сегментов `Lookaside` и освобождение памяти lookaside и кэша страниц в `DbReleaseEngine` (`sqlite3_db_release_memory`) |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Проверки страницы 1 / NULL в `DbPageRow` и вердикты записи для режима только для чтения, `writable_schema` страницы 1 и активной транзакции в `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | Проверки структуры `CREATE` в `DeclarationText` и кэш принятия/отклонения `sqlite3_declare_vtab` в `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | Длины `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) и правила `DefaultForm` для литералов и выражений в `ADD COLUMN` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Момент проверки `FkMode` (`IMMEDIATE`/откладываемый) на операторе или при фиксации и учёт ожидающих/устранённых нарушений для безопасности фиксации в `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Двустороннее преобразование `BindDestructorKind` (`SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom`) и счётчики вызовов в `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) и разрешение идентификатора с откатом к устаревшей строке в `resolve` (с отклонением в `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | Дедупликация `KeepList`, `recommended_safe_keep` и разбиение на сохраняемые и удаляемые модули в `DropPlan` (`build_plan`) |
| **`eqp_node_emitter`** | `node`, `render` | Безопасная к циклам глубина и запросы дочерних узлов в `EqpNode`/`EqpTree`, а также рендеринг с отступами `\|--` в `render_line`/`render_all` |
| **`exec_row_callback`** | `row`, `verdict` | Проверки арности и корректности в `ExecCallbackRow` и отображение ненулевых возвратов в `SQLITE_ABORT` (`4`) в `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`, `formatter` | Построители восьмистолбцовых строк `ExplainOpcodeRow` (`p1`–`p5`, необязательный комментарий) и форматирование строк оболочки с вертикальной чертой в `format_row` |
| **`expr_const_folding`** | `level`, `classify` | Четырёхуровневая полурешётка пересечения `ConstLevel` (`variable`..`compile_const`), ограничение детерминированных функций и вынесение из цикла по строкам |
| **`expr_decorrelation`** | `position`, `eligibility` | Формы полусоединения, антиполусоединения и скалярных подзапросов в `SubqueryPosition` и допустимость `classify` в `ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | Маркировка `ExprKey` (`column`/`expression`) и классификация обычных, смешанных и чисто выраженческих индексов в `ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | Таксономия 32 операторов `ExprOp`, 11 уровней приоритета SQLite (`1..11`) и ассоциативность `left`/`right`/`non` |
| **`extended_codes`** | `state`, `engine` | Переключатель `ExtendedCodeState` и маскирование до первичного 8-битного кода либо сквозная передача полного кода в `sqlite3_extended_result_codes`/`project_code` |

#### Флаги VFS и однофайловые каталоги `a..c` {#vfs-flags-and-a-c-catalogues}

| Группа | Охваченные каталоги | Поверхность |
| --- | --- | --- |
| **Флаги VFS уровня L0** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, классы размеров атомарной записи `SQLITE_IOCAP_*`, переходы `SQLITE_LOCK_*` по §7.4, 8-слотовые `SQLITE_SHM_*` / округление до 32 КиБ и битовые маски `SQLITE_SYNC_*` |
| **Агрегаты, привязка параметров и фильтры Блума** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | Слоты `sqlite3_aggregate_context`, хуки `xStep`/`xFinal`/`xValue`/`xInverse`, монотонный `AUTOINCREMENT`, валидация дескрипторов резервного копирования, API количества/индекса/имени/деструктора указателей/очистки параметров и эвристики вероятности ложных срабатываний (FPR) фильтра Блума |
| **Балансировка B-дерева, операции поиска и задержки при занятости** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 инвариантов B-дерева, выбор стратегии `balance_quick`/`deeper`/`nonroot`, инверсии поиска `EQ`/`GE`/`LE`/`GT`/`LT`, 12-шаговое расписание повторных попыток при занятости и фильтры виртуальной таблицы `carray()` |
| **Переключатели и размеры PRAGMA** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | `application_id` в формате BE по смещению 68, правило пустой БД для `auto_vacuum`, шлюз планировщика `automatic_index`, `cache_size` в `-2000` КиБ / страницах, свёртывание регистра ASCII в `LIKE`, `SQLITE_CORRUPT` в `cell_size_check` и доступность `compile_options` |
| **Выражения SQL, столбцы и конфликты** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | Трёхзначная логика `BETWEEN`/`CHECK` (`275`), формы `CASE`, `char`/`unicode`/`hex`/`unhex`, приведения количества/decltype/происхождения/типа столбцов, `UNION`/`INTERSECT`/`EXCEPT`, пропуск NULL в `concat_ws` и действия `ON CONFLICT` |

#### Однофайловые каталоги `d..j` {#d-j-single-file-catalogues}

| Группа | Охваченные каталоги | Поверхность |
| --- | --- | --- |
| **Интроспекция соединения, ошибки и освобождение памяти** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | Фазы `sqlite3_data_count`, сброс грязных страниц `cacheflush`, имена файлов схем и причины режима только чтения, освобождение памяти на соединение, защиты записи `dbpage`, 13 кодов `SQLITE_DBSTATUS_*`, байтовые смещения ошибок и таблицы `errstr`, а также времена жизни `sql`/`expanded_sql`/`normalized_sql` |
| **Переключатели PRAGMA, режимы журнала и инкрементальный vacuum** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | Обнаружение изменений `data_version`, контроль фиксации `foreign_keys` / `defer_foreign_keys`, фрагментация `freelist_count` и рекомендации по vacuum, ограничители шагов `incremental_vacuum(N)`, шесть профилей `journal_mode`, планирование переходов с эксклюзивной блокировкой и усечение `journal_size_limit` |
| **DDL/DML, внешние ключи, представления и действия при конфликтах** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | Парсер объявленных типов `(N, M)` с насыщением при >19 цифрах, множества сохранения `sqlite3_drop_modules`, проверки `DROP VIEW [IF EXISTS]`, 7-фазный порядок записи триггеров/внешних ключей, строки `PRAGMA foreign_key_check` и глаголы конфликтов `INSERT OR` (`1..5`) |
| **Выражения, подсказки планировщика, литералы и хеширование идентификаторов** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Единицы и модификаторы даты/времени, аффинность выражений по §4.2 и приоритет `COLLATE`, стратегии материализации подзапросов `IN`, классификация литералов REAL и INTEGER, регистронезависимая `HashTable`, подсказки `INDEXED BY`/`NOT INDEXED` и битовые маски подсказок сканирования |
| **Функции SQL, агрегаты JSON, FTS5 и виртуальные таблицы** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | Спецификаторы `printf`/`format` `%q`/`%Q`, 13 вспомогательных обратных вызовов FTS5 и рендеринг совпадений `offsets()`, значения по умолчанию и направления `generate_series`, сведение `LIKE`/`GLOB` к префиксным диапазонам, трёхзначная `iif()` и аккумуляторы `json_group_array`/`json_group_object` с подтипом `'J'` |

#### Однофайловые каталоги `j..r` {#j-r-single-file-catalogues}

| Группа | Охваченные каталоги | Поверхность |
| --- | --- | --- |
| **JSON1, ключевые слова, операторы SQL и вспомогательные функции NULL/чисел** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | Правила JSON merge-patch по RFC 7396, 8-столбцовый обходчик `json_each`/`json_tree`, 147 ключевых слов SQLite, валидация `LIKE ESCAPE`, защита от переполнения `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, приведения аффинности NUMERIC и разбор десятичных/`0x`/`0b`/экспоненциальных литералов |
| **Правила сортировки, упорядочивание, байтовые длины и встроенные функции ГПСЧ** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | Свёртывание регистра ASCII `NOCASE` и разделение политик ICU, сериализованные ширины `octet_length()` (включая `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` и границы индексов столбцов, поток автоинициализации/переинициализации `sqlite3_randomness`, а также ограничение диапазона `random()`/`randomblob(n)` |
| **Шлюзы PRAGMA, переключатели и политики долговечности** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | Перезапись переименований `legacy_alter_table`, формат схемы `1..4`, WAL без SHM и отложенные переключения `locking_mode`, `analysis_limit`, отложенные переключения `foreign_keys`, битовые маски `optimize`, шлюзы `query_only` с `SQLITE_READONLY` (`8`), уровни `synchronous` `OFF`..`EXTRA` и правила WAL для `read_uncommitted` |
| **Память, кэш страниц, mmap, регулировка резервного копирования и отложенная запись** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Раздельные пулы lookaside малого/большого размера, округление до размера страницы и потолки `mmap_size`, регулировка темпа и оценка оставшегося времени (ETA) для `sqlite3_backup_step`, расчёт размера `cache_size` в `-2000` КиБ, проверки степени двойки для `page_count` (`512..65536`) и бюджеты асинхронной отложенной записи по алгоритму корзины токенов |
| **Флаги открытия/подготовки, мьютексы, тики прогресса и режимы только для чтения** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 классов `SQLITE_MUTEX_*`, 11 флагов `SQLITE_OPEN_*` и проверки конфликтов, обходчик хвоста многооператорного SQL с комментариями и пробелами, флаги закрепления `SQLITE_PREPARE_*`, тики `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 расширенных кодов `SQLITE_READONLY_*` и разрешение резервного режима `-shm` только для чтения |

#### Однофайловые каталоги `r..z` {#r-z-single-file-catalogues}

| Группа | Охваченные каталоги | Поверхность |
| --- | --- | --- |
| **Триггеры, PRAGMA, долговечность и настройки temp/WAL** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Шлюзы глубины рекурсивных триггеров и `SQLITE_TOOBIG` (`18`), инвалидация `u32` schema-cookie, режимы `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), риски `synchronous` в WAL/журнале отката, разрешение `temp_store`, миграции `user_version` по смещению 60, планы усечения `VACUUM` и `wal_autocheckpoint` на 1000 кадров |
| **Жизненный цикл операторов, scanstatus, телеметрия и состояние транзакций** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 опкодов `SQLITE_SCANSTAT_*` и 9 опкодов `SQLITE_STMTSTATUS_*`, проверки `stmt_busy`/`expired`/`isexplain`/`readonly`, классы errno POSIX/Windows, 64-битные счётчики изменений с 32-битным насыщением, маски `SQLITE_TRACE_*`, повышения `txn_state` по нескольким схемам и области видимости `update_hook` |
| **Планировщик, статистика, подзапросы, сортировщики и подпрограммы VDBE** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | Снимки до/после `RETURNING`, обратные сканирования `ASC`/`DESC`, проходы сброса на диск и K-путевого слияния сортировщика, строки и blob-выборки `sqlite_stat1`/`sqlite_stat4`, баланс приостановки/возобновления сопрограмм, стратегии разворачивания/материализации/сопрограмм, блокировщики усечения `DELETE`, разворачивание `UNION ALL` и стеки подпрограмм VDBE |
| **Значения, кодировки, строители, функции SQL и параметры URI** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | Хук `regexp(pat, subj)`, подтипы `'J'`/`'B'` и `SUBTYPE_NOCHANGE`, типы сериализации записей `0..13+`, строитель `sqlite3_str` UTF-8/`TOOBIG`, `string_agg`, строгий разбор `Int64` и параметров URI, `unixepoch()`, валидация UTF-8 по RFC 3629, теги аудита `frombind` и типизированное сопоставление `value_pointer` |
| **Конфигурация C-API, авторизация, снимки, часы/ГПСЧ VFS и zeroblob** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 кода действий авторизатора, устаревшие обёртки разделяемого кэша и мягкого лимита кучи, сравнение солей снимков WAL, 20 переключателей `SQLITE_DBCONFIG_*` (`1000..1019`), форматирование версии `3045002`, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep` и области материализации `zeroblob` |
| **Протоколы виртуальных таблиц, опкоды управления файлами и барьеры SHM** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 операций `SQLITE_INDEX_CONSTRAINT_*`, режимы `DISTINCT` `0..3`, потоковые `vtab_in_first`/`_next`, решения пропуска `vtab_nochange`, перегрузки `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, классификация `xUpdate`, 40 опкодов `SQLITE_FCNTL_*` и барьерное ограждение `MoSeqCst` для `xShmBarrier` |

## Наблюдаемость {#observability}

`core.database.sqlite.native.observability` предоставляет автономные примитивы телеметрии в четырёх модулях: `metric` (`MetricObsCounter`, `MetricObsGauge` и гистограмма с корзинами задержек `MetricObsHistogram` с кумулятивными счётчиками и оценками квантилей), `registry` (`MetricRegistry` и `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` и `SqliteOtlpExporter` через `otlp_export`) и `span` (`TraceCtx`, `TracingSpan` и `BufferingSink`). Автоматическая генерация интервалов `core.tracing` и счётчиков `core.metrics` на уровнях L0–L7 пока не подключена к путям выполнения движка.

## Реестр каталогов {#catalogue-inventory}

В дополнение к восьми слоям выполнения loom включает широкий набор модулей
*каталогов* — чистых описаний данных и предикатов для функциональной поверхности
SQLite. Каждый каталог кодирует одну хорошо известную возможность (pragma, точку
входа C-API, встроенную функцию SQL или семейство опкодов) в виде типизированных
сумм, классификаторов и чистых вспомогательных функций, чтобы слои планировщика,
VDBE и API могли ссылаться на них напрямую, а наборы тестов соответствия могли
фиксировать конкретные коды и значения по умолчанию.

Каталоги сгруппированы по темам:

| Тема | Характерные модули |
|------|--------------------|
| **Поверхность C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **Операторы SQL и встроенные функции** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Интерфейсы виртуальных таблиц** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Примитивы планировщика и VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Внутреннее устройство пейджера, WAL и B-дерева** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Сессия, changeset и RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **Расширения JSON1, FTS5 и R-tree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Кодировки, значения и порядок сортировки** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **Поверхность DDL и DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Диагностика и интроспекция** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Дополнительные каталоги API и среды выполнения** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

Строитель строк SQLite подсчитывает байты. Если добавление должно превысить его
предел, строитель сохраняет предыдущее содержимое и сообщает `SQLITE_TOOBIG`.
Дальнейшие добавления сохраняют эту ошибку до вызова `reset`. Это относится как
к добавлению текста, так и к повторяющемуся добавлению отдельных байтов.

Используйте `finish_bytes`, чтобы забрать во владение список байтов, включая
встроенные NUL или недопустимую последовательность UTF-8. Используйте `finish`,
чтобы прочитать текстовый результат. Он проверяет накопленные байты и возвращает
`FErr(SQLITE_MISMATCH)` при недопустимом UTF-8.

## Послойный реестр файлов {#layer-by-layer-file-inventory}

| Слой | Ключевые файлы |
|------|----------------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Соглашения об именовании {#naming-conventions}

Авторы каталогов придерживаются небольшой, но строгой дисциплины именования,
которая сохраняет граф импортов чистым и предотвращает случайное затенение типов
стандартной библиотеки:

1. **Зарезервированные имена — никогда не переиспользовать как тип каталога.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, а также конструкторы
   вариантов `Ok`, `Err`, `Some`, `None`. Объявление `public type Result is
   | RNull | RText` внутри каталога тихо затеняет `core.Result<T, E>` для
   любого соседнего модуля, импортирующего оба, а сообщение об ошибке ниже по
   цепочке звучит как `"Unknown variant constructor 'Ok'. Available variants: [RNull, RText]"` —
   такое легко пропустить. Используйте имя с префиксом проекта, например
   `JournalSizeResult`, `OctetLengthResult`, `CacheflushResult`.
2. **Имена модулей — в единственном числе, snake_case, ≤ 24 символов.**
   Предпочитайте форму `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`), если модуль отражает интерфейс C-API, или
   `<feature>_<piece>` (`json_group_array_fn`, `wal_frame_layout`), если он
   отражает конкретную функциональность.
3. **Варианты — с доменным префиксом.** Перечисление `Mode`, способное
   сосуществовать с другим `Mode` из соседнего модуля, получает префиксированные
   варианты: `LmNormal` / `LmExclusive` для `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` для `journal_mode_pragma_api.JournalMode`.
4. **Имя подмодуля `mod_`**, когда естественное имя (`mod`, `module`, `iter`,
   `next`) конфликтует с ключевым словом Verum или протоколом стандартной
   библиотеки — см. `concat_ws_fn.fn_`, `format_fn.spec_`.

Защитная проверка CI обходит дерево каталогов при каждом запуске и падает при
переопределении любого зарезервированного имени.

## Сборка и покрытие {#build-coverage}

| Поверхность | Покрытие |
|-------------|----------|
| Каталоги / типизированный интерфейс | Типизированные модули каталогов на всех 8 слоях движка покрыты проверками `@test: typecheck-pass` |
| Тесты соответствия во время выполнения | Дымовые проверки времени выполнения, охватывающие `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr` и `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Дифференциальный корпус против C-SQLite | Кросс-реализационные SQL-фикстуры (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`), проверяемые в сравнении с эталонным C-SQLite |
| Бенчмарки производительности | Набор макро-бенчмарков запросов к базам данных |
| Верификация | `@verify` доказывает баланс B-дерева и инварианты заголовка WAL |

## Гигиена сборки {#build-hygiene}

Две защитные проверки CI контролируют наиболее критичные инварианты:

1. **Гигиена именования.** Проверка CI обходит `core/database/sqlite/native/`
   и падает, если какой-либо каталог объявляет `public type X is …` для любого
   имени из множества `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot,
   Ok, Err, Some, None}` — все они живут в stdlib и при переопределении
   вызывают тихое затенение.

2. **Детерминизм кодогенерации VBC.** Проверка CI запускает два дочерних
   процесса `vtest` на фиксированной фикстуре и проверяет побайтовую
   идентичность сигнатур `(код выхода, stderr)`. Двухпроцессная схема выбрана
   намеренно — каждый дочерний процесс получает свежее зерно (seed) хеш-таблицы,
   поэтому любая вновь внесённая неупорядоченная итерация в конвейере
   кодогенерации сразу срывает тест.

## Известные ограничения {#known-limitations}

* **Многостраничный цикл пейджера (round-trip)** — `memdb_pager_roundtrip.vr`
  объявлен с `@test: typecheck-pass`, а не `run-*`: многостраничный цикл не
  завершается в зафиксированном контрольном запуске. Проверка типов заняла менее
  секунды, однако выполнение не выдало никакого вывода в течение трёх минут,
  включая первый `print` в `main`. Причина не установлена; само по себе это
  не доказывает наличия узкого места в пейджере или росте коллекций.

  Отдельный контрольный запуск `List<Byte>.push` на 512 000 элементов завершился
  за единицы секунд. Воспроизвести сравнение можно командами:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Это зафиксированные контрольные замеры, а не гарантия производительности.
  Одностраничный контрольный тест `page_roundtrip.vr` завершился успешно; он не
  подтверждает покрытие многостраничных сценариев.

* **`PosixVfs`** — реэкспортирует `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}`, опирающийся на `core.sys.common` и платформенные привязки системных вызовов/`libSystem` (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` хранит помеченные путями области в локальной памяти процесса; совместное использование WAL-индекса между независимыми процессами через файловый `mmap` ОС недоступно.

* **Паритет формата файлов с C-SQLite** — диагностический стенд открывает
  файлы SQLite 3.x через путь VFS, тогда как полная сквозная совместимость
  `parse_header → schema_walker → SELECT` на произвольных внешних файлах
  SQLite остаётся частичной.

* **Приведение параметров `&[T]` в интерпретаторе VBC** — при написании
  низкоуровневых мостов к системным вызовам под Уровнем 0 отдавайте
  предпочтение `&Byte` + указателям с явной длиной вместо глубоко вложенных
  приведений срезов `&[Byte]`, если возникают ограничения рекурсии.

* **Межмодульные методы `implement`-блоков в stdlib.** Функция
  `compile_module_items_lenient` в кодогенераторе VBC может молча пропускать
  методы `implement`-блоков, чьи тела ссылаются на межмодульные функции,
  отсутствующие в области видимости на стороне вызова. Пропущенные методы
  проявляются при загрузке модуля в виде предупреждений вида

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Обходной путь: добавьте отсутствующий модуль в список `mount` потребителя
  (например, `mount core.database.sqlite.native.l5_sql.{parse_one}` наряду с
  `mount core.database.sqlite.native.l7_api.*`).

## См. также {#see-also}

- [`Loom — подробный разбор движка SQLite`](./database-sqlite-architecture) —
  послойный разбор восьмиуровневого стека от L0 (VFS) до L7 (публичный API),
  фактические контракты на каждой восходящей границе и поверхность каталогов,
  расположенная рядом с движком.
- [`core.database.postgres`](./database-postgres) — драйвер PostgreSQL v3 на
  чистом Verum: SCRAM-SHA-256, расширенный протокол, аффинная `PgTransaction`,
  отмена запросов, LISTEN/NOTIFY, потоковая передача COPY.
- [`core.database.mysql`](./database-mysql) — драйвер бинарного протокола
  MySQL 8.0 на чистом Verum: `caching_sha2_password`, подготовленные инструкции
  `COM_STMT_PREPARE`, аффинная `MysqlTransaction`.
- [`stdlib/encoding`](/ru/docs/stdlib/encoding) — модуль, в котором находится кодек varint.
- [`stdlib/runtime`](/ru/docs/stdlib/runtime) — примитивы дерева супервизии,
  используемые актором пейджера.
- [`stdlib/mem`](/ru/docs/stdlib/mem) — арена CBGR, обеспечивающая работу кэша страниц.
