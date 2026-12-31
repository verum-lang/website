---
sidebar_position: 41
title: "core.database — Marco de bases de datos Spindle y SQLite nativo («loom»)"
description: "Spindle: el marco unificado multimotor de bases de datos de Verum (SQLite, PostgreSQL, MySQL) con protocolos independientes del proveedor, transacciones afines, agrupación de conexiones y el motor SQLite embebido en Verum puro («loom»)."
status: partial
status_detail: "Anillo 5 (dominio). Las suites comunes arena, capability, check_codegen, copy_metrics, db_handle, error, into_response, migrations, pool, pool_impl, pool_supervisor, protocol, query, retry, retry_run, schema, schema_diff y types, junto con sqlite/{error, pool, typed_database}, las suites de las capas nativas L0–L7 de SQLite (l0_vfs, l1_pager, l2_record, l3_btree, l4_vdbe, l5_sql, l6_session, l7_api) y subsistemas (alter, auth, autovacuum_pages_api, backup, backup_api, bind, bind_pointer, builtins, busy_timeout, changegroup, changes, changeset_iter, checkpoint_api, close_api, column, complete, concurrency, config, constraints, context_api, create_collation, create_function, cte_api, datetime, dbstat, deserialize, differential, distribution, dst, encryption, errors, exec, explain, export, ext, file_control, filename_api, finalize, free_api, freelist_api, fts5, fts5_api, fts5_ranking_api, full_outer_join_api, fuzz, generated_col_api, get_table_api, having_clause_api, hooks_api, hot_journal_detector, identifier_quote_api, incrblob, index_key_sort_api, index_variants, initialize, integer_overflow_api, integrity, integrity_walker_api, interrupt, interrupt_deadline, io_methods, iter, journal_header_api, journal_mode, json1_fn_taxonomy, json_each_api, json_path_api, json_subtype, jsonb_binary_format, keyword_api, keyword_conflict_table, limits, limits_api, load_extension, lockfile, log, lookaside_allocator_api, malloc_fault_injection, master_btree_meta, math_fn_package, mem_methods, memdb_vfs_api, memory_stats, mmap_region_api, mutex, mutex_assertions, next_stmt, observability, omit_join_ordering, opcode_catalog, open_v2, os_init_api, overflow_page_api, page_struct, pager_state_machine, partial_index_api, pcache_api, pcache_dirty_list, pcache_methods, planner_cost, pragma_op_list, pragmas, prefix_like_opt, prepare, preupdate_api, printf_api, prng, progress, pushdown_filter_api, query_flattening_rule, query_invariant_hoist, randomness_api, rebaser, recursive_cte_queue, release_memory_global, result_api, returning_clause_api, row_value_api, rowid_api, rtree_geom, rtree_index_info, savepoint_ops_api, scanstatus_v2, schema_migration_state, schema_version_api, session_api, session_attach_api, shadow_vtab_meta_api, shutdown, sleep_api, snapshot_api, snapshot_isolation_api, soft_heap, sorter_api, sqlar_api, stmt_aggregate_api, stmt_introspect, stmt_param_mapping, strcmp_api, subjournal_api, subprograms, table_metadata, temp_path, test_control, testing, threadsafe, token_kind_api, tokenizer_interface_api, trace, trace_v1_legacy, trace_v2_api, trigger_action_api, two_phase_commit_api, txn_rollback_ops, unique_constraint_api, unix_vfs_lock_style, unlock_notify, update_from_api, upsert_api, utf16_codec, vacuum_into_api, value_api, value_dup_api, vdbe_register_model, verify, version_api, vfs_api, vfs_xshm_methods, view_variants_api, virtual_column_api, vtab_collation, vtab_in, vtab_module, wal2_mode_api, wal_frame_layout, walblock, where_clause_term_api, where_loop_cost_model, win32_vfs_paths, window_partition_api, xfilter_argv_api, affinity_matrix_api, alter_table_api, attach_detach_api, authorizer_api, bind_blob_v2, bind_parameter_api, bind_text_v2, bind_zeroblob, bitvec_api, bitvec_test_api, btree_cell_parse_api, changeset_apply_policy, changeset_op_codes, checkpoint_frame_range, cksm_file, client_data, collation_policy_api, column_origin, column_text16, commit_phasetwo, compile_option_detail, create_table_default_cols, cross_db_ref_api, csv_vtab_api, cursor_hint_codes, database_file_object, db_handle, db_release_memory_api, dbpage_vtab_api, declare_vtab_api, default_value_api, deferred_fk_api, destructor_api, double_quoted_string_api, drop_modules, eqp_node_emitter, exec_row_callback, explain_opcode_dump, expr_const_folding, expr_decorrelation, expr_index_api, expr_precedence_api, extended_codes, access_flags, iocap_flags, lock_modes, shm_flags, sync_flags, aggregate_context_api, aggregate_window_fn_api, application_id_pragma, auto_vacuum_pragma, autoincrement_register_api, automatic_index_pragma, backup_attach_api, between_op_api, bind_clear_api, bind_parameter_count_api, bind_parameter_index_api, bind_parameter_name_api, bind_pointer_destructor_api, bloom_filter_api, btree_balance_invariant, btree_balance_strategy, btree_seek_op_codes, busy_retry_policy, cache_size_pragma, carray_vtab_api, case_sensitive_like_pragma, case_when_api, cell_size_check_pragma, char_fn_api, check_tri_valued_api, clear_bindings_api, column_count_api, column_decltype_api, column_origin_name_api, column_type_api, compile_options_pragma, compound_select_api, concat_ws_fn, conflict_clause_api, data_count_api, data_version_pragma, date_modifier_grammar, db_cacheflush_api, db_filename_api, db_readonly_api, db_release_memory_per_conn_api, dbpage_writeguard_api, dbstatus_op_codes, declared_type_parser_api, defer_foreign_keys_pragma, drop_modules_keepset_api, drop_view_api, error_offset_api, error_str_api, expanded_sql_api, expr_affinity_resolver, expr_collation_carry, expr_in_subquery_api, fk_trigger_interaction, fkey_check_api, float_literal_guard, foreign_keys_pragma, format_fn, freelist_count_pragma, fts5_auxiliary_api, fts5_offsets_fn_api, generate_series_vtab, glob_pattern_api, hash_api, iif_three_arg_fn, incremental_vacuum_api, index_hint_api, index_scan_hint_api, insert_on_conflict_api, journal_mode_pragma_api, journal_mode_transition, journal_size_limit_api, json_group_array_fn, json_group_object_fn, json_patch_merge_api, json_tree_vtab_api, keyword_check_api, legacy_alter_table_pragma, legacy_file_format_pragma, like_escape_clause_api, limit_clause_validator, locking_mode_pragma, lookaside_two_size_api, mmap_size_pragma, mutex_class_api, nocase_ascii_fold, nocase_icu_compat_api, null_op_api, null_safe_compare_op_api, nullif_coalesce_api, numeric_affinity_coerce_api, numeric_literal_parser_api, octet_length_fn, online_backup_rate, open_v2_flags_api, order_by_term_api, page_cache_sizing_api, page_count_pragma, page_write_back_budget_api, pragma_analysis_limit_api, pragma_foreign_keys_toggle, pragma_mmap_size_api, pragma_optimize_api, pragma_query_only_api, pragma_synchronous_mode, prepare_tail_api, prepare_v3_flags_api, progress_handler_api, query_only_pragma, random_bytes_stream_api, random_vtab_api, read_uncommitted_pragma, readonly_db_detect, readonly_shm_mode_api, recursive_trigger_pragma, regexp_fn_api, result_subtype_api, returning_clause_shape, scan_direction_api, scanstatus_v2_op_codes, schema_cookie_api, secure_delete_api, secure_delete_pragma, serial_type_api, set_authorizer_codes, shared_cache_api, snapshot_get_open_api, soft_int_api, sorter_config_api, sqlite3_str_builder_api, sqlite_db_config_op, sqlite_version_fmt, stat1_schema_api, stat4_sample_api, stat4_sample_blob, stmt_busy_api, stmt_expired, stmt_isexplain_api, stmt_readonly_api, stmt_status_op_codes, string_agg_fn, subquery_coroutine_api, subquery_materialization_api, synchronous_pragma, system_errno_api, temp_store_policy, temp_store_pragma, text_to_int_strict_api, total_changes64_api, trace_v2_payload_api, trigger_recursion_limit, truncate_optimization, txn_state_api, union_all_flatten_api, unixepoch_fn, update_hook_payload, uri_param_decode_api, user_version_pragma, utf8_validator, vacuum_truncate_api, value_frombind_api, value_pointer_type_api, vdbe_subprogram_api, vfs_xcurrenttime_api, vfs_xrandomness_api, vfs_xsleep_api, vtab_constraint_ops, vtab_distinct_api, vtab_in_first_next_api, vtab_nochange_api, vtab_overload_function_api, vtab_rename_api, vtab_savepoint_methods, vtab_update_api, wal_autocheckpoint_pragma, xfilecontrol_opcodes, xshm_barrier_doc, zeroblob_fill_api, profiler, rbu, recover, replication, result_codes, rtree, session, shadow_tables, sql_render, statistics, status, stmt_cache, test_vectors, text_encoding, triggers, txn, uri, vacuum, views, vtab_helpers, vtabs, wal_index, window_frame_api), y las suites de protocolo de red, autenticación, códecs, pool, typed_database, row, notify, sesiones, conexión/COPY/typed-database asíncronas y replicación lógica de MySQL y PostgreSQL, cuentan con cobertura en el intérprete en core-tests/database; las rutas de red activas multimotor y la paridad AOT nativa siguen siendo parciales."
locale: "es"
canonicalId: "stdlib/database"
canonicalSha256: "5923bdbecd98218f"
slug: "/es/docs/stdlib/database"
---

# `core.database` — Marco de bases de datos Spindle {#core-database-spindle-database-framework}

**Anillo 5 (`domain`) — Marco unificado multimotor de bases de datos y motor SQLite embebido**

`core.database` es **Spindle**, el marco unificado multimotor de bases de datos
de Verum. Organiza protocolos independientes del proveedor y tres motores de bases
de datos en Verum puro bajo un mismo espacio de nombres:

| Módulo | Rol | Guía dedicada |
|---|---|---|
| `core.database.common` | Protocolos independientes del proveedor (`Adapter`, `Connection`, `Transaction` afín, `Pool` con tipo asociado `type Mode`, `Row`, `Params`, `PreparedQuery<R, P>`, `DbError`, `RetryPolicy`, `Capability` — importa con `mount` desde los submódulos `protocol`, `pool`, `query`, `error`, `retry`, `capability`) | Cubierto a continuación |
| `core.database.sqlite` | Motor SQLite 3.x embebido en Verum puro (nombre en clave **loom**, bajo `core.database.sqlite.native`) | [Loom — Análisis en profundidad del motor SQLite](./database-sqlite-architecture) |
| `core.database.postgres` | Controlador de protocolo de red PostgreSQL v3 en Verum puro (sin `libpq`) | [`core.database.postgres`](./database-postgres) |
| `core.database.mysql` | Controlador de protocolo binario MySQL 8 en Verum puro (sin `libmysqlclient`) | [`core.database.mysql`](./database-mysql) |

Esta página documenta tanto las abstracciones multimotor de **Spindle**
(grupos de conexiones, manejadores de capacidades, reintentos, migraciones y paridad
entre proveedores) como la API del motor embebido **loom** (`core.database.sqlite.native`).

## Elegir un backend {#choosing-a-backend}

| Backend | Ruta de importación | Modelo de despliegue | Tipo de error |
|---|---|---|---|
| **SQLite («loom»)** | `core.database.sqlite` | Motor embebido en proceso en Verum puro (cero C / `libsqlite3`) | `SqliteApiDbError` (se mapea a `DbError` en la frontera de Spindle) |
| **PostgreSQL** | `core.database.postgres` | Protocolo de red PostgreSQL v3 (`PgAdapter` / `PgPool`, sin `libpq`) | `DbError` |
| **MySQL** | `core.database.mysql` | Protocolo binario MySQL 8 por red (sin `libmysqlclient`) | `DbError` |
| **Código independiente del backend** | `core.database.common.*` | Genérico sobre los protocolos `Adapter` / `Connection` / `Pool` | `DbError` |

## Inicio rápido {#quick-start}

Abra una base de datos SQLite embebida («loom») en memoria con permisos DDL, cree una tabla, inserte una fila y consúltela de vuelta:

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

## Motor SQLite embebido («loom») {#embedded-sqlite-engine-loom}

`core.database.sqlite.native` —nombre en clave **loom**— es la reimplementación en
Verum puro de SQLite 3.x dentro de Spindle. No incluye código C; cada capa, desde
el sistema de archivos virtual hasta el intérprete VDBE, está escrita en Verum,
utilizando el asignador de arenas, el entorno de ejecución asíncrono y el árbol de
supervisión de la biblioteca estándar para su orquestación.

loom existe porque la implementación en C de SQLite asume un mundo de proceso
único de estilo POSIX; embeberlo dentro del entorno de ejecución de Verum nos brinda:

- **Concurrencia estructurada.** El paginador es un actor supervisado por el
  árbol de supervisores de la biblioteca estándar; las tareas de punto de control
  (*checkpointer*), escritor de WAL y cursor se ejecutan bajo la misma maquinaria
  de tiempos de vida que cualquier otro subsistema de Verum.
- **Caché de páginas respaldada por arena.** Las páginas residen en una arena
  CBGR (referencias generacionales basadas en capacidades) con etiquetas de época
  generacionales, de modo que un cursor extraviado tras el reinicio de un paginador
  falla de forma segura en lugar de devolver bytes obsoletos.
- **Invariantes verificados por máquina.** El equilibrio de árboles B, las sumas de
  verificación de cabecera WAL y la consistencia de ranuras de página llevan
  contratos `@verify` que la capa SMT descarga en tiempo de compilación.
- **Facilidad de prueba.** Un `MockVfs` con inyección de fallos se apoya sobre el
  mismo `VfsProtocol` que el `PosixVfs` de producción, de modo que las pruebas de
  simulación determinista (DST) frente a SQLite real constituyen un modo de prueba
  de primer nivel.

## Arquitectura {#architecture}

La base de código está estratificada de arriba abajo en ocho capas (L0 — VFS
hasta L7 — API pública) con una única regla: cada capa depende únicamente de las
capas inferiores a ella. El análisis en profundidad en
[`Loom — Análisis en profundidad del motor SQLite`](./database-sqlite-architecture)
recorre las capas de forma individual; el diagrama siguiente ofrece la vista
general.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Sesión: SqliteNativeConnection, SchemaCache, TxMode"]
    L5["L5 SQL: lexer, analizador sintáctico, resolvedor, planificador, generador de código"]
    L4["L4 VDBE: VM de bytecode SSA basado en registros"]
    L3["L3 Árbol B: cursores, disposición de páginas, equilibrio"]
    L2["L2 Registro: varint, afinidad de tipos, colación"]
    L1["L1 Paginador: actor, caché de páginas, WAL + diario de reversión"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, Win32Vfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Ejes ortogonales:

| Eje | Responsabilidad |
|------|---------|
| **S** — Supervisión | Árbol de supervisores sobre paginador + *checkpointer*; propagación de fallos mediante `core.runtime.supervisor` |
| **O** — Observabilidad | Tramos (*spans*) de `core.tracing` alrededor de cada capa; contadores / histogramas de `core.metrics` |
| **V** — Verificación | Tipos de refinamiento `@verify` + invariantes de árbol B / WAL descargados por SMT |
| **T** — Pruebas | Pruebas de simulación determinista (DST), *fuzzing* y comprobaciones diferenciales frente a C-SQLite |

## Reutilización de la biblioteca estándar {#stdlib-reuse}

Explícitamente, loom *no* es un silo aislado. Utiliza:

| Primitiva de la biblioteca estándar | Dónde |
|------------------|-------|
| `core.encoding.varint` | Codificación varint de SQLite (cabeceras de registro, rowids) |
| `core.collections.list`, `core.collections.map` | Búferes de página en propiedad, almacenamiento de filas y búsqueda por número de página en la caché del paginador |
| `core.sys.common` + plataforma `core.sys.{linux, darwin, windows}` | E/S de archivos de plataforma, bloqueos consultivos y `fsync` / `fdatasync` dentro de `l0_vfs` |
| `core.database.sqlite.native.observability` | `MetricRegistry` integrado y exportador de líneas JSON |

## Apertura de una base de datos {#opening-a-database}

`Database.from_connection(connection)` toma posesión de una `SqliteNativeConnection` abierta, preservando su modo de acceso y cualquier transacción activa.

```verum
mount core.database.sqlite.native.l4_vdbe.{Register};
mount core.database.sqlite.native.l7_api.{Database, SqliteApiDbError,
    open_memory_db, open_admin};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Tres niveles de capacidad: solo lectura / lectura-escritura / administración (DDL).
    // DDL (`CREATE TABLE`) requiere `open_admin()` (`ConnectionMode.CmAdmin`).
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

### Niveles de capacidad {#capability-levels}

| Modo | Puede hacer SELECT | Puede hacer INSERT / UPDATE / DELETE | Puede hacer CREATE / DROP / ALTER |
|------|------------|------------------------------|---------------------------|
| `ConnectionMode.CmRead` | Sí | — | — |
| `ConnectionMode.CmWrite` | Sí | Sí | — |
| `ConnectionMode.CmAdmin` | Sí | Sí | Sí |

Intentar una operación DDL (`CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`)
sin `CmAdmin` falla antes de la ejecución en el VDBE con
`SqliteApiDbError.DbAuthDenied`; los intentos de escritura en conexiones `CmRead`
se rechazan durante la reescritura (`publish_rows`) con
`SqliteApiDbError.DbReadonly` antes de que se confirme ninguna mutación de fila.

## L7 — API pública {#l7-public-api}

```verum
public type Database is { conn: SqliteNativeConnection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Manejador de transacción afín: véase la sección Transaction más abajo.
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

    public fn close(self);                                        // consumo afín
}
```

### `Transaction` afín {#affine-transaction}

`SqliteTransaction` se declara `affine`: permite **como máximo un uso que la consuma**.
La declaración no exige el consumo antes de salir del ámbito. `linear` o
`@must_consume` expresan la obligación local de consumo más estricta; estos
manejadores de transacción no tienen ninguna de las dos. Véase
[linealidad](/es/docs/language/linearity).

Quien llama debe finalizar explícitamente una transacción abierta manualmente con
`commit_tx` o `rollback_tx` y gestionar el error devuelto. Esto es un requisito de
uso de la API, no una garantía inferida de `affine`. Un retorno anticipado, un
pánico o una cancelación pueden omitir la llamada terminal. La reversión automática
y la limpieza de recursos en esas rutas no están establecidas para ambos motores
de ejecución. Consumir un token tampoco demuestra que la operación de base de
datos haya tenido éxito: una llamada terminal puede devolver un error después de
tomar la propiedad.

```verum
public type affine SqliteTransaction is {
    started_at_depth: Int,    // instantánea de profundidad de tx para comprobación de cordura
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Defensa en profundidad: `commit_tx` comprueba la profundidad de transacción de la
conexión (impulsada por cada equivalente en el servidor de `ReadyForQuery`) y se
niega a ejecutarse si quedó un punto de guardado (*savepoint*) pendiente,
devolviendo `DbMisuse(...)` en lugar de corromper el estado de la transacción.

### Transacciones con ámbito {#scoped-transactions}

`Database.with_transaction(work)` toma posesión de una conexión abierta y la devuelve junto con el resultado. Inicia una transacción diferida (`deferred`). `with_transaction_immediate(work)` inicia una transacción inmediata (`immediate`). Si ya hay una transacción abierta, quien llama recibe la misma conexión y un error `DbMisuse`. La transacción abierta previamente permanece activa.

Implementa `SqliteTransactionWork`, declara su tipo asociado `Output` e implementa `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. El resultado puede transportar datos en propiedad o una referencia suministrada por quien llama que sobreviva a la transacción.

Durante `run`, `session.execute(&sql)` ejecuta SQL en la conexión original. `session.query_all(&sql)` lee filas en propiedad, y `session.inspect(observer)` presta la base de datos a un observador síncrono que devuelve `Result<(), SqliteApiDbError>`. La operación envolvente posee el control de la transacción. Emitir `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` o `RELEASE` a través de `session.execute` devuelve `DbMisuse`.

Una sesión de transacción se cierra antes de devolver la conexión. Una sesión retenida devuelve `DbMisuse` en un uso posterior. Un resultado `Ok` confirma (*commit*) las filas modificadas. Un error en el *commit* se devuelve a quien llama. Un resultado `Err` revierte (*rollback*) los cambios de filas y preserva el error de la operación. Los cambios de esquema como `CREATE TABLE` sobreviven a una reversión en el catálogo en memoria de la conexión nativa.

Esta función de retrollamada (*callback*) crea una tabla y escribe un pago. Quien llama utiliza la conexión devuelta para leer el importe confirmado de `41`.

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

### Copia de seguridad en línea {#online-backup}

`backup_to_path_in_one_go` copia las páginas SQLite confirmadas, cierra el
destino y vuelve a abrir el archivo completado. Devuelve una `Database` abierta o
un error de la copia, finalización, cierre o reapertura.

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

Para una copia acotada, `backup_init_to_path(&source, path)` abre el destino.
`backup_init_into(&source, destination)` acepta una base de datos escribible
existente. El `BackupSession` afín devuelto posee ese destino. Pasa la misma
conexión de origen a cada `backup_step`. Usa `from_n_pages(n)` para solicitar un
lote. Cero solicita que no se realice trabajo y un valor negativo solicita todas
las páginas restantes. `session.page_count()` y `session.remaining()` informan del
progreso en páginas.

Un paso final exitoso escribe las páginas preparadas, redimensiona el destino a
la extensión del origen, comprueba su tamaño físico y aplica la política de
sincronización configurada del destino. Devuelve `BoDone` tras esas operaciones.
Un fallo de E/S devuelve `BoFailed`. Tanto `backup_finish` como `backup_abandon`
transfieren el destino en propiedad a quien llama. Una sesión interrumpida puede
contener páginas parciales. Su archivo permanece bloqueado en exclusiva hasta que
el destino devuelto se cierre. `Database.close()` vacía las páginas pendientes y
libera el manejador subyacente. Devuelve la unidad `()`. Un fallo de E/S durante
la finalización puede dejar el destino parcialmente escrito.

Los auxiliares de apertura de archivos utilizan páginas de 4096 bytes. El origen
debe utilizar diario de reversión (*rollback journaling*) y el tamaño de página de
su cabecera debe coincidir con el del paginador. Usa el mismo nombre de ruta que
SQLite utiliza para cada base de datos y sus diarios. Un lote mantiene un bloqueo
SQLite compartido sobre el origen. Entre lotes, un cambio en
el recuento de páginas o en el contador de cambios de la cabecera SQLite reinicia
la copia, incluido un *commit* que mantenga el archivo con el mismo tamaño. El
destino mantiene un bloqueo SQLite exclusivo desde la inicialización hasta la
sincronización final. Un bloqueo en conflicto, una transacción de origen activa o
un paginador sucio devuelven `DbBusy` en la inicialización.

La operación rechaza un origen o destino con un `-journal` o `-wal` adyacente,
incluidos los diarios retenidos tras un fallo inesperado. Completa la recuperación
con SQLite antes de copiar. Un origen WAL y los cambios SQL retenidos en el
catálogo en memoria o almacén de filas de la conexión también devuelven
`DbUnsupported`. Una copia cuyo origen y destino sean el mismo archivo devuelve
`DbMisuse`.

### Ganchos a nivel de conexión {#connection-level-hooks}

Ocho superficies de observación (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) se conectan
mediante funciones libres en `core.database.sqlite.native.l7_api` (`set_commit_hook`,
`set_rollback_hook`, `set_update_hook`, `set_pre_update_hook`, `set_authorizer`,
`set_busy_handler`, `set_progress_handler`, `set_trace_hook`). Prevalece el último suscriptor.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` se dispara *antes* de que la conexión finalice el COMMIT;
`CdAbort(msg)` lo convierte en un ROLLBACK forzado. El gancho de actualización
(`update_hook`) se dispara desde los opcodes Insert / Update / Delete de L4
VDBE: el registro de mutaciones se captura por cada ejecución de programa y se
reproduce mediante el puente de reescritura de L6 para que los suscriptores
reciban tuplas `(op, schema, table, rowid)` por cada mutación de fila confirmada.

### Superficie PRAGMA tipada {#typed-pragma-surface}

`db.execute("PRAGMA cache_size = 1000")` sin procesar funciona, pero pierde la
seguridad de tipos: los nombres con erratas (`cach_size`) no tienen efecto
silenciosamente en SQLite C. La superficie tipada usa la enumeración `PragmaKind`
para que los errores ortográficos sean *errores de compilación*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

La superficie genérica (`pragma_get` / `pragma_set`) devuelve / acepta
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
para quienes necesiten mantener el valor de forma abstracta (controlador CLI,
REPL, reproducción de registro de auditoría).

`pragmas.dispatch.execute` también acepta un `PragmaConfig` en memoria.
Resuelve los nombres sin distinguir mayúsculas de minúsculas y acepta o bien un
registro asignado o un argumento entre paréntesis. Leer `pragma_list` devuelve los
nombres en el mismo catálogo usado para la búsqueda. Los valores no válidos
devuelven `PrError` y preservan la configuración anterior. Por ejemplo, `page_size`
acepta potencias de dos desde 512 hasta 65536. Las operaciones que requieren datos
de página o esquema, incluida `integrity_check`, devuelven `PrError` en este
punto de entrada.

### E/S incremental de BLOB {#incremental-blob-i-o}

Abre un manejador sobre una celda BLOB o TEXT en una tabla rowid. Las lecturas copian el rango de bytes solicitado. Las escrituras preservan el tipo de almacenamiento y la longitud original en bytes. Una escritura TEXT que produjera UTF-8 no válido devuelve `DbDataTypeMismatch` y deja la celda intacta.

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

`blob_bytes` devuelve el tamaño registrado en la apertura. Una operación vacía sigue comprobando el manejador, el desplazamiento y el permiso de escritura. Un `blob_reopen` fallido invalida el manejador. El almacén de filas nativo identifica las filas por posición, así que cierra los manejadores antes de eliminar o reordenar filas en la tabla.

### Almacenamiento en caché de IDs de sentencias compiladas {#caching-compiled-statement-ids}

El módulo `core.database.sqlite.native.stmt_cache.cache` proporciona
`StatementCache<P>` para quienes asignan IDs enteros a sentencias compiladas.
Crea una con `cache_new(capacity, lru())`, `lfu()` o `fifo()` del módulo hermano
`policy`. La caché posee la política suministrada. Para elegir una política en
tiempo de ejecución, pasa `borrow_policy(policy)` con un `&dyn EvictionPolicy`
vivo.

`insert` y `lookup` reciben texto SQL y una marca de tiempo monótona en
nanosegundos. Un acierto actualiza la marca de tiempo y el recuento de
reutilizaciones de la entrada. Insertar una clave equivalente reemplaza su ID de
programa y registra una reutilización. LRU desaloja la marca de tiempo más antigua.
LFU desaloja la entrada menos usada y desempata por marca de tiempo. FIFO
selecciona por orden de inserción. Una política personalizada puede inspeccionar
`evictable()`, `use_count()` y `last_used_ns()` en cada candidato. Una caché llena
devuelve `CeNoSpace` si la política declina desalojar o selecciona una entrada
fijada (*pinned*) o fuera de rango.

`pin` protege una entrada frente a desalojos y frente a `clear_unpinned()`.
`stats_snapshot()` informa de aciertos, fallos, desalojos, recuento de fijadas y
capacidad. `CacheKey.positional_parameter_count()` y `named_parameter_count()`
informan de las ocurrencias de marcadores de posición anónimos y de los parámetros
con nombre distintos.

### Lectura de listas de publicación FTS5 {#reading-fts5-postings}

El módulo `core.database.sqlite.native.fts5.index` acepta ocurrencias mediante
`InvertedIndex.add_posting(term, posting(rowid, column, position))`. `flush()`
mueve el diccionario de términos actual a un segmento L0. Una llamada posterior a
`lookup(&term)` fusiona las ocurrencias coincidentes de cada segmento y del búfer
activo en orden ascendente de ID de fila, columna y posición de token.
`PostingList.get(index)` devuelve una ocurrencia opcional con esas tres
coordenadas. `term_frequency()` cuenta las ocurrencias y `unique_rowids()`
cuenta los IDs de fila con signo distintos.

Los módulos hermanos completan la tubería FTS5 en memoria: `fts5.tokenizer`
proporciona los tokenizadores `simple`, `unicode61`, `porter` y `trigram`;
`fts5.query.{ast, parser, executor, ranker}` analiza consultas booleanas
(`AND`/`OR`/`NOT`), de frases entre comillas y `NEAR`, las ejecuta sobre un
`InvertedIndex` y clasifica las filas coincidentes con BM25 (`bm25_default()`
usa `k1 = 1.2`, `b = 0.75`); `fts5.merger` calcula decisiones de compactación
LSM entre los niveles `L0`–`L3`; y `fts5.helpers` proporciona formateo de texto
`highlight` y `snippet`.

### Fachada del adaptador Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` adapta los manejadores de transacción explícitos, la copia de seguridad en línea (`backup_init` / `backup_step` / `backup_finish` / `backup_to_path`), los ganchos y los PRAGMAs a `core.database.common.error.DbError`. Usa `begin_tx`, `commit_tx` y `rollback_tx` en el adaptador, y usa `core.database.sqlite.native.l7_api.Database` directamente para el trabajo de transacción con ámbito y las operaciones incrementales sobre BLOB (`blob_*`).

### Grupos de conexiones y liberación {#connection-pools-and-release}

`SqlitePool`, `PgPool` y `MysqlPool` poseen sus configuraciones de adaptador.
`launch` valida los límites y abre el número mínimo configurado de conexiones. Un
mínimo de cero difiere el primer intento de conexión hasta `acquire`. Cuando un
adaptador devuelve un error de apertura, el grupo lo reenvía a quien llama. Un
`ConnectionPool<C>` personalizado toma una fábrica síncrona.

Un `acquire` exitoso devuelve un `PooledConnection<C>` afín con un ID de préstamo
reciente. Su conexión y arena viajan juntas. Devolver un préstamo sano hace que
la misma conexión esté disponible para su reutilización, incluidos los cambios
realizados mediante `conn_mut()`.

Ambos métodos de liberación consumen el préstamo. Elige su disposición en cada
ruta de retorno, incluidos los errores.

| Llamada | Comportamiento tras adquirir el bloqueo del grupo | Límites |
|---|---|---|
| `release_healthy()` | Reinicia la arena de la conexión, vuelve a encolar la conexión y la arena, decrementa el contador de préstamos y luego notifica a un solicitante en espera. | Quien llama proporciona el veredicto de estado sano; esta llamada no realiza una comprobación de salud. |
| `release_discard(reason)` | Destruye la arena, libera el valor de la conexión, decrementa el contador de préstamos y luego notifica a un solicitante en espera. | No hay una llamada explícita de cierre del proveedor; descartar el valor no demuestra que sus recursos subyacentes se hayan cerrado. |

Ambos métodos devuelven `()`. Un bloqueo envenenado impide que se actualicen la
cola y los contadores. La salida de ámbito, el pánico y la cancelación pueden dejar
un préstamo pendiente. Detén nuevas adquisiciones antes de llamar a `drain`.
Espera a los préstamos pendientes hasta el plazo límite y destruye las arenas de
las conexiones inactivas. La limpieza de la conexión del proveedor depende del
tipo de conexión.

`pool.stats()` devuelve un `PoolStatsSnapshot`. Su campo `idle` cuenta las
conexiones estacionadas. `in_use` cuenta las conexiones prestadas y las reservas
cuya fábrica sigue abriendo una conexión. `total` es su suma. `total_acquired`
cuenta los préstamos exitosos, `total_timeouts` cuenta los tiempos de espera
agotados en adquisición y `total_errors` cuenta las llamadas fallidas a la
fábrica. Cada liberación sana incrementa `total_arena_resets`. Un bloqueo de grupo
envenenado produce una instantánea con los siete campos puestos a cero.
[Grupo de conexiones](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` es una representación de protocolo afín
separada. Proporciona un constructor y accesores, pero no tiene implementación de
`release`, `with_connection` ni `Drop`. No es el manejador concreto devuelto por
estos grupos síncronos.

Los grupos asíncronos de PostgreSQL y MySQL usan guardas afines diferentes:
`AsyncPgPoolGuard` y `AsyncMysqlPoolGuard`. Su `release().await` explícito
intenta un envío por canal; sus cuerpos `Drop` declarados intentan un `try_send`
no bloqueante. Ambos descartan el resultado del envío y ninguno acepta un veredicto
de estado sano o descarte. Estas implementaciones no garantizan el retorno exitoso
ni el momento correcto del destructor en la ejecución interpretada y nativa,
especialmente ante pánico o cancelación. Consulta las rutas de liberación en
`core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` y
`core/database/mysql/async_pool.vr` para conocer el comportamiento a nivel de
código fuente.

### Observación de transferencias COPY {#observing-copy-transfers}

Los escritores de transferencia masiva de PostgreSQL COPY y MySQL exponen un `CopyMetricsSnapshot`. Sus métodos `chunks_sent()` y `bytes_sent()` cuentan las escrituras exitosas. `cancellations()` informa de los eventos de cancelación. `last_write_us()` devuelve la hora de la última escritura en microsegundos desde la época Unix, con cero en la inicialización.

`CopyMetrics.clone()` comparte los contadores activos. Una instantánea contiene números copiados y mantiene sus valores mientras la transferencia continúa. Cada contador se muestrea de forma independiente durante escrituras concurrentes. `microseconds_since_last_write()` devuelve `-1` antes de la primera escritura y acota el tiempo transcurrido a cero si el reloj de pared retrocedió.

### Reintento de una operación de base de datos {#retrying-a-database-operation}

Usa `run_with_retry_sync(policy, body)` para una operación que pueda volver a ejecutarse de forma segura. El cuerpo devuelve `Result<R, DbError>`. El ejecutor devuelve el primer éxito o el error original cuando `DbError.is_retryable()` es falso o se agota el presupuesto de intentos. `RetryPolicy.default()` permite cinco intentos incluido el primero, `aggressive()` permite diez y `disabled()` ejecuta el cuerpo una sola vez. [Política de reintentos](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Cada reintento sortea un retardo entre cero y el techo exponencial actual. `policy.with_seed(seed)` reproduce los mismos retardos en cada ejecución. Una semilla cero selecciona la secuencia predeterminada. El ejecutor síncrono espera antes del siguiente intento. El `run_with_retry` asíncrono acepta el mismo cuerpo y espera al temporizador con `await`. Las variantes `run_with_retry_inspect_sync` y `run_with_retry_inspect` llaman a un observador antes de cada reintento con el número de intento fallido (comenzando en uno), el mensaje de error y el retardo seleccionado en milisegundos. [Ejecutores de reintentos](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Dimensionamiento adaptativo de grupos {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` comienza con una conexión por CPU, con un mínimo de una. El techo predeterminado es el doble del tamaño inicial, limitado a `Int.MAX`. Pasa las latencias de adquisición en milisegundos a `record_acquire_latency`. Después de observar una latencia positiva, `tick()` compara la latencia suavizada con la latencia mínima registrada. Una diferencia inferior a 3 ms incrementa la recomendación en uno y una diferencia superior a 6 ms la reduce en uno. Los valores de 3 a 6 ms inclusive mantienen el tamaño actual. `resize_count()` cuenta los cambios en el tamaño recomendado. [Configuración de dimensionamiento](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Supervisor de grupo](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Compilación de predicados de refinamiento a SQL CHECK {#compiling-refinement-predicates-to-sql-check}

`core.database.common.check_codegen` traduce predicados de refinamiento estructurados de Verum (`RefinementPredicate`) en cuerpos de cláusulas SQL `CHECK` específicos de cada dialecto para DDL con defensa en profundidad en PostgreSQL, MySQL y SQLite.

Construye predicados con constructores concisos (`int_range`, `int_min`, `int_max`, `positive`, `non_negative`, `len_min`, `len_max`, `len_range`, `not_empty`, `regex`, `one_of_int`, `one_of_text`, `or_null`, `all`, `any`, `not_`) y redúcelos con `to_check_sql(&pred, &col, adapter)` o `to_check_sql_for_column(&pred, &col, nullable, adapter)`:

- **Normalización**: los predicados triviales (`RpTrue`, `all([])` vacío u `or_null(RpTrue)`) devuelven `Maybe.None` para que los llamadores omitan cláusulas `CHECK ()` vacías; los rangos invertidos (`lo > hi`) y los conjuntos `one_of_*` vacíos se reducen a `FALSE`; un `int_range(v, v)` degenerado se colapsa en `= v`.
- **Nulabilidad**: `to_check_sql_for_column` elimina el envoltorio externo `or_null(...)` cuando `nullable` es `false` para que las columnas no nulas no emitan ramas `IS NULL OR (...)` redundantes.
- **Reglas de dialecto**: PostgreSQL y SQLite entrecomillan los identificadores de columna con comillas dobles (`"col"`), mientras que MySQL usa acentos graves (`` `col` ``); las funciones de longitud se traducen a `char_length` (PostgreSQL), `CHAR_LENGTH` (MySQL) y `length` (SQLite); los predicados de expresiones regulares emiten `~` en PostgreSQL y `REGEXP` en MySQL (duplicando las barras invertidas en los literales de cadena) y SQLite.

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

[Generación de código CHECK](https://github.com/verum-lang/verum/blob/main/core/database/common/check_codegen.vr)

### Manejadores de grupo tipados por capacidad {#capability-typed-pool-handles}

`Database<P, C>` mantiene un grupo compartido de tipo `P`. Su marcador `C` selecciona los métodos del adaptador que puede llamar un manejador. El adaptador toma prestado el grupo subyacente para el préstamo de conexión. Las aplicaciones pueden inspeccionar el marcador mediante `capability_name()` y las banderas en tiempo de ejecución mediante `capabilities().has(flag)`.

Usa `SqliteConnection.query_all(&sql)` para leer todas las filas en orden de resultado. `query_first(&sql)` se detiene tras la primera fila y devuelve una lista vacía cuando la consulta no produce ninguna. Ambos métodos aceptan una referencia de conexión compartida. Leen resultados de SELECT y PRAGMAs de catálogo. Una escritura enviada mediante cualquiera de los métodos de consulta devuelve SQLSTATE `25006`. Usa `SqliteConnection.execute` para realizar cambios.

Importa con `mount` los protocolos de operación desde `core.database.sqlite`
cuando uses un `Database<SqlitePool, C>`. El marcador `C` determina qué
operaciones puede invocar el manejador.

| Protocolo | Capacidad requerida | Operaciones |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Una consulta exitosa con cero filas devuelve una lista vacía en `query_rows` y
`Maybe.None` en `query_first`. Cada transacción mantiene un préstamo del grupo
hasta que `commit()` o `rollback()` consume su `SqliteTxScope<SqlitePool>`.
Una base de datos SQLite anónima en memoria pertenece a una conexión. Un grupo
con un máximo de uno preserva sus tablas a través de liberaciones sanas.
Descartar esa conexión hace que el siguiente préstamo abra una base de datos
nueva.
[Conexión SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Operaciones SQLite agrupadas](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Un manejador de administración puede reducirse a acceso de lectura/escritura/transacción o de solo lectura. También puede delegar explícitamente COPY. El manejador `DbCopy` resultante lleva READ, WRITE y COPY. Puede reducirse a `DbRead`. Un manejador de notificación de PostgreSQL lleva READ y NOTIFY. Crea uno desde un grupo usando `notify_database_from_pool`. El servidor de base de datos aplica los privilegios del rol autenticado para el texto SQL enviado por un método. [Manejador de base de datos](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Marcadores de capacidad](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Instantáneas de catálogo {#catalog-snapshots}

PostgreSQL y MySQL exponen `introspect_schema(conn, schema)` en el módulo
`introspect` de cada adaptador. El resultado es un
`core.database.common.schema.SchemaSnapshot`. Usa `snapshot.table("", name)`
para buscar una tabla en el esquema predeterminado capturado, o pasa un nombre de
esquema explícitamente. `schema_diff.diff(before, after)` devuelve una lista
ordenada de cambios y mantiene ambas instantáneas de entrada disponibles para
quien llama.

Las claves foráneas compuestas mantienen cada columna local emparejada con su
correspondiente columna referenciada. El adaptador de PostgreSQL lee esos pares
en orden de restricción, incluso cuando la clave foránea nombra las columnas
referenciadas en un orden diferente al del índice único.

SQLite expone `introspect(&conn)` (tomando prestado `&SqliteConnection`) en `core.database.sqlite.introspect`.
Lee la versión del motor desde `sqlite_version()` y comprueba la clase de
almacenamiento y la posición de los campos del catálogo. Una versión ausente, una
fila malformada o una tabla conocida sin metadatos de columna devuelven un error
de base de datos. El motor SQL nativo carece de generación de filas para
PRAGMAs de catálogo, por lo que no está disponible una instantánea completa en
vivo del esquema de SQLite.

### Entradas del diario de migración {#migration-journal-entries}

El protocolo independiente del proveedor `MigrationStore` en
`core.database.common.migrations.store` toma posesión del
`JournalEntry` pasado a `upsert_entry(entry)` y
`execute_step(sql, entry)`. Un adaptador puede retener la fila en su diario
después de completarse la llamada. La sentencia pasada a `execute_step` es un
`&Text` compartido. El ejecutor la toma prestada del plan de migración tanto para
los pasos de avance como para los de reversión.

El adaptador nativo de SQLite informa `migration_atomicity_unavailable` antes de
ejecutar un paso transaccional porque los cambios de esquema sobreviven a una
reversión. Con `transactional` establecido en `false`, ejecuta el SQL y luego
escribe la entrada del diario. Un fallo SQL lleva el código `migration_sql` y el
diagnóstico subyacente de SQLite.

### Superficie de paridad de Postgres y MySQL {#postgres-mysql-parity-surface}

Los mismos patrones arquitectónicos se extienden a los demás motores:

| Capacidad | SQLite | Postgres | MySQL |
|---|---|---|---|
| Transacción afín | `SqliteTransaction` | `PgTransaction` | `MysqlTransaction` |
| Cancelación de consultas | `(sqlite3_interrupt)` | `cancel_running_query` | `cancel_running_query` / `cancel_session` (`AsyncMysqlConnection`) |
| LISTEN/NOTIFY / flujo de replicación | `(sin equiv.)` | `listen` / `notify` / `take_notifications` | Transmisión de binlog (`BinlogConfig`, `connect_binlog_async`) |
| Ingesta masiva | `(lote de transacción)` | `copy_in_text_lines` / `copy_out_bytes` | `load_data_local_async` / `LoadDataCsvConfig` |
| Sentencias preparadas | `prepare` | protocolo extendido | `prepare` / `execute_prepared` |
| Copia de seguridad en línea | `backup_*` | `(pg_basebackup — lado del servidor)` | `(mysqldump — lado del servidor)` |
| Ganchos (*Hooks*) | commit / rollback / update | `(replicación lógica — servidor)` | `(binlog — servidor)` |
| Pragma tipado | `pragma_*` | `(sin equiv.)` | `(sin equiv.)` |
| E/S de BLOB | `blob_*` | valores bytea (objetos grandes no disponibles) | BLOB del servidor |

### `SqliteApiDbError` — tipo suma etiquetado al estilo SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Bajo este módulo viven dos tipos de error diferentes y la diferencia importa en
un `match`. Este pertenece a loom, en
`core.database.sqlite.native.l7_api`, y se llama
**`SqliteApiDbError`**. El `DbError` ENTRE ADAPTADORES
(`core/database/common/error.vr`) es un tipo suma completamente distinto:
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter`, y es el que lanza un adaptador de Postgres o MySQL.

Los adaptadores pueden construir un `DbError.QueryFailed` con un `SqlState`
mediante `SqlState.parse`, que acepta cinco letras ASCII en mayúsculas o dígitos.
`state.code()` toma prestado el texto validado. Para un error específico del
proveedor, `AdapterSpecific.new(adapter, code, message, retryable)` registra el
código propio del adaptador y el mensaje de diagnóstico. Sus accesores `code()`
y `message()` toman prestados esos valores. Los mensajes del proveedor pueden
contener detalles del servidor.

El adaptador de SQLite preserva el mensaje nativo para `IOERR` y `CANTOPEN`.
Ambos producen un `DbError.Adapter` no reintentable. La contención de bloqueos
(`BUSY` o `LOCKED`) permite reintentar. Una sentencia interrumpida produce
`DbError.Cancelled`, y un fallo de restricción lleva el SQLSTATE `23000`.

Los servicios pueden usar `DbError.is_retryable()` para tomar decisiones de
reintento y `as_constraint_violation()` para fallos de restricción
estructurados. La violación devuelta expone `kind()` y `detected_at()`, además de
`column()` y `predicate()` opcionales. Un tipo de refinamiento del lado del
cliente suministra su columna y predicado. Una violación del lado del servidor
deriva su tipo (`kind`) de SQLSTATE y puede suministrar un nombre de restricción
entrecomillado en `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // contención de bloqueo; reintentar
    | DbLocked                     // bloqueo retenido por otra transacción
    | DbOutOfMemory
    | DbReadonly                   // intento de escritura en conexión de solo lectura
    | DbInterrupted                // cancelación del usuario
    | DbIoError(Text)              // fallo subyacente del VFS
    | DbCorrupt(Text)              // suma de verificación de página / violación de formato
    | DbFull                       // disco lleno
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // violación del contrato de la API (error del llamador)
    | DbAuthDenied
    | DbBindRange(Int)             // índice de parámetro fuera de rango
    | DbNotADatabase
    | DbCompileError(CompileError) // analizador sintáctico / resolvedor / planificador
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // característica SQL no soportada
```

El mapeo de los errores de L6 a `SqliteApiDbError` se realiza en
`db_error_from_conn`:
`ConnectionError.NotWritable` de L6 se convierte en `DbReadonly`, `NotAdmin`
se convierte en `DbAuthDenied`, y así sucesivamente. Los errores de ejecución
VDBE de nivel inferior se envuelven bajo `DbStmtError`.

### Mapeo de `DbError` a respuestas HTTP (Weft) {#dberror-into-response}

`core.database.common.into_response` implementa `core.net.weft.error.IntoResponse` para `DbError` de modo que los manejadores HTTP devuelvan respuestas coherentes y seguras para el público sin exponer texto SQL en bruto, códigos del proveedor ni detalles internos del servidor. Las violaciones de restricciones procedentes tanto de refinamientos del lado del cliente (`RefinementViolated`) como de códigos SQLSTATE `22xxx`/`23xxx` del servidor tienen prioridad sobre la tabla genérica de categorías:

| Clasificación de `DbError` | Estado HTTP | Cuerpo de la respuesta |
|---|---|---|
| `CkUnique` / `CkForeignKey` / `CkRestrictViolation` | `409 Conflict` | `"conflict"` / `"foreign key violation"` / `"restrict violation"` |
| `CkCheck` / `CkNotNull` / `CkDataException` | `422 Unprocessable Entity` | `"validation failed"` / `"missing required field"` / `"value out of range"` |
| `EcTransient` (`TimedOut`, `ConnectionFailed`, `PoolFailure`, `QueryFailed` / `Adapter` reintentables) | `503 Service Unavailable` | `"service temporarily unavailable"` |
| `EcSecurity` (`AuthFailed`) | `403 Forbidden` | `"access denied"` |
| `EcUpstream` (`DecodeFailed`, `QueryFailed` / `Adapter` no reintentables) | `502 Bad Gateway` | `"upstream error"` |
| `EcPermanent` | `500 Internal Server Error` | `"internal error"` |
| `EcClient` (`Cancelled`, `EncodeFailed`, `CkOther`) | `400 Bad Request` | Resumen seguro para el público de `DbError.message()` |

Importa con `mount` `core.database.common.into_response.*` junto con `core.net.weft.error.IntoResponse` al convertir valores `DbError` a través de fronteras genéricas de `IntoResponse`. [Puente de respuestas HTTP](https://github.com/verum-lang/verum/blob/main/core/database/common/into_response.vr)

## L0 — sistema de archivos virtual {#l0-virtual-filesystem}

El protocolo `VfsProtocol` abstrae el almacenamiento; el código de producción y
el de pruebas se comunican con esta superficie de manera uniforme.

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

Cada proveedor declara su tipo asociado `File`. Los registros compartidos
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` y `ShmLockFlags`
exponen sus campos para que los proveedores puedan leer peticiones e informar
capacidades. `VfsError` expone `kind` y `message` para que los llamadores
gestionen fallos de almacenamiento. `flags_default`, `flags_rwc`, `flags_ro`,
`sync_default`, `sync_full` y `device_flags_default` suministran los valores
iniciales correspondientes.

| Motor | Propósito |
|---------|---------|
| `MemDbVfs` | Puramente en memoria para bases de datos `:memory:` y ejecuciones DST |
| `MockVfs` | Inyección de fallos —`inject_crash_after_fsync(n)`, `inject_partial_write(offset, bytes)`, `set_disk_full_after(cap_bytes)`, `power_cycle()`, `num_blobs()`— para pruebas de determinismo |
| `PosixVfs` | Motor Linux / macOS (`@cfg(any(target_os = "linux", target_os = "macos"))`); `open` + `pread` + `pwrite` + `fsync` + bloqueo consultivo POSIX |
| `Win32Vfs` | Motor Windows (`@cfg(target_os = "windows")` en `l0_vfs/win32_vfs.vr`); VFS síncrono de manejadores de archivo de Windows que reexporta `file_vfs.{FileVfs, DatabaseFile}` |

### Bloqueo de SQLite de cinco estados {#five-state-sqlite-locking}

La máquina de estados de bloqueo a nivel de archivo de SQLite está modelada en `core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (lectura)
    Shared --> Reserved: acquire_reserved (intención de escritura)
    Reserved --> Pending: acquire_pending (espera de exclusivo)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST` y `SHARED_SIZE` coinciden con
las constantes de desplazamiento de bytes en la especificación de formato de
archivo de SQLite para que la disposición en disco sea compatible en ida y vuelta
con C-SQLite.

## L1 — paginador (actor) {#l1-pager-actor}

El paginador posee la caché de páginas y el diario WAL / de reversión. Se ejecuta
como un actor supervisado —cada lectura / escritura / `begin_tx` / `commit` pasa
por un buzón tipado—, lo que significa que:

- Los lectores concurrentes comparten una instantánea a través del WAL sin bloquearse.
- Una petición malformada nunca provoca un pánico en el actor: las comprobaciones
  de invariantes se ejecutan antes de confirmar la mutación.
- La creación de puntos de control (*checkpointing*) se ejecuta en su propio
  actor hermano; la contrapresión viaja mediante el tamaño del buzón del actor,
  no mediante un mutex global.

## L2 — capa de registros {#l2-record-layer}

Registros codificados con varint y las reglas de coerción de «afinidad de tipos»
de SQLite (`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). La colación es
conectable mediante la estructura de registro `Collation` (`CollationKind`,
`UserCollationFn` y `CollationRegistry`); `BINARY`, `NOCASE` y `RTRIM`
vienen incluidos en el árbol.

## L4 — VDBE {#l4-vdbe}

El VDBE es una máquina virtual de bytecode SSA basado en registros, la misma
máquina abstracta que utiliza la implementación en C de SQLite. Los programas
compilados por L5 se ejecutan en L4 mediante `PreparedStatement.step()`, que
devuelve uno de los siguientes valores:

```verum
public type StepResult is
    | Done                              // sentencia completada
    | Row(reg_start: Int, n_cols: Int)  // inicio de fila + número de columnas; llama a column(i) para leer
    | Yield                             // cesión de corrutina (CTE recursivo, disparadores)
    | ExecError(code: Int, msg: Text);  // código de error extendido de SQLite + mensaje
```

El flujo SSA opcional eleva un programa de registros con
`lift_vdbe_to_ssa(&program)`. Devuelve `Result<SsaProgram, Text>`.
Un programa exitoso puede optimizarse o pasarse a `lower_ssa_to_vdbe`.
En una bifurcación o bucle, una lectura de registro utiliza el valor de la
arista que realmente entró en el bloque. Una lectura de registro antes de su
primera escritura utiliza su valor inicial procedente de `VdbeState`. Los estados
nuevos inicializan los registros a SQL `NULL`, y `set_reg` puede suministrar una
entrada explícita antes de la ejecución. La elevación devuelve un error con la
dirección de la instrucción cuando encuentra una operación no soportada, como la
vinculación de un parámetro posicional.

### Funciones SQL integradas y metadatos de distribución {#sqlite-builtins-and-distribution}

`core.database.sqlite.native.builtins` organiza el catálogo de funciones SQL integradas de SQLite detrás de una única autoridad de códigos de codificación (*wire codes*) (`builtins.registry`) y un despachador (`builtins.dispatch.eval_scalar`):

| Módulo | Cobertura |
| --- | --- |
| `builtins.registry` | Biyección de códigos de codificación (*wire codes*) de `ScalarKind` (`kind_code` / `kind_from_code`), alias de `kind_from_name` insensibles a mayúsculas y minúsculas (`substring`, `power`, `ceiling`), validación de `Arity` y taxonomía `AggregateKind` |
| `builtins.dispatch` | `eval_scalar(&ScalarKind, &List<Register>) -> Result<Register, Text>` que enruta opcodes `ScalarFn` de la VDBE a las familias de cadenas, numéricas, matemáticas, de metadatos y de fecha y hora (incluida la inversión de `KNotLike` y los errores de desbordamiento de `Int64.MIN` en `KAbs`) |
| `builtins.string_fns` | `length`, `lower`/`upper`, `substr` con índice basado en 1, `trim`/`ltrim`/`rtrim` de 1 y 2 argumentos, `replace`, `instr`, `hex`/`unhex`, `unicode`/`char_from_codepoints`, `concat`/`concat_ws`, `sql_quote`, `like` (con `ESCAPE`), `glob` y `soundex` |
| `builtins.numeric_fns` | `abs`, `round`, `sign`, `coalesce`, `ifnull`, `nullif`, `min_var`/`max_var` escalares, `iif`, `RngState` (`random`/`random_blob`), `zero_blob` y `likely`/`unlikely`/`likelihood` |
| `builtins.math_fns` | Funciones matemáticas integradas IEEE (`pi`, `sqrt`, `ceil`, `floor`, `trunc`, `exp`, `ln`, `log`/`log2`/`log10`, `pow`, `modulo`, trigonométricas, trigonométricas inversas, hiperbólicas, `degrees`/`radians`) con semántica `RNull` ante errores de dominio |
| `builtins.aggregate_fns` y `builtins.window_fns` | Acumuladores con estado para `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `TOTAL`, `GROUP_CONCAT`, `STRING_AGG` y funciones de ventana sobre marcos (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`) |
| `builtins.datetime_fns` y `builtins.meta_fns` | Conversiones entre `Calendar` gregoriano proléptico y fechas julianas, análisis ISO-8601, `date_fn`/`time_fn`/`datetime_fn`/`julianday`/`unixepoch`/`strftime`/`timediff`, modificadores de fecha, `typeof_value`, cadenas de versión y contadores DML de `MetaCtx` |
| `builtins.json_fns` y `builtins.json_path` | Análisis, validación y extracción JSON1 (`json_valid`, `json_canonical`, `json_type`, `json_array_length`, `json_extract`, `json_array`, `json_object`, `json_quote`), gramática de rutas (`parse_path`), mutadores puros (`SmSet`/`SmInsert`/`SmReplace`, `apply_remove`) y `apply_patch` de RFC 7396 |

Los metadatos de compilación hermanos residen bajo `core.database.sqlite.native.distribution`: `version` (`DistributionVersion`, `loom_version`, `version_string`, `sqlite_version_compat`, `precedes`/`at_least`), `features` (`FeatureFlag`, `loom_features`, `enabled_features`, `feature_enabled`/`feature_lookup` insensibles a mayúsculas y minúsculas, con `ENABLE_LOAD_EXTENSION` desactivado por defecto) y `manifest` (`BuildManifest`, `manifest_default`, `has_feature`, `one_line_summary`).

## L5 — interfaz de SQL {#l5-sql-frontend}

Flujo clásico: lexer → analizador sintáctico → AST → resolvedor (vinculación de
nombres + afinidad de tipos) → planificador (modelo de costos de espacio de
búsqueda) → generador de código (bytecode VDBE). Superficie SQL soportada:

| Categoría | Superficie |
|----------|---------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (uniones, subconsultas, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Expresiones | aritmética, comparación, `IS NULL`, `IN (…)`, `CASE … WHEN`, funciones escalares integradas |

El analizador sintáctico de SQL nativo acepta `ON CONFLICT … DO NOTHING` y
`ON CONFLICT … DO UPDATE SET …` en un `INSERT`. Preserva el orden de las
cláusulas de conflicto, sus predicados `WHERE` y expresiones como
`excluded.name`. Ejecutar cualquiera de las dos formas a través de la base de
datos nativa devuelve un error de planificación antes de que cambie ninguna
fila.

Las características SQL extendidas (CTE recursivo, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) se exponen a través del catálogo de `core.database.sqlite.native`:
el motor reconoce las formas de palabras clave y devuelve un diagnóstico
estructurado de *característica no soportada* para que los llamadores puedan
detectarlo y recurrir a una alternativa en lugar de fallar en mitad de la
consulta.

## L6 — sesión {#l6-session}

`SqliteNativeConnection` contiene:

- el `SqliteFile` abierto (mediante L0)
- el manejador del paginador (referencia de actor)
- una `SchemaCache` — catálogo en memoria de tablas / índices / disparadores,
  actualizado por DDL
- el estado de transacción (`TxState` que rastrea `TxMode.TmAutocommit` /
  `TmDeferred` / `TmImmediate` / `TmExclusive`)

`PreparedStatement.sql_text()` toma prestado el SQL original del programa
compilado. Preserva los espacios en blanco y comentarios entre reinicios de
sentencia. SQLite resuelve cada nombre de tabla frente al catálogo de la conexión
cuando prepara una sentencia. Las lecturas, inserciones, actualizaciones y
eliminaciones se dirigen a las filas de esa tabla. Una consulta compuesta puede
leer varias tablas en la misma conexión. Cada sentencia preparada lee una
instantánea de las filas en memoria para sus raíces de tabla. Cerrar o reabrir un
cursor preserva los cambios de la sentencia. Después de que un escritor manual
alcance `StepResult.Done`, pasa la sentencia a `Database.flush_statement`.
Devuelve la sentencia si tiene éxito. Una sentencia fallida deja intactas las
filas de la conexión. Si otra sentencia ha cambiado la misma raíz, prepara de
nuevo el escritor a partir de las filas más recientes.

La API de transacciones de la conexión restaura sus filas en memoria al hacer
*rollback* y las retiene al hacer *commit*. El cursor en memoria identifica una
fila de tabla por su posición. Eliminar una fila precedente puede cambiar el
ROWID reportado de la fila.

### Proveedores de tablas virtuales {#virtual-table-providers}

Un proveedor implementa `VirtualTable` desde `core.database.sqlite.native.vtabs.protocol`.
Sus métodos `create` y `connect` devuelven un `VtabSchema` que describe las
columnas, sus afinidades y qué columnas están ocultas. En `best_index`, el
proveedor lee las restricciones y el orden solicitado desde `IndexInfo` (usando
auxiliares de `vtabs.index_info`: `add_constraint`, `add_order_by`,
`use_constraint`, `op_name` y `count_usable`). Para
cada restricción que acepta, establece la entrada correspondiente de
`constraint_usage`. Un `arg_slot` positivo asigna un argumento de base uno al
método `filter` del cursor. Cero deja la restricción sin usar. Establece `omit`
solo cuando el cursor aplica la restricción por sí mismo.

`vtabs.registry` mantiene los enlaces de módulos por conexión
(`registry_with_builtins` preregistra `dbstat`, `generate_series`,
`pragma_table_info`, `pragma_index_list`, `pragma_index_info`,
`pragma_foreign_key_list`, `json_each` y `json_tree`, y soporta `find`
insensible a mayúsculas y minúsculas además de `register` definido por el
usuario). Las implementaciones integradas de tablas virtuales se distribuyen
bajo `core.database.sqlite.native.vtabs`: `generate_series` (secuencias
enteras ascendentes y descendentes con `start`/`stop`/`step` ocultos), `csv`
(`parse_row_at`/`parse_all` conformes a RFC-4180, `options_tsv`,
`infer_schema` con reconocimiento de cabecera y `CsvCursor`), `dbstat`
(esquema y cursor de estadísticas por página), `json_each` (cursor de hijos
inmediatos `json_each` y cursor recursivo `json_tree`), `pragma_table`
(envoltorios de esquema y cursor para PRAGMAs de introspección), `rtree`
(índice espacial N-dimensional en memoria) y `fts5` (búsqueda de texto
completo con índice invertido multisegmento y tokenizadores `simple`,
`porter`, `unicode61` y `trigram`, compactación de niveles mediante `merger`,
evaluación de consultas `MATCH` con clasificación BM25, recuperación de
espacio DML mediante lápidas (*tombstones*) y auxiliares
`highlight`/`snippet`/`bm25_for_row`).

### Subsistemas de tiempo de ejecución, mantenimiento y verificación de Loom {#loom-subsystems}

Subsistemas independientes adicionales en Verum puro bajo `core.database.sqlite.native` cubren la planificación de consultas, vistas, estadísticas, disparadores, copia de seguridad en línea, comprobaciones de integridad, compactación (vacuum), despacho de ganchos, simulación determinista y pruebas diferenciales:

| Subsistema | Módulos | Superficie |
| --- | --- | --- |
| **`planner_cost`** | `cost`, `stats`, `selectivity`, `join_order`, `explain` | Modelos de costo `AccessMethod` (`estimate_full_scan`, `estimate_rowid_lookup`, `estimate_index_seek`, `estimate_index_range`, `estimate_covering_index`), `TableStats`/`IndexStats`/`StatsRegistry`, combinadores de selectividad `PredicateKind`, ordenamiento de uniones `greedy`/`dp_choose` y `ExplainBuilder` |
| **`views`** | `spec`, `store` | Metadatos `ViewDef` (ámbito temporal/de esquema y aridad explícita de alias de columna) y registro por conexión en `ViewStore` (`add` con manejo de `IF NOT EXISTS`, `lookup`, `names` y `drop_named`) |
| **`statistics`** | `stat1`, `histogram`, `analyze`, `selectivity` | Tablas de duplicados de prefijo `sqlite_stat1` (`Stat1Row`, `Stat1Table`), histogramas acumulados de muestras `sqlite_stat4` (`Stat4Histogram`), máquina de estados multitabla `AnalyzeEngine` y estimación de selectividad `PredicateShape` (`estimate_with_stat1`, `estimate_with_stat4`, `combine_and`, `combine_or`) |
| **`triggers`** | `spec`, `store`, `fire` | `TriggerTiming`/`TriggerEvent` (incluidos filtros de columna `UPDATE OF`), búsqueda y eliminación en `TriggerStore`, validación `OLD`/`NEW` en `RowBinding`, acciones de conflicto `RAISE(...)` y guardas de profundidad de recursión |
| **`backup`** | `state`, `policy`, `progress` | Máquina de estados por fases `BackupEngineHandle` (`Initialised` → `Streaming` → `Done`/`Failed`) con reversión por relectura, implementaciones de `ThrottlePolicy` (`UnlimitedThrottle`, `BoundedPagesThrottle`, `AdaptiveThrottle`), e instantáneas de ETA y `render` de una sola línea en `ProgressTracker` |
| **`integrity`** | `error`, `mode`, `report`, `engine` | Taxonomía `IntegrityError` de quince variantes en cinco categorías `ErrorClass`, filtrado `CheckMode` (`integrity_check`, `quick_check`, `foreign_key_check`, `cell_size_check`), recuento en `IntegrityReport` y ejecución por fases de `IntegrityEngine` |
| **`vacuum`** | `mode`, `incremental`, `relocator`, `engine` | Matriz de permisos `AutoVacuumMode` / `VacuumOp` (`NONE`, `FULL`, `INCREMENTAL`), recorte LIFO de la lista libre en `IncrementalSession`, reasignación de punteros de página en `Relocator` y máquina de fases de VACUUM completo en `Engine` |
| **`hooks_api`** | `op`, `registration`, `engine`, `callback_registry`, `dispatcher` | `UpdateOp` (`SQLITE_INSERT`/`UPDATE`/`DELETE`), registro de manejadores con intercambio de ranura en `HooksEngine` para seis clases de ganchos y despacho tipado `HookCallbacks` en las ocho ranuras de ganchos |
| **`dst`** | `seed`, `op`, `fault`, `generator`, `oracle`, `harness`, `bridge` | `DstSeed` reproducible basado en xoshiro256**, `DbOp`/`DstOpStream`, `Fault`/`FaultSchedule` (precedencia de `FaultPowerLoss`), `DstGenerator`, `Oracle` de durabilidad/atomicidad, `DstHarness` y `bridge.drive` independiente del almacenamiento (en modo de reproducción de ejecución mientras sigue en curso la inyección de fallos VFS a nivel de paginador) |
| **`differential`** | `case`, `result`, `compare`, `oracle` | Definiciones de configuración y modo `DifferentialCase`, instantáneas de filas y efectos secundarios `RunResult`, `compare` de cuatro modos (`CmExactRows`, `CmRowsetEquivalent`, `CmErrorClass`, `CmSideEffect`) y resúmenes de divergencias de `DifferentialOracle` |
| **`auth`** | `action`, `decision`, `dispatch` | Formateo de `AuthAction` y predicados DML/DDL/metadatos/lectura, precedencia de `AuthDecision` (`Deny > Ignore > Allow`) y `Authorizer` con ganchos integrados `AllowAll`/`AuthReadOnly` |
| **`bind`** | `error`, `param`, `index`, `bindset` | Códigos de SQLite de `BindError`, `TypedParam` de seis variantes (incluido `TpZeroBlob`), deduplicación de ranuras de cinco formas en `ParamIndex` y cumplimiento de `bind`/`reset`/`clear` en `BindSet` |
| **`export`** | `value`, `schema_dump`, `data_dump`, `restore` | Renderizado de literales SQL `ExportValue` y puente L6 `from_sql_value`, `dump_schema` ordenado por dependencias, emisores de filas `DfInsert`/`DfCsv`/`DfJsonl` y `RestoreEngine` consciente de comillas y comentarios |
| **`uri`** | `decode`, `params`, `parser` | `percent_decode` conforme a RFC 3986, fusión de bolsa de consulta `UriOpenMode`/`CacheMode`/`UriParams` y análisis de URI `file:` |
| **`text_encoding`** | `kind`, `bom`, `detect_encoding` | Constantes SQLite de `TextEncoding`, detección de BOM UTF-8/UTF-16LE/UTF-16BE y heurísticas de codificación por bytes nulos sin BOM |
| **`datetime`** | `instant`, `julian`, `iso`, `modifier`, `format` | `DatetimeInstant` en milisegundos, conversiones julianas de Fliegel–Van Flandern, análisis/renderizado ISO-8601, 14 modificadores de fecha de SQLite y formateo `strftime` |
| **`explain`** | `query_plan`, `vdbe_row`, `formatter` | Bosques `QueryPlanTree`, tablas de opcodes `VdbeExplainTable` y renderizadores `format_query_plan`/`format_vdbe` compatibles con la CLI |
| **`limits`** | `dimension`, `policy`, `breach`, `tracker` | Siete topes de `LimitDimension`, políticas `Permissive`/`SoftWarn`/`Strict`, `BreachJournal` y comprobaciones de cuota de `LimitTracker` |
| **`sql_render`** | `literal`, `expand`, `normalize` | Escapado de literales SQL, expansión de marcadores `?` posicionales/numerados (`sqlite3_expanded_sql`) y normalización de consultas para caché de planes (`sqlite3_normalized_sql`) |
| **`txn`** | `state`, `autocommit`, `engine` | `TxnState` (`NONE`/`READ`/`WRITE`), `AutocommitFlag` y seguimiento por esquema de `TxnEngine` entre bases de datos adjuntas |
| **`column`** | `spec`, `value`, `coerce`, `row` | Metadatos `ColumnSpec`/`ColumnSpecList`, `ColumnValue` de cinco clases, coerciones de SQLite `to_int64`/`to_double`/`to_text`/`to_blob` y accesores de `ResultRow` |
| **`journal_mode`** | `mode`, `semantics`, `transition` | Seis variantes de `JournalMode` (`delete`/`truncate`/`persist`/`memory`/`wal`/`off`), predicados de seguridad ante fallos y concurrencia, y secuenciación de pasos de `TransitionPlan` |
| **`lockfile`** | `region`, `state`, `transition` | Constantes de bloqueo por rango de bytes a 1 GiB de SQLite (`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST`), jerarquía `LockState` de cinco estados y derivación de legalidad/operaciones de `LockTransitionPlan` |
| **`log`** | `level`, `record`, `sink`, `engine` | Mapeo de `SqliteLogLevel` (`notice`/`warning`/`error`), filtros de umbral `LogSink` y despacho en búfer circular acotado `LogEngine` (`sqlite3_log`) |
| **`complete`** | `state`, `scanner`, `engine` | Escáner de completitud de sentencias SQL `sqlite3_complete_bytes` consciente de comillas, comentarios y profundidad de anidamiento de `CREATE TRIGGER ... BEGIN ... END;` |
| **`concurrency`** | `busy`, `deadlock`, `pool`, `snapshot`, `thread_safety` | `BusyPolicy` (`NoRetry`, `ConstantRetry`, `ExponentialRetry`), detector de ciclos `WaitForGraph` para DST, `DbConnectionPool` LIFO con marca ABA, `SnapshotTable` de WAL y marcadores `ThreadSafetyMode` |
| **`profiler`** | `nodestat`, `opstat`, `session`, `report` | `NodeStatTable` por nodo del plan, `OpStatTable` por opcode, pila de ejecución `ProfileSession` y renderizador de texto `EXPLAIN ANALYZE` |
| **`shadow_tables`** | `autoindex`, `master`, `sequence`, `temp` | Generador de `sqlite_autoindex_<table>_<n>`, `MasterTable` (`sqlite_master`), `SequenceTable` (`sqlite_sequence` `AUTOINCREMENT`) y `TempMasterTable` (`sqlite_temp_master`) |
| **`status`** | `kind`, `counter`, `database`, `process`, `stmt` | Contadores de marca máxima (*high-water*) `StatusCounter`/`CounterPair` y telemetría de la API C de SQLite (`DbStatus`, `ProcessStatus`, `StmtStatus`) con `read_and_reset` aislado |
| **`dbstat`** | `page_stat`, `table_info`, `index_info`, `foreign_key_info`, `series` | Filas de utilización de páginas de árbol B (`DbStatTable`), conjuntos de esquema `pragma_table_info`/`pragma_index_list`/`pragma_foreign_key_list` y `generate_series` en flujo (`SeriesCursor`) |
| **`rtree`** | `bbox`, `node`, `split`, `tree`, `query` | Geometría `BoundingBox` N-dimensional, MBB de cobertura de `RNode` hoja/interior, `quadratic_split` de Guttman, inserción/búsqueda/eliminación en `RTree` y modos de `RangeQuery` |
| **`vtab_helpers`** | `distinct`, `in_iter`, `nochange`, `on_conflict`, `overload` | Códigos `DistinctHint` de tablas virtuales, iteradores `sqlite3_vtab_in_first`/`_in_next`, `NoChangeSignal`, `OnConflictAction` y `OverloadRegistry` |
| **`config`** | `global_op`, `db_op`, `value`, `engine` | Taxonomías de opcodes `SQLITE_CONFIG_*` y `SQLITE_DBCONFIG_*`, coerciones tipadas `ConfigValue` y compuertas de fase `ConfigEngine` (preinicialización / ejecución / apagado) |
| **`incrblob`** | `flags`, `error`, `handle`, `engine` | Modo `BlobOpenMode` (`ro`/`rw`), códigos `BlobError`, seguimiento de límites y reapertura en `BlobHandle`, y validación de lectura/escritura en `BlobEngine` |
| **`load_extension`** | `entry_point`, `policy`, `request`, `engine` | Derivación predeterminada del símbolo `sqlite3_<stem>_init`, interruptores independientes de `LoadExtPolicy` a nivel C y SQL, `AutoExtensionRegistry` y `LoadEngine.gate` |
| **`rbu`** | `stage`, `progress`, `outcome`, `handle` | Fases `RbuStage` de Resumable Bulk Update (`OAL` → `MOVE` → `CHECKPOINT` → `DONE`/`ERROR`), contadores monótonos `BpProgress`, resultados y manejadores `Rbu` |
| **`recover`** | `config`, `stats`, `outcome`, `handle` | Opciones `SQLITE_RECOVER_*` (`LOST_AND_FOUND`, `FREELIST_CORRUPT`, `ROWIDS`, `SLOWINDEXES`), contadores `RecoveryStats`, resultados y manejadores `Recover` con URI/callbacks |
| **`wal_index`** | `header`, `hash`, `reader`, `state` | Serialización de doble copia de 48 bytes de `WalIndexHeader`, tablas página-a-marco `HashGroup` de 8192 ranuras, seguimiento de marca baja de 5 ranuras `ReaderMarks` y `WalIndexState` |
| **`fuzz`** | `mutation`, `corpus`, `crash`, `grammar`, `format`, `wal` | Mutadores de gramática SQL, bytes de formato de archivo y marcos WAL (`Mutator`), `Corpus` con envejecimiento y `CrashBucket` con deduplicación por firma |
| **`opcode_catalog`** | `metadata`, `operand_shape`, `effects`, `error_codes` | Tabla congelada de códigos wire y nombres VDBE `OpcodeKind`, disposiciones de ranuras `OperandShape`, `Effects` de pureza/DML/elevación de bucles y mapeo `OpcodeErrorCode` → `OpcodeDbError` |
| **`result_codes`** | `changeset`, `checkpoint`, `function`, `vtab` | Códigos de la API C de SQLite `SQLITE_CHANGESET_*`, `SQLITE_CHECKPOINT_*`, `FunctionFlagBits` (`SQLITE_DETERMINISTIC`/`INNOCUOUS`/`DIRECTONLY`) y `SQLITE_INDEX_CONSTRAINT_*` |
| **`test_vectors`** | `varint`, `record_encoding`, `wal_checksum`, `btree_cell` | Vectores de referencia canónicos de formato binario para varints de 1–9 bytes, tipos seriales de registro, sumas de comprobación acumuladas WAL y celdas hoja/interiores de árbol B |
| **`window_frame_api`** | `frame_unit`, `frame_bound`, `exclude_clause`, `frame_spec` | Unidades de marco de ventana SQL (`ROWS`/`RANGE`/`GROUPS`), límites, políticas `EXCLUDE`, validación `is_well_formed` y predicados de ruta rápida para partición completa |
| **`errors`** | `code`, `message`, `engine` | Códigos primarios y empaquetado de `ExtendedCode` de 32 bits (`ExtIoErrRead`/`Write`), desplazamientos de análisis/errno del sistema en `SqlErrorMessage` y accesores `sqlite3_err*` |
| **`changes`** | `counter`, `engine`, `snapshot` | `ChangeCounter` por conexión (filas directas y auxiliares, `last_insert_rowid`), envoltorios de 32/64 bits `sqlite3_changes*` y deltas `ChangeSnapshot` |
| **`busy_timeout`** | `handler`, `timeout`, `engine` | `BusyHandlerKind`/`BusyDecision`, esquema de espera progresiva de SQLite (`sleep_ns_for_attempt`) y reemplazo de manejador de ranura única en `BusyEngine` |
| **`close_api`** | `mode`, `state`, `engine` | `CloseMode` (`CmStrict`/`CmDeferred`), `ConnectionState` (`CsLive`/`CsZombie`/`CsClosed`) y semántica de `CloseEngine`: `SQLITE_BUSY` frente al drenado de `close_v2` |
| **`deserialize`** | `flags`, `image`, `engine` | Conjunto de indicadores `FlagSet` de `SQLITE_DESERIALIZE_*`, imagen por páginas `DbImage` con numeración desde 1, `SerializeEngine` con relleno de ceros y validación/precedencia de solo lectura en `DeserializeEngine` |
| **`memory_stats`** | `counter`, `engine`, `release` | Límites blandos y duros del montón en `MemoryCounter`, envoltorios de reinicio `sqlite3_memory_used`/`highwater` y seguimiento de cuotas de liberación `RelaxationAttempt` |
| **`autovacuum_pages_api`** | `request`, `decision`, `engine` | Cálculo de fracción de páginas libres en `AutoVacuumRequest`, `DecisionOutcome` (`default_policy`/`threshold_policy`) e invocación de callbacks en `AutoVacuumEngine` |
| **`backup_api`** | `handle`, `outcome`, `request` | Seguimiento de progreso por recuento de páginas en `BackupHandle`, `BackupOutcome` (`BoOk`/`BoDone`/`BoBusy`/`BoLocked`/`BoFailed`) y `BackupStepRequest` (`from_n_pages`) |
| **`bind_pointer`** | `tag`, `handle`, `engine` | Etiquetas de puntero conocidas de SQLite (`carray`/`json`/`regexp`/`series`), `TagRegistry`, `TypedPointer` y `BindPointerEngine` filtrado por etiqueta con numeración desde 1 |
| **`changegroup`** | `group`, `ingest`, `outcome` | Seguimiento de tablas y tamaño consciente del esquema en `Changegroup`, `IngestKind` (`IkBuffered`/`IkIterator`) y `AddOutcome`/`OutputOutcome` |
| **`changeset_iter`** | `op`, `iter_state`, `apply` | Predicados de tabla de columnas `ChangeOp` (`INSERT`/`UPDATE`/`DELETE`), `IteratorState`, `FilterVerdict`, `ApplyFlags` y `ApplyOutcome` |
| **`checkpoint_api`** | `autoconfig`, `progress`, `request` | Disparadores de umbral de páginas `AutoCheckpoint` (1000 páginas por defecto), cálculo de marcos restantes en `CheckpointProgress` y `CheckpointRequest` |
| **`context_api`** | `auxdata`, `result`, `context` | Ranuras de manejador por argumento en `AuxRegistry`, variantes `FnResult` y `FunctionContext` (`sqlite3_aggregate_context`, auxdata, `sqlite3_result_subtype`) |
| **`create_collation`** | `spec`, `needed`, `outcome` | Descriptores UTF-8/UTF-16/diferidos en `CollationSpec`, `NeededHook`/`NeededOutcome` y comprobaciones de codificación `validate` |
| **`create_function`** | `kind`, `spec`, `outcome` | `FunctionKind` (`FkScalar`/`FkAggregate`/`FkWindow`), `FunctionSpec`/`pure_spec` y comprobaciones `validate_n_arg` (`-1..=127`) |
| **`cte_api`** | `materialization`, `definition`, `clause` | `MaterializeHint` (`MATERIALIZED`/`NOT MATERIALIZED`), metadatos de columnas y recursividad en `CteDefinition` y búsqueda/detección de duplicados en `WithClause` |
| **`exec`** | `callback`, `row`, `engine` | `CallbackDecision` (`CdContinue`/`CdAbort`), registros tipados `ExecRow`/`ExecColumn` y `ExecOutcome` (`EoOk`/`EoAborted`/`EoError`) |
| **`file_control`** | `opcode`, `request`, `result` | Códigos y capacidad de escritura de `FileCtrlOp` (`SQLITE_FCNTL_*`), `FileCtrlRequest` y cascada en la cadena VFS de `FileCtrlResult` (`should_cascade`) |
| **`filename_api`** | `filename`, `uri`, `engine` | Derivación de archivos auxiliares en `FilenameHandle` (`-journal`, `-wal`, `-mj`), `UriParameters` ordenados y accesores `sqlite3_uri_{parameter,boolean,int64,key}` |
| **`finalize`** | `action`, `outcome` | Reglas de preservación de enlaces en `FinalizeAction` (`FaFinalize`/`FaReset`/`FaClearBindings`) y consolidación de errores persistentes del último paso en `FinalizeOutcome` |
| **`free_api`** | `ptr`, `engine` | Centinelas NULL de `OpaqueHandle` y `FreeEngine` (`sqlite3_malloc`/`malloc64`/`realloc`/`free`/`msize`) con preservación del manejador ante OOM por límite duro |
| **`freelist_api`** | `kind`, `trunk` | `FreePageKind` (`FkTrunk`/`FkLeaf`), capacidad troncal con encabezado de 8 bytes y ranuras de 4 bytes (`max_leaves_in_trunk`) y geometría de `TrunkHeader` |
| **`fts5_api`** | `api`, `registration` | Control de versión vtable de `Fts5Api` (`iVersion >= 3` para tokenizadores v2) y tablas de registro de tokenizadores y funciones auxiliares `Fts5Registry` con comprobación de duplicados |
| **`fts5_ranking_api`** | `params`, `score` | Validación de `Bm25Params` (`k1=1.2`, `b=0.75`) y puntuación BM25 con `idf_rank`, `term_score`, `accumulate` y polaridad invertida `sqlite_polarity` |
| **`full_outer_join_api`** | `join_kind`, `pair`, `plan` | Reglas de preservación y bloqueo de reordenamiento en `JoinKind`, constructores `ON`/`NATURAL` en `JoinAliasPair` y `JoinStrategy` (`JsLeftThenRightFillup` para FULL OUTER JOIN) |
| **`generated_col_api`** | `storage`, `spec` | `GenStorage` (`VIRTUAL` predeterminado frente a `STORED` con consumo en disco) y elegibilidad de restricciones en `GeneratedColSpec` (`allowed_in_constraint`) |
| **`get_table_api`** | `matrix`, `engine` | Almacenamiento de encabezados y filas en `ResultMatrix` (celdas aplanadas `(nRow + 1) * nColumn`) y validación de aridad de `sqlite3_get_table` / `sqlite3_free_table` |
| **`having_clause_api`** | `reference`, `rule` | Clasificación `ExprRefKind` y `HavingClauseVerdict` (`classify`) que rechaza columnas desnudas y cláusulas HAVING sin agregados cuando falta GROUP BY |
| **`hot_journal_detector`** | `signal`, `verdict` | Sondeos `HotJournalSignal` y `HotJournalVerdict` de cinco estados (`VdNoJournal`/`VdStaleEmpty`/`VdOwnedByWriter`/`VdMalformed`/`VdHot`) para decisiones de reproducción de diario |
| **`identifier_quote_api`** | `style`, `classify` | Reglas de escape de `QuoteStyle` (SQL-92 `"..."`, MSSQL `[...]`, MySQL `` `...` ``), clasificación de delimitadores `classify` y gramática de identificadores `bare_is_valid` |
| **`index_key_sort_api`** | `nulls_policy`, `key_column` | Resolución de `NullsPolicy` (`NULLS FIRST`/`LAST`/`DEFAULT`) para ASC/DESC, `compare_null_vs_val` y constructores de ordenación/colación `KeyColumn` |
| **`index_variants`** | `kind`, `descriptor`, `estimator` | `IndexKind` (`PLAIN`/`UNIQUE`/`PARTIAL`/`EXPRESSION`/`COVERING`), cobertura/formateo en `IndexDescriptor` y clasificación del planificador con `CostAdjustment` |
| **`initialize`** | `phase`, `engine` | `InitPhase` (`IpFresh`/`IpBringing`/`IpRunning`/`IpFailed`) y puesta en marcha idempotente de subsistemas en `InitEngine` / `drive_full` |
| **`integer_overflow_api`** | `policy`, `arithmetic` | Valores predeterminados de `OverflowPolicy` (`OpPromoteReal`/`OpWrap`/`OpError`) y comprobaciones exactas de desbordamiento `Int64` para `add`/`sub`/`mul`/`div`/`neg` (incluido `INT64_MIN`) |
| **`integrity_walker_api`** | `finding`, `walker` | `FindingKind` de ocho variantes con rangos de severidad estructural/lógica y acumulación de líneas `PRAGMA integrity_check` en `WalkerIntegrityReport` |
| **`interrupt`** | `token`, `engine` | Máquina de estados `InterruptReason`/`InterruptToken` (`ItArmed` → `ItFiring` → `ItServed`), `sqlite3_interrupt`/`is_interrupted` y `check_vdbe_tick` |
| **`interrupt_deadline`** | `deadline`, `engine` | `Deadline` monótono en nanosegundos (`armed_at`/`disarm`/`has_elapsed`/`remaining_ns`) y controlador de ticks de disparo único `DeadlineEngine` |
| **`io_methods`** | `method_set`, `version` | Conjuntos de capacidades v1/v2/v3 de `sqlite3_io_methods` (`supports_wal`, `supports_mmap`) y validación de coherencia de `IoMethodsVersion` |
| **`iter`** | `outcome`, `cursor`, `collect` | `RawStepOutcome` (`SQLITE_ROW`/`DONE`/`BUSY`/`ERROR`/`MISUSE`), guarda terminal `StmtCursor` y controladores `step_once`/`collect_all` |
| **`journal_header_api`** | `constants`, `header` | Firma mágica de 28 bytes del encabezado del diario de reversión (`0xD9D505F920A163D7`), validación de tamaños de sector/página como potencias de dos y centinela de longitud desconocida `0xFFFFFFFF` |
| **`json1_fn_taxonomy`** | `kind`, `entry` | Cinco clases de pureza/salida `JsonFnKind` y el registro `FnEntry` de 16 funciones JSON1 de SQLite con comprobaciones de aridad fija/variádica |
| **`json_each_api`** | `mode`, `row_shape` | `WalkMode` (`json_each` frente a `json_tree` recursivo), predicados de contenedor/escalar `JsonTypeName` y metadatos `WalkRow` de 8 columnas |
| **`json_path_api`** | `segment`, `path` | `PathSegment` (`$`, `.key`, `[n]`, `[#-n]`, `.**`), además de buena formación de `JsonPath`, detección de comodines y compuertas de ruta concreta |
| **`json_subtype`** | `tag`, `dispatch` | Etiqueta de subtipo `'J'` (`0x4A`), nibbles de 4 bits `JsonbKind` (`0x0..0xF`) y reglas de propagación/eliminación de subtipos en `FunctionFlags` |
| **`jsonb_binary_format`** | `element`, `header` | Taxonomía de nibbles `JsonbElementType` de 13 variantes y códec `Header` JSONB en línea de 1 byte / extendido de 1-2-4-8 bytes con comprobaciones de carga vacía |
| **`keyword_api`** | `table`, `engine` | Tabla estable en mayúsculas de palabras clave de SQLite (`keywords`, `keyword_count`) y `sqlite3_keyword_check` insensible a mayúsculas con límite de longitud |
| **`keyword_conflict_table`** | `class_`, `entry` | `KeywordClass` (`KcFullReserved`/`KcContextReserved`/`KcFallback`), usabilidad por posición gramatical y `find` insensible a mayúsculas |
| **`limits_api`** | `category`, `budget` | Las 12 categorías `SQLITE_LIMIT_*`, límites máximos `default_hard_max` y semántica de consulta/reducción/acotación de `LimitBudget.sqlite3_limit` por conexión |
| **`lookaside_allocator_api`** | `config`, `stats` | `LookasideConfig` (120 KB predeterminados, modo de dos tamaños, comprobaciones de ajuste de ranura) y seguimiento de tasa de aciertos, agotamiento y picos en `LookasideStats` |
| **`malloc_fault_injection`** | `schedule`, `engine` | Planificaciones deterministas de pruebas ENOMEM (`FsDisabled`/`FsAfterNth`/`FsEveryNth`/`FsAlways`) y contador de fallos `FaultEngine.tick` |
| **`master_btree_meta`** | `meta`, `row` | Índices `MetaSlot` del encabezado de base de datos (`0..7`, `15`), comprobaciones de formato de esquema `WITHOUT ROWID` y predicados `SchemaRow` de `sqlite_schema` / autoíndices |
| **`math_fn_package`** | `kind`, `registry` | Siete grupos de funciones matemáticas de SQLite (`MathKind`) y el registro `MathEntry` de 30 entradas con búsqueda de aridad variádica para `log` |
| **`mem_methods`** | `vtable`, `stats`, `engine` | Comprobaciones de viabilidad de `sqlite3_mem_methods` (`is_viable`/`missing_methods`), contabilidad en `MemMethodStats` y `default_roundup` de 8 bytes |
| **`memdb_vfs_api`** | `policy`, `uri` | Límites de tamaño máximo e inmutabilidad en `MemdbPolicy` (`fits`, `set_max_bytes`) y análisis de modos de caché URI `:memory:` / `file:/memdb` en `MemdbOpenSpec` |
| **`mmap_region_api`** | `policy`, `region` | Acotación del techo `SQLITE_MAX_MMAP_SIZE` en `MmapPolicy` y geometría de contención y solapamiento de desplazamientos/rangos en `MmapRegion` |
| **`mutex`** | `kind`, `state`, `methods` | Once códigos de SQLite `MutexClass`, reglas de propiedad rápida frente a recursiva en `MutexState` y `MutexMethods` (`NoopMethods`/`TrackingMethods`) |
| **`mutex_assertions`** | `mode`, `engine` | `BuildMode` (`BmDebug`/`BmRelease`) y comprobaciones de depuración `sqlite3_mutex_held` / `sqlite3_mutex_notheld` en `MutexAssertEngine` frente a operaciones nulas en lanzamiento |
| **`next_stmt`** | `stmt_list`, `engine` | Registro de sentencias activas ordenado por inserción `StmtList` y recorrido de sentencias de conexión `sqlite3_next_stmt` / `walk_all` |
| **`omit_join_ordering`** | `reason`, `lattice` | Siete variantes de barrera de reordenación `Reason` (`CROSS JOIN`, uniones externas, CTE materializadas) y retículo de mapa de bits `join`/`meet`/`has_any_hard_barrier` |
| **`open_v2`** | `flags`, `target`, `result` | Validación de indicadores `SQLITE_OPEN_*` en `OpenV2Flags`, resolución de `OpenTarget` (`OtFile`/`OtMemory`/`OtTemporary`/`OtUri`) y resultados `OpenResult` |
| **`os_init_api`** | `phase`, `engine` | `OsPhase` (`OsFresh`/`OsInitialised`/`OsTornDown`) y seguimiento idempotente de llamadas `sqlite3_os_init` / `sqlite3_os_end` en `OsInitEngine` |
| **`overflow_page_api`** | `layout`, `chain` | Geometría de encabezado de página de desbordamiento de 4 bytes (`usable_payload`, `max_local`/`min_local`, `inline_bytes_for_overflow`) y recuentos de páginas en `OverflowCursor` |
| **`page_struct`** | `extra`, `page` | Alineación `round_up` de 8 bytes para `SQLITE_CONFIG_PCACHE_HDRSZ` (`ExtraSlot`) y predicados de asignación/ranura adicional en `PcachePage` |
| **`pager_state_machine`** | `state`, `transition` | Siete invariantes de bloqueo/lectura/escritura de `PagerState` y transiciones `step` de `PagerEvent` (`OPEN` → `READER` → `WRITER_*` / `ERROR` → `CLOSE`) |
| **`partial_index_api`** | `spec`, `applicability` | Metadatos de predicado/aridad en `PartialIndexSpec` y clasificación trivaluada de `Applicability` (`AppUsable`/`AppUnusable`/`AppInconclusive`) |
| **`pcache_api`** | `page_slot`, `cache`, `engine` | Indicadores de fijación/suciedad/expulsabilidad en `PageSlot`, expulsión/truncamiento LRU en `PCache` y fachada `sqlite3_pcache_{fetch,unpin,mark_dirty,truncate}` |
| **`pcache_dirty_list`** | `state`, `list` | `DirtyState` de cuatro estados (`clean`/`dirty`/`writing`/`pinned`) y `touch`, `first_evictable` y recuento de volcado en la lista MRU/LRU `DirtyList` |
| **`pcache_methods`** | `flags`, `vtable`, `engine` | `CreateFlags`/`FetchDemand` (`0`/`1`/`2`), viabilidad de `PcacheMethodSet` para `sqlite3_pcache_methods2` y `PCacheEngine.will_allocate` |
| **`pragma_op_list`** | `category`, `names` | Cinco clases de mutabilidad `PragmaCategory` y tabla canónica de PRAGMA de SQLite (`all_pragmas`, `find` insensible a mayúsculas) |
| **`prefix_like_opt`** | `pattern`, `range` | Extracción de prefijos literales `LIKE`/`GLOB` (`extract_prefix`, `is_pure_literal`) y límites semiabiertos `[lo, hi)` de `PrefixRange` para el planificador |
| **`prepare`** | `flags`, `request`, `result` | Indicadores v3 `SQLITE_PREPARE_*` (`PERSISTENT`/`NORMALIZE`/`NO_VTAB`), solicitudes `PrepareApiVersion` y auxiliares de estado `PrepareResult` |
| **`preupdate_api`** | `context`, `value_view` | `PreupdateOp` (`INSERT`/`DELETE`/`UPDATE`), seguimiento de rowid y columnas en `PreupdateContext`, y guardas de acceso a `ValueView` (`old`/`new`) |
| **`printf_api`** | `conv`, `builder`, `engine` | Especificadores de conversión `printf` de SQLite (`%q`/`%Q`/`%w`/`%z`), formateo acotado con `PrintfBuilder` y contadores de `PrintfEngine` |
| **`prng`** | `seed`, `arc4`, `engine` | Inicialización de `PrngSeed`, generador determinista de flujo de clave `Arc4State` y extracciones de bytes/int64 en `PrngEngine` con `reset_prng` |
| **`progress`** | `handler`, `tick`, `engine` | Intervalos de N operaciones en `ProgressHandler`, decisiones de interrupción en `ProgressTick` y contabilidad de callbacks por opcode de la VM en `ProgressEngine` |
| **`pushdown_filter_api`** | `target`, `eligibility` | Tipos de subconsultas y vistas `PushdownTarget` y reglas del planificador `PushdownEligibility` que bloquean `LIMIT`, funciones de ventana o `DISTINCT` |
| **`query_flattening_rule`** | `rule`, `context` | Catálogo de 21 reglas `FlatteningRule` y precondiciones `FlattenContext` que controlan el aplanamiento de subconsultas hacia la consulta externa |
| **`query_invariant_hoist`** | `dependency`, `plan` | `ExprDependency` (`EdConstant`/`EdOuterOnly`/`EdCurrentLoop`/`EdVolatile`) y decisiones de `HoistPlan` para elevar invariantes de bucle |
| **`randomness_api`** | `request`, `engine` | `RandomRequest` (comprobaciones de operación nula `zero`/`negative`/`positive`) y contabilidad de resembrado/relleno `drive` en `RandomnessEngine` |
| **`rebaser`** | `config`, `handle`, `outcome` | Configuración de carga útil de changegroup en `PriorRebase`, ciclo de vida configure/note/release en `Rebaser` y códigos de estado `RebaseOutcome` |
| **`recursive_cte_queue`** | `mode`, `queue` | Propiedades de `TraversalMode` BFS/DFS y contabilidad de encolado/desencolado/consulta/marca máxima en `WorkQueue` para CTE recursivas |
| **`release_memory_global`** | `request`, `engine` | Comprobaciones de presupuesto de bytes `ReleaseRequest` y contabilidad del grupo recuperable de `sqlite3_release_memory` en `ReleaseMemoryEngine` |
| **`result_api`** | `error`, `payload`, `engine` | `ResultError` (`SQLITE_NOMEM`/`SQLITE_TOOBIG`), variantes escalares/blob/zeroblob de `ResultPayload` y ranuras de subtipo/sobrescritura en `ResultEngine` |
| **`returning_clause_api`** | `spec`, `row`, `engine` | Proyecciones `*`/columna/rowid/expresión en `ReturningSpec`, celdas `ReturningRow` y emisión de filas con comprobación de aridad en `ReturningEngine` |
| **`row_value_api`** | `shape`, `compare` | Comprobación de aridad escalar/tupla en `RowShape`, operaciones de comparación seguras ante nulos y de ordenación `CmpOp`, y lógica trivaluada `Tri` (`TRUE`/`FALSE`/`UNKNOWN`) |
| **`rowid_api`** | `kind`, `policy` | Capacidades de `RowidKind` (`classic`/`int_pk_alias`/`autoincrement`/`without_rowid`) y políticas de asignación monotónica o por reescaneo `scheme_for` |
| **`rtree_geom`** | `verdict`, `registration` | Predicados de poda `RtreeVerdict` (`outside`/`partial`/`inside`) y callbacks en `GeomRegistry` deduplicados por `(name, kind)` |
| **`rtree_index_info`** | `bbox`, `node` | Geometría N-dimensional `RtreeBBox` (validez, intersección, extensión) y umbrales de abanico, subllenado y desbordamiento de páginas de nodos R-tree |
| **`savepoint_ops_api`** | `op`, `stack` | Predicados `SavepointOp` (`BEGIN`/`RELEASE`/`ROLLBACK_TO`) y semántica de desenrollado anidado en `SavepointStack` |
| **`scanstatus_v2`** | `flags`, `fetch`, `reset` | Taxonomía de campos `SQLITE_SCANSTAT_*`, comprobación de forma de `FetchRequest`/`ScanValue` y reinicio de contadores en `ResetEngine` |
| **`schema_migration_state`** | `phase`, `session` | Reglas de bloqueo y transición de `Phase` en siete fases (`init`..`done`/`failed`) y seguimiento de progreso de filas/índices en `MigrationSession` |
| **`schema_version_api`** | `counters`, `engine` | `HeaderCounters` (`schema_version`/`user_version`/`application_id`), identificadores de aplicación conocidos y `VersionEngine` de solo lectura/escritura |
| **`session_api`** | `handle`, `op`, `outcome` | Asociación de tablas en `SessionHandle`, 12 productores/mutadores `SessionOp` y auxiliares de estado normalizado `SessionOutcome` |
| **`session_attach_api`** | `mode`, `session` | `AttachMode` (`all`/`specific`/`filter`), elegibilidad de tablas rowid/virtuales y reglas de registro en `SessionAttach` |
| **`shadow_vtab_meta_api`** | `fts5_family`, `rtree_family` | Nomenclatura de tablas sombra de FTS5 (`_data`/`_idx`/`_docsize`/`_config`/`_content`/`_v`) y R-tree (`_node`/`_rowid`/`_parent`) |
| **`shutdown`** | `subsystem`, `phase`, `engine` | Apagado de cinco subsistemas según `init_order`/`shutdown_order`, seguimiento de `ShutdownPhase` y micropasos de `ShutdownEngine` |
| **`sleep_api`** | `request`, `engine` | Operaciones nulas y conversión a nanosegundos en `SleepRequest` y contabilidad de límite mínimo de `sqlite3_sleep` en `SleepEngine` |
| **`snapshot_api`** | `handle`, `op`, `result` | Ordenación y liberación de `SnapshotHandle` por marcas de agua WAL, 6 predicados `SnapshotOp` y códigos `SnapshotOrder`/`SnapshotResult` |
| **`snapshot_isolation_api`** | `handle`, `level` | Comparación de `SnapshotIsolationHandle` por generación/cookie WAL y reglas de `READ COMMITTED`/`REPEATABLE READ`/`SERIALIZABLE` |
| **`soft_heap`** | `limit`, `pressure`, `engine` | Seguimiento de marca máxima en `SoftHeapLimit`, eventos `PressureCallback` y admisión con recuperación/límite estricto en `SoftHeapEngine` |
| **`sorter_api`** | `state`, `pma`, `engine` | `SorterState` de cuatro estados, descriptores de volcado `PmaRun` y controlador de volcado automático/fusión/drenado `SorterEngine` |
| **`sqlar_api`** | `compress`, `entry` | Lógica de umbrales `CompressionDecision` (`too-small`/`store`/`compress`) y auxiliares de archivos/directorios/razón de compresión en `SqlarEntry` |
| **`stmt_aggregate_api`** | `callback`, `lifecycle` | Reglas de `CallbackSlot` (`xStep`/`xFinal`/`xValue`/`xInverse`) para agregados simples frente a de ventana y contabilidad de ventana activa en `AggState` |
| **`stmt_introspect`** | `counter`, `flags`, `sql_view` | Contadores `SQLITE_STMTSTATUS_*` en `StmtCounters`, indicadores `busy`/`readonly`/`explain` y SQL original/expandido/normalizado en `SqlView` |
| **`stmt_param_mapping`** | `form`, `mapping` | Taxonomía `StmtParamForm` (`?`/`?NNN`/`:name`/`@name`/`$name`) y asignación/resolución de ranuras basadas en 1 en `Mapping` |
| **`strcmp_api`** | `compare`, `glob`, `like` | `sqlite3_stricmp` iterativo, `sqlite3_strnicmp` acotado, `sqlite3_strglob` sensible a mayúsculas y `sqlite3_strlike` con escape |
| **`subjournal_api`** | `mark`, `record` | Puntos de reversión y truncado de puntos de guardado en `SubjMark` y longitud en disco (`4 + page_size`) y desplazamientos en bytes en `SubjRecord` |
| **`subprograms`** | `program`, `recursion`, `registry` | Metadatos `SubProgram` de disparadores/CTE, límites de profundidad/ciclos en `RecursionGuard` e invalidación de tablas en `SubProgramRegistry` |
| **`table_metadata`** | `column_info`, `query` | Consistencia de `ColumnInfo`, reglas de afinidad SQLite `affinity_hint` y envoltorios de consulta `TableColumnQuery`/`QueryOutcome` |
| **`temp_path`** | `slot`, `engine` | Guarda de congelación previa a la inicialización en `PathSlot` y `TempPathEngine` de doble ranura (`sqlite3_temp_directory` / `sqlite3_data_directory`) |
| **`test_control`** | `opcode`, `engine` | Predicados de seguridad en producción del tipo `TestCtrlOp` de 29 variantes (`SQLITE_TESTCTRL_*`) y seguimiento de llamadas en `TestControlEngine` |
| **`testing`** | `coverage`, `differential`, `dst`, `fuzz`, `test_vectors` | `CoverageReport` por estratos, modos de comparación `DiffResult`, `StepClock`/`DstLedger`, *fuzzers* `PropertyMutator` y vectores de bytes |
| **`threadsafe`** | `mode`, `engine` | Códecs de `TsMode` (`single-thread`/`multi-thread`/`serialized`) y política de solo degradación de `ThreadsafeEngine` |
| **`token_kind_api`** | `kind`, `properties` | Taxonomía SQL `TokenClass` de 13 clases (`meaningful`/`literal`/`comment`) y auxiliares de rangos de bytes `TokenSpan` |
| **`tokenizer_interface_api`** | `method`, `token` | `TokenizerMethod` de FTS5 (`xCreate`/`xDelete`/`xTokenize`), indicadores de modo de `xTokenize` y `EmittedToken`/`EmittedStream` |
| **`trace`** | `event`, `payload`, `handler` | Constructores de `SqliteTraceEvent`/`TraceMask`, registros tipados `TracePayload` y `TraceHandler` (`counting`/`silent`) |
| **`trace_v1_legacy`** | `kind`, `engine` | `LegacyHookKind` obsoleto de `sqlite3_trace`/`sqlite3_profile` y despacho por ranuras en `LegacyTraceEngine` |
| **`trace_v2_api`** | `mask`, `callback`, `engine` | `TraceEventMask` de `SQLITE_TRACE_*`, comprobaciones de nulos en `CallbackSpec` y contabilidad de eventos entregados/descartados en `TraceEngine` |
| **`trigger_action_api`** | `timing`, `event`, `spec` | `TriggerTiming` (`BEFORE`/`AFTER`/`INSTEAD OF`), visibilidad de `OLD`/`NEW` en `TriggerEvent` y constructores de `TriggerSpec` |
| **`two_phase_commit_api`** | `phase`, `coordinator` | Reglas de recuperación en siete fases de `TpcPhase` y desvinculación de subdiarios/diario maestro al confirmar múltiples BD en `TpcCoordinator` |
| **`txn_rollback_ops`** | `mode`, `op`, `outcome` | `BeginMode` (`DEFERRED`/`IMMEDIATE`/`EXCLUSIVE`), `TxnOp` (`BEGIN`/`COMMIT`/`ROLLBACK`) y códigos `TxnOutcome` |
| **`unique_constraint_api`** | `kind`, `fk_action`, `constraint` | Reglas `PRIMARY KEY`/`UNIQUE`, cinco acciones referenciales `UniqueFkAction` y `UniqueConstraintSpec`/`ForeignKey` |
| **`unix_vfs_lock_style`** | `style`, `decision` | Propiedades de `LockStyle` (`POSIX`/`FLOCK`/`DOTFILE`/`NONE`/`PROXY`) y resolutor de estilo de bloqueo `FsCapabilities` |
| **`unlock_notify`** | `request`, `engine` | Registro/cancelación en `RegistrationRequest` y rechazo de interbloqueos con detección de ciclos en `UnlockNotifyEngine` (`SQLITE_LOCKED`) |
| **`update_from_api`** | `source`, `spec` | `SourceKind` (`table`/`subquery`/`cte`/`vtab`) de `UPDATE ... FROM` y buena formación frente a auto-uniones en `UpdateFromSpec` |
| **`upsert_api`** | `action`, `target`, `clause` | `UpsertAction` (`DO NOTHING`/`DO UPDATE`), predicados parciales de `ConflictTarget` y constructores de `UpsertClause` |
| **`utf16_codec`** | `byte_order`, `codec` | Intercambio de pares de `ByteOrder` (`LE`/`BE`), `encode_u16`/`decode_u16` y utilidades de longitud en unidades de código UTF-16 |
| **`vacuum_into_api`** | `mode`, `spec` | Reglas de bloqueo/concurrencia de `VacuumMode` (`in_place`/`into`) y validación de BD adjuntas/destino en `VacuumSpec` |
| **`value_api`** | `datatype`, `value`, `engine` | `Datatype` (`INTEGER`..`NULL`), banderas de `SqliteApiValue` (`frombind`/`nochange`/`subtype`) y accesores `sqlite3_value_*` |
| **`value_dup_api`** | `handle`, `registry` | Seguimiento del ciclo de vida de `DupHandle` y comprobaciones frente a doble liberación `sqlite3_value_dup`/`sqlite3_value_free` en `DupRegistry` |
| **`vdbe_register_model`** | `kind`, `flags`, `cell` | Códigos de tipo SQL en `MemKind`, mapas de bits de propiedad `MEM_*` mutuamente excluyentes y guardas de reinicio/consistencia en `MemCell` |
| **`verify`** | `btree_invariants`, `file_format_invariants`, `sql_semantics`, `vdbe_register_consistency`, `wal_invariants` | Invariantes estructurales puros para ordenación/ocupación de árboles B, disposición de cabeceras SQLite, semántica de uniones/agregados, retículos de etiquetas VDBE y recuperación WAL |
| **`version_api`** | `identity`, `compile_option`, `engine` | Formato numérico/textual de `LibVersion`, `OptionRegistry` insensible a mayúsculas y fachadas `sqlite3_libversion`/`compileoption_*` |
| **`vfs_api`** | `entry`, `registry` | Coincidencia de búsqueda en `VfsEntry` y operaciones `register`/`find`/`unregister` con promoción de VFS predeterminado en `VfsApiRegistry` |
| **`vfs_xshm_methods`** | `method`, `lock_op` | `ShmMethod` (`xShmMap`/`xShmLock`/`xShmBarrier`/`xShmUnmap`), regiones de 32 KiB y validación de bloqueos `SQLITE_SHM_*` de 8 ranuras |
| **`view_variants_api`** | `scope`, `spec` | Reglas de persistencia de `ViewScope` (`main`/`temp`/`attached`) y especificaciones de alias de columna / IF NOT EXISTS en `ViewSpec` |
| **`virtual_column_api`** | `kind`, `spec` | `VtabColumnKind` (`normal`/`hidden`/`generated_virtual`/`generated_stored`) y elegibilidad de `SELECT *`/PK en `VtabColumnSpec` |
| **`vtab_collation`** | `lookup`, `engine` | Búsqueda por restricción en `CollationTable` y accesores `sqlite3_vtab_collation` con respaldo a `BINARY` |
| **`vtab_in`** | `mode`, `registry` | `RequestMode` (`query`/`commit`/`revert` a partir de `bHandle`) y estado de despacho `sqlite3_vtab_in` en `VtabInRegistry` |
| **`vtab_module`** | `method_set`, `version` | Viabilidad de ranuras obligatorias en `VtabModuleMethodSet`, detección de tablas epónimas y comprobaciones de consistencia de `iVersion` 1–4 |
| **`wal2_mode_api`** | `slot`, `engine` | Roles del modo de doble ranura `WalSlot` (`wal-0`/`wal-1`) y rotación de escritor único con puntos de control en `Wal2Engine` |
| **`wal_frame_layout`** | `constants`, `file_header`, `frame_header` | Tamaños de cabecera WAL de 32B/24B, números mágicos LE/BE, tamaños de página potencia de dos, comprobaciones de marcos de confirmación y concordancia de sales |
| **`walblock`** | `mode`, `result`, `engine` | `SQLITE_CHECKPOINT_*` (`passive`/`full`/`restart`/`truncate`), `CheckpointResult` y plan paso a paso `CheckpointPlan` |
| **`where_clause_term_api`** | `operator`, `term`, `clause` | Sargabilidad de `TermOp`, reglas de ámbito/igualdad de unión mediante máscaras de bits de cursores en `WhereTerm` y estadísticas de términos en `WhereClause` |
| **`where_loop_cost_model`** | `logest`, `loop_` | Aritmética `logest` en punto fijo (`from_int`/`mul`/`div`/`add`) y selección de `WhereLoop` por costo, cardinalidad y dominancia |
| **`win32_vfs_paths`** | `kind`, `prefix` | Win32 `PathKind` (`drive_absolute`/`unc`/`device`/...) y decisiones de prefijo `\\?\` / `\\?\UNC\` para `MAX_PATH` (`>260`) |
| **`window_partition_api`** | `boundary`, `runner` | Comparación de claves de partición en `BoundaryVerdict` (`first`/`continue`/`boundary`) y seguimiento de filas/particiones en `WindowRunner` |
| **`xfilter_argv_api`** | `slot`, `frame` | `SlotSource` (`constraint`/`rowid`/`limit`/`offset`) y comprobaciones de buena formación de restricciones y empuje descendente (*pushdown*) en `FilterFrame` |
| **`affinity_matrix_api`** | `affinity`, `classify` | `MatrixAffinity` de SQLite §3.1 (`INTEGER`/`TEXT`/`BLOB`/`REAL`/`NUMERIC`), reglas STRICT, prioridad de coerción y `classify` insensible a mayúsculas |
| **`alter_table_api`** | `restriction` | Taxonomía `Rejection` de `ALTER TABLE` (`classify_add_column`/`classify_drop_column`) para restricciones de PK/UNIQUE/NOT NULL/FK/vistas |
| **`attach_detach_api`** | `directive`, `engine` | `AttachDirective`/`DetachDirective`, comprobaciones de `main`/`temp` reservados y límites de esquema y búsqueda insensible a mayúsculas en `AttachEngine` |
| **`authorizer_api`** | `decision`, `engine` | Ida y vuelta de códigos `Decision` (`SQLITE_OK`/`DENY`/`IGNORE`) y ciclo de vida de ranuras y rechazo de preparación en `AuthorizerEngine` |
| **`bind_blob_v2`** | `spec`, `engine` | Límites v1 de 32 bits / v2 de 64 bits en `BindBlobSpec` y códigos de estado `sqlite3_bind_blob` (`0`/`25`/`21`/`18`) y `bound_size` en `BindBlobEngine` |
| **`bind_parameter_api`** | `descriptor`, `table` | `ParamKind` (`?`/`?NNN`/`:name`/`@name`/`$name`), `spec_name` y consultas de recuento/nombre/índice en `ParamTable` basado en 1 |
| **`bind_text_v2`** | `spec`, `engine` | Validación de número par de bytes UTF-8/UTF-16 en `BindTextSpec` y vinculación de ranuras y rechazos de `sqlite3_bind_text` en `BindTextEngine` |
| **`bind_zeroblob`** | `spec`, `engine` | Validación de rangos v1/v2 en `ZeroBlobSpec`, acotamiento de tamaños v1 negativos a blob vacío y `ZeroBlobBindEngine` acotado por `LimitBudget` |
| **`bitvec_api`** | `node`, `bitvec` | Umbrales de `NodeKind` (`leaf`/`hash`/`internal`) de 512 bytes / 4096 bits y densidad y promoción a partir de 126 elementos en `Bitvec` |
| **`bitvec_test_api`** | `bitvec`, `harness` | `PagerBitmap` redondeado a bytes (`get`/`set`/`clear`/`reset`) y arnés de pruebas `TestOp` con contadores de duplicados/fallos/población |
| **`btree_cell_parse_api`** | `cell_kind`, `parsed` | Predicados de `CellKind` (`0x0D`/`0x05`/`0x0A`/`0x02`) y comprobaciones de desbordamiento e invariantes estructurales en `ParsedCell` |
| **`changeset_apply_policy`** | `flags`, `policy` | Indicadores `SQLITE_CHANGESETAPPLY_*` (`nosavepoint`/`invert`/`ignorenoop`/`fknoaction`), `ChangesetDisposition` y `ApplyPolicyOutcome` |
| **`changeset_op_codes`** | `conflict`, `row_op` | Códigos de cable `ConflictReason` (1–5), `Disposition` (`OMIT`/`REPLACE`/`ABORT`) y `RowOp` (`INSERT`/`UPDATE`/`DELETE`) |
| **`checkpoint_frame_range`** | `range`, `session` | Consumo de `FrameRange` inclusivo basado en 1 y transiciones de estado, acumulación pendiente y razón de progreso en `CkptSession` |
| **`cksm_file`** | `status`, `engine` | `CksmStatus` (`not-checked`/`verified`/`corrupted`) y pasadas de verificación de bytes de reserva y `SQLITE_FCNTL_CKSM_FILE` en `CksmEngine` |
| **`client_data`** | `registry` | Ranuras de manejadores nombrados por conexión en `ClientDataRegistry` (`sqlite3_get_clientdata`/`sqlite3_set_clientdata`), `clear` y `close` |
| **`collation_policy_api`** | `policy`, `compare` | Reglas de `CollationPolicy` (`BINARY`/`NOCASE`/`RTRIM`) y `compare` a nivel de bytes con plegado ASCII de mayúsculas y recorte de espacios finales |
| **`column_origin`** | `info`, `engine` | Comprobaciones de expresiones derivadas en `ColumnOriginInfo` y accesores `sqlite3_column_{database,table,origin,decltype}` en `ColumnOriginTable` |
| **`column_text16`** | `view`, `engine` | Conteos de bytes y unidades de código LE/BE en `U16ColumnView` y accesores `sqlite3_column_text16`/`sqlite3_column_bytes16` en `Text16Row` |
| **`commit_phasetwo`** | `phase`, `engine` | Máquina de estados `CommitPhase` y confirmación en dos fases (`SQLITE_FCNTL_COMMIT_PHASETWO = 22`), reversión y reinicio en `CommitEngine` |
| **`compile_option_detail`** | `category`, `flags` | `OptionCategory` (`enable`/`disable`/`omit`/`tuning`/`threadsafe`/`default`) y búsqueda insensible a mayúsculas de indicadores `SQLITE_*` |
| **`create_table_default_cols`** | `implicit`, `infer` | Reglas de alias implícitos `rowid`/`_rowid_`/`oid` e inferencia de columnas y desambiguación `_N` para `CREATE TABLE ... AS SELECT` |
| **`cross_db_ref_api`** | `reference`, `resolver` | Comprobaciones de calificación y esquemas reservados en `CrossDbTableRef` y resolución `main → temp → attached` en `SchemaRegistry` |
| **`csv_vtab_api`** | `options`, `schema` | `CsvVtabOptions` (`DsFilename`/`DsInline`, cabecera/delimitador/comillas) e inferencia `CREATE TABLE x(c0 TEXT, ...)` en `infer_schema` |
| **`cursor_hint_codes`** | `flag`, `hint` | Indicadores de máscara de bits `BTREE_*` (`f_seek_eq`/`f_bulk_load`/`f_omit_journal`/`f_no_mutex`) y códigos `CursorHint` (`RANGE`/`FLAGS`) |
| **`database_file_object`** | `handle`, `registry` | Comprobaciones de nulo/puntero en `FileObjectHandle` y búsqueda por esquema `sqlite3_database_file_object` en `FileObjectRegistry` |
| **`db_handle`** | `handle`, `engine` | Metadatos de esquemas `main`/`temp`/adjuntos en `DbHandle` y accesores `sqlite3_db_{filename,name,readonly,mutex,cacheflush}` |
| **`db_release_memory_api`** | `lookaside`, `engine` | Asignación/drenado de bloques fijos en `Lookaside` y recuperación de memoria de lookaside y caché de páginas en `DbReleaseEngine` (`sqlite3_db_release_memory`) |
| **`dbpage_vtab_api`** | `row`, `write_guard` | Comprobaciones de página 1 / NULL en `DbPageRow` y veredictos de escritura para modo de solo lectura, `writable_schema` de página 1 y transacción activa en `WriteGuard` |
| **`declare_vtab_api`** | `declaration`, `engine` | Comprobaciones de estructura `CREATE` en `DeclarationText` y caché de aceptación/rechazo `sqlite3_declare_vtab` en `DeclareVtabEngine` |
| **`default_value_api`** | `current_marker`, `form` | Longitudes de `CurrentMarker` (`CURRENT_DATE`/`TIME`/`TIMESTAMP`) y reglas de `DefaultForm` para literales frente a expresiones en `ADD COLUMN` |
| **`deferred_fk_api`** | `constraint_mode`, `violation_set` | Momento de verificación por sentencia frente a confirmación en `FkMode` (`IMMEDIATE`/diferible) y seguridad de confirmación con infracciones pendientes/resueltas en `ViolationSet` |
| **`destructor_api`** | `kind`, `engine` | Ida y vuelta de `BindDestructorKind` (`SQLITE_STATIC`/`SQLITE_TRANSIENT`/`DCustom`) y contadores de invocación en `DestructorEngine` |
| **`double_quoted_string_api`** | `context`, `resolver` | `DqsConfig` (`defensive`/`legacy`/`permissive`) y `resolve` de identificador con respaldo a cadena heredada (rechazando `PRAGMA`) |
| **`drop_modules`** | `keep_list`, `plan` | Deduplicación en `KeepList`, `recommended_safe_keep` y particionamiento en conjuntos a conservar y eliminar en `DropPlan` (`build_plan`) |
| **`eqp_node_emitter`** | `node`, `render` | Profundidad segura ante ciclos y consultas de hijos en `EqpNode`/`EqpTree`, más renderizado con sangría `\|--` en `render_line`/`render_all` |
| **`exec_row_callback`** | `row`, `verdict` | Comprobaciones de aridad y buena formación en `ExecCallbackRow` y mapeo de retornos distintos de cero a `SQLITE_ABORT` (`4`) en `CallbackVerdict` |
| **`explain_opcode_dump`** | `row`, `formatter` | Constructores de ocho columnas en `ExplainOpcodeRow` (`p1`–`p5`, comentario opcional) y formato de consola separado por barra vertical en `format_row` |
| **`expr_const_folding`** | `level`, `classify` | Semirretículo de ínfimo de cuatro niveles `ConstLevel` (`variable`..`compile_const`), tope de funciones deterministas y extracción fuera del bucle de filas |
| **`expr_decorrelation`** | `position`, `eligibility` | Formas de semiunión, antisemiunión y subconsultas escalares en `SubqueryPosition` y elegibilidad de `classify` en `ExprDecorrelationVerdict` |
| **`expr_index_api`** | `expr_key`, `spec` | Etiquetado de `ExprKey` (`column`/`expression`) y clasificación de índices simples, mixtos y de expresiones puras en `ExprIndexSpec` |
| **`expr_precedence_api`** | `op`, `level` | Taxonomía de 32 operadores `ExprOp`, 11 niveles de precedencia de SQLite (`1..11`) y asociatividad `left`/`right`/`non` |
| **`extended_codes`** | `state`, `engine` | Conmutador `ExtendedCodeState` y enmascaramiento al código primario de 8 bits frente a paso directo del código completo en `sqlite3_extended_result_codes`/`project_code` |

#### Banderas VFS y catálogos de un solo archivo `a..c` {#vfs-flags-and-a-c-catalogues}

| Grupo | Catálogos cubiertos | Superficie |
| --- | --- | --- |
| **Banderas VFS de L0** | `access_flags`, `iocap_flags`, `lock_modes`, `shm_flags`, `sync_flags` | `SQLITE_ACCESS_*`, clases de tamaño de escritura atómica `SQLITE_IOCAP_*`, transiciones `SQLITE_LOCK_*` de §7.4, `SQLITE_SHM_*` de 8 ranuras / redondeo a 32 KiB y máscaras de bits `SQLITE_SYNC_*` |
| **Agregados, vinculación y filtros de Bloom** | `aggregate_context_api`, `aggregate_window_fn_api`, `autoincrement_register_api`, `backup_attach_api`, `bind_clear_api`, `bind_parameter_count_api`, `bind_parameter_index_api`, `bind_parameter_name_api`, `bind_pointer_destructor_api`, `bloom_filter_api`, `clear_bindings_api` | Ranuras `sqlite3_aggregate_context`, hooks `xStep`/`xFinal`/`xValue`/`xInverse`, `AUTOINCREMENT` monotónico, validación de manejadores de copia de seguridad, API de recuento/índice/nombre/destructor de puntero/limpieza de parámetros y heurísticas de FPR de Bloom |
| **Equilibrio de árbol B, operaciones de búsqueda y retroceso ante ocupación** | `btree_balance_invariant`, `btree_balance_strategy`, `btree_seek_op_codes`, `busy_retry_policy`, `carray_vtab_api` | 7 invariantes de árbol B, selección de estrategia `balance_quick`/`deeper`/`nonroot`, inversiones de búsqueda `EQ`/`GE`/`LE`/`GT`/`LT`, programación de reintentos de ocupación en 12 pasos y filtros de la tabla virtual `carray()` |
| **Compuertas y dimensionamiento de PRAGMA** | `application_id_pragma`, `auto_vacuum_pragma`, `automatic_index_pragma`, `cache_size_pragma`, `case_sensitive_like_pragma`, `cell_size_check_pragma`, `compile_options_pragma` | `application_id` en desplazamiento 68 BE, regla de BD vacía de `auto_vacuum`, compuerta del planificador `automatic_index`, `cache_size` en `-2000` KiB / páginas, plegado ASCII de `LIKE`, `SQLITE_CORRUPT` en `cell_size_check` y disponibilidad de `compile_options` |
| **Expresiones SQL, columnas y conflictos** | `between_op_api`, `case_when_api`, `char_fn_api`, `check_tri_valued_api`, `column_count_api`, `column_decltype_api`, `column_origin_name_api`, `column_type_api`, `compound_select_api`, `concat_ws_fn`, `conflict_clause_api` | Lógica trivaluada de `BETWEEN`/`CHECK` (`275`), formas de `CASE`, `char`/`unicode`/`hex`/`unhex`, coerciones de recuento/decltype/origen/tipo de columna, `UNION`/`INTERSECT`/`EXCEPT`, omisión de NULL en `concat_ws` y acciones `ON CONFLICT` |

#### Catálogos de un solo archivo `d..j` {#d-j-single-file-catalogues}

| Grupo | Catálogos cubiertos | Superficie |
| --- | --- | --- |
| **Introspección de conexión, errores y liberación de memoria** | `data_count_api`, `db_cacheflush_api`, `db_filename_api`, `db_readonly_api`, `db_release_memory_per_conn_api`, `dbpage_writeguard_api`, `dbstatus_op_codes`, `error_offset_api`, `error_str_api`, `expanded_sql_api` | Fases de `sqlite3_data_count`, volcado de páginas sucias `cacheflush`, nombres de archivo de esquema y motivos de solo lectura, liberación de memoria por conexión, guardas de escritura de `dbpage`, 13 códigos `SQLITE_DBSTATUS_*`, desplazamientos en bytes de errores y tablas `errstr`, y tiempos de vida de `sql`/`expanded_sql`/`normalized_sql` |
| **Compuertas PRAGMA, modos de diario y compactación incremental** | `data_version_pragma`, `defer_foreign_keys_pragma`, `foreign_keys_pragma`, `freelist_count_pragma`, `incremental_vacuum_api`, `journal_mode_pragma_api`, `journal_mode_transition`, `journal_size_limit_api` | Detección de cambios de `data_version`, control de confirmación de `foreign_keys` / `defer_foreign_keys`, fragmentación de `freelist_count` y recomendaciones de compactación, guardas de paso de `incremental_vacuum(N)`, seis perfiles de `journal_mode`, planificación de transiciones con bloqueo exclusivo y truncado de `journal_size_limit` |
| **DDL/DML, claves foráneas, vistas y verbos de conflicto** | `declared_type_parser_api`, `drop_modules_keepset_api`, `drop_view_api`, `fk_trigger_interaction`, `fkey_check_api`, `insert_on_conflict_api` | Analizador de tipos declarados `(N, M)` con saturación por encima de 19 dígitos, conjuntos a conservar de `sqlite3_drop_modules`, comprobaciones de `DROP VIEW [IF EXISTS]`, ordenamiento de escritura en 7 fases de disparadores/claves foráneas, filas de `PRAGMA foreign_key_check` y verbos de conflicto `INSERT OR` (`1..5`) |
| **Expresiones, sugerencias del planificador, literales y hash de identificadores** | `date_modifier_grammar`, `expr_affinity_resolver`, `expr_collation_carry`, `expr_in_subquery_api`, `float_literal_guard`, `hash_api`, `index_hint_api`, `index_scan_hint_api` | Unidades y modificadores de fecha/hora, afinidad de expresiones de §4.2 y precedencia de `COLLATE`, estrategias de materialización de subconsultas `IN`, clasificación de literales REAL frente a INTEGER, `HashTable` insensible a mayúsculas, sugerencias `INDEXED BY`/`NOT INDEXED` y máscaras de bits de sugerencias de escaneo |
| **Funciones SQL, agregados JSON, FTS5 y tablas virtuales** | `format_fn`, `fts5_auxiliary_api`, `fts5_offsets_fn_api`, `generate_series_vtab`, `glob_pattern_api`, `iif_three_arg_fn`, `json_group_array_fn`, `json_group_object_fn` | Especificadores `%q`/`%Q` de `printf`/`format`, 13 retrollamadas auxiliares de FTS5 y renderizado de coincidencias de `offsets()`, valores predeterminados/direcciones de `generate_series`, reducciones a rangos de prefijo de `LIKE`/`GLOB`, `iif()` trivaluado y acumuladores `json_group_array`/`json_group_object` con subtipo `'J'` |

#### Catálogos de un solo archivo `j..r` {#j-r-single-file-catalogues}

| Grupo | Catálogos cubiertos | Superficie |
| --- | --- | --- |
| **JSON1, palabras clave, operadores SQL y auxiliares NULL/numéricos** | `json_patch_merge_api`, `json_tree_vtab_api`, `keyword_check_api`, `like_escape_clause_api`, `limit_clause_validator`, `null_op_api`, `null_safe_compare_op_api`, `nullif_coalesce_api`, `numeric_affinity_coerce_api`, `numeric_literal_parser_api` | Reglas JSON merge-patch de RFC 7396, recorredor de 8 columnas de `json_each`/`json_tree`, 147 palabras clave de SQLite, validación de `LIKE ESCAPE`, guardas de desbordamiento de `LIMIT`/`OFFSET`, `IS`/`IS DISTINCT FROM`, `NULLIF`/`COALESCE`/`IFNULL`, coerciones de afinidad NUMERIC y análisis de literales decimales/`0x`/`0b`/científicos |
| **Colaciones, ordenación, longitudes en bytes y funciones PRNG integradas** | `nocase_ascii_fold`, `nocase_icu_compat_api`, `octet_length_fn`, `order_by_term_api`, `random_bytes_stream_api`, `random_vtab_api` | Plegado ASCII `NOCASE` y separación de políticas ICU, anchos seriales de `octet_length()` (incluido `Int64.MIN`), `ORDER BY` `NULLS FIRST`/`LAST` y límites de índice de columna, flujo con autosembrado/resembrado de `sqlite3_randomness` y acotación de `random()`/`randomblob(n)` |
| **Compuertas PRAGMA, conmutadores y políticas de durabilidad** | `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `locking_mode_pragma`, `pragma_analysis_limit_api`, `pragma_foreign_keys_toggle`, `pragma_optimize_api`, `pragma_query_only_api`, `pragma_synchronous_mode`, `query_only_pragma`, `read_uncommitted_pragma` | Reescrituras de renombrado de `legacy_alter_table`, formato de esquema `1..4`, WAL sin SHM y cambios diferidos de `locking_mode`, `analysis_limit`, conmutaciones diferidas de `foreign_keys`, máscaras de bits de `optimize`, compuertas `query_only` con `SQLITE_READONLY` (`8`), niveles `synchronous` `OFF`..`EXTRA` y reglas WAL de `read_uncommitted` |
| **Memoria, caché de páginas, mmap, ritmo de copias de seguridad y escritura diferida** | `lookaside_two_size_api`, `mmap_size_pragma`, `online_backup_rate`, `page_cache_sizing_api`, `page_count_pragma`, `page_write_back_budget_api`, `pragma_mmap_size_api` | Grupos lookaside divididos pequeño/grande, redondeo al tamaño de página y techos de `mmap_size`, control de ritmo y ETA de `sqlite3_backup_step`, dimensionamiento de `cache_size` en `-2000` KiB, comprobaciones de potencia de dos de `page_count` (`512..65536`) y presupuestos de escritura diferida asíncrona por cubo de tokens |
| **Banderas de apertura/preparación, mutex, pulsos de progreso y modos de solo lectura** | `mutex_class_api`, `open_v2_flags_api`, `prepare_tail_api`, `prepare_v3_flags_api`, `progress_handler_api`, `readonly_db_detect`, `readonly_shm_mode_api` | 14 clases `SQLITE_MUTEX_*`, 11 banderas `SQLITE_OPEN_*` y comprobaciones de conflictos, recorredor de cola SQL multisentencia con comentarios y espacios en blanco, banderas de fijación `SQLITE_PREPARE_*`, pulsos de `sqlite3_progress_handler` (`SQLITE_INTERRUPT = 9`), 7 códigos extendidos `SQLITE_READONLY_*` y resolución alternativa de `-shm` en modo de solo lectura |

#### Catálogos de un solo archivo `r..z` {#r-z-single-file-catalogues}

| Grupo | Catálogos cubiertos | Superficie |
| --- | --- | --- |
| **Disparadores, PRAGMAs, durabilidad y ajustes temp/WAL** | `recursive_trigger_pragma`, `schema_cookie_api`, `secure_delete_api`, `secure_delete_pragma`, `synchronous_pragma`, `temp_store_policy`, `temp_store_pragma`, `trigger_recursion_limit`, `user_version_pragma`, `vacuum_truncate_api`, `wal_autocheckpoint_pragma` | Compuertas de profundidad de disparadores recursivos y `SQLITE_TOOBIG` (`18`), invalidación de schema-cookie `u32`, `secure_delete` `OFF`/`ON`/`FAST` (`3.31.0`), riesgos de `synchronous` en WAL/diario de reversión, resolución de `temp_store`, migraciones de `user_version` en desplazamiento 60, planes de truncado de `VACUUM` y `wal_autocheckpoint` de 1000 marcos |
| **Ciclo de vida de sentencias, scanstatus, telemetría y estado de transacción** | `scanstatus_v2_op_codes`, `stmt_busy_api`, `stmt_expired`, `stmt_isexplain_api`, `stmt_readonly_api`, `stmt_status_op_codes`, `system_errno_api`, `total_changes64_api`, `trace_v2_payload_api`, `txn_state_api`, `update_hook_payload` | 8 opcodes `SQLITE_SCANSTAT_*` y 9 `SQLITE_STMTSTATUS_*`, sondeos `stmt_busy`/`expired`/`isexplain`/`readonly`, clases errno de POSIX/Windows, contadores de cambios de 64 bits con saturación de 32 bits, máscaras `SQLITE_TRACE_*`, promociones multi-esquema de `txn_state` y ámbitos de `update_hook` |
| **Planificador, estadísticas, subconsultas, ordenadores y subprogramas VDBE** | `returning_clause_shape`, `scan_direction_api`, `sorter_config_api`, `stat1_schema_api`, `stat4_sample_api`, `stat4_sample_blob`, `subquery_coroutine_api`, `subquery_materialization_api`, `truncate_optimization`, `union_all_flatten_api`, `vdbe_subprogram_api` | Imágenes previas/posteriores de `RETURNING`, recorridos inversos `ASC`/`DESC`, pasadas de volcado y fusión de K vías del ordenador, filas y blobs de `sqlite_stat1`/`sqlite_stat4`, equilibrio de cesión/reanudación de corrutinas, estrategias de aplanamiento/materialización/corrutina, bloqueadores de truncado de `DELETE`, aplanamiento de `UNION ALL` y pilas de subprogramas VDBE |
| **Valores, codificación, constructores, funciones SQL y parámetros URI** | `regexp_fn_api`, `result_subtype_api`, `serial_type_api`, `sqlite3_str_builder_api`, `string_agg_fn`, `text_to_int_strict_api`, `unixepoch_fn`, `uri_param_decode_api`, `utf8_validator`, `value_frombind_api`, `value_pointer_type_api` | Gancho `regexp(pat, subj)`, subtipos `'J'`/`'B'` y `SUBTYPE_NOCHANGE`, tipos seriales de registro `0..13+`, constructor `sqlite3_str` UTF-8/`TOOBIG`, `string_agg`, análisis estricto de `Int64` y parámetros URI, `unixepoch()`, validación UTF-8 según RFC 3629, etiquetas de auditoría `frombind` y emparejamiento tipado de `value_pointer` |
| **Configuración de C-API, autorización, instantáneas, reloj/PRNG de VFS y zeroblobs** | `set_authorizer_codes`, `shared_cache_api`, `snapshot_get_open_api`, `soft_int_api`, `sqlite_db_config_op`, `sqlite_version_fmt`, `vfs_xcurrenttime_api`, `vfs_xrandomness_api`, `vfs_xsleep_api`, `zeroblob_fill_api` | 33 códigos de acción de autorizador, envoltorios obsoletos de caché compartida y límite blando de montón, comparaciones de sales de instantáneas WAL, 20 conmutadores `SQLITE_DBCONFIG_*` (`1000..1019`), formateo de versión `3045002`, VFS `xCurrentTimeInt64`/`xRandomness`/`xSleep` y regiones de materialización de `zeroblob` |
| **Protocolos de tablas virtuales, opcodes de control de archivos y barreras SHM** | `vtab_constraint_ops`, `vtab_distinct_api`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_savepoint_methods`, `vtab_update_api`, `xfilecontrol_opcodes`, `xshm_barrier_doc` | 16 operaciones `SQLITE_INDEX_CONSTRAINT_*`, modos `DISTINCT` `0..3`, `vtab_in_first`/`_next` en flujo, decisiones de omisión de `vtab_nochange`, sobrecargas de `xFindFunction`, `xRename`, `xSavepoint`/`xRelease`/`xRollbackTo`, clasificación de `xUpdate`, 40 opcodes `SQLITE_FCNTL_*` y barrera de memoria `MoSeqCst` de `xShmBarrier` |

## Observabilidad {#observability}

`core.database.sqlite.native.observability` proporciona primitivas de telemetría independientes en cuatro módulos: `metric` (`MetricObsCounter`, `MetricObsGauge` e histograma con cubetas de latencia `MetricObsHistogram` con recuentos acumulados y estimaciones de cuantiles), `registry` (`MetricRegistry` y `register_defaults`), `exporter` (`PrometheusExporter`, `JsonLineExporter` y `SqliteOtlpExporter` mediante `otlp_export`) y `span` (`TraceCtx`, `TracingSpan` y `BufferingSink`). La emisión automática de tramos (*spans*) de `core.tracing` y los contadores de `core.metrics` en L0–L7 aún no están conectados a las rutas de ejecución del motor.

## Inventario de catálogos {#catalogue-inventory}

Además de las ocho capas de ejecución, loom incluye un amplio conjunto de
módulos de *catálogo*: definiciones puras de datos y predicados de la superficie
de SQLite. Cada catálogo codifica una característica conocida (un pragma, un punto
de entrada de la API en C, una función SQL integrada o una familia de opcodes)
como tipos suma tipados, clasificadores y auxiliares puros, de modo que las capas
de planificador, VDBE y API puedan citarlos directamente y las suites de
conformidad puedan fijar códigos y valores predeterminados concretos.

Los catálogos están organizados por tema:

| Tema | Módulos representativos |
|-------|-------------------------|
| **Superficie de C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` |
| **PRAGMAs** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` |
| **Operadores SQL y funciones integradas** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` |
| **Interfaces de tablas virtuales** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `dbpage_writeguard_api` |
| **Primitivas de planificador y VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` |
| **Aspectos internos de paginador, WAL y árbol B** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `lock_modes`, `iocap_flags` |
| **Sesión, changeset y RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` |
| **Extensiones JSON1, FTS5 y R-tree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` |
| **Codificación, valores y colaciones** | `serial_type_api`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `utf16_codec` |
| **Superficie DDL y DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api` |
| **Diagnóstico e introspección** | `dbstatus_op_codes`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `eqp_node_emitter`, `random_vtab_api`, `random_bytes_stream_api`, `printf_api`, `sqlite3_str_builder_api`, `column_origin_name_api` |
| **Catálogos adicionales de API y tiempo de ejecución** | `sqlar_api`, `csv_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `shm_flags`, `access_flags`, `sync_flags`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api` |

El constructor de cadenas de SQLite cuenta los bytes. Si una adición excediera su límite, el constructor conserva el contenido anterior e informa `SQLITE_TOOBIG`. Las adiciones posteriores preservan ese error hasta `reset`. Esto se aplica tanto a adiciones de texto como a bytes individuales repetidos.

Usa `finish_bytes` para tomar posesión de la lista de bytes, incluidos los NUL incrustados o UTF-8 no válido. Usa `finish` para leer un resultado de texto. Valida los bytes acumulados y devuelve `FErr(SQLITE_MISMATCH)` para UTF-8 no válido.

## Inventario de archivos capa por capa {#layer-by-layer-file-inventory}

| Capa | Aspectos destacados |
|-------|-----------|
| **L0 VFS**       | `posix_vfs.vr`, `win32_vfs.vr`, `file_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr`, `vfs_protocol.vr` |
| **L1 Pager**     | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `savepoint.vr`, `snapshot.vr`, `wal_*.vr`, `journal/` |
| **L2 Record**    | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-tree**    | `btree.vr`, `btree_ops.vr`, `cursor.vr`, `cursor_seek.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `record_compare.vr`, `integrity.vr` |
| **L4 VDBE**      | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr`, `ssa/` |
| **L5 SQL**       | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `access_planning.vr`, `plan_passes.vr`, `cost_annotated.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | `connection.vr`, `statement.vr`, `statement_lifecycle.vr`, `sql_value.vr`, `sqlite_schema_parser.vr`, `statement_cache.vr`, `schema_cache.vr`, `row_store.vr`, `bridge.vr` |
| **L7 API**       | `database.vr`, `transaction.vr`, `backup.vr`, `blob.vr`, `capability.vr`, `hooks.vr`, `hook_registry.vr`, `pragma_api.vr`, `typed_connection.vr` |

## Convenciones de nomenclatura {#naming-conventions}

Los autores de catálogos siguen una disciplina de nomenclatura pequeña pero
estricta que mantiene limpio el grafo de importaciones y evita el sombreado
accidental de tipos de la biblioteca estándar:

1. **Nombres reservados — nunca reutilizar como tipo de catálogo.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, además de los
   constructores de variantes `Ok`, `Err`, `Some`, `None`. Un `public type Result is
   | RNull | RText` dentro de un catálogo sombrea silenciosamente a
   `core.Result<T, E>` para cualquier módulo hermano que importe ambos, y el
   mensaje de error aguas abajo es «Unknown variant constructor 'Ok'.
   Available variants: [RNull, RText]» — fácil de pasar por alto. Usa un
   nombre con prefijo del proyecto como `JournalSizeResult`,
   `OctetLengthResult`, `CacheflushResult`.
2. **Nombres de módulo — singular, snake_case, ≤ 24 caracteres.** Se prefiere
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`) cuando el módulo refleja una superficie de
   C-API, o `<feature>_<piece>` (`json_group_array_fn`,
   `wal_frame_layout`) cuando refleja una característica.
3. **Variantes — con prefijo de dominio.** Una enumeración `Mode` que pueda
   coexistir con otro `Mode` de un módulo hermano recibe variantes con prefijo:
   `LmNormal` / `LmExclusive` para `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` para `journal_mode_pragma_api.JournalMode`.
4. **Nombre de submódulo `mod_`** cuando el nombre natural (`mod`,
   `module`, `iter`, `next`) colisiona con una palabra clave de Verum o un
   protocolo de la biblioteca estándar: véanse `concat_ws_fn.fn_`,
   `format_fn.spec_`.

Una barrera de protección recorre el árbol de catálogos en cada ejecución de CI y
falla cuando se redefine cualquier nombre reservado.

## Compilación y cobertura {#build-coverage}

| Superficie | Cobertura |
|---------|----------|
| Catálogos / superficie tipada | Módulos de catálogo tipados en las 8 capas del motor cubiertos por comprobaciones `@test: typecheck-pass` |
| Pruebas de conformidad en tiempo de ejecución | Comprobaciones rápidas en tiempo de ejecución que cubren `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr` y `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Corpus diferencial frente a C-SQLite | Casos de prueba SQL entre implementaciones (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`) comparados frente a C-SQLite de referencia |
| Comparativas de rendimiento | Suite macro de comparativa de consultas a base de datos |
| Verificación | `@verify` descarga los invariantes de equilibrio de árbol B y de cabecera WAL |

## Higiene de compilación {#build-hygiene}

Dos barreras de protección de CI hacen cumplir los invariantes más críticos:

1. **Higiene de nomenclatura.** Una barrera de protección de CI recorre
   `core/database/sqlite/native/` y falla cuando algún catálogo define
   `public type X is …` para cualquier nombre en
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}`: todos viven en la biblioteca estándar y provocan sombreado
   silencioso al redefinirse.

2. **Determinismo de la generación de código VBC.** Una barrera de protección de
   CI lanza dos procesos hijos `vtest` sobre un caso de prueba fijo y comprueba
   que las firmas `(código de salida, stderr)` sean idénticas byte a byte. El
   diseño de dos procesos es deliberado: cada hijo recibe una semilla nueva de
   tabla hash, por lo que cualquier iteración no ordenada recién introducida en el
   flujo de generación de código hace saltar la prueba.

## Limitaciones conocidas {#known-limitations}

* **Ida y vuelta multipágina del paginador** — `memdb_pager_roundtrip.vr` está
  declarado como `@test: typecheck-pass` en lugar de `run-*`: la ida y vuelta
  multipágina no termina en el control registrado. La comprobación de tipos tardó
  menos de un segundo, pero la ejecución no produjo salida en tres minutos,
  incluido el primer `print` en `main`. La causa sigue sin identificarse;
  esto no establece un cuello de botella del paginador ni del crecimiento de colecciones.

  Un control independiente de `List<Byte>.push` de 512 000 elementos se completó
  en pocos segundos (de un solo dígito). Reproduce la comparación con:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Estos son controles registrados, no una garantía de rendimiento. El control de
  una sola página `page_roundtrip.vr` se completó; no establece cobertura
  multipágina.

* **`PosixVfs`** — reexporta `file_vfs.{FileVfs as PosixVfs, DatabaseFile as PosixFile}` respaldado por `core.sys.common` y enlaces de llamadas al sistema de plataforma/`libSystem` (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`). `MappedFileShm` mantiene regiones etiquetadas por ruta en memoria local al proceso; la compartición mediante `mmap` respaldado por archivo del SO para el índice WAL entre procesos independientes no está disponible.

* **Paridad de formato de archivo con C-SQLite** — un arnés de diagnóstico abre
  archivos SQLite 3.x mediante la ruta VFS, mientras que la compatibilidad
  completa de extremo a extremo `parse_header → schema_walker → SELECT` en
  archivos SQLite externos arbitrarios es parcial.

* **Coerción de parámetros `&[T]` en el intérprete VBC** — al escribir puentes de
  llamadas al sistema de bajo nivel bajo el Nivel 0, prefiere `&Byte` + punteros
  de longitud explícitos en lugar de coerciones de *slices* `&[Byte]`
  profundamente anidadas si surgen límites de recursión.

* **Métodos de bloques `implement` entre módulos de la biblioteca estándar.** El
  método `compile_module_items_lenient` de generación de código VBC puede omitir
  silenciosamente métodos de bloques `implement` cuyos cuerpos referencien
  funciones entre módulos que no estén en el ámbito del sitio de llamada. Los
  métodos omitidos aparecen en el momento de carga del módulo como advertencias
  de la forma

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Solución alternativa: añade el módulo faltante a la lista de `mount` del
  consumidor (p. ej., `mount core.database.sqlite.native.l5_sql.{parse_one}`
  junto con `mount core.database.sqlite.native.l7_api.*`).

## Véase también {#see-also}

- [`Loom — Análisis en profundidad del motor SQLite`](./database-sqlite-architecture) —
  disección capa por capa de la pila de ocho estratos desde L0 (VFS) hasta L7
  (API pública), los contratos reales que transporta cada frontera ascendente y
  la superficie de catálogos que acompaña al motor.
- [`core.database.postgres`](./database-postgres) — controlador PostgreSQL v3 en
  Verum puro: SCRAM-SHA-256, protocolo extendido, `PgTransaction` afín,
  cancelación de consultas, LISTEN/NOTIFY, transmisión COPY.
- [`core.database.mysql`](./database-mysql) — controlador de protocolo binario
  MySQL 8.0 en Verum puro: `caching_sha2_password`, sentencias preparadas
  COM_STMT_PREPARE, `MysqlTransaction` afín.
- [`stdlib/encoding`](/es/docs/stdlib/encoding) — donde reside el códec varint.
- [`stdlib/runtime`](/es/docs/stdlib/runtime) — primitivas del árbol de
  supervisores utilizadas por el actor paginador.
- [`stdlib/mem`](/es/docs/stdlib/mem) — arena CBGR que respalda la caché de páginas.
