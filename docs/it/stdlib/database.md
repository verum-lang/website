---
sidebar_position: 41
title: "core.database — Framework di database Spindle e SQLite nativo (\"loom\")"
description: "Spindle — Il framework di database multi-backend unificato di Verum (SQLite, PostgreSQL, MySQL) con protocolli indipendenti dal fornitore, transazioni affini, pooling e il motore SQLite embedded in puro Verum (\"loom\")."
status: partial
status_detail: "Anello 5 (domain). Le suite comuni arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff e types, oltre a sqlite/{error, pool, typed_database}, alle suite degli strati nativi L0–L7 di SQLite (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) e dei sottosistemi (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api), e alle suite wire, di autenticazione, codec, pool, typed_database, row, notify, sessione, connessione/copy/typed-database asincroni e replica logica di MySQL/PostgreSQL, dispongono di copertura sotto interprete in core-tests/database; i percorsi di rete live multi-backend e la parità AOT nativa restano parziali."
locale: "it"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/it/docs/stdlib/database"
---

# `core.database` — Framework di database Spindle {#core-database-spindle-database-framework}

**Anello 5 (`domain`) — Framework di database multi-backend unificato e motore SQLite embedded**

`core.database` è **Spindle**, il framework di database multi-backend unificato di
Verum. Organizza sotto un unico namespace protocolli indipendenti dal fornitore
e tre backend di database in puro Verum:

| Modulo | Ruolo | Guida dedicata |
|---|---|---|
| `core.database.common` | Protocolli indipendenti dal fornitore (`Adapter`, `Connection`, `Transaction` affine, `Pool` con `type Mode` associato, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — da montare dai sottomoduli `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Trattato di seguito |
| `core.database.sqlite` | Motore SQLite 3.x embedded in puro Verum (nome in codice **loom**, sotto `core.database.sqlite.native`) | [Loom — Approfondimento sul motore SQLite](./database-sqlite-architecture) |
| `core.database.postgres` | Driver wire PostgreSQL v3 in puro Verum (senza `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Driver a protocollo binario MySQL 8 in puro Verum (senza `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

Questa pagina documenta sia le astrazioni cross-backend di **Spindle**
(pool di connessioni, handle di capability, ripetizioni, migrazioni e parità
tra fornitori) sia l'API del motore embedded **loom** (`core.database.sqlite.native`).

## Scegliere un backend {#choosing-a-backend}

| Backend | Percorso di mount | Modello di distribuzione | Tipo di errore |
|---|---|---|---|
| **SQLite ("loom")** | `core.database.sqlite` | Motore embedded in-process in puro Verum (zero C / `libsqlite3`) | `SqliteApiDbError` (mappato su `DbError` al confine Spindle) |
| **PostgreSQL** | `core.database.postgres` | Protocollo wire PostgreSQL v3 in rete (`PgAdapter` / `PgPool`, zero `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Protocollo binario MySQL 8 in rete (zero `libmysqlclient`) | `DbError` |
| **Codice indipendente dal backend** | `core.database.common.*` | Generico sui protocolli `Adapter` / `Connection` / `Pool` | `DbError` |

## Avvio rapido {#quick-start}

Apri un database SQLite embedded in-memory ("loom") con permessi DDL, crea una tabella, inserisci una riga e rileggila tramite query:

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

## Motore SQLite embedded ("loom") {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — nome in codice **loom** — è la reimplementazione
in puro Verum di SQLite 3.x all'interno di Spindle. Non distribuisce codice C;
ogni livello, dal filesystem virtuale all'interprete VDBE, è scritto in Verum
e utilizza l'allocatore ad arena, il runtime asincrono e l'albero di supervisione
della stdlib per l'orchestrazione.

loom esiste perché l'implementazione C di SQLite presuppone un ambiente
monoprocesso in stile POSIX: integrarlo all'interno del runtime di Verum offre:

- **Concorrenza strutturata.** Il pager è un attore supervisionato dall'albero
  di supervisione della stdlib; i task di checkpointer, WAL writer e cursore
  operano sotto lo stesso meccanismo di durata di qualsiasi altro sottosistema Verum.
- **Cache delle pagine basata su arena.** Le pagine risiedono in un'arena CBGR
  (riferimenti generazionali basati su capability) con tag d'epoca generazionali,
  così un cursore vagante oltre il riavvio di un pager fallisce in sicurezza
  anziché restituire byte obsoleti.
- **Invarianti verificati automaticamente.** Il bilanciamento dei B-tree, i
  checksum degli header WAL e la coerenza degli slot di pagina riportano contratti
  `@verify` che il livello SMT verifica al momento della compilazione.
- **Testabilità.** Un `MockVfs` con iniezione di guasti poggia sullo stesso
  `VfsProtocol` del `PosixVfs` di produzione, rendendo i test di simulazione
  deterministica (DST) rispetto a SQLite reale una modalità di test di prima classe.

## Architettura {#architecture}

La codebase è stratificata dall'alto verso il basso in otto strati (L0 — VFS
fino a L7 — API pubblica) con una sola regola: ciascun livello dipende soltanto
dai livelli sottostanti. L'approfondimento in
[`Loom — Approfondimento sul motore SQLite`](./database-sqlite-architecture)
esamina i livelli singolarmente; il diagramma seguente offre una visione d'insieme.

```mermaid
flowchart TD
    L7[API L7: Database, PreparedStatement, DbError]
    L6[Sessione L6: SqliteNativeConnection, SchemaCache, TxMode]
    L5[SQL L5: lexer, parser, resolver, planner, codegen]
    L4[VDBE L4: VM bytecode SSA a registri]
    L3[B-tree L3: cursori, layout pagina, bilanciamento]
    L2[Record L2: varint, affinità di tipo, collation]
    L1[Pager L1: attore, cache pagine, WAL + journal di rollback]
    L0[VFS L0: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Assi ortogonali:

| Asse | Ambito |
|------|--------|
| **S** — Supervisione | Albero di supervisione su pager + checkpointer; propagazione dei guasti tramite `core.runtime.supervisor` |
| **O** — Osservabilità | Span di `core.tracing` attorno a ogni livello; contatori / istogrammi di `core.metrics` |
| **V** — Verifica | Tipi di raffinamento `@verify` + invarianti B-tree / WAL verificati tramite SMT |
| **T** — Testing | Test di simulazione deterministica (DST), fuzzing e verifiche differenziali contro C-SQLite |

## Riutilizzo della stdlib {#stdlib-reuse}

loom non è esplicitamente un silo isolato. Utilizza:

| Primitiva della stdlib | Dove |
|------------------------|------|
| `core.encoding.varint` | Codifica varint di SQLite (header dei record, rowid) |
| `core.collections.list`, `core.collections.map` | Buffer di pagina di proprietà, archiviazione delle righe e ricerca per numero di pagina nella cache del pager |
| `core.sys.common` + `core.sys.{linux, darwin, windows}` di piattaforma | I/O su file di piattaforma, lock consultivi e `fsync` / `fdatasync` all'interno di `l0_vfs` |
| `core.database.sqlite.native.observability` | `MetricRegistry` integrato ed esportatore JSON-lines |

## Apertura di un database {#opening-a-database}

`Database.from_connection(connection)` assume la proprietà di una `SqliteNativeConnection` aperta, preservandone la modalità di accesso ed eventuali transazioni attive.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Tre livelli di capability — sola lettura / lettura-scrittura / admin (DDL).
    // Le istruzioni DDL (`CREATE TABLE`) richiedono `open_admin()` (`ConnectionMode.CmAdmin`).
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

### Livelli di capability {#capability-levels}

| Modalità | Può eseguire SELECT | Può eseguire INSERT / UPDATE / DELETE | Può eseguire CREATE / DROP / ALTER |
|----------|---------------------|---------------------------------------|------------------------------------|
| `ConnectionMode.CmRead` | Sì | — | — |
| `ConnectionMode.CmWrite` | Sì | Sì | — |
| `ConnectionMode.CmAdmin` | Sì | Sì | Sì |

Il tentativo di eseguire un'operazione DDL (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)
senza `CmAdmin` fallisce prima dell'esecuzione VDBE con
`SqliteApiDbError.DbAuthDenied`; i tentativi di scrittura su connessioni `CmRead`
vengono rifiutati al writeback (`publish_rows`) con `SqliteApiDbError.DbReadonly`
prima che qualsiasi mutazione di riga venga confermata.

## L7 — API pubblica {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Handle di transazione affine — vedi la sezione Transazione più sotto.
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

    public fn close(self);                                        // consumo affine
}
```

### `Transaction` affine {#affine-transaction}

`SqliteTransaction` è dichiarata `affine`: consente **al più un utilizzo
che consuma il valore**. La dichiarazione non impone il consumo prima
dell'uscita dall'ambito. `linear` o `@must_consume` esprimono l'obbligo locale
più restrittivo di consumo; questi handle di transazione non hanno né l'uno né
l'altro. Vedi [linearità](/it/docs/language/linearity).

I chiamanti devono concludere esplicitamente una transazione aperta manualmente
con `commit_tx` o `rollback_tx` e gestire l'errore restituito. Si tratta di un
requisito d'uso dell'API, non di una garanzia dedotta da `affine`. Un ritorno
anticipato, un panic o una cancellazione possono aggirare la chiamata terminale.
Il rollback automatico e il rilascio delle risorse su tali percorsi non sono
stabiliti per entrambi i backend di esecuzione. Inoltre, consumare un token non
dimostra che l'operazione sul database abbia avuto successo: una chiamata
terminale può restituire un errore dopo aver assunto la proprietà.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // snapshot della profondità tx per controllo di integrità
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Difesa in profondità: `commit_tx` controlla la profondità della transazione della
connessione (guidata da ogni equivalente lato server di `ReadyForQuery`) e
rifiuta di procedere se un savepoint è rimasto sospeso — facendo emergere
`DbMisuse(...)` anziché corrompere lo stato della transazione.

### Transazioni con ambito {#scoped-transactions}

`Database.with_transaction(work)` assume la proprietà di una connessione aperta e la restituisce insieme al risultato. Avvia una transazione deferred. `with_transaction_immediate(work)` avvia una transazione immediate. Se una transazione è già aperta, il chiamante riceve la stessa connessione e un errore `DbMisuse`. La transazione aperta in precedenza rimane attiva.

Implementare `SqliteTransactionWork`, dichiarare il suo tipo associato `Output` e implementare `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. Il risultato può trasportare dati di proprietà oppure un riferimento fornito dal chiamante che sopravvive alla transazione.

Durante `run`, `session.execute(&sql)` esegue SQL sulla connessione originale. `session.query_all(&sql)` legge righe di proprietà e `session.inspect(observer)` presta il database a un osservatore sincrono che restituisce `Result<(), SqliteApiDbError>`. L'operazione racchiudente detiene il controllo della transazione. Emettere `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` o `RELEASE` tramite `session.execute` restituisce `DbMisuse`.

Una sessione di transazione si chiude prima che la connessione venga restituita. Una sessione trattenuta restituisce `DbMisuse` a un uso successivo. Un risultato `Ok` esegue il commit delle righe modificate. Un errore di commit viene restituito al chiamante. Un risultato `Err` esegue il rollback delle modifiche alle righe e preserva l'errore dell'operazione. Le modifiche allo schema come `CREATE TABLE` sopravvivono a un rollback nel catalogo in memoria della connessione nativa.

Questa callback crea una tabella e registra un pagamento. Il chiamante usa la connessione restituita per leggere l'importo confermato di `41`.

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

### Backup online {#online-backup}

`backup_to_path_in_one_go` copia le pagine SQLite confermate, chiude la
destinazione e riapre il file completato. Restituisce un `Database` aperto oppure
un errore derivante dalla copia, finalizzazione, chiusura o riapertura.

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

Per una copia delimitata, `backup_init_to_path(&source, path)` apre la destinazione.
`backup_init_into(&source, destination)` accetta un database scrivibile esistente.
La `BackupSession` affine restituita possiede tale destinazione. Passare la stessa
connessione sorgente a ogni `backup_step`. Usare `from_n_pages(n)` per richiedere un batch.
Zero non richiede alcun lavoro e un valore negativo richiede tutte le pagine rimanenti.
`session.page_count()` e `session.remaining()` segnalano l'avanzamento in pagine.

Un passo finale riuscito scrive le pagine preparate, ridimensiona la destinazione
all'estensione della sorgente, ne verifica la dimensione fisica e applica la politica
di sincronizzazione configurata della destinazione. Restituisce `BoDone` dopo tali
operazioni. Un errore di I/O restituisce `BoFailed`. Sia `backup_finish` sia
`backup_abandon` trasferiscono la destinazione di proprietà al chiamante. Una sessione
interrotta può contenere pagine parziali. Il suo file rimane bloccato in modo esclusivo
finché la destinazione restituita non viene chiusa. `Database.close()` svuota le pagine
in sospeso e rilascia l'handle sottostante. Restituisce unit. Un errore di I/O durante
la finalizzazione può lasciare la destinazione scritta solo parzialmente.

Gli helper di apertura file utilizzano pagine da 4096 byte. La sorgente deve
utilizzare il rollback journaling e la dimensione di pagina del suo header deve
corrispondere al pager. Usare lo stesso pathname impiegato da SQLite per ciascun
database e per i relativi journal. Un batch mantiene un lock SQLite condiviso sulla
sorgente. Tra un batch e l'altro, una variazione del conteggio delle pagine o del
contatore di modifiche nell'header SQLite riavvia la copia, incluso un commit che
mantiene inalterata la dimensione del file. La destinazione mantiene un lock SQLite
esclusivo dall'inizializzazione fino alla sincronizzazione finale. Un lock in
conflitto, una transazione sorgente attiva o un pager sporco restituiscono `DbBusy`
all'inizializzazione.

L'operazione rifiuta una sorgente o una destinazione con un file `-journal` o `-wal`
adiacente, inclusi i journal conservati dopo un crash. Completare il ripristino con
SQLite prima di copiare. Una sorgente WAL e modifiche SQL mantenute nel catalogo in
memoria o nello store delle righe della connessione restituiscono anch'esse
`DbUnsupported`. Una copia in cui sorgente e destinazione coincidono nello stesso file
restituisce `DbMisuse`.

### Hook a livello di connessione {#connection-level-hooks}

Otto superfici di osservazione (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) si innestano
tramite funzioni libere in `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`, `set_authorizer`,
`set_busy_handler`, `set_progress_handler`, `set_trace_hook`). Vince l'ultimo sottoscrittore.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` viene eseguito *prima* che la connessione finalizzi il COMMIT;
`CdAbort(msg)` lo trasforma in un ROLLBACK forzato. L'update-hook viene
attivato dagli opcode Insert / Update / Delete della VDBE L4 — il log delle
mutazioni viene acquisito per ciascuna esecuzione del programma e riprodotto
dal bridge di writeback L6 in modo che i sottoscrittori ricevano tuple
(op, schema, table, rowid) per ogni mutazione di riga confermata.

### Superficie PRAGMA tipizzata {#typed-pragma-surface}

`db.execute("PRAGMA cache_size = 1000")` grezzo funziona ma perde la
sicurezza dei tipi — nomi con errori di battitura (`cach_size`) non producono
effetti silenziosamente in SQLite C. La superficie tipizzata usa l'enum `PragmaKind`
così gli errori ortografici diventano *errori di compilazione*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

La superficie generica (`pragma_get` / `pragma_set`) restituisce / accetta
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
per i chiamanti che devono gestire il valore in modo astratto (driver CLI,
REPL, replay dei log di audit).

`pragmas.dispatch.execute` accetta anche un `PragmaConfig` in memoria.
Risolve i nomi senza distinzione tra maiuscole e minuscole e accetta sia un
registro assegnato sia un argomento tra parentesi. La lettura di `pragma_list`
restituisce i nomi nello stesso catalogo utilizzato per la ricerca. Valori non
validi restituiscono `PrError` e preservano l'impostazione precedente. Ad esempio,
`page_size` accetta potenze di due da 512 a 65536. Le operazioni che richiedono
dati di pagina o di schema, inclusa `integrity_check`, restituiscono `PrError`
in questo punto di ingresso.

### I/O BLOB incrementale {#incremental-blob-i-o}

Apre un handle su una cella BLOB o TEXT in una tabella rowid. Le letture copiano l'intervallo di byte richiesto. Le scritture preservano il tipo di memorizzazione e la lunghezza originale in byte. Una scrittura TEXT che produrrebbe UTF-8 non valido restituisce `DbDataTypeMismatch` e lascia la cella intatta.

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

`blob_bytes` restituisce la dimensione registrata all'apertura. Un'operazione vuota verifica l'handle, l'offset e il permesso di scrittura. Una `blob_reopen` fallita invalida l'handle. Lo store nativo delle righe identifica le righe per posizione, quindi chiudere gli handle prima di eliminare o riordinare righe nella tabella.

### Caching degli ID di istruzioni compilate {#caching-compiled-statement-ids}

Il modulo `core.database.sqlite.native.stmt_cache.cache` fornisce
`StatementCache<P>` per i chiamanti che assegnano ID interi alle istruzioni
compilate. Se ne crea uno con `cache_new(capacity, lru())`, `lfu()` o `fifo()`
dal modulo fratello `policy`. La cache possiede la politica fornita. Per
scegliere una politica a runtime, passare `borrow_policy(policy)` con una
`&dyn EvictionPolicy` attiva.

`insert` e `lookup` accettano testo SQL e un timestamp monotonico in nanosecondi.
Un hit aggiorna il timestamp e il conteggio dei riutilizzi della voce. L'inserimento
di una chiave equivalente sostituisce il relativo ID di programma e registra un
riutilizzo. LRU rimuove il timestamp più vecchio. LFU rimuove la voce meno usata
e risolve i pareggi in base al timestamp. FIFO seleziona in base all'ordine di
inserimento. Una politica personalizzata può ispezionare `evictable()`, `use_count()`
e `last_used_ns()` su ciascun candidato. Una cache piena restituisce `CeNoSpace`
se la politica rifiuta di espellere oppure seleziona una voce bloccata o fuori intervallo.

`pin` protegge una voce attraverso le espulsioni e `clear_unpinned()`.
`stats_snapshot()` riporta hit, miss, espulsioni, conteggio delle voci bloccate e capacità.
`CacheKey.positional_parameter_count()` e `named_parameter_count()`
riportano le occorrenze di segnaposto anonimi e i parametri nominali distinti.

### Lettura delle posting list FTS5 {#reading-fts5-postings}

Il modulo `core.database.sqlite.native.fts5.index` accetta occorrenze
tramite `InvertedIndex.add_posting(term, posting(rowid, column, position))`.
`flush()` sposta il dizionario dei termini corrente in un segmento L0. Una
successiva `lookup(&term)` fonde le occorrenze corrispondenti da ogni segmento
e dal buffer attivo in ordine crescente di row ID, colonna e posizione del token.
`PostingList.get(index)` restituisce un'occorrenza opzionale con queste tre
coordinate. `term_frequency()` conta le occorrenze e `unique_rowids()`
conta i row ID con segno distinti.

I moduli fratelli completano la pipeline FTS5 in memoria: `fts5.tokenizer`
fornisce i tokenizzatori `simple`, `unicode61`, `porter` e `trigram`;
`fts5.query.{ast, parser, executor, ranker}` analizza query booleane
(`AND`/`OR`/`NOT`), con frase tra virgolette e `NEAR`, le esegue su un
`InvertedIndex` e classifica le righe corrispondenti con BM25
(`bm25_default()` usa `k1 = 1.2`, `b = 0.75`); `fts5.merger` calcola le
decisioni di compattazione LSM attraverso i livelli `L0`–`L3`; e
`fts5.helpers` fornisce la formattazione testuale `highlight` e `snippet`.

### Façade dell'adapter Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` adatta gli handle espliciti di transazione, il backup online (`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`), gli hook e i PRAGMA a `core.database.common.error.DbError`. Usare `begin_tx`, `commit_tx` e `rollback_tx` sull'adapter e usare direttamente `core.database.sqlite.native.l7_api.Database` per il lavoro transazionale con ambito e per le operazioni BLOB incrementali (`blob_*`).

### Pool di connessioni e rilascio {#connection-pools-and-release}

`SqlitePool`, `PgPool` e `MysqlPool` possiedono le rispettive configurazioni di adapter.
`launch` convalida i limiti e apre il numero minimo configurato di connessioni.
Un minimo pari a zero posticipa il primo tentativo di connessione fino ad `acquire`.
Quando un adapter restituisce un errore di apertura, il pool lo inoltra al
chiamante. Un `ConnectionPool<C>` personalizzato accetta una factory sincrona.

Un `acquire` riuscito
restituisce un `PooledConnection<C>` affine con un nuovo ID di checkout. La sua
connessione e la sua arena viaggiano insieme. Restituire un checkout integro rende
la stessa connessione disponibile per il riutilizzo, incluse le modifiche apportate
tramite `conn_mut()`.

Entrambi i metodi di rilascio consumano il checkout. Scegliere la relativa
disposizione su ciascun percorso di ritorno, inclusi gli errori.

| Chiamata | Comportamento dopo aver acquisito il lock del pool | Limiti |
|---|---|---|
| `release_healthy()` | Reimposta l'arena della connessione, rimette in coda connessione e arena, decrementa il conteggio dei checkout, quindi notifica un waiter. | Il chiamante fornisce il verdetto di integrità; questa chiamata non esegue un controllo di integrità. |
| `release_discard(reason)` | Distrugge l'arena, abbandona il valore della connessione, decrementa il conteggio dei checkout, quindi notifica un waiter. | Non esiste una chiamata esplicita di chiusura del fornitore; scartare il valore non dimostra che le sue risorse sottostanti siano state chiuse. |

Entrambi i metodi restituiscono `()`. Un lock avvelenato impedisce l'aggiornamento
della coda e dei contatori. L'uscita dall'ambito, un panic o una cancellazione
possono lasciare un checkout in sospeso. Interrompere le nuove acquisizioni prima di
chiamare `drain`. Attende i checkout in sospeso fino alla scadenza e distrugge le
arene delle connessioni inattive. La pulizia della connessione del fornitore dipende
dal tipo di connessione.

`pool.stats()` restituisce un `PoolStatsSnapshot`. Il suo campo `idle` conta le
connessioni parcheggiate. `in_use` conta le connessioni in checkout e le prenotazioni
la cui factory sta ancora aprendo una connessione. `total` è la loro somma.
`total_acquired` conta i checkout riusciti, `total_timeouts` conta i timeout di
acquisizione e `total_errors` conta le chiamate fallite alla factory. Ogni rilascio
integro incrementa `total_arena_resets`. Un lock avvelenato del pool produce uno
snapshot con tutti e sette i campi impostati a zero. [Pool di connessioni](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` è una rappresentazione di protocollo affine
separata. Fornisce un costruttore e degli accessor, ma nessuna implementazione di
`release`, `with_connection` o `Drop`. Non è l'handle concreto restituito da questi
pool sincroni.

I pool asincroni PostgreSQL e MySQL usano guardie affini diverse:
`AsyncPgPoolGuard` e `AsyncMysqlPoolGuard`. La loro `release().await` esplicita
tenta un invio su canale; i loro corpi `Drop` dichiarati tentano un `try_send` non
bloccante. Entrambi scartano il risultato dell'invio e nessuno dei due accetta un
verdetto di integrità o scarto. Queste implementazioni non stabiliscono un ritorno
riuscito né una tempistica corretta del distruttore tra esecuzione nell'interprete
e nativa, in particolare in caso di panic o cancellazione. Vedi i percorsi di
rilascio in `core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` e
`core/database/mysql/async_pool.vr` per il comportamento a livello di codice sorgente.

### Osservazione dei trasferimenti COPY {#observing-copy-transfers}

I writer di trasferimento massivo PostgreSQL COPY e MySQL espongono un `CopyMetricsSnapshot`. I metodi `chunks_sent()` e `bytes_sent()` contano le scritture riuscite. `cancellations()` segnala gli eventi di cancellazione. `last_write_us()` restituisce il tempo dell'ultima scrittura in microsecondi dall'epoca Unix, con zero all'inizializzazione.

`CopyMetrics.clone()` condivide i contatori attivi. Uno snapshot contiene numeri copiati e mantiene i propri valori mentre il trasferimento continua. Ciascun contatore viene campionato indipendentemente durante scritture concorrenti. `microseconds_since_last_write()` restituisce `-1` prima della prima scrittura e limita a zero il tempo trascorso se l'orologio di sistema è arretrato.

### Ripetizione di un'operazione su database {#retrying-a-database-operation}

Usare `run_with_retry_sync(policy, body)` per un'operazione che può essere rieseguita in sicurezza. Il corpo restituisce `Result<R, DbError>`. Il runner restituisce il primo successo oppure l'errore originale quando `DbError.is_retryable()` è falso o il budget dei tentativi è esaurito. `RetryPolicy.default()` consente cinque tentativi incluso il primo, `aggressive()` ne consente dieci e `disabled()` esegue il corpo una sola volta. [Politica di ripetizione](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Ciascuna ripetizione estrae un ritardo tra zero e il tetto esponenziale corrente. `policy.with_seed(seed)` riproduce gli stessi ritardi a ogni esecuzione. Un seed pari a zero seleziona la sequenza predefinita. Il runner sincrono attende prima del tentativo successivo. La versione asincrona `run_with_retry` accetta lo stesso corpo e attende il timer. Le varianti `run_with_retry_inspect_sync` e `run_with_retry_inspect` invocano un osservatore prima di ogni ripetizione con il numero del tentativo fallito (a partire da uno), il messaggio d'errore e il ritardo selezionato in millisecondi. [Runner di ripetizione](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Dimensionamento adattivo del pool {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` parte da una connessione per CPU, con un minimo di uno. Il tetto predefinito è il doppio della dimensione iniziale, limitato a `Int.MAX`. Passare le latenze di acquisizione in millisecondi a `record_acquire_latency`. Dopo aver osservato una latenza positiva, `tick()` confronta la latenza smussata con la latenza minima registrata. Una differenza inferiore a 3 ms aumenta la raccomandazione di uno e una differenza superiore a 6 ms la riduce di uno. Valori da 3 a 6 ms inclusi mantengono la dimensione attuale. `resize_count()` conta le modifiche alla dimensione raccomandata. [Configurazione del dimensionamento](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Supervisore del pool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Compilazione di predicati di raffinamento in SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` traduce i predicati di raffinamento strutturati di Verum (`RefinementPredicate`) in corpi di clausole SQL `CHECK` specifici per dialetto, offrendo difesa in profondità nel DDL su PostgreSQL, MySQL e SQLite.

Costruire i predicati con costruttori sintetici (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) e tradurli tramite `to_check_sql(&pred, &col, adapter)` o `to_check_sql_for_column(&pred, &col, nullable, adapter)`:

- **Normalizzazione**: i predicati banali (`RpTrue`, `all([])` vuoto o `or_null(RpTrue)`) restituiscono `Maybe.None`, consentendo ai chiamanti di omettere clausole `CHECK ()` vuote; gli intervalli invertiti (`lo > hi`) e gli insiemi `one_of_*` vuoti si riducono a `FALSE`; un intervallo degenere `int_range(v, v)` collassa in `= v`.
- **Nullabilità**: `to_check_sql_for_column` rimuove un wrapper esterno `or_null(...)` quando `nullable` è `false`, così le colonne non nullable non emettono rami `IS NULL OR (...)` ridondanti.
- **Regole di dialetto**: PostgreSQL e SQLite racchiudono gli identificatori di colonna tra virgolette doppie (`"col"`), mentre MySQL utilizza i backtick (`` `col` ``); le funzioni di lunghezza vengono tradotte in `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL) e `length` (SQLite); i predicati regex emettono `~` su PostgreSQL e `REGEXP` su MySQL (raddoppiando i backslash nei letterali stringa) e su SQLite.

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

[Generazione di codice CHECK](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Handle di pool tipizzati per capability {#capability-typed-pool-handles}

`Database<P, C>` mantiene un pool condiviso di tipo `P`. Il suo marcatore `C` seleziona i metodi dell'adapter che un gestore può chiamare. L'adapter prende in prestito il pool sottostante per il checkout. Le applicazioni possono ispezionare il marcatore tramite `capability_name()` e i flag a runtime tramite `capabilities().has(flag)`.

Usare `SqliteConnection.query_all(&sql)` per leggere ogni riga nell'ordine dei risultati. `query_first(&sql)` si ferma dopo la prima riga e restituisce una lista vuota quando la query non ne produce alcuna. Entrambi i metodi accettano un riferimento condiviso alla connessione. Leggono i risultati di SELECT e i PRAGMA di catalogo. Una scrittura inviata tramite uno qualsiasi dei due metodi di query restituisce SQLSTATE `25006`. Usare `SqliteConnection.execute` per le modifiche.

Montare i protocolli operativi da `core.database.sqlite` quando si utilizza un
`Database<SqlitePool, C>`. Il marcatore `C` determina quali operazioni l'handle
può invocare.

| Protocollo | Capability richiesta | Operazioni |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Una query riuscita con zero righe restituisce una lista vuota da `query_rows` e
`Maybe.None` da `query_first`. Ciascuna transazione trattiene un checkout del pool
finché `commit()` o `rollback()` non consuma il proprio `SqliteTxScope<SqlitePool>`.
Un database SQLite anonimo in memoria appartiene a una sola connessione. Un pool
con un massimo di uno preserva le proprie tabelle attraverso rilasci integri. Scartare
tale connessione fa sì che il checkout successivo apra un nuovo database.
[Connessione SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Operazioni SQLite in pool](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Un handle admin può restringersi all'accesso in lettura/scrittura/transazione oppure di sola lettura. Può inoltre delegare esplicitamente COPY. L'handle `DbCopy` risultante trasporta READ, WRITE e COPY. Può restringersi a `DbRead`. Un handle di notifica PostgreSQL trasporta READ e NOTIFY. Se ne può creare uno da un pool usando `notify_database_from_pool`. Il server di database applica i privilegi del ruolo autenticato per il testo SQL inviato da un metodo. [Handle di database](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Marcatori di capability](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Snapshot del catalogo {#catalog-snapshots}

PostgreSQL e MySQL espongono `introspect_schema(conn, schema)` nel modulo
`introspect` di ciascun adapter. Il risultato è un `core.database.common.schema.SchemaSnapshot`.
Usare `snapshot.table("", name)` per cercare una tabella nello schema predefinito catturato,
oppure passare esplicitamente un nome di schema. `schema_diff.diff(before, after)` restituisce una
lista ordinata di modifiche e mantiene entrambi gli snapshot di input disponibili per il chiamante.

Le chiavi esterne composte mantengono ciascuna colonna locale abbinata alla
corrispondente colonna referenziata. L'adapter PostgreSQL legge tali coppie
nell'ordine dei vincoli, anche quando la chiave esterna nomina le colonne
referenziate in un ordine diverso rispetto all'indice univoco.

SQLite espone `introspect(&conn)` (prendendo in prestito `&SqliteConnection`) in `core.database.sqlite.introspect`.
Legge la versione del motore da `sqlite_version()` e controlla la classe di
memorizzazione e la posizione dei campi di catalogo. Una versione mancante,
una riga malformata o una tabella nota priva di metadati di colonna restituiscono
un errore di database. Il motore SQL nativo non dispone della generazione di righe
per i PRAGMA di catalogo, pertanto uno snapshot completo dello schema SQLite live
non è disponibile.

### Voci del journal di migrazione {#migration-journal-entries}

Il protocollo indipendente dal fornitore `MigrationStore` in
`core.database.common.migrations.store` assume la proprietà della
`JournalEntry` passata a `upsert_entry(entry)` ed `execute_step(sql, entry)`.
Un adapter può conservare la riga nel proprio journal al termine della chiamata.
L'istruzione passata a `execute_step` è una `&Text` condivisa. Il runner la
prende in prestito dal piano di migrazione sia per i passi in avanti sia per
quelli di rollback.

L'adapter SQLite nativo segnala `migration_atomicity_unavailable` prima di
eseguire un passo transazionale perché le modifiche allo schema sopravvivono al
rollback. Con `transactional` impostato a `false`, esegue l'SQL e poi scrive
la voce di journal. Un errore SQL riporta il codice `migration_sql` e la
diagnostica SQLite sottostante.

### Superficie di parità Postgres + MySQL {#postgres-mysql-parity-surface}

Gli stessi pattern architetturali si estendono agli altri backend:

| Capability | SQLite | Postgres | MySQL |
|---|---|---|---|
| Transaction affine | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Cancellazione delle query | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / stream di replica | `(nessun equiv.)` | `listen` / `notify` / `take_notifications` | Streaming binlog (`BinlogConfig`, `connect_binlog_async`) |
| Inserimento massivo | `(batch di transazione)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Istruzioni preparate | `prepare` | protocollo esteso | `prepare` / `execute_prepared` |
| Backup online | `backup_*` | `(pg_basebackup — lato server)` | `(mysqldump — lato server)` |
| Hook | commit / rollback / update | `(replica logica — server)` | `(binlog — server)` |
| Pragma tipizzato | `pragma_*` | `(nessun equiv.)` | `(nessun equiv.)` |
| I/O BLOB | `blob_*` | valori bytea (large object non disponibili) | BLOB del server |

### `SqliteApiDbError` — Tipo somma etichettato in stile SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Sotto questo modulo vivono due diversi tipi di errore e la differenza è
rilevante in un `match`. Questo appartiene a loom, in
`core.database.sqlite.native.l7_api`, ed è denominato
**`SqliteApiDbError`**. Il `DbError` CROSS-ADAPTER
(`core/database/common/error.vr`) è un tipo somma completamente diverso —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — ed è ciò che solleva un adapter Postgres o MySQL.

Gli adapter possono costruire un `DbError.QueryFailed` con uno `SqlState` da
`SqlState.parse`, che accetta cinque lettere ASCII maiuscole o cifre.
`state.code()` prende in prestito il testo convalidato. Per un errore specifico
del fornitore, `AdapterSpecific.new(adapter, code, message, retryable)` registra
il codice e il messaggio diagnostico propri dell'adapter. I suoi accessor `code()`
e `message()` prendono in prestito tali valori. I messaggi del fornitore possono
contenere dettagli del server.

L'adapter SQLite preserva il messaggio nativo per `IOERR` e `CANTOPEN`.
Entrambi producono un `DbError.Adapter` non ripetibile. La contesa sui lock
(`BUSY` o `LOCKED`) consente una ripetizione. Un'istruzione interrotta produce
`DbError.Cancelled` e una violazione di vincolo riporta SQLSTATE `23000`.

I servizi possono usare `DbError.is_retryable()` per le decisioni di ripetizione
e `as_constraint_violation()` per le violazioni strutturate dei vincoli.
La violazione restituita espone `kind()` e `detected_at()`, oltre agli opzionali
`column()` e `predicate()`. Un raffinamento lato client fornisce la propria
colonna e il proprio predicato. Una violazione lato server deriva il proprio
tipo da SQLSTATE e può fornire un nome di vincolo tra virgolette in `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // contesa sui lock; ripetere
    | DbLocked                     // lock detenuto da un'altra transazione
    | DbOutOfMemory
    | DbReadonly                   // tentativo di scrittura su connessione in sola lettura
    | DbInterrupted                // cancellazione da parte dell'utente
    | DbIoError(Text)              // guasto VFS sottostante
    | DbCorrupt(Text)              // violazione checksum / formato pagina
    | DbFull                       // disco pieno
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // violazione contratto API (bug del chiamante)
    | DbAuthDenied
    | DbBindRange(Int)             // indice parametro fuori intervallo
    | DbNotADatabase
    | DbCompileError(CompileError) // parser / resolver / planner
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // funzionalità SQL non supportata
```

La mappatura dagli errori L6 a `SqliteApiDbError` viene eseguita in
`db_error_from_conn` —
`ConnectionError.NotWritable` di L6 diventa `DbReadonly`, `NotAdmin`
diventa `DbAuthDenied` e così via. Gli errori di esecuzione VDBE di livello
inferiore vengono incapsulati sotto `DbStmtError`.

### Mappatura di `DbError` in risposte HTTP (Weft) {#dberror-into-response}

`core.database.common.into_response` implementa `core.net.weft.error.IntoResponse` per `DbError` in modo che i gestori HTTP restituiscano risposte coerenti e sicure per l'esposizione pubblica senza rivelare testo SQL grezzo, codici del fornitore o dettagli interni del server. Le violazioni dei vincoli provenienti sia dai raffinamenti lato client (`RefinementViolated`) sia dai codici SQLSTATE `22xxx`/`23xxx` lato server hanno la precedenza rispetto alla tabella generica delle categorie:

| Classificazione `DbError` | Stato HTTP | Corpo della risposta |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, `QueryFailed` / `Adapter` ripetibile) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, `QueryFailed` / `Adapter` non ripetibile) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Riepilogo di `DbError.message()` sicuro per l'esposizione pubblica |

Montare `core.database.common.into_response.*` insieme a `core.net.weft.error.IntoResponse` quando si convertono valori `DbError` attraverso confini generici `IntoResponse`. [Bridge per risposte HTTP](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — filesystem virtuale {#l0-virtual-filesystem}

Il protocollo `VfsProtocol` astrae lo storage; il codice di produzione e quello
di test dialogano con questa superficie in modo uniforme.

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

Ogni provider dichiara il proprio tipo associato `File`. I record condivisi
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` e `ShmLockFlags`
espongono i propri campi così che i provider possano leggere le richieste e
segnalare le capability. `VfsError` espone `kind` e `message` affinché i
chiamanti possano gestire i guasti di storage. `flags_default`, `flags_rwc`,
`flags_ro`, `sync_default`, `sync_full` e `device_flags_default` forniscono i
corrispondenti valori iniziali.

| Backend | Scopo |
|---------|-------|
| `MemDbVfs` | Puramente in memoria per database `:memory:` ed esecuzioni DST |
| `MockVfs` | Iniezione di guasti — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — per test di determinismo |
| `PosixVfs` | Backend Linux / macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + locking advisory POSIX |
| `Win32Vfs` | Backend Windows (`@cfg(target_os = "windows")` in `l0_vfs/win32_vfs.vr`); VFS sincrono basato su handle di file Windows che riesporta `file_vfs.{FileVfs, DatabaseFile}` |

### Locking SQLite a cinque stati {#five-state-sqlite-locking}

La macchina a stati per il locking a livello di file di SQLite è modellata in
`core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (lettura)
    Shared --> Reserved: acquire_reserved (intenzione di scrittura)
    Reserved --> Pending: acquire_pending (attesa esclusiva)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE` corrispondono
alle costanti di offset in byte nella specifica del formato file SQLite, in modo
che il layout su disco effettui il round-trip con C-SQLite.

## L1 — pager (attore) {#l1-pager-actor}

Il pager possiede la cache delle pagine e il WAL / journal di rollback. Viene
eseguito come attore supervisionato — ogni read / write / `begin_tx` / `commit`
passa attraverso una mailbox tipizzata, il che significa:

- I lettori concorrenti condividono uno snapshot tramite il WAL senza bloccarsi.
- Una richiesta malformata non provoca mai il panic dell'attore — i controlli
  degli invarianti vengono eseguiti prima del commit della mutazione.
- Il checkpointing viene eseguito su un proprio attore fratello; la
  contropressione viaggia attraverso la dimensione della mailbox dell'attore,
  non tramite un mutex globale.

## L2 — livello record {#l2-record-layer}

Record codificati in varint con le regole di coercizione dell'«affinità di tipo»
di SQLite (`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). La collation è
collegabile tramite la struct record `Collation` (`CollationKind`,
`UserCollationFn` e `CollationRegistry`); `BINARY`, `NOCASE` e
`RTRIM` sono inclusi nell'albero.

## L4 — VDBE {#l4-vdbe}

La VDBE è una macchina virtuale a bytecode SSA basata su registri — la stessa
macchina astratta usata dall'implementazione C di SQLite. I programmi compilati
da L5 vengono eseguiti su L4 tramite `PreparedStatement.step()`, che restituisce
uno tra:

```verum
public type StepResult is
    | Done                              // istruzione completata
    | Row(reg_start: Int, n_cols: Int)  // inizio riga + numero colonne; chiamare column(i) per leggere
    | Yield                             // yield della coroutine (CTE ricorsive, trigger)
    | ExecError(code: Int, msg: Text);  // codice di errore SQLite esteso + messaggio
```

La pipeline SSA opzionale solleva un programma a registri con
`lift_vdbe_to_ssa(&program)`. Restituisce `Result<SsaProgram, Text>`.
Un programma valido può essere ottimizzato o passato a `lower_ssa_to_vdbe`.
In corrispondenza di un ramo o di un ciclo, una lettura di registro utilizza il
valore proveniente dall'arco che ha effettivamente fatto ingresso nel blocco.
Una lettura di registro prima della sua prima scrittura usa il proprio valore
iniziale da `VdbeState`. Gli stati nuovi inizializzano i registri a SQL `NULL`,
e `set_reg` può fornire un input esplicito prima dell'esecuzione. Il sollevamento
restituisce un errore con l'indirizzo dell'istruzione quando incontra
un'operazione non supportata, come il binding di un parametro posizionale.

### Funzioni SQL integrate e metadati di distribuzione {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` organizza il catalogo delle funzioni SQL integrate di SQLite dietro un'unica autorità per i codici wire (`builtins.registry`) e un dispatcher (`builtins.dispatch.eval_scalar`):

| Modulo | Copertura |
| --- | --- |
| `builtins.registry` | Corrispondenza biunivoca dei codici wire di `ScalarKind` (`kind_code` / `kind_from_code`), alias `kind_from_name` indipendenti da maiuscole/minuscole (`substring`, `power`, `ceiling`), validazione di `Arity` e tassonomia `AggregateKind` |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` che instrada gli opcode VDBE `ScalarFn` tra le famiglie di stringhe, numeriche, matematiche, metadati e data/ora (incluse l'inversione di `KNotLike` e gli errori di overflow di `Int64.MIN` in `KAbs`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, `substr` con indice a base 1, `trim`/`ltrim`/`rtrim` a 1 e 2 argomenti, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (con `ESCAPE`), `glob` e `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, `min_var`/`max_var` scalari, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` e `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Funzioni matematiche IEEE integrate (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, trigonometriche, trigonometriche inverse, iperboliche, `degrees`/`radians`) con semantica `RNull` per errori di dominio |
| `builtins.aggregate_fns` e `builtins.window_fns` | Accumulatori con stato per `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG` e funzioni finestra su frame (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` e `builtins.meta_fns` | Conversioni tra `Calendar` gregoriano prolettico e giorni giuliani, parsing ISO-8601, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, modificatori di data, `typeof_value`, stringhe di versione e contatori DML di `MetaCtx` |
| `builtins.json_fns` e `builtins.json_path` | Parsing, validazione ed estrazione JSON1 (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), grammatica dei percorsi (`parse_path`), mutatori puri (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) e `apply_patch` secondo RFC 7396 |

I metadati di compilazione fratelli risiedono sotto `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, `feature_enabled`/`feature_lookup` indipendenti da maiuscole/minuscole, con `ENABLE_LOAD_EXTENSION` disattivato per impostazione predefinita) e `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — frontend SQL {#l5-sql-frontend}

Pipeline classica: lexer → parser → AST → resolver (binding dei nomi +
affinità di tipo) → planner (modello di costo su spazio di ricerca) → codegen
(bytecode VDBE). Superficie SQL supportata:

| Categoria | Superficie |
|-----------|------------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (join, subquery, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Espressioni | aritmetica, confronto, `IS NULL`, `IN (…)`, `CASE … WHEN`, funzioni scalari integrate |

Il parser SQL nativo accetta `ON CONFLICT … DO NOTHING` e
`ON CONFLICT … DO UPDATE SET …` in un `INSERT`. Preserva l'ordine delle
clausole di conflitto, i relativi predicati `WHERE` ed espressioni come
`excluded.name`. L'esecuzione di una delle due forme tramite il database nativo
restituisce un errore di pianificazione prima che qualsiasi riga cambi.

Le funzionalità SQL estese (CTE ricorsive, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) sono esposte tramite il catalogo `core.database.sqlite.native` —
il motore riconosce le forme delle parole chiave e restituisce una diagnostica
strutturata di *funzionalità non supportata*, così che i chiamanti possano
rilevare il caso e ripiegare invece di andare in crash a metà query.

## L6 — sessione {#l6-session}

`SqliteNativeConnection` contiene:

- il file `SqliteFile` aperto (tramite L0)
- l'handle del pager (riferimento all'attore)
- una `SchemaCache` — catalogo in memoria di tabelle / indici / trigger,
  aggiornato dal DDL
- lo stato della transazione (`TxState` che traccia `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` prende in prestito l'SQL originale dal programma
compilato. Preserva gli spazi bianchi e i commenti attraverso i reset dell'istruzione.
SQLite risolve ogni nome di tabella rispetto al catalogo della connessione quando
prepara un'istruzione. Letture, inserimenti, aggiornamenti ed eliminazioni
indirizzano le righe di tale tabella. Una query composta può leggere più tabelle
sulla stessa connessione. Ciascuna istruzione preparata legge uno snapshot delle
righe in memoria per le radici delle proprie tabelle. Chiudere o riaprire un
cursore preserva le modifiche dell'istruzione. Dopo che un writer manuale raggiunge
`StepResult.Done`, passare l'istruzione a `Database.flush_statement`. In caso di
successo restituisce l'istruzione. Un'istruzione fallita lascia intatte le righe
della connessione. Se un'altra istruzione ha modificato la stessa radice,
preparare nuovamente il writer dalle righe più recenti.

L'API delle transazioni della connessione ripristina le proprie righe in memoria
al rollback e le mantiene al commit. Il cursore in memoria identifica una riga di
tabella tramite la sua posizione. Eliminare una riga precedente può cambiare il
ROWID segnalato per la riga.

### Provider di tabelle virtuali {#virtual-table-providers}

Un provider implementa `VirtualTable` da `core.database.sqlite.native.vtabs.protocol`.
I suoi metodi `create` e `connect` restituiscono un `VtabSchema` che descrive le
colonne, le relative affinità e quali colonne sono nascoste. In `best_index`, il
provider legge i vincoli e l'ordinamento richiesto da `IndexInfo` (usando gli
helper di `vtabs.index_info`: `add_constraint`, `add_order_by`, `use_constraint`,
`op_name` e `count_usable`). Per ciascun
vincolo che accetta, imposta la corrispondente voce `constraint_usage`. Un
`arg_slot` positivo assegna un argomento con base uno al metodo `filter` del
cursore. Zero lascia il vincolo inutilizzato. Impostare `omit` solo quando il
cursore applica il vincolo autonomamente.

`vtabs.registry` mantiene i binding dei moduli per connessione
(`registry_with_builtins` preregistra `dbstat`, `generate_series`,
`pragma_table_info`, `pragma_index_list`, `pragma_index_info`,
`pragma_foreign_key_list`, `json_each` e `json_tree`, e supporta `find`
indipendente da maiuscole/minuscole oltre a `register` lato utente). Le
implementazioni integrate di tabelle virtuali risiedono sotto
`core.database.sqlite.native.vtabs`: `generate_series` (sequenze
crescenti/decrescenti di interi con `start`/`stop`/`step` nascoste), `csv`
(`parse_row_at`/`parse_all` conformi a RFC-4180, `options_tsv`, `infer_schema`
consapevole delle intestazioni e `CsvCursor`), `dbstat` (schema e cursore delle
statistiche per pagina), `json_each` (cursori `json_each` per figli immediati
e `json_tree` ricorsivo), `pragma_table` (wrapper di schema/cursore per PRAGMA di introspezione), `rtree` (indice
spaziale N-dimensionale in memoria) e `fts5` (ricerca full-text basata su
indice invertito multi-segmento con i tokenizzatori `simple`, `porter`,
`unicode61` e `trigram`, compattazione dei livelli tramite `merger`,
valutazione delle query `MATCH` con ranking BM25, recupero dello spazio DML
tramite tombstone e helper `highlight`/`snippet`/`bm25_for_row`).

### Sottosistemi di runtime, manutenzione e verifica di Loom {#loom-subsystems}

Ulteriori sottosistemi autonomi in puro Verum sotto `core.database.sqlite.native` coprono la pianificazione delle query, le viste, le statistiche, i trigger, il backup online, i controlli di integrità, il vacuum, il dispatch degli hook, la simulazione deterministica e i test differenziali:

| Sottosistema | Moduli | Superficie |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | Modelli di costo `AccessMethod` (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, combinatori di selettività `PredicateKind`, ordinamento dei join `greedy`/`dp_choose` ed `ExplainBuilder` |
| **`views`** | `spec`, `store` | Metadati `ViewDef` (ambito temporaneo/di schema e arità esplicita degli alias di colonna) e registrazione per connessione in `ViewStore` (`add` con gestione `IF NOT EXISTS`, `lookup`, `names` e `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | Tabelle dei duplicati di prefisso `sqlite_stat1` (`Stat1Row`, `Stat1Table`), istogrammi cumulativi di campioni `sqlite_stat4` (`Stat4Histogram`), macchina a stati multi-tabella `AnalyzeEngine` e stima della selettività `PredicateShape` (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (inclusi i filtri di colonna `UPDATE OF`), ricerca ed eliminazione in `TriggerStore`, validazione `OLD`/`NEW` di `RowBinding`, azioni di conflitto `RAISE(...)` e limiti di profondità di ricorsione |
| **`backup`** | `state`, `policy`, `progress` | Macchina a stati delle fasi `BackupEngineHandle` (`Initialised` → `Streaming` → `Done`/`Failed`) con rollback su rilettura, implementazioni di `ThrottlePolicy` (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`) e snapshot ETA e `render` su singola riga di `ProgressTracker` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Tassonomia `IntegrityError` a quindici varianti suddivisa in cinque classi `ErrorClass`, filtraggio per `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), conteggio in `IntegrityReport` ed esecuzione a fasi di `IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Matrice dei permessi `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), riduzione LIFO della free-list in `IncrementalSession`, rimappatura dei puntatori di pagina in `Relocator` e macchina a fasi `Engine` per VACUUM completo |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), registrazione di handle tramite sostituzione di slot in `HooksEngine` su sei tipi di hook e dispatch tipizzato `HookCallbacks` su tutti gli otto slot di hook |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | `DstSeed` riproducibile basato su xoshiro256**, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (precedenza di `FaultPowerLoss`), `DstGenerator`, `Oracle` di durabilità/atomicità, `DstHarness` e `bridge.drive` indipendente dallo storage (modalità di replay dell'esecuzione mentre l'iniezione di guasti VFS a livello di pager resta in corso) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | Definizioni di preparazione/modalità in `DifferentialCase`, snapshot di righe ed effetti collaterali in `RunResult`, `compare` a quattro modalità (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`) e riepiloghi delle divergenze in `DifferentialOracle` |
| **`auth`** | `action`, `decision`, `dispatch` | Formattazione di `AuthAction` e predicati DML/DDL/meta/lettura, precedenza di `AuthDecision` (`Deny > Ignore > Allow`) e `Authorizer` con hook integrati `AllowAll`/`AuthReadOnly` |
| **`bind`** | `error`, `param`, `index`, `bindset` | Codici SQLite di `BindError`, `TypedParam` a sei varianti (incluso `TpZeroBlob`), deduplicazione degli slot in cinque forme di `ParamIndex` e applicazione delle regole bind/reset/clear in `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | Rendering dei letterali SQL in `ExportValue` e bridge L6 `from_sql_value`, `dump_schema` ordinato per dipendenze, emettitori di righe `DfInsert`/`DfCsv`/`DfJsonl` e `RestoreEngine` consapevole di virgolette e commenti |
| **`uri`** | `decode`, `params`, `parser` | `percent_decode` conforme a RFC 3986, fusione dei parametri di query `UriOpenMode`/`CacheMode`/`UriParams` e parsing degli URI `file:` |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | Costanti SQLite di `TextEncoding`, rilevamento BOM UTF-8/UTF-16LE/UTF-16BE ed euristiche di codifica basate su byte nulli in assenza di BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | `DatetimeInstant` al millisecondo, conversioni giuliane di Fliegel–Van Flandern, parsing/rendering ISO-8601, 14 modificatori di data SQLite e formattazione `strftime` |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | Foreste `QueryPlanTree`, tabelle di opcode `VdbeExplainTable` e renderer `format_query_plan`/`format_vdbe` compatibili con la CLI |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Sette limiti `LimitDimension`, politiche `Permissive`/`SoftWarn`/`Strict`, `BreachJournal` e controlli di quota in `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Escaping dei letterali SQL, espansione dei segnaposto `?` posizionali/numerati (`sqlite3_expanded_sql`) e normalizzazione delle query per la cache dei piani (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag` e tracciamento per schema in `TxnEngine` tra database collegati |
| **`column`** | `spec`, `value`, `coerce`, `row` | Metadati `ColumnSpec`/`ColumnSpecList`, `ColumnValue` a cinque classi, coercizioni SQLite `to_int64`/`to_double`/`to_text`/`to_blob` e accessor di `ResultRow` |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Sei varianti di `JournalMode` (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), predicati di sicurezza ai crash e concorrenza e sequenziamento dei passi di `TransitionPlan` |
| **`lockfile`** | `region`, `state`, `transition` | Costanti SQLite per i lock a intervallo di byte a 1 GiB (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), gerarchia `LockState` a cinque stati e derivazione di legalità/operazioni di `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | Mappatura `SqliteLogLevel` (`notice`/`warning`/`error`), filtri a soglia `LogSink` e dispatch su ring buffer limitato di `LogEngine` (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Scanner di completezza delle istruzioni SQL `sqlite3_complete_bytes` consapevole di virgolette, commenti e annidamento `CREATE TRIGGER ... BEGIN ... END;` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), rilevatore di cicli `WaitForGraph` per DST, `DbConnectionPool` LIFO con marcatura ABA, `SnapshotTable` WAL e marcatori `ThreadSafetyMode` |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | `NodeStatTable` per nodo di piano, `OpStatTable` per opcode, stack di esecuzione `ProfileSession` e renderer testuale `EXPLAIN ANALYZE` |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Generatore `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`) e `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | Contatori di picco (high-water) `StatusCounter`/`CounterPair` e telemetria C-API SQLite (`DbStatus`, `ProcessStatus`, `StmtStatus`) con `read_and_reset` isolato |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | Righe di utilizzo delle pagine B-tree (`DbStatTable`), set di schema `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` e `generate_series` in streaming (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | Geometria `BoundingBox` N-dimensionale, MBB di copertura dei nodi foglia/interni `RNode`, `quadratic_split` di Guttman, inserimento/ricerca/eliminazione in `RTree` e modalità `RangeQuery` |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Codici `DistinctHint` delle tabelle virtuali, iteratori `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`, `OnConflictAction` e `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | Tassonomie di opcode `SQLITE_CONFIG_*` e `SQLITE_DBCONFIG_*`, coercizioni tipizzate di `ConfigValue` e controlli di fase pre-inizializzazione/esecuzione/arresto di `ConfigEngine` |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode` (`ro`/`rw`), codici `BlobError`, tracciamento di limiti/riapertura di `BlobHandle` e validazione di lettura/scrittura di `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Derivazione predefinita del simbolo `sqlite3_<stem>_init`, interruttori indipendenti a livello C/SQL in `LoadExtPolicy`, `AutoExtensionRegistry` e `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Fasi di aggiornamento massivo riprendibile `RbuStage` (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), contatori monotonici `BpProgress`, esiti e handle `Rbu` |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | Opzioni `SQLITE_RECOVER_*` (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), contatori `RecoveryStats`, esiti e handle `Recover` per URI/callback |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | Serializzazione a doppia copia da 48 byte di `WalIndexHeader`, tabelle pagina-a-frame `HashGroup` da 8192 slot, tracciamento low-water a 5 slot di `ReaderMarks` e `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | Mutatori di grammatica SQL, byte del formato file e frame WAL (`Mutator`), `Corpus` con invecchiamento e `CrashBucket` con deduplicazione per firma |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Tabella congelata di codici wire/nomi `OpcodeKind` di VDBE, layout degli slot `OperandShape`, `Effects` di purezza/DML/hoist e mappatura `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | Codici C-API di SQLite `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`) e `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Vettori di riferimento canonici del formato wire per varint da 1–9 byte, tipi seriali di record, checksum progressivi WAL e celle foglia/interne di B-tree |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | Unità di frame di finestra SQL (`ROWS`/`RANGE`/`GROUPS`), limiti, politiche `EXCLUDE`, validazione `is_well_formed` e predicati di percorso rapido per l'intera partizione |
| **`errors`** | `code`, `message`, `engine` | Impacchettamento di codici primari ed `ExtendedCode` a 32 bit (`ExtIoErrRead`/`Write`), offset di parsing/errno di sistema in `SqlErrorMessage` e accessor `sqlite3_err*` |
| **`changes`** | `counter`, `engine`, `snapshot` | `ChangeCounter` per connessione (righe dirette + ausiliarie, `last_insert_rowid`), wrapper `sqlite3_changes*` a 32/64 bit e delta `ChangeSnapshot` |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, pianificazione di backoff progressivo di SQLite (`sleep_ns_for_attempt`) e sostituzione del gestore a singolo slot in `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`) e semantica `SQLITE_BUSY` rispetto allo svuotamento `close_v2` in `CloseEngine` |
| **`deserialize`** | `flags`, `image`, `engine` | `FlagSet` di `SQLITE_DESERIALIZE_*`, `DbImage` con paginazione a base 1, `SerializeEngine` con riempimento a zero e validazione/precedenza RO in `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | Limiti soft/hard dell'heap in `MemoryCounter`, wrapper di reset `sqlite3_memory_used`/`highwater` e tracciamento della quota di rilascio `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Calcolo della frazione libera in `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`) e invocazione di callback in `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Tracciamento dell'avanzamento per conteggio di pagine in `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`) e `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Tag di puntatore noti di SQLite (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer` e `BindPointerEngine` a base 1 con filtro per tag |
| **`changegroup`** | `group`, `ingest`, `outcome` | Tracciamento di tabelle/dimensioni consapevole dello schema in `Changegroup`, `IngestKind` (`IkBuffered`/`IkIterator`) e `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Predicati della tabella delle colonne di `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags` e `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Trigger di soglia di pagine in `AutoCheckpoint` (predefinito a 1000 pagine), calcolo dei frame rimanenti in `CheckpointProgress` e `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Slot di handle per argomento in `AuxRegistry`, varianti `FnResult` e `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | Descrittori UTF-8/UTF-16/lazy in `CollationSpec`, `NeededHook`/`NeededOutcome` e controlli di codifica in `validate` |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec` e controlli `validate_n_arg` (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), metadati di colonne/ricorsione in `CteDefinition` e controlli di ricerca/duplicati in `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), record tipizzati `ExecRow`/`ExecColumn` ed `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | Codici/scrivibilità di `FileCtrlOp` (`SQLITE_FCNTL_*`), `FileCtrlRequest` e propagazione a cascata lungo la catena VFS in `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Derivazione di file ausiliari (*sidecar*) in `FilenameHandle` (`-journal`, `-wal`, `-mj`), `UriParameters` ordinati e accessor `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Regole di preservazione dei binding in `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) e compressione dell'errore persistente dell'ultimo step in `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | Sentinelle NULL in `OpaqueHandle` e `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) con preservazione degli handle in caso di OOM su limite rigido |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), capacità del tronco con intestazione a 8 byte / slot a 4 byte (`max_leaves_in_trunk`) e geometria di `TrunkHeader` |
| **`fts5_api`** | `api`, `registration` | Controllo versione vtable in `Fts5Api` (`iVersion >= 3` per i tokenizer v2) e tabelle `Fts5Registry` di tokenizer/funzioni ausiliarie con verifica dei duplicati |
| **`fts5_ranking_api`** | `params`, `score` | Validazione di `Bm25Params` (`k1=1.2`, `b=0.75`) e punteggio BM25 tramite `idf_rank`, `term_score`, `accumulate` e `sqlite_polarity` invertita |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Gate di preservazione/riordinamento in `JoinKind`, costruttori ON/NATURAL in `JoinAliasPair` e `JoinStrategy` (`JsLeftThenRightFillup` per FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (`VIRTUAL` predefinito rispetto a `STORED` con consumo su disco) e ammissibilità ai vincoli in `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Memorizzazione di intestazione/righe in `ResultMatrix` (celle appiattite `(nRow + 1) * nColumn`) e validazione dell'arità in `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | Classificazione di `ExprRefKind` e `HavingClauseVerdict` (`classify`) che respinge colonne nude e clausole HAVING non aggregate prive di GROUP BY |
| **`hot_journal_detector`** | `signal`, `verdict` | Sonde `HotJournalSignal` e decisioni di replay a cinque stati in `HotJournalVerdict` (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) |
| **`identifier_quote_api`** | `style`, `classify` | Regole di escape in `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), `classify` dei delimitatori e grammatica degli identificatori `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | Risoluzione ASC/DESC di `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`), `compare_null_vs_val` e costruttori di ordinamento/collation in `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), copertura/formattazione in `IndexDescriptor` e ranking del planner in `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) e avvio idempotente dei sottosistemi in `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Valori predefiniti di `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) e sonde esatte di overflow `Int64` per `add`/`sub`/`mul`/`div`/`neg` (incluso `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Otto varianti di livelli di gravità strutturale/logica in `FindingKind` e accumulo delle righe di `PRAGMA integrity_check` in `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Macchina a stati `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` e `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | `Deadline` monotonica in nanosecondi (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) e driver di tick a singolo scatto `DeadlineEngine` |
| **`io_methods`** | `method_set`, `version` | Set di capability v1/v2/v3 di `sqlite3_io_methods` (`supports_wal`, `supports_mmap`) e validazione di coerenza in `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), guardia terminale `StmtCursor` e driver `step_once`/`collect_all` |
| **`journal_header_api`** | `constants`, `header` | Magic number a 28 byte dell'intestazione rollback-journal (`0xD9D505F920A163D7`), validazione potenza di due di settore/pagina e sentinella di lunghezza sconosciuta `0xFFFFFFFF` |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Cinque classi di purezza/output `JsonFnKind` e registro SQLite JSON1 `FnEntry` a 16 funzioni con controlli di arità fissa/variadica |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` rispetto a `json_tree` ricorsivo), predicati contenitore/scalare `JsonTypeName` e metadati `WalkRow` a 8 colonne |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`) e buona formazione di `JsonPath`, rilevamento di wildcard e gate per percorsi concreti |
| **`json_subtype`** | `tag`, `dispatch` | Tag di sottotipo `'J'` (`0x4A`), nibble a 4 bit `JsonbKind` (`0x0..0xF`) e regole di propagazione/rimozione dei sottotipi in `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | Tassonomia di nibble a 13 varianti `JsonbElementType` e codec JSONB `Header` inline da 1 byte / esteso da 1-2-4-8 byte con controlli di payload vuoto |
| **`keyword_api`** | `table`, `engine` | Tabella stabile delle parole chiave SQLite in maiuscolo (`keywords`, `keyword_count`) e `sqlite3_keyword_check` case-insensitive con lunghezza limitata |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), usabilità per posizione grammaticale e ricerca `find` case-insensitive |
| **`limits_api`** | `category`, `budget` | Tutte le 12 categorie `SQLITE_LIMIT_*`, tetti `default_hard_max` e semantica per connessione di interrogazione/abbassamento/clamp in `LimitBudget.sqlite3_limit` |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (predefinito 120 KB, modalità a due dimensioni, controlli di capienza degli slot) e tracciamento di hit-rate, esaurimento e picco in `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Pianificazioni deterministiche di test ENOMEM (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) e contatore di guasti `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Indici `MetaSlot` dell'intestazione del database (`0..7`, `15`), controlli sul formato di schema `WITHOUT ROWID` e predicati `SchemaRow` / autoindex in `sqlite_schema` |
| **`math_fn_package`** | `kind`, `registry` | Sette gruppi di funzioni matematiche SQLite (`MathKind`) e registro `MathEntry` a 30 voci con ricerca dell'arità variadica per `log` |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Verifiche di idoneità di `sqlite3_mem_methods` (`is_viable`/`missing_methods`), contabilizzazione in `MemMethodStats` e `default_roundup` a 8 byte |
| **`memdb_vfs_api`** | `policy`, `uri` | Limiti di dimensione massima/immutabilità di `MemdbPolicy` (`fits`, `set_max_bytes`) e parsing della modalità cache di URI `:memory:` / `file:/memdb` in `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Clamp al tetto `SQLITE_MAX_MMAP_SIZE` in `MmapPolicy` e geometria di contenimento e sovrapposizione di offset/intervalli in `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Undici codici SQLite `MutexClass`, regole di proprietà rapida rispetto a ricorsiva in `MutexState` e `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) e controlli di debug `sqlite3_mutex_held` / `sqlite3_mutex_notheld` in `MutexAssertEngine` rispetto ai no-op in release |
| **`next_stmt`** | `stmt_list`, `engine` | Registro `StmtList` delle istruzioni attive ordinato per inserimento e attraversamento delle istruzioni di connessione `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Sette varianti di barriera di riordinamento `Reason` (`CROSS JOIN`, outer join, CTE materializzate) e reticolo bitmap `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Validazione dei flag `SQLITE_OPEN_*` in `OpenV2Flags`, risoluzione di `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) ed esiti `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) e tracciamento idempotente delle chiamate `sqlite3_os_init` / `sqlite3_os_end` in `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | Geometria dell'intestazione delle pagine di overflow a 4 byte (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) e conteggi di pagine in `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | Allineamento `round_up` a 8 byte di `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) e predicati di allocazione/slot extra di `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Sette invarianti di lock/lettura/scrittura di `PagerState` e transizioni `step` di `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Metadati di predicato/arità di `PartialIndexSpec` e classificazione trivalente `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Flag di pin/dirty/evictable in `PageSlot`, rimozione/troncamento LRU in `PCache` e facciata `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` |
| **`pcache_dirty_list`** | `state`, `list` | `DirtyState` a quattro stati (`clean`/`dirty`/`writing`/`pinned`) e `touch`, `first_evictable` e conteggio dei flush nella `DirtyList` MRU/LRU |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), idoneità di `PcacheMethodSet` per `sqlite3_pcache_methods2` e `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Cinque classi di mutabilità `PragmaCategory` e tabella canonica dei PRAGMA SQLite (`all_pragmas`, `find` case-insensitive) |
| **`prefix_like_opt`** | `pattern`, `range` | Estrazione del prefisso letterale `LIKE`/`GLOB` (`extract_prefix`, `is_pure_literal`) e limiti semiaperti `[lo, hi)` del planner in `PrefixRange` |
| **`prepare`** | `flags`, `request`, `result` | Flag v3 `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), richieste `PrepareApiVersion` e helper di stato `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), tracciamento di rowid/colonne in `PreupdateContext` e guardie di accesso in `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | Specifiche di conversione `printf` di SQLite (`%q`/`%Q`/`%w`/`%z`), formattazione limitata in `PrintfBuilder` e contatori in `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Inizializzazione di `PrngSeed`, generatore deterministico di keystream `Arc4State` ed estrazioni di byte/int64 in `PrngEngine` con `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | Intervalli di N opcode in `ProgressHandler`, decisioni di interruzione in `ProgressTick` e contabilizzazione dei callback degli opcode VM in `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Tipi di sottoquery/viste in `PushdownTarget` e regole del planner in `PushdownEligibility` che bloccano `LIMIT`, funzioni finestra o `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | Catalogo `FlatteningRule` a 21 regole e precondizioni in `FlattenContext` che regolano l'appiattimento delle sottoquery nella query esterna |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) e decisioni di sollevamento degli invarianti di ciclo in `HoistPlan` |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (controlli no-op `zero`/`negative`/`positive`) e contabilizzazione di reseed/riempimento `drive` in `RandomnessEngine` |
| **`rebaser`** | `config`, `handle`, `outcome` | Configurazione del payload changegroup in `PriorRebase`, ciclo di vita configure/note/release di `Rebaser` e codici di stato `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | Proprietà `TraversalMode` BFS/DFS e contabilizzazione di accodamento/estrazione/peek/picco in `WorkQueue` per le CTE ricorsive |
| **`release_memory_global`** | `request`, `engine` | Controlli del budget in byte in `ReleaseRequest` e contabilizzazione del pool recuperabile `sqlite3_release_memory` in `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), tipi scalare/blob/zeroblob in `ResultPayload` e slot di sottotipo/sovrascrittura in `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | Proiezioni `*`/colonna/rowid/espressione in `ReturningSpec`, celle di `ReturningRow` ed emissione di righe con verifica dell'arità in `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Verifica dell'arità scalare/tupla in `RowShape`, operazioni null-safe/di ordinamento in `CmpOp` e logica trivalente `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Capability di `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) e politiche di allocazione monotonica/riscansione `scheme_for` |
| **`rtree_geom`** | `verdict`, `registration` | Predicati di potatura `RtreeVerdict` (`outside`/`partial`/`inside`) e callback `GeomRegistry` deduplicati per `(name, kind)` |
| **`rtree_index_info`** | `bbox`, `node` | Geometria di buona formazione/intersezione/estensione di `RtreeBBox` N-dimensionale e soglie di pagina di fanout/sottoriempimento/sovrariempimento dei nodi R-tree |
| **`savepoint_ops_api`** | `op`, `stack` | Predicati `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) e semantica di svolgimento annidato in `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | Tassonomia dei campi `SQLITE_SCANSTAT_*`, corrispondenza di forma `FetchRequest`/`ScanValue` e azzeramento dei contatori in `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Regole di lock/transizione a sette fasi in `Phase` (`init`..`done`/`failed`) e tracciamento dell'avanzamento di righe/indici in `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), app-ID noti e `VersionEngine` in sola lettura/scrivibile |
| **`session_api`** | `handle`, `op`, `outcome` | Collegamento delle tabelle in `SessionHandle`, 12 produttori/mutatori `SessionOp` ed helper normalizzati di stato `SessionOutcome` |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), idoneità rowid/virtuale e regole di registrazione in `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Denominazione delle tabelle shadow FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) e R-tree (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Arresto di cinque sottosistemi secondo `init_order`/`shutdown_order`, tracciamento di `ShutdownPhase` e micro-passi in `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | Conversione no-op/nanosecondi in `SleepRequest` e contabilizzazione del clamping al minimo di `sqlite3_sleep` in `SleepEngine` |
| **`snapshot_api`** | `handle`, `op`, `result` | Ordinamento/rilascio di `SnapshotHandle` su watermark WAL, 6 predicati `SnapshotOp` e codici `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | Confronto di generazione/cookie WAL in `SnapshotIsolationHandle` e regole `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Tracciamento del picco massimo in `SoftHeapLimit`, eventi `PressureCallback` e ammissione con recupero/limite rigido in `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | `SorterState` a quattro stati, descrittori di spill `PmaRun` e driver di auto-spill/merge/drain `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Logica di soglia `CompressionDecision` (`too-small`/`store`/`compress`) ed helper di file/directory/rapporto in `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Regole di `CallbackSlot` semplice rispetto a finestra (`xStep`/`xFinal`/`xValue`/`xInverse`) e contabilizzazione delle finestre attive in `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `StmtCounters` per `SQLITE_STMTSTATUS_*`, flag `busy`/`readonly`/`explain` e SQL originale/espanso/normalizzato in `SqlView` |
| **`stmt_param_mapping`** | `form`, `mapping` | Tassonomia `StmtParamForm` per `?`/`?NNN`/`:name`/`@name`/`$name` e allocazione/risoluzione di slot in base 1 in `Mapping` |
| **`strcmp_api`** | `compare`, `glob`, `like` | `sqlite3_stricmp` iterativo, `sqlite3_strnicmp` limitato, `sqlite3_strglob` sensibile alle maiuscole/minuscole e `sqlite3_strlike` con escape |
| **`subjournal_api`** | `mark`, `record` | Punti di rollback/troncamento dei savepoint in `SubjMark` e lunghezza su disco (`4 + page_size`) e offset in byte in `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Metadati `SubProgram` per trigger/CTE, limiti di profondità/ciclo in `RecursionGuard` e invalidazione delle tabelle in `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | Coerenza di `ColumnInfo` e regole `affinity_hint` di SQLite e wrapper di ricerca `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Guardia di congelamento pre-inizializzazione `PathSlot` e `TempPathEngine` a doppio slot (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Predicati di sicurezza in produzione per `TestCtrlOp` a 29 varianti (`SQLITE_TESTCTRL_*`) e tracciamento delle chiamate in `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | `CoverageReport` per strato, modalità di confronto `DiffResult`, `StepClock`/`DstLedger`, fuzzer `PropertyMutator` e vettori di byte |
| **`threadsafe`** | `mode`, `engine` | Codec `TsMode` (`single-thread`/`multi-thread`/`serialized`) e politica di solo downgrade in `ThreadsafeEngine` |
| **`token_kind_api`** | `kind`, `properties` | Tassonomia SQL `TokenClass` a 13 classi (`meaningful`/`literal`/`comment`) ed helper di intervallo di byte `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | `TokenizerMethod` FTS5 (`xCreate`/`xDelete`/`xTokenize`), flag di modalità `xTokenize` ed `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | Costruttori `SqliteTraceEvent`/`TraceMask`, record tipizzati `TracePayload` e `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | `LegacyHookKind` per i deprecati `sqlite3_trace`/`sqlite3_profile` e dispatch degli slot in `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `TraceEventMask` per `SQLITE_TRACE_*`, controlli di nullità in `CallbackSpec` e contabilizzazione degli eventi consegnati/scartati in `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `TriggerTiming` per `BEFORE`/`AFTER`/`INSTEAD OF`, visibilità `OLD`/`NEW` in `TriggerEvent` e costruttori `TriggerSpec` |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Regole di ripristino in sette fasi `TpcPhase` e scollegamento di commit/sub-journal/master-journal multi-DB in `TpcCoordinator` |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `BeginMode` per `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`, `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`) e codici `TxnOutcome` |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | Regole `PRIMARY KEY`/`UNIQUE`, cinque azioni referenziali `UniqueFkAction` e `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | Proprietà `LockStyle` per `POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY` e risolutore dello stile di lock `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Registrazione/cancellazione in `RegistrationRequest` e rifiuto dei deadlock con rilevamento di cicli in `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `SourceKind` per `UPDATE ... FROM` (`table`/`subquery`/`cte`/`vtab`) e buona formazione contro self-join in `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), predicati parziali di `ConflictTarget` e builder di `UpsertClause` |
| **`utf16_codec`** | `byte_order`, `codec` | Scambio di coppie in `ByteOrder` (`LE`/`BE`), `encode_u16`/`decode_u16` ed helper per la lunghezza in unità di codice UTF-16 |
| **`vacuum_into_api`** | `mode`, `spec` | Regole di lock/concorrenza di `VacuumMode` (`in_place`/`into`) e validazione di DB allegati/target in `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), flag di `SqliteApiValue` (`frombind`/`nochange`/`subtype`) e funzioni di accesso `sqlite3_value_*` |
| **`value_dup_api`** | `handle`, `registry` | Tracciamento del ciclo di vita in `DupHandle` e controlli anti-double-free per `sqlite3_value_dup`/`sqlite3_value_free` in `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | Codici di tipo SQL in `MemKind`, bitmap di proprietà `MEM_*` mutuamente esclusive e guardie di reset/coerenza in `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Invarianti strutturali puri per ordinamento/riempimento dei B-tree, layout dell'intestazione SQLite, semantica di join/aggregazione, reticoli di tag VDBE e ripristino WAL |
| **`version_api`** | `identity`, `compile_option`, `engine` | Formattazione numerica/testuale in `LibVersion`, `OptionRegistry` insensibile a maiuscole/minuscole e facciate `sqlite3_libversion`/`compileoption_*` |
| **`vfs_api`** | `entry`, `registry` | Corrispondenza di ricerca in `VfsEntry` e `register`/`find`/`unregister` con promozione del VFS predefinito in `VfsApiRegistry` |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), regioni da 32 KiB e validazione dei lock `SQLITE_SHM_*` a 8 slot |
| **`view_variants_api`** | `scope`, `spec` | Regole di persistenza di `ViewScope` (`main`/`temp`/`attached`) e specifiche di alias di colonna/IF NOT EXISTS in `ViewSpec` |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) e idoneità a `SELECT *`/PK in `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Ricerca per singolo vincolo in `CollationTable` e funzioni di accesso `sqlite3_vtab_collation` / fallback `BINARY` |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` da `bHandle`) e stato di dispatch `sqlite3_vtab_in` in `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Idoneità degli slot obbligatori in `VtabModuleMethodSet`, rilevamento eponimo e controlli di coerenza di `iVersion` 1–4 |
| **`wal2_mode_api`** | `slot`, `engine` | Ruoli a doppio slot in `WalSlot` (`wal-0`/`wal-1`) e rotazione a singolo scrittore e checkpointing in `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | Dimensioni delle intestazioni WAL 32B/24B, magic LE/BE, dimensioni di pagina potenza di due, controlli dei frame di commit e corrispondenza dei salt |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` e `CheckpointPlan` passo per passo |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Sargabilità di `TermOp`, regole di ambito/uguaglianza di join con bitset di cursore in `WhereTerm` e statistiche dei termini in `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Aritmetica `logest` a virgola fissa (`from_int`/`mul`/`div`/`add`) e selezione di costo/cardinalità/dominanza in `WhereLoop` |
| **`win32_vfs_paths`** | `kind`, `prefix` | `PathKind` Win32 (`drive_absolute`/`unc`/`device`/...) e decisioni di prefisso `\\?\` / `\\?\UNC\` per `MAX_PATH` (`>260`) |
| **`window_partition_api`** | `boundary`, `runner` | Confronto delle chiavi di partizione in `BoundaryVerdict` (`first`/`continue`/`boundary`) e tracciamento di righe/partizioni in `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) e controlli di buona formazione di vincoli/pushdown in `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | `MatrixAffinity` SQLite §3.1 (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), regole STRICT, priorità di coercizione e `classify` insensibile a maiuscole/minuscole |
| **`alter_table_api`** | `restriction` | Tassonomia `Rejection` per `ALTER TABLE` (`classify_add_column`/`classify_drop_column`) relativa a restrizioni PK/UNIQUE/NOT NULL/FK/viste |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, controlli sui nomi riservati `main`/`temp`, limiti di schema e ricerca insensibile a maiuscole/minuscole in `AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Round-trip dei codici di `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`), ciclo di vita degli slot e rifiuto in fase di prepare in `AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | Limiti v1 a 32 bit / v2 a 64 bit in `BindBlobSpec` e codici di stato `sqlite3_bind_blob` (`0`/`25`/`21`/`18`) e `bound_size` in `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` e ricerche di conteggio/nome/indice in base 1 in `ParamTable` |
| **`bind_text_v2`** | `spec`, `engine` | Validazione del conteggio pari di byte UTF-8/UTF-16 in `BindTextSpec` e binding degli slot e rifiuti di `sqlite3_bind_text` in `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | Validazione degli intervalli v1/v2 in `ZeroBlobSpec`, clamping dei valori v1 negativi a blob vuoti e `ZeroBlobBindEngine` vincolato da `LimitBudget` |
| **`bitvec_api`** | `node`, `bitvec` | Soglie `NodeKind` da 512 byte/4096 bit (`leaf`/`hash`/`internal`), densità di `Bitvec` e promozione a 126 elementi |
| **`bitvec_test_api`** | `bitvec`, `harness` | `PagerBitmap` arrotondata al byte (`get`/`set`/`clear`/`reset`) e harness di test `TestOp` con contatori di duplicati/mancate corrispondenze/popolazione |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | Predicati `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) e controlli di overflow e invarianti strutturali in `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | Flag `SQLITE_CHANGESETAPPLY_*` (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` e `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Codici wire di `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) e `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Consumo di intervalli inclusivi in base 1 in `FrameRange` e transizioni di stato, arretrato e rapporto di avanzamento in `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) e passaggi di verifica dei byte riservati e di `SQLITE_FCNTL_CKSM_FILE` in `CksmEngine` |
| **`client_data`** | `registry` | Slot di handle denominati per connessione in `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` e `close` |
| **`collation_policy_api`** | `policy`, `compare` | Regole `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) e `compare` a livello di byte con case-folding ASCII e rimozione degli spazi finali |
| **`column_origin`** | `info`, `engine` | Controlli sulle espressioni derivate in `ColumnOriginInfo` e funzioni di accesso `sqlite3_column_{database,table,origin,decltype}` in `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | Conteggi di byte e unità di codice LE/BE in `U16ColumnView` e funzioni di accesso `sqlite3_column_text16`/`sqlite3_column_bytes16` in `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | Macchina a stati `CommitPhase` e commit a due fasi (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), rollback e reset in `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) e ricerca dei flag `SQLITE_*` insensibile a maiuscole/minuscole |
| **`create_table_default_cols`** | `implicit`, `infer` | Regole implicite per gli alias `rowid`/`_rowid_`/`oid`, inferenza delle colonne in `CREATE TABLE ... AS SELECT` e disambiguazione `_N` |
| **`cross_db_ref_api`** | `reference`, `resolver` | Controlli di qualificazione/schema riservato in `CrossDbTableRef` e risoluzione `main → temp → attached` in `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, intestazione/delimitatore/virgolette) e inferenza `infer_schema` per `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | Flag a maschera di bit `BTREE_*` (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) e codici `CursorHint` (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Controlli di null/puntatore in `FileObjectHandle` e ricerca `sqlite3_database_file_object` per schema in `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | Metadati degli schemi `main`/`temp`/allegati in `DbHandle` e funzioni di accesso `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` |
| **`db_release_memory_api`** | `lookaside`, `engine` | Allocazione/svuotamento di slab a dimensione fissa in `Lookaside` e recupero di lookaside e cache delle pagine `sqlite3_db_release_memory` in `DbReleaseEngine` |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Controlli su pagina 1/NULL in `DbPageRow` e verdetti di scrittura in sola lettura, pagina 1 con writable-schema e transazione attiva in `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | Controlli sulla struttura `CREATE` in `DeclarationText` e cache di accettazione/rifiuto `sqlite3_declare_vtab` in `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | Lunghezze di `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) e regole su letterali vs espressioni in `ADD COLUMN` in `DefaultForm` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Tempistica per istruzione vs commit in `FkMode` (`IMMEDIATE`/differibile) e sicurezza al commit delle violazioni pendenti/risolte in `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Round-trip di `BindDestructorKind` (`SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom`) e conteggi delle invocazioni in `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) e `resolve` per fallback da identificatore a stringa legacy (rifiutando `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | Deduplicazione in `KeepList`, `recommended_safe_keep` e partizionamento mantieni/rimuovi di `build_plan` in `DropPlan` |
| **`eqp_node_emitter`** | `node`, `render` | Profondità sicura rispetto ai cicli e query sui figli in `EqpNode`/`EqpTree`, oltre a `render_line`/`render_all` indentati con `\|--` |
| **`exec_row_callback`** | `row`, `verdict` | Controlli di arità/correttezza in `ExecCallbackRow` e mappatura dei valori di ritorno diversi da zero su `SQLITE_ABORT` (`4`) in `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`, `formatter` | Builder a otto colonne `ExplainOpcodeRow` (`p1`–`p5`, commento opzionale) e `format_row` per shell separato da pipe |
| **`expr_const_folding`** | `level`, `classify` | Reticolo di estremo inferiore (meet lattice) a quattro livelli `ConstLevel` (`variable`..`compile_const`), limitazione per funzioni deterministiche e hoisting dal ciclo di righe |
| **`expr_decorrelation`** | `position`, `eligibility` | Forme semi-join/anti-semi-join/scalari in `SubqueryPosition` e idoneità di `classify` in `ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | Marcatura di `ExprKey` (`column`/`expression`) e classificazione di indici semplici, misti e puramente di espressione in `ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | Tassonomia dei 32 operatori `ExprOp`, 11 livelli di precedenza SQLite (`1..11`) e associatività `left`/`right`/`non` |
| **`extended_codes`** | `state`, `engine` | Commutatore `ExtendedCodeState` e mascheramento sul codice primario a 8 bit rispetto al pass-through del codice completo in `sqlite3_extended_result_codes`/`project_code` |

#### Cataloghi dei flag VFS e cataloghi a singolo file `a..c` {#vfs-flags-and-a-c-catalogues}

| Gruppo | Cataloghi coperti | Superficie |
| --- | --- | --- |
| **Flag VFS L0** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, classi di dimensione di scrittura atomica `SQLITE_IOCAP_*`, transizioni §7.4 di `SQLITE_LOCK_*`, `SQLITE_SHM_*` a 8 slot / arrotondamento a 32 KiB e maschere di bit `SQLITE_SYNC_*` |
| **Aggregazioni, binding e filtri di Bloom** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | Slot di `sqlite3_aggregate_context`, hook `xStep`/`xFinal`/`xValue`/`xInverse`, `AUTOINCREMENT` monotonico, validazione degli handle di backup, API di conteggio/indice/nome/distruttore di puntatore/azzeramento dei parametri ed euristiche FPR di Bloom |
| **Bilanciamento B-tree, operazioni di seek e backoff busy** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 invarianti B-tree, selezione della strategia `balance_quick`/`deeper`/`nonroot`, inversioni di seek `EQ`/`GE`/`LE`/`GT`/`LT`, sequenza di retry busy a 12 passi e filtri della tabella virtuale `carray()` |
| **Gate e dimensionamento PRAGMA** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | `application_id` BE all'offset 68, regola di DB vuoto per `auto_vacuum`, gate del planner `automatic_index`, `cache_size` in KiB (`-2000`) / pagine, folding ASCII di `LIKE`, `SQLITE_CORRUPT` in `cell_size_check` e disponibilità di `compile_options` |
| **Espressioni SQL, colonne e conflitti** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | `BETWEEN`/`CHECK` (`275`) a tre valori, forme di `CASE`, `char`/`unicode`/`hex`/`unhex`, coercizioni di conteggio/decltype/origine/tipo di colonna, `UNION`/`INTERSECT`/`EXCEPT`, salto dei NULL in `concat_ws` e azioni `ON CONFLICT` |

#### Cataloghi a singolo file `d..j` {#d-j-single-file-catalogues}

| Gruppo | Cataloghi coperti | Superficie |
| --- | --- | --- |
| **Introspezione della connessione, errori e rilascio della memoria** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | Fasi di `sqlite3_data_count`, `cacheflush` delle pagine sporche, nomi di file dello schema e motivi di sola lettura, rilascio della memoria per connessione, guardie di scrittura `dbpage`, 13 codici `SQLITE_DBSTATUS_*`, offset in byte degli errori e tabelle `errstr`, e durate di vita di `sql`/`expanded_sql`/`normalized_sql` |
| **Gate PRAGMA, modalità journal e vacuum incrementale** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | Rilevamento delle modifiche di `data_version`, gating al commit di `foreign_keys` / `defer_foreign_keys`, frammentazione e suggerimenti di vacuum di `freelist_count`, guardie di passo di `incremental_vacuum(N)`, sei profili `journal_mode`, pianificazione delle transizioni con lock esclusivo e troncamento di `journal_size_limit` |
| **DDL/DML, chiavi esterne, viste e verbi di conflitto** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | Parser di tipi dichiarati `(N, M)` con saturazione >19 cifre, keep-set di `sqlite3_drop_modules`, controlli `DROP VIEW [IF EXISTS]`, ordinamento di scrittura trigger/FK in 7 fasi, righe di `PRAGMA foreign_key_check` e verbi di conflitto `INSERT OR` (`1..5`) |
| **Espressioni, suggerimenti del planner, letterali e hashing di identificatori** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Unità e modificatori data/ora, affinità di espressione §4.2 e precedenza di `COLLATE`, strategie di materializzazione per sottoquery `IN`, classificazione dei letterali REAL vs INTEGER, `HashTable` case-insensitive, suggerimenti `INDEXED BY`/`NOT INDEXED` e maschere di bit dei suggerimenti di scansione |
| **Funzioni SQL, aggregati JSON, FTS5 e tabelle virtuali** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | Specificatori `%q`/`%Q` di `printf`/`format`, 13 callback ausiliarie FTS5 e rendering delle occorrenze di `offsets()`, valori predefiniti/direzioni di `generate_series`, riduzioni di intervallo per prefisso di `LIKE`/`GLOB`, `iif()` a tre valori e accumulatori `json_group_array`/`json_group_object` di sottotipo `'J'` |

#### Cataloghi a singolo file `j..r` {#j-r-single-file-catalogues}

| Gruppo | Cataloghi coperti | Superficie |
| --- | --- | --- |
| **JSON1, parole chiave, operatori SQL ed helper NULL/numerici** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | Regole JSON merge-patch RFC 7396, walker a 8 colonne `json_each`/`json_tree`, 147 parole chiave SQLite, validazione `LIKE ESCAPE`, guardie di overflow `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, coercizioni di affinità NUMERIC e parsing di letterali decimali/`0x`/`0b`/scientifici |
| **Collation, ordinamento, lunghezze in byte e funzioni integrate PRNG** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | Folding ASCII `NOCASE` e suddivisione della politica ICU, larghezze seriali di `octet_length()` (incluso `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` e limiti di indice di colonna, flusso auto-seed/reseed di `sqlite3_randomness` e clamping di `random()`/`randomblob(n)` |
| **Gate PRAGMA, commutatori e politiche di durabilità** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | Riscritture di ridenominazione di `legacy_alter_table`, formato di schema `1..4`, `locking_mode` WAL-senza-SHM e commutazioni pigre, `analysis_limit`, commutazioni differite di `foreign_keys`, maschere di bit `optimize`, gate `SQLITE_READONLY` (`8`) di `query_only`, `synchronous` `OFF`..`EXTRA` e regole WAL di `read_uncommitted` |
| **Memoria, cache delle pagine, mmap, pacing del backup e write-back** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Pool lookaside separati piccoli/grandi, arrotondamento alla dimensione di pagina e tetti di `mmap_size`, pacing/ETA di `sqlite3_backup_step`, dimensionamento di `cache_size` a `-2000` KiB, controlli di potenza di due su `page_count` (`512..65536`) e budget di write-back asincrono a token-bucket |
| **Flag open/prepare, mutex, tick di avanzamento e modalità di sola lettura** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 classi `SQLITE_MUTEX_*`, 11 flag `SQLITE_OPEN_*` e controlli di conflitto, walker della coda SQL di commenti/spazi bianchi multi-istruzione, flag di pinning `SQLITE_PREPARE_*`, tick di `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 codici estesi `SQLITE_READONLY_*` e risoluzione di fallback `-shm` in sola lettura |

#### Cataloghi a singolo file `r..z` {#r-z-single-file-catalogues}

| Gruppo | Cataloghi coperti | Superficie |
| --- | --- | --- |
| **Trigger, PRAGMA, durabilità e impostazioni temp/WAL** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Gate di profondità dei trigger ricorsivi e `SQLITE_TOOBIG` (`18`), invalidazione dello schema-cookie `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), rischi di `synchronous` in WAL/rollback, risoluzione di `temp_store`, migrazioni di `user_version` all'offset 60, piani di troncamento di `VACUUM` e `wal_autocheckpoint` a 1000 frame |
| **Ciclo di vita delle istruzioni, scanstatus, telemetria e stato delle transazioni** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 opcode `SQLITE_SCANSTAT_*` e 9 `SQLITE_STMTSTATUS_*`, sonde `stmt_busy`/`expired`/`isexplain`/`readonly`, classi errno POSIX/Windows, contatori delle modifiche a 64 bit con saturazione a 32 bit, maschere `SQLITE_TRACE_*`, upgrade di `txn_state` multi-schema e ambiti di `update_hook` |
| **Planner, statistiche, sottoquery, sorter e sottoprogrammi VDBE** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | Immagini pre/post di `RETURNING`, scansioni inverse `ASC`/`DESC`, passaggi di spill e merge per sorter K-way, righe e blob `sqlite_stat1`/`sqlite_stat4`, bilanciamento yield/resume delle coroutine, strategie di appiattimento/materializzazione/coroutine, fattori di blocco del troncamento `DELETE`, appiattimento di `UNION ALL` e stack dei sottoprogrammi VDBE |
| **Valori, codifica, builder, funzioni SQL e parametri URI** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | Hook `regexp(pat, subj)`, sottotipi `'J'`/`'B'` e `SUBTYPE_NOCHANGE`, tipi seriali dei record `0..13+`, builder `sqlite3_str` UTF-8/`TOOBIG`, `string_agg`, parsing rigoroso di `Int64` e parametri URI, `unixepoch()`, validazione UTF-8 secondo RFC 3629, tag di audit `frombind` e corrispondenza tipizzata di `value_pointer` |
| **Configurazione C-API, autorizzazione, snapshot, clock/PRNG VFS e zeroblob** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 codici di azione dell'authorizer, wrapper deprecati per shared-cache e soft-heap, confronti dei salt sugli snapshot WAL, 20 commutatori `SQLITE_DBCONFIG_*` (`1000..1019`), formattazione della versione `3045002`, `xCurrentTimeInt64`/`xRandomness`/`xSleep` del VFS e regioni di materializzazione `zeroblob` |
| **Protocolli di tabelle virtuali, opcode di controllo file e barriere SHM** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 operazioni `SQLITE_INDEX_CONSTRAINT_*`, modalità `DISTINCT` `0..3`, `vtab_in_first`/`_next` in streaming, decisioni di salto di `vtab_nochange`, overload di `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, classificazione di `xUpdate`, 40 opcode `SQLITE_FCNTL_*` e barriere `xShmBarrier` con `MoSeqCst` |

## Osservabilità {#observability}

`core.database.sqlite.native.observability` fornisce primitive di telemetria autonome distribuite su quattro moduli: `metric` (`MetricObsCounter`, `MetricObsGauge` e `MetricObsHistogram` suddiviso in bucket di latenza con conteggi cumulativi e stime dei quantili), `registry` (`MetricRegistry` e `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` e `SqliteOtlpExporter` tramite `otlp_export`) e `span` (`TraceCtx`, `TracingSpan` e `BufferingSink`). L'emissione automatica di span `core.tracing` e i contatori `core.metrics` lungo L0–L7 non sono ancora collegati ai percorsi di esecuzione del motore.

## Inventario dei cataloghi {#catalogue-inventory}

Oltre agli otto livelli di esecuzione, loom include un ampio insieme di
moduli *catalogo* — definizioni puramente di dati e predicati della superficie
di SQLite. Ciascun catalogo codifica una funzionalità nota (un pragma, un punto
di ingresso C-API, una funzione SQL integrata o una famiglia di opcode) come tipi
somma tipizzati, classificatori e helper puri, in modo che i livelli planner,
VDBE e API possano citarli direttamente e le suite di conformità possano fissare
codici e valori predefiniti concreti.

I cataloghi sono organizzati per argomento:

| Argomento | Moduli rappresentativi |
|-----------|------------------------|
| **Superficie C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **Operatori SQL e funzioni integrate** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Interfacce di tabelle virtuali** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Primitive di Planner e VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Interni di Pager, WAL e B-tree** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Session, changeset e RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **Estensioni JSON1, FTS5 e R-tree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Codifica, valori e collation** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **Superficie DDL e DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Diagnostica e introspezione** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **API aggiuntive e cataloghi runtime** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

Il builder di stringhe SQLite conta i byte. Se un'aggiunta superasse il suo limite, il builder mantiene il contenuto precedente e segnala `SQLITE_TOOBIG`. Ulteriori aggiunte preservano tale errore fino a `reset`. Questo vale sia per le aggiunte di testo sia per i singoli byte ripetuti.

Usare `finish_bytes` per assumere la proprietà della lista di byte, inclusi NUL incorporati o UTF-8 non valido. Usare `finish` per leggere un risultato testuale. Convalida i byte accumulati e restituisce `FErr(SQLITE_MISMATCH)` per UTF-8 non valido.

## Inventario dei file per livello {#layer-by-layer-file-inventory}

| Livello | Elementi principali |
|---------|---------------------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Convenzioni di denominazione {#naming-conventions}

Gli autori dei cataloghi seguono una disciplina di denominazione piccola ma
rigorosa che mantiene pulito il grafo delle importazioni e previene
l'oscuramento accidentale dei tipi della stdlib:

1. **Nomi riservati — non riutilizzare mai come tipo di catalogo.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, oltre ai costruttori di
   variante `Ok`, `Err`, `Some`, `None`. Un `public type Result is | RNull | RText`
   all'interno di un catalogo oscura silenziosamente `core.Result<T, E>` per
   qualsiasi modulo fratello che li importi entrambi, e il messaggio di errore
   a valle è "Unknown variant constructor 'Ok'. Available variants: [RNull, RText]" —
   facile da non notare. Usare un nome con prefisso di progetto come
   `JournalSizeResult`, `OctetLengthResult`, `CacheflushResult`.
2. **Nomi di modulo — al singolare, snake_case, ≤ 24 caratteri.** Preferire
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`) quando il modulo rispecchia una superficie
   C-API, oppure `<feature>_<piece>` (`json_group_array_fn`,
   `wal_frame_layout`) quando rispecchia una funzionalità.
3. **Varianti — con prefisso di dominio.** Un'enum `Mode` che può coesistere
   con un altro `Mode` di un modulo fratello riceve varianti con prefisso:
   `LmNormal` / `LmExclusive` per `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` per `journal_mode_pragma_api.JournalMode`.
4. **Nome del sottomodulo `mod_`** quando il nome naturale (`mod`,
   `module`, `iter`, `next`) entra in collisione con una parola chiave Verum o
   con un protocollo della stdlib — vedi `concat_ws_fn.fn_`, `format_fn.spec_`.

Una barriera di controllo percorre l'albero dei cataloghi a ogni esecuzione CI
e fallisce quando viene ridefinito qualsiasi nome riservato.

## Compilazione e copertura {#build-coverage}

| Superficie | Copertura |
|------------|-----------|
| Cataloghi / superficie tipizzata | Moduli di catalogo tipizzati su tutti gli 8 livelli del motore coperti da verifiche `@test: typecheck-pass` |
| Test di conformità a runtime | Verifiche smoke a runtime che coprono `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr` e `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Corpus differenziale rispetto a C-SQLite | Fixture SQL cross-implementazione (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) confrontate con C-SQLite di riferimento |
| Benchmark prestazionali | Suite di macro benchmark per query su database |
| Verifica | `@verify` verifica gli invarianti di bilanciamento B-tree e header WAL |

## Igiene di compilazione {#build-hygiene}

Due barriere di controllo CI applicano gli invarianti più critici:

1. **Igiene dei nomi.** Una barriera di controllo CI percorre
   `core/database/sqlite/native/` e fallisce quando un catalogo definisce
   `public type X is …` per qualsiasi nome in
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err, Some, None}` —
   risiedono tutti nella stdlib e vengono oscurati silenziosamente se ridefiniti.

2. **Determinismo della codegen VBC.** Una barriera di controllo CI avvia due
   processi figli `vtest` su una fixture fissa e asserisce firme
   (exit code, stderr) identiche byte per byte. Il design a due processi è
   deliberato: ciascun figlio ottiene un seed di hash-table nuovo, quindi
   qualsiasi iterazione non ordinata appena introdotta nella pipeline di
   codegen fa fallire il test.

## Limitazioni note {#known-limitations}

* **Round-trip multi-pagina del pager** — `memdb_pager_roundtrip.vr` è
  dichiarato `@test: typecheck-pass` anziché `run-*`: il round-trip
  multi-pagina non termina nel controllo registrato. Il type-checking ha
  richiesto meno di un secondo, ma l'esecuzione non ha prodotto alcun output
  entro tre minuti, inclusa la prima `print` in `main`. La causa rimane non
  identificata; ciò non stabilisce un collo di bottiglia del pager o della
  crescita delle collezioni.

  Un controllo separato `List<Byte>.push` da 512.000 elementi è stato
  completato in pochi secondi a una cifra. Riprodurre il confronto con:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Questi sono controlli registrati, non una garanzia prestazionale. Il controllo
  a pagina singola `page_roundtrip.vr` è stato completato; non stabilisce la
  copertura multi-pagina.

* **`PosixVfs`** — riesporta `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` supportato da `core.sys.common` e dai binding di piattaforma a syscall/`libSystem` (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` mantiene le regioni con tag di percorso nella memoria locale al processo; la condivisione `mmap` basata su file del sistema operativo del WAL-index tra processi indipendenti non è disponibile.

* **Parità di formato file con C-SQLite** — un harness diagnostico apre file
  SQLite 3.x tramite il percorso VFS, mentre la compatibilità completa
  end-to-end `parse_header → schema_walker → SELECT` su file SQLite esterni
  arbitrari è parziale.

* **Coercizione del parametro `&[T]` nell'interprete VBC** — quando si scrivono
  bridge di syscall di basso livello sotto il Livello 0, preferire `&Byte` +
  puntatori espliciti alla lunghezza rispetto a coercizioni di slice `&[Byte]`
  profondamente annidate qualora si presentino limiti di ricorsione.

* **Metodi di impl-block tra moduli della stdlib.** La funzione
  `compile_module_items_lenient` della codegen VBC può scartare silenziosamente
  i metodi di un impl-block i cui corpi fanno riferimento a funzioni di altri
  moduli che non sono nell'ambito al sito di chiamata. I metodi scartati
  emergono al caricamento del modulo come avvisi nella forma

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Soluzione alternativa: aggiungere il modulo mancante all'elenco `mount` del
  consumatore (ad esempio, `mount core.database.sqlite.native.l5_sql.{parse_one}`
  accanto a `mount core.database.sqlite.native.l7_api.*`).

## Vedi anche {#see-also}

- [`Loom — Approfondimento sul motore SQLite`](./database-sqlite-architecture) —
  analisi strato per strato dello stack a otto strati da L0 (VFS) fino a L7
  (API pubblica), i contratti effettivi trasportati da ciascun confine verso
  l'alto e la superficie dei cataloghi che affianca il motore.
- [`core.database.postgres`](./database-postgres) — driver PostgreSQL v3 in
  puro Verum: SCRAM-SHA-256, protocollo esteso, `PgTransaction` affine,
  cancellazione delle query, LISTEN/NOTIFY, streaming COPY.
- [`core.database.mysql`](./database-mysql) — driver a protocollo binario
  MySQL 8.0 in puro Verum: `caching_sha2_password`, istruzioni preparate
  COM_STMT_PREPARE, `MysqlTransaction` affine.
- [`stdlib/encoding`](/it/docs/stdlib/encoding) — dove risiede il codec varint.
- [`stdlib/runtime`](/it/docs/stdlib/runtime) — primitive dell'albero di
  supervisione utilizzate dall'attore pager.
- [`stdlib/mem`](/it/docs/stdlib/mem) — arena CBGR che supporta la cache delle pagine.
