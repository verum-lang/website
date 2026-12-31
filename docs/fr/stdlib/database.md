---
sidebar_position: 41
title: "core.database — Framework de base de données Spindle et SQLite natif (« loom »)"
description: "Spindle — le framework de base de données unifié multi-backends de Verum (SQLite, PostgreSQL, MySQL) avec protocoles indépendants des fournisseurs, transactions affines, mise en pool et moteur SQLite embarqué en pur Verum (« loom »)."
status: partial
status_detail: "Anneau 5 (domaine). Les suites communes arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff et types ainsi que sqlite/{error, pool, typed_database}, les suites des couches SQLite natives L0–L7 (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) et des sous-systèmes (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api), et les suites de protocole filaire, d'authentification, de codecs, de pool, typed_database, row, notify, de session, de connexion/COPY/typed-database asynchrones et de réplication logique MySQL/PostgreSQL disposent d'une couverture sous l'interpréteur dans core-tests/database ; les chemins réseau multi-backends en direct et la parité AOT native restent partiels."
locale: "fr"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/fr/docs/stdlib/database"
---

# `core.database` — Framework de base de données Spindle {#core-database-spindle-database-framework}

**Anneau 5 (`domain`) — Framework de base de données multi-backends unifié et moteur SQLite embarqué**

`core.database` est **Spindle**, le framework de base de données unifié
multi-backends de Verum. Il organise des protocoles indépendants des fournisseurs
et trois backends de base de données en pur Verum sous un même espace de noms :

| Module | Rôle | Guide dédié |
|---|---|---|
| `core.database.common` | Protocoles indépendants des fournisseurs (`Adapter`, `Connection`, `Transaction` affine, `Pool` avec le type associé `type Mode`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — à monter depuis les sous-modules `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Couvert ci-dessous |
| `core.database.sqlite` | Moteur SQLite 3.x embarqué en pur Verum (nom de code **loom**, sous `core.database.sqlite.native`) | [Loom — Exploration approfondie du moteur SQLite](./database-sqlite-architecture) |
| `core.database.postgres` | Pilote filaire PostgreSQL v3 en pur Verum (sans `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Pilote de protocole binaire MySQL 8 en pur Verum (sans `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

Cette page documente à la fois les abstractions multi-backends **Spindle**
(pools de connexions, descripteurs de capacités, nouvelles tentatives, migrations
et parité inter-fournisseurs) et l’API du moteur embarqué **loom**
(`core.database.sqlite.native`).

## Choisir un backend {#choosing-a-backend}

| Backend | Chemin d’import | Modèle de déploiement | Type d’erreur |
|---|---|---|---|
| **SQLite (« loom »)** | `core.database.sqlite` | Moteur embarqué en processus en pur Verum (zéro C / `libsqlite3`) | `SqliteApiDbError` (mappé vers `DbError` à la frontière Spindle) |
| **PostgreSQL** | `core.database.postgres` | Protocole filaire réseau PostgreSQL v3 (`PgAdapter` / `PgPool`, zéro `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Protocole binaire réseau MySQL 8 (zéro `libmysqlclient`) | `DbError` |
| **Code indépendant du backend** | `core.database.common.*` | Générique sur les protocoles `Adapter` / `Connection` / `Pool` | `DbError` |

## Démarrage rapide {#quick-start}

Ouvrez une base de données SQLite embarquée en mémoire (« loom ») avec les permissions DDL, créez une table, insérez une ligne et interrogez-la :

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

## Moteur SQLite embarqué (« loom ») {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` — nom de code **loom** — est la réimplémentation en
pur Verum de SQLite 3.x au sein de Spindle. Il n’embarque aucune ligne de code
C ; chaque couche, du système de fichiers virtuel à l’interpréteur VDBE, est
écrite en Verum, en s’appuyant sur l’allocateur par arène, l’environnement
d’exécution asynchrone et l’arbre de supervision de la bibliothèque standard pour
l’orchestration.

loom existe parce que l’implémentation C de SQLite suppose un environnement
monoprocessus de type POSIX — l’intégrer directement au sein de l’environnement
d’exécution Verum nous apporte :

- **Concurrence structurée.** Le gestionnaire de pages est un acteur supervisé
  par l’arbre de supervision de la bibliothèque standard ; le responsable des
  points de contrôle, l’écrivain WAL et les tâches de curseur s’exécutent sous
  les mêmes mécanismes de durée de vie que n’importe quel autre sous-système
  Verum.
- **Cache de pages soutenu par arène.** Les pages résident dans une arène CBGR
  dotée d’étiquettes d’époque générationnelles, de sorte qu’un curseur égaré
  après le redémarrage du gestionnaire de pages échoue en toute sécurité au lieu
  de renvoyer des octets périmés.
- **Invariants vérifiés automatiquement.** L’équilibrage des arbres B, les
  sommes de contrôle des en-têtes WAL et la cohérence des emplacements de page
  portent des contrats `@verify` que la couche SMT décharge au moment de la
  compilation.
- **Testabilité.** Un `MockVfs` doté d’injection de pannes repose sur le même
  `VfsProtocol` que le `PosixVfs` de production, faisant des tests par simulation
  déterministe (DST) face au vrai SQLite un mode de test de premier ordre.

## Architecture {#architecture}

La base de code est structurée de haut en bas en huit strates (de L0 — VFS
jusqu’à L7 — API publique) selon une règle unique : chaque couche ne dépend que
des couches inférieures. L’exploration approfondie dans
[`Loom — Exploration approfondie du moteur SQLite`](./database-sqlite-architecture)
détaille chaque couche individuellement ; le diagramme ci-dessous en offre une
vue d’ensemble.

```mermaid
flowchart TD
    L7["L7 API : Database, PreparedStatement, DbError"]
    L6["L6 Session : SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL : lexeur, analyseur, résolveur, planificateur, génération de code"]
    L4["L4 VDBE : VM bytecode SSA à registres"]
    L3["L3 Arbre B : curseurs, disposition des pages, équilibrage"]
    L2["L2 Enregistrement : varint, affinité de type, collation"]
    L1["L1 Pager : acteur, cache de pages, WAL + journal de restauration"]
    L0["L0 VFS : VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Axes orthogonaux :

| Axe | Préoccupation |
|-----|---------------|
| **S** — Supervision | Arbre de supervision sur le gestionnaire de pages + le responsable des points de contrôle ; propagation des défaillances via `core.runtime.supervisor` |
| **O** — Observabilité | Spans `core.tracing` autour de chaque couche ; compteurs / histogrammes `core.metrics` |
| **V** — Vérification | Raffinements `@verify` + invariants arbre B / WAL déchargés par SMT |
| **T** — Tests | Tests par simulation déterministe (DST), fuzzing et vérifications différentielles contre C-SQLite |

## Réutilisation de la bibliothèque standard {#stdlib-reuse}

loom n’est explicitement *pas* un silo autonome. Il utilise :

| Primitive de la bibliothèque standard | Emplacement |
|--------------------------------------|-------------|
| `core.encoding.varint` | Encodage varint SQLite (en-têtes d’enregistrement, rowids) |
| `core.collections.list`, `core.collections.map` | Tampons de pages possédés, stockage de lignes et recherche par numéro de page dans le cache du gestionnaire de pages |
| `core.sys.common` + `core.sys.{linux, darwin, windows}` spécifiques à la plateforme | E/S de fichiers plateforme, verrous consultatifs et `fsync` / `fdatasync` dans `l0_vfs` |
| `core.database.sqlite.native.observability` | `MetricRegistry` intégré et exportateur au format JSON-lines |

## Ouverture d’une base de données {#opening-a-database}

`Database.from_connection(connection)` prend possession d’une `SqliteNativeConnection`
ouverte, en préservant son mode d’accès et toute transaction active.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Trois niveaux de capacité — lecture seule / lecture-écriture / admin (DDL).
    // Le DDL (`CREATE TABLE`) requiert `open_admin()` (`ConnectionMode.CmAdmin`).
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

### Niveaux de capacité {#capability-levels}

| Mode | Peut SELECT | Peut INSERT / UPDATE / DELETE | Peut CREATE / DROP / ALTER |
|------|-------------|-------------------------------|----------------------------|
| `ConnectionMode.CmRead` | Oui | — | — |
| `ConnectionMode.CmWrite` | Oui | Oui | — |
| `ConnectionMode.CmAdmin` | Oui | Oui | Oui |

Tenter une opération DDL (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`) sans
`CmAdmin` échoue avant l’exécution VDBE avec `SqliteApiDbError.DbAuthDenied` ;
les tentatives d’écriture sur des connexions `CmRead` sont rejetées lors de la
réécriture (`publish_rows`) avec `SqliteApiDbError.DbReadonly` avant que toute
mutation de ligne ne soit validée.

## L7 — API publique {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Descripteur de transaction affine — voir la section Transaction ci-dessous.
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

    public fn close(self);                                        // consommation affine
}
```

### `Transaction` affine {#affine-transaction}

`SqliteTransaction` est déclaré `affine` : il autorise **au plus une utilisation
consommatrice**. La déclaration n’impose pas la consommation avant la sortie de
portée. `linear` ou `@must_consume` exprime l’obligation locale de consommation
plus stricte ; ces descripteurs de transaction n’ont ni l’un ni l’autre. Voir
[linéarité](/fr/docs/language/linearity).

Les appelants doivent explicitement terminer une transaction ouverte manuellement
avec `commit_tx` ou `rollback_tx` et gérer l’erreur retournée. Il s’agit d’une
exigence d’utilisation de l’API, non d’une garantie déduite de `affine`. Un retour
anticipé, une panique ou une annulation peut contourner l’appel terminal.
L’annulation automatique et le nettoyage des ressources sur ces chemins ne sont
pas garantis pour les deux backends d’exécution. Consommer un jeton ne prouve pas
non plus que l’opération de base de données a réussi : un appel terminal peut
retourner une erreur après avoir pris possession du jeton.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // instantané de profondeur tx pour vérification de cohérence
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Défense en profondeur : `commit_tx` vérifie la profondeur de transaction de la
connexion (pilotée par chaque équivalent côté serveur de `ReadyForQuery`) et
refuse de s’exécuter si un point de sauvegarde a été laissé pendant — remontant
`DbMisuse(...)` plutôt que de corrompre l’état de la transaction.

### Transactions délimitées {#scoped-transactions}

`Database.with_transaction(work)` prend possession d’une connexion ouverte et la
retourne accompagnée du résultat. Elle démarre une transaction différée.
`with_transaction_immediate(work)` démarre une transaction immédiate. Si une
transaction est déjà ouverte, l’appelant reçoit la même connexion et une erreur
`DbMisuse`. La transaction précédemment ouverte reste active.

Implémentez `SqliteTransactionWork`, déclarez son type associé `Output`, et
implémentez `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`.
Le résultat peut transporter des données possédées ou une référence fournie par
l’appelant qui survit à la transaction.

Pendant `run`, `session.execute(&sql)` exécute du SQL sur la connexion d’origine.
`session.query_all(&sql)` lit des lignes possédées, et `session.inspect(observer)`
prête la base de données à un observateur synchrone retournant
`Result<(), SqliteApiDbError>`. L’opération englobante détient le contrôle de la
transaction. Émettre `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` ou `RELEASE` via
`session.execute` retourne `DbMisuse`.

Une session de transaction se ferme avant que la connexion ne soit retournée.
Une session conservée retourne `DbMisuse` lors d’une utilisation ultérieure. Un
résultat `Ok` valide les lignes modifiées. Une erreur de validation est retournée
à l’appelant. Un résultat `Err` annule les modifications de lignes et préserve
l’erreur issue de l’opération. Les modifications de schéma telles que
`CREATE TABLE` survivent à une annulation dans le catalogue en mémoire de la
connexion native.

Ce rappel crée une table et enregistre un paiement. L’appelant utilise la
connexion retournée pour lire le montant validé de `41`.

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

### Sauvegarde en ligne {#online-backup}

`backup_to_path_in_one_go` copie les pages SQLite validées, ferme la destination
et rouvre le fichier achevé. Elle retourne un `Database` ouvert ou une erreur
provenant de la copie, de la finalisation, de la fermeture ou de la réouverture.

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

Pour une copie bornée, `backup_init_to_path(&source, path)` ouvre la destination.
`backup_init_into(&source, destination)` accepte une base de données existante
accessible en écriture. La `BackupSession` affine retournée possède cette
destination. Passez la même connexion source à chaque appel à `backup_step`.
Utilisez `from_n_pages(n)` pour demander un lot. Zéro ne demande aucun travail
et une valeur négative demande toutes les pages restantes. `session.page_count()`
et `session.remaining()` indiquent la progression en pages.

Une dernière étape réussie écrit les pages préparées, redimensionne la
destination à l’étendue de la source, vérifie sa taille physique et applique la
politique de synchronisation configurée sur la destination. Elle retourne
`BoDone` après ces opérations. Un échec d’E/S retourne `BoFailed`.
`backup_finish` et `backup_abandon` transfèrent tous deux la destination possédée
à l’appelant. Une session interrompue peut contenir des pages partielles. Son
fichier reste verrouillé en mode exclusif jusqu’à la fermeture de la destination
retournée. `Database.close()` vide les pages en attente et libère le descripteur
sous-jacent. Elle retourne unit. Un échec d’E/S lors de la finalisation peut
laisser la destination partiellement écrite.

Les fonctions auxiliaires d’ouverture de fichier utilisent des pages de 4096 octets.
La source doit utiliser la journalisation par restauration (rollback journal) et
la taille de page de son en-tête doit correspondre au gestionnaire de pages.
Utilisez le même chemin que celui utilisé par SQLite pour chaque base de données
et ses journaux. Un lot détient un verrou SQLite partagé sur la source. Entre
deux lots, une modification du nombre de pages ou du compteur de changements de
l’en-tête SQLite redémarre la copie, y compris lors d’une validation qui conserve
la même taille de fichier. La destination détient un verrou SQLite exclusif de
l’initialisation jusqu’à la synchronisation finale. Un verrou conflictuel, une
transaction source active ou un gestionnaire de pages sale retourne `DbBusy` à
l’initialisation.

L’opération refuse une source ou une destination présentant un fichier `-journal`
ou `-wal` adjacent, y compris les journaux conservés après un plantage.
Effectuez la récupération complète avec SQLite avant de copier. Une source en
mode WAL et des modifications SQL détenues dans le catalogue en mémoire ou le
stockage de lignes de la connexion retournent également `DbUnsupported`. Une
copie dont la source et la destination désignent le même fichier retourne
`DbMisuse`.

### Hooks au niveau de la connexion {#connection-level-hooks}

Huit surfaces d’observation (`commit` / `rollback` / `update` / `pre_update` /
`authorizer` / `busy` / `progress` / `trace`) se branchent via des fonctions
libres dans `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`,
`set_authorizer`, `set_busy_handler`, `set_progress_handler`, `set_trace_hook`).
Le dernier abonné l’emporte.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` se déclenche *avant* que la connexion ne finalise le `COMMIT` ;
`CdAbort(msg)` le transforme en `ROLLBACK` forcé. Le hook de mise à jour se
déclenche depuis les opcodes VDBE L4 Insert / Update / Delete — le journal des
mutations est capturé par exécution de programme et rejoué par le pont de
réécriture L6 afin que les abonnés voient des tuples `(op, schema, table, rowid)`
pour chaque mutation de ligne validée.

### Surface PRAGMA typée {#typed-pragma-surface}

Un `db.execute("PRAGMA cache_size = 1000")` brut fonctionne mais perd la sûreté
de typage — les noms mal orthographiés (`cach_size`) restent silencieusement sans
effet dans SQLite en C. La surface typée utilise l’énumération `PragmaKind` afin
que les fautes de frappe soient des *erreurs de compilation* :

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

La surface générique (`pragma_get` / `pragma_set`) retourne / accepte
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }` pour les
appelants devant manipuler la valeur de manière abstraite (pilote CLI, REPL,
rejeu de journal d’audit).

`pragmas.dispatch.execute` accepte également une `PragmaConfig` en mémoire. Elle
résout les noms sans tenir compte de la casse et accepte soit un registre
assigné, soit un argument entre parenthèses. La lecture de `pragma_list`
retourne les noms figurant dans le même catalogue utilisé pour la recherche.
Les valeurs invalides retournent `PrError` et préservent le réglage précédent.
Par exemple, `page_size` accepte les puissances de deux de 512 à 65536. Les
opérations nécessitant des données de page ou de schéma, dont `integrity_check`,
retournent `PrError` à ce point d’entrée.

### Entrées/sorties BLOB incrémentales {#incremental-blob-i-o}

Ouvrez un descripteur sur une cellule BLOB ou TEXT dans une table à rowid. Les
lectures copient la plage d’octets demandée. Les écritures préservent le type de
stockage et la longueur d’origine en octets. Une écriture TEXT qui produirait de
l’UTF-8 invalide retourne `DbDataTypeMismatch` et laisse la cellule intacte.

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

`blob_bytes` retourne la taille enregistrée à l’ouverture. Une opération vide
vérifie le descripteur, le décalage et la permission d’écriture. Un échec de
`blob_reopen` invalide le descripteur. Le stockage natif de lignes identifie
les lignes par position : fermez donc les descripteurs avant de supprimer ou de
réordonner des lignes dans la table.

### Mise en cache des identifiants de requêtes compilées {#caching-compiled-statement-ids}

Le module `core.database.sqlite.native.stmt_cache.cache` fournit
`StatementCache<P>` aux appelants qui attribuent des identifiants entiers aux
requêtes compilées. Créez-en un avec `cache_new(capacity, lru())`, `lfu()` ou
`fifo()` depuis le module frère `policy`. Le cache possède la politique fournie.
Pour choisir une politique à l’exécution, passez `borrow_policy(policy)` avec un
`&dyn EvictionPolicy` actif.

`insert` et `lookup` prennent un texte SQL et un horodatage monotone en
nanosecondes. Un succès met à jour l’horodatage et le compteur de réutilisations
de l’entrée. L’insertion d’une clé équivalente remplace son identifiant de
programme et comptabilise une réutilisation. LRU évince l’horodatage le plus
ancien. LFU évince l’entrée la moins utilisée et départage les ex æquo par
horodatage. FIFO sélectionne selon l’ordre d’insertion. Une politique
personnalisée peut inspecter `evictable()`, `use_count()` et `last_used_ns()`
sur chaque candidat. Un cache plein retourne `CeNoSpace` si la politique refuse
d’évincer ou sélectionne une entrée épinglée ou hors plage.

`pin` protège une entrée contre les évictions et `clear_unpinned()`.
`stats_snapshot()` rapporte les succès, les échecs, les évictions, le nombre
d’entrées épinglées et la capacité. `CacheKey.positional_parameter_count()` et
`named_parameter_count()` rapportent le nombre d’occurrences de marqueurs
anonymes et le nombre de paramètres nommés distincts.

### Lecture des occurrences FTS5 {#reading-fts5-postings}

Le module `core.database.sqlite.native.fts5.index` accepte des occurrences via
`InvertedIndex.add_posting(term, posting(rowid, column, position))`. `flush()`
déplace le dictionnaire de termes courant dans un segment L0. Un appel
ultérieur à `lookup(&term)` fusionne les occurrences correspondantes depuis chaque
segment et le tampon actif par ordre croissant d’identifiant de ligne, de
colonne et de position de jeton. `PostingList.get(index)` retourne une
occurrence optionnelle dotée de ces trois coordonnées. `term_frequency()` compte
les occurrences et `unique_rowids()` compte les identifiants de ligne signés
distincts.

Les modules frères complètent le pipeline FTS5 en mémoire : `fts5.tokenizer`
fournit les tokenizers `simple`, `unicode61`, `porter` et `trigram` ;
`fts5.query.{ast, parser, executor, ranker}` analyse les requêtes booléennes
(`AND`/`OR`/`NOT`), de phrase entre guillemets et `NEAR`, les exécute sur un
`InvertedIndex` et classe les lignes correspondantes avec BM25
(`bm25_default()` utilise `k1 = 1.2`, `b = 0.75`) ; `fts5.merger` calcule les
décisions de compactage LSM sur les niveaux `L0`–`L3` ; et `fts5.helpers`
fournit le formatage de texte `highlight` et `snippet`.

### Façade d’adaptateur Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` adapte les descripteurs de transaction
explicites, la sauvegarde en ligne (`backup_init` / `backup_step` /
`backup_finish` / `backup_to_path`), les hooks et les PRAGMA à
`core.database.common.error.DbError`. Utilisez `begin_tx`, `commit_tx` et
`rollback_tx` sur l’adaptateur, et utilisez directement
`core.database.sqlite.native.l7_api.Database` pour les travaux transactionnels
délimités et les opérations BLOB incrémentales (`blob_*`).

### Pools de connexions et libération {#connection-pools-and-release}

`SqlitePool`, `PgPool` et `MysqlPool` possèdent leurs configurations
d’adaptateur. `launch` valide les limites et ouvre le nombre minimal configuré
de connexions. Un minimum de zéro diffère la première tentative de connexion
jusqu’à `acquire`. Lorsqu’un adaptateur retourne une erreur d’ouverture, le pool
la transmet à l’appelant. Un `ConnectionPool<C>` personnalisé prend une fabrique
synchrone.

Un appel `acquire` réussi retourne un `PooledConnection<C>` affine doté d’un
nouvel identifiant d’emprunt. Sa connexion et son arène voyagent ensemble.
Restituer un emprunt sain rend la même connexion disponible pour réutilisation,
y compris les modifications effectuées via `conn_mut()`.

Les deux méthodes de libération consomment l’emprunt. Choisissez son sort sur
chaque chemin de retour, y compris en cas d’erreur.

| Appel | Comportement après acquisition du verrou du pool | Limites |
|---|---|---|
| `release_healthy()` | Réinitialise l’arène de connexion, remet la connexion et l’arène en file d’attente, décrémente le compteur d’emprunts, puis notifie un appelant en attente. | L’appelant fournit le verdict de santé ; cet appel n’effectue aucun contrôle de santé. |
| `release_discard(reason)` | Détruit l’arène, abandonne la valeur de connexion, décrémente le compteur d’emprunts, puis notifie un appelant en attente. | Il n’existe aucun appel explicite de fermeture du fournisseur ; rejeter la valeur ne prouve pas que ses ressources sous-jacentes ont été fermées. |

Les deux méthodes retournent `()`. Un verrou empoisonné empêche la mise à jour
de la file d’attente et des compteurs. Une sortie de portée, une panique ou une
annulation peut laisser un emprunt en suspens. Arrêtez les nouvelles
acquisitions avant d’appeler `drain`. Il attend les emprunts en cours jusqu’à
l’échéance et détruit les arènes des connexions inactives. Le nettoyage des
connexions du fournisseur dépend du type de connexion.

`pool.stats()` retourne un `PoolStatsSnapshot`. Son champ `idle` compte les
connexions garées. `in_use` compte les connexions empruntées et les
réservations dont la fabrique est encore en train d’ouvrir une connexion. `total`
est leur somme. `total_acquired` compte les emprunts réussis, `total_timeouts`
compte les expirations de délai d’acquisition, et `total_errors` compte les
échecs d’appel à la fabrique. Chaque libération saine incrémente
`total_arena_resets`. Un verrou de pool empoisonné produit un instantané dont les
sept champs valent zéro. [Pool de connexions](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` est une représentation protocolaire
affine distincte. Elle fournit un constructeur et des accesseurs, mais aucune
implémentation de `release`, `with_connection` ou `Drop`. Ce n’est pas le
descripteur concret retourné par ces pools synchrones.

Les pools asynchrones PostgreSQL et MySQL utilisent des gardes affines
différentes : `AsyncPgPoolGuard` et `AsyncMysqlPoolGuard`. Leur `release().await`
explicite tente un envoi sur canal ; leurs corps `Drop` déclarés tentent un
`try_send` non bloquant. Tous deux ignorent le résultat de l’envoi, et aucun
n’accepte de verdict de santé ou de rejet. Ces implémentations n’établissent ni
un retour réussi ni un minutage correct du destructeur entre l’exécution
interprétée et l’exécution native, en particulier en cas de panique ou
d’annulation. Consultez les chemins de libération dans
`core/database/common/pool_impl.vr`, `core/database/postgres/async_pool.vr` et
`core/database/mysql/async_pool.vr` pour connaître le comportement au niveau du
code source.

### Observation des transferts COPY {#observing-copy-transfers}

Les écrivains de transfert en masse PostgreSQL COPY et MySQL exposent un
`CopyMetricsSnapshot`. Ses méthodes `chunks_sent()` et `bytes_sent()` comptent
les écritures réussies. `cancellations()` rapporte les événements d’annulation.
`last_write_us()` retourne l’instant de la dernière écriture en microsecondes
depuis l’époque Unix, avec zéro à l’initialisation.
`CopyMetrics.clone()` partage les compteurs actifs. Un instantané contient des
nombres copiés et conserve ses valeurs pendant que le transfert se poursuit.
Chaque compteur est échantillonné indépendamment durant les écritures
concurrentes. `microseconds_since_last_write()` retourne `-1` avant la première
écriture et borne le temps écoulé à zéro si l’horloge système a reculé.

### Nouvelle tentative d’une opération de base de données {#retrying-a-database-operation}

Utilisez `run_with_retry_sync(policy, body)` pour une opération qui peut être
réexécutée sans danger. Le corps retourne `Result<R, DbError>`. L’exécuteur
retourne le premier succès, ou l’erreur d’origine lorsque
`DbError.is_retryable()` vaut faux ou que le budget de tentatives est épuisé.
`RetryPolicy.default()` autorise cinq tentatives, la première incluse,
`aggressive()` en autorise dix, et `disabled()` exécute le corps une seule
fois. [Politique de nouvelle tentative](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Chaque nouvelle tentative tire un délai entre zéro et le plafond exponentiel
courant. `policy.with_seed(seed)` reproduit les mêmes délais à chaque exécution.
Une graine nulle sélectionne la séquence par défaut. L’exécuteur synchrone
attend avant la tentative suivante. L’exécuteur asynchrone `run_with_retry`
accepte le même corps et attend le temporisateur avec `await`. Les variantes
`run_with_retry_inspect_sync` et `run_with_retry_inspect` appellent un
observateur avant chaque nouvelle tentative avec le numéro de la tentative
échouée (à partir de un), le message d’erreur et le délai sélectionné en
millisecondes. [Exécuteurs de nouvelles tentatives](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Dimensionnement adaptatif du pool {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` démarre à une
connexion par processeur, avec un minimum d’une. Le plafond par défaut vaut deux
fois la taille initiale, borné à `Int.MAX`. Transmettez les latences
d’acquisition en millisecondes à `record_acquire_latency`. Après avoir observé
une latence positive, `tick()` compare la latence lissée à la latence minimale
enregistrée. Un écart inférieur à 3 ms augmente la recommandation d’une unité et
un écart supérieur à 6 ms la réduit d’une unité. Les valeurs de 3 à 6 ms inclus
maintiennent la taille courante. `resize_count()` compte les changements de la
taille recommandée. [Configuration du dimensionnement](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Superviseur de pool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Compilation des prédicats de raffinement en SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` traduit les prédicats de raffinement
structurés de Verum (`RefinementPredicate`) en corps de clauses SQL `CHECK`
spécifiques à chaque dialecte pour un DDL de défense en profondeur sous
PostgreSQL, MySQL et SQLite.

Construisez des prédicats à l’aide de constructeurs concis (`int_range`,
`int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`,
`len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`,
`all`, `any`, `not_`) et abaissez-les avec `to_check_sql(&pred, &col, adapter)`
ou `to_check_sql_for_column(&pred, &col, nullable, adapter)` :

- **Normalisation** : les prédicats triviaux (`RpTrue`, `all([])` vide ou
  `or_null(RpTrue)`) retournent `Maybe.None` afin que les appelants omettent les
  clauses `CHECK ()` vides ; les intervalles inversés (`lo > hi`) et les
  ensembles `one_of_*` vides se réduisent à `FALSE` ; un `int_range(v, v)`
  dégénéré se contracte en `= v`.
- **Nullabilité** : `to_check_sql_for_column` retire l’enveloppe externe
  `or_null(...)` lorsque `nullable` vaut `false`, de sorte que les colonnes non
  nullables n’émettent pas de branches `IS NULL OR (...)` redondantes.
- **Règles de dialecte** : PostgreSQL et SQLite entourent les identifiants de
  colonnes de guillemets doubles (`"col"`), tandis que MySQL utilise des accents
  graves (`` `col` ``) ; les fonctions de longueur s’abaissent en `char_length`
  (PostgreSQL), `CHAR_LENGTH` (MySQL) et `length` (SQLite) ; les prédicats
  d’expression régulière émettent `~` sous PostgreSQL et `REGEXP` sous MySQL (en
  doublant les barres obliques inverses dans les littéraux de chaîne) ainsi que
  sous SQLite.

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

[Génération de code CHECK](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Descripteurs de pool typés par capacité {#capability-typed-pool-handles}

`Database<P, C>` conserve un pool partagé de type `P`. Son marqueur `C`
sélectionne les méthodes d’adaptateur qu’un gestionnaire peut appeler.
L’adaptateur emprunte le pool sous-jacent pour l’emprunt de connexion. Les
applications peuvent inspecter le marqueur via `capability_name()` et les
drapeaux d’exécution via `capabilities().has(flag)`.

Utilisez `SqliteConnection.query_all(&sql)` pour lire toutes les lignes dans
l’ordre des résultats. `query_first(&sql)` s’arrête après la première ligne et
retourne une liste vide lorsque la requête n’en produit aucune. Les deux
méthodes acceptent une référence de connexion partagée. Elles lisent les
résultats de `SELECT` et les PRAGMA du catalogue. Une écriture soumise via l’une
ou l’autre de ces méthodes de requête retourne le code SQLSTATE `25006`. Utilisez
`SqliteConnection.execute` pour les modifications.

Montez les protocoles d’opération depuis `core.database.sqlite` lorsque vous
utilisez un `Database<SqlitePool, C>`. Le marqueur `C` détermine quelles
opérations le descripteur peut appeler.

| Protocole | Capacité requise | Opérations |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Une requête réussie avec zéro ligne retourne une liste vide depuis `query_rows`
et `Maybe.None` depuis `query_first`. Chaque transaction détient un emprunt de
pool jusqu’à ce que `commit()` ou `rollback()` consomme son
`SqliteTxScope<SqlitePool>`. Une base de données SQLite anonyme en mémoire
appartient à une seule connexion. Un pool avec un maximum d’une connexion
préserve ses tables d’une libération saine à l’autre. Rejeter cette connexion
amène l’emprunt suivant à ouvrir une nouvelle base de données.
[Connexion SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Opérations SQLite en pool](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Un descripteur admin peut se restreindre à un accès lecture/écriture/transaction
ou lecture seule. Il peut aussi déléguer explicitement COPY. Le descripteur
`DbCopy` résultant porte READ, WRITE et COPY. Il peut se restreindre à `DbRead`.
Un descripteur de notification PostgreSQL porte READ et NOTIFY. Créez-en un à
partir d’un pool avec `notify_database_from_pool`. Le serveur de base de données
applique les privilèges du rôle authentifié pour le texte SQL envoyé par une
méthode. [Descripteur de base de données](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Marqueurs de capacité](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Instantanés de catalogue {#catalog-snapshots}

PostgreSQL et MySQL exposent `introspect_schema(conn, schema)` dans le module
`introspect` de chaque adaptateur. Le résultat est un
`core.database.common.schema.SchemaSnapshot`. Utilisez `snapshot.table("", name)`
pour rechercher une table dans le schéma par défaut capturé, ou passez
explicitement un nom de schéma. `schema_diff.diff(before, after)` retourne une
liste ordonnée de changements et laisse les deux instantanés d’entrée
disponibles pour l’appelant.

Les clés étrangères composites conservent chaque colonne locale appariée à sa
colonne référencée correspondante. L’adaptateur PostgreSQL lit ces paires dans
l’ordre de la contrainte, y compris lorsque la clé étrangère nomme les colonnes
référencées dans un ordre différent de celui de l’index unique.

SQLite expose `introspect(&conn)` (empruntant `&SqliteConnection`) dans `core.database.sqlite.introspect`. Il
lit la version du moteur depuis `sqlite_version()` et vérifie la classe de
stockage ainsi que la position des champs du catalogue. Une version manquante,
une ligne mal formée ou une table connue sans métadonnées de colonnes retourne
une erreur de base de données. Le moteur SQL natif ne génère pas de lignes pour
les PRAGMA du catalogue, si bien qu’un instantané complet du schéma SQLite en
direct est indisponible.

### Entrées du journal de migration {#migration-journal-entries}

Le protocole indépendant des fournisseurs `MigrationStore` dans
`core.database.common.migrations.store` prend possession de la `JournalEntry`
passée à `upsert_entry(entry)` et `execute_step(sql, entry)`. Un adaptateur
peut conserver la ligne dans son journal une fois l’appel terminé. L’instruction
passée à `execute_step` est un `&Text` partagé. L’exécuteur l’emprunte au plan
de migration pour les étapes d’avancement comme pour celles d’annulation.

L’adaptateur SQLite natif signale `migration_atomicity_unavailable` avant
d’exécuter une étape transactionnelle car les modifications de schéma survivent
à une annulation. Avec `transactional` défini à `false`, il exécute le SQL puis
écrit l’entrée de journal. Un échec SQL porte le code `migration_sql` et le
diagnostic SQLite sous-jacent.

### Surface de parité Postgres et MySQL {#postgres-mysql-parity-surface}

Les mêmes motifs architecturaux s’étendent aux autres backends :

| Capacité | SQLite | Postgres | MySQL |
|---|---|---|---|
| Transaction affine | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Annulation de requête | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / flux de réplication | `(pas d’équivalent)` | `listen` / `notify` / `take_notifications` | Diffusion binlog (`BinlogConfig`, `connect_binlog_async`) |
| Ingestion en masse | `(lot transactionnel)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Requêtes préparées | `prepare` | protocole étendu | `prepare` / `execute_prepared` |
| Sauvegarde en ligne | `backup_*` | `(pg_basebackup — côté serveur)` | `(mysqldump — côté serveur)` |
| Hooks | commit / rollback / update | `(réplication logique — serveur)` | `(binlog — serveur)` |
| Pragma typé | `pragma_*` | `(pas d’équivalent)` | `(pas d’équivalent)` |
| E/S BLOB | `blob_*` | valeurs bytea (objets volumineux indisponibles) | BLOB serveur |

### `SqliteApiDbError` — type somme étiqueté de style SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Deux types d’erreur différents coexistent sous ce module et la différence compte
lors d’un `match`. Celui-ci appartient à loom, dans
`core.database.sqlite.native.l7_api`, et se nomme **`SqliteApiDbError`**. Le
type `DbError` INTER-ADAPTATEURS (`core/database/common/error.vr`) est un
tout autre type somme — `ConnectionFailed`, `QueryFailed`, `DecodeFailed`,
`EncodeFailed`, `TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — et c’est celui qu’un adaptateur Postgres ou MySQL
lève.

Les adaptateurs peuvent construire un `DbError.QueryFailed` avec un `SqlState`
issu de `SqlState.parse`, qui accepte cinq lettres ASCII majuscules ou chiffres.
`state.code()` emprunte le texte validé. Pour une erreur propre au fournisseur,
`AdapterSpecific.new(adapter, code, message, retryable)` enregistre le code et
le message de diagnostic propres à l’adaptateur. Ses accesseurs `code()` et
`message()` empruntent ces valeurs. Les messages des fournisseurs peuvent
contenir des détails du serveur.

L’adaptateur SQLite préserve le message natif pour `IOERR` et `CANTOPEN`. Tous
deux produisent un `DbError.Adapter` non réessayable. Une contention de verrou
(`BUSY` ou `LOCKED`) autorise une nouvelle tentative. Une instruction
interrompue produit `DbError.Cancelled`, et un échec de contrainte porte le code
SQLSTATE `23000`.

Les services peuvent utiliser `DbError.is_retryable()` pour les décisions de
nouvelle tentative et `as_constraint_violation()` pour les échecs de contrainte
structurés. La violation retournée expose `kind()` et `detected_at()`, ainsi que
`column()` et `predicate()` optionnels. Un raffinement côté client fournit sa
colonne et son prédicat. Une violation côté serveur dérive son genre depuis
SQLSTATE et peut fournir un nom de contrainte entre guillemets dans
`predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // contention de verrou ; réessayer
    | DbLocked                     // verrou détenu par une autre transaction
    | DbOutOfMemory
    | DbReadonly                   // tentative d'écriture sur connexion en lecture seule
    | DbInterrupted                // annulation par l'utilisateur
    | DbIoError(Text)              // défaillance VFS sous-jacente
    | DbCorrupt(Text)              // violation de somme de contrôle de page / de format
    | DbFull                       // disque plein
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // violation du contrat d'API (bogue appelable)
    | DbAuthDenied
    | DbBindRange(Int)             // indice de paramètre hors plage
    | DbNotADatabase
    | DbCompileError(CompileError) // analyseur / résolveur / planificateur
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // fonctionnalité SQL non prise en charge
```

La correspondance entre les erreurs L6 et `SqliteApiDbError` est assurée par
`db_error_from_conn` — `ConnectionError.NotWritable` de L6 devient `DbReadonly`,
`NotAdmin` devient `DbAuthDenied`, et ainsi de suite. Les erreurs d’exécution
VDBE de plus bas niveau sont encapsulées sous `DbStmtError`.

### Correspondance entre `DbError` et les réponses HTTP (Weft) {#dberror-into-response}

`core.database.common.into_response` implémente `core.net.weft.error.IntoResponse` pour `DbError` afin que les gestionnaires HTTP retournent des réponses cohérentes et sûres pour le public sans exposer le texte SQL brut, les codes fournisseur ni les détails internes du serveur. Les violations de contraintes issues à la fois des raffinements côté client (`RefinementViolated`) et des codes serveur SQLSTATE `22xxx`/`23xxx` prévalent sur la table générique des catégories :

| Classification `DbError` | Statut HTTP | Corps de la réponse |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, `QueryFailed` / `Adapter` réessayable) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, `QueryFailed` / `Adapter` non réessayable) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Résumé `DbError.message()` sûr pour le public |

Montez `core.database.common.into_response.*` aux côtés de `core.net.weft.error.IntoResponse` lors de la conversion de valeurs `DbError` à travers des frontières génériques `IntoResponse`. [Pont de réponse HTTP](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — système de fichiers virtuel {#l0-virtual-filesystem}

Le protocole `VfsProtocol` abstrait le stockage ; le code de production et le
code de test s’adressent à cette surface de manière uniforme.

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

Chaque fournisseur déclare son type associé `File`. Les enregistrements partagés
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` et `ShmLockFlags` exposent
leurs champs afin que les fournisseurs puissent lire les requêtes et signaler
leurs capacités. `VfsError` expose `kind` et `message` pour permettre aux
appelants de gérer les défaillances de stockage. `flags_default`, `flags_rwc`,
`flags_ro`, `sync_default`, `sync_full` et `device_flags_default` fournissent
les valeurs initiales correspondantes.

| Backend | Rôle |
|---------|------|
| `MemDbVfs` | Purement en mémoire pour les bases `:memory:` et les exécutions DST |
| `MockVfs` | Injection de pannes — `inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()` — pour les tests de déterminisme |
| `PosixVfs` | Backend Linux / macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`) ; `open` + `pread` + `pwrite` + `fsync` + verrouillage consultatif POSIX |
| `Win32Vfs` | Backend Windows (`@cfg(target_os = "windows")` dans `l0_vfs/win32_vfs.vr`) ; VFS synchrone basé sur les descripteurs de fichiers Windows réexportant `file_vfs.{FileVfs, DatabaseFile}` |

### Verrouillage SQLite à cinq états {#five-state-sqlite-locking}

La machine à états de verrouillage au niveau fichier de SQLite est modélisée dans
`core.database.sqlite.native.l0_vfs.locking` :

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (lecture)
    Shared --> Reserved: acquire_reserved (intention d'écriture)
    Reserved --> Pending: acquire_pending (attente d'exclusivité)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`, `SHARED_SIZE` correspondent aux
constantes de décalage en octets de la spécification du format de fichier
SQLite afin que la disposition sur disque reste compatible en aller-retour avec
C-SQLite.

## L1 — gestionnaire de pages (acteur) {#l1-pager-actor}

Le gestionnaire de pages possède le cache de pages et le journal WAL / de
restauration. Il s’exécute comme un acteur supervisé — chaque opération read /
write / `begin_tx` / `commit` transite par une boîte aux lettres typée, ce qui
signifie :

- Les lecteurs concurrents partagent un instantané via le WAL sans blocage.
- Une requête mal formée ne fait jamais paniquer l’acteur — des vérifications
  d’invariants s’exécutent avant la validation de la mutation.
- La création de points de contrôle s’exécute sur son propre acteur frère ; la
  contre-pression passe par la taille de la boîte aux lettres de l’acteur, non
  par un mutex global.

## L2 — couche d’enregistrements {#l2-record-layer}

Enregistrements encodés en varint avec les règles de coercition d’« affinité de
type » de SQLite (`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). La collation est
enfichable via la structure d’enregistrement `Collation` (`CollationKind`,
`UserCollationFn` et `CollationRegistry`) ; `BINARY`, `NOCASE` et `RTRIM` sont
fournis directement.

## L4 — VDBE {#l4-vdbe}

La VDBE est une machine virtuelle à bytecode SSA à registres — la même machine
abstraite que celle utilisée par l’implémentation C de SQLite. Les programmes
compilés par L5 s’exécutent sur L4 via `PreparedStatement.step()`, qui retourne
l’une des variantes suivantes :

```verum
public type StepResult is
    | Done                              // instruction terminée
    | Row(reg_start: Int, n_cols: Int)  // début de ligne + nombre de colonnes ; appeler column(i) pour lire
    | Yield                             // suspension de coroutine (CTE récursive, déclencheurs)
    | ExecError(code: Int, msg: Text);  // code d'erreur SQLite étendu + message
```

Le pipeline SSA optionnel relève un programme à registres avec
`lift_vdbe_to_ssa(&program)`. Il retourne `Result<SsaProgram, Text>`. Un
programme réussi peut être optimisé ou passé à `lower_ssa_to_vdbe`. À un
branchement ou une boucle, une lecture de registre utilise la valeur provenant de
l’arête qui est effectivement entrée dans le bloc. Une lecture de registre avant
sa première écriture utilise sa valeur initiale issue de `VdbeState`. Les états
vierges initialisent les registres à `NULL` SQL, et `set_reg` peut fournir une
entrée explicite avant l’exécution. Le relèvement retourne une erreur avec
l’adresse de l’instruction lorsqu’il rencontre une opération non prise en charge,
comme une liaison de paramètre positionnel.

### Fonctions SQL intégrées et métadonnées de distribution {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` organise le catalogue des fonctions SQL intégrées de SQLite derrière une autorité unique de codes filaires (`builtins.registry`) et un répartiteur (`builtins.dispatch.eval_scalar`) :

| Module | Couverture |
| --- | --- |
| `builtins.registry` | Bijection de codes filaires `ScalarKind` (`kind_code` / `kind_from_code`), alias `kind_from_name` insensibles à la casse (`substring`, `power`, `ceiling`), validation `Arity` et taxonomie `AggregateKind` |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` acheminant les opcodes VDBE `ScalarFn` vers les familles chaîne, numérique, mathématique, métadonnées et date/heure (y compris l’inversion `KNotLike` et les erreurs de dépassement `KAbs` pour `Int64.MIN`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, `substr` indexé à 1, `trim`/`ltrim`/`rtrim` à 1 et 2 arguments, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (avec `ESCAPE`), `glob` et `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, fonctions scalaires `min_var`/`max_var`, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` et `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Fonctions mathématiques IEEE intégrées (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, trigonométriques, trigonométriques inverses, hyperboliques, `degrees`/`radians`) avec sémantique `RNull` en cas d’erreur de domaine |
| `builtins.aggregate_fns` et `builtins.window_fns` | Accumulateurs avec état pour `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG`, et fonctions de fenêtre sur cadre (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` et `builtins.meta_fns` | Conversions grégoriennes proleptiques `Calendar`/juliennes, analyse ISO-8601, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, modificateurs de date, `typeof_value`, chaînes de version et compteurs DML `MetaCtx` |
| `builtins.json_fns` et `builtins.json_path` | Analyse/validation/extraction JSON1 (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), grammaire de chemins (`parse_path`), mutateurs purs (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) et `apply_patch` selon la RFC 7396 |

Les métadonnées de compilation sœurs résident sous `core.database.sqlite.native.distribution` : `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, `feature_enabled`/`feature_lookup` insensibles à la casse, avec `ENABLE_LOAD_EXTENSION` désactivé par défaut) et `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — frontal SQL {#l5-sql-frontend}

Pipeline classique : lexeur → analyseur syntaxique → AST → résolveur (liaison de
noms + affinité de type) → planificateur (modèle de coût sur espace de recherche)
→ génération de code (bytecode VDBE). Surface SQL prise en charge :

| Catégorie | Surface |
|-----------|---------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (jointures, sous-requêtes, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Expressions | arithmétique, comparaison, `IS NULL`, `IN (…)`, `CASE … WHEN`, fonctions scalaires intégrées |

L’analyseur SQL natif accepte `ON CONFLICT … DO NOTHING` et
`ON CONFLICT … DO UPDATE SET …` dans un `INSERT`. Il préserve l’ordre des
clauses de conflit, leurs prédicats `WHERE` et des expressions telles que
`excluded.name`. L’exécution de l’une ou l’autre forme via la base de données
native retourne une erreur de planification avant toute modification de ligne.

Les fonctionnalités SQL étendues (CTE récursive, `WITHIN GROUP`, `OVER (…)`, FTS,
RTree) sont exposées via le catalogue `core.database.sqlite.native` — le moteur
reconnaît la forme des mots-clés et retourne un diagnostic structuré de
*fonctionnalité non prise en charge* afin que les appelants puissent le détecter
et se rabattre sur une solution de repli plutôt que de planter en milieu de
requête.

## L6 — session {#l6-session}

`SqliteNativeConnection` détient :

- le `SqliteFile` ouvert (via L0)
- le descripteur du gestionnaire de pages (référence d’acteur)
- un `SchemaCache` — catalogue en mémoire des tables / index / déclencheurs,
  mis à jour par le DDL
- l’état de transaction (`TxState` suivant `TxMode.TmAutocommit` / `TmDeferred` /
  `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` emprunte le SQL d’origine du programme compilé. Il
préserve les espaces blancs et les commentaires d’une réinitialisation de
requête à l’autre. SQLite résout chaque nom de table par rapport au catalogue de
la connexion lorsqu’il prépare une requête. Les lectures, insertions, mises à
jour et suppressions ciblent les lignes de cette table. Une requête composée
peut lire plusieurs tables sur la même connexion. Chaque requête préparée lit
un instantané des lignes en mémoire pour les racines de ses tables. Fermer ou
rouvrir un curseur préserve les modifications de la requête. Lorsqu’un écrivain
manuel atteint `StepResult.Done`, passez la requête à `Database.flush_statement`.
Elle retourne la requête en cas de succès. Une requête échouée laisse intactes
les lignes de la connexion. Si une autre requête a modifié la même racine,
préparez de nouveau l’écrivain à partir des dernières lignes.

L’API de transaction de la connexion restaure ses lignes en mémoire en cas
d’annulation et les conserve lors d’une validation. Le curseur en mémoire
identifie une ligne de table par sa position. La suppression d’une ligne
précédente peut modifier le ROWID rapporté pour la ligne.

### Fournisseurs de tables virtuelles {#virtual-table-providers}

Un fournisseur implémente `VirtualTable` depuis
`core.database.sqlite.native.vtabs.protocol`. Ses méthodes `create` et `connect`
retournent un `VtabSchema` décrivant les colonnes, leurs affinités et celles
qui sont cachées. Dans `best_index`, le fournisseur lit les contraintes et l’ordre
demandé depuis `IndexInfo` (à l’aide des utilitaires de `vtabs.index_info` :
`add_constraint`, `add_order_by`, `use_constraint`, `op_name` et
`count_usable`). Pour chaque contrainte qu’il accepte, il renseigne
l’entrée `constraint_usage` correspondante. Un `arg_slot` positif assigne un
argument indexé à partir de un à la méthode `filter` du curseur. Zéro laisse la
contrainte inutilisée. Ne définissez `omit` que lorsque le curseur applique
lui-même la contrainte.

`vtabs.registry` maintient les liaisons de modules par connexion
(`registry_with_builtins` pré-enregistre `dbstat`, `generate_series`,
`pragma_table_info`, `pragma_index_list`, `pragma_index_info`,
`pragma_foreign_key_list`, `json_each` et `json_tree`, et prend en charge la
recherche `find` insensible à la casse ainsi que l’enregistrement utilisateur
`register`). Les implémentations intégrées de tables virtuelles sont fournies
sous `core.database.sqlite.native.vtabs` : `generate_series` (séquences
d’entiers croissantes/décroissantes avec colonnes cachées `start`/`stop`/`step`),
`csv` (`parse_row_at`/`parse_all` conformes à la RFC-4180, `options_tsv`,
`infer_schema` prenant en compte l’en-tête et `CsvCursor`), `dbstat` (schéma et
curseur de statistiques par page), `json_each` (curseurs `json_each` sur les
enfants immédiats et `json_tree` récursifs), `pragma_table` (enveloppes de
schéma et de curseur pour les PRAGMA d’introspection), `rtree` (index spatial
en mémoire à N dimensions) et `fts5` (recherche plein texte à index inversé
multi-segments avec les tokenizers `simple`, `porter`, `unicode61` et `trigram`,
compactage par niveaux via `merger`, évaluation de requêtes `MATCH` avec
classement BM25, récupération DML par tombstones et assistants
`highlight`/`snippet`/`bm25_for_row`).

### Sous-systèmes d’exécution, de maintenance et de vérification de Loom {#loom-subsystems}

Des sous-systèmes autonomes supplémentaires en pur Verum sous `core.database.sqlite.native` couvrent la planification de requêtes, les vues, les statistiques, les déclencheurs, la sauvegarde en ligne, les contrôles d’intégrité, le compactage (vacuum), la répartition des hooks, la simulation déterministe et les tests différentiels :

| Sous-système | Modules | Surface |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | Modèles de coût `AccessMethod` (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, combinateurs de sélectivité `PredicateKind`, ordonnancement de jointures `greedy`/`dp_choose` et `ExplainBuilder` |
| **`views`** | `spec`, `store` | Métadonnées `ViewDef` (portée temporaire/schéma et arité explicite des alias de colonnes) et enregistrement par connexion dans `ViewStore` (`add` avec gestion de `IF NOT EXISTS`, `lookup`, `names` et `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | Tables de préfixes dupliqués `sqlite_stat1` (`Stat1Row`, `Stat1Table`), histogrammes d’échantillons cumulés `sqlite_stat4` (`Stat4Histogram`), machine à états multi-tables `AnalyzeEngine` et estimation de sélectivité `PredicateShape` (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (y compris les filtres de colonnes `UPDATE OF`), recherche et suppression dans `TriggerStore`, validation `OLD`/`NEW` de `RowBinding`, actions de conflit `RAISE(...)` et gardes de profondeur de récursion |
| **`backup`** | `state`, `policy`, `progress` | Machine à états de phases `BackupEngineHandle` (`Initialised` → `Streaming` → `Done`/`Failed`) avec retour arrière de relecture, implémentations de `ThrottlePolicy` (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`), ainsi que les instantanés ETA et le rendu `render` sur une seule ligne de `ProgressTracker` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Taxonomie `IntegrityError` à quinze variantes réparties en cinq catégories `ErrorClass`, filtrage `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), comptabilisation `IntegrityReport` et exécution par phases d’`IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Matrice d’autorisations `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), élagage LIFO de la liste libre via `IncrementalSession`, remappage de pointeurs de pages `Relocator` et machine à phases `Engine` de VACUUM complet |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), enregistrement de descripteurs par échange d’emplacement dans `HooksEngine` sur six sortes de hooks et répartition typée `HookCallbacks` sur l’ensemble des huit emplacements de hooks |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | `DstSeed` xoshiro256** reproductible, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (priorité de `FaultPowerLoss`), `DstGenerator`, `Oracle` de durabilité/atomicité, `DstHarness` et `bridge.drive` indépendant du stockage (mode rejeu d’exécution tant que l’injection de pannes VFS au niveau du gestionnaire de pages reste en cours) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | Définitions de configuration/mode `DifferentialCase`, instantanés de lignes et d’effets de bord `RunResult`, `compare` à quatre modes (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`) et résumés de divergence `DifferentialOracle` |
| **`auth`** | `action`, `decision`, `dispatch` | Formatage d’`AuthAction` et prédicats DML/DDL/méta/lecture, priorité d’`AuthDecision` (`Deny > Ignore > Allow`) et `Authorizer` avec les hooks intégrés `AllowAll`/`AuthReadOnly` |
| **`bind`** | `error`, `param`, `index`, `bindset` | Codes SQLite de `BindError`, `TypedParam` à six variantes (dont `TpZeroBlob`), déduplication d’emplacements `ParamIndex` à cinq formes et contrôle de liaison/réinitialisation/effacement dans `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | Rendu de littéraux SQL `ExportValue` et passerelle L6 `from_sql_value`, `dump_schema` ordonné par dépendances, émetteurs de lignes `DfInsert`/`DfCsv`/`DfJsonl` et `RestoreEngine` tenant compte des guillemets et des commentaires |
| **`uri`** | `decode`, `params`, `parser` | `percent_decode` conforme à la RFC 3986, fusion des paramètres de requête `UriOpenMode`/`CacheMode`/`UriParams` et analyse d’URI `file:` |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | Constantes SQLite `TextEncoding`, détection de BOM UTF-8/UTF-16LE/UTF-16BE et heuristiques d’encodage par octets nuls sans BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | `DatetimeInstant` à la milliseconde, conversions juliennes de Fliegel–Van Flandern, analyse/rendu ISO-8601, 14 modificateurs de date SQLite et formatage `strftime` |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | Forêts `QueryPlanTree`, tables d’opcodes `VdbeExplainTable` et formateurs `format_query_plan`/`format_vdbe` compatibles avec la CLI |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Sept plafonds `LimitDimension`, politiques `Permissive`/`SoftWarn`/`Strict`, `BreachJournal` et vérifications de quotas `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Échappement de littéraux SQL, expansion des paramètres `?` positionnels/numérotés (`sqlite3_expanded_sql`) et normalisation de requêtes pour le cache de plans (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag` et suivi par schéma `TxnEngine` sur l’ensemble des bases de données attachées |
| **`column`** | `spec`, `value`, `coerce`, `row` | Métadonnées `ColumnSpec`/`ColumnSpecList`, `ColumnValue` à cinq classes, coercitions SQLite `to_int64`/`to_double`/`to_text`/`to_blob` et accesseurs `ResultRow` |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Six variantes de `JournalMode` (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), prédicats de sûreté face aux pannes et de concurrence, et séquencement d’étapes `TransitionPlan` |
| **`lockfile`** | `region`, `state`, `transition` | Constantes de verrous par plage d’octets SQLite à 1 GiB (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), hiérarchie `LockState` à cinq états et dérivation de légalité/opérations `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | Correspondance `SqliteLogLevel` (`notice`/`warning`/`error`), filtres de seuil `LogSink` et répartition par tampon circulaire borné `LogEngine` (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Analyseur de complétude d’instructions SQL `sqlite3_complete_bytes` tenant compte des guillemets, des commentaires et de la profondeur de `CREATE TRIGGER ... BEGIN ... END;` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), détecteur de cycles DST `WaitForGraph`, `DbConnectionPool` LIFO estampillé ABA, `SnapshotTable` WAL et marqueurs `ThreadSafetyMode` |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | `NodeStatTable` par nœud de plan, `OpStatTable` par opcode, pile d’exécution `ProfileSession` et moteur de rendu texte `EXPLAIN ANALYZE` |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Générateur `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`) et `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | Compteurs de pic `StatusCounter`/`CounterPair` et télémétrie d’API C SQLite (`DbStatus`, `ProcessStatus`, `StmtStatus`) avec `read_and_reset` isolé |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | Lignes d’utilisation de pages d’arbre B (`DbStatTable`), ensembles de schéma `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` et `generate_series` en flux continu (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | Géométrie `BoundingBox` à N dimensions, MBB englobantes de nœuds feuilles/intérieurs `RNode`, `quadratic_split` de Guttman, insertion/recherche/suppression `RTree` et modes `RangeQuery` |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Codes `DistinctHint` de tables virtuelles, itérateurs `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`, `OnConflictAction` et `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | Taxonomies d’opcodes `SQLITE_CONFIG_*` et `SQLITE_DBCONFIG_*`, coercitions typées `ConfigValue` et portes de phase pré-initialisation/exécution/arrêt `ConfigEngine` |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | `BlobOpenMode` (`ro`/`rw`), codes `BlobError`, suivi des bornes/réouverture `BlobHandle` et validation lecture/écriture `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Dérivation du symbole par défaut `sqlite3_<stem>_init`, commutateurs indépendants niveau C / niveau SQL `LoadExtPolicy`, `AutoExtensionRegistry` et `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Étapes Resumable Bulk Update `RbuStage` (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), compteurs monotones `BpProgress`, résultats et descripteurs `Rbu` |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | Options `SQLITE_RECOVER_*` (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), compteurs `RecoveryStats`, résultats et descripteurs URI/rappel `Recover` |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | Sérialisation double copie sur 48 octets `WalIndexHeader`, tables page-vers-trame `HashGroup` de 8192 emplacements, suivi de niveau bas à 5 emplacements `ReaderMarks` et `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | Mutateurs de grammaire SQL, d’octets de format de fichier et de trames WAL (`Mutator`), `Corpus` à vieillissement et `CrashBucket` à déduplication par signature |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Table figée filaire/de noms VDBE `OpcodeKind`, dispositions d’emplacements `OperandShape`, `Effects` de pureté/DML/hissage et correspondance `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | Codes d’API C SQLite `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`) et `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Vecteurs de référence canoniques de format filaire pour les varints de 1 à 9 octets, les types de sérialisation d’enregistrements, les sommes de contrôle cumulatives WAL et les cellules feuilles/intérieures d’arbre B |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | Unités de cadre de fenêtre SQL (`ROWS`/`RANGE`/`GROUPS`), bornes, politiques `EXCLUDE`, validation `is_well_formed` et prédicats de chemin rapide sur partition entière |
| **`errors`** | `code`, `message`, `engine` | Empaquetage des codes primaires et `ExtendedCode` sur 32 bits (`ExtIoErrRead`/`Write`), décalages d’analyse / errno système `SqlErrorMessage` et accesseurs `sqlite3_err*` |
| **`changes`** | `counter`, `engine`, `snapshot` | `ChangeCounter` par connexion (lignes directes + auxiliaires, `last_insert_rowid`), enveloppes `sqlite3_changes*` 32/64 bits et deltas `ChangeSnapshot` |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, calendrier de temporisation progressive SQLite (`sleep_ns_for_attempt`) et remplacement de gestionnaire à emplacement unique `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`) et sémantique `SQLITE_BUSY` contre drainage `close_v2` de `CloseEngine` |
| **`deserialize`** | `flags`, `image`, `engine` | `FlagSet` `SQLITE_DESERIALIZE_*`, `DbImage` paginée indexée à 1, `SerializeEngine` avec remplissage par zéros et validation / priorité lecture seule de `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | Limites de tas souple/stricte `MemoryCounter`, enveloppes de réinitialisation `sqlite3_memory_used`/`highwater` et suivi des quotas de libération `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Calcul de fraction de pages libres `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`) et invocation de rappel `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Suivi de progression du nombre de pages `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`) et `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Étiquettes de pointeurs SQLite bien connues (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer` et `BindPointerEngine` indexé à 1 filtré par étiquette |
| **`changegroup`** | `group`, `ingest`, `outcome` | Suivi des tables/tailles `Changegroup` tenant compte du schéma, `IngestKind` (`IkBuffered`/`IkIterator`) et `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Prédicats de table de colonnes `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags` et `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Déclencheurs de seuil de pages `AutoCheckpoint` (1000 pages par défaut), calcul des trames restantes `CheckpointProgress` et `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Emplacements de descripteurs par argument `AuxRegistry`, variantes `FnResult` et `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | Descripteurs UTF-8/UTF-16/paresseux `CollationSpec`, `NeededHook`/`NeededOutcome` et vérifications d’encodage `validate` |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec` et contrôles `validate_n_arg` (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), métadonnées de colonnes/récursion `CteDefinition` et recherche/détection de doublons `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), enregistrements typés `ExecRow`/`ExecColumn` et `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | Codes/accès en écriture `FileCtrlOp` (`SQLITE_FCNTL_*`), `FileCtrlRequest` et cascade sur la chaîne VFS `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Dérivation de fichiers annexes `FilenameHandle` (`-journal`, `-wal`, `-mj`), `UriParameters` ordonnés et accesseurs `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Règles de préservation de liaison `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) et réduction d’erreur persistante du dernier step `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | Sentinelles NULL `OpaqueHandle` et `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) avec préservation de descripteur en cas d’OOM à limite stricte |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), capacité de tronc avec en-tête de 8 octets / emplacements de 4 octets (`max_leaves_in_trunk`) et géométrie `TrunkHeader` |
| **`fts5_api`** | `api`, `registration` | Filtrage de version de vtable `Fts5Api` (`iVersion >= 3` pour les tokenizers v2) et tables de tokenizers/fonctions auxiliaires `Fts5Registry` avec détection de doublons |
| **`fts5_ranking_api`** | `params`, `score` | Validation `Bm25Params` (`k1=1.2`, `b=0.75`) et calcul de score BM25 `idf_rank`, `term_score`, `accumulate` et `sqlite_polarity` inversé |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Portes de préservation/réordonnancement `JoinKind`, constructeurs ON/NATURAL `JoinAliasPair` et `JoinStrategy` (`JsLeftThenRightFillup` pour FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (`VIRTUAL` par défaut contre `STORED` consommant du disque) et éligibilité aux contraintes `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Stockage d’en-têtes/lignes `ResultMatrix` (cellules aplaties `(nRow + 1) * nColumn`) et validation d’arité `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | Classification `ExprRefKind` et `HavingClauseVerdict` (`classify`) rejetant les colonnes nues et les clauses HAVING non agrégées sans GROUP BY |
| **`hot_journal_detector`** | `signal`, `verdict` | Sondes `HotJournalSignal` et décisions de rejeu `HotJournalVerdict` à cinq états (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) |
| **`identifier_quote_api`** | `style`, `classify` | Règles d’échappement `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), délimiteurs `classify` et grammaire d’identifiants `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | Résolution ASC/DESC `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`), `compare_null_vs_val` et constructeurs de tri/collation `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), couverture/formatage `IndexDescriptor` et classement de planificateur `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) et amorçage idempotent de sous-systèmes `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Valeurs par défaut `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) et sondes exactes de dépassement `Int64` `add`/`sub`/`mul`/`div`/`neg` (y compris `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | Rangs de sévérité structurels/logiques `FindingKind` à huit variantes et accumulation de lignes `PRAGMA integrity_check` de `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Machine à états `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` et `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | `Deadline` monotone en nanosecondes (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) et pilote de ticks à déclenchement unique `DeadlineEngine` |
| **`io_methods`** | `method_set`, `version` | Jeux de capacités `sqlite3_io_methods` v1/v2/v3 (`supports_wal`, `supports_mmap`) et validation de cohérence `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), garde terminale `StmtCursor` et pilotes `step_once`/`collect_all` |
| **`journal_header_api`** | `constants`, `header` | Nombre magique d’en-tête de journal de rollback de 28 octets (`0xD9D505F920A163D7`), validation de tailles de secteur/page puissances de deux et sentinelle de longueur inconnue `0xFFFFFFFF` |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Cinq classes de pureté/sortie `JsonFnKind` et registre SQLite JSON1 `FnEntry` à 16 fonctions avec contrôles d’arité fixe/variadique |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` contre `json_tree` récursif), prédicats conteneur/scalaire `JsonTypeName` et métadonnées `WalkRow` à 8 colonnes |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`) et bonne formation de `JsonPath`, détection de jokers et portes de chemin concret |
| **`json_subtype`** | `tag`, `dispatch` | Étiquette de sous-type `'J'` (`0x4A`), quartets 4 bits `JsonbKind` (`0x0..0xF`) et règles de propagation/suppression de sous-type `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | Taxonomie de quartets `JsonbElementType` à 13 variantes et codec `Header` JSONB en ligne sur 1 octet / étendu sur 1-2-4-8 octets avec contrôles de charge utile vide |
| **`keyword_api`** | `table`, `engine` | Table stable des mots-clés SQLite en majuscules (`keywords`, `keyword_count`) et `sqlite3_keyword_check` insensible à la casse et borné par longueur |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), utilisabilité selon la position grammaticale et `find` insensible à la casse |
| **`limits_api`** | `category`, `budget` | Les 12 catégories `SQLITE_LIMIT_*`, plafonds `default_hard_max` et sémantique de consultation/abaissement/écrêtage `LimitBudget.sqlite3_limit` par connexion |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (120 Ko par défaut, mode à deux tailles, contrôles d’ajustement aux emplacements) et suivi du taux de succès, d’épuisement et des pics `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Plans de test ENOMEM déterministes (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) et compteur de pannes `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Indices `MetaSlot` d’en-tête de base de données (`0..7`, `15`), vérifications de format de schéma `WITHOUT ROWID` et prédicats `SchemaRow` / auto-index de `sqlite_schema` |
| **`math_fn_package`** | `kind`, `registry` | Sept groupes de fonctions mathématiques SQLite (`MathKind`) et registre `MathEntry` à 30 entrées avec recherche d’arité variadique de `log` |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Vérifications de viabilité `sqlite3_mem_methods` (`is_viable`/`missing_methods`), comptabilité `MemMethodStats` et `default_roundup` sur 8 octets |
| **`memdb_vfs_api`** | `policy`, `uri` | Plafonds de taille maximale et d’immuabilité `MemdbPolicy` (`fits`, `set_max_bytes`) et analyse du mode de cache des URI `:memory:` / `file:/memdb` de `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Écrêtage du plafond `SQLITE_MAX_MMAP_SIZE` de `MmapPolicy` et géométrie d’inclusion/chevauchement de décalages/plages de `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Onze codes SQLite `MutexClass`, règles de possession rapide contre récursive `MutexState` et `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) et vérifications de débogage `sqlite3_mutex_held` / `sqlite3_mutex_notheld` de `MutexAssertEngine` contre opérations nulles en production |
| **`next_stmt`** | `stmt_list`, `engine` | Registre d’instructions actives `StmtList` ordonné par insertion et parcours des instructions de connexion `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Sept variantes `Reason` de barrière de réordonnancement (`CROSS JOIN`, jointures externes, CTE matérialisés) et treillis de bits `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Validation `OpenV2Flags` des drapeaux `SQLITE_OPEN_*`, résolution `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) et résultats `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) et suivi idempotent des appels `sqlite3_os_init` / `sqlite3_os_end` par `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | Géométrie d’en-tête de page de débordement sur 4 octets (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) et décomptes de pages `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | Alignement `round_up` sur 8 octets pour `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) et prédicats d’allocation/emplacement supplémentaire `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Sept invariants de verrouillage/lecture/écriture `PagerState` et transitions `step` de `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Métadonnées de prédicat/arité `PartialIndexSpec` et classification `Applicability` trivaluée (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Drapeaux d’épinglage/salissure/éviction `PageSlot`, éviction/troncature LRU `PCache` et façade `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` |
| **`pcache_dirty_list`** | `state`, `list` | `DirtyState` à quatre états (`clean`/`dirty`/`writing`/`pinned`) et `touch`, `first_evictable` et comptage des vidages de la `DirtyList` MRU/LRU |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), viabilité `PcacheMethodSet` de `sqlite3_pcache_methods2` et `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Cinq classes de mutabilité `PragmaCategory` et table canonique des PRAGMA SQLite (`all_pragmas`, `find` insensible à la casse) |
| **`prefix_like_opt`** | `pattern`, `range` | Extraction de préfixe littéral `LIKE`/`GLOB` (`extract_prefix`, `is_pure_literal`) et bornes semi-ouvertes `[lo, hi)` de `PrefixRange` pour le planificateur |
| **`prepare`** | `flags`, `request`, `result` | Drapeaux v3 `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), requêtes `PrepareApiVersion` et assistants d’état `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), suivi des rowids et colonnes dans `PreupdateContext`, et gardes d’accès `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | Spécifications de conversion `printf` SQLite (`%q`/`%Q`/`%w`/`%z`), formatage borné `PrintfBuilder` et compteurs `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Initialisation `PrngSeed`, générateur de flot de clés déterministe `Arc4State` et tirages d’octets/int64 `PrngEngine` avec `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | Intervalles de N opcodes `ProgressHandler`, décisions d’interruption `ProgressTick` et comptabilisation des rappels d’opcodes VM dans `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Sortes de sous-requêtes/vues `PushdownTarget` et règles de planificateur `PushdownEligibility` bloquant `LIMIT`, les fonctions de fenêtrage ou `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | Catalogue `FlatteningRule` de 21 règles et préconditions `FlattenContext` conditionnant l’aplatissement de sous-requêtes dans la requête englobante |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) et décisions de remontée hors boucle d’invariants `HoistPlan` |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (vérifications d’opération nulle `zero`/`negative`/`positive`) et comptabilisation `drive` de réinitialisation de graine/remplissage dans `RandomnessEngine` |
| **`rebaser`** | `config`, `handle`, `outcome` | Configuration de charge utile de groupe de modifications `PriorRebase`, cycle de vie configure/note/release de `Rebaser` et codes d’état `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | Propriétés `TraversalMode` BFS/DFS et comptabilisation d’enfilement/défilement/consultation/pic `WorkQueue` pour les CTE récursives |
| **`release_memory_global`** | `request`, `engine` | Vérifications de budget d’octets `ReleaseRequest` et comptabilisation du pool récupérable `sqlite3_release_memory` dans `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), sortes scalaires/blob/zeroblob `ResultPayload` et emplacements de sous-type/écrasement `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | Projections `*`/colonne/rowid/expression `ReturningSpec`, cellules `ReturningRow` et émission de lignes à arité vérifiée `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Correspondance d’arité scalaire/tuple `RowShape`, opérateurs de comparaison sûrs vis-à-vis de NULL et d’ordre `CmpOp`, et logique trivaluée `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Capacités `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) et politiques d’allocation monotones/par rebalayage `scheme_for` |
| **`rtree_geom`** | `verdict`, `registration` | Prédicats d’élagage `RtreeVerdict` (`outside`/`partial`/`inside`) et rappels `GeomRegistry` dédupliqués par `(name, kind)` |
| **`rtree_index_info`** | `bbox`, `node` | Géométrie de bonne formation/intersection/étendue `RtreeBBox` à N dimensions et seuils de page de facteur de branchement/sous-remplissage/sur-remplissage des nœuds R-tree |
| **`savepoint_ops_api`** | `op`, `stack` | Prédicats `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) et sémantique de dépilement imbriqué `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | Taxonomie des champs `SQLITE_SCANSTAT_*`, correspondance de forme `FetchRequest`/`ScanValue` et réinitialisations de compteurs `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Règles de verrouillage/transition de `Phase` en sept phases (`init`..`done`/`failed`) et suivi d’avancement par ligne/index `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), identifiants d’application connus et `VersionEngine` en lecture seule/écriture |
| **`session_api`** | `handle`, `op`, `outcome` | Rattachement de tables `SessionHandle`, 12 producteurs/mutateurs `SessionOp` et assistants d’état normalisés `SessionOutcome` |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), éligibilité rowid/virtuelle et règles d’enregistrement `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Nommage des tables fantômes FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) et R-tree (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Arrêt en cinq sous-systèmes `init_order`/`shutdown_order`, suivi `ShutdownPhase` et micro-étapes `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | Conversion opération nulle/nanosecondes `SleepRequest` et comptabilisation de bornage plancher `sqlite3_sleep` dans `SleepEngine` |
| **`snapshot_api`** | `handle`, `op`, `result` | Ordonnancement/libération de descripteurs à niveau WAL `SnapshotHandle`, 6 prédicats `SnapshotOp` et codes `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | Comparaison de génération/cookie WAL `SnapshotIsolationHandle` et règles `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Suivi de pic `SoftHeapLimit`, événements `PressureCallback` et admission de récupération/limite stricte `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | `SorterState` à quatre états, descripteurs de débordement `PmaRun` et pilote de débordement automatique/fusion/vidange `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Logique de seuil `CompressionDecision` (`too-small`/`store`/`compress`) et assistants fichier/répertoire/ratio `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Règles `CallbackSlot` simple vs fenêtré (`xStep`/`xFinal`/`xValue`/`xInverse`) et comptabilisation de fenêtre active `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | `StmtCounters` `SQLITE_STMTSTATUS_*`, drapeaux `busy`/`readonly`/`explain` et vues SQL d’origine/développée/normalisée `SqlView` |
| **`stmt_param_mapping`** | `form`, `mapping` | Taxonomie `StmtParamForm` (`?`/`?NNN`/`:name`/`@name`/`$name`) et allocation/résolution d’emplacements indexés à partir de 1 dans `Mapping` |
| **`strcmp_api`** | `compare`, `glob`, `like` | `sqlite3_stricmp` itératif, `sqlite3_strnicmp` borné, `sqlite3_strglob` sensible à la casse et `sqlite3_strlike` avec caractère d’échappement |
| **`subjournal_api`** | `mark`, `record` | Points d’annulation/troncature de point de sauvegarde `SubjMark` et longueur sur disque (`4 + page_size`) et décalages d’octets `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Métadonnées `SubProgram` de déclencheurs/CTE, limites de profondeur/cycles `RecursionGuard` et invalidation par table `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | Cohérence `ColumnInfo`, règles `affinity_hint` SQLite et enveloppes de recherche `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Garde de gel pré-initialisation `PathSlot` et `TempPathEngine` à double emplacement (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Prédicats de sûreté en production sur les 29 variantes `TestCtrlOp` (`SQLITE_TESTCTRL_*`) et suivi d’appels `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | `CoverageReport` par strate, modes de comparaison `DiffResult`, `StepClock`/`DstLedger`, fuzzeurs `PropertyMutator` et vecteurs d’octets |
| **`threadsafe`** | `mode`, `engine` | Codecs `TsMode` (`single-thread`/`multi-thread`/`serialized`) et politique de rétrogradation uniquement `ThreadsafeEngine` |
| **`token_kind_api`** | `kind`, `properties` | Taxonomie SQL `TokenClass` en 13 classes (`meaningful`/`literal`/`comment`) et assistants de plages d’octets `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | `TokenizerMethod` FTS5 (`xCreate`/`xDelete`/`xTokenize`), drapeaux de mode `xTokenize` et `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | Constructeurs `SqliteTraceEvent`/`TraceMask`, enregistrements typés `TracePayload` et `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | `LegacyHookKind` déprécié pour `sqlite3_trace`/`sqlite3_profile` et répartition par emplacement `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `TraceEventMask` `SQLITE_TRACE_*`, vérifications de nullité `CallbackSpec` et comptabilisation des événements remis/abandonnés `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `TriggerTiming` `BEFORE`/`AFTER`/`INSTEAD OF`, visibilité `OLD`/`NEW` de `TriggerEvent` et constructeurs `TriggerSpec` |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Règles de récupération `TpcPhase` en sept phases et validation multi-bases / déliaison de sous-journal et journal maître `TpcCoordinator` |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `BeginMode` `DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`, `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`) et codes `TxnOutcome` |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | Règles `PRIMARY KEY`/`UNIQUE`, cinq actions référentielles `UniqueFkAction` et `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | Propriétés `LockStyle` (`POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY`) et résolveur de style de verrouillage `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Enregistrement/annulation `RegistrationRequest` et rejet d’interblocage par détection de cycles `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `SourceKind` pour `UPDATE ... FROM` (`table`/`subquery`/`cte`/`vtab`) et bonne formation contre l’auto-jointure `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), prédicats partiels `ConflictTarget` et constructeurs `UpsertClause` |
| **`utf16_codec`** | `byte_order`, `codec` | Échange de paires `ByteOrder` (`LE`/`BE`), `encode_u16`/`decode_u16` et utilitaires de longueur en unités de code UTF-16 |
| **`vacuum_into_api`** | `mode`, `spec` | Règles de verrouillage/concurrence `VacuumMode` (`in_place`/`into`) et validation de base attachée/cible `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), drapeaux `SqliteApiValue` (`frombind`/`nochange`/`subtype`) et accesseurs `sqlite3_value_*` |
| **`value_dup_api`** | `handle`, `registry` | Suivi de durée de vie `DupHandle` et contrôles anti-double libération `sqlite3_value_dup`/`sqlite3_value_free` dans `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | Codes de type SQL `MemKind`, masques de bits d’appropriation mutuellement exclusifs `MEM_*` et gardes de réinitialisation/cohérence `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Invariants structurels purs pour l’ordre/le remplissage des arbres B, la disposition d’en-tête SQLite, la sémantique de jointure/d’agrégation, les treillis d’étiquettes VDBE et la récupération WAL |
| **`version_api`** | `identity`, `compile_option`, `engine` | Formatage numérique/textuel `LibVersion`, registre insensible à la casse `OptionRegistry` et façades `sqlite3_libversion`/`compileoption_*` |
| **`vfs_api`** | `entry`, `registry` | Correspondance de recherche `VfsEntry` et promotion du VFS par défaut `register`/`find`/`unregister` dans `VfsApiRegistry` |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), régions de 32 Kio et validation des verrous `SQLITE_SHM_*` sur 8 emplacements |
| **`view_variants_api`** | `scope`, `spec` | Règles de persistance `ViewScope` (`main`/`temp`/`attached`) et spécifications `ViewSpec` d’alias de colonnes / IF NOT EXISTS |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) et éligibilité `SELECT *`/clé primaire de `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Recherche par contrainte `CollationTable` et accesseurs `sqlite3_vtab_collation` avec repli sur `BINARY` |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` depuis `bHandle`) et état de répartition `sqlite3_vtab_in` dans `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Viabilité des emplacements obligatoires `VtabModuleMethodSet`, détection éponyme et vérifications de cohérence `iVersion` 1–4 |
| **`wal2_mode_api`** | `slot`, `engine` | Rôles à double emplacement `WalSlot` (`wal-0`/`wal-1`) et rotation mono-rédacteur ainsi que point de contrôle dans `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | Tailles d’en-tête WAL 32 o/24 o, nombres magiques LE/BE, tailles de page en puissance de deux, vérifications de trame de validation et concordance des sels |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` et planification étape par étape `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Caractère exploitable par index (sargability) de `TermOp`, règles de portée/égalité de jointure sur masque de bits de curseurs `WhereTerm` et statistiques de termes `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Arithmétique en virgule fixe `logest` (`from_int`/`mul`/`div`/`add`) et sélection par coût/cardinalité/dominance de `WhereLoop` |
| **`win32_vfs_paths`** | `kind`, `prefix` | `PathKind` Win32 (`drive_absolute`/`unc`/`device`/...) et décisions de préfixe `\\?\` / `\\?\UNC\` pour `MAX_PATH` (`>260`) |
| **`window_partition_api`** | `boundary`, `runner` | Comparaison de clés de partition `BoundaryVerdict` (`first`/`continue`/`boundary`) et suivi de lignes/partitions `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) et contrôles de bonne formation des contraintes/poussées vers le bas `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | `MatrixAffinity` SQLite §3.1 (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), règles STRICT, priorité de coercition et `classify` insensible à la casse |
| **`alter_table_api`** | `restriction` | Taxonomie `Rejection` d’`ALTER TABLE` (`classify_add_column`/`classify_drop_column`) pour les restrictions PK/UNIQUE/NOT NULL/FK/vue |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, contrôles des alias réservés `main`/`temp` ainsi que limites de schémas et recherche insensible à la casse d’`AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Aller-retour des codes `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`) ainsi que cycle de vie d’emplacement et rejet de préparation d’`AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | Bornes 32 bits v1 / 64 bits v2 de `BindBlobSpec`, codes d’état `sqlite3_bind_blob` (`0`/`25`/`21`/`18`) et `bound_size` dans `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` et recherches de décompte/nom/index sur `ParamTable` indexé à 1 |
| **`bind_text_v2`** | `spec`, `engine` | Validation d’octets pairs UTF-8/UTF-16 de `BindTextSpec` ainsi que liaison d’emplacements et rejets `sqlite3_bind_text` de `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | Validation de plage v1/v2 de `ZeroBlobSpec`, bornage des tailles v1 négatives en blob vide et `ZeroBlobBindEngine` borné par `LimitBudget` |
| **`bitvec_api`** | `node`, `bitvec` | Seuils `NodeKind` (`leaf`/`hash`/`internal`) sur 512 octets/4096 bits ainsi que densité `Bitvec` et promotion à 126 éléments |
| **`bitvec_test_api`** | `bitvec`, `harness` | `PagerBitmap` arrondi à l’octet (`get`/`set`/`clear`/`reset`) et harnais de test `TestOp` pour doublons/manquements/population |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | Prédicats `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) ainsi que contrôles de débordement et d’invariants structurels de `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | Drapeaux `SQLITE_CHANGESETAPPLY_*` (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` et `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Codes filaires `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) et `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Consommation de `FrameRange` inclusif indexé à 1 ainsi que transitions d’état, arriéré et ratio de progression de `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) ainsi que passes de vérification d’octets réservés et `SQLITE_FCNTL_CKSM_FILE` dans `CksmEngine` |
| **`client_data`** | `registry` | Emplacements nommés de handles par connexion `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` et `close` |
| **`collation_policy_api`** | `policy`, `compare` | Règles `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) et `compare` au niveau octet avec repli de casse ASCII et suppression des espaces de fin |
| **`column_origin`** | `info`, `engine` | Vérifications d’expressions dérivées `ColumnOriginInfo` et accesseurs `sqlite3_column_{database,table,origin,decltype}` de `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | Décomptes d’octets et d’unités de code LE/BE `U16ColumnView` et accesseurs `sqlite3_column_text16`/`sqlite3_column_bytes16` de `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | Automate `CommitPhase` et validation en deux phases (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), annulation et réinitialisation de `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) et recherche insensible à la casse des drapeaux `SQLITE_*` |
| **`create_table_default_cols`** | `implicit`, `infer` | Règles d’alias implicites `rowid`/`_rowid_`/`oid`, inférence de colonnes `CREATE TABLE ... AS SELECT` et désambiguïsation `_N` |
| **`cross_db_ref_api`** | `reference`, `resolver` | Vérifications de qualification et de schémas réservés `CrossDbTableRef` et résolution `main → temp → attached` de `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, en-tête/délimiteur/guillemets) et inférence `infer_schema` `CREATE TABLE x(c0 TEXT, ...)` |
| **`cursor_hint_codes`** | `flag`, `hint` | Drapeaux de masque de bits `BTREE_*` (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) et codes `CursorHint` (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Vérifications de nullité/pointeur `FileObjectHandle` et recherche par schéma `sqlite3_database_file_object` de `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | Métadonnées de schémas `main`/`temp`/attachés `DbHandle` et accesseurs `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` |
| **`db_release_memory_api`** | `lookaside`, `engine` | Allocation/vidange de dalles fixes `Lookaside` et récupération lookaside + cache de pages `sqlite3_db_release_memory` de `DbReleaseEngine` |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Vérifications page-1/NULL de `DbPageRow` et verdicts d’écriture lecture seule, `writable_schema` page-1 et transaction active de `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | Vérifications de forme `CREATE` de `DeclarationText` et cache d’acceptation/rejet `sqlite3_declare_vtab` de `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | Longueurs `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) et règles de littéraux vs expressions `ADD COLUMN` de `DefaultForm` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Moment d’application instruction vs validation de `FkMode` (`IMMEDIATE`/différable) et sûreté de validation en attente/résolue de `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Aller-retour `BindDestructorKind` pour `SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom` et décomptes d’appels de `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) et `resolve` identifiant vs repli sur chaîne héritée (rejetant `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | Déduplication `KeepList`, `recommended_safe_keep` et partitionnement conservation/suppression `build_plan` de `DropPlan` |
| **`eqp_node_emitter`** | `node`, `render` | Profondeur et requêtes enfants sûres vis-à-vis des cycles d’`EqpNode`/`EqpTree` ainsi que `render_line`/`render_all` indentés par `\|--` |
| **`exec_row_callback`** | `row`, `verdict` | Vérifications d’arité et de bonne formation d’`ExecCallbackRow` et `CallbackVerdict` associant les retours non nuls à `SQLITE_ABORT` (`4`) |
| **`explain_opcode_dump`** | `row`, `formatter` | Constructeurs `ExplainOpcodeRow` à huit colonnes (`p1`–`p5`, commentaire optionnel) et `format_row` shell délimité par barre verticale |
| **`expr_const_folding`** | `level`, `classify` | Treillis de borne inférieure `ConstLevel` à quatre niveaux (`variable`..`compile_const`), plafonnement des fonctions déterministes et remontée hors boucle de lignes |
| **`expr_decorrelation`** | `position`, `eligibility` | Formes semi-jointure/anti-semi-jointure/scalaire de `SubqueryPosition` et éligibilité `classify` d’`ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | Étiquetage `ExprKey` (`column`/`expression`) et classification d’index simples, mixtes et purement d’expressions d’`ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | Taxonomie `ExprOp` à 32 opérateurs, 11 niveaux de précédence SQLite (`1..11`) et associativité `left`/`right`/`non` |
| **`extended_codes`** | `state`, `engine` | Bascule `ExtendedCodeState` et `sqlite3_extended_result_codes`/`project_code` : masquage primaire sur 8 bits vs transmission intégrale du code |

#### Catalogues de drapeaux VFS et catalogues mono-fichier `a..c` {#vfs-flags-and-a-c-catalogues}

| Groupe | Catalogues couverts | Surface |
| --- | --- | --- |
| **Drapeaux VFS L0** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, classes de taille d’écriture atomique `SQLITE_IOCAP_*`, transitions `SQLITE_LOCK_*` §7.4, arrondi sur 32 KiB / `SQLITE_SHM_*` à 8 emplacements et masques de bits `SQLITE_SYNC_*` |
| **Agrégats, liaison et filtres de Bloom** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | Emplacements `sqlite3_aggregate_context`, hooks `xStep`/`xFinal`/`xValue`/`xInverse`, `AUTOINCREMENT` monotone, validation de descripteur de sauvegarde, API de décompte/index/nom/destructeur de pointeur/effacement de paramètres et heuristiques de taux de faux positifs (FPR) de Bloom |
| **Équilibrage d’arbre B, opérations de recherche et temporisation busy** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 invariants d’arbre B, sélection de stratégie `balance_quick`/`deeper`/`nonroot`, inversions de recherche `EQ`/`GE`/`LE`/`GT`/`LT`, calendrier de nouvelles tentatives busy en 12 étapes et filtres vtab `carray()` |
| **Portes et dimensionnement PRAGMA** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | `application_id` gros-boutiste (BE) au décalage 68, règle de base vide `auto_vacuum`, porte du planificateur `automatic_index`, `cache_size` en pages / `-2000` KiB, repli de casse ASCII `LIKE`, `SQLITE_CORRUPT` de `cell_size_check` et disponibilité `compile_options` |
| **Expressions SQL, colonnes et conflits** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | `BETWEEN`/`CHECK` trivalués (`275`), formes `CASE`, `char`/`unicode`/`hex`/`unhex`, coercitions de décompte/decltype/origine/type de colonne, `UNION`/`INTERSECT`/`EXCEPT`, omission des NULL dans `concat_ws` et actions `ON CONFLICT` |

#### Catalogues mono-fichier `d..j` {#d-j-single-file-catalogues}

| Groupe | Catalogues couverts | Surface |
| --- | --- | --- |
| **Introspection de connexion, erreurs et libération de mémoire** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | Phases `sqlite3_data_count`, `cacheflush` des pages sales, noms de fichiers de schémas et motifs de lecture seule, libération de mémoire par connexion, gardes d’écriture `dbpage`, 13 codes `SQLITE_DBSTATUS_*`, décalages d’octets d’erreur et tables `errstr`, ainsi que durées de vie `sql`/`expanded_sql`/`normalized_sql` |
| **Portes PRAGMA, modes de journalisation et vacuum incrémental** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | Détection de changement `data_version`, contrôle de validation `foreign_keys` / `defer_foreign_keys`, fragmentation `freelist_count` et conseil de vacuum, gardes d’étapes `incremental_vacuum(N)`, six profils `journal_mode`, planification de transition sous verrou exclusif et troncature `journal_size_limit` |
| **DDL/DML, clés étrangères, vues et verbes de conflit** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | Analyseur de types déclarés `(N, M)` avec saturation au-delà de 19 chiffres, ensembles conservés `sqlite3_drop_modules`, vérifications `DROP VIEW [IF EXISTS]`, ordonnancement d’écriture déclencheurs/FK en 7 phases, lignes `PRAGMA foreign_key_check` et verbes de conflit `INSERT OR` (`1..5`) |
| **Expressions, indications du planificateur, littéraux et hachage d’identifiants** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Unités et modificateurs date/heure, affinité d’expression §4.2 et priorité `COLLATE`, stratégies de matérialisation de sous-requêtes `IN`, classification de littéraux REAL contre INTEGER, `HashTable` insensible à la casse, indications `INDEXED BY`/`NOT INDEXED` et masques de bits d’indications de balayage |
| **Fonctions SQL, agrégats JSON, FTS5 et tables virtuelles** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | Spécificateurs `%q`/`%Q` de `printf`/`format`, 13 rappels auxiliaires FTS5 et rendu des occurrences `offsets()`, valeurs par défaut et directions de `generate_series`, réductions de plage de préfixe `LIKE`/`GLOB`, `iif()` trivalué et accumulateurs `json_group_array`/`json_group_object` de sous-type `'J'` |

#### Catalogues mono-fichier `j..r` {#j-r-single-file-catalogues}

| Groupe | Catalogues couverts | Surface |
| --- | --- | --- |
| **JSON1, mots-clés, opérateurs SQL et assistants NULL/numériques** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | Règles JSON Merge Patch RFC 7396, parcours à 8 colonnes `json_each`/`json_tree`, 147 mots-clés SQLite, validation `LIKE ESCAPE`, gardes de dépassement `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, coercitions d’affinité NUMERIC et analyse de littéraux décimaux/`0x`/`0b`/scientifiques |
| **Collations, tri, longueurs en octets et fonctions intégrées PRNG** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | Repli de casse ASCII `NOCASE` et séparation de politique ICU, largeurs de type sériel `octet_length()` (y compris `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` et bornes d’indice de colonne, flux d’amorçage/réamorçage automatique `sqlite3_randomness` et bornage `random()`/`randomblob(n)` |
| **Portes PRAGMA, bascules et politiques de durabilité** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | Réécritures de renommage `legacy_alter_table`, format de schéma `1..4`, `locking_mode` WAL-sans-SHM et bascules paresseuses, `analysis_limit`, basculements différés de `foreign_keys`, masques de bits `optimize`, portes `query_only` `SQLITE_READONLY` (`8`), `synchronous` `OFF`..`EXTRA` et règles WAL `read_uncommitted` |
| **Mémoire, cache de pages, mmap, cadencement de sauvegarde et réécriture** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Pools lookaside scindés petits/grands, arrondi à la taille de page et plafonds `mmap_size`, cadencement/ETA `sqlite3_backup_step`, dimensionnement `cache_size` à `-2000` KiB, vérifications en puissance de deux de `page_count` (`512..65536`) et budgets de réécriture asynchrone par seau à jetons |
| **Drapeaux d’ouverture/préparation, mutex, ticks de progression et modes lecture seule** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 classes `SQLITE_MUTEX_*`, 11 drapeaux `SQLITE_OPEN_*` et contrôles de conflits, parcours de queue SQL commentaires/espaces multi-instructions, drapeaux d’épinglage `SQLITE_PREPARE_*`, ticks `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 codes étendus `SQLITE_READONLY_*` et résolution de repli `-shm` en lecture seule |

#### Catalogues mono-fichier `r..z` {#r-z-single-file-catalogues}

| Groupe | Catalogues couverts | Surface |
| --- | --- | --- |
| **Déclencheurs, PRAGMA, durabilité et réglages temp/WAL** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Portes de profondeur des déclencheurs récursifs et `SQLITE_TOOBIG` (`18`), invalidation de cookie de schéma `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), risques WAL/rollback de `synchronous`, résolution `temp_store`, migrations `user_version` au décalage 60, plans de troncature `VACUUM` et `wal_autocheckpoint` sur 1000 trames |
| **Cycle de vie des instructions, scanstatus, télémétrie et état des transactions** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 opcodes `SQLITE_SCANSTAT_*` et 9 `SQLITE_STMTSTATUS_*`, sondes `stmt_busy`/`expired`/`isexplain`/`readonly`, classes errno POSIX/Windows, compteurs de modifications 64 bits avec saturation 32 bits, masques `SQLITE_TRACE_*`, promotions `txn_state` multi-schémas et portées `update_hook` |
| **Planificateur, statistiques, sous-requêtes, trieurs et sous-programmes VDBE** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | Images avant/après `RETURNING`, balayages inverses `ASC`/`DESC`, passes de déversement et de fusion du trieur K-voies, lignes et blobs `sqlite_stat1`/`sqlite_stat4`, équilibre cession/reprise de coroutine, stratégies d’aplatissement/matérialisation/coroutine, blocages de troncature `DELETE`, aplatissement `UNION ALL` et piles de sous-programmes VDBE |
| **Valeurs, encodage, constructeurs, fonctions SQL et paramètres URI** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | Hook `regexp(pat, subj)`, sous-types `'J'`/`'B'` et `SUBTYPE_NOCHANGE`, types sériels d’enregistrement `0..13+`, constructeur UTF-8/`TOOBIG` `sqlite3_str`, `string_agg`, analyse stricte `Int64` et des paramètres URI, `unixepoch()`, validation UTF-8 RFC 3629, étiquettes d’audit `frombind` et correspondance typée `value_pointer` |
| **Configuration API C, autorisation, instantanés, horloge/PRNG VFS et zeroblobs** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 codes d’action d’autorisation, enveloppes dépréciées de cache partagé et de tas souple, comparaisons de sels d’instantanés WAL, 20 bascules `SQLITE_DBCONFIG_*` (`1000..1019`), formatage de version `3045002`, `xCurrentTimeInt64`/`xRandomness`/`xSleep` VFS et régions de matérialisation `zeroblob` |
| **Protocoles de tables virtuelles, opcodes de contrôle de fichier et barrières SHM** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 opérations `SQLITE_INDEX_CONSTRAINT_*`, modes `DISTINCT` `0..3`, diffusion en continu `vtab_in_first`/`_next`, décisions d’omission `vtab_nochange`, surcharges `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, classification `xUpdate`, 40 opcodes `SQLITE_FCNTL_*` et barrières `MoSeqCst` `xShmBarrier` |

## Observabilité {#observability}

`core.database.sqlite.native.observability` fournit des primitives de télémétrie autonomes réparties en quatre modules : `metric` (`MetricObsCounter`, `MetricObsGauge` et `MetricObsHistogram` à compartiments de latence avec comptes cumulés et estimations de quantiles), `registry` (`MetricRegistry` et `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` et `SqliteOtlpExporter` via `otlp_export`) et `span` (`TraceCtx`, `TracingSpan` et `BufferingSink`). L’émission automatique de spans `core.tracing` et les compteurs `core.metrics` à travers L0–L7 ne sont pas encore raccordés aux chemins d’exécution du moteur.

## Inventaire des catalogues {#catalogue-inventory}

En plus des huit couches d’exécution, loom inclut un large ensemble de modules
*catalogue* — des définitions pures de données et de prédicats de la surface
fonctionnelle de SQLite. Chaque catalogue encode une fonctionnalité connue (un
pragma, un point d’entrée d’API C, une fonction SQL intégrée ou une famille
d’opcodes) sous forme de types sommes typés, de classificateurs et d’assistants
purs, afin que les couches planificateur, VDBE et API puissent les citer
directement et que les suites de conformité puissent figer des codes et valeurs
par défaut concrets.

Les catalogues sont organisés par thème :

| Thème | Modules représentatifs |
|-------|------------------------|
| **Surface API C** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMA** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **Opérateurs SQL et fonctions intégrées** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Interfaces de tables virtuelles** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Primitives planificateur et VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Mécanismes internes gestionnaire de pages, WAL et arbre B** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Session, changeset et RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **Extensions JSON1, FTS5 et R-tree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Encodage, valeurs et collations** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **Surface DDL et DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Diagnostics et introspection** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Catalogues API et d’exécution supplémentaires** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

Le constructeur de chaînes SQLite compte en octets. Si un ajout devait dépasser
sa limite, le constructeur conserve le contenu précédent et signale
`SQLITE_TOOBIG`. Les ajouts suivants conservent cette erreur jusqu’à `reset`.
Cela s’applique autant aux ajouts de texte qu’aux octets isolés répétés.

Utilisez `finish_bytes` pour prendre possession de la liste d’octets, y compris
avec des octets NUL intégrés ou de l’UTF-8 invalide. Utilisez `finish` pour
lire un résultat texte. Il valide les octets accumulés et retourne
`FErr(SQLITE_MISMATCH)` pour de l’UTF-8 invalide.

## Inventaire des fichiers couche par couche {#layer-by-layer-file-inventory}

| Couche | Points clés |
|--------|-------------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Conventions de nommage {#naming-conventions}

Les auteurs de catalogues suivent une discipline de nommage concise mais
stricte qui maintient la propreté du graphe d’importation et évite tout
masquage accidentel des types de la bibliothèque standard :

1. **Noms réservés — ne jamais réutiliser comme type de catalogue.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, ainsi que les
   constructeurs de variantes `Ok`, `Err`, `Some`, `None`. Un
   `public type Result is | RNull | RText` à l’intérieur d’un catalogue masque
   silencieusement `core.Result<T, E>` pour tout module frère qui importe les
   deux, et le message d’erreur en aval est « Unknown variant constructor 'Ok'.
   Available variants: [RNull, RText] » — facile à manquer. Utilisez un nom
   préfixé par le sous-projet tel que `JournalSizeResult`, `OctetLengthResult`,
   `CacheflushResult`.
2. **Noms de modules — singulier, snake_case, ≤ 24 caractères.** Préférez
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`) lorsque le module reflète une surface API
   C, ou `<feature>_<piece>` (`json_group_array_fn`, `wal_frame_layout`)
   lorsqu’il reflète une fonctionnalité.
3. **Variantes — préfixées par le domaine.** Une énumération `Mode` susceptible
   de coexister avec un autre `Mode` issu d’un module frère reçoit des variantes
   préfixées : `LmNormal` / `LmExclusive` pour `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` pour `journal_mode_pragma_api.JournalMode`.
4. **Sous-module nommé `mod_`** lorsque le nom naturel (`mod`, `module`, `iter`,
   `next`) entre en collision avec un mot-clé Verum ou un protocole de la
   bibliothèque standard — voir `concat_ws_fn.fn_`, `format_fn.spec_`.

Un garde-fou parcourt l’arborescence des catalogues à chaque exécution de CI et
échoue dès qu’un nom réservé est redéfini.

## Compilation et couverture {#build-coverage}

| Surface | Couverture |
|---------|------------|
| Catalogues / surface typée | Modules de catalogues typés sur l’ensemble des 8 couches du moteur couverts par des vérifications `@test: typecheck-pass` |
| Tests de conformité à l’exécution | Vérifications de bon fonctionnement à l’exécution couvrant `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, et `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Corpus différentiel face à C-SQLite | Jeu de tests SQL inter-implémentations (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) comparé à la référence C-SQLite |
| Bancs d’essai de performance | Suite de macro-bancs d’essai de requêtes de base de données |
| Vérification | `@verify` décharge les invariants d’équilibrage d’arbre B et d’en-tête WAL |

## Hygiène de compilation {#build-hygiene}

Deux garde-fous CI appliquent les invariants les plus critiques :

1. **Hygiène de nommage.** Un garde-fou CI parcourt
   `core/database/sqlite/native/` et échoue lorsqu’un catalogue définit
   `public type X is …` pour tout nom appartenant à `{Result, Maybe, List, Map,
   Set, Bytes, Iterator, Slot, Ok, Err, Some, None}` — tous résident dans la
   bibliothèque standard et provoquent un masquage silencieux s’ils sont
   redéfinis.

2. **Déterminisme de la génération de code VBC.** Un garde-fou CI lance deux
   processus enfants `vtest` sur un jeu de test fixe et vérifie des signatures
   (code de sortie, stderr) identiques à l’octet près. La conception à deux
   processus est délibérée — chaque enfant reçoit une nouvelle graine de table
   de hachage, de sorte que toute itération non triée nouvellement introduite
   dans le pipeline de génération de code fait échouer le test.

## Limitations connues {#known-limitations}

* **Aller-retour multi-page du gestionnaire de pages** —
  `memdb_pager_roundtrip.vr` est déclaré `@test: typecheck-pass` plutôt que
  `run-*` : l’aller-retour multi-page ne se termine pas dans le contrôle
  enregistré. La vérification de types a pris moins d’une seconde, mais
  l’exécution n’a produit aucune sortie en trois minutes, y compris le premier
  `print` dans `main`. La cause reste non identifiée ; cela n’établit pas de
  goulot d’étranglement dans le gestionnaire de pages ni dans la croissance des
  collections.

  Un contrôle séparé de 512 000 éléments `List<Byte>.push` s’est terminé en
  quelques secondes. Reproduisez la comparaison avec :

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Il s’agit de contrôles enregistrés, et non d’une garantie de performance. Le
  contrôle sur une seule page `page_roundtrip.vr` s’est terminé ; il n’établit
  pas la couverture multi-page.

* **`PosixVfs`** — réexporte `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` adossé à `core.sys.common` et aux liaisons d’appels système/`libSystem` de la plateforme (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` conserve des régions étiquetées par chemin en mémoire locale au processus ; le partage de l’index WAL entre processus indépendants via `mmap` adossé à un fichier du système d’exploitation est indisponible.

* **Parité de format de fichier avec C-SQLite** — un harnais de diagnostic
  ouvre des fichiers SQLite 3.x via le chemin VFS, tandis que la compatibilité
  complète de bout en bout `parse_header → schema_walker → SELECT` sur des
  fichiers SQLite externes arbitraires reste partielle.

* **Coercition du paramètre `&[T]` dans l’interpréteur VBC** — lors de l’écriture
  de passerelles d’appels système de bas niveau sous le Niveau 0, privilégiez
  `&Byte` + des pointeurs de longueur explicites plutôt que des coercitions de
  tranches `&[Byte]` profondément imbriquées si des limites de récursion
  apparaissent.

* **Méthodes de blocs impl inter-modules de la bibliothèque standard.** La
  fonction `compile_module_items_lenient` de la génération de code VBC peut
  ignorer silencieusement des méthodes de blocs impl dont les corps
  référencent des fonctions inter-modules qui ne sont pas dans la portée du
  site d’appel. Les méthodes ignorées apparaissent au chargement du module sous
  forme d’avertissements de la forme :

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Contournement : ajoutez le module manquant à la liste `mount` du
  consommateur (par ex. `mount core.database.sqlite.native.l5_sql.{parse_one}`
  en plus de `mount core.database.sqlite.native.l7_api.*`).

## Voir aussi {#see-also}

- [`Loom — Exploration approfondie du moteur SQLite`](./database-sqlite-architecture) —
  dissection couche par couche de la pile à huit strates de L0 (VFS) à L7 (API
  publique), les contrats réels que porte chaque frontière ascendante, et la
  surface des catalogues qui accompagne le moteur.
- [`core.database.postgres`](./database-postgres) — pilote PostgreSQL v3 en pur
  Verum : SCRAM-SHA-256, protocole étendu, `PgTransaction` affine, annulation de
  requête, LISTEN/NOTIFY, diffusion en continu COPY.
- [`core.database.mysql`](./database-mysql) — pilote de protocole binaire
  MySQL 8.0 en pur Verum : `caching_sha2_password`, requêtes préparées
  COM_STMT_PREPARE, `MysqlTransaction` affine.
- [`stdlib/encoding`](/fr/docs/stdlib/encoding) — où réside le codec varint.
- [`stdlib/runtime`](/fr/docs/stdlib/runtime) — primitives d’arbre de
  supervision utilisées par l’acteur gestionnaire de pages.
- [`stdlib/mem`](/fr/docs/stdlib/mem) — arène CBGR soutenant le cache de pages.
