---
sidebar_position: 41
title: "core.database — Datenbank-Framework Spindle & natives SQLite („loom“)"
description: "Spindle — Verums einheitliches Multi-Backend-Datenbank-Framework (SQLite, PostgreSQL, MySQL) mit herstellerneutralen Protokollen, affinen Transaktionen, Pooling und der rein in Verum implementierten eingebetteten SQLite-Engine („loom“)."
status: partial
status_detail: "Ring 5 (domain). Die allgemeinen Suiten arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff und types sowie sqlite/{error, pool, typed_database}, die nativen SQLite-Schicht-Suiten L0–L7 (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) und Subsysteme (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api) sowie die MySQL-/PostgreSQL-Suiten für Wire, Authentifizierung, Codecs, Pool, typed_database, row, notify, Sitzungen, asynchrone Verbindung/COPY/typed-database und logische Replikation verfügen über Interpreter-Abdeckung in core-tests/database; Live-Multi-Backend-Netzwerkpfade und native AOT-Parität bleiben partiell."
locale: "de"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/de/docs/stdlib/database"
---

# `core.database` — Datenbank-Framework Spindle {#core-database-spindle-database-framework}

**Ring 5 (`domain`) — Einheitliches Multi-Backend-Datenbank-Framework und eingebettete SQLite-Engine**

`core.database` ist **Spindle**, Verums einheitliches Multi-Backend-Datenbank-Framework. Es bündelt herstellerneutrale Protokolle und drei rein in Verum implementierte Datenbank-Backends unter einem gemeinsamen Namensraum:

| Modul | Aufgabe | Zugehöriger Leitfaden |
|---|---|---|
| `core.database.common` | Herstellerneutrale Protokolle (`Adapter`, `Connection`, affine `Transaction`, `Pool` mit zugehörigem `type Mode`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — aus den Untermodulen `protocol`, `pool`, `query`, `error`, `retry`, `capability` einbinden) | Unten beschrieben |
| `core.database.sqlite` | Rein in Verum geschriebene eingebettete SQLite-3.x-Engine (Codename **loom**, unter `core.database.sqlite.native`) | [Loom — Deep-Dive zur SQLite-Engine](./database-sqlite-architecture) |
| `core.database.postgres` | Rein in Verum geschriebener PostgreSQL-v3-Wire-Treiber (ohne `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Rein in Verum geschriebener MySQL-8-Treiber für das Binärprotokoll (ohne `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

Diese Seite dokumentiert sowohl die Backend-übergreifenden **Spindle**-Abstraktionen
(Verbindungspools, Capability-Handles, Wiederholungsversuche, Migrationen und
herstellerübergreifende Parität) als auch die API der eingebetteten
**loom**-Engine (`core.database.sqlite.native`).

## Auswahl eines Backends {#choosing-a-backend}

| Backend | Mount-Pfad | Einsatzmodell | Fehlertyp |
|---|---|---|---|
| **SQLite („loom“)** | `core.database.sqlite` | Eingebettete, rein in Verum geschriebene In-Process-Engine (ohne C / `libsqlite3`) | `SqliteApiDbError` (wird an der Spindle-Grenze auf `DbError` abgebildet) |
| **PostgreSQL** | `core.database.postgres` | Vernetztes PostgreSQL-v3-Wire-Protokoll (`PgAdapter` / `PgPool`, ohne `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Vernetztes MySQL-8-Binärprotokoll (ohne `libmysqlclient`) | `DbError` |
| **Backend-agnostischer Code** | `core.database.common.*` | Generisch über `Adapter`- / `Connection`- / `Pool`-Protokolle | `DbError` |

## Schnellstart {#quick-start}

Öffnen Sie eine eingebettete SQLite-Datenbank („loom“) im Arbeitsspeicher mit DDL-Berechtigungen, legen Sie eine Tabelle an, fügen Sie eine Zeile ein und fragen Sie sie wieder ab:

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

## Eingebettete SQLite-Engine („loom“) {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — Codename **loom** — ist die reine Verum-Neuimplementierung
von SQLite 3.x innerhalb von Spindle. Sie kommt komplett ohne C-Code aus; jede
Schicht vom virtuellen Dateisystem bis zum VDBE-Interpreter ist in Verum geschrieben
und nutzt den Arena-Allokator, die asynchrone Laufzeitumgebung und den
Supervisor-Baum der Standardbibliothek zur Orchestrierung.

loom existiert, weil die C-Implementierung von SQLite von einer POSIX-artigen
Single-Process-Welt ausgeht — die Einbettung in die Verum-Laufzeitumgebung verschafft uns:

- **Strukturierte Nebenläufigkeit.** Der Pager ist ein Aktor unter der Aufsicht
  des Supervisor-Baums der Standardbibliothek; Checkpointer, WAL-Writer und
  Cursor-Tasks laufen unter derselben Lebenszyklus-Maschinerie wie jedes andere
  Verum-Subsystem.
- **Arena-gestützter Seitencache.** Seiten liegen in einer CBGR-Arena
  (Capability-basierte Generationenreferenzen) mit Generationen-Epochen-Tags,
  sodass ein verirrter Cursor nach einem Pager-Neustart sicher fehlschlägt,
  statt veraltete Bytes zurückzugeben.
- **Maschinengeprüfte Invarianten.** B-Baum-Balance, WAL-Header-Prüfsummen und
  Seitenslot-Konsistenz tragen `@verify`-Verträge, die die SMT-Schicht zur
  Build-Zeit entlädt.
- **Testbarkeit.** Ein `MockVfs` mit Fehler-Injektion sitzt auf demselben
  `VfsProtocol` wie das produktive `PosixVfs`, wodurch deterministisches
  Simulationstesten (DST) gegen echtes SQLite ein erstklassiger Testmodus ist.

## Architektur {#architecture}

Die Codebasis ist von oben nach unten in acht Schichten gegliedert (L0 — VFS
bis L7 — öffentliche API), mit einer einzigen Regel: Jede Schicht hängt nur von
den Schichten darunter ab. Der Deep-Dive unter
[Loom — Deep-Dive zur SQLite-Engine](./database-sqlite-architecture)
geht jede Schicht einzeln durch; das Diagramm unten zeigt die Vogelperspektive.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Sitzung: SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL: Lexer, Parser, Resolver, Planer, Codegen"]
    L4["L4 VDBE: Register-SSA-Bytecode-VM"]
    L3["L3 B-Baum: Cursor, Seitenlayout, Balance"]
    L2["L2 Datensatz: Varint, Typaffinität, Sortierreihenfolge"]
    L1["L1 Pager: Aktor, Seitencache, WAL + Rollback-Journal"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Orthogonale Achsen:

| Achse | Zuständigkeit |
|------|---------|
| **S** — Supervision | Supervisor-Baum über Pager + Checkpointer; Fehlerweiterleitung über `core.runtime.supervisor` |
| **O** — Observability | `core.tracing`-Spans um jede Schicht; `core.metrics`-Zähler / -Histogramme |
| **V** — Verifikation | `@verify`-Verfeinerungen + per SMT entladene B-Baum- / WAL-Invarianten |
| **T** — Testing | Deterministisches Simulationstesten (DST), Fuzzing und Differenzialprüfungen gegen C-SQLite |

## Wiederverwendung der Standardbibliothek {#stdlib-reuse}

loom ist ausdrücklich *kein* abgeschottetes Silo. Es verwendet:

| Stdlib-Primitiv | Einsatzort |
|------------------|-------|
| `core.encoding.varint` | SQLite-Varint-Kodierung (Datensatz-Header, Rowids) |
| `core.collections.list`, `core.collections.map` | Eigentumsgeführte Seitenpuffer, Zeilenspeicher und Seitennummern-Lookup im Pager-Cache |
| `core.sys.common` + Plattform `core.sys.{linux, darwin, windows}` | Plattform-Datei-E/A, Advisory-Sperren und `fsync` / `fdatasync` innerhalb von `l0_vfs` |
| `core.database.sqlite.native.observability` | Eingebaute `MetricRegistry` und JSON-Lines-Exporter |

## Eine Datenbank öffnen {#opening-a-database}

`Database.from_connection(connection)` übernimmt den Besitz einer offenen `SqliteNativeConnection` und bewahrt deren Zugriffsmodus sowie jede aktive Transaktion.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Drei Capability-Stufen — nur lesend / lesend-schreibend / Admin (DDL).
    // DDL (`CREATE TABLE`) erfordert `open_admin()` (`ConnectionMode.CmAdmin`).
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

### Capability-Stufen {#capability-levels}

| Modus | Darf SELECT | Darf INSERT / UPDATE / DELETE | Darf CREATE / DROP / ALTER |
|------|------------|------------------------------|---------------------------|
| `ConnectionMode.CmRead` | Ja | — | — |
| `ConnectionMode.CmWrite` | Ja | Ja | — |
| `ConnectionMode.CmAdmin` | Ja | Ja | Ja |

Der Versuch einer DDL-Operation (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)
ohne `CmAdmin` schlägt vor der VDBE-Ausführung mit
`SqliteApiDbError.DbAuthDenied` fehl; Schreibversuche auf `CmRead`-Verbindungen
werden beim Writeback (`publish_rows`) mit `SqliteApiDbError.DbReadonly`
zurückgewiesen, bevor eine Zeilenmutation committet wird.

## L7 — öffentliche API {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Affines Transaktions-Handle — siehe Abschnitt „Affine Transaction“ unten.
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

    public fn close(self);                                        // affiner Verbrauch
}
```

### Affine `Transaction` {#affine-transaction}

`SqliteTransaction` ist als `affine` deklariert: Sie erlaubt **höchstens eine
verbrauchende Nutzung**. Die Deklaration erzwingt keinen Verbrauch vor dem
Verlassen des Gültigkeitsbereichs. `linear` oder `@must_consume` drücken die
stärkere lokale Verbrauchspflicht aus; diese Transaktions-Handles besitzen keine
von beiden. Siehe [Linearität](/de/docs/language/linearity).

Aufrufende müssen eine manuell eröffnete Transaktion explizit mit `commit_tx`
oder `rollback_tx` abschließen und den zurückgegebenen Fehler behandeln. Dies
ist eine Anforderung an die API-Nutzung, keine aus `affine` abgeleitete Garantie.
Ein vorzeitiges `return`, eine Panic oder ein Abbruch können den abschließenden
Aufruf umgehen. Automatisches Rollback und Ressourcenbereinigung auf diesen Pfaden
sind nicht für beide Ausführungs-Backends nachgewiesen. Der Verbrauch eines
Tokens beweist ebenfalls nicht, dass die Datenbankoperation erfolgreich war:
Ein abschließender Aufruf kann nach Übernahme des Besitzes einen Fehler zurückgeben.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // Snapshot der Tx-Tiefe zur Plausibilitätsprüfung
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Tiefenverteidigung (Defense-in-Depth): `commit_tx` prüft die Tx-Tiefe der
Verbindung (angetrieben durch jedes serverseitige `ReadyForQuery`-Äquivalent)
und verweigert die Ausführung, falls ein Savepoint offen geblieben ist — dies
meldet `DbMisuse(...)`, statt den Transaktionszustand zu korrumpieren.

### Bereichsgebundene Transaktionen {#scoped-transactions}

`Database.with_transaction(work)` übernimmt den Besitz einer offenen Verbindung und gibt sie zusammen mit dem Ergebnis zurück. Es startet eine verzögerte (`Deferred`) Transaktion. `with_transaction_immediate(work)` startet eine sofortige (`Immediate`) Transaktion. Ist bereits eine Transaktion geöffnet, erhält der Aufrufende dieselbe Verbindung und einen `DbMisuse`-Fehler zurück. Die zuvor geöffnete Transaktion bleibt aktiv.

Implementieren Sie `SqliteTransactionWork`, deklarieren Sie den zugehörigen Typ `Output` und implementieren Sie `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. Das Ergebnis kann eigene Daten oder eine vom Aufrufenden bereitgestellte Referenz tragen, die die Transaktion überdauert.

Während `run` führt `session.execute(&sql)` SQL auf der ursprünglichen Verbindung aus. `session.query_all(&sql)` liest eigene Zeilen, und `session.inspect(observer)` leiht die Datenbank an einen synchronen Beobachter aus, der `Result<(), SqliteApiDbError>` zurückgibt. Die umschließende Operation besitzt die Transaktionskontrolle. Das Ausführen von `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` oder `RELEASE` über `session.execute` gibt `DbMisuse` zurück.

Eine Transaktionssitzung schließt, bevor die Verbindung zurückgegeben wird. Eine zurückbehaltene Sitzung liefert bei späterer Verwendung `DbMisuse`. Ein `Ok`-Ergebnis committet geänderte Zeilen. Ein Commit-Fehler wird an den Aufrufenden zurückgegeben. Ein `Err`-Ergebnis macht Zeilenänderungen rückgängig und bewahrt den Fehler aus der Operation. Schemaänderungen wie `CREATE TABLE` überleben ein Rollback im In-Memory-Katalog der nativen Verbindung.

Dieser Callback legt eine Tabelle an und schreibt eine Zahlung. Der Aufrufende nutzt die zurückgegebene Verbindung, um den committeten Betrag `41` auszulesen.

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

### Online-Backup {#online-backup}

`backup_to_path_in_one_go` kopiert die committeten SQLite-Seiten, schließt das
Ziel und öffnet die fertige Datei erneut. Es gibt eine geöffnete `Database` oder
einen Fehler aus dem Kopiervorgang, der Finalisierung, dem Schließen oder dem
Wiederöffnen zurück.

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

Für ein begrenztes Kopieren öffnet `backup_init_to_path(&source, path)` das Ziel.
`backup_init_into(&source, destination)` akzeptiert eine bestehende beschreibbare
Datenbank. Die zurückgegebene affine `BackupSession` besitzt dieses Ziel. Übergeben
Sie bei jedem `backup_step` dieselbe Quellverbindung. Verwenden Sie `from_n_pages(n)`,
um einen Stapel anzufordern. Null fordert keine Arbeit an, und ein negativer Wert
fordert alle verbleibenden Seiten an. `session.page_count()` und
`session.remaining()` melden den Fortschritt in Seiten.

Ein erfolgreicher letzter Schritt schreibt die bereitgestellten Seiten, passt die
Größe des Ziels an den Umfang der Quelle an, prüft die physische Größe und wendet
die konfigurierte Synchronisationsrichtlinie des Ziels an. Danach gibt er `BoDone`
zurück. Ein I/O-Fehler gibt `BoFailed` zurück. Sowohl `backup_finish` als auch
`backup_abandon` übertragen das besessene Ziel an den Aufrufenden. Eine
unterbrochene Sitzung kann unvollständige Seiten enthalten. Ihre Datei bleibt
exklusiv gesperrt, bis das zurückgegebene Ziel geschlossen wird. `Database.close()`
schreibt ausstehende Seiten heraus und gibt das zugrundeliegende Handle frei. Es
gibt Unit zurück. Ein I/O-Fehler während der Finalisierung kann das Ziel teilweise
beschrieben zurücklassen.

Die Datei-öffnenden Hilfsfunktionen verwenden 4096-Byte-Seiten. Die Quelle muss
Rollback-Journaling verwenden, und ihre Header-Seitengröße muss zum Pager passen.
Verwenden Sie denselben Pfadnamen, den SQLite für jede Datenbank und ihre Journale
verwendet. Ein Stapel hält eine gemeinsame (`Shared`) SQLite-Sperre auf der Quelle.
Eine geänderte Seitenanzahl oder ein geänderter SQLite-Header-Änderungszähler
zwischen Stapeln startet den Kopiervorgang neu, einschließlich eines Commits, bei
dem die Dateigröße gleich bleibt. Das Ziel hält von der Initialisierung bis zur
abschließenden Synchronisation eine exklusive SQLite-Sperre. Eine kollidierende
Sperre, eine aktive Quelltransaktion oder ein schmutziger (`dirty`) Pager gibt bei
der Initialisierung `DbBusy` zurück.

Die Operation lehnt eine Quelle oder ein Ziel mit einer angrenzenden `-journal`-
oder `-wal`-Datei ab, einschließlich nach einem Absturz verbliebener Journale.
Schließen Sie die Wiederherstellung vor dem Kopieren mit SQLite ab. Eine WAL-Quelle
sowie SQL-Änderungen im In-Memory-Katalog oder Row-Store der Verbindung geben
ebenfalls `DbUnsupported` zurück. Ein Kopiervorgang, bei dem Quelle und Ziel
dieselbe Datei sind, gibt `DbMisuse` zurück.

### Hooks auf Verbindungsebene {#connection-level-hooks}

Acht Beobachtungsoberflächen (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) lassen sich
über freie Funktionen in `core.database.sqlite.native.l7_api` einhängen
(`set_commit_hook`, `set_rollback_hook`, `set_update_hook`,
`set_pre_update_hook`, `set_authorizer`, `set_busy_handler`,
`set_progress_handler`, `set_trace_hook`). Der letzte Abonnent gewinnt.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` feuert *bevor* die Verbindung das COMMIT abschließt;
`CdAbort(msg)` wandelt es in ein erzwungenes ROLLBACK um. Der Update-Hook
feuert aus den L4-VDBE-Opcodes Insert / Update / Delete — das
Mutationsprotokoll wird pro Programmlauf erfasst und von der L6-Writeback-Brücke
wiedergegeben, sodass Abonnenten für jede committete Zeilenmutation
Tupel der Form `(op, schema, table, rowid)` erhalten.

### Typisierte PRAGMA-Oberfläche {#typed-pragma-surface}

Rohes `db.execute("PRAGMA cache_size = 1000")` funktioniert, verliert aber
Typsicherheit — vertippte Namen (`cach_size`) führen in SQLite C stillschweigend
zu einem No-Op. Die typisierte Oberfläche nutzt das Enum `PragmaKind`, sodass
Schreibfehler *Kompilierfehler* sind:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Die generische Oberfläche (`pragma_get` / `pragma_set`) liefert bzw. akzeptiert
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
für Aufrufende, die den Wert abstrakt halten müssen (CLI-Treiber,
REPL, Audit-Log-Replay).

`pragmas.dispatch.execute` akzeptiert zudem eine In-Memory-`PragmaConfig`.
Es löst Namen unabhängig von Groß-/Kleinschreibung auf und akzeptiert entweder
ein zugewiesenes Register oder ein geklammertes Argument. Das Lesen von
`pragma_list` gibt die Namen in demselben Katalog zurück, der für das Lookup
verwendet wird. Ungültige Werte liefern `PrError` und bewahren die vorherige
Einstellung. Beispielsweise akzeptiert `page_size` Zweierpotenzen von 512 bis
65536. Operationen, die Seiten- oder Schemadaten benötigen, einschließlich
`integrity_check`, liefern an diesem Einstiegspunkt `PrError`.

### Inkrementelle BLOB-E/A {#incremental-blob-i-o}

Öffnen Sie ein Handle auf eine BLOB- oder TEXT-Zelle in einer Rowid-Tabelle. Lesevorgänge kopieren den angeforderten Bytebereich. Schreibvorgänge bewahren den Speichertyp und die ursprüngliche Bytelänge. Ein TEXT-Schreibvorgang, der ungültiges UTF-8 erzeugen würde, liefert `DbDataTypeMismatch` und lässt die Zelle unverändert.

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

`blob_bytes` gibt die beim Öffnen erfasste Größe zurück. Auch eine leere Operation prüft Handle, Offset und Schreibberechtigung. Ein fehlgeschlagenes `blob_reopen` macht das Handle ungültig. Der native Row-Store identifiziert Zeilen über ihre Position; schließen Sie Handles daher, bevor Sie Zeilen in der Tabelle löschen oder neu anordnen.

### Caching kompilierter Statement-IDs {#caching-compiled-statement-ids}

Das Modul `core.database.sqlite.native.stmt_cache.cache` stellt
`StatementCache<P>` für Aufrufende bereit, die kompilierten Statements
Ganzzahl-IDs zuweisen. Erstellen Sie einen Cache mit `cache_new(capacity, lru())`,
`lfu()` oder `fifo()` aus dem Geschwistermodul `policy`. Der Cache besitzt die
übergebene Richtlinie. Um eine Richtlinie zur Laufzeit zu wählen, übergeben Sie
`borrow_policy(policy)` mit einer aktiven `&dyn EvictionPolicy`.

`insert` und `lookup` nehmen SQL-Text und einen monotonen Zeitstempel in
Nanosekunden entgegen. Ein Treffer aktualisiert den Zeitstempel und den
Wiederverwendungszähler des Eintrags. Das Einfügen eines äquivalenten Schlüssels
ersetzt seine Programm-ID und verzeichnet eine Wiederverwendung. LRU verdrängt
den ältesten Zeitstempel. LFU verdrängt den am wenigsten genutzten Eintrag und
löst Gleichstände anhand des Zeitstempels auf. FIFO wählt nach Einfügereihenfolge.
Eine eigene Richtlinie kann `evictable()`, `use_count()` und `last_used_ns()`
für jeden Kandidaten inspizieren. Ein voller Cache liefert `CeNoSpace`, wenn die
Richtlinie eine Verdrängung ablehnt oder einen angepinnten bzw. außerhalb des
Bereichs liegenden Eintrag auswählt.

`pin` schützt einen Eintrag vor Verdrängungen und `clear_unpinned()`.
`stats_snapshot()` meldet Treffer, Fehlschläge, Verdrängungen, die Anzahl
angepinnter Einträge und die Kapazität. `CacheKey.positional_parameter_count()`
und `named_parameter_count()` melden anonyme Platzhaltervorkommen und
unterschiedliche benannte Parameter.

### FTS5-Postings lesen {#reading-fts5-postings}

Das Modul `core.database.sqlite.native.fts5.index` nimmt Vorkommen über
`InvertedIndex.add_posting(term, posting(rowid, column, position))` entgegen.
`flush()` verschiebt das aktuelle Term-Wörterbuch in ein L0-Segment. Ein
nachfolgendes `lookup(&term)` führt passende Vorkommen aus jedem Segment und
dem Live-Puffer in aufsteigender Reihenfolge von Row-ID, Spalte und
Token-Position zusammen. `PostingList.get(index)` liefert ein optionales
Vorkommen mit diesen drei Koordinaten. `term_frequency()` zählt die Vorkommen
und `unique_rowids()` zählt eindeutige vorzeichenbehaftete Row-IDs.

Geschwistermodule vervollständigen die In-Memory-FTS5-Pipeline: `fts5.tokenizer`
stellt die Tokenizer `simple`, `unicode61`, `porter` und `trigram` bereit;
`fts5.query.{ast, parser, executor, ranker}` parst boolesche Abfragen
(`AND`/`OR`/`NOT`), Phrasenabfragen in Anführungszeichen und `NEAR`-Abfragen,
führt sie gegen einen `InvertedIndex` aus und erstellt ein BM25-Ranking für
passende Zeilen (`bm25_default()` verwendet `k1 = 1.2`, `b = 0.75`);
`fts5.merger` berechnet LSM-Kompaktierungsentscheidungen über die Ebenen
`L0`–`L3`; und `fts5.helpers` stellt Textformatierung mit `highlight` und
`snippet` bereit.

### Spindle-Adapter-Fassade {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` passt explizite Transaktions-Handles, Online-Backup (`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`), Hooks und PRAGMAs an `core.database.common.error.DbError` an. Verwenden Sie `begin_tx`, `commit_tx` und `rollback_tx` auf dem Adapter, und verwenden Sie `core.database.sqlite.native.l7_api.Database` direkt für bereichsgebundene Transaktionsarbeit sowie inkrementelle BLOB-Operationen (`blob_*`).

### Verbindungspools und Freigabe {#connection-pools-and-release}

`SqlitePool`, `PgPool` und `MysqlPool` besitzen ihre Adapterkonfigurationen.
`launch` validiert die Grenzwerte und öffnet die konfigurierte Mindestanzahl an
Verbindungen. Ein Minimum von null verschiebt den ersten Verbindungsversuch bis
zu `acquire`. Wenn ein Adapter einen Öffnungsfehler meldet, reicht der Pool ihn
an den Aufrufenden weiter. Ein eigener `ConnectionPool<C>` nimmt eine synchrone
Factory entgegen.

Ein erfolgreiches `acquire` liefert ein affines `PooledConnection<C>` mit
frischer Checkout-ID. Seine Verbindung und Arena reisen gemeinsam. Die Rückgabe
eines gesunden Checkouts stellt dieselbe Verbindung wieder zur Wiederverwendung
bereit, einschließlich Änderungen, die über `conn_mut()` vorgenommen wurden.

Beide Freigabemethoden verbrauchen den Checkout. Wählen Sie dessen Disposition
auf jedem Rückgabepfad, einschließlich Fehlern.

| Aufruf | Verhalten nach Erwerb der Pool-Sperre | Grenzen |
|---|---|---|
| `release_healthy()` | Setzt die Verbindungs-Arena zurück, reiht Verbindung und Arena wieder ein, dekrementiert den Checkout-Zähler und benachrichtigt dann einen Wartenden. | Der Aufrufende liefert das Gesundheitsurteil; dieser Aufruf führt keine Gesundheitsprüfung durch. |
| `release_discard(reason)` | Zerstört die Arena, gibt den Verbindungswert auf, dekrementiert den Checkout-Zähler und benachrichtigt dann einen Wartenden. | Es gibt keinen expliziten herstellerspezifischen Close-Aufruf; das Verwerfen des Werts beweist nicht, dass die zugrundeliegenden Ressourcen geschlossen wurden. |

Beide Methoden geben `()` zurück. Eine vergiftete Sperre verhindert die
Aktualisierung von Warteschlange und Zählern. Verlassen des Gültigkeitsbereichs,
Panic und Abbruch können einen Checkout offen zurücklassen. Stoppen Sie neue
Anforderungen, bevor Sie `drain` aufrufen. `drain` wartet bis zur Frist auf
ausstehende Checkouts und zerstört die Arenen ruhender Verbindungen. Die
Bereinigung herstellerspezifischer Verbindungen hängt vom Verbindungstyp ab.

`pool.stats()` liefert einen `PoolStatsSnapshot`. Sein Feld `idle` zählt
geparkte Verbindungen. `in_use` zählt ausgeliehene Verbindungen und
Reservierungen, deren Factory noch eine Verbindung öffnet. `total` ist deren
Summe. `total_acquired` zählt erfolgreiche Checkouts, `total_timeouts` zählt
Timeouts beim Erwerb und `total_errors` zählt fehlgeschlagene Factory-Aufrufe.
Jede gesunde Freigabe erhöht `total_arena_resets`. Eine vergiftete Pool-Sperre
erzeugt einen Snapshot, in dem alle sieben Felder auf null stehen. [Verbindungspool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` ist eine separate, affine
Protokolldarstellung. Sie bietet einen Konstruktor und Accessoren, jedoch keine
Implementierung für `release`, `with_connection` oder `Drop`. Sie ist nicht das
konkrete Handle, das von diesen synchronen Pools zurückgegeben wird.

Die asynchronen PostgreSQL- und MySQL-Pools verwenden andere affine Guards:
`AsyncPgPoolGuard` und `AsyncMysqlPoolGuard`. Ihr explizites `release().await`
versucht ein Senden über einen Kanal; ihre deklarierten `Drop`-Rümpfe versuchen
ein nicht-blockierendes `try_send`. Beide verwerfen das Sendeergebnis, und
keiner akzeptiert ein Gesundheits- oder Verwerfungsurteil. Diese
Implementierungen belegen weder eine erfolgreiche Rückgabe noch ein korrektes
Destruktor-Timing über Interpreter- und native Ausführung hinweg, insbesondere
bei Panic oder Abbruch. Siehe die Freigabepfade in
`core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` und
`core/database/mysql/async_pool.vr` für das Verhalten auf Quellcode-Ebene.

### COPY-Transfers beobachten {#observing-copy-transfers}

PostgreSQL-COPY- und MySQL-Bulk-Transfer-Writer stellen einen `CopyMetricsSnapshot` bereit. Seine Methoden `chunks_sent()` und `bytes_sent()` zählen erfolgreiche Schreibvorgänge. `cancellations()` meldet Abbruchereignisse. `last_write_us()` gibt den letzten Schreibzeitpunkt in Mikrosekunden seit der Unix-Epoche zurück, mit null bei Initialisierung.

`CopyMetrics.clone()` teilt die Live-Zähler. Ein Snapshot hält kopierte Zahlen und behält seine Werte bei, während der Transfer fortläuft. Jeder Zähler wird bei nebenläufigen Schreibvorgängen unabhängig abgetastet. `microseconds_since_last_write()` liefert vor dem ersten Schreibvorgang `-1` und klemmt die verstrichene Zeit auf null, falls die Systemuhr rückwärts gelaufen ist.

### Datenbankoperation wiederholen {#retrying-a-database-operation}

Verwenden Sie `run_with_retry_sync(policy, body)` für eine Operation, die sicher erneut ausgeführt werden kann. Der Rumpf liefert `Result<R, DbError>`. Der Runner gibt den ersten Erfolg zurück oder den ursprünglichen Fehler, wenn `DbError.is_retryable()` false ist oder das Versuchsbudget erschöpft ist. `RetryPolicy.default()` erlaubt fünf Versuche einschließlich des ersten, `aggressive()` erlaubt zehn und `disabled()` führt den Rumpf einmal aus. [Retry-Richtlinie](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Jeder Wiederholungsversuch zieht eine Verzögerung zwischen null und der aktuellen exponentiellen Obergrenze. `policy.with_seed(seed)` reproduziert bei jedem Lauf dieselben Verzögerungen. Ein Seed von null wählt die Standardsequenz. Der synchrone Runner wartet vor dem nächsten Versuch. Das asynchrone `run_with_retry` nimmt denselben Rumpf an und erwartet den Timer. Die Varianten `run_with_retry_inspect_sync` und `run_with_retry_inspect` rufen vor jedem Wiederholungsversuch einen Beobachter mit der Nummer des fehlgeschlagenen Versuchs (beginnend bei eins), der Fehlermeldung und der gewählten Verzögerung in Millisekunden auf. [Retry-Runner](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Adaptive Pool-Dimensionierung {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` startet bei einer Verbindung pro CPU, mit einem Minimum von eins. Die Standard-Obergrenze ist das Doppelte der Anfangsgröße, gedeckelt bei `Int.MAX`. Übergeben Sie Erwerbslatenzen in Millisekunden an `record_acquire_latency`. Nach Beobachtung einer positiven Latenz vergleicht `tick()` die geglättete Latenz mit der minimal aufgezeichneten Latenz. Eine Differenz unter 3 ms erhöht die Empfehlung um eins und eine Differenz über 6 ms verringert sie um eins. Werte von 3 bis einschließlich 6 ms halten die aktuelle Größe. `resize_count()` zählt Änderungen an der empfohlenen Größe. [Dimensionierungskonfiguration](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Pool-Supervisor](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Verfeinerungsprädikate in SQL CHECK kompilieren {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` übersetzt strukturierte Verum-Verfeinerungsprädikate (`RefinementPredicate`) in dialektspezifische Rumpfausdrücke von SQL-`CHECK`-Klauseln für Defense-in-Depth-DDL unter PostgreSQL, MySQL und SQLite.

Erstellen Sie Prädikate mit prägnanten Konstruktoren (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) und senken Sie sie mit `to_check_sql(&pred, &col, adapter)` oder `to_check_sql_for_column(&pred, &col, nullable, adapter)` ab:

- **Normalisierung**: Triviale Prädikate (`RpTrue`, leeres `all([])` oder `or_null(RpTrue)`) liefern `Maybe.None`, sodass Aufrufer leere `CHECK ()`-Klauseln weglassen; invertierte Bereiche (`lo > hi`) und leere `one_of_*`-Mengen werden auf `FALSE` reduziert; ein degeneriertes `int_range(v, v)` fällt zu `= v` zusammen.
- **Nullbarkeit**: `to_check_sql_for_column` entfernt eine äußere `or_null(...)`-Hülle, wenn `nullable` den Wert `false` hat, sodass Nicht-Null-Spalten keine redundanten `IS NULL OR (...)`-Zweige ausgeben.
- **Dialektregeln**: PostgreSQL und SQLite setzen Spaltenbezeichner in doppelte Anführungszeichen (`"col"`), während MySQL Backticks (`` `col` ``) verwendet; Längenfunktionen werden zu `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL) und `length` (SQLite) abgesenkt; Regex-Prädikate erzeugen `~` unter PostgreSQL sowie `REGEXP` unter MySQL (mit verdoppelten Backslashes in Zeichenkettenliteralen) und SQLite.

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

[CHECK-Codegenerierung](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Capability-typisierte Pool-Handles {#capability-typed-pool-handles}

`Database<P, C>` hält einen geteilten Pool vom Typ `P`. Sein Marker `C` wählt aus, welche Adaptermethoden ein Handler aufrufen darf. Der Adapter leiht sich den zugrundeliegenden Pool für den Checkout aus. Anwendungen können den Marker über `capability_name()` und die Laufzeit-Flags über `capabilities().has(flag)` prüfen.

Verwenden Sie `SqliteConnection.query_all(&sql)`, um jede Zeile in Ergebnisreihenfolge zu lesen. `query_first(&sql)` stoppt nach der ersten Zeile und gibt eine leere Liste zurück, wenn die Abfrage keine liefert. Beide Methoden akzeptieren eine geteilte Verbindungsreferenz. Sie lesen SELECT-Ergebnisse und Katalog-PRAGMAs. Ein über eine der beiden Abfragemethoden eingereichter Schreibvorgang liefert SQLSTATE `25006`. Verwenden Sie `SqliteConnection.execute` für Änderungen.

Binden Sie die Operationsprotokolle aus `core.database.sqlite` ein, wenn Sie ein
`Database<SqlitePool, C>` verwenden. Der Marker `C` bestimmt, welche Operationen
das Handle aufrufen kann.

| Protokoll | Erforderliche Capability | Operationen |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Eine erfolgreiche Abfrage mit null Zeilen gibt eine leere Liste von `query_rows`
und `Maybe.None` von `query_first` zurück. Jede Transaktion hält einen
Pool-Checkout, bis `commit()` oder `rollback()` ihren `SqliteTxScope<SqlitePool>`
verbraucht. Eine anonyme In-Memory-SQLite-Datenbank gehört zu einer Verbindung.
Ein Pool mit einem Maximum von eins bewahrt seine Tabellen über gesunde Freigaben
hinweg. Wird diese Verbindung verworfen, öffnet der nächste Checkout eine frische
Datenbank.
[SQLite-Verbindung](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Gepoolte SQLite-Operationen](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Ein Admin-Handle lässt sich auf Lese-/Schreib-/Transaktionszugriff oder reinen Lesezugriff einschränken. Es kann außerdem explizit COPY delegieren. Das resultierende `DbCopy`-Handle trägt READ, WRITE und COPY. Es lässt sich auf `DbRead` einschränken. Ein PostgreSQL-Benachrichtigungs-Handle trägt READ und NOTIFY. Erstellen Sie eines aus einem Pool mit `notify_database_from_pool`. Der Datenbankserver erzwingt die Berechtigungen der authentifizierten Rolle für den von einer Methode gesendeten SQL-Text. [Datenbank-Handle](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Capability-Marker](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Katalog-Snapshots {#catalog-snapshots}

PostgreSQL und MySQL stellen `introspect_schema(conn, schema)` im `introspect`-Modul
des jeweiligen Adapters bereit. Das Ergebnis ist ein
`core.database.common.schema.SchemaSnapshot`. Verwenden Sie
`snapshot.table("", name)`, um eine Tabelle im erfassten Standardschema
nachzuschlagen, oder übergeben Sie explizit einen Schemanamen.
`schema_diff.diff(before, after)` gibt eine geordnete Liste von Änderungen zurück
und belässt beide Eingabe-Snapshots beim Aufrufenden verfügbar.

Zusammengesetzte Fremdschlüssel halten jede lokale Spalte gepaart mit ihrer
entsprechenden referenzierten Spalte. Der PostgreSQL-Adapter liest diese Paare in
Constraint-Reihenfolge, auch wenn der Fremdschlüssel die referenzierten Spalten
in einer anderen Reihenfolge als der Unique-Index benennt.

SQLite stellt `introspect(&conn)` (das `&SqliteConnection` ausleiht) in `core.database.sqlite.introspect`
bereit. Es liest die Engine-Version aus `sqlite_version()` und prüft die
Speicherklasse sowie Position der Katalogfelder. Eine fehlende Version, eine
fehlerhafte Zeile oder eine bekannte Tabelle ohne Spaltenmetadaten liefert einen
Datenbankfehler. Der nativen SQL-Engine fehlt die Zeilengenerierung für
Katalog-PRAGMAs, sodass ein vollständiger Live-SQLite-Schema-Snapshot nicht
verfügbar ist.

### Einträge im Migrationsjournal {#migration-journal-entries}

Das herstellerneutrale Protokoll `MigrationStore` in
`core.database.common.migrations.store` übernimmt den Besitz des an
`upsert_entry(entry)` und `execute_step(sql, entry)` übergebenen `JournalEntry`.
Ein Adapter kann die Zeile nach Abschluss des Aufrufs in seinem Journal behalten.
Die an `execute_step` übergebene Anweisung ist ein geteiltes `&Text`. Der Runner
leiht sie sich für Vorwärts- wie Rollback-Schritte aus dem Migrationsplan.

Der native SQLite-Adapter meldet `migration_atomicity_unavailable`, bevor er
einen transaktionalen Schritt ausführt, da Schemaänderungen ein Rollback
überleben. Ist `transactional` auf `false` gesetzt, führt er das SQL aus und
schreibt anschließend den Journaleintrag. Ein SQL-Fehler trägt den Code
`migration_sql` und die zugrundeliegende SQLite-Diagnose.

### Paritätsoberfläche für Postgres + MySQL {#postgres-mysql-parity-surface}

Dieselben Architekturmuster erstrecken sich auf die übrigen Backends:

| Capability | SQLite | Postgres | MySQL |
|---|---|---|---|
| Affine Transaktion | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Abfrageabbruch | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / Replikationsstream | `(kein Äquivalent)` | `listen` / `notify` / `take_notifications` | Binlog-Streaming (`BinlogConfig`, `connect_binlog_async`) |
| Masseneinfügung | `(Transaktions-Stapel)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Vorbereitete Statements | `prepare` | Erweitertes Protokoll | `prepare` / `execute_prepared` |
| Online-Backup | `backup_*` | `(pg_basebackup — serverseitig)` | `(mysqldump — serverseitig)` |
| Hooks | commit / rollback / update | `(logische Replikation — Server)` | `(Binlog — Server)` |
| Typisiertes Pragma | `pragma_*` | `(kein Äquivalent)` | `(kein Äquivalent)` |
| BLOB-E/A | `blob_*` | `bytea`-Werte (Large Objects nicht verfügbar) | Server-BLOB |

### `SqliteApiDbError` — getaggter Summentyp im SQLSTATE-Stil {#sqliteapidberror-sqlstate-style-tagged-sum}

Unter diesem Modul leben zwei verschiedene Fehlertypen, und der Unterschied
ist bei einem `match` entscheidend. Dieser hier gehört zu loom, in
`core.database.sqlite.native.l7_api`, und heißt
**`SqliteApiDbError`**. Der ADAPTER-ÜBERGREIFENDE `DbError`
(`core/database/common/error.vr`) ist ein völlig anderer Summentyp —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — und wird von einem Postgres- oder MySQL-Adapter
ausgelöst.

Adapter können einen `DbError.QueryFailed` mit einem `SqlState` aus
`SqlState.parse` konstruieren, der fünf ASCII-Großbuchstaben oder Ziffern
akzeptiert. `state.code()` leiht den validierten Text aus. Für einen
herstellerspezifischen Fehler zeichnet
`AdapterSpecific.new(adapter, code, message, retryable)` den eigenen Code und
die Diagnosemeldung des Adapters auf. Seine Accessoren `code()` und `message()`
leihen diese Werte aus. Herstellermeldungen können Serverdetails enthalten.

Der SQLite-Adapter bewahrt die native Meldung für `IOERR` und `CANTOPEN`.
Beide ergeben einen nicht wiederholbaren `DbError.Adapter`. Sperrkonflikte
(`BUSY` oder `LOCKED`) erlauben einen Wiederholungsversuch. Eine unterbrochene
Anweisung ergibt `DbError.Cancelled`, und eine Constraint-Verletzung trägt
SQLSTATE `23000`.

Dienste können `DbError.is_retryable()` für Wiederholungsentscheidungen und
`as_constraint_violation()` für strukturierte Constraint-Verletzungen nutzen.
Die zurückgegebene Verletzung stellt `kind()` und `detected_at()` bereit, sowie
optional `column()` und `predicate()`. Eine clientseitige Verfeinerung liefert
ihre Spalte und ihr Prädikat. Eine serverseitige Verletzung leitet ihre Art aus
SQLSTATE ab und kann einen in Anführungszeichen gesetzten Constraint-Namen in
`predicate()` liefern.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // Sperrkonflikt; wiederholen
    | DbLocked                     // Sperre von anderer Transaktion gehalten
    | DbOutOfMemory
    | DbReadonly                   // Schreibversuch auf schreibgeschützter Verbindung
    | DbInterrupted                // Abbruch durch Benutzer
    | DbIoError(Text)              // zugrundeliegender VFS-Fehler
    | DbCorrupt(Text)              // Seitenprüfsummen- / Formatverletzung
    | DbFull                       // Datenträger voll
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // Verletzung des API-Vertrags (Aufruferfehler)
    | DbAuthDenied
    | DbBindRange(Int)             // Parameterindex außerhalb des gültigen Bereichs
    | DbNotADatabase
    | DbCompileError(CompileError) // Parser / Resolver / Planer
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // nicht unterstützte SQL-Funktion
```

Die Abbildung von L6-Fehlern auf `SqliteApiDbError` erfolgt in
`db_error_from_conn` —
L6's `ConnectionError.NotWritable` wird zu `DbReadonly`, `NotAdmin`
zu `DbAuthDenied` und so weiter. Tiefere VDBE-Ausführungsfehler
werden unter `DbStmtError` verpackt.

### Abbildung von `DbError` auf HTTP-Antworten (Weft) {#dberror-into-response}

`core.database.common.into_response` implementiert `core.net.weft.error.IntoResponse` für `DbError`, sodass HTTP-Handler konsistente, öffentlich unbedenkliche Antworten zurückgeben, ohne rohen SQL-Text, Herstellercodes oder serverinterne Details preiszugeben. Constraint-Verletzungen sowohl aus clientseitigen Verfeinerungen (`RefinementViolated`) als auch aus serverseitigen SQLSTATE-Codes `22xxx`/`23xxx` haben Vorrang vor der allgemeinen Kategorietabelle:

| `DbError`-Klassifikation | HTTP-Status | Antwortrumpf |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, wiederholbare `QueryFailed` / `Adapter`) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, nicht wiederholbare `QueryFailed` / `Adapter`) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Öffentlich unbedenkliche Zusammenfassung von `DbError.message()` |

Binden Sie `core.database.common.into_response.*` zusammen mit `core.net.weft.error.IntoResponse` ein, wenn Sie `DbError`-Werte über generische `IntoResponse`-Grenzen hinweg konvertieren. [HTTP-Antwort-Brücke](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — virtuelles Dateisystem {#l0-virtual-filesystem}

Das Protokoll `VfsProtocol` abstrahiert die Speicherung; Produktiv- und Testcode
sprechen einheitlich mit dieser Oberfläche.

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

Jeder Provider deklariert seinen zugehörigen `File`-Typ. Die gemeinsamen Records
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` und `ShmLockFlags`
stellen ihre Felder bereit, damit Provider Anfragen lesen und Capabilities
melden können. `VfsError` stellt `kind` und `message` bereit, damit Aufrufende
Speicherfehler behandeln können. `flags_default`, `flags_rwc`, `flags_ro`,
`sync_default`, `sync_full` und `device_flags_default` liefern die
entsprechenden Anfangswerte.

| Backend | Zweck |
|---------|---------|
| `MemDbVfs` | Rein im Arbeitsspeicher für `:memory:`-Datenbanken und DST-Läufe |
| `MockVfs` | Fehlerinjektion — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — für Determinismus-Tests |
| `PosixVfs` | Linux-/macOS-Backend (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + POSIX-Advisory-Locking |
| `Win32Vfs` | Windows-Backend (`@cfg(target_os = "windows")` in `l0_vfs/win32_vfs.vr`); synchrones Windows-Dateihandle-VFS, das `file_vfs.{FileVfs, DatabaseFile}` re-exportiert |

### SQLite-Sperrung in fünf Zuständen {#five-state-sqlite-locking}

Der Zustandsautomat für dateiweises Locking in SQLite ist unter `core.database.sqlite.native.l0_vfs.locking` modelliert:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (Lesen)
    Shared --> Reserved: acquire_reserved (Schreibabsicht)
    Reserved --> Pending: acquire_pending (Exklusivsperre abwarten)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST` und `SHARED_SIZE` entsprechen
den Byte-Offset-Konstanten in der SQLite-Dateiformat-Spezifikation, sodass das
On-Disk-Layout verlustfrei mit C-SQLite zusammenspielt.

## L1 — Pager (Aktor) {#l1-pager-actor}

Der Pager besitzt den Seitencache sowie das WAL- / Rollback-Journal. Er läuft
als überwachter Aktor — jeder Lese- / Schreib- / `begin_tx`- / `commit`-Aufruf
läuft über eine typisierte Mailbox, was bedeutet:

- Nebenläufige Leser teilen sich über das WAL einen Snapshot ohne zu blockieren.
- Eine fehlerhafte Anfrage bringt den Aktor niemals zu einer Panic —
  Invariantenprüfungen laufen, bevor die Mutation committet wird.
- Das Checkpointing läuft auf einem eigenen Geschwister-Aktor; Backpressure
  wirkt über die Mailbox-Größe des Aktors, nicht über einen globalen Mutex.

## L2 — Datensatzschicht {#l2-record-layer}

Varint-kodierte Datensätze mit SQLites Typkonversionsregeln („type affinity“:
`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). Die Sortierreihenfolge
(Collation) ist über die Record-Struktur `Collation` (`CollationKind`,
`UserCollationFn` und `CollationRegistry`) erweiterbar; `BINARY`, `NOCASE`
und `RTRIM` werden direkt mitgeliefert.

## L4 — VDBE {#l4-vdbe}

Die VDBE ist eine Register-SSA-Bytecode-VM — dieselbe abstrakte Maschine, die
auch die C-Implementierung von SQLite verwendet. Von L5 kompilierte Programme
laufen auf L4 über `PreparedStatement.step()`, das eine der folgenden Varianten
zurückgibt:

```verum
public type StepResult is
    | Done                              // Anweisung abgeschlossen
    | Row(reg_start: Int, n_cols: Int)  // Zeilenstart + Spaltenanzahl; zum Lesen column(i) aufrufen
    | Yield                             // Coroutine-Yield (rekursive CTE, Trigger)
    | ExecError(code: Int, msg: Text);  // erweiterter SQLite-Fehlercode + Meldung
```

Die optionale SSA-Pipeline hebt ein Registerprogramm mit
`lift_vdbe_to_ssa(&program)` an. Sie liefert `Result<SsaProgram, Text>`.
Ein erfolgreiches Programm kann optimiert oder an `lower_ssa_to_vdbe` übergeben
werden. An einer Verzweigung oder Schleife nutzt ein Register-Lesevorgang den
Wert der Kante, die den Block tatsächlich betreten hat. Ein Register-Lesevorgang
vor dem ersten Schreibvorgang verwendet seinen Anfangswert aus `VdbeState`.
Frische Zustände initialisieren Register mit SQL-`NULL`, und `set_reg` kann vor
der Ausführung eine explizite Eingabe bereitstellen. Das Anheben (Lifting) liefert
einen Fehler mit der Instruktionsadresse, wenn es auf eine nicht unterstützte
Operation stößt, etwa auf eine positionale Parameterbindung.

### Eingebaute SQL-Funktionen und Distributionsmetadaten {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` organisiert den Katalog eingebauter SQL-Funktionen von SQLite hinter einer einzigen Wire-Code-Autorität (`builtins.registry`) und einem Dispatcher (`builtins.dispatch.eval_scalar`):

| Modul | Abdeckung |
| --- | --- |
| `builtins.registry` | `ScalarKind`-Wire-Code-Bijektion (`kind_code` / `kind_from_code`), Groß-/Kleinschreibung-unabhängige `kind_from_name`-Aliase (`substring`, `power`, `ceiling`), `Arity`-Validierung und `AggregateKind`-Taxonomie |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` zur Weiterleitung von VDBE-`ScalarFn`-Opcodes an die String-, Numerik-, Mathematik-, Metadaten- und Datums-/Zeit-Familien (einschließlich `KNotLike`-Invertierung und `KAbs`-Überlauffehlern bei `Int64.MIN`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, 1-indiziertes `substr`, 1- und 2-argumentiges `trim`/`ltrim`/`rtrim`, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (mit `ESCAPE`), `glob` und `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, skalares `min_var`/`max_var`, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` und `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Eingebaute IEEE-Mathematikfunktionen (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, trigonometrische, Arkus- und Hyperbelfunktionen, `degrees`/`radians`) mit `RNull`-Semantik bei Definitionsbereichsfehlern |
| `builtins.aggregate_fns` & `builtins.window_fns` | Zustandsbehaftete Akkumulatoren für `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG` sowie Frame-Fensterfunktionen (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` & `builtins.meta_fns` | Proleptisch-gregorianische `Calendar`-/julianische Umrechnungen, ISO-8601-Parsing, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, Datumsmodifikatoren, `typeof_value`, Versionsstrings und `MetaCtx`-DML-Zähler |
| `builtins.json_fns` & `builtins.json_path` | JSON1-Parsing/-Validierung/-Extraktion (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), Pfadgrammatik (`parse_path`), reine Mutatoren (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) und RFC-7396-`apply_patch` |

Zugehörige Build-Metadaten liegen unter `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, Groß-/Kleinschreibung-unabhängiges `feature_enabled`/`feature_lookup`, mit standardmäßig deaktiviertem `ENABLE_LOAD_EXTENSION`) und `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — SQL-Frontend {#l5-sql-frontend}

Klassische Pipeline: Lexer → Parser → AST → Resolver (Namensbindung +
Typaffinität) → Planer (Suchraum-Kostenmodell) → Codegen
(VDBE-Bytecode). Unterstützte SQL-Oberfläche:

| Kategorie | Oberfläche |
|----------|---------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (Joins, Unterabfragen, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Ausdrücke | Arithmetik, Vergleiche, `IS NULL`, `IN (…)`, `CASE … WHEN`, eingebaute Skalarfunktionen |

Der native SQL-Parser akzeptiert `ON CONFLICT … DO NOTHING` und
`ON CONFLICT … DO UPDATE SET …` in einem `INSERT`. Er bewahrt die Reihenfolge
der Konfliktklauseln, ihre `WHERE`-Prädikate und Ausdrücke wie
`excluded.name`. Die Ausführung einer der beiden Formen über die native
Datenbank liefert einen Planungsfehler, bevor Zeilen geändert werden.

Erweiterte SQL-Funktionen (rekursive CTE, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) werden über den `core.database.sqlite.native`-Katalog abgebildet
— die Engine erkennt die Schlüsselwortformen und liefert eine strukturierte
Diagnose über eine *nicht unterstützte Funktion*, sodass Aufrufende dies
erkennen und ausweichen können, statt mitten in der Abfrage abzustürzen.

## L6 — Sitzung {#l6-session}

`SqliteNativeConnection` hält:

- die geöffnete `SqliteFile` (über L0)
- das Pager-Handle (Aktor-Referenz)
- einen `SchemaCache` — In-Memory-Katalog von Tabellen / Indizes / Triggern,
  aktualisiert durch DDL
- den Transaktionszustand (`TxState` zur Verfolgung von `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` leiht den ursprünglichen SQL-Text aus dem
kompilierten Programm aus. Es bewahrt Leerraum und Kommentare über Statement-Resets
hinweg. SQLite löst jeden Tabellennamen gegen den Katalog der Verbindung auf,
wenn es eine Anweisung vorbereitet. Lesevorgänge, Einfügungen, Aktualisierungen
und Löschungen adressieren die Zeilen dieser Tabelle. Eine zusammengesetzte
Abfrage kann mehrere Tabellen auf derselben Verbindung lesen. Jede vorbereitete
Anweisung liest einen Snapshot der In-Memory-Zeilen für ihre Tabellenwurzeln.
Das Schließen oder Wiederöffnen eines Cursors bewahrt die Änderungen der
Anweisung. Nachdem ein manueller Writer `StepResult.Done` erreicht hat, übergeben
Sie die Anweisung an `Database.flush_statement`. Bei Erfolg gibt sie die
Anweisung zurück. Eine fehlgeschlagene Anweisung lässt die Zeilen der Verbindung
unangetastet. Hat eine andere Anweisung dieselbe Wurzel geändert, bereiten Sie
den Writer erneut aus den neuesten Zeilen vor.

Die Transaktions-API der Verbindung stellt ihre In-Memory-Zeilen bei einem
Rollback wieder her und behält sie bei einem Commit bei. Der In-Memory-Cursor
identifiziert eine Tabellenzeile über ihre Position. Das Löschen einer
vorhergehenden Zeile kann die gemeldete ROWID der Zeile verändern.

### Provider für virtuelle Tabellen {#virtual-table-providers}

Ein Provider implementiert `VirtualTable` aus `core.database.sqlite.native.vtabs.protocol`.
Seine Methoden `create` und `connect` geben ein `VtabSchema` zurück, das die
Spalten, ihre Affinitäten und welche Spalten verborgen sind beschreibt. In
`best_index` liest der Provider die Constraints und die angeforderte Sortierung
aus `IndexInfo` (mit Hilfsfunktionen aus `vtabs.index_info`: `add_constraint`,
`add_order_by`, `use_constraint`, `op_name` und `count_usable`). Für jeden
akzeptierten Constraint setzt er den entsprechenden `constraint_usage`-Eintrag.
Ein positiver `arg_slot` weist der `filter`-Methode des Cursors ein
einsbasiertes Argument zu. Null lässt den Constraint ungenutzt. Setzen Sie
`omit` nur, wenn der Cursor den Constraint selbst durchsetzt.

`vtabs.registry` verwaltet verbindungsbezogene Modulbindungen
(`registry_with_builtins` registriert `dbstat`, `generate_series`,
`pragma_table_info`, `pragma_index_list`, `pragma_index_info`,
`pragma_foreign_key_list`, `json_each` und `json_tree` vor und unterstützt
Groß-/Kleinschreibung-unabhängiges `find` sowie benutzerdefiniertes `register`).
Eingebaute Implementierungen virtueller Tabellen werden unter
`core.database.sqlite.native.vtabs` ausgeliefert: `generate_series`
(auf-/absteigende Ganzzahlfolgen mit verborgenen `start`/`stop`/`step`), `csv`
(RFC-4180-konformes `parse_row_at`/`parse_all`, `options_tsv`,
kopfzeilenbewusstes `infer_schema` und `CsvCursor`), `dbstat` (Schema und Cursor
für seitenbezogene Statistiken), `json_each` (Cursor `json_each` für direkte
Kindelemente und rekursives `json_tree`), `pragma_table` (Schema-/Cursor-Wrapper
für Introspektions-PRAGMAs), `rtree` (N-dimensionaler In-Memory-Raumindex) sowie
`fts5` (Multi-Segment-Volltextsuche mit invertiertem Index samt den Tokenizern
`simple`, `porter`, `unicode61` und `trigram`, Ebenen-Kompaktierung über
`merger`, `MATCH`-Abfrageauswertung mit BM25-Ranking,
Tombstone-DML-Rückgewinnung sowie den Hilfsfunktionen
`highlight`/`snippet`/`bm25_for_row`).

### Laufzeit-, Wartungs- und Verifikations-Subsysteme von Loom {#loom-subsystems}

Zusätzliche eigenständige, rein in Verum implementierte Subsysteme unter `core.database.sqlite.native` decken Abfrageplanung, Views, Statistiken, Trigger, Online-Backup, Integritätsprüfungen, Vacuuming, Hook-Dispatch, deterministische Simulation und differenzielles Testen ab:

| Subsystem | Module | Oberfläche |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | `AccessMethod`-Kostenmodelle (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, `PredicateKind`-Selektivitätskombinatoren, `greedy`/`dp_choose`-Join-Reihenfolge und `ExplainBuilder` |
| **`views`** | `spec`, `store` | `ViewDef`-Metadaten (temporärer/Schema-Geltungsbereich und explizite Stelligkeit der Spaltenaliase) sowie verbindungsbezogene `ViewStore`-Registrierung (`add` mit `IF NOT EXISTS`-Behandlung, `lookup`, `names` und `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | `sqlite_stat1`-Präfix-Duplikattabellen (`Stat1Row`, `Stat1Table`), kumulative Stichprobenhistogramme für `sqlite_stat4` (`Stat4Histogram`), mehrtabellenfähiger `AnalyzeEngine`-Zustandsautomat sowie `PredicateShape`-Selektivitätsschätzung (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (einschließlich `UPDATE OF`-Spaltenfiltern), `TriggerStore`-Lookup und -Löschung, `RowBinding`-`OLD`/`NEW`-Validierung, `RAISE(...)`-Konfliktaktionen sowie Rekursionstiefen-Guards |
| **`backup`** | `state`, `policy`, `progress` | `BackupEngineHandle`-Phasen-Zustandsautomat (`Initialised` → `Streaming` → `Done`/`Failed`) mit Reread-Rollback, `ThrottlePolicy`-Implementierungen (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`) sowie `ProgressTracker`-ETA-Snapshots und einzeiliges `render` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | `IntegrityError`-Taxonomie mit fünfzehn Varianten in fünf `ErrorClass`-Kategorien, `CheckMode`-Filterung (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), `IntegrityReport`-Auswertung sowie phasenbasierte `IntegrityEngine`-Ausführung |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Berechtigungsmatrix für `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), LIFO-Freelist-Kürzung über `IncrementalSession`, Seitenzeiger-Neuzuordnung mit `Relocator` sowie Voll-VACUUM-Phasenautomat `Engine` |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), `HooksEngine`-Slot-Swap-Handle-Registrierung über sechs Hook-Arten sowie typisierter `HookCallbacks`-Dispatch über alle acht Hook-Slots |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | Reproduzierbares `DstSeed` auf Basis von xoshiro256**, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (`FaultPowerLoss`-Vorrang), `DstGenerator`, Dauerhaftigkeits-/Atomizitäts-`Oracle`, `DstHarness` sowie speicheragnostisches `bridge.drive` (Ausführungs-Replay-Modus, solange VFS-Fehlerinjektion auf Pager-Ebene noch in Arbeit ist) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | `DifferentialCase`-Setup-/Modusdefinitionen, `RunResult`-Zeilen- und Nebeneffekt-Snapshots, vierstufiges `compare` (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`) sowie `DifferentialOracle`-Abweichungszusammenfassungen |
| **`auth`** | `action`, `decision`, `dispatch` | `AuthAction`-Formatierung und DML-/DDL-/Meta-/Leseprädikate, `AuthDecision`-Vorrang (`Deny > Ignore > Allow`) sowie `Authorizer` mit eingebauten `AllowAll`-/`AuthReadOnly`-Hooks |
| **`bind`** | `error`, `param`, `index`, `bindset` | SQLite-Codes von `BindError`, sechsvariantiges `TypedParam` (einschließlich `TpZeroBlob`), fünfformige `ParamIndex`-Slot-Deduplizierung sowie Durchsetzung von `bind`/`reset`/`clear` in `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | SQL-Literal-Rendering von `ExportValue` und L6-Brücke `from_sql_value`, abhängigkeitsgeordnetes `dump_schema`, Zeilen-Emitter `DfInsert`/`DfCsv`/`DfJsonl` sowie anführungszeichen- und kommentarbewusste `RestoreEngine` |
| **`uri`** | `decode`, `params`, `parser` | RFC-3986-konformes `percent_decode`, Zusammenführung von Query-Parametern in `UriOpenMode`/`CacheMode`/`UriParams` sowie Parsen von `file:`-URIs |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | SQLite-Konstanten `TextEncoding`, Erkennung von UTF-8-/UTF-16LE-/UTF-16BE-BOMs sowie Nullbyte-Kodierungsheuristiken ohne BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | Millisekundengenaues `DatetimeInstant`, julianische Umrechnungen nach Fliegel–Van Flandern, ISO-8601-Parsing/-Rendering, 14 SQLite-Datumsmodifikatoren sowie `strftime`-Formatierung |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | `QueryPlanTree`-Wälder, `VdbeExplainTable`-Opcode-Tabellen sowie CLI-kompatible Renderer `format_query_plan`/`format_vdbe` |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Sieben `LimitDimension`-Obergrenzen, die Richtlinien `Permissive`/`SoftWarn`/`Strict`, `BreachJournal` sowie Kontingentprüfungen über `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Maskierung von SQL-Literalen, Expansion positionaler/nummerierter `?`-Platzhalter (`sqlite3_expanded_sql`) sowie Plan-Cache-Abfragenormalisierung (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag` sowie schemabezogene Verfolgung durch `TxnEngine` über angehängte Datenbanken hinweg |
| **`column`** | `spec`, `value`, `coerce`, `row` | `ColumnSpec`-/`ColumnSpecList`-Metadaten, fünfklassiges `ColumnValue`, SQLite-Koerzionen `to_int64`/`to_double`/`to_text`/`to_blob` sowie `ResultRow`-Accessoren |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Sechs `JournalMode`-Varianten (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), Absturzsicherheits- und Nebenläufigkeitsprädikate sowie `TransitionPlan`-Schrittabfolgen |
| **`lockfile`** | `region`, `state`, `transition` | SQLite-Byte-Range-Lock-Konstanten bei 1 GiB (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), fünfstufige `LockState`-Hierarchie sowie Zulässigkeits-/Operationsableitung in `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | `SqliteLogLevel`-Abbildung (`notice`/`warning`/`error`), `LogSink`-Schwellenwertfilter sowie `LogEngine`-Dispatch über begrenzte Ringpuffer (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Anführungszeichen-, kommentar- und `CREATE TRIGGER ... BEGIN ... END;`-tiefenbewusster SQL-Vollständigkeitsscanner `sqlite3_complete_bytes` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), DST-Zykluserkennung `WaitForGraph`, ABA-markierter LIFO-`DbConnectionPool`, WAL-`SnapshotTable` sowie `ThreadSafetyMode`-Marker |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | Planknotenbezogene `NodeStatTable`, opcodebezogene `OpStatTable`, `ProfileSession`-Ausführungsstapel sowie `EXPLAIN ANALYZE`-Text-Renderer |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Generator für `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`) sowie `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | Höchststandszähler `StatusCounter`/`CounterPair` und SQLite-C-API-Telemetrie (`DbStatus`, `ProcessStatus`, `StmtStatus`) mit isoliertem `read_and_reset` |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | B-Baum-Seitenauslastungszeilen (`DbStatTable`), Schemasätze `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` sowie streamendes `generate_series` (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | N-dimensionale `BoundingBox`-Geometrie, überdeckende MBBs für Blatt-/innere `RNode`-Knoten, Guttman-`quadratic_split`, `RTree`-Einfügen/-Suchen/-Löschen sowie `RangeQuery`-Modi |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | `DistinctHint`-Codes virtueller Tabellen, `sqlite3_vtab_in_first`/`_in_next`-Iteratoren, `NoChangeSignal`, `OnConflictAction` sowie `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | `SQLITE_CONFIG_*`- und `SQLITE_DBCONFIG_*`-Opcode-Taxonomien, typisierte `ConfigValue`-Koerzionen sowie Pre-Init-/Running-/Shutdown-Phasen-Gates in `ConfigEngine` |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode` (`ro`/`rw`), `BlobError`-Codes, Grenzen-/Reopen-Verfolgung in `BlobHandle` sowie Lese-/Schreibvalidierung in `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Standard-Symbolableitung `sqlite3_<stem>_init`, unabhängige C-Ebenen-/SQL-Ebenen-Schalter in `LoadExtPolicy`, `AutoExtensionRegistry` sowie `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Resumable-Bulk-Update-`RbuStage` (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), monotone `BpProgress`-Zähler, Ergebnisse sowie `Rbu`-Handles |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | `SQLITE_RECOVER_*`-Optionen (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), `RecoveryStats`-Zähler, Ergebnisse sowie URI-/Callback-`Recover`-Handles |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | 48-Byte-Doppelkopie-`WalIndexHeader`-Serialisierung, `HashGroup`-Seite-zu-Frame-Tabellen mit 8192 Slots, 5-Slot-`ReaderMarks`-Niedrigwasserstands-Verfolgung sowie `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | SQL-Grammatik-, Dateiformat-Byte- und WAL-Frame-Mutatoren (`Mutator`), alternder `Corpus` sowie signaturdeduplizierender `CrashBucket` |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Eingefrorene VDBE-`OpcodeKind`-Wire-/Namenstabelle, `OperandShape`-Slot-Layouts, Reinheits-/DML-/Hoist-`Effects` sowie Abbildung `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | SQLite-C-API-Codes für `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`) sowie `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Kanonische Wire-Format-Referenzvektoren für 1–9-Byte-Varints, Record-Serialtypen, fortlaufende WAL-Prüfsummen sowie B-Baum-Blatt-/Innenzellen |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | SQL-Fensterrahmen-Einheiten (`ROWS`/`RANGE`/`GROUPS`), Grenzen, `EXCLUDE`-Richtlinien, `is_well_formed`-Validierung sowie Fast-Path-Prädikate für ganze Partitionen |
| **`errors`** | `code`, `message`, `engine` | Primär- und 32-Bit-`ExtendedCode`-Packung (`ExtIoErrRead`/`Write`), `SqlErrorMessage`-Parse-Offsets/System-Errno sowie `sqlite3_err*`-Accessoren |
| **`changes`** | `counter`, `engine`, `snapshot` | Verbindungsbezogener `ChangeCounter` (direkte + Hilfszeilen, `last_insert_rowid`), 32-/64-Bit-`sqlite3_changes*`-Wrapper sowie `ChangeSnapshot`-Deltas |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, progressiver SQLite-Backoff-Zeitplan (`sleep_ns_for_attempt`) sowie Einzelslot-Handler-Ersetzung in `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`) sowie `CloseEngine`-Semantik für `SQLITE_BUSY` vs. `close_v2`-Auslaufen |
| **`deserialize`** | `flags`, `image`, `engine` | `SQLITE_DESERIALIZE_*`-`FlagSet`, 1-basiert paginiertes `DbImage`, mit Nullen auffüllende `SerializeEngine` sowie Validierungs-/RO-Vorrang in `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | Weiche/harte Heap-Grenzen in `MemoryCounter`, Reset-Wrapper für `sqlite3_memory_used`/`highwater` sowie Freigabekontingent-Verfolgung über `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Berechnung des Anteils freier Seiten in `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`) sowie Callback-Aufruf durch `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Fortschrittsverfolgung nach Seitenanzahl in `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`) sowie `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Bekannte SQLite-Zeiger-Tags (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer` sowie 1-basierte, tag-geprüfte `BindPointerEngine` |
| **`changegroup`** | `group`, `ingest`, `outcome` | Schema-bewusste Tabellen-/Größenverfolgung in `Changegroup`, `IngestKind` (`IkBuffered`/`IkIterator`) sowie `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Spaltentabellen-Prädikate von `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags` sowie `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Seiten-Schwellenwert-Auslöser in `AutoCheckpoint` (Standard 1000 Seiten), Berechnung verbleibender Frames in `CheckpointProgress` sowie `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Argumentbezogene Handle-Slots in `AuxRegistry`, `FnResult`-Varianten sowie `FunctionContext` (`sqlite3_aggregate_context`, Auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | UTF-8-/UTF-16-/Lazy-Deskriptoren in `CollationSpec`, `NeededHook`/`NeededOutcome` sowie `validate`-Kodierungsprüfungen |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec` sowie `validate_n_arg`-Prüfungen (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), Spalten-/Rekursions-Metadaten in `CteDefinition` sowie Lookup-/Duplikatprüfungen in `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), typisierte `ExecRow`-/`ExecColumn`-Records sowie `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | `FileCtrlOp`-Codes (`SQLITE_FCNTL_*`) und Schreibbarkeit, `FileCtrlRequest` sowie VFS-Ketten-Kaskadierung in `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Ableitung von Begleitdateien in `FilenameHandle` (`-journal`, `-wal`, `-mj`), geordnete `UriParameters` sowie Accessoren `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Regeln zur Bindungserhaltung in `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) sowie Zusammenführung beständiger Last-Step-Fehler in `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | `OpaqueHandle`-NULL-Sentinels sowie `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) mit Handle-Erhalt bei OOM an harten Grenzen |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), Trunk-Kapazität mit 8-Byte-Header und 4-Byte-Slots (`max_leaves_in_trunk`) sowie `TrunkHeader`-Geometrie |
| **`fts5_api`** | `api`, `registration` | `Fts5Api`-Vtable-Versionsprüfung (`iVersion >= 3` für v2-Tokenizer) sowie duplikatgeprüfte `Fts5Registry`-Tabellen für Tokenizer und Hilfsfunktionen |
| **`fts5_ranking_api`** | `params`, `score` | Validierung von `Bm25Params` (`k1=1.2`, `b=0.75`) sowie BM25-Bewertung mit `idf_rank`, `term_score`, `accumulate` und invertierter `sqlite_polarity` |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Erhaltungs-/Umordnungs-Gates in `JoinKind`, ON-/NATURAL-Builder in `JoinAliasPair` sowie `JoinStrategy` (`JsLeftThenRightFillup` für FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (Standard `VIRTUAL` gegenüber speicherbelegendem `STORED`) sowie Constraint-Zulässigkeit in `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Header-/Zeilenspeicherung in `ResultMatrix` (`(nRow + 1) * nColumn` abgeflachte Zellen) sowie Stelligkeitsvalidierung für `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | `ExprRefKind`-Klassifikation sowie `HavingClauseVerdict` (`classify`), das nackte Spalten und nicht-aggregierte HAVING-Klauseln ohne GROUP BY abweist |
| **`hot_journal_detector`** | `signal`, `verdict` | `HotJournalSignal`-Prüfungen sowie fünfstufige Replay-Entscheidungen in `HotJournalVerdict` (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) |
| **`identifier_quote_api`** | `style`, `classify` | Maskierungsregeln in `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), Trennzeichen-`classify` sowie Bezeichnergrammatik `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | ASC-/DESC-Auflösung in `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`), `compare_null_vs_val` sowie Sortier-/Kollations-Builder in `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), Abdeckung/Formatierung in `IndexDescriptor` sowie Planer-Ranking in `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) sowie idempotenter Subsystem-Anlauf über `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Standardwerte in `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) sowie exakte `Int64`-Überlaufprüfungen für `add`/`sub`/`mul`/`div`/`neg` (einschließlich `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Achtvariante strukturelle/logische Schweregrade in `FindingKind` sowie Zeilenakkumulation für `PRAGMA integrity_check` in `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Zustandsautomat `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` und `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | Monotone Nanosekunden-`Deadline` (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) und einmalig auslösender Tick-Treiber `DeadlineEngine` |
| **`io_methods`** | `method_set`, `version` | `sqlite3_io_methods`-Fähigkeitssätze für v1/v2/v3 (`supports_wal`, `supports_mmap`) sowie Konsistenzvalidierung über `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), Terminal-Schutz in `StmtCursor` sowie `step_once`/`collect_all`-Treiber |
| **`journal_header_api`** | `constants`, `header` | 28-Byte-Magic-Header für Rollback-Journale (`0xD9D505F920A163D7`), Zweierpotenz-Validierung für Sektor-/Seitengrößen und Sentinel `0xFFFFFFFF` für unbekannte Länge |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Fünf Reinheits-/Ausgabeklassen in `JsonFnKind` sowie die 16-Funktionen-SQLite-JSON1-Registry `FnEntry` mit Prüfungen für feste/variadische Stelligkeit |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` vs. rekursives `json_tree`), Container-/Skalar-Prädikate in `JsonTypeName` und 8-spaltige `WalkRow`-Metadaten |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`) sowie Wohlgeformtheit von `JsonPath`, Wildcard-Erkennung und Gates für konkrete Pfade |
| **`json_subtype`** | `tag`, `dispatch` | Subtyp-Tag `'J'` (`0x4A`), 4-Bit-Nibbles in `JsonbKind` (`0x0..0xF`) sowie Subtyp-Propagierungs-/Entfernungsregeln in `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | 13-Varianten-Nibble-Taxonomie in `JsonbElementType` sowie 1-Byte-Inline- / 1-2-4-8-Byte-erweiterter JSONB-`Header`-Codec mit Leer-Payload-Prüfungen |
| **`keyword_api`** | `table`, `engine` | Stabile Großbuchstaben-SQLite-Schlüsselworttabelle (`keywords`, `keyword_count`) sowie groß-/kleinschreibungsunabhängiges, längenbegrenztes `sqlite3_keyword_check` |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), Verwendbarkeit nach Grammatikposition sowie groß-/kleinschreibungsunabhängiges `find` |
| **`limits_api`** | `category`, `budget` | Alle 12 `SQLITE_LIMIT_*`-Kategorien, `default_hard_max`-Obergrenzen sowie verbindungsbezogene Abfrage-/Absenkungs-/Begrenzungssemantik in `LimitBudget.sqlite3_limit` |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (120 KB Standard, Zwei-Größen-Modus, Slot-Passformprüfungen) sowie Trefferraten-, Erschöpfungs- und Spitzenwertverfolgung in `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Deterministische ENOMEM-Testpläne (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) sowie Fehlerzähler `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Datenbankheader-`MetaSlot`-Indizes (`0..7`, `15`), `WITHOUT ROWID`-Schemaformatprüfungen sowie `SchemaRow`- / Autoindex-Prädikate für `sqlite_schema` |
| **`math_fn_package`** | `kind`, `registry` | Sieben SQLite-Mathematikfunktionsgruppen (`MathKind`) und die 30 Einträge umfassende `MathEntry`-Registry mit variadischer `log`-Stelligkeitsabfrage |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Funktionsfähigkeitsprüfungen für `sqlite3_mem_methods` (`is_viable`/`missing_methods`), `MemMethodStats`-Buchführung sowie 8-Byte-`default_roundup` |
| **`memdb_vfs_api`** | `policy`, `uri` | Obergrenzen für Maximalgröße/Unveränderlichkeit in `MemdbPolicy` (`fits`, `set_max_bytes`) sowie Cache-Modus-Parsing für `:memory:`- / `file:/memdb`-URIs in `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Begrenzung auf `SQLITE_MAX_MMAP_SIZE` in `MmapPolicy` sowie Offset-/Bereichsenthaltungs- und Überlappungsgeometrie in `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Elf SQLite-Codes in `MutexClass`, Fast- vs. rekursive Eigentumsregeln in `MutexState` sowie `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) sowie Debug-Prüfungen `sqlite3_mutex_held` / `sqlite3_mutex_notheld` in `MutexAssertEngine` vs. Release-No-ops |
| **`next_stmt`** | `stmt_list`, `engine` | In Einfügereihenfolge geführte `StmtList`-Registry aktiver Anweisungen sowie Traversierung von Verbindungsanweisungen über `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Sieben Umordnungsbarriere-Varianten in `Reason` (`CROSS JOIN`, Outer Joins, materialisierte CTEs) sowie Bitmap-Verband `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Validierung von `SQLITE_OPEN_*` in `OpenV2Flags`, Auflösung von `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) sowie Ergebnisse in `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) sowie idempotente Aufrufverfolgung für `sqlite3_os_init` / `sqlite3_os_end` in `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | 4-Byte-Überlaufseiten-Header-Geometrie (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) sowie Seitenzahlen in `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | 8-Byte-`round_up`-Ausrichtung für `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) sowie Allokations-/Extraslot-Prädikate in `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Sieben Sperr-/Lese-/Schreibinvarianten in `PagerState` sowie `step`-Übergänge von `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Prädikat-/Stelligkeitsmetadaten in `PartialIndexSpec` sowie dreiwertige `Applicability`-Klassifikation (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Pin-/Dirty-/Evictable-Flags in `PageSlot`, LRU-Verdrängung/-Kürzung in `PCache` sowie die `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}`-Fassade |
| **`pcache_dirty_list`** | `state`, `list` | Vierstufiger `DirtyState` (`clean`/`dirty`/`writing`/`pinned`) sowie MRU-/LRU-Operationen `touch`, `first_evictable` und Flush-Zählung in `DirtyList` |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), Funktionsfähigkeit von `sqlite3_pcache_methods2` in `PcacheMethodSet` sowie `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Fünf Veränderlichkeitsklassen in `PragmaCategory` sowie kanonische SQLite-PRAGMA-Tabelle (`all_pragmas`, groß-/kleinschreibungsunabhängiges `find`) |
| **`prefix_like_opt`** | `pattern`, `range` | Extraktion literaler `LIKE`/`GLOB`-Präfixe (`extract_prefix`, `is_pure_literal`) sowie halboffene Planer-Grenzen `[lo, hi)` in `PrefixRange` |
| **`prepare`** | `flags`, `request`, `result` | v3-Flags `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), `PrepareApiVersion`-Anfragen sowie Statushilfen in `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), Rowid-/Spaltenverfolgung in `PreupdateContext` sowie Zugriffswächter in `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | SQLite-`printf`-Konvertierungsspezifikationen (`%q`/`%Q`/`%w`/`%z`), begrenzte Formatierung in `PrintfBuilder` sowie Zähler in `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Initialisierung in `PrngSeed`, deterministischer `Arc4State`-Schlüsselstromgenerator sowie Byte-/int64-Ziehungen in `PrngEngine` mit `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | N-Op-Intervalle in `ProgressHandler`, Unterbrechungsentscheidungen in `ProgressTick` sowie Abrechnung von VM-Opcode-Callbacks in `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Unterabfrage-/View-Arten in `PushdownTarget` sowie Planerregeln in `PushdownEligibility`, die `LIMIT`, Fensterfunktionen oder `DISTINCT` sperren |
| **`query_flattening_rule`** | `rule`, `context` | 21-Regeln-Katalog `FlatteningRule` sowie Vorbedingungen in `FlattenContext`, die das Glätten von Unterabfragen in die äußere Abfrage steuern |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) sowie Entscheidungen in `HoistPlan` zum Herausziehen schleifeninvarianter Ausdrücke |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (`zero`/`negative`/`positive`-No-op-Prüfungen) sowie `drive`-Reseed-/Füll-Abrechnung in `RandomnessEngine` |
| **`rebaser`** | `config`, `handle`, `outcome` | Changegroup-Nutzlastkonfiguration in `PriorRebase`, configure/note/release-Lebenszyklus von `Rebaser` sowie Statuscodes in `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | BFS-/DFS-Eigenschaften von `TraversalMode` sowie Enqueue-/Dequeue-/Peek-/Höchststand-Abrechnung in `WorkQueue` für rekursive CTEs |
| **`release_memory_global`** | `request`, `engine` | Byte-Budget-Prüfungen in `ReleaseRequest` sowie Abrechnung freigebbaren Pool-Speichers für `sqlite3_release_memory` in `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), Skalar-/Blob-/Zeroblob-Arten in `ResultPayload` sowie Subtyp-/Überschreib-Slots in `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | `*`-/Spalten-/Rowid-/Ausdrucksprojektionen in `ReturningSpec`, Zellen in `ReturningRow` sowie stelligkeitsgeprüfte Zeilenausgabe in `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Skalar-/Tupel-Stelligkeitsabgleich in `RowShape`, null-sichere und Ordnungs-Vergleichsoperatoren in `CmpOp` sowie dreiwertige `Tri`-Logik (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Fähigkeiten von `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) sowie monotone/Rescan-Vergaberichtlinien über `scheme_for` |
| **`rtree_geom`** | `verdict`, `registration` | Pruning-Prädikate in `RtreeVerdict` (`outside`/`partial`/`inside`) sowie nach `(name, kind)` deduplizierte `GeomRegistry`-Callbacks |
| **`rtree_index_info`** | `bbox`, `node` | N-dimensionale `RtreeBBox`-Wohlgeformtheits-/Schnitt-/Ausdehnungsgeometrie sowie R-Tree-Knoten-Fanout- und Unter-/Überfüllungs-Seitenschwellenwerte |
| **`savepoint_ops_api`** | `op`, `stack` | Prädikate in `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) sowie Semantik verschachtelten Zurückrollens in `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | `SQLITE_SCANSTAT_*`-Feldtaxonomie, `FetchRequest`/`ScanValue`-Formabgleich sowie Zählerzurücksetzungen in `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Siebenphasige Sperr-/Übergangsregeln in `Phase` (`init`..`done`/`failed`) sowie Zeilen-/Index-Fortschrittsverfolgung in `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), bekannte App-IDs sowie schreibgeschützte/beschreibbare `VersionEngine` |
| **`session_api`** | `handle`, `op`, `outcome` | Tabellenanbindung in `SessionHandle`, 12 `SessionOp`-Erzeuger/-Mutatoren sowie normalisierte Statushilfen in `SessionOutcome` |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), Rowid-/Virtual-Eignung sowie Aufzeichnungsregeln in `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Schattentabellen-Benennung für FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) und R-Tree (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Fünf-Subsystem-Abbau in `init_order`/`shutdown_order`, Verfolgung in `ShutdownPhase` sowie Mikroschritte in `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | No-op-/Nanosekunden-Umrechnung in `SleepRequest` sowie Abrechnung der Untergrenzen-Begrenzung für `sqlite3_sleep` in `SleepEngine` |
| **`snapshot_api`** | `handle`, `op`, `result` | WAL-Wasserstands-Ordnung/-Freigabe in `SnapshotHandle`, 6 `SnapshotOp`-Prädikate sowie Codes in `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | WAL-Generations-/Cookie-Vergleich in `SnapshotIsolationHandle` sowie `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE`-Regeln |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Höchststandsverfolgung in `SoftHeapLimit`, `PressureCallback`-Ereignisse sowie Rückgewinnungs-/Hartlimit-Zulassung in `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | Vierzustands-`SorterState`, `PmaRun`-Auslagerungsdeskriptoren sowie Auto-Spill-/Merge-/Drain-Treiber in `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Schwellenwertlogik in `CompressionDecision` (`too-small`/`store`/`compress`) sowie Datei-/Verzeichnis-/Verhältnishilfen in `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Einfache vs. Fenster-Regeln in `CallbackSlot` (`xStep`/`xFinal`/`xValue`/`xInverse`) sowie Abrechnung aktiver Fenster in `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `SQLITE_STMTSTATUS_*`-`StmtCounters`, `busy`/`readonly`/`explain`-Flags sowie originales/expandiertes/normalisiertes SQL in `SqlView` |
| **`stmt_param_mapping`** | `form`, `mapping` | `?`/`?NNN`/`:name`/`@name`/`$name`-Taxonomie in `StmtParamForm` sowie 1-basierte Slot-Vergabe/-Auflösung in `Mapping` |
| **`strcmp_api`** | `compare`, `glob`, `like` | Iteratives `sqlite3_stricmp`, begrenztes `sqlite3_strnicmp`, groß-/kleinschreibungssensitives `sqlite3_strglob` sowie maskiertes `sqlite3_strlike` |
| **`subjournal_api`** | `mark`, `record` | Savepoint-Rollback-/Kürzungspunkte in `SubjMark` sowie On-Disk-Länge (`4 + page_size`) und Byte-Offsets in `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Trigger-/CTE-`SubProgram`-Metadaten, Tiefen-/Zyklusgrenzen in `RecursionGuard` sowie Tabellen-Invalidierung in `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | `ColumnInfo`-Konsistenz- und SQLite-`affinity_hint`-Regeln sowie Lookup-Wrapper `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Pre-Init-Einfrierwächter `PathSlot` und Dual-Slot-`TempPathEngine` (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Produktionssicherheits-Prädikate für 29 `TestCtrlOp`-Varianten (`SQLITE_TESTCTRL_*`) und Aufrufverfolgung in `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | Stratum-`CoverageReport`, `DiffResult`-Vergleichsmodi, `StepClock`/`DstLedger`, `PropertyMutator`-Fuzzer und Byte-Vektoren |
| **`threadsafe`** | `mode`, `engine` | `TsMode`-Codecs (`single-thread`/`multi-thread`/`serialized`) und reine Herabstufungsrichtlinie in `ThreadsafeEngine` |
| **`token_kind_api`** | `kind`, `properties` | 13-Klassen-SQL-Taxonomie `TokenClass` (`meaningful`/`literal`/`comment`) sowie Byte-Bereichs-Helfer `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | FTS5-`TokenizerMethod` (`xCreate`/`xDelete`/`xTokenize`), `xTokenize`-Modus-Flags sowie `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | `SqliteTraceEvent`/`TraceMask`-Builder, typisierte `TracePayload`-Datensätze sowie `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | Veraltete `sqlite3_trace`/`sqlite3_profile`-`LegacyHookKind` und Slot-Dispatch in `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `SQLITE_TRACE_*`-`TraceEventMask`, Null-Prüfungen in `CallbackSpec` sowie Zählung zugestellter/verworfener Ereignisse in `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `BEFORE`/`AFTER`/`INSTEAD OF`-`TriggerTiming`, `OLD`/`NEW`-Sichtbarkeit in `TriggerEvent` sowie `TriggerSpec`-Builder |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Siebenphasige Wiederherstellungsregeln in `TpcPhase` sowie Multi-DB-Commit und Entkoppeln von Sub-/Master-Journalen in `TpcCoordinator` |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`-`BeginMode`, `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`) sowie `TxnOutcome`-Codes |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | `PRIMARY KEY`/`UNIQUE`-Regeln, fünf referentielle Aktionen in `UniqueFkAction` sowie `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY`-Eigenschaften in `LockStyle` sowie Sperrstil-Auflöser über `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Registrierung/Stornierung über `RegistrationRequest` und zykluserkennende Deadlock-Ablehnung in `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `UPDATE ... FROM`-`SourceKind` (`table`/`subquery`/`cte`/`vtab`) sowie Wohlgeformtheit gegen Selbst-Joins in `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), partielle Prädikate in `ConflictTarget` und `UpsertClause`-Builder |
| **`utf16_codec`** | `byte_order`, `codec` | `ByteOrder`-Paartausch (`LE`/`BE`), `encode_u16`/`decode_u16` sowie Hilfsfunktionen für UTF-16-Codeeinheiten-Längen |
| **`vacuum_into_api`** | `mode`, `spec` | Sperr-/Nebenläufigkeitsregeln in `VacuumMode` (`in_place`/`into`) sowie Prüfung angehängter DBs und Ziele in `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), `SqliteApiValue`-Flags (`frombind`/`nochange`/`subtype`) sowie `sqlite3_value_*`-Zugriffsfunktionen |
| **`value_dup_api`** | `handle`, `registry` | Lebensdauerverfolgung in `DupHandle` und Double-Free-Prüfungen für `sqlite3_value_dup`/`sqlite3_value_free` in `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | SQL-Typcodes in `MemKind`, gegenseitig ausschließliche `MEM_*`-Eigentums-Bitmaps sowie Reset-/Konsistenzwächter in `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Reine strukturelle Invarianten für B-Baum-Ordnung/Füllgrad, SQLite-Header-Layout, Join-/Aggregatsemantik, VDBE-Tag-Verbände und WAL-Wiederherstellung |
| **`version_api`** | `identity`, `compile_option`, `engine` | Numerische/textuelle Formatierung in `LibVersion`, Groß-/Kleinschreibung-unabhängige `OptionRegistry` sowie `sqlite3_libversion`/`compileoption_*`-Fassaden |
| **`vfs_api`** | `entry`, `registry` | Nachschlageabgleich in `VfsEntry` und Standard-VFS-Hochstufung über `register`/`find`/`unregister` in `VfsApiRegistry` |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), 32-KiB-Regionen und 8-Slot-`SQLITE_SHM_*`-Sperrvalidierung |
| **`view_variants_api`** | `scope`, `spec` | Persistenzregeln in `ViewScope` (`main`/`temp`/`attached`) sowie Spaltenalias-/IF-NOT-EXISTS-Spezifikationen in `ViewSpec` |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) sowie `SELECT *`-/Primärschlüssel-Zulässigkeit in `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Constraint-bezogenes Nachschlagen in `CollationTable` und `sqlite3_vtab_collation`-Zugriffsfunktionen mit `BINARY`-Fallback |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` aus `bHandle`) und Dispatch-Zustand für `sqlite3_vtab_in` in `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Pflichtslot-Tragfähigkeit in `VtabModuleMethodSet`, Erkennung anonymer (eponymer) Tabellen sowie `iVersion`-1–4-Konsistenzprüfungen |
| **`wal2_mode_api`** | `slot`, `engine` | Dual-Slot-Rollen in `WalSlot` (`wal-0`/`wal-1`) sowie Einzel-Schreiber-Rotation und Checkpointing in `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | WAL-Header-Größen (32 B/24 B), LE/BE-Magics, Zweierpotenz-Seitengrößen, Commit-Frame-Prüfungen und Salt-Abgleich |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` und schrittweiser `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Indexnutzbarkeit (Sargability) in `TermOp`, Cursor-Bitset-Regeln für Geltungsbereich/Join-Gleichheit in `WhereTerm` sowie Term-Statistiken in `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Festkomma-`logest`-Arithmetik (`from_int`/`mul`/`div`/`add`) und Kosten-/Kardinalitäts-/Dominanzauswahl in `WhereLoop` |
| **`win32_vfs_paths`** | `kind`, `prefix` | Win32-`PathKind` (`drive_absolute`/`unc`/`device`/…) sowie `MAX_PATH`-Präfixentscheidungen (`>260`) für `\\?\` / `\\?\UNC\` |
| **`window_partition_api`** | `boundary`, `runner` | Partitionsschlüsselvergleich in `BoundaryVerdict` (`first`/`continue`/`boundary`) sowie Zeilen-/Partitionsverfolgung in `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) sowie Wohlgeformtheitsprüfungen für Constraints und Pushdowns in `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | SQLite-§3.1-`MatrixAffinity` (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), STRICT-Regeln, Koerzierungspriorität und Groß-/Kleinschreibung-unabhängiges `classify` |
| **`alter_table_api`** | `restriction` | `ALTER TABLE`-`Rejection`-Taxonomie (`classify_add_column`/`classify_drop_column`) für PK-/UNIQUE-/NOT-NULL-/FK-/View-Beschränkungen |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, Prüfungen reservierter `main`/`temp`-Aliase sowie Schemalimits und Groß-/Kleinschreibung-unabhängige Suche in `AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Code-Roundtrip für `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`) sowie Slot-Lebenszyklus und Prepare-Ablehnung in `AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | 32-Bit-v1- / 64-Bit-v2-Grenzen in `BindBlobSpec` sowie `sqlite3_bind_blob`-Statuscodes (`0`/`25`/`21`/`18`) und `bound_size` in `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` sowie 1-basierte Zähl-/Namens-/Index-Abfragen in `ParamTable` |
| **`bind_text_v2`** | `spec`, `engine` | UTF-8-/UTF-16-Geradzahligkeitsprüfung für Bytes in `BindTextSpec` sowie `sqlite3_bind_text`-Slot-Bindung und Ablehnungen in `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | v1/v2-Bereichsvalidierung in `ZeroBlobSpec`, Begrenzung negativer v1-Größen auf leere Blobs sowie durch `LimitBudget` begrenzte `ZeroBlobBindEngine` |
| **`bitvec_api`** | `node`, `bitvec` | 512-Byte-/4096-Bit-Schwellenwerte in `NodeKind` (`leaf`/`hash`/`internal`) sowie `Bitvec`-Dichte und Hochstufung ab 126 Elementen |
| **`bitvec_test_api`** | `bitvec`, `harness` | Byte-gerundete `PagerBitmap` (`get`/`set`/`clear`/`reset`) sowie `TestOp`-Test-Harness für Duplikate/Fehltreffer/Belegung |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | `CellKind`-Prädikate (`0x0D`/`0x05`/`0x0A`/`0x02`) sowie Überlauf- und Strukturinvariantenprüfungen in `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | `SQLITE_CHANGESETAPPLY_*`-Flags (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` und `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Wire-Codes für `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) und `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Inklusive, 1-basierte `FrameRange`-Verarbeitung sowie Zustandsübergänge, Rückstand und Fortschrittsverhältnis in `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) sowie Reservebyte- und `SQLITE_FCNTL_CKSM_FILE`-Prüfdurchläufe in `CksmEngine` |
| **`client_data`** | `registry` | Verbindungsbezogene benannte Handle-Slots in `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` und `close` |
| **`collation_policy_api`** | `policy`, `compare` | `CollationPolicy`-Regeln (`BINARY`/`NOCASE`/`RTRIM`) sowie byteweises `compare` mit ASCII-Case-Folding und Kürzen nachgestellter Leerzeichen |
| **`column_origin`** | `info`, `engine` | Prüfungen abgeleiteter Ausdrücke in `ColumnOriginInfo` sowie `sqlite3_column_{database,table,origin,decltype}`-Zugriffsfunktionen in `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | LE-/BE-Byte- und Codeeinheiten-Zählwerte in `U16ColumnView` sowie `sqlite3_column_text16`/`sqlite3_column_bytes16`-Zugriffsfunktionen in `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | `CommitPhase`-Zustandsautomat sowie Zwei-Phasen-Commit (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), Rollback und Reset in `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) sowie Groß-/Kleinschreibung-unabhängige `SQLITE_*`-Flag-Suche |
| **`create_table_default_cols`** | `implicit`, `infer` | Implizite `rowid`/`_rowid_`/`oid`-Aliasregeln sowie `CREATE TABLE ... AS SELECT`-Spalteninferenz und `_N`-Disambiguierung |
| **`cross_db_ref_api`** | `reference`, `resolver` | Qualifizierungs- und Reservierte-Schema-Prüfungen in `CrossDbTableRef` sowie `main → temp → attached`-Auflösung in `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, Header/Trennzeichen/Quoting) sowie `infer_schema` für `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | `BTREE_*`-Bitmasken-Flags (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) sowie `CursorHint`-Codes (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Null-/Zeigerprüfungen in `FileObjectHandle` sowie schemaweise `sqlite3_database_file_object`-Suche in `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | `main`/`temp`/angehängte Schemametadaten in `DbHandle` sowie `sqlite3_db_{filename,name,readonly,mutex,cacheflush}`-Zugriffsfunktionen |
| **`db_release_memory_api`** | `lookaside`, `engine` | Feste Slab-Allokation/-Freigabe in `Lookaside` sowie `sqlite3_db_release_memory`-Lookaside-+Seiten-Cache-Rückgewinnung in `DbReleaseEngine` |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Seite-1-/NULL-Prüfungen in `DbPageRow` sowie Schreiburteile für Nur-Lese-Modus, Seite-1-`writable_schema` und aktive Transaktionen in `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | `CREATE`-Formprüfungen in `DeclarationText` sowie `sqlite3_declare_vtab`-Annahme-/Ablehnungs-Cache in `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | `CurrentMarker`-Längen (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) sowie Literal- vs. `ADD COLUMN`-Ausdrucksregeln in `DefaultForm` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Anweisungs- vs. Commit-Zeitpunkt in `FkMode` (`IMMEDIATE`/aufschiebbar) sowie ausstehende/behobene Commit-Sicherheit in `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Roundtrip von `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` in `BindDestructorKind` sowie Aufrufzählung in `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) sowie `resolve`-Bezeichner- vs. Legacy-String-Fallback (unter Ablehnung von `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | `KeepList`-Deduplizierung, `recommended_safe_keep` sowie Beibehalten-/Entfernen-Partitionierung über `build_plan` in `DropPlan` |
| **`eqp_node_emitter`** | `node`, `render` | Zyklussichere Tiefen- und Kindabfragen in `EqpNode`/`EqpTree` sowie mit `\|--` eingerücktes `render_line`/`render_all` |
| **`exec_row_callback`** | `row`, `verdict` | Stelligkeits- und Wohlgeformtheitsprüfungen in `ExecCallbackRow` sowie `CallbackVerdict`-Abbildung von Rückgaben ungleich null auf `SQLITE_ABORT` (`4`) |
| **`explain_opcode_dump`** | `row`, `formatter` | Achtspaltige `ExplainOpcodeRow`-Builder (`p1`–`p5`, optionaler Kommentar) sowie pipe-getrenntes Shell-`format_row` |
| **`expr_const_folding`** | `level`, `classify` | Vierstufiger `ConstLevel`-Meet-Verband (`variable`..`compile_const`), Begrenzung deterministischer Funktionen und Zeilen-Schleifen-Hoisting |
| **`expr_decorrelation`** | `position`, `eligibility` | Semi-Join-/Anti-Semi-Join-/Skalarformen in `SubqueryPosition` sowie `classify`-Eignung in `ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | `ExprKey`-Markierung (`column`/`expression`) sowie Klassifizierung einfacher, gemischter und reiner Ausdrucksindizes in `ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | 32-Operatoren-Taxonomie `ExprOp`, 11 SQLite-Präzedenzstufen (`1..11`) sowie `left`/`right`/`non`-Assoziativität |
| **`extended_codes`** | `state`, `engine` | `ExtendedCodeState`-Umschaltung sowie `sqlite3_extended_result_codes`/`project_code`-8-Bit-Primärmaskierung vs. vollständige Code-Durchreichung |

#### VFS-Flags und Einzeldatei-Kataloge `a..c` {#vfs-flags-and-a-c-catalogues}

| Gruppe | Abgedeckte Kataloge | Oberfläche |
| --- | --- | --- |
| **L0-VFS-Flags** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, atomare Schreibgrößenklassen für `SQLITE_IOCAP_*`, `SQLITE_LOCK_*`-Übergänge nach §7.4, 8-Slot-`SQLITE_SHM_*` / 32-KiB-Rundung sowie `SQLITE_SYNC_*`-Bitmasken |
| **Aggregate, Bindung und Bloom-Filter** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | `sqlite3_aggregate_context`-Slots, `xStep`/`xFinal`/`xValue`/`xInverse`-Hooks, monotones `AUTOINCREMENT`, Backup-Handle-Validierung, APIs für Parameteranzahl/-index/-name/Zeiger-Destruktor/Zurücksetzen sowie Bloom-FPR-Heuristiken |
| **B-Baum-Ausgleich, Seek-Operationen und Busy-Backoff** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 B-Baum-Invarianten, Strategieauswahl `balance_quick`/`deeper`/`nonroot`, Seek-Inversionen für `EQ`/`GE`/`LE`/`GT`/`LT`, 12-stufiger Busy-Retry-Zeitplan sowie `carray()`-Vtab-Filter |
| **PRAGMA-Gates und Dimensionierung** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | Big-Endian-`application_id` an Offset 68, Regel für leere Datenbanken bei `auto_vacuum`, Planer-Gate `automatic_index`, `cache_size` in `-2000` KiB / Seiten, ASCII-`LIKE`-Case-Folding, `SQLITE_CORRUPT` bei `cell_size_check` sowie Verfügbarkeit von `compile_options` |
| **SQL-Ausdrücke, Spalten und Konflikte** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | Dreiwertiges `BETWEEN`/`CHECK` (`275`), `CASE`-Formen, `char`/`unicode`/`hex`/`unhex`, Spaltenanzahl-/Decltype-/Herkunfts-/Typ-Koerzierungen, `UNION`/`INTERSECT`/`EXCEPT`, NULL-Überspringen bei `concat_ws` sowie `ON CONFLICT`-Aktionen |

#### Einzeldatei-Kataloge `d..j` {#d-j-single-file-catalogues}

| Gruppe | Abgedeckte Kataloge | Oberfläche |
| --- | --- | --- |
| **Verbindungs-Introspektion, Fehler und Speicherfreigabe** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | `sqlite3_data_count`-Phasen, `cacheflush` geänderter Seiten, Schema-Dateinamen & Nur-Lese-Gründe, verbindungsbezogene Speicherfreigabe, `dbpage`-Schreibwächter, 13 `SQLITE_DBSTATUS_*`-Codes, Fehler-Byte-Offsets & `errstr`-Tabellen sowie Lebensdauern von `sql`/`expanded_sql`/`normalized_sql` |
| **PRAGMA-Gates, Journalmodi und inkrementelles Vacuum** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | `data_version`-Änderungserkennung, `foreign_keys`- / `defer_foreign_keys`-Commit-Steuerung, `freelist_count`-Fragmentierung & Vacuum-Empfehlungen, `incremental_vacuum(N)`-Schrittwächter, sechs `journal_mode`-Profile, Übergangsplanung unter Exklusivsperre sowie `journal_size_limit`-Kürzung |
| **DDL/DML, Fremdschlüssel, Views und Konfliktverben** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | `(N, M)`-Parser für deklarierte Typen mit Sättigung über 19 Stellen, `sqlite3_drop_modules`-Beibehaltensmengen, `DROP VIEW [IF EXISTS]`-Prüfungen, 7-phasige Trigger-/FK-Schreibreihenfolge, `PRAGMA foreign_key_check`-Zeilen sowie `INSERT OR`-Konfliktverben (`1..5`) |
| **Ausdrücke, Planer-Hinweise, Literale und Bezeichner-Hashing** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Datums-/Zeiteinheiten und -modifikatoren, §4.2-Ausdrucksaffinität & `COLLATE`-Vorrang, Materialisierungsstrategien für `IN`-Unterabfragen, REAL-vs.-INTEGER-Literalklassifikation, Groß-/Kleinschreibung-unabhängige `HashTable`, `INDEXED BY`/`NOT INDEXED`-Hinweise sowie Scan-Hinweis-Bitmasken |
| **SQL-Funktionen, JSON-Aggregate, FTS5 und virtuelle Tabellen** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | `printf`/`format`-`%q`/`%Q`-Spezifizierer, 13 FTS5-Hilfs-Callbacks & `offsets()`-Trefferdarstellung, `generate_series`-Standardwerte/-Richtungen, `LIKE`/`GLOB`-Präfixbereichsreduktionen, dreiwertiges `iif()` sowie `'J'`-Subtyp-Akkumulatoren `json_group_array`/`json_group_object` |

#### Einzeldatei-Kataloge `j..r` {#j-r-single-file-catalogues}

| Gruppe | Abgedeckte Kataloge | Oberfläche |
| --- | --- | --- |
| **JSON1, Schlüsselwörter, SQL-Operatoren und NULL-/Numerik-Helfer** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | RFC-7396-JSON-Merge-Patch-Regeln, 8-Spalten-Walker für `json_each`/`json_tree`, 147 SQLite-Schlüsselwörter, `LIKE ESCAPE`-Validierung, `LIMIT`/`OFFSET`-Überlaufwächter, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, NUMERIC-Affinitätskoerzierungen sowie Parsen dezimaler/`0x`/`0b`/wissenschaftlicher Literale |
| **Sortierreihenfolgen, Ordnung, Bytelängen und PRNG-Built-ins** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | ASCII-`NOCASE`-Folding & ICU-Richtlinientrennung, `octet_length()`-Serial-Type-Breiten (einschließlich `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` & Spaltenindexgrenzen, Auto-Seed-/Reseed-Strom für `sqlite3_randomness` sowie `random()`/`randomblob(n)`-Begrenzung |
| **PRAGMA-Gates, Umschalter und Dauerhaftigkeitsrichtlinien** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | `legacy_alter_table`-Umbenennungs-Umschreibungen, Schemaformat `1..4`, `locking_mode` WAL-ohne-SHM & verzögerte Umschaltungen, `analysis_limit`, aufgeschobene `foreign_keys`-Umschaltungen, `optimize`-Bitmasken, `query_only`-`SQLITE_READONLY`-Gates (`8`), `synchronous` `OFF`..`EXTRA` sowie `read_uncommitted`-WAL-Regeln |
| **Speicher, Seitencache, mmap, Backup-Pacing und Write-Back** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Getrennte Klein-/Groß-Lookaside-Pools, `mmap_size`-Seitenrundung & Obergrenzen, `sqlite3_backup_step`-Pacing/ETA, `-2000`-KiB-`cache_size`-Dimensionierung, Zweierpotenz-Prüfungen für `page_count` (`512..65536`) sowie Token-Bucket-Budgets für asynchrones Write-Back |
| **Open-/Prepare-Flags, Mutexe, Fortschritts-Ticks und Nur-Lese-Modi** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 `SQLITE_MUTEX_*`-Klassen, 11 `SQLITE_OPEN_*`-Flags & Konfliktprüfungen, Kommentar-/Leerzeichen-Tail-Walker für Mehrfach-SQL-Anweisungen, `SQLITE_PREPARE_*`-Pinning-Flags, `sqlite3_progress_handler`-Ticks (`SQLITE_INTERRUPT = 9`), 7 erweiterte `SQLITE_READONLY_*`-Codes sowie Nur-Lese-`-shm`-Fallback-Auflösung |

#### Einzeldatei-Kataloge `r..z` {#r-z-single-file-catalogues}

| Gruppe | Abgedeckte Kataloge | Oberfläche |
| --- | --- | --- |
| **Trigger, PRAGMAs, Dauerhaftigkeit und Temp-/WAL-Einstellungen** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Tiefen-Gates für rekursive Trigger & `SQLITE_TOOBIG` (`18`), `u32`-Schema-Cookie-Invalidierung, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), `synchronous`-WAL-/Rollback-Risiken, `temp_store`-Auflösung, `user_version`-Migrationen an Offset 60, `VACUUM`-Kürzungspläne sowie 1000-Frame-`wal_autocheckpoint` |
| **Statement-Lebenszyklus, Scanstatus, Telemetrie und Transaktionszustand** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 `SQLITE_SCANSTAT_*`- & 9 `SQLITE_STMTSTATUS_*`-Opcodes, `stmt_busy`-/`expired`-/`isexplain`-/`readonly`-Prüfungen, POSIX-/Windows-Errno-Klassen, 64-Bit-Änderungszähler mit 32-Bit-Sättigung, `SQLITE_TRACE_*`-Masken, schemaübergreifende `txn_state`-Hochstufungen sowie `update_hook`-Geltungsbereiche |
| **Planer, Statistiken, Unterabfragen, Sorter und VDBE-Unterprogramme** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | `RETURNING`-Vorher-/Nachher-Bilder, Rückwärts-Scans für `ASC`/`DESC`, K-Wege-Sorter-Spill- & Merge-Durchläufe, `sqlite_stat1`-/`sqlite_stat4`-Zeilen & -Blobs, Coroutine-Yield-/Resume-Balance, Flattening-/Materialisierungs-/Coroutine-Strategien, `DELETE`-Kürzungsblocker, `UNION ALL`-Flattening sowie VDBE-Unterprogramm-Stacks |
| **Werte, Kodierung, Builder, SQL-Funktionen und URI-Parameter** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | `regexp(pat, subj)`-Hook, `'J'`-/`'B'`-Subtypen & `SUBTYPE_NOCHANGE`, Record-Serial-Types `0..13+`, `sqlite3_str`-UTF-8-/`TOOBIG`-Builder, `string_agg`, striktes `Int64`- & URI-Parameter-Parsing, `unixepoch()`, RFC-3629-UTF-8-Validierung, `frombind`-Audit-Tags sowie typisiertes `value_pointer`-Matching |
| **C-API-Konfiguration, Autorisierung, Snapshots, VFS-Uhr/PRNG und Zeroblobs** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 Authorizer-Aktionscodes, veraltete Shared-Cache- & Soft-Heap-Wrapper, WAL-Snapshot-Salt-Vergleiche, 20 `SQLITE_DBCONFIG_*`-Umschalter (`1000..1019`), `3045002`-Versionsformatierung, VFS-`xCurrentTimeInt64`/`xRandomness`/`xSleep` sowie `zeroblob`-Materialisierungsbereiche |
| **Virtual-Table-Protokolle, File-Control-Opcodes und SHM-Barrieren** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 `SQLITE_INDEX_CONSTRAINT_*`-Ops, `DISTINCT`-Modi `0..3`, Streaming-`vtab_in_first`/`_next`, `vtab_nochange`-Überspring-Entscheidungen, `xFindFunction`-Überladungen, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, `xUpdate`-Klassifizierung, 40 `SQLITE_FCNTL_*`-Opcodes sowie `MoSeqCst`-`xShmBarrier`-Fencing |

## Observability {#observability}

`core.database.sqlite.native.observability` stellt eigenständige Telemetrie-Primitive in vier Modulen bereit: `metric` (`MetricObsCounter`, `MetricObsGauge` und `MetricObsHistogram` mit Latenz-Buckets, kumulativen Zählwerten und Quantilschätzungen), `registry` (`MetricRegistry` und `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` und `SqliteOtlpExporter` über `otlp_export`) sowie `span` (`TraceCtx`, `TracingSpan` und `BufferingSink`). Die automatische Emission von `core.tracing`-Spans und `core.metrics`-Zählern über L0–L7 hinweg ist derzeit noch nicht in die Ausführungspfade der Engine eingebunden.

## Katalog-Inventar {#catalogue-inventory}

Zusätzlich zu den acht Ausführungsschichten enthält loom eine breite Reihe von
*Katalog*-Modulen — reine Daten- und Prädikatsdefinitionen der Oberfläche
von SQLite. Jeder Katalog kodiert ein bekanntes Feature (ein Pragma, einen
C-API-Einstiegspunkt, eine eingebaute SQL-Funktion oder eine Opcode-Familie)
als typisierte Summentypen, Klassifikatoren und reine Hilfsfunktionen, sodass
die Planer-, VDBE- und API-Schichten direkt darauf verweisen können und
Konformitätssuites konkrete Codes und Standardwerte festnageln können.

Die Kataloge sind nach Themen geordnet:

| Thema | Repräsentative Module |
|-------|-----------------------|
| **C-API-Oberfläche** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMAs** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **SQL-Operatoren und eingebaute Funktionen** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Schnittstellen virtueller Tabellen** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Planer- und VDBE-Bausteine** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Pager-, WAL- und B-Baum-Interna** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Sitzung, Changeset und RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **JSON1-, FTS5- und R-Tree-Erweiterungen** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Kodierung, Werte und Sortierreihenfolgen** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **DDL- und DML-Oberfläche** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Diagnose und Introspektion** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Weitere API- und Laufzeitkataloge** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

Der SQLite-String-Builder zählt Bytes. Würde ein Anhängen sein Limit
überschreiten, behält der Builder den bisherigen Inhalt und meldet
`SQLITE_TOOBIG`. Weitere Anhängevorgänge bewahren diesen Fehler bis zu einem
`reset`. Dies gilt sowohl für das Anhängen von Text als auch für wiederholte
einzelne Bytes.

Verwenden Sie `finish_bytes`, um den Besitz der Byteliste zu übernehmen,
einschließlich eingebetteter NULs oder ungültigem UTF-8. Verwenden Sie `finish`,
um ein Textergebnis zu lesen. Es validiert die angesammelten Bytes und liefert
bei ungültigem UTF-8 `FErr(SQLITE_MISMATCH)`.

## Schichtweises Datei-Inventar {#layer-by-layer-file-inventory}

| Schicht | Schwerpunkte |
|-------|-----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-Baum**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Sitzung**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Namenskonventionen {#naming-conventions}

Katalogautoren folgen einer kleinen, aber strengen Namensdisziplin, die den
Importgraphen sauber hält und versehentliches Überschatten von Stdlib-Typen
verhindert:

1. **Reservierte Namen — niemals als Katalogtyp wiederverwenden.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator` sowie die
   Varianten-Konstruktoren `Ok`, `Err`, `Some`, `None`. Ein `public type Result is
   | RNull | RText` innerhalb eines Katalogs überschattet stillschweigend
   `core.Result<T, E>` für jedes Geschwistermodul, das beide importiert, und die
   nachgelagerte Fehlermeldung lautet „Unknown variant constructor 'Ok'.
   Available variants: [RNull, RText]“ — leicht zu übersehen. Verwenden Sie einen
   projektpräfigierten Namen wie `JournalSizeResult`, `OctetLengthResult`,
   `CacheflushResult`.
2. **Modulnamen — Singular, snake_case, ≤ 24 Zeichen.** Bevorzugen Sie
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`), wenn das Modul eine C-API-Oberfläche
   abbildet, oder `<feature>_<piece>` (`json_group_array_fn`,
   `wal_frame_layout`), wenn es ein Feature abbildet.
3. **Varianten — domänenpräfigiert.** Ein `Mode`-Enum, das neben einem anderen
   `Mode` aus einem Geschwistermodul existieren kann, erhält präfigierte
   Varianten: `LmNormal` / `LmExclusive` für `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` für `journal_mode_pragma_api.JournalMode`.
4. **Untermodulname `mod_`**, wenn der natürliche Name (`mod`, `module`, `iter`,
   `next`) mit einem Verum-Schlüsselwort oder einem Stdlib-Protokoll kollidiert
   — siehe `concat_ws_fn.fn_`, `format_fn.spec_`.

Ein Guardrail durchläuft bei jedem CI-Lauf den Katalogbaum und schlägt fehl,
sobald ein reservierter Name neu definiert wird.

## Build & Abdeckung {#build-coverage}

| Oberfläche | Abdeckung |
|---------|----------|
| Kataloge / typisierte Oberfläche | Typisierte Katalogmodule über alle 8 Engine-Schichten hinweg abgedeckt durch `@test: typecheck-pass`-Prüfungen |
| Laufzeit-Konformitätstests | Laufzeit-Smoke-Prüfungen für `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr` sowie `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Differenzialkorpus vs. C-SQLite | Implementierungsübergreifende SQL-Fixtures (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) im Vergleich gegen Referenz-C-SQLite |
| Performance-Benchmarks | Makro-Datenbankabfrage-Benchmarksuite |
| Verifikation | `@verify` entlädt B-Baum-Balance- und WAL-Header-Invarianten |

## Build-Hygiene {#build-hygiene}

Zwei CI-Guardrails erzwingen die tragendsten Invarianten:

1. **Namenshygiene.** Ein CI-Guardrail durchläuft
   `core/database/sqlite/native/` und schlägt fehl, wenn irgendein Katalog
   `public type X is …` für einen Namen aus
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}` definiert — diese leben alle in der Standardbibliothek und
   überschatten bei Neudefinition stillschweigend.

2. **Determinismus der VBC-Codegenerierung.** Ein CI-Guardrail startet zwei
   Kindprozesse von `vtest` auf einem festen Fixture und prüft auf
   byte-identische Signaturen aus (Exit-Code, stderr). Das
   Zwei-Prozess-Design ist beabsichtigt — jedes Kind erhält einen frischen
   Hash-Tabellen-Seed, sodass jede neu eingeführte unsortierte Iteration in der
   Codegen-Pipeline den Test auslöst.

## Bekannte Einschränkungen {#known-limitations}

* **Mehrseitiger Pager-Roundtrip** — `memdb_pager_roundtrip.vr` ist als
  `@test: typecheck-pass` statt `run-*` deklariert: Der mehrseitige Roundtrip
  wird in der protokollierten Kontrolle nicht fertig. Die Typprüfung dauerte
  unter einer Sekunde, aber die Ausführung lieferte innerhalb von drei Minuten
  keine Ausgabe, einschließlich des ersten `print` in `main`. Die Ursache
  bleibt unidentifiziert; dies belegt keinen Engpass beim Pager oder beim
  Wachstum von Collections.

  Eine separate Kontrolle mit 512.000-maligem `List<Byte>.push` endete in
  einstelligen Sekunden. Reproduzieren Sie den Vergleich mit:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Dies sind protokollierte Kontrollen, keine Leistungsgarantie. Die einseitige
  Kontrolle `page_roundtrip.vr` lief durch; sie belegt keine mehrseitige
  Abdeckung.

* **`PosixVfs`** — re-exportiert `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` auf Basis von `core.sys.common` und Plattform-Syscall-/`libSystem`-Bindings (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` hält pfadmarkierte Regionen im prozesslokalen Speicher; dateigestütztes Betriebssystem-`mmap`-Sharing des WAL-Index über unabhängige Prozesse hinweg ist nicht verfügbar.

* **Dateiformat-Parität mit C-SQLite** — ein Diagnoserahmen öffnet
  SQLite-3.x-Dateien über den VFS-Pfad, während die vollständige
  Ende-zu-Ende-Kompatibilität von `parse_header → schema_walker → SELECT` für
  beliebige externe SQLite-Dateien teilweise gegeben ist.

* **VBC-Interpreter `&[T]`-Parameterkonversion** — bevorzugen Sie beim Schreiben
  systemnaher Syscall-Brücken unter Stufe 0 `&Byte` plus explizite
  Längenzeiger gegenüber tief verschachtelten `&[Byte]`-Slice-Konversionen,
  falls Rekursionsgrenzen auftreten.

* **Stdlib-modulübergreifende `impl`-Block-Methoden.** `compile_module_items_lenient`
  der VBC-Codegenerierung kann stillschweigend `impl`-Block-Methoden
  verwerfen, deren Rümpfe modulübergreifende Funktionen referenzieren, die am
  Aufrufort nicht im Gültigkeitsbereich liegen. Verworfene Methoden zeigen sich
  zur Modulladezeit als Warnungen der Form

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Workaround: Fügen Sie das fehlende Modul der `mount`-Liste des Aufrufenden
  hinzu (z. B. `mount core.database.sqlite.native.l5_sql.{parse_one}`
  neben `mount core.database.sqlite.native.l7_api.*`).

## Siehe auch {#see-also}

- [Loom — Deep-Dive zur SQLite-Engine](./database-sqlite-architecture) —
  schichtweise Aufschlüsselung des achtstufigen Stacks von L0 (VFS) bis L7
  (öffentliche API), die konkreten Verträge jeder Aufwärtsgrenze und die
  Katalogoberfläche, die neben der Engine steht.
- [`core.database.postgres`](./database-postgres) — reiner Verum-PostgreSQL-v3-Treiber:
  SCRAM-SHA-256, erweitertes Protokoll, affines `PgTransaction`, Abfrageabbruch,
  LISTEN/NOTIFY, COPY-Streaming.
- [`core.database.mysql`](./database-mysql) — reiner Verum-MySQL-8.0-Treiber für
  das Binärprotokoll: `caching_sha2_password`, vorbereitete Statements über
  COM_STMT_PREPARE, affines `MysqlTransaction`.
- [`stdlib/encoding`](/de/docs/stdlib/encoding) — wo der Varint-Codec lebt.
- [`stdlib/runtime`](/de/docs/stdlib/runtime) — Supervisor-Baum-Primitive,
  die der Pager-Aktor verwendet.
- [`stdlib/mem`](/de/docs/stdlib/mem) — CBGR-Arena, die den Seitencache trägt.
