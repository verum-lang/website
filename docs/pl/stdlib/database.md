---
sidebar_position: 41
title: 'core.database — szkielet bazodanowy Spindle i natywny SQLite ("loom")'
description: "Spindle — zunifikowany, wielobackendowy szkielet bazodanowy Verum (SQLite, PostgreSQL, MySQL) z niezależnymi od dostawcy protokołami, transakcjami afinicznymi, pulowaniem połączeń oraz wbudowanym silnikiem SQLite w czystym Verum („loom”)."
status: partial
status_detail: "Pierścień 5 (domain). Wspólne zestawy arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff i types, a także sqlite/{error, pool, typed_database}, zestawy natywnych warstw SQLite L0–L7 (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) i podsystemów (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api) oraz zestawy wire, uwierzytelniania, kodeków, pool, typed_database, row, notify, sesji, asynchronicznego połączenia/copy/typed-database i replikacji logicznej MySQL/PostgreSQL mają pokrycie w interpreterze w core-tests/database; wielobackendowe ścieżki sieciowe na żywo oraz parytet natywnego AOT pozostają częściowe."
locale: "pl"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/pl/docs/stdlib/database"
---

# `core.database` — szkielet bazodanowy Spindle {#core-database-spindle-database-framework}

**Pierścień 5 (`domain`) — Zunifikowany, wielobackendowy szkielet bazodanowy i wbudowany silnik SQLite**

`core.database` to **Spindle**, zunifikowany, wielobackendowy szkielet
bazodanowy języka Verum. Organizuje on niezależne od dostawcy protokoły oraz
trzy backendy bazodanowe napisane w czystym Verum w jednej przestrzeni nazw:

| Moduł | Rola | Dedykowany przewodnik |
|---|---|---|
| `core.database.common` | Protokoły niezależne od dostawcy (`Adapter`, `Connection`, afiniczny typ `Transaction`, `Pool` ze stowarzyszonym `type Mode`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — importuj przez `mount` z podmodułów `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Omówione poniżej |
| `core.database.sqlite` | Wbudowany silnik SQLite 3.x w czystym Verum (nazwa kodowa **loom**, w przestrzeni `core.database.sqlite.native`) | [Loom — szczegółowa architektura silnika SQLite](./database-sqlite-architecture) |
| `core.database.postgres` | Sterownik protokołu sieciowego PostgreSQL v3 w czystym Verum (bez `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Sterownik protokołu binarnego MySQL 8 w czystym Verum (bez `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

Niniejsza strona dokumentuje zarówno abstrakcje międzybackendowe **Spindle**
(pule połączeń, uchwyty uprawnień, ponawianie operacji, migracje i parytet
między dostawcami), jak i API wbudowanego silnika **loom** (`core.database.sqlite.native`).

## Wybór backendu {#choosing-a-backend}

| Backend | Ścieżka importu (`mount`) | Model wdrożenia | Typ błędu |
|---|---|---|---|
| **SQLite („loom”)** | `core.database.sqlite` | Wbudowany silnik wewnątrzprocesowy w czystym Verum (bez C / `libsqlite3`) | `SqliteApiDbError` (mapowany na `DbError` na granicy Spindle) |
| **PostgreSQL** | `core.database.postgres` | Sieciowy protokół przewodowy PostgreSQL v3 (`PgAdapter` / `PgPool`, bez `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Sieciowy protokół binarny MySQL 8 (bez `libmysqlclient`) | `DbError` |
| **Kod niezależny od backendu** | `core.database.common.*` | Generyczny względem protokołów `Adapter` / `Connection` / `Pool` | `DbError` |

## Szybki start {#quick-start}

Otwórz wbudowaną bazę SQLite („loom”) w pamięci z uprawnieniami DDL, utwórz tabelę, wstaw wiersz i odczytaj go zapytaniem:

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

## Wbudowany silnik SQLite („loom”) {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — o nazwie kodowej **loom** — to napisana w czystym
Verum reimplementacja SQLite 3.x w ramach Spindle. Nie zawiera ani linijki kodu w C;
każda warstwa, od wirtualnego systemu plików po interpreter VDBE, jest napisana w Verum
i wykorzystuje alokator aren z biblioteki standardowej, asynchroniczne środowisko wykonawcze
oraz drzewo nadzoru do orkiestracji.

Silnik loom powstał, ponieważ implementacja SQLite w C zakłada jednowątkowy/jednoprocesowy
świat w stylu POSIX — osadzenie go bezpośrednio w środowisku wykonawczym Verum daje nam:

- **Współbieżność strukturalną.** Moduł stronicowania (pager) jest aktorem nadzorowanym
  przez drzewo nadzoru biblioteki standardowej; zadania kontrolera punktów kontrolnych
  (checkpointer), zapisu WAL oraz kursorów działają pod kontrolą tego samego mechanizmu
  czasu życia co każdy inny podsystem Verum.
- **Pamięć podręczną stron opartą na arenie.** Strony rezydują w arenie CBGR z
  generacyjnymi znacznikami epok, dzięki czemu zabłąkany kursor użyty po restarcie
  modułu stronicowania kończy działanie bezpiecznym błędem zamiast zwracać nieaktualne bajty.
- **Niezmienniki sprawdzane maszynowo.** Równoważenie B-drzewa, sumy kontrolne
  nagłówków WAL oraz spójność slotów stron są opatrzone kontraktami `@verify`,
  które warstwa SMT rozstrzyga podczas budowania.
- **Testowalność.** `MockVfs` z wstrzykiwaniem błędów implementuje ten sam protokół
  `VfsProtocol` co produkcyjny `PosixVfs`, dzięki czemu deterministyczne testowanie
  symulacyjne (DST) względem prawdziwego SQLite jest pierwszorzędnym trybem testowym.

## Architektura {#architecture}

Baza kodu jest podzielona z góry na dół na osiem warstw (od L0 — VFS do L7 — publiczne API)
z jedną zasadą: każda warstwa zależy wyłącznie od warstw poniżej niej. Szczegółowe omówienie
w dokumencie [`Loom — szczegółowa architektura silnika SQLite`](./database-sqlite-architecture)
analizuje poszczególne warstwy osobno; poniższy diagram przedstawia widok z lotu ptaka.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Sesja: SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL: lekser, parser, resolver, planer, generator kodu"]
    L4["L4 VDBE: rejestrowa maszyna wirtualna SSA"]
    L3["L3 B-drzewo: kursory, układ stron, równoważenie"]
    L2["L2 Rekord: varint, powinowactwo typów, kolacja"]
    L1["L1 Stronicowanie: aktor, pamięć podręczna stron, WAL + dziennik wycofywania"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Osie ortogonalne:

| Oś | Zakres odpowiedzialności |
|------|---------|
| **S** — Nadzór (Supervision) | Drzewo nadzoru nad modułem stronicowania i kontrolerem punktów kontrolnych; propagacja błędów przez `core.runtime.supervisor` |
| **O** — Obserwowalność (Observability) | Przedziały `core.tracing` wokół każdej warstwy; liczniki / histogramy `core.metrics` |
| **V** — Weryfikacja (Verification) | Uściślenia `@verify` + niezmienniki B-drzewa / WAL rozstrzygane przez SMT |
| **T** — Testowanie (Testing) | Deterministyczne testowanie symulacyjne (DST), fuzzing oraz testy różnicowe względem C-SQLite |

## Ponowne wykorzystanie biblioteki standardowej {#stdlib-reuse}

Silnik loom celowo *nie* jest odizolowanym silosem. Wykorzystuje on:

| Prymityw biblioteki standardowej | Zastosowanie |
|------------------|-------|
| `core.encoding.varint` | Kodowanie varint z SQLite (nagłówki rekordów, identyfikatory wierszy) |
| `core.collections.list`, `core.collections.map` | Własnościowe bufory stron, magazyn wierszy i wyszukiwanie numerów stron w pamięci podręcznej stronicowania |
| `core.sys.common` + platformowe `core.sys.{linux, darwin, windows}` | Platformowe operacje wejścia/wyjścia na plikach, blokady doradcze oraz `fsync` / `fdatasync` wewnątrz `l0_vfs` |
| `core.database.sqlite.native.observability` | Wbudowany `MetricRegistry` i eksporter w formacie JSON-lines |

## Otwieranie bazy danych {#opening-a-database}

`Database.from_connection(connection)` przejmuje własność otwartego obiektu `SqliteNativeConnection`, zachowując jego tryb dostępu oraz wszelkie aktywne transakcje.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Trzy poziomy uprawnień — tylko odczyt / odczyt-zapis / administrator (DDL).
    // Operacje DDL (`CREATE TABLE`) wymagają `open_admin()` (`ConnectionMode.CmAdmin`).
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

### Poziomy uprawnień {#capability-levels}

| Tryb | Może wykonać SELECT | Może wykonać INSERT / UPDATE / DELETE | Może wykonać CREATE / DROP / ALTER |
|------|------------|------------------------------|---------------------------|
| `ConnectionMode.CmRead` | Tak | — | — |
| `ConnectionMode.CmWrite` | Tak | Tak | — |
| `ConnectionMode.CmAdmin` | Tak | Tak | Tak |

Próba wykonania operacji DDL (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)
bez `CmAdmin` kończy się niepowodzeniem przed wykonaniem w VDBE z błędem
`SqliteApiDbError.DbAuthDenied`; próby zapisu na połączeniach `CmRead` są
odrzucane podczas zapisu zwrotnego (`publish_rows`) z błędem
`SqliteApiDbError.DbReadonly`, zanim zatwierdzona zostanie jakakolwiek mutacja wiersza.

## L7 — publiczne API {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Afiniczny uchwyt transakcji — zob. sekcję Transakcja poniżej.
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

    public fn close(self);                                        // afiniczne skonsumowanie
}
```

### Afiniczny typ `Transaction` {#affine-transaction}

`SqliteTransaction` jest zadeklarowany jako `affine`: dopuszcza **co najwyżej jedno
użycie konsumujące**. Deklaracja ta nie wymusza konsumpcji przed wyjściem z zakresu.
Silniejszy lokalny obowiązek konsumpcji wyrażają `linear` lub `@must_consume`;
niniejsze uchwyty transakcji nie posiadają żadnego z nich. Zob.
[liniowość](/pl/docs/language/linearity).

Wywołujący muszą jawnie zakończyć ręcznie otwartą transakcję za pomocą
`commit_tx` lub `rollback_tx` i obsłużyć zwrócony błąd. Jest to wymóg dotyczący
sposobu użycia API, a nie gwarancja wywnioskowana z modyfikatora `affine`. Wczesny
powrót, panika lub anulowanie mogą ominąć wywołanie kończące. Automatyczne wycofanie
i zwolnienie zasobów na tych ścieżkach nie są gwarantowane dla obu backendów
wykonawczych. Skonsumowanie tokena nie dowodzi również, że operacja bazodanowa
zakończyła się sukcesem: wywołanie kończące może zwrócić błąd po przejęciu własności.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // migawka głębokości transakcji do weryfikacji spójności
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Obrona w głąb: `commit_tx` sprawdza głębokość transakcji połączenia
(sterowaną przez każdy odpowiednik komunikatu `ReadyForQuery` po stronie serwera) i
odmawia wykonania, jeśli pozostał niedomknięty punkt zapisu (savepoint) — zgłasza
`DbMisuse(...)` zamiast dopuścić do uszkodzenia stanu transakcji.

### Transakcje zakresowe {#scoped-transactions}

`Database.with_transaction(work)` przejmuje własność otwartego połączenia i zwraca je wraz z wynikiem. Rozpoczyna transakcję odroczoną (deferred). `with_transaction_immediate(work)` rozpoczyna transakcję natychmiastową (immediate). Jeśli transakcja jest już otwarta, wywołujący otrzymuje to samo połączenie oraz błąd `DbMisuse`. Poprzednio otwarta transakcja pozostaje aktywna.

Zaimplementuj protokół `SqliteTransactionWork`, zadeklaruj jego typ stowarzyszony `Output` oraz zaimplementuj `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. Wynik może przenosić dane własnościowe lub referencję dostarczoną przez wywołującego, która żyje dłużej niż sama transakcja.

Podczas działania `run`, `session.execute(&sql)` wykonuje kod SQL na oryginalnym połączeniu. `session.query_all(&sql)` odczytuje własnościowe wiersze, a `session.inspect(observer)` wypożycza bazę danych synchronicznemu obserwatorowi zwracającemu `Result<(), SqliteApiDbError>`. Operacja otaczająca posiada wyłączną kontrolę nad transakcją. Wywołanie `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` lub `RELEASE` przez `session.execute` zwraca `DbMisuse`.

Sesja transakcyjna zamyka się przed zwróceniem połączenia. Zachowana sesja przy późniejszym użyciu zwraca `DbMisuse`. Wynik `Ok` zatwierdza zmienione wiersze. Błąd zatwierdzania jest zwracany do wywołującego. Wynik `Err` wycofuje zmiany wierszy i zachowuje błąd z operacji. Zmiany schematu, takie jak `CREATE TABLE`, przetrwają wycofanie w katalogu w pamięci połączenia natywnego.

To wywołanie zwrotne tworzy tabelę i zapisuje płatność. Wywołujący używa zwróconego połączenia, aby odczytać zatwierdzoną kwotę równą `41`.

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

### Kopia zapasowa online {#online-backup}

`backup_to_path_in_one_go` kopiuje zatwierdzone strony SQLite, zamyka plik
docelowy i ponownie otwiera ukończony plik. Zwraca otwarty obiekt `Database` lub
błąd powstały podczas kopiowania, finalizacji, zamykania bądź ponownego otwierania.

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

Aby wykonać kopiowanie ograniczone porcjami, `backup_init_to_path(&source, path)` otwiera plik docelowy.
`backup_init_into(&source, destination)` przyjmuje istniejącą bazę danych z prawem zapisu.
Zwrócona afiniczna struktura `BackupSession` przejmuje własność tego celu. Do każdego
wywołania `backup_step` należy przekazać to samo połączenie źródłowe. Użyj `from_n_pages(n)`,
aby zażądać porcji. Zero oznacza brak pracy, a wartość ujemna żąda wszystkich pozostałych stron.
`session.page_count()` oraz `session.remaining()` raportują postęp w stronach.

Udany krok końcowy zapisuje przygotowane strony, zmienia rozmiar pliku docelowego do
rozmiaru źródła, sprawdza jego rozmiar fizyczny i stosuje skonfigurowaną dla celu
politykę synchronizacji. Po tych operacjach zwraca `BoDone`. Błąd wejścia/wyjścia zwraca
`BoFailed`. Zarówno `backup_finish`, jak i `backup_abandon` przekazują własność celu z powrotem
wywołującemu. Przerwana sesja może zawierać niepełne strony. Jej plik pozostaje zablokowany
na wyłączność aż do zamknięcia zwróconego obiektu docelowego. `Database.close()` opróżnia
oczekujące strony i zwalnia leżący u podstaw uchwyt. Zwraca typ jednostkowy (`()`). Błąd
wejścia/wyjścia podczas finalizacji może pozostawić plik docelowy zapisany częściowo.

Funkcje pomocnicze otwierające pliki używają stron o rozmiarze 4096 bajtów. Źródło musi
korzystać z dziennika wycofywania (rollback journal), a rozmiar strony w jego nagłówku musi
zgadzać się z modułem stronicowania. Należy używać tej samej nazwy ścieżki, której SQLite
używa dla każdej bazy danych i jej dzienników. Krok kopiowania utrzymuje współdzieloną blokadę
SQLite na źródle. Między krokami zmiana liczby stron lub licznika zmian w nagłówku SQLite
restartuje kopiowanie, włącznie z zatwierdzeniem, które zachowuje ten sam rozmiar pliku. Cel
utrzymuje wyłączną blokadę SQLite od inicjalizacji aż do końcowej synchronizacji. Konflikt
blokad, aktywna transakcja źródłowa lub brudny stan stronicowania zwracają `DbBusy` podczas inicjalizacji.

Operacja odrzuca źródło lub cel z przyległym plikiem `-journal` lub `-wal`, w tym
dziennikami pozostałymi po awarii. Przed kopiowaniem należy przeprowadzić odzyskiwanie
za pomocą SQLite. Źródło w trybie WAL oraz zmiany SQL przechowywane w katalogu lub magazynie
wierszy w pamięci połączenia również zwracają `DbUnsupported`. Kopia, w której źródło i cel
są tym samym plikiem, zwraca `DbMisuse`.

### Haki na poziomie połączenia {#connection-level-hooks}

Osiem powierzchni obserwacji (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) podłącza się
przez wolne funkcje w `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`, `set_authorizer`,
`set_busy_handler`, `set_progress_handler`, `set_trace_hook`). Wygrywa ostatni subskrybent.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` uruchamia się *zanim* połączenie sfinalizuje operację COMMIT;
`CdAbort(msg)` zamienia ją w wymuszony ROLLBACK. Hak aktualizacji (`update_hook`)
uruchamia się z kodów operacji Insert / Update / Delete warstwy L4 VDBE —
dziennik mutacji jest przechwytywany dla każdego uruchomienia programu i odtwarzany
przez mostek zapisu zwrotnego L6, dzięki czemu subskrybenci otrzymują krotki
(op, schema, table, rowid) dla każdej zatwierdzonej mutacji wiersza.

### Typowana powierzchnia PRAGMA {#typed-pragma-surface}

Surowe wywołanie `db.execute("PRAGMA cache_size = 1000")` działa, ale traci
bezpieczeństwo typów — literówki w nazwach (`cach_size`) w SQLite w C po cichu nie robią nic.
Typowana powierzchnia używa typu wyliczeniowego `PragmaKind`, dzięki czemu literówki stają się
*błędami kompilacji*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Generyczna powierzchnia (`pragma_get` / `pragma_set`) zwraca / przyjmuje
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
dla wywołujących, którzy muszą przechowywać wartość w sposób abstrakcyjny (sterownik CLI,
REPL, odtwarzanie dziennika audytu).

`pragmas.dispatch.execute` przyjmuje również strukturę `PragmaConfig` w pamięci.
Rozwiązuje ona nazwy bez uwzględniania wielkości liter i akceptuje zarówno przypisany
rejestr, jak i argument w nawiasach. Odczyt `pragma_list` zwraca nazwy znajdujące się
w tym samym katalogu, który służy do wyszukiwania. Nieprawidłowe wartości zwracają
`PrError` i zachowują poprzednie ustawienie. Na przykład `page_size` przyjmuje potęgi
dwójki od 512 do 65536. Operacje wymagające danych stron lub schematu, w tym
`integrity_check`, zwracają `PrError` w tym punkcie wejścia.

### Przyrostowe operacje wejścia/wyjścia BLOB {#incremental-blob-i-o}

Otwiera uchwyt do komórki BLOB lub TEXT w tabeli z rowid. Odczyty kopiują żądany zakres bajtów. Zapisy zachowują klasę przechowywania oraz pierwotną długość w bajtach. Zapis do TEXT, który wytworzyłby nieprawidłowy kod UTF-8, zwraca `DbDataTypeMismatch` i pozostawia komórkę nienaruszoną.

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

`blob_bytes` zwraca rozmiar odnotowany podczas otwarcia. Pusta operacja sprawdza uchwyt, przesunięcie oraz uprawnienia do zapisu. Nieudane wywołanie `blob_reopen` unieważnia uchwyt. Natywny magazyn wierszy identyfikuje wiersze według pozycji, dlatego należy zamknąć uchwyty przed usuwaniem lub zmianą kolejności wierszy w tabeli.

### Buforowanie identyfikatorów skompilowanych instrukcji {#caching-compiled-statement-ids}

Moduł `core.database.sqlite.native.stmt_cache.cache` udostępnia
`StatementCache<P>` dla wywołujących, którzy przypisują całkowite identyfikatory do
skompilowanych instrukcji. Utwórz bufor za pomocą `cache_new(capacity, lru())`, `lfu()` lub `fifo()`
z sąsiedniego modułu `policy`. Bufor staje się właścicielem dostarczonej polityki. Aby wybrać
politykę w czasie wykonania, przekaż `borrow_policy(policy)` z żywą referencją `&dyn EvictionPolicy`.

`insert` oraz `lookup` przyjmują tekst SQL oraz monotoniczny znacznik czasu w nanosekundach.
Trafienie aktualizuje znacznik czasu wpisu oraz licznik ponownych użyć. Wstawienie równoważnego
klucza zastępuje jego identyfikator programu i rejestruje ponowne użycie. LRU usuwa wpis
o najstarszym znaczniku czasu. LFU usuwa wpis używany najrzadziej, a remisy rozstrzyga według
znacznika czasu. FIFO wybiera według kolejności wstawienia. Niestandardowa polityka może sprawdzać
`evictable()`, `use_count()` oraz `last_used_ns()` dla każdego kandydata. Pełny bufor zwraca
`CeNoSpace`, jeśli polityka odmówi usunięcia wpisu lub wskaże wpis przypięty bądź spoza zakresu.

`pin` chroni wpis przed usunięciem oraz przed wywołaniem `clear_unpinned()`.
`stats_snapshot()` raportuje trafienia, chybienia, usunięcia, liczbę wpisów przypiętych oraz pojemność.
`CacheKey.positional_parameter_count()` oraz `named_parameter_count()` raportują liczbę wystąpień
anonimowych symboli zastępczych oraz liczbę unikalnych parametrów nazwanych.

### Odczyt list wystąpień FTS5 {#reading-fts5-postings}

Moduł `core.database.sqlite.native.fts5.index` przyjmuje wystąpienia
poprzez `InvertedIndex.add_posting(term, posting(rowid, column, position))`.
`flush()` przenosi bieżący słownik terminów do segmentu L0. Kolejne wywołanie
`lookup(&term)` scala pasujące wystąpienia ze wszystkich segmentów i bufora na żywo
w porządku rosnącym według identyfikatora wiersza, kolumny i pozycji tokenu.
`PostingList.get(index)` zwraca opcjonalne wystąpienie z tymi trzema współrzędnymi.
`term_frequency()` zlicza wystąpienia, a `unique_rowids()` zlicza różne podpisane identyfikatory wierszy.

Bliźniacze moduły uzupełniają potok FTS5 w pamięci: `fts5.tokenizer`
udostępnia tokenizatory `simple`, `unicode61`, `porter` oraz `trigram`;
`fts5.query.{ast, parser, executor, ranker}` parsuje zapytania logiczne
(`AND`/`OR`/`NOT`), frazowe w cudzysłowie oraz `NEAR`, wykonuje je na
indeksie `InvertedIndex` i szereguje pasujące wiersze za pomocą BM25
(`bm25_default()` używa `k1 = 1.2`, `b = 0.75`); `fts5.merger` oblicza
decyzje o kompakcji LSM na poziomach `L0`–`L3`; a `fts5.helpers`
udostępnia formatowanie tekstu `highlight` i `snippet`.

### Fasada adaptera Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` adaptuje jawne uchwyty transakcji, kopię zapasową online (`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`), haki oraz instrukcje PRAGMA do typu `core.database.common.error.DbError`. Użyj `begin_tx`, `commit_tx` oraz `rollback_tx` na adapterze, a z `core.database.sqlite.native.l7_api.Database` korzystaj bezpośrednio w przypadku transakcji zakresowych oraz przyrostowych operacji BLOB (`blob_*`).

### Pule połączeń i zwalnianie {#connection-pools-and-release}

`SqlitePool`, `PgPool` oraz `MysqlPool` są właścicielami konfiguracji swoich adapterów.
`launch` weryfikuje limity i otwiera skonfigurowaną minimalną liczbę połączeń.
Minimum równe zero odracza pierwszą próbę nawiązania połączenia do momentu wywołania `acquire`.
Gdy adapter zwróci błąd otwierania, pula przekazuje go wywołującemu. Niestandardowa pula
`ConnectionPool<C>` przyjmuje fabrykę synchroniczną.

Udane wywołanie `acquire` zwraca afiniczny obiekt `PooledConnection<C>` z nowym
identyfikatorem pobrania (checkout ID). Jego połączenie i arena podróżują razem.
Zwrot zdrowego pobrania udostępnia to samo połączenie do ponownego użycia, włączając
zmiany dokonane przez `conn_mut()`.

Obie metody zwalniania konsumują pobranie. Wybierz jego przeznaczenie na każdej
ścieżce powrotu, w tym w przypadku błędów.

| Wywołanie | Zachowanie po przejęciu blokady puli | Ograniczenia |
|---|---|---|
| `release_healthy()` | Resetuje arenę połączenia, ponownie umieszcza połączenie i arenę w kolejce, dekrementuje licznik pobrań, a następnie powiadamia oczekującego. | Wywołujący dostarcza ocenę o zdrowiu połączenia; wywołanie to nie wykonuje testu sprawności (health check). |
| `release_discard(reason)` | Niszczy arenę, zrzeka się wartości połączenia, dekrementuje licznik pobrań, a następnie powiadamia oczekującego. | Nie ma jawnego wywołania zamknięcia po stronie dostawcy; odrzucenie wartości nie dowodzi, że leżące u podstaw zasoby zostały zamknięte. |

Obie metody zwracają `()`. Zatruta blokada (poisoned lock) uniemożliwia aktualizację kolejki i liczników.
Wyjście z zakresu, panika i anulowanie mogą pozostawić pobranie niezwrócone. Przed wywołaniem `drain`
należy wstrzymać nowe akwizycje. Czeka ono na zaległe pobrania do upływu terminu granicznego i niszczy
areny bezczynnych połączeń. Czyszczenie połączenia po stronie dostawcy zależy od typu połączenia.

`pool.stats()` zwraca `PoolStatsSnapshot`. Jego pole `idle` zlicza zaparkowane
połączenia. `in_use` zlicza pobrane połączenia oraz rezerwacje, których fabryka nadal
otwiera połączenie. `total` to ich suma. `total_acquired` zlicza udane pobrania,
`total_timeouts` zlicza przekroczenia czasu akwizycji, a `total_errors` zlicza nieudane
wywołania fabryki. Każdy zdrowy zwrot zwiększa `total_arena_resets`. Zatruta blokada puli
produkuje migawkę ze wszystkimi siedmioma polami ustawionymi na zero. [Pula połączeń](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` jest odrębną, afiniczną reprezentacją
protokołu. Zapewnia konstruktor i akcesory, ale nie implementuje `release`,
`with_connection` ani `Drop`. Nie jest to konkretny uchwyt zwracany przez te synchroniczne pule.

Asynchroniczne pule PostgreSQL i MySQL używają innych strażników afinicznych:
`AsyncPgPoolGuard` oraz `AsyncMysqlPoolGuard`. Ich jawne wywołanie `release().await`
próbuje wysłać komunikat kanałem; ich zadeklarowane ciała `Drop` próbują nieblokującego
`try_send`. Oba ignorują wynik wysyłania i żadne z nich nie przyjmuje oceny o zdrowiu ani
odrzuceniu. Implementacje te nie gwarantują udanego powrotu ani prawidłowego czasu wykonania
destruktora zarówno w trybie interpretera, jak i wykonania natywnego, szczególnie w razie
paniki lub anulowania. Szczegóły na poziomie kodu źródłowego można znaleźć w ścieżkach zwalniania w
`core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` oraz
`core/database/mysql/async_pool.vr`.

### Obserwacja transferów COPY {#observing-copy-transfers}

Piszące obiekty transferów zbiorczych PostgreSQL COPY oraz MySQL udostępniają migawkę `CopyMetricsSnapshot`. Jej metody `chunks_sent()` oraz `bytes_sent()` zliczają udane zapisy. `cancellations()` raportuje zdarzenia anulowania. `last_write_us()` zwraca czas ostatniego zapisu w mikrosekundach od epoki Uniksa, przyjmując wartość zero podczas inicjalizacji.

`CopyMetrics.clone()` współdzieli żywe liczniki. Migawka przechowuje skopiowane liczby i zachowuje swoje wartości w miarę trwania transferu. Każdy licznik jest próbkowany niezależnie podczas współbieżnych zapisów. `microseconds_since_last_write()` zwraca `-1` przed pierwszym zapisem i przycina upływający czas do zera, jeśli zegar systemowy cofnął się.

### Ponawianie operacji bazodanowej {#retrying-a-database-operation}

Użyj `run_with_retry_sync(policy, body)` dla operacji, którą można bezpiecznie wykonać ponownie. Ciało zwraca `Result<R, DbError>`. Moduł uruchamiający zwraca pierwszy sukces lub pierwotny błąd, gdy `DbError.is_retryable()` ma wartość `false` lub wyczerpano budżet prób. `RetryPolicy.default()` zezwala na pięć prób wliczając pierwszą, `aggressive()` zezwala na dziesięć, a `disabled()` uruchamia ciało tylko raz. [Polityka ponawiania](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Każda ponowna próba losuje opóźnienie z przedziału od zera do bieżącego pułapu wykładniczego. `policy.with_seed(seed)` odtwarza te same opóźnienia przy każdym uruchomieniu. Ziarno równe zero wybiera domyślną sekwencję. Synchroniczny moduł uruchamiający czeka przed kolejną próbą. Asynchroniczny `run_with_retry` przyjmuje to samo ciało i oczekuje (`await`) na minutnik. Warianty `run_with_retry_inspect_sync` oraz `run_with_retry_inspect` przed każdą ponowną próbą wywołują obserwatora z numerem nieudanej próby (począwszy od jednego), komunikatem błędu oraz wybranym opóźnieniem w milisekundach. [Moduły uruchamiające ponawianie](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Adaptacyjne dobieranie rozmiaru puli {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` startuje z jednym połączeniem na rdzeń CPU, przy minimum wynoszącym jeden. Domyślny sufit to dwukrotność rozmiaru początkowego, ograniczona do `Int.MAX`. Przekazuj opóźnienia akwizycji w milisekundach do `record_acquire_latency`. Po zaobserwowaniu dodatniego opóźnienia `tick()` porównuje wygładzone opóźnienie z minimalnym odnotowanym opóźnieniem. Różnica poniżej 3 ms zwiększa rekomendację o jeden, a różnica powyżej 6 ms zmniejsza ją o jeden. Wartości od 3 do 6 ms włącznie utrzymują bieżący rozmiar. `resize_count()` zlicza zmiany zalecanego rozmiaru. [Konfiguracja dobierania rozmiaru](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Nadzorca puli](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Kompilacja predykatów uściśleń do klauzul SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` tłumaczy ustrukturyzowane predykaty uściśleń języka Verum (`RefinementPredicate`) na specyficzne dla dialektu ciała klauzul SQL `CHECK`, zapewniając obronę w głąb w DDL dla PostgreSQL, MySQL oraz SQLite.

Buduj predykaty za pomocą zwięzłych konstruktorów (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) i przekształcaj je za pomocą `to_check_sql(&pred, &col, adapter)` lub `to_check_sql_for_column(&pred, &col, nullable, adapter)`:

- **Normalizacja**: trywialne predykaty (`RpTrue`, puste `all([])` lub `or_null(RpTrue)`) zwracają `Maybe.None`, dzięki czemu wywołujący pomijają puste klauzule `CHECK ()`; odwrócone zakresy (`lo > hi`) oraz puste zbiory `one_of_*` redukują się do `FALSE`; zdegenerowany zakres `int_range(v, v)` upraszcza się do `= v`.
- **Dopuszczalność wartości NULL**: `to_check_sql_for_column` usuwa zewnętrzne opakowanie `or_null(...)`, gdy `nullable` ma wartość `false`, dzięki czemu kolumny nieprzyjmujące wartości NULL nie emitują nadmiarowych gałęzi `IS NULL OR (...)`.
- **Reguły dialektów**: PostgreSQL i SQLite ujmują identyfikatory kolumn w podwójne cudzysłowy (`"col"`), podczas gdy MySQL używa odwrotnych apostrofów (`` `col` ``); funkcje długości tłumaczone są na `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL) oraz `length` (SQLite); predykaty wyrażeń regularnych emitują `~` w PostgreSQL oraz `REGEXP` w MySQL (z podwajaniem ukośników odwrotnych w literałach napisowych) i SQLite.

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

[Generator kodu CHECK](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Uchwyty puli typowane uprawnieniami {#capability-typed-pool-handles}

`Database<P, C>` przechowuje współdzieloną pulę typu `P`. Jej znacznik `C` wybiera metody adaptera, które procedura obsługi może wywołać. Adapter wypożycza leżącą u podstaw pulę na czas pobrania połączenia. Aplikacje mogą sprawdzać znacznik przez `capability_name()`, a flagi czasu wykonania przez `capabilities().has(flag)`.

Użyj `SqliteConnection.query_all(&sql)`, aby odczytać każdy wiersz w kolejności wyników. `query_first(&sql)` zatrzymuje się po pierwszym wierszu i zwraca pustą listę, gdy zapytanie nie zwraca żadnego. Obie metody przyjmują współdzieloną referencję do połączenia. Odczytują one wyniki `SELECT` oraz katalogowe instrukcje PRAGMA. Zapis przesłany przez którąkolwiek z tych metod zapytań zwraca kod SQLSTATE `25006`. Do wprowadzania zmian użyj `SqliteConnection.execute`.

Podczas korzystania z `Database<SqlitePool, C>` zaimportuj (`mount`) protokoły operacji z `core.database.sqlite`. Znacznik `C` określa, które operacje uchwyt może wywołać.

| Protokół | Wymagane uprawnienie | Operacje |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Pomyślne zapytanie zwracające zero wierszy daje pustą listę w `query_rows` oraz
`Maybe.None` w `query_first`. Każda transakcja utrzymuje jedno pobranie z puli
dopóki `commit()` lub `rollback()` nie skonsumuje jej obiektu `SqliteTxScope<SqlitePool>`.
Anonimowa baza SQLite w pamięci należy do jednego połączenia. Pula o maksimum
równym jeden zachowuje jej tabele między zdrowymi zwrotami. Odrzucenie tego połączenia
sprawia, że kolejne pobranie otwiera świeżą bazę danych.
[Połączenie SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Pulowane operacje SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Uchwyt administratora można zawęzić do dostępu odczytu/zapisu/transakcji lub tylko do odczytu. Może on również jawnie delegować operacje COPY. Wynikowy uchwyt `DbCopy` posiada uprawnienia READ, WRITE oraz COPY. Może zostać zawężony do `DbRead`. Uchwyt powiadomień PostgreSQL posiada uprawnienia READ oraz NOTIFY. Utwórz go z puli za pomocą `notify_database_from_pool`. Serwer bazy danych egzekwuje uprawnienia uwierzytelnionej roli dla kodu SQL wysyłanego przez metodę. [Uchwyt bazy danych](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Znaczniki uprawnień](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Migawki katalogu {#catalog-snapshots}

PostgreSQL i MySQL udostępniają funkcję `introspect_schema(conn, schema)` w module
`introspect` każdego z adapterów. Wynikiem jest `core.database.common.schema.SchemaSnapshot`.
Użyj `snapshot.table("", name)`, aby wyszukać tabelę w przechwyconym domyślnym schemacie,
lub przekaż nazwę schematu jawnie. `schema_diff.diff(before, after)` zwraca
uporządkowaną listę zmian i pozostawia obie wejściowe migawki dostępne dla wywołującego.

Złożone klucze obce zachowują powiązanie każdej kolumny lokalnej z odpowiadającą jej
kolumną docelową. Adapter PostgreSQL odczytuje te pary w kolejności ograniczeń,
również wtedy, gdy klucz obcy wymienia kolumny docelowe w innej kolejności niż
indeks unikalny.

SQLite udostępnia `introspect(&conn)` (zapożyczające `&SqliteConnection`) w `core.database.sqlite.introspect`.
Odczytuje ono wersję silnika z `sqlite_version()` i sprawdza klasę przechowywania
oraz pozycję pól katalogu. Brakująca wersja, zniekształcony wiersz lub znana tabela
bez metadanych kolumn zwraca błąd bazy danych. Natywny silnik SQL nie posiada generowania
wierszy dla katalogowych instrukcji PRAGMA, dlatego pełna migawka schematu SQLite na żywo jest niedostępna.

### Wpisy dziennika migracji {#migration-journal-entries}

Niezależny od dostawcy protokół `MigrationStore` w
`core.database.common.migrations.store` przejmuje własność struktury
`JournalEntry` przekazanej do `upsert_entry(entry)` oraz
`execute_step(sql, entry)`. Adapter może zachować ten wiersz w swoim dzienniku
po zakończeniu wywołania. Instrukcja przekazana do `execute_step` jest
współdzieloną referencją `&Text`. Moduł uruchamiający pożycza ją z planu migracji
zarówno dla kroków naprzód, jak i kroków wycofania.

Natywny adapter SQLite zgłasza `migration_atomicity_unavailable` przed uruchomieniem
kroku transakcyjnego, ponieważ zmiany schematu przetrwają wycofanie. Gdy `transactional`
jest ustawione na `false`, wykonuje on kod SQL, a następnie zapisuje wpis dziennika.
Błąd SQL zawiera kod `migration_sql` oraz leżącą u podstaw diagnostykę SQLite.

### Powierzchnia parytetu Postgres + MySQL {#postgres-mysql-parity-surface}

Te same wzorce architektoniczne obejmują pozostałe backendy:

| Możliwość | SQLite | Postgres | MySQL |
|---|---|---|---|
| Afiniczna transakcja | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Anulowanie zapytania | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / strumień replikacji | `(brak odpowiednika)` | `listen` / `notify` / `take_notifications` | Strumieniowanie binlog (`BinlogConfig`, `connect_binlog_async`) |
| Masowe ładowanie danych | `(partia transakcji)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Instrukcje przygotowane | `prepare` | protokół rozszerzony | `prepare` / `execute_prepared` |
| Kopia zapasowa online | `backup_*` | `(pg_basebackup — po stronie serwera)` | `(mysqldump — po stronie serwera)` |
| Haki | commit / rollback / update | `(replikacja logiczna — serwer)` | `(binlog — serwer)` |
| Typowana PRAGMA | `pragma_*` | `(brak odpowiednika)` | `(brak odpowiednika)` |
| Operacje wejścia/wyjścia BLOB | `blob_*` | wartości bytea (obiekty wielkie niedostępne) | serwerowy BLOB |

### `SqliteApiDbError` — oznaczony typ sumaryczny w stylu SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

W ramach tego modułu współistnieją dwa różne typy błędów, a różnica między nimi
ma znaczenie w wyrażeniu `match`. Niniejszy pochodzi z silnika loom, w
`core.database.sqlite.native.l7_api`, i nosi nazwę
**`SqliteApiDbError`**. Międzyadapterowy `DbError`
(`core/database/common/error.vr`) to zupełnie inny typ sumaryczny —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — i to właśnie on jest zgłaszany przez adaptery
Postgres lub MySQL.

Adaptery mogą skonstruować `DbError.QueryFailed` z wartością `SqlState` uzyskaną z
`SqlState.parse`, które akceptuje pięć wielkich liter ASCII lub cyfr.
`state.code()` wypożycza zwalidowany tekst. Dla błędu specyficznego dla dostawcy,
`AdapterSpecific.new(adapter, code, message, retryable)` zapisuje własny kod
adaptera oraz komunikat diagnostyczny. Jego akcesory `code()` i `message()`
wypożyczają te wartości. Komunikaty dostawców mogą zawierać szczegóły serwera.

Adapter SQLite zachowuje natywny komunikat dla `IOERR` i `CANTOPEN`.
Oba dają nieponawialny błąd `DbError.Adapter`. Rywalizacja o blokadę (`BUSY` lub
`LOCKED`) dopuszcza ponowienie. Przerwana instrukcja daje `DbError.Cancelled`,
a naruszenie ograniczenia zawiera kod SQLSTATE `23000`.

Usługi mogą używać `DbError.is_retryable()` przy decyzjach o ponawianiu oraz
`as_constraint_violation()` dla ustrukturyzowanych naruszeń ograniczeń.
Zwrócone naruszenie udostępnia `kind()` oraz `detected_at()`, a także opcjonalne
`column()` i `predicate()`. Uściślenie po stronie klienta dostarcza swoją kolumnę
i predykat. Naruszenie po stronie serwera wywodzi swój rodzaj z kodu SQLSTATE i może
dostarczyć zacytowaną nazwę ograniczenia w `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // rywalizacja o blokadę; ponów próbę
    | DbLocked                     // blokada utrzymywana przez inną transakcję
    | DbOutOfMemory
    | DbReadonly                   // próba zapisu na połączeniu tylko do odczytu
    | DbInterrupted                // anulowanie przez użytkownika
    | DbIoError(Text)              // bazowy błąd VFS
    | DbCorrupt(Text)              // naruszenie sumy kontrolnej lub formatu strony
    | DbFull                       // brak miejsca na dysku
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // naruszenie kontraktu API (błąd wywołującego)
    | DbAuthDenied
    | DbBindRange(Int)             // indeks parametru poza zakresem
    | DbNotADatabase
    | DbCompileError(CompileError) // parser / resolver / planer
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // nieobsługiwana funkcja SQL
```

Mapowanie błędów L6 na `SqliteApiDbError` odbywa się w
`db_error_from_conn` —
błąd `ConnectionError.NotWritable` z L6 staje się `DbReadonly`, `NotAdmin`
staje się `DbAuthDenied` itd. Błędy wykonania z niższego poziomu VDBE
są opakowywane w `DbStmtError`.

### Mapowanie `DbError` na odpowiedzi HTTP (Weft) {#dberror-into-response}

`core.database.common.into_response` implementuje `core.net.weft.error.IntoResponse` dla `DbError`, dzięki czemu procedury obsługi HTTP zwracają spójne, bezpieczne publicznie odpowiedzi bez ujawniania surowego tekstu SQL, kodów dostawcy ani wewnętrznych szczegółów serwera. Naruszenia ograniczeń wynikające zarówno z uściśleń po stronie klienta (`RefinementViolated`), jak i z serwerowych kodów SQLSTATE `22xxx`/`23xxx` mają pierwszeństwo przed ogólną tabelą kategorii:

| Klasyfikacja `DbError` | Status HTTP | Treść odpowiedzi |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, ponawialny `QueryFailed` / `Adapter`) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, nieponawialny `QueryFailed` / `Adapter`) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Bezpieczne publicznie podsumowanie `DbError.message()` |

Zaimportuj (`mount`) `core.database.common.into_response.*` obok `core.net.weft.error.IntoResponse` podczas konwersji wartości `DbError` przez generyczne granice `IntoResponse`. [Mostek odpowiedzi HTTP](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — wirtualny system plików {#l0-virtual-filesystem}

Protokół `VfsProtocol` abstrahuje pamięć masową; kod produkcyjny i testowy
komunikują się z tą powierzchnią w jednolity sposób.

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

Każdy dostawca deklaruje swój typ stowarzyszony `File`. Współdzielone rekordy
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` oraz `ShmLockFlags`
udostępniają swoje pola, aby dostawcy mogli odczytywać żądania i zgłaszać możliwości.
`VfsError` udostępnia pola `kind` i `message`, umożliwiając wywołującym obsługę awarii
pamięci masowej. `flags_default`, `flags_rwc`, `flags_ro`, `sync_default`, `sync_full` oraz
`device_flags_default` dostarczają odpowiednie wartości początkowe.

| Backend | Zastosowanie |
|---------|---------|
| `MemDbVfs` | Czysto w pamięci dla baz `:memory:` oraz przebiegów DST |
| `MockVfs` | Wstrzykiwanie błędów — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — do testowania determinizmu |
| `PosixVfs` | Backend Linux / macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + blokowanie doradcze POSIX |
| `Win32Vfs` | Backend dla Windows (`@cfg(target_os = "windows")` w `l0_vfs/win32_vfs.vr`); synchroniczny VFS na uchwytach plików Windows reeksportujący `file_vfs.{FileVfs, DatabaseFile}` |

### Pięciostanowe blokowanie w SQLite {#five-state-sqlite-locking}

Maszyna stanów blokowania na poziomie pliku w SQLite jest zamodelowana w `core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (odczyt)
    Shared --> Reserved: acquire_reserved (zamiar zapisu)
    Reserved --> Pending: acquire_pending (oczekiwanie na wyłączność)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE` odpowiadają
stałym przesunięć bajtowych w specyfikacji formatu plików SQLite, dzięki czemu
układ na dysku jest w pełni wymienny z C-SQLite.

## L1 — stronicowanie (aktor) {#l1-pager-actor}

Moduł stronicowania (pager) jest właścicielem pamięci podręcznej stron oraz dziennika WAL /
dziennika wycofywania. Działa jako nadzorowany aktor — każdy odczyt / zapis / `begin_tx` / `commit`
przechodzi przez typowaną skrzynkę pocztową, co oznacza, że:

- Współbieżni czytelnicy współdzielą migawkę przez WAL bez blokowania.
- Nieprawidłowe żądanie nigdy nie wywołuje paniki aktora — sprawdzenia niezmienników
  wykonują się przed zatwierdzeniem mutacji.
- Tworzenie punktów kontrolnych działa na własnym bliźniaczym aktorze; ciśnienie zwrotne
  (backpressure) rozchodzi się przez rozmiar skrzynki pocztowej aktora, a nie przez globalny muteks.

## L2 — warstwa rekordów {#l2-record-layer}

Rekordy kodowane w varint z regułami wymuszania „powinowactwa typów” (type affinity) SQLite
(`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). Sortowanie (collation) jest wymienne poprzez
strukturę rekordową `Collation` (`CollationKind`, `UserCollationFn` oraz
`CollationRegistry`); wbudowane są `BINARY`, `NOCASE` oraz `RTRIM`.

## L4 — VDBE {#l4-vdbe}

VDBE to rejestrowa maszyna wirtualna kodu bajtowego w formie SSA — ta sama
maszyna abstrakcyjna, z której korzysta implementacja SQLite w C. Programy skompilowane przez
L5 działają w L4 poprzez `PreparedStatement.step()`, które zwraca jeden z wariantów:

```verum
public type StepResult is
    | Done                              // instrukcja zakończona
    | Row(reg_start: Int, n_cols: Int)  // początek wiersza + liczba kolumn; wywołaj column(i), aby odczytać
    | Yield                             // wstrzymanie współprogramu (rekurencyjne CTE, wyzwalacze)
    | ExecError(code: Int, msg: Text);  // rozszerzony kod błędu SQLite + komunikat
```

Opcjonalny potok SSA podnosi program rejestrowy za pomocą
`lift_vdbe_to_ssa(&program)`. Zwraca on `Result<SsaProgram, Text>`.
Poprawny program może zostać zoptymalizowany lub przekazany do `lower_ssa_to_vdbe`.
Przy rozgałęzieniu lub pętli odczyt rejestru korzysta z wartości pochodzącej z krawędzi,
którą faktycznie wejście nastąpiło do bloku. Odczyt rejestru przed jego pierwszym zapisem
korzysta z wartości początkowej z `VdbeState`. Świeże stany inicjalizują rejestry wartością
SQL `NULL`, a `set_reg` może dostarczyć jawne dane wejściowe przed wykonaniem.
Podnoszenie zwraca błąd z adresem instrukcji, gdy napotka nieobsługiwaną operację,
taką jak wiązanie parametru pozycyjnego.

### Wbudowane funkcje SQL i metadane dystrybucji {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` porządkuje katalog wbudowanych funkcji SQL silnika SQLite za jedynym źródłem prawdy dla kodów wire (`builtins.registry`) oraz dyspozytorem (`builtins.dispatch.eval_scalar`):

| Moduł | Pokrycie |
| --- | --- |
| `builtins.registry` | Bijekcja kodów wire `ScalarKind` (`kind_code` / `kind_from_code`), niewrażliwe na wielkość liter aliasy `kind_from_name` (`substring`, `power`, `ceiling`), walidacja `Arity` oraz taksonomia `AggregateKind` |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` kierująca kody operacji VDBE `ScalarFn` do rodzin funkcji napisowych, numerycznych, matematycznych, metadanych oraz daty i czasu (w tym negacja `KNotLike` i błędy przepełnienia `Int64.MIN` w `KAbs`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, indeksowane od 1 `substr`, 1- i 2-argumentowe `trim`/`ltrim`/`rtrim`, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (z klauzulą `ESCAPE`), `glob` oraz `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, skalarne `min_var`/`max_var`, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` oraz `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Wbudowane funkcje matematyczne IEEE (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, trygonometryczne, odwrotne trygonometryczne, hiperboliczne, `degrees`/`radians`) z semantyką `RNull` dla błędów dziedziny |
| `builtins.aggregate_fns` i `builtins.window_fns` | Stanowe akumulatory dla `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG` oraz funkcje okienkowe oparte na ramkach (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` i `builtins.meta_fns` | Konwersje proleptycznego kalendarza gregoriańskiego `Calendar` i daty juliańskiej, parsowanie ISO-8601, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, modyfikatory daty, `typeof_value`, łańcuchy wersji oraz liczniki DML `MetaCtx` |
| `builtins.json_fns` i `builtins.json_path` | Parsowanie, walidacja i ekstrakcja JSON1 (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), gramatyka ścieżek (`parse_path`), czyste mutatory (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) oraz `apply_patch` zgodnie z RFC 7396 |

Bliźniacze metadane kompilacji znajdują się w `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, niewrażliwe na wielkość liter `feature_enabled`/`feature_lookup`, z flagą `ENABLE_LOAD_EXTENSION` wyłączoną domyślnie) oraz `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — frontend SQL {#l5-sql-frontend}

Klasyczny potok: lekser → parser → AST → resolver (wiązanie nazw +
powinowactwo typów) → planer (kosztowy model przeszukiwania przestrzeni planów) → generator kodu
(kod bajtowy VDBE). Obsługiwana powierzchnia SQL:

| Kategoria | Powierzchnia |
|----------|---------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (złączenia, podzapytania, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Wyrażenia | arytmetyka, porównania, `IS NULL`, `IN (…)`, `CASE … WHEN`, wbudowane funkcje skalarne |

Natywny parser SQL akceptuje klauzule `ON CONFLICT … DO NOTHING` oraz
`ON CONFLICT … DO UPDATE SET …` w instrukcji `INSERT`. Zachowuje kolejność
klauzul konfliktu, ich predykaty `WHERE` oraz wyrażenia takie jak `excluded.name`.
Wykonanie którejkolwiek z tych form na natywnej bazie danych zwraca błąd planowania,
zanim jakiekolwiek wiersze ulegną zmianie.

Rozszerzone funkcje SQL (rekurencyjne CTE, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) są udostępniane w katalogu `core.database.sqlite.native` —
silnik rozpoznaje kształty słów kluczowych i zwraca ustrukturyzowaną diagnostykę
*nieobsługiwanej funkcji*, dzięki czemu wywołujący mogą ją wykryć i zastosować ścieżkę
zapasową zamiast ulec awarii w połowie zapytania.

## L6 — sesja {#l6-session}

`SqliteNativeConnection` przechowuje:

- otwarty `SqliteFile` (przez L0)
- uchwyt modułu stronicowania (referencję do aktora)
- `SchemaCache` — katalog tabel / indeksów / wyzwalaczy w pamięci,
  aktualizowany przez operacje DDL
- stan transakcji (`TxState` śledzący `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` wypożycza oryginalny kod SQL ze skompilowanego
programu. Zachowuje białe znaki i komentarze pomiędzy resetami instrukcji.
SQLite rozwiązuje każdą nazwę tabeli względem katalogu połączenia podczas
przygotowywania instrukcji. Odczyty, wstawienia, aktualizacje i usunięcia adresują
wiersze tej tabeli. Zapytanie złożone może odczytywać wiele tabel w tym samym połączeniu.
Każda przygotowana instrukcja odczytuje migawkę wierszy w pamięci dla swoich korzeni tabel.
Zamknięcie lub ponowne otwarcie kursora zachowuje zmiany wprowadzone przez instrukcję.
Gdy ręcznie sterowany zapis osiągnie `StepResult.Done`, przekaż instrukcję do
`Database.flush_statement`. W razie sukcesu zwraca ona instrukcję. Nieudana instrukcja
pozostawia wiersze połączenia nienaruszone. Jeśli inna instrukcja zmieniła ten sam korzeń,
przygotuj zapis ponownie na podstawie najnowszych wierszy.

API transakcyjne połączenia przywraca wiersze w pamięci przy wycofaniu (rollback)
i zachowuje je przy zatwierdzeniu (commit). Kursor w pamięci identyfikuje wiersz tabeli według
jego pozycji. Usunięcie poprzedzającego wiersza może zmienić raportowany identyfikator ROWID wiersza.

### Dostawcy tabel wirtualnych {#virtual-table-providers}

Dostawca implementuje `VirtualTable` z `core.database.sqlite.native.vtabs.protocol`.
Jego metody `create` oraz `connect` zwracają `VtabSchema` opisującą kolumny,
ich powinowactwa oraz to, które kolumny są ukryte. W `best_index` dostawca odczytuje
ograniczenia i żądane sortowanie z `IndexInfo` (za pomocą funkcji pomocniczych z
`vtabs.index_info`: `add_constraint`, `add_order_by`, `use_constraint`, `op_name`
oraz `count_usable`). Dla każdego akceptowanego ograniczenia
ustawia odpowiedni wpis `constraint_usage`. Dodatnia wartość `arg_slot` przypisuje
argument liczony od jednego do metody `filter` kursora. Zero pozostawia ograniczenie
nieużyte. Ustaw `omit` wyłącznie wtedy, gdy kursor sam egzekwuje dane ograniczenie.

`vtabs.registry` utrzymuje wiązania modułów na połączenie
(`registry_with_builtins` wstępnie rejestruje `dbstat`, `generate_series`,
`pragma_table_info`, `pragma_index_list`, `pragma_index_info`,
`pragma_foreign_key_list`, `json_each` oraz `json_tree`, a także obsługuje
niewrażliwe na wielkość liter `find` oraz rejestrację użytkownika przez
`register`). Wbudowane implementacje tabel wirtualnych są dostarczane w
`core.database.sqlite.native.vtabs`: `generate_series` (rosnące/malejące
ciągi liczb całkowitych z ukrytymi kolumnami `start`/`stop`/`step`), `csv`
(zgodne z RFC-4180 `parse_row_at`/`parse_all`, `options_tsv`, uwzględniające
nagłówki `infer_schema` oraz `CsvCursor`), `dbstat` (schemat i kursor
statystyk dla poszczególnych stron), `json_each` (kursor bezpośrednich dzieci
`json_each` oraz rekurencyjny kursor `json_tree`), `pragma_table` (opakowania schematu/kursora dla instrukcji PRAGMA introspekcji), `rtree`
(N-wymiarowy indeks przestrzenny w pamięci) oraz `fts5` (wielosegmentowe
wyszukiwanie pełnotekstowe z indeksem odwróconym oraz tokenizatorami `simple`,
`porter`, `unicode61` i `trigram`, kompakcją poziomów przez `merger`, ewaluacją
zapytań `MATCH` z rankingiem BM25, odzyskiwaniem przestrzeni DML opartym na
znacznikach usunięcia (tombstone) oraz funkcjami pomocniczymi
`highlight`/`snippet`/`bm25_for_row`).

### Podsystemy uruchomieniowe, konserwacyjne i weryfikacyjne Loom {#loom-subsystems}

Dodatkowe samodzielne podsystemy napisane w czystym Verum w `core.database.sqlite.native` obejmują planowanie zapytań, widoki, statystyki, wyzwalacze, kopię zapasową online, sprawdzanie integralności, odzyskiwanie przestrzeni (vacuum), rozsyłanie haków, deterministyczną symulację oraz testowanie różnicowe:

| Podsystem | Moduły | Powierzchnia |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | Modele kosztu `AccessMethod` (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, kombinatory selektywności `PredicateKind`, ustalanie kolejności złączeń `greedy`/`dp_choose` oraz `ExplainBuilder` |
| **`views`** | `spec`, `store` | Metadane `ViewDef` (zakres tymczasowy/schematu oraz jawna arność aliasów kolumn) oraz rejestracja na poziomie połączenia w `ViewStore` (`add` z obsługą `IF NOT EXISTS`, `lookup`, `names` i `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | Tabele duplikatów prefiksowych `sqlite_stat1` (`Stat1Row`, `Stat1Table`), skumulowane histogramy próbek `sqlite_stat4` (`Stat4Histogram`), wielotabelowa maszyna stanów `AnalyzeEngine` oraz szacowanie selektywności `PredicateShape` (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (w tym filtry kolumn `UPDATE OF`), wyszukiwanie i usuwanie w `TriggerStore`, walidacja `OLD`/`NEW` w `RowBinding`, akcje konfliktów `RAISE(...)` oraz zabezpieczenia głębokości rekursji |
| **`backup`** | `state`, `policy`, `progress` | Maszyna stanów faz w `BackupEngineHandle` (`Initialised` → `Streaming` → `Done`/`Failed`) z wycofywaniem przy ponownym odczycie, implementacje `ThrottlePolicy` (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`) oraz migawki ETA i jednowierszowe `render` w `ProgressTracker` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Piętnastowariantowa taksonomia `IntegrityError` w pięciu grupach `ErrorClass`, filtrowanie według `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), zliczanie w `IntegrityReport` oraz fazowe wykonanie `IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Macierz uprawnień `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), przycinanie listy wolnych stron LIFO w `IncrementalSession`, przemapowywanie wskaźników stron w `Relocator` oraz maszyna faz pełnego VACUUM `Engine` |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), rejestracja uchwytów z podmianą gniazd w `HooksEngine` dla sześciu rodzajów haków oraz typowane rozsyłanie `HookCallbacks` we wszystkich ośmiu gniazdach haków |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | Powtarzalne ziarno xoshiro256** `DstSeed`, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (pierwszeństwo `FaultPowerLoss`), `DstGenerator`, wyrocznia trwałości/atomowości `Oracle`, `DstHarness` oraz niezależne od magazynu `bridge.drive` (tryb odtwarzania wykonania w czasie, gdy wstrzykiwanie błędów VFS na poziomie modułu stronicowania pozostaje w toku) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | Definicje konfiguracji/trybu w `DifferentialCase`, migawki wierszy i efektów ubocznych w `RunResult`, czterotrybowe `compare` (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`) oraz podsumowania rozbieżności w `DifferentialOracle` |
| **`auth`** | `action`, `decision`, `dispatch` | Formatowanie `AuthAction` oraz predykaty DML/DDL/meta/odczytu, pierwszeństwo `AuthDecision` (`Deny > Ignore > Allow`) oraz `Authorizer` z wbudowanymi hakami `AllowAll`/`AuthReadOnly` |
| **`bind`** | `error`, `param`, `index`, `bindset` | Kody SQLite w `BindError`, sześciowariantowy `TypedParam` (w tym `TpZeroBlob`), deduplikacja gniazd w pięciu formach w `ParamIndex` oraz egzekwowanie operacji bind/reset/clear w `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | Renderowanie literałów SQL w `ExportValue` oraz mostek L6 `from_sql_value`, uporządkowane według zależności `dump_schema`, emitery wierszy `DfInsert`/`DfCsv`/`DfJsonl` oraz uwzględniający cudzysłowy i komentarze `RestoreEngine` |
| **`uri`** | `decode`, `params`, `parser` | Zgodne z RFC 3986 `percent_decode`, scalanie zestawu parametrów zapytania `UriOpenMode`/`CacheMode`/`UriParams` oraz parsowanie URI `file:` |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | Stałe SQLite w `TextEncoding`, rozpoznawanie znaczników BOM UTF-8/UTF-16LE/UTF-16BE oraz heurystyki wykrywania kodowania po bajtach zerowych bez BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | Milisekundowy `DatetimeInstant`, konwersje juliańskie Fliegela–Van Flanderna, parsowanie/renderowanie ISO-8601, 14 modyfikatorów daty SQLite oraz formatowanie `strftime` |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | Lasy `QueryPlanTree`, tabele kodów operacji `VdbeExplainTable` oraz zgodne z CLI renderery `format_query_plan`/`format_vdbe` |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Siedem limitów `LimitDimension`, polityki `Permissive`/`SoftWarn`/`Strict`, dziennik naruszeń `BreachJournal` oraz sprawdzanie kwot w `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Escapowanie literałów SQL, rozwijanie pozycyjnych/numerowanych symboli zastępczych `?` (`sqlite3_expanded_sql`) oraz normalizacja zapytań dla pamięci podręcznej planów (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag` oraz śledzenie stanu transakcji per schemat w `TxnEngine` w ramach dołączonych baz danych |
| **`column`** | `spec`, `value`, `coerce`, `row` | Metadane `ColumnSpec`/`ColumnSpecList`, pięcioklasowy `ColumnValue`, konwersje SQLite `to_int64`/`to_double`/`to_text`/`to_blob` oraz akcesory `ResultRow` |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Sześć wariantów `JournalMode` (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), predykaty odporności na awarie i współbieżności oraz sekwencjonowanie kroków `TransitionPlan` |
| **`lockfile`** | `region`, `state`, `transition` | Stałe blokad zakresów bajtów SQLite przy 1 GiB (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), pięciostanowa hierarchia `LockState` oraz wyznaczanie legalności/operacji `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | Mapowanie `SqliteLogLevel` (`notice`/`warning`/`error`), filtry progowe `LogSink` oraz rozsyłanie w ograniczonym buforze kołowym `LogEngine` (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Skaner kompletności instrukcji SQL `sqlite3_complete_bytes` uwzględniający cudzysłowy, komentarze oraz zagnieżdżenie `CREATE TRIGGER ... BEGIN ... END;` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), detektor cykli `WaitForGraph` dla DST, pula LIFO `DbConnectionPool` ze znacznikami ABA, `SnapshotTable` dla WAL oraz znaczniki `ThreadSafetyMode` |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | `NodeStatTable` per węzeł planu, `OpStatTable` per kod operacji, stos wykonania `ProfileSession` oraz tekstowy renderer `EXPLAIN ANALYZE` |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Generator `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`) oraz `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | Liczniki maksimum (high-water) `StatusCounter`/`CounterPair` oraz telemetria C-API SQLite (`DbStatus`, `ProcessStatus`, `StmtStatus`) z izolowanym `read_and_reset` |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | Wiersze wykorzystania stron B-drzewa (`DbStatTable`), zestawy schematu `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` oraz strumieniowe `generate_series` (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | N-wymiarowa geometria `BoundingBox`, otoczki MBB węzłów liści/wewnętrznych `RNode`, podział `quadratic_split` Guttmana, wstawianie/wyszukiwanie/usuwanie w `RTree` oraz tryby `RangeQuery` |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Kody `DistinctHint` tabel wirtualnych, iteratory `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`, `OnConflictAction` oraz `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | Taksonomie kodów operacji `SQLITE_CONFIG_*` i `SQLITE_DBCONFIG_*`, typowane konwersje `ConfigValue` oraz bramki faz przed inicjalizacją/w trakcie działania/przy zamykaniu w `ConfigEngine` |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode` (`ro`/`rw`), kody `BlobError`, śledzenie granic/ponownego otwarcia w `BlobHandle` oraz walidacja odczytu/zapisu w `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Domyślne wyprowadzanie symbolu `sqlite3_<stem>_init`, niezależne przełączniki poziomu C/SQL w `LoadExtPolicy`, `AutoExtensionRegistry` oraz `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Etapy wznawialnej aktualizacji masowej `RbuStage` (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), monotoniczne liczniki `BpProgress`, wyniki oraz uchwyty `Rbu` |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | Opcje `SQLITE_RECOVER_*` (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), liczniki `RecoveryStats`, wyniki oraz uchwyty `Recover` dla URI/wywołań zwrotnych |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | 48-bajtowa serializacja podwójnej kopii `WalIndexHeader`, 8192-slotowe tablice mapowania stron na ramki `HashGroup`, 5-slotowe śledzenie dolnej granicy w `ReaderMarks` oraz `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | Mutatory gramatyki SQL, bajtów formatu pliku oraz ramek WAL (`Mutator`), starzejący się `Corpus` oraz deduplikujący po sygnaturze `CrashBucket` |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Zamrożona tablica kodów wire/nazw `OpcodeKind` VDBE, układy slotów `OperandShape`, `Effects` czystości/DML/wynoszenia (hoist) oraz mapowanie `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | Kody C-API SQLite `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`) oraz `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Kanoniczne wektory referencyjne formatu wire dla 1–9-bajtowych varintów, typów szeregowych rekordów, bieżących sum kontrolnych WAL oraz komórek liści/wewnętrznych B-drzewa |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | Jednostki ramek okna SQL (`ROWS`/`RANGE`/`GROUPS`), granice, polityki `EXCLUDE`, walidacja `is_well_formed` oraz predykaty szybkiej ścieżki dla całej partycji |
| **`errors`** | `code`, `message`, `engine` | Pakowanie kodów głównych i 32-bitowych `ExtendedCode` (`ExtIoErrRead`/`Write`), przesunięcia parsowania/systemowe errno w `SqlErrorMessage` oraz akcesory `sqlite3_err*` |
| **`changes`** | `counter`, `engine`, `snapshot` | Licznik `ChangeCounter` dla połączenia (wiersze bezpośrednie + pomocnicze, `last_insert_rowid`), 32/64-bitowe opakowania `sqlite3_changes*` oraz delty `ChangeSnapshot` |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, progresywny harmonogram opóźnień (backoff) SQLite (`sleep_ns_for_attempt`) oraz jednoslotowa podmiana procedury obsługi w `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`) oraz semantyka `SQLITE_BUSY` a opróżnianie `close_v2` w `CloseEngine` |
| **`deserialize`** | `flags`, `image`, `engine` | `FlagSet` flag `SQLITE_DESERIALIZE_*`, indeksowany od 1 obraz stron `DbImage`, dopełniający zerami `SerializeEngine` oraz walidacja i pierwszeństwo trybu tylko do odczytu w `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | Miękkie/twarde limity sterty w `MemoryCounter`, opakowania z resetowaniem `sqlite3_memory_used`/`highwater` oraz śledzenie limitów zwalniania `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Obliczanie udziału wolnych stron w `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`) oraz wywoływanie wywołań zwrotnych w `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Śledzenie postępu według liczby stron w `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`) oraz `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Dobrze znane znaczniki wskaźników SQLite (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer` oraz indeksowany od 1, chroniony znacznikiem `BindPointerEngine` |
| **`changegroup`** | `group`, `ingest`, `outcome` | Świadome schematu śledzenie tabel i rozmiaru w `Changegroup`, `IngestKind` (`IkBuffered`/`IkIterator`) oraz `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Predykaty tabeli kolumn dla `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags` oraz `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Wyzwalacze progu stron w `AutoCheckpoint` (domyślnie 1000 stron), obliczanie pozostałych ramek w `CheckpointProgress` oraz `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Gniazda uchwytów per argument w `AuxRegistry`, warianty `FnResult` oraz `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | Deskryptory UTF-8/UTF-16/leniwe w `CollationSpec`, `NeededHook`/`NeededOutcome` oraz kontrole kodowania w `validate` |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec` oraz sprawdzanie granic w `validate_n_arg` (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), metadane kolumn/rekursji w `CteDefinition` oraz wyszukiwanie i wykrywanie duplikatów w `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), typowane rekordy `ExecRow`/`ExecColumn` oraz `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | Kody i możliwość zapisu w `FileCtrlOp` (`SQLITE_FCNTL_*`), `FileCtrlRequest` oraz kaskadowanie w łańcuchu VFS w `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Wyprowadzanie plików pomocniczych (*sidecar*) w `FilenameHandle` (`-journal`, `-wal`, `-mj`), uporządkowane `UriParameters` oraz akcesory `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Reguły zachowywania wiązań w `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) oraz zwijanie trwałego błędu ostatniego kroku w `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | Wartownicy NULL w `OpaqueHandle` oraz `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) z zachowaniem uchwytów przy błędzie OOM po przekroczeniu twardego limitu |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), pojemność strony pnia z 8-bajtowym nagłówkiem i 4-bajtowymi slotami (`max_leaves_in_trunk`) oraz geometria `TrunkHeader` |
| **`fts5_api`** | `api`, `registration` | Bramkowanie wersji tablicy wirtualnej `Fts5Api` (`iVersion >= 3` dla tokenizerów v2) oraz tablice `Fts5Registry` tokenizerów i funkcji pomocniczych ze sprawdzaniem duplikatów |
| **`fts5_ranking_api`** | `params`, `score` | Walidacja `Bm25Params` (`k1=1.2`, `b=0.75`) oraz punktacja BM25 w `idf_rank`, `term_score`, `accumulate` i odwrócona polaryzacja `sqlite_polarity` |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Bramki zachowywania/zmiany kolejności w `JoinKind`, konstruktory ON/NATURAL w `JoinAliasPair` oraz `JoinStrategy` (`JsLeftThenRightFillup` dla FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (domyślne `VIRTUAL` wobec zajmującego miejsce na dysku `STORED`) oraz dopuszczalność ograniczeń w `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Przechowywanie nagłówków i wierszy w `ResultMatrix` (spłaszczone komórki `(nRow + 1) * nColumn`) oraz walidacja arności w `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | Klasyfikacja `ExprRefKind` oraz `HavingClauseVerdict` (`classify`) odrzucający gołe kolumny i nieagregujące klauzule HAVING bez GROUP BY |
| **`hot_journal_detector`** | `signal`, `verdict` | Sondy `HotJournalSignal` i pięciostanowe decyzje odtwarzania w `HotJournalVerdict` (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) |
| **`identifier_quote_api`** | `style`, `classify` | Reguły cytowania `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), klasyfikacja ograniczników `classify` oraz gramatyka identyfikatorów `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | Rozstrzyganie ASC/DESC dla `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`), `compare_null_vs_val` oraz konstruktory sortowania/kolacji w `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), pokrycie/formatowanie w `IndexDescriptor` oraz ranking planisty w `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) oraz idempotentne uruchamianie podsystemów w `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Ustawienia domyślne `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) oraz dokładne sondy przepełnienia `Int64` dla `add`/`sub`/`mul`/`div`/`neg` (w tym `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Ośmiowariantowe poziomy istotności strukturalnej/logicznej w `FindingKind` oraz gromadzenie wierszy `PRAGMA integrity_check` w `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Automat stanów `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` oraz `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | Monotoniczny nanosekundowy `Deadline` (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) oraz jednorazowy sterownik tyknięć `DeadlineEngine` |
| **`io_methods`** | `method_set`, `version` | Zestawy możliwości v1/v2/v3 `sqlite3_io_methods` (`supports_wal`, `supports_mmap`) oraz walidacja spójności `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), strażnik stanu końcowego `StmtCursor` oraz sterowniki `step_once`/`collect_all` |
| **`journal_header_api`** | `constants`, `header` | 28-bajtowa liczba magiczna nagłówka dziennika rollback (`0xD9D505F920A163D7`), walidacja rozmiarów sektora/strony będących potęgą dwójki oraz wartownik nieznanej długości `0xFFFFFFFF` |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Pięć klas czystości/wyjścia `JsonFnKind` oraz 16-funkcyjny rejestr SQLite JSON1 `FnEntry` ze sprawdzaniem stałej i zmiennej arności |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` wobec rekurencyjnego `json_tree`), predykaty kontenera/skalara `JsonTypeName` oraz 8-kolumnowe metadane `WalkRow` |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`) oraz poprawność składniowa `JsonPath`, wykrywanie symboli wieloznacznych i bramki ścieżek konkretnych |
| **`json_subtype`** | `tag`, `dispatch` | Znacznik podtypu `'J'` (`0x4A`), 4-bitowe półbajty `JsonbKind` (`0x0..0xF`) oraz reguły propagacji i usuwania podtypów w `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | 13-wariantowa taksonomia półbajtów `JsonbElementType` oraz kodek `Header` JSONB (1-bajtowy wbudowany / 1-2-4-8-bajtowy rozszerzony) ze sprawdzaniem pustego ładunku |
| **`keyword_api`** | `table`, `engine` | Stabilna tablica wielkoliterowych słów kluczowych SQLite (`keywords`, `keyword_count`) oraz ograniczony długością, niewrażliwy na wielkość liter `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), użyteczność według pozycji gramatycznej oraz niewrażliwe na wielkość liter `find` |
| **`limits_api`** | `category`, `budget` | Wszystkie 12 kategorii `SQLITE_LIMIT_*`, górne ograniczenia `default_hard_max` oraz semantyka odczytu/obniżania/przycinania dla połączenia w `LimitBudget.sqlite3_limit` |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (domyślnie 120 KB, tryb dwurozmiarowy, sprawdzanie dopasowania slotów) oraz śledzenie współczynnika trafień, wyczerpania i szczytu w `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Deterministyczne harmonogramy testów ENOMEM (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) oraz licznik błędów `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Indeksy `MetaSlot` nagłówka bazy danych (`0..7`, `15`), sprawdzenia formatu schematu `WITHOUT ROWID` oraz predykaty `SchemaRow` / autoindeksów w `sqlite_schema` |
| **`math_fn_package`** | `kind`, `registry` | Siedem grup funkcji matematycznych SQLite (`MathKind`) oraz 30-elementowy rejestr `MathEntry` z wyszukiwaniem zmiennej arności dla `log` |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Kontrole wykonalności `sqlite3_mem_methods` (`is_viable`/`missing_methods`), rozliczanie w `MemMethodStats` oraz 8-bajtowe `default_roundup` |
| **`memdb_vfs_api`** | `policy`, `uri` | Limity maksymalnego rozmiaru i niezmienności `MemdbPolicy` (`fits`, `set_max_bytes`) oraz parsowanie trybu pamięci podręcznej URI `:memory:` / `file:/memdb` w `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Przycinanie do górnego limitu `SQLITE_MAX_MMAP_SIZE` w `MmapPolicy` oraz geometria zawierania i nakładania się przesunięć/zakresów w `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Jedenaście kodów SQLite `MutexClass`, reguły szybkiej wobec rekurencyjnej własności w `MutexState` oraz `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) oraz sprawdzenia debugowe `sqlite3_mutex_held` / `sqlite3_mutex_notheld` w `MutexAssertEngine` wobec operacji pustych w wydaniu release |
| **`next_stmt`** | `stmt_list`, `engine` | Uporządkowany według wstawiania rejestr aktywnych instrukcji `StmtList` oraz przechodzenie instrukcji połączenia przez `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Siedem wariantów barier zmiany kolejności `Reason` (`CROSS JOIN`, złączenia zewnętrzne, zmaterializowane CTE) oraz krata bitowa `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Walidacja flag `SQLITE_OPEN_*` w `OpenV2Flags`, rozwiązywanie `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) oraz wyniki `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) oraz idempotentne śledzenie wywołań `sqlite3_os_init` / `sqlite3_os_end` w `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | Geometria 4-bajtowego nagłówka strony przepełnienia (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) oraz zliczanie stron w `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | 8-bajtowe wyrównanie `round_up` dla `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) oraz predykaty alokacji i dodatkowego slotu w `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Siedem niezmienników blokowania/odczytu/zapisu w `PagerState` oraz przejścia `step` dla `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Metadane predykatu/arności w `PartialIndexSpec` oraz trójwartościowa klasyfikacja `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Flagi przypięcia/brudnej strony/możliwości usunięcia w `PageSlot`, usuwanie i przycinanie LRU w `PCache` oraz fasada `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` |
| **`pcache_dirty_list`** | `state`, `list` | Czterostanowy typ `DirtyState` (`clean`/`dirty`/`writing`/`pinned`) oraz `touch`, `first_evictable` i zliczanie opróżnień na liście MRU/LRU `DirtyList` |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), wykonalność `PcacheMethodSet` dla `sqlite3_pcache_methods2` oraz `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Pięć klas mutowalności `PragmaCategory` oraz kanoniczna tabela SQLite PRAGMA (`all_pragmas`, niewrażliwe na wielkość liter `find`) |
| **`prefix_like_opt`** | `pattern`, `range` | Ekstrakcja literalnego prefiksu `LIKE`/`GLOB` (`extract_prefix`, `is_pure_literal`) oraz półotwarte granice planera `[lo, hi)` w `PrefixRange` |
| **`prepare`** | `flags`, `request`, `result` | Flagi v3 `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), żądania `PrepareApiVersion` oraz funkcje pomocnicze statusu `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), śledzenie rowid i kolumn w `PreupdateContext` oraz strażniki dostępu `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | Specyfikatory konwersji `printf` w SQLite (`%q`/`%Q`/`%w`/`%z`), ograniczone formatowanie w `PrintfBuilder` oraz liczniki w `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Inicjalizacja `PrngSeed`, deterministyczny generator strumienia klucza `Arc4State` oraz pobory bajtów/int64 w `PrngEngine` z `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | Interwały N operacji w `ProgressHandler`, decyzje o przerwaniu w `ProgressTick` oraz rozliczanie wywołań zwrotnych kodów operacji VM w `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Rodzaje podzapytań i widoków w `PushdownTarget` oraz reguły planera `PushdownEligibility` blokujące `LIMIT`, funkcje okienkowe lub `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | 21-regułowy katalog `FlatteningRule` oraz warunki wstępne `FlattenContext` bramkujące spłaszczanie podzapytań do zapytania zewnętrznego |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) oraz decyzje o wynoszeniu niezmienników pętli w `HoistPlan` |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (sprawdzenia operacji pustych `zero`/`negative`/`positive`) oraz rozliczanie ponownego zasiewania i wypełniania w `RandomnessEngine` (`drive`) |
| **`rebaser`** | `config`, `handle`, `outcome` | Konfiguracja ładunku changegroup w `PriorRebase`, cykl życia konfiguracji/notowania/zwalniania w `Rebaser` oraz kody statusu `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | Właściwości `TraversalMode` BFS/DFS oraz rozliczanie kolejkowania, pobierania, podglądu i maksimum w `WorkQueue` dla rekurencyjnych CTE |
| **`release_memory_global`** | `request`, `engine` | Sprawdzenia budżetu bajtów w `ReleaseRequest` oraz rozliczanie odzyskiwalnej puli `sqlite3_release_memory` w `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), rodzaje skalar/blob/zeroblob w `ResultPayload` oraz sloty podtypu/nadpisywania w `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | Projekcje `*`/kolumna/rowid/wyrażenie w `ReturningSpec`, komórki `ReturningRow` oraz emisja wierszy ze sprawdzaniem arności w `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Dopasowanie arności skalarów/krotek w `RowShape`, operacje porównania i bezpieczne dla NULL w `CmpOp` oraz trójwartościowa logika `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Możliwości `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) oraz polityki alokacji monotonicznej i ponownego skanowania `scheme_for` |
| **`rtree_geom`** | `verdict`, `registration` | Predykaty przycinania `RtreeVerdict` (`outside`/`partial`/`inside`) oraz deduplikowane według `(name, kind)` wywołania zwrotne `GeomRegistry` |
| **`rtree_index_info`** | `bbox`, `node` | N-wymiarowa geometria poprawności/przecięcia/zasięgu `RtreeBBox` oraz progi rozgałęzienia, niedopełnienia i przepełnienia stron węzłów R-drzewa |
| **`savepoint_ops_api`** | `op`, `stack` | Predykaty `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) oraz semantyka zagnieżdżonego odwijania stosu w `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | Taksonomia pól `SQLITE_SCANSTAT_*`, dopasowanie kształtu `FetchRequest`/`ScanValue` oraz resetowanie liczników w `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Siedmiofazowe reguły blokad/przejść `Phase` (`init`..`done`/`failed`) oraz śledzenie postępu wierszy/indeksów w `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), znane identyfikatory aplikacji oraz silnik `VersionEngine` tylko do odczytu/do zapisu |
| **`session_api`** | `handle`, `op`, `outcome` | Dołączanie tabel w `SessionHandle`, 12 producentów/mutatorów `SessionOp` oraz znormalizowane funkcje pomocnicze statusu `SessionOutcome` |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), kwalifikacja tabel rowid/wirtualnych oraz reguły rejestrowania w `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Nazewnictwo tabel pomocniczych (shadow) dla FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) oraz R-drzewa (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Zamykanie pięciu podsystemów w kolejności `init_order`/`shutdown_order`, śledzenie `ShutdownPhase` oraz mikrokroki w `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | Obsługa operacji pustych/konwersji nanosekund w `SleepRequest` oraz rozliczanie przycinania do minimum `sqlite3_sleep` w `SleepEngine` |
| **`snapshot_api`** | `handle`, `op`, `result` | Porządkowanie/zwalnianie `SnapshotHandle` według znacznika poziomu WAL, 6 predykatów `SnapshotOp` oraz kody `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | Porównywanie generacji/cookie WAL w `SnapshotIsolationHandle` oraz reguły `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Śledzenie wartości szczytowej w `SoftHeapLimit`, zdarzenia `PressureCallback` oraz odzyskiwanie/kontrola twardego limitu w `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | Czterostanowy `SorterState`, deskryptory zrzutu `PmaRun` oraz sterownik automatycznego zrzutu/scalania/opróżniania `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Logika progowa `CompressionDecision` (`too-small`/`store`/`compress`) oraz funkcje pomocnicze plików/katalogów/współczynnika kompresji w `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Reguły zwykłego i okienkowego `CallbackSlot` (`xStep`/`xFinal`/`xValue`/`xInverse`) oraz rozliczanie aktywnego okna w `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | Liczniki `StmtCounters` dla `SQLITE_STMTSTATUS_*`, flagi `busy`/`readonly`/`explain` oraz oryginalny/rozwinięty/znormalizowany SQL w `SqlView` |
| **`stmt_param_mapping`** | `form`, `mapping` | Taksonomia `StmtParamForm` dla `?`/`?NNN`/`:name`/`@name`/`$name` oraz alokacja/rozwiązywanie slotów numerowanych od 1 w `Mapping` |
| **`strcmp_api`** | `compare`, `glob`, `like` | Iteracyjne `sqlite3_stricmp`, ograniczone `sqlite3_strnicmp`, rozróżniające wielkość liter `sqlite3_strglob` oraz `sqlite3_strlike` ze znakiem ucieczki |
| **`subjournal_api`** | `mark`, `record` | Punkty wycofania/obcięcia punktu zapisu w `SubjMark` oraz długość na dysku (`4 + page_size`) i przesunięcia bajtowe w `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Metadane `SubProgram` dla wyzwalaczy/CTE, limity głębokości/cykli w `RecursionGuard` oraz unieważnianie tabel w `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | Spójność `ColumnInfo` oraz reguły `affinity_hint` SQLite i opakowania wyszukiwania `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Strażnik zamrożenia przed inicjalizacją `PathSlot` oraz dwuslotowy `TempPathEngine` (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Predykaty bezpieczeństwa produkcyjnego dla 29-wariantowego `TestCtrlOp` (`SQLITE_TESTCTRL_*`) oraz śledzenie wywołań w `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | Warstwowy `CoverageReport`, tryby porównania `DiffResult`, `StepClock`/`DstLedger`, fuzzery `PropertyMutator` oraz wektory bajtowe |
| **`threadsafe`** | `mode`, `engine` | Kodeki `TsMode` (`single-thread`/`multi-thread`/`serialized`) oraz polityka wyłącznie obniżania poziomu w `ThreadsafeEngine` |
| **`token_kind_api`** | `kind`, `properties` | 13-klasowa taksonomia SQL `TokenClass` (`meaningful`/`literal`/`comment`) oraz funkcje pomocnicze zakresów bajtowych `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | `TokenizerMethod` FTS5 (`xCreate`/`xDelete`/`xTokenize`), flagi trybu `xTokenize` oraz `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | Konstruktory `SqliteTraceEvent`/`TraceMask`, typowane rekordy `TracePayload` oraz `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | Przestarzałe `sqlite3_trace`/`sqlite3_profile` w `LegacyHookKind` oraz dyspozycja slotów w `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `TraceEventMask` dla `SQLITE_TRACE_*`, kontrole wartości null w `CallbackSpec` oraz rozliczanie zdarzeń dostarczonych/odrzuconych w `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `TriggerTiming` dla `BEFORE`/`AFTER`/`INSTEAD OF`, widoczność `OLD`/`NEW` w `TriggerEvent` oraz konstruktory `TriggerSpec` |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Siedmiofazowe reguły odzyskiwania `TpcPhase` oraz wielobazowe zatwierdzanie i odłączanie poddziennika/dziennika głównego w `TpcCoordinator` |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `BeginMode` dla `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`, `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`) oraz kody `TxnOutcome` |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | Reguły `PRIMARY KEY`/`UNIQUE`, pięć akcji referencyjnych `UniqueFkAction` oraz `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | Właściwości `LockStyle` dla `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` oraz mechanizm doboru stylu blokowania `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Rejestracja/anulowanie w `RegistrationRequest` oraz odrzucanie zakleszczeń z wykrywaniem cykli w `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `SourceKind` dla `UPDATE ... FROM` (`table`/`subquery`/`cte`/`vtab`) oraz poprawność składniowa względem samozłączenia w `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), częściowe predykaty `ConflictTarget` oraz konstruktory `UpsertClause` |
| **`utf16_codec`** | `byte_order`, `codec` | Zamiana par bajtów w `ByteOrder` (`LE`/`BE`), `encode_u16`/`decode_u16` oraz funkcje pomocnicze długości jednostek kodowych UTF-16 |
| **`vacuum_into_api`** | `mode`, `spec` | Reguły blokowania i współbieżności `VacuumMode` (`in_place`/`into`) oraz walidacja dołączonych baz i celu w `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), flagi `SqliteApiValue` (`frombind`/`nochange`/`subtype`) oraz akcesory `sqlite3_value_*` |
| **`value_dup_api`** | `handle`, `registry` | Śledzenie czasu życia w `DupHandle` oraz kontrole podwójnego zwolnienia `sqlite3_value_dup`/`sqlite3_value_free` w `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | Kody typów SQL w `MemKind`, wzajemnie wykluczające się maski bitowe własności `MEM_*` oraz strażniki resetowania i spójności w `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Czyste niezmienniki strukturalne uporządkowania/wypełnienia B-drzewa, układu nagłówka SQLite, semantyki złączeń i agregacji, krat znaczników VDBE oraz odzyskiwania WAL |
| **`version_api`** | `identity`, `compile_option`, `engine` | Formatowanie numeryczne i tekstowe `LibVersion`, niewrażliwy na wielkość liter `OptionRegistry` oraz fasady `sqlite3_libversion`/`compileoption_*` |
| **`vfs_api`** | `entry`, `registry` | Dopasowywanie wyszukiwania w `VfsEntry` oraz `register`/`find`/`unregister` z promocją domyślnego VFS w `VfsApiRegistry` |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), regiony 32 KiB oraz walidacja 8-slotowych blokad `SQLITE_SHM_*` |
| **`view_variants_api`** | `scope`, `spec` | Reguły trwałości `ViewScope` (`main`/`temp`/`attached`) oraz specyfikacje aliasów kolumn i klauzuli IF NOT EXISTS w `ViewSpec` |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) oraz kwalifikowalność do `SELECT *`/klucza głównego w `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Wyszukiwanie dla poszczególnych ograniczeń w `CollationTable` oraz akcesory `sqlite3_vtab_collation` z awaryjnym porządkiem `BINARY` |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` z `bHandle`) oraz stan dyspozycji `sqlite3_vtab_in` w `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Weryfikacja wymaganych slotów w `VtabModuleMethodSet`, wykrywanie tabel eponimicznych oraz kontrole spójności `iVersion` 1–4 |
| **`wal2_mode_api`** | `slot`, `engine` | Role dwuslotowego `WalSlot` (`wal-0`/`wal-1`) oraz rotacja pojedynczego pisarza i checkpointing w `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | Rozmiary nagłówków WAL 32B/24B, liczby magiczne LE/BE, rozmiary stron będące potęgami dwójki, kontrole ramek zatwierdzających i dopasowanie soli (salt) |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` oraz krokowy `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Indeksowalność (sargability) w `TermOp`, reguły zakresu i równości złączeń oparte na maskach bitowych kursorów w `WhereTerm` oraz statystyki członów w `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Stałoprzecinkowa arytmetyka `logest` (`from_int`/`mul`/`div`/`add`) oraz dobór kosztu, liczności i dominacji w `WhereLoop` |
| **`win32_vfs_paths`** | `kind`, `prefix` | Win32 `PathKind` (`drive_absolute`/`unc`/`device`/...) oraz decyzje o prefiksach `\\?\` / `\\?\UNC\` dla `MAX_PATH` (`>260`) |
| **`window_partition_api`** | `boundary`, `runner` | Porównywanie kluczy partycji w `BoundaryVerdict` (`first`/`continue`/`boundary`) oraz śledzenie wierszy i partycji w `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) oraz kontrole poprawności ograniczeń i pushdownu w `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | `MatrixAffinity` SQLite §3.1 (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), reguły STRICT, priorytet koercji oraz niewrażliwe na wielkość liter `classify` |
| **`alter_table_api`** | `restriction` | Taksonomia `Rejection` dla `ALTER TABLE` (`classify_add_column`/`classify_drop_column`) obejmująca ograniczenia PK/UNIQUE/NOT NULL/FK/widoków |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, kontrole zastrzeżonych nazw `main`/`temp` oraz limity schematów i niewrażliwe na wielkość liter wyszukiwanie w `AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Dwukierunkowe mapowanie kodów `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`) oraz cykl życia slotów i odrzucanie przygotowania (prepare) w `AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | 32-bitowe ograniczenia v1 / 64-bitowe ograniczenia v2 w `BindBlobSpec` oraz kody statusu `sqlite3_bind_blob` (`0`/`25`/`21`/`18`) i `bound_size` w `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` oraz wyszukiwanie liczby/nazwy/indeksu numerowane od 1 w `ParamTable` |
| **`bind_text_v2`** | `spec`, `engine` | Walidacja parzystej liczby bajtów UTF-8/UTF-16 w `BindTextSpec` oraz wiązanie slotów i odrzucenia `sqlite3_bind_text` w `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | Walidacja zakresu v1/v2 w `ZeroBlobSpec`, przycinanie ujemnych rozmiarów v1 do pustych blobów oraz `ZeroBlobBindEngine` ograniczany przez `LimitBudget` |
| **`bitvec_api`** | `node`, `bitvec` | 512-bajtowe/4096-bitowe progi `NodeKind` (`leaf`/`hash`/`internal`) oraz gęstość i promocja od 126 elementów w `Bitvec` |
| **`bitvec_test_api`** | `bitvec`, `harness` | Zaokrąglana do bajtów mapa bitowa `PagerBitmap` (`get`/`set`/`clear`/`reset`) oraz środowisko testowe `TestOp` zliczające duplikaty/chybienia/wypełnienie |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | Predykaty `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) oraz kontrole przepełnienia (overflow) i niezmienników strukturalnych w `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | Flagi `SQLITE_CHANGESETAPPLY_*` (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` oraz `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Kody przewodowe `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) oraz `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Pochłanianie domkniętego zakresu ramek numerowanego od 1 w `FrameRange` oraz przejścia stanów, zaległości i współczynnik postępu w `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) oraz przebiegi weryfikacji bajtów rezerwowych i `SQLITE_FCNTL_CKSM_FILE` w `CksmEngine` |
| **`client_data`** | `registry` | Nazwane sloty uchwytów przypisane do połączenia w `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` i `close` |
| **`collation_policy_api`** | `policy`, `compare` | Reguły `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) oraz bajtowe `compare` z ujednolicaniem wielkości liter ASCII i obcinaniem końcowych spacji |
| **`column_origin`** | `info`, `engine` | Kontrole wyrażeń pochodnych w `ColumnOriginInfo` oraz akcesory `sqlite3_column_{database,table,origin,decltype}` w `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | Zliczenia bajtów i jednostek kodowych LE/BE w `U16ColumnView` oraz akcesory `sqlite3_column_text16`/`sqlite3_column_bytes16` w `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | Maszyna stanów `CommitPhase` oraz dwufazowe zatwierdzanie (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), wycofywanie i reset w `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) oraz niewrażliwe na wielkość liter wyszukiwanie flag `SQLITE_*` |
| **`create_table_default_cols`** | `implicit`, `infer` | Niejawne reguły aliasów `rowid`/`_rowid_`/`oid` oraz wnioskowanie kolumn w `CREATE TABLE ... AS SELECT` i rozróżnianie kolizji `_N` |
| **`cross_db_ref_api`** | `reference`, `resolver` | Kontrole kwalifikacji i zastrzeżonych schematów w `CrossDbTableRef` oraz rozwiązywanie `main → temp → attached` w `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, nagłówek/separator/cudzysłowy) oraz wnioskowanie `infer_schema` dla `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | Flagi maski bitowej `BTREE_*` (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) oraz kody `CursorHint` (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Kontrole wartości null/wskaźnika w `FileObjectHandle` oraz wyszukiwanie `sqlite3_database_file_object` dla schematu w `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | Metadane schematów `main`/`temp`/dołączonych w `DbHandle` oraz akcesory `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` |
| **`db_release_memory_api`** | `lookaside`, `engine` | Alokacja/opróżnianie stałych bloków (slab) w `Lookaside` oraz odzyskiwanie pamięci lookaside i pamięci podręcznej stron `sqlite3_db_release_memory` w `DbReleaseEngine` |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Kontrole strony 1/NULL w `DbPageRow` oraz werdykty zapisu dla trybu tylko do odczytu, writable-schema na stronie 1 i aktywnej transakcji w `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | Kontrole struktury `CREATE` w `DeclarationText` oraz pamięć podręczna akceptacji/odrzuceń `sqlite3_declare_vtab` w `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | Długości `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) oraz reguły literałów i wyrażeń w `ADD COLUMN` w `DefaultForm` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Moment sprawdzania przy instrukcji vs zatwierdzeniu w `FkMode` (`IMMEDIATE`/odraczalne) oraz bezpieczeństwo zatwierdzania dla oczekujących/rozwiązanych naruszeń w `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Konwersja w obie strony `BindDestructorKind` (`SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom`) oraz liczniki wywołań w `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) oraz `resolve` dla identyfikatora i awaryjnego traktowania jako starszego literału napisowego (z odrzucaniem `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | Deduplikacja w `KeepList`, `recommended_safe_keep` oraz podział na zachowywane/usuwane moduły w `build_plan` dla `DropPlan` |
| **`eqp_node_emitter`** | `node`, `render` | Odporne na cykle zliczanie głębokości i zapytania o potomków w `EqpNode`/`EqpTree` oraz wcinane przez `\|--` funkcje `render_line`/`render_all` |
| **`exec_row_callback`** | `row`, `verdict` | Kontrole arności/poprawności w `ExecCallbackRow` oraz mapowanie niezerowych wartości zwrotnych na `SQLITE_ABORT` (`4`) w `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`, `formatter` | Ośmiokolumnowe konstruktory `ExplainOpcodeRow` (`p1`–`p5`, opcjonalny komentarz) oraz rozdzielane pionową kreską `format_row` dla powłoki |
| **`expr_const_folding`** | `level`, `classify` | Czteropoziomowa krata dolnego kresu (meet lattice) `ConstLevel` (`variable`..`compile_const`), ograniczanie funkcjami deterministycznymi oraz wynoszenie poza pętlę wierszy |
| **`expr_decorrelation`** | `position`, `eligibility` | Kształty półzłączeń, antypółzłączeń i podzapytań skalarnych w `SubqueryPosition` oraz kwalifikacja `classify` w `ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | Znakowanie `ExprKey` (`column`/`expression`) oraz klasyfikacja indeksów zwykłych, mieszanych i czysto wyrażeniowych w `ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | Taksonomia 32 operatorów `ExprOp`, 11 poziomów priorytetów SQLite (`1..11`) oraz łączność `left`/`right`/`non` |
| **`extended_codes`** | `state`, `engine` | Przełącznik `ExtendedCodeState` oraz maskowanie do 8-bitowego kodu podstawowego lub przepuszczanie pełnego kodu w `sqlite3_extended_result_codes`/`project_code` |

#### Katalogi flag VFS oraz jednoplikowe katalogi `a..c` {#vfs-flags-and-a-c-catalogues}

| Grupa | Objęte katalogi | Powierzchnia |
| --- | --- | --- |
| **Flagi VFS L0** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, klasy rozmiarów zapisów atomowych `SQLITE_IOCAP_*`, przejścia §7.4 dla `SQLITE_LOCK_*`, 8-gniazdowe `SQLITE_SHM_*` / zaokrąglanie do 32 KiB oraz maski bitowe `SQLITE_SYNC_*` |
| **Agregacje, wiązanie parametrów i filtry Blooma** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | Gniazda `sqlite3_aggregate_context`, haki `xStep`/`xFinal`/`xValue`/`xInverse`, monotoniczny `AUTOINCREMENT`, walidacja uchwytu kopii zapasowej, interfejsy API liczby/indeksu/nazwy/destruktora wskaźnika/czyszczenia parametrów oraz heurystyki FPR filtrów Blooma |
| **Równoważenie B-drzew, operacje wyszukiwania i wycofywanie busy** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 niezmienników B-drzewa, wybór strategii `balance_quick`/`deeper`/`nonroot`, inwersje wyszukiwania `EQ`/`GE`/`LE`/`GT`/`LT`, 12-krokowy harmonogram ponowień busy oraz filtry tabeli wirtualnej `carray()` |
| **Bramki i dobór rozmiarów PRAGMA** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | `application_id` BE przy przesunięciu 68, reguła pustej bazy dla `auto_vacuum`, bramka planera `automatic_index`, `cache_size` w KiB (`-2000`) lub stronach, składanie wielkości liter ASCII w `LIKE`, `SQLITE_CORRUPT` w `cell_size_check` oraz dostępność `compile_options` |
| **Wyrażenia SQL, kolumny i konflikty** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | Trójwartościowe `BETWEEN`/`CHECK` (`275`), kształty `CASE`, `char`/`unicode`/`hex`/`unhex`, konwersje liczby/decltype/pochodzenia/typu kolumn, `UNION`/`INTERSECT`/`EXCEPT`, pomijanie NULL w `concat_ws` oraz akcje `ON CONFLICT` |

#### Jednoplikowe katalogi `d..j` {#d-j-single-file-catalogues}

| Grupa | Objęte katalogi | Powierzchnia |
| --- | --- | --- |
| **Introspekcja połączenia, błędy i zwalnianie pamięci** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | Fazy `sqlite3_data_count`, opróżnianie brudnych stron `cacheflush`, nazwy plików schematów i powody trybu tylko do odczytu, zwalnianie pamięci na połączenie, strażniki zapisu `dbpage`, 13 kodów `SQLITE_DBSTATUS_*`, przesunięcia bajtowe błędów i tablice `errstr` oraz czasy życia `sql`/`expanded_sql`/`normalized_sql` |
| **Bramki PRAGMA, tryby dziennika i przyrostowy vacuum** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | Wykrywanie zmian `data_version`, bramkowanie zatwierdzania `foreign_keys` / `defer_foreign_keys`, fragmentacja `freelist_count` i zalecenia vacuum, strażniki kroku `incremental_vacuum(N)`, sześć profili `journal_mode`, planowanie przejść pod blokadą wyłączną oraz przycinanie `journal_size_limit` |
| **DDL/DML, klucze obce, widoki i tryby konfliktów** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | Parser typów deklarowanych `(N, M)` z nasyceniem powyżej 19 cyfr, zbiory zachowywane `sqlite3_drop_modules`, kontrole `DROP VIEW [IF EXISTS]`, 7-fazowa kolejność zapisu wyzwalaczy/FK, wiersze `PRAGMA foreign_key_check` oraz czasowniki konfliktów `INSERT OR` (`1..5`) |
| **Wyrażenia, wskazówki planera, literały i haszowanie identyfikatorów** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Jednostki i modyfikatory daty/czasu, powinowactwo wyrażeń §4.2 i pierwszeństwo `COLLATE`, strategie materializacji podzapytań `IN`, klasyfikacja literałów REAL vs INTEGER, niewrażliwa na wielkość liter `HashTable`, wskazówki `INDEXED BY`/`NOT INDEXED` oraz maski bitowe wskazówek skanowania |
| **Funkcje SQL, agregacje JSON, FTS5 i tabele wirtualne** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | Specyfikatory `%q`/`%Q` funkcji `printf`/`format`, 13 pomocniczych wywołań zwrotnych FTS5 i renderowanie trafień `offsets()`, wartości domyślne/kierunki `generate_series`, redukcje zakresów prefiksowych `LIKE`/`GLOB`, trójwartościowe `iif()` oraz akumulatory `json_group_array`/`json_group_object` o podtypie `'J'` |

#### Jednoplikowe katalogi `j..r` {#j-r-single-file-catalogues}

| Grupa | Objęte katalogi | Powierzchnia |
| --- | --- | --- |
| **JSON1, słowa kluczowe, operatory SQL oraz funkcje pomocnicze NULL/liczbowe** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | Reguły JSON merge-patch RFC 7396, 8-kolumnowy mechanizm przechodzenia `json_each`/`json_tree`, 147 słów kluczowych SQLite, walidacja `LIKE ESCAPE`, strażniki przepełnienia `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, koercje powinowactwa NUMERIC oraz parsowanie literałów dziesiętnych/`0x`/`0b`/naukowych |
| **Kolacje, sortowanie, długości bajtowe oraz wbudowane funkcje PRNG** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | Składanie wielkości liter ASCII `NOCASE` i rozdział polityk ICU, szerokości typów serializacji `octet_length()` (w tym `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` i granice indeksów kolumn, strumień automatycznego inicjowania/ponownego ziarnowania `sqlite3_randomness` oraz ograniczanie `random()`/`randomblob(n)` |
| **Bramki PRAGMA, przełączniki oraz polityki trwałości** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | Przepisywania zmian nazw `legacy_alter_table`, format schematu `1..4`, `locking_mode` WAL-bez-SHM i leniwe przełączania, `analysis_limit`, odroczone przełączanie `foreign_keys`, maski bitowe `optimize`, bramki `SQLITE_READONLY` (`8`) dla `query_only`, `synchronous` `OFF`..`EXTRA` oraz reguły WAL dla `read_uncommitted` |
| **Pamięć, pamięć podręczna stron, mmap, regulacja tempa kopii zapasowej i write-back** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Podzielone pule lookaside małe/duże, zaokrąglanie do rozmiaru strony i limity `mmap_size`, regulacja tempa/ETA w `sqlite3_backup_step`, dobór rozmiaru `cache_size` dla `-2000` KiB, kontrole potęg dwójki w `page_count` (`512..65536`) oraz budżety asynchronicznego zapisu zwrotnego (write-back) z wiadrem żetonów |
| **Flagi open/prepare, muteksy, tyknięcia postępu i tryby tylko do odczytu** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 klas `SQLITE_MUTEX_*`, 11 flag `SQLITE_OPEN_*` i kontrole konfliktów, wieloinstrukcyjne przechodzenie ogona komentarzy/białych znaków SQL, flagi przypinania `SQLITE_PREPARE_*`, tyknięcia `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 rozszerzonych kodów `SQLITE_READONLY_*` oraz rozwiązywanie trybu awaryjnego `-shm` tylko do odczytu |

#### Jednoplikowe katalogi `r..z` {#r-z-single-file-catalogues}

| Grupa | Objęte katalogi | Powierzchnia |
| --- | --- | --- |
| **Wyzwalacze, PRAGMA, trwałość i ustawienia temp/WAL** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Bramki głębokości rekurencyjnych wyzwalaczy i `SQLITE_TOOBIG` (`18`), unieważnianie cookie schematu `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), ryzyka `synchronous` dla WAL/rollback, rozwiązywanie nośnika `temp_store`, migracje `user_version` przy przesunięciu 60, plany obcinania `VACUUM` oraz 1000-ramkowy `wal_autocheckpoint` |
| **Cykl życia instrukcji, scanstatus, telemetria i stan transakcji** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 kodów operacji `SQLITE_SCANSTAT_*` i 9 `SQLITE_STMTSTATUS_*`, sondy `stmt_busy`/`expired`/`isexplain`/`readonly`, klasy errno POSIX/Windows, 64-bitowe liczniki zmian z nasyceniem 32-bitowym, maski `SQLITE_TRACE_*`, podwyższanie `txn_state` dla wielu schematów oraz zakresy `update_hook` |
| **Planer, statystyki, podzapytania, sortery i podprogramy VDBE** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | Obrazy przed/po dla `RETURNING`, odwrotne skanowania `ASC`/`DESC`, przebiegi zrzutu (spill) i scalania K-kierunkowego sortera, wiersze i bloby `sqlite_stat1`/`sqlite_stat4`, równowaga zawieszania/wznawiania korutyn, strategie spłaszczania/materializacji/korutyny, blokery obcinania dla `DELETE`, spłaszczanie `UNION ALL` oraz stosy podprogramów VDBE |
| **Wartości, kodowanie, konstruktory, funkcje SQL i parametry URI** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | Hak `regexp(pat, subj)`, podtypy `'J'`/`'B'` i `SUBTYPE_NOCHANGE`, typy serializacji rekordów `0..13+`, konstruktor `sqlite3_str` UTF-8/`TOOBIG`, `string_agg`, ścisłe parsowanie `Int64` i parametrów URI, `unixepoch()`, walidacja UTF-8 według RFC 3629, znaczniki audytu `frombind` oraz typowane dopasowywanie `value_pointer` |
| **Konfiguracja C-API, autoryzacja, migawki, zegar/PRNG VFS i zerobloby** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 kody akcji autoryzatora, przestarzałe opakowania współdzielonej pamięci podręcznej i soft-heap, porównania soli (salt) migawek WAL, 20 przełączników `SQLITE_DBCONFIG_*` (`1000..1019`), formatowanie wersji `3045002`, `xCurrentTimeInt64`/`xRandomness`/`xSleep` warstwy VFS oraz obszary materializacji `zeroblob` |
| **Protokoły tabel wirtualnych, kody operacji kontroli plików i bariery SHM** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 operacji `SQLITE_INDEX_CONSTRAINT_*`, tryby `DISTINCT` `0..3`, strumieniowe `vtab_in_first`/`_next`, decyzje o pominięciu `vtab_nochange`, przeciążenia `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, klasyfikacja `xUpdate`, 40 kodów operacji `SQLITE_FCNTL_*` oraz bariery pamięci `xShmBarrier` z `MoSeqCst` |

## Obserwowalność {#observability}

`core.database.sqlite.native.observability` udostępnia samodzielne prymitywy telemetrii rozłożone na cztery moduły: `metric` (`MetricObsCounter`, `MetricObsGauge` oraz pogrupowany w przedziały opóźnień `MetricObsHistogram` ze skumulowanymi zliczeniami i szacowaniem kwantyli), `registry` (`MetricRegistry` oraz `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` oraz `SqliteOtlpExporter` przez `otlp_export`) oraz `span` (`TraceCtx`, `TracingSpan` oraz `BufferingSink`). Automatyczna emisja przedziałów `core.tracing` oraz liczniki `core.metrics` w warstwach L0–L7 nie są jeszcze podłączone do ścieżek wykonania silnika.

## Wykaz katalogów {#catalogue-inventory}

Oprócz ośmiu warstw wykonawczych loom zawiera szeroki zestaw modułów
*katalogowych* — czystych definicji danych i predykatów opisujących
powierzchnię SQLite. Każdy katalog koduje jedną dobrze znaną funkcję
(instrukcję PRAGMA, punkt wejścia C-API, wbudowaną funkcję SQL lub rodzinę
kodów operacji) jako typowane sumy, klasyfikatory oraz czyste funkcje
pomocnicze, dzięki czemu warstwy planera, VDBE i API mogą się na nie
powoływać bezpośrednio, a zestawy testów zgodności mogą utrwalać konkretne
kody i wartości domyślne.

Katalogi są zorganizowane tematycznie:

| Temat | Przykładowe moduły |
|-------|--------------------|
| **Powierzchnia C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **Instrukcje PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **Operatory SQL i funkcje wbudowane** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Interfejsy tabel wirtualnych** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Elementy planera i VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Mechanizmy wewnętrzne stronicowania, WAL i B-drzewa** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Sesja, zbiór zmian i RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **Rozszerzenia JSON1, FTS5 i R-tree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Kodowanie, wartości i kolacje** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **Powierzchnia DDL i DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Diagnostyka i introspekcja** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Dodatkowe katalogi API i środowiska uruchomieniowego** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

Konstruktor napisów SQLite zlicza bajty. Jeśli dopisanie przekroczyłoby jego limit,
konstruktor zachowuje poprzednią zawartość i zgłasza `SQLITE_TOOBIG`. Kolejne dopisania
utrzymują ten błąd do wywołania `reset`. Dotyczy to zarówno dopisywania tekstu, jak i
powtarzanych pojedynczych bajtów.

Użyj `finish_bytes`, aby przejąć własność listy bajtów, w tym osadzonych znaków NUL lub
nieprawidłowego UTF-8. Użyj `finish`, aby odczytać wynik tekstowy. Waliduje ono zgromadzone
bajty i zwraca `FErr(SQLITE_MISMATCH)` dla nieprawidłowego UTF-8.

## Wykaz plików według warstw {#layer-by-layer-file-inventory}

| Warstwa | Najważniejsze pliki |
|-------|-----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Konwencje nazewnicze {#naming-conventions}

Autorzy katalogów stosują krótką, ale ścisłą dyscyplinę nazewniczą, która
utrzymuje czystość grafu importów i zapobiega przypadkowemu przesłanianiu
typów biblioteki standardowej:

1. **Nazwy zastrzeżone — nigdy nie używaj ponownie jako typu katalogowego.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, a także konstruktory wariantów
   `Ok`, `Err`, `Some`, `None`. Definicja `public type Result is | RNull | RText`
   wewnątrz katalogu po cichu przesłania `core.Result<T, E>` dla każdego modułu
   bliźniaczego importującego oba z nich, a komunikat błędu niżej w potoku brzmi
   „Unknown variant constructor 'Ok'. Available variants: [RNull, RText]” — co łatwo przeoczyć.
   Użyj nazwy z prefiksem projektu, takiej jak `JournalSizeResult`,
   `OctetLengthResult`, `CacheflushResult`.
2. **Nazwy modułów — liczba pojedyncza, snake_case, ≤ 24 znaków.** Preferuj
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`), gdy moduł odwzorowuje powierzchnię C-API,
   lub `<feature>_<piece>` (`json_group_array_fn`,
   `wal_frame_layout`), gdy odwzorowuje funkcję.
3. **Warianty — z prefiksem domeny.** Typ wyliczeniowy `Mode`, który może
   współistnieć z innym `Mode` z sąsiedniego modułu, otrzymuje warianty z prefiksem:
   `LmNormal` / `LmExclusive` dla `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` dla `journal_mode_pragma_api.JournalMode`.
4. **Nazwa podmodułu `mod_`** wtedy, gdy naturalna nazwa (`mod`,
   `module`, `iter`, `next`) koliduje ze słowem kluczowym Verum lub protokołem
   biblioteki standardowej — zob. `concat_ws_fn.fn_`, `format_fn.spec_`.

Przy każdym uruchomieniu CI strażnik przechodzi przez drzewo katalogów i zgłasza błąd,
gdy jakakolwiek zastrzeżona nazwa zostanie zdefiniowana ponownie.

## Budowanie i pokrycie {#build-coverage}

| Powierzchnia | Pokrycie |
|---------|----------|
| Katalogi / powierzchnia typowana | Typowane moduły katalogowe we wszystkich 8 warstwach silnika objęte sprawdzeniami `@test: typecheck-pass` |
| Testy zgodności czasu wykonania | Testy dymne czasu wykonania obejmujące `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr` oraz `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Korpus różnicowy względem C-SQLite | Międzyimplementacyjne próbki SQL (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) porównywane względem referencyjnego C-SQLite |
| Testy wydajnościowe | Zestaw makro-benchmarków zapytań bazodanowych |
| Weryfikacja | `@verify` rozstrzyga niezmienniki równoważenia B-drzewa i nagłówków WAL |

## Higiena budowania {#build-hygiene}

Dwa strażniki CI egzekwują najbardziej obciążone niezmienniki:

1. **Higiena nazewnictwa.** Strażnik CI przechodzi
   `core/database/sqlite/native/` i zgłasza błąd, gdy jakikolwiek katalog
   definiuje `public type X is …` dla dowolnej nazwy ze zbioru
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}` — wszystkie one rezydują w stdlib i przy przedefiniowaniu
   po cichu je przesłaniają.

2. **Determinizm generowania kodu VBC.** Strażnik CI uruchamia dwa procesy potomne
   `vtest` na ustalonym przypadku testowym i sprawdza identyczność co do bajtu
   sygnatur `(exit code, stderr)`. Konstrukcja z dwoma procesami jest
   celowa — każdy proces potomny otrzymuje świeże ziarno tablicy haszującej, więc
   każda nowo wprowadzona nieposortowana iteracja w potoku generowania kodu
   natychmiast uruchamia błąd testu.

## Znane ograniczenia {#known-limitations}

* **Wielostronicowy cykl zapis-odczyt modułu stronicowania** — `memdb_pager_roundtrip.vr`
  jest oznaczony jako `@test: typecheck-pass` zamiast `run-*`: wielostronicowy
  cykl nie kończy się w zarejestrowanym teście kontrolnym. Sprawdzanie typów zajęło
  poniżej sekundy, ale wykonanie nie wyprodukowało żadnego wyjścia w ciągu trzech minut,
  włączając pierwsze wywołanie `print` w `main`. Przyczyna pozostaje niezidentyfikowana;
  nie dowodzi to istnienia wąskiego gardła w module stronicowania ani przy wzroście kolekcji.

  Oddzielny test kontrolny 512 000 wywołań `List<Byte>.push` zakończył się w
  kilka sekund. Porównanie można odtworzyć za pomocą:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Są to zarejestrowane testy kontrolne, a nie gwarancja wydajności. Jednostronicowy
  test kontrolny `page_roundtrip.vr` zakończył się powodzeniem; nie dowodzi to pokrycia wielostronicowego.

* **`PosixVfs`** — reeksportuje `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` wspierane przez `core.sys.common` oraz platformowe powiązania wywołań systemowych / `libSystem` (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` utrzymuje regiony oznaczone ścieżką w pamięci lokalnej procesu; współdzielenie indeksu WAL oparte na plikach OS `mmap` między niezależnymi procesami jest niedostępne.

* **Zgodność formatu plików z C-SQLite** — zestaw diagnostyczny otwiera pliki SQLite 3.x
  przez ścieżkę VFS, podczas gdy pełna zgodność od końca do końca
  `parse_header → schema_walker → SELECT` dla dowolnych zewnętrznych plików
  SQLite jest częściowa.

* **Konwersja parametru `&[T]` w interpreterze VBC** — podczas pisania
  niskopoziomowych mostków wywołań systemowych na Poziomie 0, jeśli pojawią się
  limity rekursji, preferuj wskaźniki `&Byte` + jawne długości zamiast głęboko
  zagnieżdżonych konwersji wycinków `&[Byte]`.

* **Metody bloków impl biblioteki standardowej między modułami.** Funkcja
  `compile_module_items_lenient` generatora kodu VBC może po cichu pominąć metody
  bloków impl, których ciała odwołują się do funkcji z innych modułów niebędących
  w zakresie w miejscu wywołania. Pominięte metody ujawniają się w czasie ładowania
  modułu jako ostrzeżenia w postaci:

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Obejście: dodaj brakujący moduł do listy `mount` konsumenta
  (np. `mount core.database.sqlite.native.l5_sql.{parse_one}`
  obok `mount core.database.sqlite.native.l7_api.*`).

## Zobacz także {#see-also}

- [`Loom — szczegółowa architektura silnika SQLite`](./database-sqlite-architecture) —
  szczegółowa analiza ośmiowarstwowego stosu od L0 (VFS) do L7 (publiczne API),
  rzeczywiste kontrakty przenoszone przez każdą granicę w górę oraz powierzchnia
  katalogów towarzysząca silnikowi.
- [`core.database.postgres`](./database-postgres) — sterownik PostgreSQL v3 w czystym
  Verum: SCRAM-SHA-256, protokół rozszerzony, afiniczny typ `PgTransaction`,
  anulowanie zapytań, LISTEN/NOTIFY, strumieniowanie COPY.
- [`core.database.mysql`](./database-mysql) — sterownik protokołu binarnego MySQL 8.0
  w czystym Verum: `caching_sha2_password`, instrukcje przygotowane COM_STMT_PREPARE,
  afiniczny typ `MysqlTransaction`.
- [`stdlib/encoding`](/pl/docs/stdlib/encoding) — miejsce, w którym znajduje się kodek varint.
- [`stdlib/runtime`](/pl/docs/stdlib/runtime) — prymitywy drzewa nadzoru używane przez aktora stronicowania.
- [`stdlib/mem`](/pl/docs/stdlib/mem) — arena CBGR stanowiąca podłoże pamięci podręcznej stron.
